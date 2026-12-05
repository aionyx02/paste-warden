//! Diagnostics export (docs/spec/diagnostics.md): the latest events in
//! memory, a crash file with source locations only, and the format-1 text
//! the settings page shows before the user copies or saves it.
//!
//! Event and field names are `&'static str`; every value goes through
//! [`sanitize`], so no sentence, clipboard text or window title can end up
//! in an export (P3 / P4, THREAT_MODEL T14).

use std::collections::VecDeque;
use std::fmt::Write as _;
use std::path::{Path, PathBuf};
use std::sync::Mutex;

/// Events kept in memory; older ones are dropped and counted.
pub const DIAG_MAX_EVENTS: usize = 500;
/// Longest field value, or item of a `,` list, after [`sanitize`].
pub const DIAG_VALUE_MAX_CHARS: usize = 80;
/// Longest whole field value (a `,` list of ids).
pub const DIAG_FIELD_MAX_CHARS: usize = 480;
/// Lines kept in [`CRASH_FILE`].
pub const CRASH_MAX_LINES: usize = 5;
/// In the data directory.
pub const CRASH_FILE: &str = "crash.txt";
/// The GitHub issue form (`.github/ISSUE_TEMPLATE/bug_report.yml`).
pub const ISSUE_URL: &str =
    "https://github.com/aionyx02/paste-warden/issues/new?template=bug_report.yml";

struct Event {
    at_ms: u64,
    name: &'static str,
    fields: Vec<(&'static str, String)>,
}

/// The in-memory ring of events.
pub struct DiagLog {
    events: VecDeque<Event>,
    dropped: u64,
    cap: usize,
}

impl DiagLog {
    pub const fn new(cap: usize) -> Self {
        DiagLog {
            events: VecDeque::new(),
            dropped: 0,
            cap,
        }
    }

    pub fn record(&mut self, at_ms: u64, name: &'static str, fields: &[(&'static str, &str)]) {
        if self.cap == 0 {
            self.dropped += 1;
            return;
        }
        while self.events.len() >= self.cap {
            self.events.pop_front();
            self.dropped += 1;
        }
        self.events.push_back(Event {
            at_ms,
            name,
            fields: fields
                .iter()
                .map(|(k, v)| (*k, sanitize_field(v)))
                .collect(),
        });
    }

    pub fn clear(&mut self) {
        self.events.clear();
        self.dropped = 0;
    }

    pub fn len(&self) -> usize {
        self.events.len()
    }

    pub fn is_empty(&self) -> bool {
        self.events.is_empty()
    }

    fn render(&self, out: &mut String) {
        if self.dropped > 0 {
            let _ = writeln!(out, "dropped={}", self.dropped);
        }
        if self.events.is_empty() {
            out.push_str("none\n");
            return;
        }
        for e in &self.events {
            out.push_str(&iso_utc(e.at_ms));
            out.push(' ');
            out.push_str(e.name);
            for (k, v) in &e.fields {
                let _ = write!(out, " {k}={v}");
            }
            out.push('\n');
        }
    }
}

static LOG: Mutex<DiagLog> = Mutex::new(DiagLog::new(DIAG_MAX_EVENTS));

fn log() -> std::sync::MutexGuard<'static, DiagLog> {
    LOG.lock()
        .unwrap_or_else(std::sync::PoisonError::into_inner)
}

/// Records an event now (wall clock).
pub fn event(name: &'static str, fields: &[(&'static str, &str)]) {
    log().record(wall_ms(), name, fields);
}

/// Forgets every recorded event ("clear" on the settings page).
pub fn clear() {
    log().clear();
}

pub fn wall_ms() -> u64 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map_or(0, |d| u64::try_from(d.as_millis()).unwrap_or(u64::MAX))
}

/// Keeps `A–Z a–z 0–9 . _ : / @ + - ,`, replaces anything else with `_`,
/// cuts at [`DIAG_VALUE_MAX_CHARS`]; empty becomes `-`.
pub fn sanitize(v: &str) -> String {
    let s: String = v
        .chars()
        .take(DIAG_VALUE_MAX_CHARS)
        .map(|c| {
            if c.is_ascii_alphanumeric() || ".:/@+-,_".contains(c) {
                c
            } else {
                '_'
            }
        })
        .collect();
    if s.is_empty() { "-".to_owned() } else { s }
}

/// [`sanitize`] on each `,` item, at most [`DIAG_FIELD_MAX_CHARS`] in all.
pub fn sanitize_field(v: &str) -> String {
    let joined: Vec<String> = v.split(',').map(sanitize).collect();
    joined
        .join(",")
        .chars()
        .take(DIAG_FIELD_MAX_CHARS)
        .collect()
}

/// Joins values with `,` (`-` when there are none).
pub fn list<I: IntoIterator<Item = S>, S: AsRef<str>>(items: I) -> String {
    let v: Vec<String> = items.into_iter().map(|s| s.as_ref().to_owned()).collect();
    if v.is_empty() {
        "-".to_owned()
    } else {
        v.join(",")
    }
}

/// `2026-12-06T08:30:00.000Z`.
pub fn iso_utc(ms: u64) -> String {
    let secs = ms / 1000;
    let days = i64::try_from(secs / 86_400).unwrap_or(0);
    let rem = secs % 86_400;
    // Howard Hinnant's civil_from_days.
    let z = days + 719_468;
    let era = z.div_euclid(146_097);
    let doe = z - era * 146_097;
    let yoe = (doe - doe / 1460 + doe / 36_524 - doe / 146_096) / 365;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let d = doy - (153 * mp + 2) / 5 + 1;
    let m = if mp < 10 { mp + 3 } else { mp - 9 };
    let y = yoe + era * 400 + i64::from(m <= 2);
    format!(
        "{y:04}-{m:02}-{d:02}T{:02}:{:02}:{:02}.{:03}Z",
        rem / 3600,
        rem % 3600 / 60,
        rem % 60,
        ms % 1000
    )
}

/// What the worker knows when the user exports: `key=value` lines.
#[derive(Debug, Default, Clone)]
pub struct Snapshot {
    pub status: Vec<(&'static str, String)>,
    pub settings: Vec<(&'static str, String)>,
}

/// The format-1 text (docs/spec/diagnostics.md).
pub fn report(snapshot: &Snapshot, crash: Option<&str>, generated_ms: u64) -> String {
    let mut out = String::new();
    out.push_str("PasteWarden diagnostics (format 1)\n");
    out.push_str("product: desktop\n");
    let _ = writeln!(out, "version: {}", env!("CARGO_PKG_VERSION"));
    let _ = writeln!(
        out,
        "platform: {} {}",
        std::env::consts::OS,
        std::env::consts::ARCH
    );
    let _ = writeln!(out, "generated: {}", iso_utc(generated_ms));
    for (title, lines) in [
        ("status", &snapshot.status),
        ("settings", &snapshot.settings),
    ] {
        let _ = writeln!(out, "\n[{title}]");
        if lines.is_empty() {
            out.push_str("none\n");
        }
        for (k, v) in lines {
            let _ = writeln!(out, "{k}={}", sanitize(v));
        }
    }
    out.push_str("\n[events]\n");
    log().render(&mut out);
    out.push_str("\n[crash]\n");
    match crash.map(str::trim).filter(|c| !c.is_empty()) {
        Some(c) => {
            for line in c.lines() {
                // The file is ours, but it sits in the data directory: keep
                // only what we write (`<time> <version> <thread> <file:line>`).
                let clean: Vec<String> = line.split_whitespace().take(4).map(sanitize).collect();
                let _ = writeln!(out, "{}", clean.join(" "));
            }
        }
        None => out.push_str("none\n"),
    }
    out
}

pub fn crash_path(dir: &Path) -> PathBuf {
    dir.join(CRASH_FILE)
}

/// The crash file, if any (at most a few lines).
pub fn read_crash(dir: &Path) -> Option<String> {
    let text = std::fs::read_to_string(crash_path(dir)).ok()?;
    Some(text.chars().take(4096).collect())
}

pub fn clear_crash(dir: &Path) {
    let _ = std::fs::remove_file(crash_path(dir));
}

/// One crash line: time, version, thread, source location. Never the panic
/// message: it may be built from values (docs/spec/diagnostics.md).
pub fn crash_line(at_ms: u64, thread: Option<&str>, location: Option<(&str, u32)>) -> String {
    let loc = location.map_or_else(|| "-".to_owned(), |(f, l)| format!("{f}:{l}"));
    format!(
        "{} {} {} {}",
        iso_utc(at_ms),
        env!("CARGO_PKG_VERSION"),
        sanitize(thread.unwrap_or("-")),
        sanitize(&loc)
    )
}

/// Appends `line` to the crash file, keeping the last [`CRASH_MAX_LINES`].
pub fn append_crash(dir: &Path, line: &str) {
    let path = crash_path(dir);
    let old = std::fs::read_to_string(&path).unwrap_or_default();
    let mut lines: Vec<&str> = old.lines().filter(|l| !l.trim().is_empty()).collect();
    lines.push(line);
    let keep = lines.len().saturating_sub(CRASH_MAX_LINES);
    let text = lines[keep..].join("\n") + "\n";
    let _ = std::fs::create_dir_all(dir);
    let _ = std::fs::write(&path, text);
}

/// Adds a crash line on every panic, then runs the previous hook.
pub fn install_panic_hook(dir: PathBuf) {
    let previous = std::panic::take_hook();
    std::panic::set_hook(Box::new(move |info| {
        let line = crash_line(
            wall_ms(),
            std::thread::current().name(),
            info.location().map(|l| (l.file(), l.line())),
        );
        append_crash(&dir, &line);
        previous(info);
    }));
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn sanitize_keeps_codes_only() {
        assert_eq!(sanitize("clickfix.powershell"), "clickfix.powershell");
        assert_eq!(sanitize("notepad.exe"), "notepad.exe");
        assert_eq!(sanitize(""), "-");
        assert_eq!(sanitize("my secret 身分證"), "my_secret____");
        assert_eq!(sanitize("a=b\nc"), "a_b_c");
        assert_eq!(sanitize(&"x".repeat(200)).len(), DIAG_VALUE_MAX_CHARS);
        let ids = ["cmd-reason-powershell"; 10].join(",");
        assert_eq!(sanitize_field(&ids), ids, "each id is capped, not the list");
        assert_eq!(
            sanitize_field(&"a,".repeat(400)).len(),
            DIAG_FIELD_MAX_CHARS
        );
        assert_eq!(sanitize_field("a b,,c"), "a_b,-,c");
    }

    #[test]
    fn ring_drops_oldest_and_counts() {
        let mut l = DiagLog::new(3);
        for i in 0..5 {
            l.record(i, "e", &[("n", &i.to_string())]);
        }
        assert_eq!(l.len(), 3);
        let mut out = String::new();
        l.render(&mut out);
        assert!(out.starts_with("dropped=2\n"), "{out}");
        assert!(out.contains(" e n=2\n") && out.contains(" e n=4\n") && !out.contains("n=1\n"));
        l.clear();
        let mut out = String::new();
        l.render(&mut out);
        assert_eq!(out, "none\n");
    }

    #[test]
    fn iso_utc_known_dates() {
        assert_eq!(iso_utc(0), "1970-01-01T00:00:00.000Z");
        assert_eq!(iso_utc(951_782_400_123), "2000-02-29T00:00:00.123Z");
        assert_eq!(iso_utc(1_796_545_800_000), "2026-12-06T08:30:00.000Z");
    }

    #[test]
    fn crash_file_keeps_last_lines_without_messages() {
        let dir = std::env::temp_dir().join(format!("pw-diag-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        for i in 0..7 {
            append_crash(
                &dir,
                &crash_line(i, Some("pw-work"), Some(("src/worker.rs", 10))),
            );
        }
        let text = read_crash(&dir).unwrap();
        assert_eq!(text.lines().count(), CRASH_MAX_LINES);
        assert!(text.contains("pw-work src/worker.rs:10"));
        let r = report(&Snapshot::default(), Some(&text), 0);
        assert!(r.contains("[crash]\n1970-01-01T00:00:00.002Z"), "{r}");
        clear_crash(&dir);
        assert!(read_crash(&dir).is_none());
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn report_has_every_section() {
        let s = Snapshot {
            status: vec![("watch", "active".into())],
            settings: vec![("theme", "dark mode".into())],
        };
        let r = report(&s, None, 0);
        for part in [
            "PasteWarden diagnostics (format 1)\n",
            "product: desktop\n",
            "\n[status]\nwatch=active\n",
            "\n[settings]\ntheme=dark_mode\n",
            "\n[events]\n",
            "\n[crash]\nnone\n",
        ] {
            assert!(r.contains(part), "{part:?} in {r}");
        }
    }
}
