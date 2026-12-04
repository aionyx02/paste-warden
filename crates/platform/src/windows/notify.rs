//! Reads whether Windows shows our toasts (`ToastNotifier.Setting`,
//! docs/plan/phase-4.md §4.8.5). Safe WinRT calls only: no `unsafe` here.
//!
//! The query needs no COM set-up from the caller: windows-rs joins the
//! process-wide MTA on first activation. It runs on the desktop app's
//! `pw-notify` thread, never on `pw-hook`.

use windows::UI::Notifications::ToastNotificationManager;
use windows::core::HSTRING;

use crate::notify::NotificationState;

/// The setting for `app_id` (our AppUserModelID). Any WinRT error, such as an
/// id with no Start menu shortcut in a dev build, is
/// [`NotificationState::Unknown`].
pub fn toast_setting(app_id: &str) -> NotificationState {
    ToastNotificationManager::CreateToastNotifierWithId(&HSTRING::from(app_id))
        .and_then(|notifier| notifier.Setting())
        .map(|setting| NotificationState::from_windows_setting(setting.0))
        .unwrap_or(NotificationState::Unknown)
}
