//! Is there a newer PasteWarden release? (docs/spec/update-check.md)
//!
//! One `GET` of GitHub's "latest release" (no cookies, no ids, no user data),
//! then strict checks on what came back: a `v<semver>` tag, and download and
//! release-page URLs under this repository's fixed prefixes. Anything else
//! counts as "no update". This crate never downloads or runs a file; callers
//! only open the URL in the browser when the user clicks.
//!
//! The parsing and comparing here is pure; the request is behind the `net`
//! feature ([`net::fetch_latest`]).
#![forbid(unsafe_code)]

use serde::Deserialize;

#[cfg(feature = "net")]
pub mod net;

/// GitHub's latest stable (non-prerelease) release of this repository.
pub const LATEST_RELEASE_API: &str =
    "https://api.github.com/repos/aionyx02/paste-warden/releases/latest";
/// Every download URL must start with this, followed by the tag and `/`.
pub const DOWNLOAD_PREFIX: &str = "https://github.com/aionyx02/paste-warden/releases/download/";
/// The release page is exactly this followed by the tag.
pub const RELEASE_PAGE_PREFIX: &str = "https://github.com/aionyx02/paste-warden/releases/tag/";
/// The project page and the docs site, for "About".
pub const REPO_URL: &str = "https://github.com/aionyx02/paste-warden";
pub const SITE_URL: &str = "https://aionyx02.github.io/paste-warden/";

/// First check this long after the app starts.
pub const UPDATE_FIRST_CHECK_DELAY_MS: u64 = 60_000;
/// Then once per day.
pub const UPDATE_CHECK_INTERVAL_MS: u64 = 24 * 60 * 60 * 1000;
/// Whole request, connect included.
pub const UPDATE_TIMEOUT_MS: u64 = 10_000;
/// The response is a few KiB; anything bigger is not GitHub's answer.
pub const UPDATE_MAX_BODY_BYTES: usize = 256 * 1024;
/// Assets looked at per release (a release has about ten).
pub const MAX_ASSETS: usize = 64;

/// Which installer a platform should download.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Target {
    /// Installed with the MSI (under Program Files).
    WindowsMsi,
    /// Installed with the NSIS `-setup.exe` (per user).
    WindowsSetup,
    MacDmg,
    /// Running from an AppImage (`$APPIMAGE` is set).
    LinuxAppImage,
    LinuxDeb,
    /// The Chrome / Edge extension zip.
    ChromeEdgeZip,
}

impl Target {
    fn matches(self, name: &str) -> bool {
        name.starts_with("PasteWarden_")
            && match self {
                Target::WindowsMsi => name.ends_with(".msi"),
                Target::WindowsSetup => name.ends_with("-setup.exe"),
                Target::MacDmg => name.ends_with(".dmg"),
                Target::LinuxAppImage => name.ends_with(".AppImage"),
                Target::LinuxDeb => name.ends_with(".deb"),
                Target::ChromeEdgeZip => name.ends_with("_chrome-edge.zip"),
            }
    }
}

/// The desktop installer to offer on this machine. Windows: the MSI installs
/// under Program Files, the NSIS setup per user, so the running exe's folder
/// tells which one the user has. Linux: `$APPIMAGE` is set inside an AppImage.
pub fn desktop_target(
    os: &str,
    exe: Option<&std::path::Path>,
    program_files: Option<&std::path::Path>,
    in_appimage: bool,
) -> Option<Target> {
    match os {
        "windows" => {
            let msi = matches!((exe, program_files), (Some(e), Some(pf)) if e.starts_with(pf));
            Some(if msi {
                Target::WindowsMsi
            } else {
                Target::WindowsSetup
            })
        }
        "macos" => Some(Target::MacDmg),
        "linux" if in_appimage => Some(Target::LinuxAppImage),
        "linux" => Some(Target::LinuxDeb),
        _ => None,
    }
}

/// [`desktop_target`] for the running process.
pub fn current_desktop_target() -> Option<Target> {
    let exe = std::env::current_exe().ok();
    let pf = std::env::var_os("ProgramFiles").map(std::path::PathBuf::from);
    desktop_target(
        std::env::consts::OS,
        exe.as_deref(),
        pf.as_deref(),
        std::env::var_os("APPIMAGE").is_some(),
    )
}

/// A newer release, checked against the fixed prefixes.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Release {
    /// Without the `v`: `0.1.5`.
    pub version: String,
    /// `https://github.com/aionyx02/paste-warden/releases/tag/v0.1.5`.
    pub page_url: String,
    /// The installer for the requested [`Target`], when the release has one.
    pub download_url: Option<String>,
}

/// What a check found.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Outcome {
    UpToDate,
    Available(Release),
}

#[derive(Deserialize)]
struct RawRelease {
    tag_name: String,
    html_url: String,
    #[serde(default)]
    draft: bool,
    #[serde(default)]
    prerelease: bool,
    #[serde(default)]
    assets: Vec<RawAsset>,
}

#[derive(Deserialize)]
struct RawAsset {
    name: String,
    browser_download_url: String,
}

/// `v1.2.3` / `1.2.3` → a semver version. `None` for anything else.
pub fn parse_version(s: &str) -> Option<semver::Version> {
    semver::Version::parse(s.strip_prefix('v').unwrap_or(s)).ok()
}

/// Compares the running version with GitHub's answer (`body` is the JSON).
/// Malformed or unexpected answers, drafts, prereleases and anything not
/// newer than `current` are [`Outcome::UpToDate`].
pub fn evaluate(current: &str, body: &[u8], target: Target) -> Outcome {
    let Some(current) = parse_version(current) else {
        return Outcome::UpToDate;
    };
    let Ok(raw) = serde_json::from_slice::<RawRelease>(body) else {
        return Outcome::UpToDate;
    };
    if raw.draft || raw.prerelease {
        return Outcome::UpToDate;
    }
    let Some(tag) = raw.tag_name.strip_prefix('v') else {
        return Outcome::UpToDate;
    };
    let Some(latest) = parse_version(tag) else {
        return Outcome::UpToDate;
    };
    if !latest.pre.is_empty() || latest <= current {
        return Outcome::UpToDate;
    }
    let page = format!("{RELEASE_PAGE_PREFIX}{}", raw.tag_name);
    if raw.html_url != page {
        return Outcome::UpToDate;
    }
    let prefix = format!("{DOWNLOAD_PREFIX}{}/", raw.tag_name);
    let download_url = raw
        .assets
        .iter()
        .take(MAX_ASSETS)
        .find(|a| target.matches(&a.name))
        .map(|a| a.browser_download_url.as_str())
        .filter(|u| safe_download(u, &prefix))
        .map(str::to_owned);
    Outcome::Available(Release {
        version: latest.to_string(),
        page_url: page,
        download_url,
    })
}

/// Under the tag's download folder, one plain file name: no query, fragment,
/// further path or characters a URL could hide something with.
fn safe_download(url: &str, prefix: &str) -> bool {
    url.strip_prefix(prefix).is_some_and(|file| {
        !file.is_empty()
            && file
                .chars()
                .all(|c| c.is_ascii_alphanumeric() || "._-".contains(c))
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    fn body(tag: &str, assets: &[(&str, &str)]) -> Vec<u8> {
        let assets: Vec<_> = assets
            .iter()
            .map(|(n, u)| serde_json::json!({"name": n, "browser_download_url": u}))
            .collect();
        serde_json::to_vec(&serde_json::json!({
            "tag_name": tag,
            "html_url": format!("{RELEASE_PAGE_PREFIX}{tag}"),
            "draft": false,
            "prerelease": false,
            "assets": assets,
        }))
        .unwrap()
    }

    fn dl(tag: &str, file: &str) -> String {
        format!("{DOWNLOAD_PREFIX}{tag}/{file}")
    }

    fn release_with_all(tag: &str) -> Vec<u8> {
        let v = tag.trim_start_matches('v');
        let names = [
            format!("PasteWarden_{v}_x64_en-US.msi"),
            format!("PasteWarden_{v}_x64-setup.exe"),
            format!("PasteWarden_{v}_aarch64.dmg"),
            format!("PasteWarden_{v}_amd64.AppImage"),
            format!("PasteWarden_{v}_amd64.deb"),
            format!("PasteWarden_{v}_chrome-edge.zip"),
            "paste-warden.user.js".to_owned(),
            "SHA256SUMS".to_owned(),
        ];
        let pairs: Vec<(String, String)> = names.iter().map(|n| (n.clone(), dl(tag, n))).collect();
        let refs: Vec<(&str, &str)> = pairs
            .iter()
            .map(|(a, b)| (a.as_str(), b.as_str()))
            .collect();
        body(tag, &refs)
    }

    #[test]
    fn newer_release_picks_the_installer_for_each_target() {
        let b = release_with_all("v0.2.0");
        for (target, suffix) in [
            (Target::WindowsMsi, "_x64_en-US.msi"),
            (Target::WindowsSetup, "_x64-setup.exe"),
            (Target::MacDmg, "_aarch64.dmg"),
            (Target::LinuxAppImage, "_amd64.AppImage"),
            (Target::LinuxDeb, "_amd64.deb"),
            (Target::ChromeEdgeZip, "_chrome-edge.zip"),
        ] {
            let Outcome::Available(r) = evaluate("0.1.4", &b, target) else {
                panic!("{target:?}: expected an update");
            };
            assert_eq!(r.version, "0.2.0");
            assert_eq!(r.page_url, format!("{RELEASE_PAGE_PREFIX}v0.2.0"));
            assert_eq!(
                r.download_url.as_deref(),
                Some(dl("v0.2.0", &format!("PasteWarden_0.2.0{suffix}")).as_str()),
                "{target:?}"
            );
        }
    }

    #[test]
    fn same_older_or_prerelease_is_up_to_date() {
        let b = release_with_all("v0.1.4");
        assert_eq!(evaluate("0.1.4", &b, Target::MacDmg), Outcome::UpToDate);
        assert_eq!(evaluate("0.2.0", &b, Target::MacDmg), Outcome::UpToDate);
        // A release candidate of the same version is older than the release.
        assert!(matches!(
            evaluate("0.1.4-rc.1", &b, Target::MacDmg),
            Outcome::Available(_)
        ));
        // Never suggest a prerelease, even if GitHub returned one.
        let pre = release_with_all("v0.3.0-rc.1");
        assert_eq!(evaluate("0.1.4", &pre, Target::MacDmg), Outcome::UpToDate);
        let mut v: serde_json::Value = serde_json::from_slice(&release_with_all("v0.3.0")).unwrap();
        v["prerelease"] = true.into();
        assert_eq!(
            evaluate("0.1.4", &serde_json::to_vec(&v).unwrap(), Target::MacDmg),
            Outcome::UpToDate
        );
    }

    #[test]
    fn unexpected_answers_are_ignored() {
        let ok = release_with_all("v0.2.0");
        // Bad current version, bad JSON, bad tags.
        assert_eq!(evaluate("dev", &ok, Target::MacDmg), Outcome::UpToDate);
        assert_eq!(
            evaluate("0.1.4", b"<html>", Target::MacDmg),
            Outcome::UpToDate
        );
        assert_eq!(evaluate("0.1.4", b"", Target::MacDmg), Outcome::UpToDate);
        for tag in [
            "0.2.0",
            "v0.2",
            "release-0.2.0",
            "v0.2.0 ",
            "v99999999999999999999.0.0",
        ] {
            assert_eq!(
                evaluate("0.1.4", &body(tag, &[]), Target::MacDmg),
                Outcome::UpToDate,
                "{tag:?}"
            );
        }
        // A release page somewhere else.
        let mut v: serde_json::Value = serde_json::from_slice(&ok).unwrap();
        v["html_url"] = "https://evil.example.invalid/releases/tag/v0.2.0".into();
        assert_eq!(
            evaluate("0.1.4", &serde_json::to_vec(&v).unwrap(), Target::MacDmg),
            Outcome::UpToDate
        );
    }

    #[test]
    fn desktop_target_follows_the_install() {
        use std::path::Path;
        let pf = Path::new("/pf");
        assert_eq!(
            desktop_target(
                "windows",
                Some(Path::new("/pf/PasteWarden/a.exe")),
                Some(pf),
                false
            ),
            Some(Target::WindowsMsi)
        );
        assert_eq!(
            desktop_target(
                "windows",
                Some(Path::new("/local/PasteWarden/a.exe")),
                Some(pf),
                false
            ),
            Some(Target::WindowsSetup)
        );
        assert_eq!(
            desktop_target("windows", None, None, false),
            Some(Target::WindowsSetup)
        );
        assert_eq!(
            desktop_target("macos", None, None, false),
            Some(Target::MacDmg)
        );
        assert_eq!(
            desktop_target("linux", None, None, true),
            Some(Target::LinuxAppImage)
        );
        assert_eq!(
            desktop_target("linux", None, None, false),
            Some(Target::LinuxDeb)
        );
        assert_eq!(desktop_target("freebsd", None, None, false), None);
    }

    #[test]
    fn foreign_or_odd_download_urls_are_dropped() {
        let name = "PasteWarden_0.2.0_aarch64.dmg";
        for url in [
            format!("https://example.invalid/{name}"),
            format!("{DOWNLOAD_PREFIX}v0.1.0/{name}"),
            format!("{DOWNLOAD_PREFIX}v0.2.0/{name}?x=1"),
            format!("{DOWNLOAD_PREFIX}v0.2.0/../{name}"),
            format!("{DOWNLOAD_PREFIX}v0.2.0/a/{name}"),
            format!("http://github.com/aionyx02/paste-warden/releases/download/v0.2.0/{name}"),
        ] {
            let b = body("v0.2.0", &[(name, &url)]);
            let Outcome::Available(r) = evaluate("0.1.4", &b, Target::MacDmg) else {
                panic!("still an update");
            };
            assert_eq!(r.download_url, None, "{url}");
            // The release page is still offered.
            assert_eq!(r.page_url, format!("{RELEASE_PAGE_PREFIX}v0.2.0"));
        }
        // An asset that is not ours by name is not picked.
        let b = body("v0.2.0", &[("evil.dmg", &dl("v0.2.0", "evil.dmg"))]);
        let Outcome::Available(r) = evaluate("0.1.4", &b, Target::MacDmg) else {
            panic!()
        };
        assert_eq!(r.download_url, None);
    }
}
