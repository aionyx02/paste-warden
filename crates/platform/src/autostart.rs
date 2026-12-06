//! Launch at login (docs/plan/phase-4.md §4.11).
//!
//! - Windows: `HKCU\Software\Microsoft\Windows\CurrentVersion\Run` (current
//!   user only, no admin).
//! - macOS 13+: `SMAppService.mainApp`, listed under System Settings →
//!   General → Login Items → "Open at Login". macOS 11–12: a LaunchAgent in
//!   `~/Library/LaunchAgents`.
//! - Linux: an XDG autostart `.desktop` file in `~/.config/autostart`.
//!
//! The OS keeps the state: the settings page reads it with [`is_enabled`]
//! (the user may also change it in the OS) and writes it with
//! [`set_enabled`]. Errors carry no paths.

use auto_launch::{AutoLaunch, AutoLaunchBuilder};

/// Name of the login item / Run value / `.desktop` file.
pub const AUTOSTART_NAME: &str = "PasteWarden";

/// Launch at login could not be read or changed.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum AutostartError {
    /// The running executable's path is unknown.
    NoExecutable,
    /// The OS refused or failed.
    Platform,
}

impl AutostartError {
    /// Fluent message id.
    pub fn message_id(self) -> &'static str {
        match self {
            AutostartError::NoExecutable | AutostartError::Platform => "ui-desktop-error-autostart",
        }
    }
}

fn launcher() -> Result<AutoLaunch, AutostartError> {
    let exe = std::env::current_exe().map_err(|_| AutostartError::NoExecutable)?;
    let path = exe.to_str().ok_or(AutostartError::NoExecutable)?;
    let mut b = AutoLaunchBuilder::new();
    b.set_app_name(AUTOSTART_NAME).set_app_path(path);
    #[cfg(windows)]
    b.set_windows_enable_mode(auto_launch::WindowsEnableMode::CurrentUser);
    #[cfg(target_os = "macos")]
    b.set_macos_launch_mode(if crate::macos::version::at_least(13, 0) {
        auto_launch::MacOSLaunchMode::SMAppService
    } else {
        auto_launch::MacOSLaunchMode::LaunchAgent
    });
    b.build().map_err(|_| AutostartError::Platform)
}

/// Whether the OS will start PasteWarden at login.
pub fn is_enabled() -> Result<bool, AutostartError> {
    launcher()?
        .is_enabled()
        .map_err(|_| AutostartError::Platform)
}

/// Turns launch at login on or off. Idempotent.
pub fn set_enabled(on: bool) -> Result<(), AutostartError> {
    let l = launcher()?;
    let now = l.is_enabled().unwrap_or(!on);
    if now == on {
        return Ok(());
    }
    if on { l.enable() } else { l.disable() }.map_err(|_| AutostartError::Platform)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn errors_are_message_ids() {
        assert_eq!(
            AutostartError::Platform.message_id(),
            "ui-desktop-error-autostart"
        );
        assert_eq!(
            AutostartError::NoExecutable.message_id(),
            "ui-desktop-error-autostart"
        );
    }

    /// Registers the test binary as a login item, then removes it. By hand
    /// only (it changes the OS state).
    #[test]
    #[ignore]
    fn real_toggle_round_trip() {
        let before = is_enabled().unwrap();
        set_enabled(!before).unwrap();
        assert_eq!(is_enabled().unwrap(), !before);
        set_enabled(before).unwrap();
        assert_eq!(is_enabled().unwrap(), before);
    }
}
