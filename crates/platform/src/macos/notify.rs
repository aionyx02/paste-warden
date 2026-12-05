//! Notification permission (docs/plan/phase-4.md §4.8.5).
//!
//! Notifications are posted by tauri-plugin-notification under our bundle
//! id. macOS asks the user the first time one is posted, so the first
//! blocked command would only bring up that prompt. The app asks up front
//! instead and watches the answer here.
//!
//! `UNUserNotificationCenter` throws an Objective-C exception when the
//! process is not an app bundle (`cargo run`, tests): every entry point
//! checks for a bundle id first.

use std::ptr::NonNull;
use std::sync::mpsc::sync_channel;
use std::time::Duration;

use block2::RcBlock;
use objc2::runtime::Bool;
use objc2_foundation::{NSBundle, NSError};
use objc2_user_notifications::{
    UNAuthorizationOptions, UNNotificationSettings, UNUserNotificationCenter,
};

use crate::notify::NotificationState;

/// How long [`authorization_state`] waits for UserNotifications to answer.
pub const NOTIFICATION_QUERY_TIMEOUT_MS: u64 = 2_000;

/// Running as an app bundle (only then may UserNotifications be used).
fn bundled() -> bool {
    NSBundle::mainBundle().bundleIdentifier().is_some()
}

/// The user's answer for our notifications, [`NotificationState::Unknown`]
/// outside an app bundle or when UserNotifications does not answer in time.
pub fn authorization_state() -> NotificationState {
    if !bundled() {
        return NotificationState::Unknown;
    }
    let center = UNUserNotificationCenter::currentNotificationCenter();
    let (tx, rx) = sync_channel::<isize>(1);
    let block = RcBlock::new(move |settings: NonNull<UNNotificationSettings>| {
        // SAFETY: UserNotifications passes a valid settings object that lives
        // at least for the duration of the completion handler.
        let status = unsafe { settings.as_ref() }.authorizationStatus();
        let _ = tx.try_send(status.0);
    });
    center.getNotificationSettingsWithCompletionHandler(&block);
    rx.recv_timeout(Duration::from_millis(NOTIFICATION_QUERY_TIMEOUT_MS))
        .map_or(
            NotificationState::Unknown,
            NotificationState::from_macos_status,
        )
}

/// Shows the system prompt if the user has not answered yet (macOS shows it
/// once; later calls return without asking). Returns `false` outside an app
/// bundle.
pub fn request_authorization() -> bool {
    if !bundled() {
        return false;
    }
    let center = UNUserNotificationCenter::currentNotificationCenter();
    let block = RcBlock::new(|_granted: Bool, _error: *mut NSError| {});
    center.requestAuthorizationWithOptions_completionHandler(
        UNAuthorizationOptions::Alert | UNAuthorizationOptions::Sound,
        &block,
    );
    true
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn outside_a_bundle_nothing_is_asked() {
        // `cargo test` is not an app bundle: no exception, no prompt.
        assert_eq!(authorization_state(), NotificationState::Unknown);
        assert!(!request_authorization());
    }
}
