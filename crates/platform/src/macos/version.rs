//! The running macOS version (`NSProcessInfo`).

use objc2_foundation::{NSOperatingSystemVersion, NSProcessInfo};

/// Whether this is macOS `major.minor` or later.
pub fn at_least(major: isize, minor: isize) -> bool {
    let v = NSOperatingSystemVersion {
        majorVersion: major,
        minorVersion: minor,
        patchVersion: 0,
    };
    NSProcessInfo::processInfo().isOperatingSystemAtLeastVersion(v)
}
