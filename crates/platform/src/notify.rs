//! Whether the OS will show PasteWarden's notifications (docs/plan/phase-4.md
//! §4.8.5). Platform-independent, pure logic; the queries live in
//! `windows::notify` and `macos::notify`.
//!
//! A blocked command is cleared from the clipboard whatever this says, but the
//! user only learns about it from the notification. Windows can turn an app's
//! notifications off (per app, for the user, or by group policy) without
//! telling it: `show()` still succeeds and nothing appears. The desktop app
//! polls this state and says so in its own window instead (§4.8 principle:
//! when protection looks on but the user cannot see it working, say so).

/// What the OS reports for our notifications.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default)]
pub enum NotificationState {
    /// Allowed (or the platform does not say otherwise).
    #[default]
    Enabled,
    /// Off for PasteWarden only (Settings → System → Notifications).
    DisabledForApp,
    /// Off for every app on this account.
    DisabledForUser,
    /// Off by group policy: only an administrator can turn them on.
    DisabledByPolicy,
    /// The platform could not be asked (no app id registered, API error).
    Unknown,
    /// macOS: the user has not been asked yet. The first notification would
    /// only bring up the system's "allow notifications?" prompt, so the app
    /// asks up front (onboarding, settings).
    NotAsked,
}

/// Every state, for tests and the UI's message table.
pub const ALL_STATES: [NotificationState; 6] = [
    NotificationState::Enabled,
    NotificationState::DisabledForApp,
    NotificationState::DisabledForUser,
    NotificationState::DisabledByPolicy,
    NotificationState::Unknown,
    NotificationState::NotAsked,
];

/// How often the desktop app asks again (the user may fix it at any time).
pub const NOTIFICATION_POLL_MS: u64 = 10_000;

impl NotificationState {
    /// Kebab-case id for the UI: `ui-desktop-notify-<id>`.
    pub fn id(self) -> &'static str {
        match self {
            NotificationState::Enabled => "enabled",
            NotificationState::DisabledForApp => "disabled-app",
            NotificationState::DisabledForUser => "disabled-user",
            NotificationState::DisabledByPolicy => "disabled-policy",
            NotificationState::Unknown => "unknown",
            NotificationState::NotAsked => "not-asked",
        }
    }

    /// Notifications will not be shown. `Unknown` is not disabled: a failed
    /// query must not nag the user.
    pub fn is_disabled(self) -> bool {
        matches!(
            self,
            NotificationState::DisabledForApp
                | NotificationState::DisabledForUser
                | NotificationState::DisabledByPolicy
        )
    }

    /// A notification sent now would not be seen: off, or (macOS) not
    /// allowed yet, where it only triggers the permission prompt. The desktop
    /// app then shows its text in its own window.
    pub fn hides_notices(self) -> bool {
        self.is_disabled() || self == NotificationState::NotAsked
    }

    /// Maps `UNAuthorizationStatus` (NotDetermined 0, Denied 1, Authorized 2,
    /// Provisional 3, Ephemeral 4).
    pub fn from_macos_status(value: isize) -> Self {
        match value {
            0 => NotificationState::NotAsked,
            1 => NotificationState::DisabledForApp,
            2..=4 => NotificationState::Enabled,
            _ => NotificationState::Unknown,
        }
    }

    /// Maps WinRT `NotificationSetting` (Enabled 0, DisabledForApplication 1,
    /// DisabledForUser 2, DisabledByGroupPolicy 3, DisabledByManifest 4).
    pub fn from_windows_setting(value: i32) -> Self {
        match value {
            0 => NotificationState::Enabled,
            1 => NotificationState::DisabledForApp,
            2 => NotificationState::DisabledForUser,
            3 => NotificationState::DisabledByPolicy,
            // DisabledByManifest is for packaged apps; we are not one.
            _ => NotificationState::Unknown,
        }
    }
}

/// Asks the OS. `app_id` is the Windows AppUserModelID the installer puts on
/// our Start menu shortcut (the Tauri identifier); macOS asks for the running
/// app bundle. Linux reports [`NotificationState::Unknown`].
pub fn notification_state(app_id: &str) -> NotificationState {
    #[cfg(windows)]
    {
        crate::windows::notify::toast_setting(app_id)
    }
    #[cfg(target_os = "macos")]
    {
        let _ = app_id;
        crate::macos::notify::authorization_state()
    }
    #[cfg(not(any(windows, target_os = "macos")))]
    {
        let _ = app_id;
        NotificationState::Unknown
    }
}

/// Brings up the OS prompt "allow notifications from PasteWarden?" if the
/// user has not been asked yet (macOS). Returns whether a request was made;
/// the answer shows up in [`notification_state`].
pub fn request_permission() -> bool {
    #[cfg(target_os = "macos")]
    {
        crate::macos::notify::request_authorization()
    }
    #[cfg(not(target_os = "macos"))]
    {
        false
    }
}

/// Posts a notification through the OS's modern API where the app must not
/// use another one (macOS: see `macos::notify`). Returns `false` when the
/// caller should post it itself (other platforms, or macOS outside an app
/// bundle).
pub fn post(title: &str, body: &str) -> bool {
    #[cfg(target_os = "macos")]
    {
        crate::macos::notify::post(title, body)
    }
    #[cfg(not(target_os = "macos"))]
    {
        let _ = (title, body);
        false
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn windows_settings_map_to_states() {
        assert_eq!(
            NotificationState::from_windows_setting(0),
            NotificationState::Enabled
        );
        assert_eq!(
            NotificationState::from_windows_setting(1),
            NotificationState::DisabledForApp
        );
        assert_eq!(
            NotificationState::from_windows_setting(2),
            NotificationState::DisabledForUser
        );
        assert_eq!(
            NotificationState::from_windows_setting(3),
            NotificationState::DisabledByPolicy
        );
        for v in [4, 5, -1, i32::MAX] {
            assert_eq!(
                NotificationState::from_windows_setting(v),
                NotificationState::Unknown
            );
        }
    }

    #[test]
    fn only_real_refusals_count_as_disabled() {
        let disabled: Vec<_> = ALL_STATES.iter().filter(|s| s.is_disabled()).collect();
        assert_eq!(disabled.len(), 3);
        assert!(!NotificationState::Unknown.is_disabled());
        assert!(!NotificationState::Enabled.is_disabled());
    }

    #[test]
    fn ids_are_unique_kebab_case() {
        let mut ids: Vec<_> = ALL_STATES.iter().map(|s| s.id()).collect();
        assert!(
            ids.iter()
                .all(|id| id.chars().all(|c| c.is_ascii_lowercase() || c == '-'))
        );
        ids.sort_unstable();
        ids.dedup();
        assert_eq!(ids.len(), ALL_STATES.len());
    }

    #[cfg(not(windows))]
    #[test]
    fn other_platforms_do_not_claim_a_state() {
        assert_eq!(
            notification_state("org.pastewarden.app"),
            NotificationState::Unknown
        );
    }

    #[test]
    fn macos_statuses_map_to_states() {
        use NotificationState::*;
        for (v, want) in [
            (0, NotAsked),
            (1, DisabledForApp),
            (2, Enabled),
            (3, Enabled),
            (4, Enabled),
            (5, Unknown),
            (-1, Unknown),
        ] {
            assert_eq!(NotificationState::from_macos_status(v), want, "{v}");
        }
    }

    #[test]
    fn not_asked_hides_notices_but_is_not_off() {
        use NotificationState::*;
        assert!(!NotAsked.is_disabled());
        assert!(NotAsked.hides_notices());
        assert!(!Enabled.hides_notices() && !Unknown.hides_notices());
        for s in ALL_STATES {
            assert_eq!(s.is_disabled(), s.is_disabled() && s.hides_notices());
        }
        let mut ids: Vec<_> = ALL_STATES.iter().map(|s| s.id()).collect();
        ids.sort_unstable();
        ids.dedup();
        assert_eq!(ids.len(), ALL_STATES.len());
    }
}
