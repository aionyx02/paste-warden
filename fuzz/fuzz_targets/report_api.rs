#![no_main]
//! The WASM / JS boundary: options JSON and `mask(text, report_json)` both come
//! from callers that may be compromised pages.
use libfuzzer_sys::fuzz_target;
use paste_warden_report::{AnalyzeOptions, mask_with_report_json};

fuzz_target!(|data: &[u8]| {
    let split = data.first().map_or(0, |&b| usize::from(b)).min(data.len());
    let (a, b) = data.split_at(split);
    let text = String::from_utf8_lossy(a);
    let json = String::from_utf8_lossy(b);
    let _ = AnalyzeOptions::parse(&json);
    let _ = mask_with_report_json(&text, &json, "en");
});
