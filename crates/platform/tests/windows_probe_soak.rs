//! Probe soak test (docs/plan/phase-4.md §4.4, hook health check): installs
//! the real [`PasteHook`], sends the tagged `VK_F24` probe once a second for
//! a few minutes and records which probes reached the hook. Written to
//! reproduce the false "paste protection lost" (`intercept=degraded
//! hook-lost`) reports of 2026-12-06.
//!
//! Next to the hook it installs an observer `WH_KEYBOARD_LL` hook (newer, so
//! earlier in the chain) that counts:
//!
//! - real key presses (`LLKHF_INJECTED` clear), so a missed probe can be told
//!   apart from a keyboard that does not reach us at all;
//! - our tagged probe, so a probe that reached our process but not the
//!   `PasteHook` callback is visible;
//! - a marker key: an unassigned virtual key (`MARK_VK`) injected with a
//!   different tag right after each probe and swallowed by the observer. If
//!   the marker arrives but the probe does not, something drops `VK_F24`
//!   specifically; if neither arrives, injected input as a whole is dropped
//!   (UIPI, another hook, a different input desktop).
//!
//! On every miss it prints the foreground executable name and whether it is
//! elevated (never the window title). Nothing touches the clipboard.
//!
//! Skipped unless `PW_SOAK=1`, so a plain `--ignored` run stays short.
//! `PW_SOAK_SECS` sets the duration (default 150). Quit PasteWarden first:
//! its own hook also swallows the tagged probe, and the newest of two hooks
//! answers both. Run from a normal (non-elevated) terminal on the desktop:
//!
//! ```sh
//! PW_SOAK=1 cargo test --release -p paste-warden-platform --test windows_probe_soak -- --ignored --nocapture
//! ```
#![cfg(windows)]
// The observer hook and the marker key need Win32 directly.
#![allow(unsafe_code)]

use std::sync::Arc;
use std::sync::atomic::{AtomicU32, AtomicU64, Ordering};
use std::sync::mpsc;
use std::time::{Duration, Instant};

use paste_warden_platform::gate::PasteGate;
use paste_warden_platform::windows::paste_hook::{
    HOOK_EVENT_QUEUE_LEN, HOOK_PROBE_DEADLINE_MS, PROBE_VK, SELF_INPUT_TAG,
};
use paste_warden_platform::windows::{HookMsg, PasteHook, foreground, send};
use windows::Win32::Foundation::{LPARAM, LRESULT, WPARAM};
use windows::Win32::System::LibraryLoader::GetModuleHandleW;
use windows::Win32::System::Threading::GetCurrentThreadId;
use windows::Win32::UI::Input::KeyboardAndMouse::{
    INPUT, INPUT_0, INPUT_KEYBOARD, KEYBD_EVENT_FLAGS, KEYBDINPUT, KEYEVENTF_KEYUP, SendInput,
    VIRTUAL_KEY,
};
use windows::Win32::UI::WindowsAndMessaging::{
    CallNextHookEx, GetMessageW, HC_ACTION, KBDLLHOOKSTRUCT, LLKHF_INJECTED, MSG,
    PostThreadMessageW, SetWindowsHookExW, UnhookWindowsHookEx, WH_KEYBOARD_LL, WM_KEYDOWN,
    WM_QUIT, WM_SYSKEYDOWN,
};

/// Time between probes (the app waits [`HOOK_PROBE_DEADLINE_MS`] for each).
const SOAK_INTERVAL: Duration = Duration::from_secs(1);
const SOAK_DEFAULT_SECS: u64 = 150;
/// After the deadline, keep waiting this long to tell a late answer from a
/// lost one.
const LATE_WAIT: Duration = Duration::from_secs(3);
/// Poll step while waiting for the probe answer and the marker.
const POLL: Duration = Duration::from_millis(2);
/// Unassigned virtual key (0x97–0x9F are unassigned), swallowed by the
/// observer so no application ever sees it.
const MARK_VK: u16 = 0x97;
/// Not [`SELF_INPUT_TAG`]: `PasteHook` lets the marker through untouched.
const MARK_TAG: usize = 0x5057_00FF;

static REAL_KEYS: AtomicU64 = AtomicU64::new(0);
static SEEN_PROBES: AtomicU64 = AtomicU64::new(0);
static SEEN_MARKS: AtomicU64 = AtomicU64::new(0);
static OTHER_INJECTED: AtomicU64 = AtomicU64::new(0);
static OBSERVER_THREAD: AtomicU32 = AtomicU32::new(0);

unsafe extern "system" fn observe(code: i32, wp: WPARAM, lp: LPARAM) -> LRESULT {
    if code == HC_ACTION as i32 {
        // SAFETY: for HC_ACTION, `lp` points at a KBDLLHOOKSTRUCT.
        let k = unsafe { &*(lp.0 as *const KBDLLHOOKSTRUCT) };
        let down = matches!(wp.0 as u32, WM_KEYDOWN | WM_SYSKEYDOWN);
        let injected = k.flags.0 & LLKHF_INJECTED.0 != 0;
        if k.dwExtraInfo == MARK_TAG && k.vkCode == u32::from(MARK_VK) {
            if down {
                SEEN_MARKS.fetch_add(1, Ordering::Relaxed);
            }
            return LRESULT(1);
        }
        if down {
            let counter = if !injected {
                &REAL_KEYS
            } else if k.dwExtraInfo == SELF_INPUT_TAG && k.vkCode == u32::from(PROBE_VK) {
                &SEEN_PROBES
            } else {
                &OTHER_INJECTED
            };
            counter.fetch_add(1, Ordering::Relaxed);
        }
    }
    // SAFETY: forwarding the unchanged arguments.
    unsafe { CallNextHookEx(None, code, wp, lp) }
}

/// Runs the observer hook on its own thread until [`stop_observer`].
fn start_observer() -> std::thread::JoinHandle<()> {
    let (ready_tx, ready_rx) = mpsc::sync_channel(1);
    let t = std::thread::spawn(move || {
        // SAFETY: our module and a HOOKPROC; this thread pumps messages.
        let hook = unsafe {
            let module = GetModuleHandleW(None).expect("module handle");
            SetWindowsHookExW(WH_KEYBOARD_LL, Some(observe), Some(module.into()), 0)
        }
        .expect("observer hook installs");
        // SAFETY: plain getter.
        OBSERVER_THREAD.store(unsafe { GetCurrentThreadId() }, Ordering::Release);
        ready_tx.send(()).unwrap();
        let mut msg = MSG::default();
        // SAFETY: standard message loop; hook callbacks run inside it.
        while unsafe { GetMessageW(&mut msg, None, 0, 0) }.0 > 0 {}
        // SAFETY: a hook installed by this thread.
        let _ = unsafe { UnhookWindowsHookEx(hook) };
    });
    ready_rx.recv().unwrap();
    t
}

fn stop_observer(t: std::thread::JoinHandle<()>) {
    let id = OBSERVER_THREAD.load(Ordering::Acquire);
    // SAFETY: posting to the observer's own queue.
    let _ = unsafe { PostThreadMessageW(id, WM_QUIT, WPARAM(0), LPARAM(0)) };
    let _ = t.join();
}

fn send_marker() -> bool {
    let key = |up: bool| INPUT {
        r#type: INPUT_KEYBOARD,
        Anonymous: INPUT_0 {
            ki: KEYBDINPUT {
                wVk: VIRTUAL_KEY(MARK_VK),
                wScan: 0,
                dwFlags: if up {
                    KEYEVENTF_KEYUP
                } else {
                    KEYBD_EVENT_FLAGS(0)
                },
                time: 0,
                dwExtraInfo: MARK_TAG,
            },
        },
    };
    let inputs = [key(false), key(true)];
    // SAFETY: a fully initialized slice of keyboard inputs.
    unsafe { SendInput(&inputs, size_of::<INPUT>() as i32) == 2 }
}

#[derive(Default)]
struct Tally {
    rounds: u64,
    answered: u64,
    missed: u64,
    /// Missed the deadline but answered within [`LATE_WAIT`].
    late: u64,
    /// Missed by `PasteHook`, but the observer saw the probe.
    missed_seen_by_observer: u64,
    /// Missed, and the marker did not arrive either.
    missed_marker_too: u64,
    /// Missed while real keys reached the observer in the same round.
    missed_with_real_keys: u64,
    worst_answer: Duration,
}

#[test]
#[ignore = "soak: installs a global keyboard hook for minutes and injects keys"]
fn probe_soak() {
    if std::env::var_os("PW_SOAK").is_none() {
        eprintln!("skipped: set PW_SOAK=1 to run the probe soak test");
        return;
    }
    let secs = std::env::var("PW_SOAK_SECS")
        .ok()
        .and_then(|s| s.parse().ok())
        .unwrap_or(SOAK_DEFAULT_SECS);
    let deadline = Duration::from_millis(HOOK_PROBE_DEADLINE_MS);

    let gate = Arc::new(PasteGate::new());
    let (tx, rx) = mpsc::sync_channel(HOOK_EVENT_QUEUE_LEN);
    let hook = PasteHook::start(Arc::clone(&gate), tx).expect("hook installs");
    let observer = start_observer();

    let started = Instant::now();
    let mut t = Tally::default();
    while started.elapsed() < Duration::from_secs(secs) {
        let round_start = Instant::now();
        while rx.try_recv().is_ok() {}
        let real0 = REAL_KEYS.load(Ordering::Relaxed);
        let probes0 = SEEN_PROBES.load(Ordering::Relaxed);
        let marks0 = SEEN_MARKS.load(Ordering::Relaxed);

        let sent_probe = send::send_probe();
        let sent_mark = send_marker();
        let mut answer = None;
        let mut mark_at = None;
        while round_start.elapsed() < LATE_WAIT && (answer.is_none() || mark_at.is_none()) {
            while let Ok(m) = rx.try_recv() {
                if m == HookMsg::ProbeAnswered && answer.is_none() {
                    answer = Some(round_start.elapsed());
                }
            }
            if mark_at.is_none() && SEEN_MARKS.load(Ordering::Relaxed) > marks0 {
                mark_at = Some(round_start.elapsed());
            }
            std::thread::sleep(POLL);
        }
        let real = REAL_KEYS.load(Ordering::Relaxed) - real0;
        let seen_probe = SEEN_PROBES.load(Ordering::Relaxed) - probes0;
        t.rounds += 1;
        let ms = |d: Option<Duration>| d.map(|d| d.as_millis());
        match answer {
            Some(d) if d < deadline => {
                t.answered += 1;
                t.worst_answer = t.worst_answer.max(d);
            }
            _ => {
                t.missed += 1;
                t.late += u64::from(answer.is_some());
                t.missed_seen_by_observer += u64::from(seen_probe > 0);
                t.missed_marker_too += u64::from(mark_at.is_none_or(|m| m >= deadline));
                t.missed_with_real_keys += u64::from(real > 0);
                let fg = foreground::current();
                eprintln!(
                    "[{:>4} s] MISS sent_probe={sent_probe} sent_mark={sent_mark}                      answer_ms={:?} marker_ms={:?} observer_probe={seen_probe}                      real_keys={real} installed={} fg={:?} elevated={:?}",
                    started.elapsed().as_secs(),
                    ms(answer),
                    ms(mark_at),
                    hook.is_installed(),
                    fg.as_ref().and_then(|f| f.process.clone()),
                    fg.as_ref().map(|f| f.elevated),
                );
            }
        }
        if let Some(rest) = SOAK_INTERVAL.checked_sub(round_start.elapsed()) {
            std::thread::sleep(rest);
        }
    }
    stop_observer(observer);
    eprintln!(
        "rounds={} answered={} missed={} (late {}, observer saw probe {}, marker lost too {}, \
         real keys arrived {}) worst_answer={} ms real_keys_total={} other_injected={} \
         callback_max={} µs",
        t.rounds,
        t.answered,
        t.missed,
        t.late,
        t.missed_seen_by_observer,
        t.missed_marker_too,
        t.missed_with_real_keys,
        t.worst_answer.as_millis(),
        REAL_KEYS.load(Ordering::Relaxed),
        OTHER_INJECTED.load(Ordering::Relaxed),
        hook.max_callback_us(),
    );
    assert_eq!(t.missed, 0, "probes missed; see the MISS lines above");
}
