//! Tauri commands (phase-4.md §4.3). Every argument is re-validated here or by
//! the worker with core's checks; errors carry only a Fluent id and a field.
//! Which window may call which command is decided by `capabilities/*.json`.

use std::sync::mpsc::sync_channel;
use std::time::Duration;

use tauri::{AppHandle, Manager, Runtime, State};
use zeroize::Zeroizing;

use crate::diagnostics;
use crate::model::Section;
use crate::model::{
    CmdResult, CommandError, ConfirmPayload, LocalePref, RegisteredId, SecretInfo, SettingsPayload,
    StatusPayload, ThemePref,
};
use crate::notify_watch::{MissedNotice, MissedNotices, NotifyWatch};
use crate::ui::{PendingNavigation, WINDOW_ONBOARDING, WorkerTx};
use crate::update_watch::{UpdateStatus, UpdateWatch};
use crate::worker::{PasteChoice, Reply, UiCommand};

/// How long a command waits for `pw-work`.
pub const COMMAND_TIMEOUT_MS: u64 = 5_000;
/// Longest string argument accepted before it reaches the worker (secrets,
/// labels and app names are far shorter; this only bounds memory).
pub const MAX_ARG_CHARS: usize = 4_096;

/// macOS "Privacy & Security → Accessibility" (§4.9.1).
pub const ACCESSIBILITY_SETTINGS_URL: &str =
    "x-apple.systempreferences:com.apple.preference.security?Privacy_Accessibility";
/// Settings → System → Notifications (§4.8.5).
pub const NOTIFICATION_SETTINGS_URL: &str = "ms-settings:notifications";
/// macOS System Settings → Notifications → PasteWarden (§4.8.5).
pub const MAC_NOTIFICATION_SETTINGS_URL: &str =
    "x-apple.systempreferences:com.apple.Notifications-Settings.extension?id=org.pastewarden.app";

fn stopped() -> CommandError {
    CommandError::new("ui-desktop-error-worker-stopped")
}

fn invalid(field: &'static str) -> CommandError {
    CommandError::new("ui-desktop-error-invalid-argument").field(field)
}

fn bounded(s: &str, field: &'static str) -> CmdResult<()> {
    if s.len() > MAX_ARG_CHARS * 4 || s.chars().count() > MAX_ARG_CHARS {
        Err(invalid(field))
    } else {
        Ok(())
    }
}

/// Sends a command to `pw-work` and waits for the reply off the async
/// runtime's worker threads.
async fn ask<T: Send + 'static>(
    tx: &WorkerTx,
    make: impl FnOnce(Reply<T>) -> UiCommand,
) -> CmdResult<T> {
    let (reply, rx) = sync_channel(1);
    if !tx.send(make(reply)) {
        return Err(stopped());
    }
    tauri::async_runtime::spawn_blocking(move || {
        rx.recv_timeout(Duration::from_millis(COMMAND_TIMEOUT_MS))
    })
    .await
    .map_err(|_| stopped())?
    .map_err(|_| stopped())
}

#[tauri::command]
pub async fn get_protection_status(tx: State<'_, WorkerTx>) -> CmdResult<StatusPayload> {
    ask(&tx, UiCommand::GetStatus).await
}

#[tauri::command]
pub async fn get_settings(tx: State<'_, WorkerTx>) -> CmdResult<SettingsPayload> {
    ask(&tx, UiCommand::GetSettings).await
}

#[tauri::command]
pub async fn set_locale(tx: State<'_, WorkerTx>, locale: String) -> CmdResult<()> {
    let l = LocalePref::parse(&locale).ok_or_else(|| invalid("locale"))?;
    ask(&tx, |r| UiCommand::SetLocale(l, r)).await?
}

#[tauri::command]
pub async fn set_theme(tx: State<'_, WorkerTx>, theme: String) -> CmdResult<()> {
    let t = ThemePref::parse(&theme).ok_or_else(|| invalid("theme"))?;
    ask(&tx, |r| UiCommand::SetTheme(t, r)).await?
}

#[tauri::command]
pub async fn set_paste_guard(
    tx: State<'_, WorkerTx>,
    registered: bool,
    detected: bool,
) -> CmdResult<()> {
    ask(&tx, |reply| UiCommand::SetPasteGuard {
        registered,
        detected,
        reply,
    })
    .await?
}

#[tauri::command]
pub async fn allowlist_add(tx: State<'_, WorkerTx>, name: String) -> CmdResult<()> {
    bounded(&name, "name")?;
    ask(&tx, |r| UiCommand::AllowlistAdd(name, r)).await?
}

#[tauri::command]
pub async fn allowlist_remove(tx: State<'_, WorkerTx>, name: String) -> CmdResult<()> {
    bounded(&name, "name")?;
    ask(&tx, |r| UiCommand::AllowlistRemove(name, r)).await?
}

#[tauri::command]
pub async fn complete_onboarding<R: Runtime>(
    app: AppHandle<R>,
    tx: State<'_, WorkerTx>,
) -> CmdResult<()> {
    ask(&tx, UiCommand::CompleteOnboarding).await??;
    // Destroyed, not hidden: it never comes back (§4.11, memory).
    if let Some(w) = app.get_webview_window(WINDOW_ONBOARDING) {
        let _ = w.destroy();
    }
    // Open the settings next: going straight to the tray left new users
    // thinking there was nothing to set up.
    crate::ui::open_settings(&app, None);
    Ok(())
}

#[tauri::command]
pub async fn register_secret(
    tx: State<'_, WorkerTx>,
    secret: String,
    confirm: String,
    label: String,
) -> CmdResult<RegisteredId> {
    // Zeroize the inputs as soon as they are ours (P3).
    let secret = Zeroizing::new(secret);
    let confirm = Zeroizing::new(confirm);
    bounded(&secret, "secret")?;
    bounded(&confirm, "confirm")?;
    bounded(&label, "label")?;
    let now_wall_ms = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map_or(0, |d| u64::try_from(d.as_millis()).unwrap_or(u64::MAX));
    ask(&tx, |reply| UiCommand::RegisterSecret {
        secret,
        confirm,
        label,
        now_wall_ms,
        reply,
    })
    .await?
}

#[tauri::command]
pub async fn list_secrets(tx: State<'_, WorkerTx>) -> CmdResult<Vec<SecretInfo>> {
    ask(&tx, UiCommand::ListSecrets).await?
}

#[tauri::command]
pub async fn remove_secret(tx: State<'_, WorkerTx>, id: String) -> CmdResult<()> {
    if id.is_empty() || id.len() > 20 || !id.bytes().all(|b| b.is_ascii_digit()) {
        return Err(invalid("id"));
    }
    ask(&tx, |r| UiCommand::RemoveSecret(id, r)).await?
}

/// Addition to §4.3: deletes every registered secret. The way out when the
/// keyring lost the HMAC key (`store-error-key-missing`) or `secrets.json`
/// is damaged; the user then registers again.
#[tauri::command]
pub async fn forget_secrets(tx: State<'_, WorkerTx>) -> CmdResult<()> {
    ask(&tx, UiCommand::ForgetSecrets).await?
}

/// Launch at login, as the OS has it now (§4.11).
#[tauri::command]
pub async fn get_autostart() -> CmdResult<bool> {
    paste_warden_platform::autostart::is_enabled().map_err(|e| CommandError::new(e.message_id()))
}

/// Turns launch at login on or off; returns the state the OS reports after.
#[tauri::command]
pub async fn set_autostart(enabled: bool) -> CmdResult<bool> {
    use paste_warden_platform::autostart;
    autostart::set_enabled(enabled).map_err(|e| CommandError::new(e.message_id()))?;
    autostart::is_enabled().map_err(|e| CommandError::new(e.message_id()))
}

/// macOS keychain notice (phase-4.md §4.9.1): the user read why PasteWarden
/// needs its key and pressed continue; macOS asks now.
#[tauri::command]
/// `Some(error)`: the keychain opened, but the registration that waited for
/// it failed.
pub async fn unlock_keychain(tx: State<'_, WorkerTx>) -> CmdResult<Option<CommandError>> {
    ask(&tx, UiCommand::UnlockKeychain).await?
}

/// Addition to §4.3: the confirm window asks on mount (it may load after
/// the `paste-confirm` event was emitted).
#[tauri::command]
pub async fn get_pending_paste(tx: State<'_, WorkerTx>) -> CmdResult<Option<ConfirmPayload>> {
    ask(&tx, UiCommand::GetPendingPaste).await
}

#[tauri::command]
pub async fn paste_choice(tx: State<'_, WorkerTx>, choice: String) -> CmdResult<()> {
    let c = PasteChoice::parse(&choice).ok_or_else(|| invalid("choice"))?;
    ask(&tx, |r| UiCommand::PasteChoice(c, r)).await?
}

#[tauri::command]
pub async fn restore(tx: State<'_, WorkerTx>) -> CmdResult<()> {
    ask(&tx, UiCommand::Restore).await?
}

#[tauri::command]
pub fn quit<R: Runtime>(app: AppHandle<R>) {
    crate::app::quit(&app);
}

#[tauri::command]
pub fn restart<R: Runtime>(app: AppHandle<R>) {
    crate::app::restart(&app);
}

#[tauri::command]
pub fn open_accessibility_settings() -> CmdResult<()> {
    #[cfg(target_os = "macos")]
    {
        // A system URL scheme handled by System Settings; no network.
        std::process::Command::new("/usr/bin/open")
            .arg(ACCESSIBILITY_SETTINGS_URL)
            .spawn()
            .map(|_| ())
            .map_err(|_| CommandError::new("ui-desktop-error-open-settings-failed"))
    }
    #[cfg(not(target_os = "macos"))]
    {
        Err(CommandError::new("ui-desktop-error-unsupported"))
    }
}

/// §4.8.5: `"enabled"`, `"disabled-app"`, `"disabled-user"`,
/// `"disabled-policy"` or `"unknown"`.
#[tauri::command]
pub fn get_notification_state(watch: State<'_, NotifyWatch>) -> &'static str {
    watch.get().id()
}

/// The section the tray asked for (once): the settings page scrolls there
/// when it loads, in case it missed the `navigate` event.
#[tauri::command]
pub fn take_navigation(pending: State<'_, PendingNavigation>) -> Option<Section> {
    pending.take()
}

/// The latest notification Windows did not show (§4.8.5), if any.
#[tauri::command]
pub fn get_missed_notice(store: State<'_, MissedNotices>) -> Option<MissedNotice> {
    store.get()
}

/// The user read it.
#[tauri::command]
pub fn dismiss_missed_notice(store: State<'_, MissedNotices>) {
    store.clear();
}

/// Sends a test notification so the user can check they see it (Do Not
/// Disturb, Focus and banner settings cannot be queried). `false` when the
/// last one was sent moments ago.
#[tauri::command]
pub async fn send_test_notification(tx: State<'_, WorkerTx>) -> CmdResult<bool> {
    ask(&tx, UiCommand::TestNotification).await
}

/// macOS: shows the system prompt "allow notifications from PasteWarden?"
/// if the user has not answered yet. The answer arrives as a
/// `notification-state` event. `false` when there is nothing to ask.
#[tauri::command]
pub fn request_notification_permission<R: Runtime>(
    app: AppHandle<R>,
    watch: State<'_, NotifyWatch>,
) -> bool {
    crate::notify_watch::request_permission(&app, watch.inner().clone(), crate::app::BUNDLE_ID)
}

/// Opens the notification settings: Settings → System → Notifications on
/// Windows, System Settings → Notifications → PasteWarden on macOS.
#[tauri::command]
pub fn open_notification_settings() -> CmdResult<()> {
    #[cfg(windows)]
    {
        // `ms-settings:` is handled by the Settings app; no network. Start
        // explorer by its full path, never through PATH.
        let explorer = std::env::var_os("WINDIR")
            .map(|d| std::path::PathBuf::from(d).join("explorer.exe"))
            .unwrap_or_else(|| std::path::PathBuf::from(r"C:\Windows\explorer.exe"));
        std::process::Command::new(explorer)
            .arg(NOTIFICATION_SETTINGS_URL)
            .spawn()
            .map(|_| ())
            .map_err(|_| CommandError::new("ui-desktop-error-open-settings-failed"))
    }
    #[cfg(target_os = "macos")]
    {
        // A system URL scheme handled by System Settings; no network.
        std::process::Command::new("/usr/bin/open")
            .arg(MAC_NOTIFICATION_SETTINGS_URL)
            .spawn()
            .map(|_| ())
            .map_err(|_| CommandError::new("ui-desktop-error-open-settings-failed"))
    }
    #[cfg(not(any(windows, target_os = "macos")))]
    {
        Err(CommandError::new("ui-desktop-error-unsupported"))
    }
}

#[cfg(debug_assertions)]
#[tauri::command]
pub fn debug_drop_hook(tx: State<'_, WorkerTx>) {
    tx.send(UiCommand::DebugDropHook);
}

#[cfg(debug_assertions)]
#[tauri::command]
pub fn debug_restore_hook(tx: State<'_, WorkerTx>) {
    tx.send(UiCommand::DebugRestoreHook);
}

/// The invoke handler (debug builds add the §4.8.4 debug commands).
/// Longest diagnostics text accepted back from the page for saving.
pub const DIAG_SAVE_MAX_BYTES: usize = 512 * 1024;
const DIAG_HEADER: &str = "PasteWarden diagnostics (format 1)\n";

/// The diagnostics text (docs/spec/diagnostics.md). Still works when
/// `pw-work` does not answer: status and settings are then empty.
#[tauri::command]
pub async fn export_diagnostics(tx: State<'_, WorkerTx>) -> CmdResult<String> {
    let snap = ask(&tx, UiCommand::DiagSnapshot).await.unwrap_or_default();
    let crash = paste_warden_platform::store::data_dir()
        .ok()
        .and_then(|d| diagnostics::read_crash(&d));
    Ok(diagnostics::report(
        &snap,
        crash.as_deref(),
        diagnostics::wall_ms(),
    ))
}

/// Writes the text the user reviewed to the Downloads folder and returns
/// the path. Only our own format is accepted.
#[tauri::command]
pub fn save_diagnostics(text: String) -> CmdResult<String> {
    if text.len() > DIAG_SAVE_MAX_BYTES || !text.starts_with(DIAG_HEADER) {
        return Err(invalid("text"));
    }
    let dir = downloads_dir()
        .filter(|d| d.is_dir())
        .or_else(|| paste_warden_platform::store::data_dir().ok())
        .ok_or_else(|| CommandError::new("ui-desktop-diag-save-failed"))?;
    let stamp: String = diagnostics::iso_utc(diagnostics::wall_ms())
        .chars()
        .filter(char::is_ascii_digit)
        .take(14)
        .collect();
    let path = dir.join(format!("paste-warden-diagnostics-{stamp}.txt"));
    std::fs::write(&path, text.as_bytes())
        .map_err(|_| CommandError::new("ui-desktop-diag-save-failed"))?;
    Ok(path.display().to_string())
}

fn downloads_dir() -> Option<std::path::PathBuf> {
    let home = if cfg!(windows) {
        std::env::var_os("USERPROFILE")
    } else {
        std::env::var_os("HOME")
    }?;
    Some(std::path::PathBuf::from(home).join("Downloads"))
}

/// Forgets the recorded events and the crash file.
#[tauri::command]
pub fn clear_diagnostics() {
    diagnostics::clear();
    if let Ok(d) = paste_warden_platform::store::data_dir() {
        diagnostics::clear_crash(&d);
    }
}

/// "Check for new versions automatically" (docs/spec/update-check.md).
#[tauri::command]
pub async fn set_update_check(
    tx: State<'_, WorkerTx>,
    watch: State<'_, UpdateWatch>,
    enabled: bool,
) -> CmdResult<()> {
    ask(&tx, |r| UiCommand::SetUpdateCheck(enabled, r)).await??;
    watch.set_enabled(enabled);
    Ok(())
}

#[tauri::command]
pub fn get_update_status(watch: State<'_, UpdateWatch>) -> UpdateStatus {
    watch.status()
}

/// "Check now": asks once, whatever the setting. The answer arrives as an
/// `update-state` event.
#[tauri::command]
pub fn check_update_now(watch: State<'_, UpdateWatch>) -> bool {
    watch.check_now()
}

/// Opens one of the fixed links in the browser: `repo`, `site`, `issue`, or
/// `release` / `download` of the newer version that `pw-update` checked
/// (docs/spec/update-check.md). The page cannot pass a URL.
#[tauri::command]
pub fn open_link(watch: State<'_, UpdateWatch>, id: String) -> CmdResult<()> {
    let url = match id.as_str() {
        "repo" => Some(paste_warden_update::REPO_URL.to_owned()),
        "site" => Some(paste_warden_update::SITE_URL.to_owned()),
        "issue" => Some(diagnostics::ISSUE_URL.to_owned()),
        "release" => watch.release_url(),
        "download" => watch.download_url(),
        _ => return Err(invalid("id")),
    }
    .ok_or_else(|| CommandError::new("ui-desktop-update-none"))?;
    open_in_browser(&url)
}

pub(crate) fn open_in_browser(url: &str) -> CmdResult<()> {
    let (program, args) = browser_command(
        url,
        std::env::consts::OS,
        std::env::var_os("SystemRoot").or_else(|| std::env::var_os("WINDIR")),
    );
    std::process::Command::new(program)
        .args(args)
        .spawn()
        .map(|_| ())
        .map_err(|_| CommandError::new("ui-desktop-diag-open-failed"))
}

/// Opens the GitHub issue form ([`diagnostics::ISSUE_URL`], fixed) in the
/// default browser.
#[tauri::command]
pub fn open_issue_page() -> CmdResult<()> {
    let (program, args) = browser_command(
        diagnostics::ISSUE_URL,
        std::env::consts::OS,
        std::env::var_os("SystemRoot").or_else(|| std::env::var_os("WINDIR")),
    );
    std::process::Command::new(program)
        .args(args)
        .spawn()
        .map(|_| ())
        .map_err(|_| CommandError::new("ui-desktop-diag-open-failed"))
}

/// The program and arguments that open `url` in the default browser.
///
/// Windows: `explorer.exe <url>` does not treat a URL with a query string
/// (`?template=…`) as a URL and opens the Documents folder instead, so the
/// URL goes to the shell's protocol handler (`url.dll`) like a click on a
/// link would.
pub(crate) fn browser_command(
    url: &str,
    os: &str,
    system_root: Option<std::ffi::OsString>,
) -> (std::path::PathBuf, Vec<String>) {
    use std::path::PathBuf;
    match os {
        "windows" => {
            let root = system_root.map_or_else(|| PathBuf::from(r"C:\Windows"), PathBuf::from);
            (
                root.join("System32").join("rundll32.exe"),
                vec!["url.dll,FileProtocolHandler".to_owned(), url.to_owned()],
            )
        }
        "macos" => (PathBuf::from("/usr/bin/open"), vec![url.to_owned()]),
        _ => (PathBuf::from("xdg-open"), vec![url.to_owned()]),
    }
}

#[cfg(debug_assertions)]
pub fn handler<R: Runtime>() -> impl Fn(tauri::ipc::Invoke<R>) -> bool + Send + Sync + 'static {
    tauri::generate_handler![
        get_protection_status,
        get_settings,
        set_locale,
        set_theme,
        set_paste_guard,
        allowlist_add,
        allowlist_remove,
        complete_onboarding,
        register_secret,
        list_secrets,
        remove_secret,
        forget_secrets,
        unlock_keychain,
        get_autostart,
        set_autostart,
        get_pending_paste,
        paste_choice,
        restore,
        quit,
        restart,
        open_accessibility_settings,
        get_notification_state,
        open_notification_settings,
        request_notification_permission,
        send_test_notification,
        take_navigation,
        get_missed_notice,
        dismiss_missed_notice,
        export_diagnostics,
        save_diagnostics,
        clear_diagnostics,
        open_issue_page,
        set_update_check,
        get_update_status,
        check_update_now,
        open_link,
        debug_drop_hook,
        debug_restore_hook,
    ]
}

#[cfg(not(debug_assertions))]
pub fn handler<R: Runtime>() -> impl Fn(tauri::ipc::Invoke<R>) -> bool + Send + Sync + 'static {
    tauri::generate_handler![
        get_protection_status,
        get_settings,
        set_locale,
        set_theme,
        set_paste_guard,
        allowlist_add,
        allowlist_remove,
        complete_onboarding,
        register_secret,
        list_secrets,
        remove_secret,
        forget_secrets,
        unlock_keychain,
        get_autostart,
        set_autostart,
        get_pending_paste,
        paste_choice,
        restore,
        quit,
        restart,
        open_accessibility_settings,
        get_notification_state,
        open_notification_settings,
        request_notification_permission,
        send_test_notification,
        take_navigation,
        get_missed_notice,
        dismiss_missed_notice,
        export_diagnostics,
        save_diagnostics,
        clear_diagnostics,
        open_issue_page,
        set_update_check,
        get_update_status,
        check_update_now,
        open_link,
    ]
}

#[cfg(test)]
mod settings_url_tests {
    #[test]
    fn mac_notification_settings_point_at_our_bundle() {
        assert!(
            super::MAC_NOTIFICATION_SETTINGS_URL
                .ends_with(&format!("?id={}", crate::app::BUNDLE_ID))
        );
    }
}

#[cfg(test)]
mod browser_tests {
    use super::*;

    #[test]
    fn windows_opens_urls_through_the_protocol_handler_not_explorer() {
        let (program, args) =
            browser_command(diagnostics::ISSUE_URL, "windows", Some(r"D:\Win".into()));
        let program = program.to_string_lossy().replace('\\', "/");
        assert!(program.ends_with("System32/rundll32.exe"), "{program}");
        assert!(program.starts_with("D:"), "{program}");
        assert!(!program.to_lowercase().contains("explorer"));
        assert_eq!(
            args,
            ["url.dll,FileProtocolHandler", diagnostics::ISSUE_URL]
        );
        assert!(diagnostics::ISSUE_URL.contains("?template=bug_report.yml"));
    }

    #[test]
    fn other_systems_pass_the_url_as_one_argument() {
        for (os, prog) in [("macos", "/usr/bin/open"), ("linux", "xdg-open")] {
            let (program, args) = browser_command(diagnostics::ISSUE_URL, os, None);
            assert_eq!(program, std::path::Path::new(prog));
            assert_eq!(args, [diagnostics::ISSUE_URL]);
        }
    }
}
