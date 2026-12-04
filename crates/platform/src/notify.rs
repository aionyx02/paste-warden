//! Whether the OS will show PasteWarden's notifications (docs/plan/phase-4.md
//! §4.8.5). Platform-independent, pure logic; the Windows query lives in
//! `windows::notify`.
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
}

/// Every state, for tests and the UI's message table.
pub const ALL_STATES: [NotificationState; 5] = [
    NotificationState::Enabled,
    NotificationState::DisabledForApp,
    NotificationState::DisabledForUser,
    NotificationState::DisabledByPolicy,
    NotificationState::Unknown,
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
/// our Start menu shortcut (the Tauri identifier). Other platforms report
/// [`NotificationState::Unknown`] for now.
pub fn notification_state(app_id: &str) -> NotificationState {
    #[cfg(windows)]
    {
        crate::windows::notify::toast_setting(app_id)
    }
    #[cfg(not(windows))]
    {
        let _ = app_id;
        NotificationState::Unknown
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
}
