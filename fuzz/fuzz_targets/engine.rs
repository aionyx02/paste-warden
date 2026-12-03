#![no_main]
//! The main entry points: `Engine::analyze` (every detector at once) and
//! `Engine::masked`, plus the UTF-8 → UTF-16 offset conversion at the JS boundary.
use libfuzzer_sys::fuzz_target;
use paste_warden_core::{Context, Engine, text};

fuzz_target!(|data: &[u8]| {
    let text = String::from_utf8_lossy(data);
    let engine = Engine::default();
    let report = engine.analyze(&text, &Context::default());
    let _ = engine.masked(&text, &report, "…");
    // Any byte offset, on a char boundary or not.
    for i in [0, 1, data.len() / 2, data.len(), data.len() + 7] {
        let u = text::byte_to_utf16(&text, i);
        assert!(u <= text::utf16_len(&text));
    }
});
