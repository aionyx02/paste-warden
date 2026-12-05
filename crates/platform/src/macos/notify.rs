//! Notifications and their permission (docs/plan/phase-4.md §4.8.5).
//!
//! macOS asks the user the first time a notification is posted, so the first
//! blocked command would only bring up that prompt. The app asks up front
//! instead and watches the answer here.
//!
//! Notifications are posted here too, through `UNUserNotificationCenter`,
//! not through tauri-plugin-notification: the plugin uses the legacy
//! `NSUserNotificationCenter`, and once a process has used the modern center
//! (for the permission) usernoted rejects every legacy request ("You can't
//! mix modern clients with legacy clients").
//!
//! `UNUserNotificationCenter` throws an Objective-C exception when the
//! process is not an app bundle (`cargo run`, tests): every entry point
//! checks for a bundle id first.

use std::ptr::NonNull;
use std::sync::Once;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::mpsc::sync_channel;
use std::time::Duration;

use block2::{DynBlock, RcBlock};
use objc2::rc::Retained;
use objc2::runtime::{Bool, NSObject, NSObjectProtocol, ProtocolObject};
use objc2::{AllocAnyThread, define_class, msg_send};
use objc2_foundation::{NSBundle, NSError, NSString};
use objc2_user_notifications::{
    UNAuthorizationOptions, UNMutableNotificationContent, UNNotification,
    UNNotificationPresentationOptions, UNNotificationRequest, UNNotificationSettings,
    UNNotificationSound, UNUserNotificationCenter, UNUserNotificationCenterDelegate,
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

define_class!(
    /// Shows our notifications while the app is in front too (the settings
    /// window, the test button): without a delegate macOS only files them in
    /// Notification Center.
    #[unsafe(super(NSObject))]
    #[name = "PWNotificationPresenter"]
    struct Presenter;

    unsafe impl NSObjectProtocol for Presenter {}

    unsafe impl UNUserNotificationCenterDelegate for Presenter {
        #[unsafe(method(userNotificationCenter:willPresentNotification:withCompletionHandler:))]
        fn will_present(
            &self,
            _center: &UNUserNotificationCenter,
            _notification: &UNNotification,
            handler: &DynBlock<dyn Fn(UNNotificationPresentationOptions)>,
        ) {
            handler.call((UNNotificationPresentationOptions::Banner
                | UNNotificationPresentationOptions::List
                | UNNotificationPresentationOptions::Sound,));
        }
    }
);

impl Presenter {
    fn new() -> Retained<Self> {
        let this = Self::alloc().set_ivars(());
        // SAFETY: NSObject's designated initializer.
        unsafe { msg_send![super(this), init] }
    }
}

/// Sets [`Presenter`] as the center's delegate, once. The delegate property
/// is weak, so the presenter is kept for the life of the process.
fn install_presenter(center: &UNUserNotificationCenter) {
    static ONCE: Once = Once::new();
    ONCE.call_once(|| {
        let presenter = Presenter::new();
        center.setDelegate(Some(ProtocolObject::from_ref(&*presenter)));
        std::mem::forget(presenter);
    });
}

/// Posts a notification now. Returns `false` outside an app bundle (the
/// caller then uses another way); the system may still drop it when the
/// user turned our notifications off (see [`authorization_state`]).
pub fn post(title: &str, body: &str) -> bool {
    static NEXT_ID: AtomicU64 = AtomicU64::new(0);
    if !bundled() {
        return false;
    }
    let center = UNUserNotificationCenter::currentNotificationCenter();
    install_presenter(&center);
    let content = UNMutableNotificationContent::new();
    content.setTitle(&NSString::from_str(title));
    content.setBody(&NSString::from_str(body));
    content.setSound(Some(&UNNotificationSound::defaultSound()));
    // Unique ids: a repeated id would replace the earlier notification.
    let id = format!("pw-{}", NEXT_ID.fetch_add(1, Ordering::Relaxed));
    let request = UNNotificationRequest::requestWithIdentifier_content_trigger(
        &NSString::from_str(&id),
        &content,
        None,
    );
    center.addNotificationRequest_withCompletionHandler(&request, None);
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
        assert!(!post("t", "b"));
    }
}
