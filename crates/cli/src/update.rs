//! `paste-warden update-check` (docs/spec/update-check.md). The CLI never
//! checks on its own: agent hooks run it on every tool call.

use paste_warden_core::Arg;
use paste_warden_i18n::Localizer;
use paste_warden_update::Outcome;
use paste_warden_update::net::CheckError;

use crate::l10n::t;

/// Exit code when a newer release exists.
pub const EXIT_UPDATE_AVAILABLE: u8 = 10;

/// The text (human or JSON) and the exit code.
pub fn render(current: &str, outcome: &Outcome, json: bool, l10n: &Localizer) -> (String, u8) {
    let code = match outcome {
        Outcome::UpToDate => 0,
        Outcome::Available(_) => EXIT_UPDATE_AVAILABLE,
    };
    if json {
        let v = match outcome {
            Outcome::UpToDate => serde_json::json!({
                "current": current,
                "latest": null,
                "update_available": false,
                "release_url": null,
                "download_url": null,
            }),
            Outcome::Available(r) => serde_json::json!({
                "current": current,
                "latest": r.version,
                "update_available": true,
                "release_url": r.page_url,
                "download_url": r.download_url,
            }),
        };
        return (serde_json::to_string_pretty(&v).unwrap_or_default(), code);
    }
    let s = |v: &str| Arg::Str(v.to_owned());
    let text = match outcome {
        Outcome::UpToDate => t(l10n, "cli-update-latest", &[("current", s(current))]),
        Outcome::Available(r) => {
            let mut text = t(
                l10n,
                "cli-update-available",
                &[
                    ("latest", s(&r.version)),
                    ("current", s(current)),
                    ("page", s(&r.page_url)),
                ],
            );
            if let Some(d) = &r.download_url {
                text.push('\n');
                text.push_str(&t(l10n, "cli-update-download", &[("url", s(d))]));
            }
            text
        }
    };
    (text, code)
}

pub fn render_error(e: CheckError, l10n: &Localizer) -> String {
    let code = match e {
        CheckError::Network => "network".to_owned(),
        CheckError::Status(n) => format!("http_status {n}"),
    };
    t(l10n, "cli-update-failed", &[("code", Arg::Str(code))])
}

#[cfg(test)]
mod tests {
    use super::*;
    use paste_warden_update::Release;

    fn l10n() -> Localizer {
        Localizer::new("en")
    }

    #[test]
    fn up_to_date_and_available_exit_codes_and_text() {
        let l = l10n();
        let (text, code) = render("0.1.4", &Outcome::UpToDate, false, &l);
        assert_eq!(code, 0);
        assert!(
            text.contains("latest version") && text.contains("0.1.4"),
            "{text}"
        );
        let r = Release {
            version: "0.2.0".into(),
            page_url: "https://github.com/aionyx02/paste-warden/releases/tag/v0.2.0".into(),
            download_url: Some(
                "https://github.com/aionyx02/paste-warden/releases/download/v0.2.0/PasteWarden_0.2.0_aarch64.dmg"
                    .into(),
            ),
        };
        let (text, code) = render("0.1.4", &Outcome::Available(r.clone()), false, &l);
        assert_eq!(code, EXIT_UPDATE_AVAILABLE);
        assert!(
            text.contains("0.2.0") && text.contains(&r.page_url),
            "{text}"
        );
        assert!(text.contains(r.download_url.as_deref().unwrap()), "{text}");
        let (json, _) = render("0.1.4", &Outcome::Available(r), true, &l);
        let v: serde_json::Value = serde_json::from_str(&json).unwrap();
        assert_eq!(v["update_available"], true);
        assert_eq!(v["latest"], "0.2.0");
    }

    #[test]
    fn errors_carry_a_code_only() {
        let text = render_error(CheckError::Status(403), &l10n());
        assert!(text.contains("http_status 403"), "{text}");
    }
}
