//! `pw-update`: is there a newer release? (docs/spec/update-check.md)
//!
//! First check [`UPDATE_FIRST_CHECK_DELAY_MS`] after start, then every
//! [`UPDATE_CHECK_INTERVAL_MS`], only while "check automatically" is on; the
//! "Check now" button asks once whatever the setting. Nothing is downloaded:
//! the settings page and the tray open the URL in the browser.

use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::mpsc::{Receiver, RecvTimeoutError, Sender, channel};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

use paste_warden_update::net::CheckError;
use paste_warden_update::{
    Outcome, Release, Target, UPDATE_CHECK_INTERVAL_MS, UPDATE_FIRST_CHECK_DELAY_MS,
};
use serde::Serialize;
use tauri::{AppHandle, Emitter, Runtime};

use crate::diag;
use crate::ui::WorkerTx;
use crate::worker::UiCommand;

/// Event with an [`UpdateStatus`].
pub const EVENT_UPDATE: &str = "update-state";

/// Why a check runs.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Trigger {
    /// The timer: only when "check automatically" is on.
    Scheduled,
    /// The user clicked "Check now".
    Manual,
}

/// `get_update_status` / event `update-state`.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateStatus {
    pub current: &'static str,
    pub enabled: bool,
    pub checking: bool,
    /// Wall clock, ms since the Unix epoch.
    pub last_checked_ms: Option<u64>,
    /// The last check got no answer (offline, rate limit).
    pub failed: bool,
    /// A newer version, if any.
    pub latest: Option<String>,
    /// The release has an installer for this machine.
    pub has_download: bool,
}

struct State {
    checking: bool,
    last_checked_ms: Option<u64>,
    failed: bool,
    latest: Option<Release>,
}

/// Shared by the thread, the commands and the tray.
#[derive(Clone)]
pub struct UpdateWatch {
    enabled: Arc<AtomicBool>,
    state: Arc<Mutex<State>>,
    tx: Arc<Mutex<Option<Sender<()>>>>,
}

impl UpdateWatch {
    pub fn new(enabled: bool) -> Self {
        UpdateWatch {
            enabled: Arc::new(AtomicBool::new(enabled)),
            state: Arc::new(Mutex::new(State {
                checking: false,
                last_checked_ms: None,
                failed: false,
                latest: None,
            })),
            tx: Arc::new(Mutex::new(None)),
        }
    }

    fn lock(&self) -> std::sync::MutexGuard<'_, State> {
        self.state
            .lock()
            .unwrap_or_else(std::sync::PoisonError::into_inner)
    }

    pub fn set_enabled(&self, on: bool) {
        self.enabled.store(on, Ordering::SeqCst);
    }

    pub fn status(&self) -> UpdateStatus {
        let s = self.lock();
        UpdateStatus {
            current: env!("CARGO_PKG_VERSION"),
            enabled: self.enabled.load(Ordering::SeqCst),
            checking: s.checking,
            last_checked_ms: s.last_checked_ms,
            failed: s.failed,
            latest: s.latest.as_ref().map(|r| r.version.clone()),
            has_download: s.latest.as_ref().is_some_and(|r| r.download_url.is_some()),
        }
    }

    /// The release page of the newer version.
    pub fn release_url(&self) -> Option<String> {
        self.lock().latest.as_ref().map(|r| r.page_url.clone())
    }

    /// The installer for this machine, else the release page.
    pub fn download_url(&self) -> Option<String> {
        self.lock()
            .latest
            .as_ref()
            .map(|r| r.download_url.clone().unwrap_or_else(|| r.page_url.clone()))
    }

    /// Asks `pw-update` to check now.
    pub fn check_now(&self) -> bool {
        let tx = self
            .tx
            .lock()
            .unwrap_or_else(std::sync::PoisonError::into_inner);
        tx.as_ref().is_some_and(|t| t.send(()).is_ok())
    }

    /// One check. A scheduled one with the setting off returns without
    /// calling `fetch`: no request at all (spec principle 6).
    pub fn check(
        &self,
        trigger: Trigger,
        now_ms: u64,
        fetch: impl FnOnce() -> Result<Outcome, CheckError>,
    ) -> Option<Release> {
        if trigger == Trigger::Scheduled && !self.enabled.load(Ordering::SeqCst) {
            return None;
        }
        self.lock().checking = true;
        let result = fetch();
        let mut s = self.lock();
        s.checking = false;
        s.last_checked_ms = Some(now_ms);
        match result {
            Ok(Outcome::Available(r)) => {
                s.failed = false;
                s.latest = Some(r.clone());
                Some(r)
            }
            Ok(Outcome::UpToDate) => {
                s.failed = false;
                s.latest = None;
                None
            }
            Err(_) => {
                // Keep what an earlier check found.
                s.failed = true;
                None
            }
        }
    }
}

/// Starts `pw-update`.
pub fn start<R: Runtime>(app: &AppHandle<R>, watch: UpdateWatch) {
    let (tx, rx) = channel::<()>();
    *watch
        .tx
        .lock()
        .unwrap_or_else(std::sync::PoisonError::into_inner) = Some(tx);
    let app = app.clone();
    let target = paste_warden_update::current_desktop_target().unwrap_or(Target::LinuxDeb);
    let spawned = std::thread::Builder::new()
        .name("pw-update".into())
        .spawn(move || run(&app, &watch, &rx, target));
    if spawned.is_err() {
        diag!("update watcher not started");
    }
}

fn run<R: Runtime>(app: &AppHandle<R>, watch: &UpdateWatch, rx: &Receiver<()>, target: Target) {
    let mut due = Instant::now() + Duration::from_millis(UPDATE_FIRST_CHECK_DELAY_MS);
    loop {
        let trigger = match rx.recv_timeout(due.saturating_duration_since(Instant::now())) {
            Ok(()) => Trigger::Manual,
            Err(RecvTimeoutError::Timeout) => {
                due = Instant::now() + Duration::from_millis(UPDATE_CHECK_INTERVAL_MS);
                Trigger::Scheduled
            }
            Err(RecvTimeoutError::Disconnected) => return,
        };
        if trigger == Trigger::Scheduled && !watch.status().enabled {
            continue;
        }
        watch.lock().checking = true;
        let _ = app.emit(EVENT_UPDATE, watch.status());
        let found = watch.check(trigger, crate::diagnostics::wall_ms(), || {
            paste_warden_update::net::fetch_latest(env!("CARGO_PKG_VERSION"), target)
        });
        let status = watch.status();
        diag!(
            "update check: {}",
            if status.failed {
                "failed"
            } else if status.latest.is_some() {
                "newer"
            } else {
                "latest"
            }
        );
        let _ = app.emit(EVENT_UPDATE, status);
        if let Some(r) = found
            && let Some(tx) = tauri::Manager::try_state::<WorkerTx>(app)
        {
            tx.send(UiCommand::UpdateFound { version: r.version });
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn newer() -> Release {
        Release {
            version: "9.0.0".into(),
            page_url: format!("{}v9.0.0", paste_warden_update::RELEASE_PAGE_PREFIX),
            download_url: None,
        }
    }

    #[test]
    fn off_means_no_request_unless_the_user_asks() {
        let w = UpdateWatch::new(false);
        let mut called = 0;
        assert_eq!(
            w.check(Trigger::Scheduled, 1, || {
                called += 1;
                Ok(Outcome::UpToDate)
            }),
            None
        );
        assert_eq!(called, 0, "no request with the setting off");
        assert_eq!(w.status().last_checked_ms, None);
        // "Check now" asks once.
        let found = w.check(Trigger::Manual, 2, || {
            called += 1;
            Ok(Outcome::Available(newer()))
        });
        assert_eq!(called, 1);
        assert_eq!(found, Some(newer()));
        let s = w.status();
        assert_eq!(s.latest.as_deref(), Some("9.0.0"));
        assert!(!s.has_download && !s.enabled);
        // No installer for this machine: the download goes to the release page.
        assert_eq!(w.download_url(), Some(newer().page_url));
    }

    #[test]
    fn a_failed_check_keeps_the_known_release() {
        let w = UpdateWatch::new(true);
        w.check(Trigger::Scheduled, 1, || Ok(Outcome::Available(newer())));
        w.check(Trigger::Scheduled, 2, || Err(CheckError::Network));
        let s = w.status();
        assert!(s.failed);
        assert_eq!(s.latest.as_deref(), Some("9.0.0"));
        assert_eq!(s.last_checked_ms, Some(2));
        // Up to date (e.g. after updating) clears it.
        w.check(Trigger::Scheduled, 3, || Ok(Outcome::UpToDate));
        assert_eq!(w.status().latest, None);
        assert!(!w.status().failed);
    }
}
