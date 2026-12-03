#![no_main]
//! Rule files as data (detection-rules.md §5): an arbitrary file must fail to load,
//! not panic or blow up regex compilation.
use libfuzzer_sys::fuzz_target;
use paste_warden_rules::command::DataSignal;
use paste_warden_rules::secret;

fuzz_target!(|data: &[u8]| {
    let text = String::from_utf8_lossy(data);
    let _ = secret::load([("fuzz.json", text.as_ref())]);
    let _ = secret::parse_bip39_words(&text);
    let signal = DataSignal {
        id: "fuzz".into(),
        pattern: text.chars().take(512).collect(),
        reason: "cmd-reason-download-exec".into(),
    };
    let _ = signal.compile();
});
