//! Watches whether Windows shows our notifications (docs/plan/phase-4.md
//! §4.8.5).
//!
//! Windows can have an app's notifications off (new installs on some
//! machines, school or company policy): toasts then vanish without an error,
//! and a cleared command looks like nothing happened. The `pw-notify` thread
//! asks every [`NOTIFICATION_POLL_MS`]; the settings window shows the state
//! with a button to the Windows settings, and opens by itself when
//! notifications turn off and whenever a notification could not be shown.

use std::sync::{Arc, Mutex};
use std::time::Duration;

use paste_warden_platform::notify::{NOTIFICATION_POLL_MS, NotificationState, notification_state};
use serde::Serialize;
use tauri::{AppHandle, Emitter, Runtime};

use crate::diag;

/// Event with the new state id (`"enabled"`, `"disabled-app"`, …).
pub const EVENT_NOTIFICATIONS: &str = "notification-state";

/// Event with a [`MissedNotice`]: a notification Windows did not show.
pub const EVENT_MISSED: &str = "missed-notice";

/// A notification that could not be shown, for the settings window to show
/// instead: the same rendered title and body as the toast (secrets already
/// masked, P4). Memory only; dropped when the user dismisses it.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MissedNotice {
    pub title: String,
    pub body: String,
    /// Wall-clock time, ms since the Unix epoch.
    pub at_ms: u64,
}

/// The latest [`MissedNotice`], if any.
#[derive(Clone, Default)]
pub struct MissedNotices(Arc<Mutex<Option<MissedNotice>>>);

impl MissedNotices {
    pub fn get(&self) -> Option<MissedNotice> {
        self.0.lock().unwrap_or_else(|e| e.into_inner()).clone()
    }

    /// Keeps only the newest one.
    pub fn set(&self, notice: MissedNotice) {
        *self.0.lock().unwrap_or_else(|e| e.into_inner()) = Some(notice);
    }

    pub fn clear(&self) {
        *self.0.lock().unwrap_or_else(|e| e.into_inner()) = None;
    }
}

/// The latest state, shared by the watcher, the commands and `TauriUi`.
#[derive(Clone, Default)]
pub struct NotifyWatch(Arc<Mutex<NotificationState>>);

/// What one poll changed.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Change {
    pub changed: bool,
    /// From shown (or unknown) to not shown: tell the user now.
    pub became_disabled: bool,
}

/// Pure transition rule (tests).
pub fn transition(prev: NotificationState, next: NotificationState) -> Change {
    Change {
        changed: prev != next,
        became_disabled: next.is_disabled() && !prev.is_disabled(),
    }
}

impl NotifyWatch {
    pub fn get(&self) -> NotificationState {
        *self.0.lock().unwrap_or_else(|e| e.into_inner())
    }

    pub fn update(&self, next: NotificationState) -> Change {
        let mut cur = self.0.lock().unwrap_or_else(|e| e.into_inner());
        let change = transition(*cur, next);
        *cur = next;
        change
    }
}

/// Starts `pw-notify` (Windows only: elsewhere the state stays `Enabled`).
pub fn start<R: Runtime>(app: &AppHandle<R>, watch: NotifyWatch, app_id: &'static str) {
    if !cfg!(windows) {
        return;
    }
    let app = app.clone();
    let spawned = std::thread::Builder::new()
        .name("pw-notify".into())
        .spawn(move || {
            loop {
                let next = notification_state(app_id);
                let change = watch.update(next);
                if change.changed {
                    diag!("notifications: {}", next.id());
                    let _ = app.emit(EVENT_NOTIFICATIONS, next.id());
                }
                if change.became_disabled {
                    crate::ui::open_settings(&app, None);
                }
                std::thread::sleep(Duration::from_millis(NOTIFICATION_POLL_MS));
            }
        });
    if spawned.is_err() {
        diag!("notification watcher not started");
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use NotificationState::*;

    #[test]
    fn turning_off_is_reported_once() {
        assert_eq!(
            transition(Enabled, DisabledForApp),
            Change {
                changed: true,
                became_disabled: true
            }
        );
        // Still off, or off for another reason: no second window.
        assert!(!transition(DisabledForApp, DisabledForApp).became_disabled);
        assert!(!transition(DisabledForApp, DisabledForUser).became_disabled);
        assert!(transition(DisabledForApp, DisabledForUser).changed);
    }

    #[test]
    fn unknown_never_opens_the_window() {
        assert!(!transition(Enabled, Unknown).became_disabled);
        // A failed query after "off" is not "on".
        assert!(!transition(Unknown, Enabled).became_disabled);
        assert!(transition(Unknown, DisabledByPolicy).became_disabled);
    }

    #[test]
    fn missed_notices_keep_the_newest_until_dismissed() {
        let m = MissedNotices::default();
        assert_eq!(m.get(), None);
        let n = |t: &str| MissedNotice {
            title: t.into(),
            body: "b".into(),
            at_ms: 1,
        };
        m.set(n("first"));
        m.set(n("second"));
        assert_eq!(m.get().map(|x| x.title), Some("second".into()));
        m.clear();
        assert_eq!(m.get(), None);
        let v = serde_json::to_value(n("t")).unwrap();
        assert_eq!(v["atMs"], 1);
        assert_eq!(v["title"], "t");
    }

    #[test]
    fn watch_starts_enabled_and_keeps_the_latest() {
        let w = NotifyWatch::default();
        assert_eq!(w.get(), Enabled);
        assert!(w.update(DisabledForUser).became_disabled);
        assert_eq!(w.get(), DisabledForUser);
        assert!(w.update(Enabled).changed);
        assert_eq!(w.get(), Enabled);
    }
}
