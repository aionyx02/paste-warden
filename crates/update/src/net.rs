//! The one request (docs/spec/update-check.md): no cookies, no ids, no
//! redirects, no proxy from the environment, bounded time and size.

use std::time::Duration;

use crate::{
    LATEST_RELEASE_API, Outcome, Target, UPDATE_MAX_BODY_BYTES, UPDATE_TIMEOUT_MS, evaluate,
};

/// Why a check gave no answer. Callers stay quiet and try again later.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum CheckError {
    /// Offline, DNS, TLS, timeout.
    Network,
    /// GitHub answered with something other than 200 (rate limit, outage).
    Status(u16),
}

/// Asks GitHub for the latest release and compares it with `current`.
pub fn fetch_latest(current: &str, target: Target) -> Result<Outcome, CheckError> {
    let timeout = Duration::from_millis(UPDATE_TIMEOUT_MS);
    let agent: ureq::Agent = ureq::Agent::config_builder()
        .timeout_connect(Some(timeout))
        .timeout_global(Some(timeout))
        .http_status_as_error(false)
        .max_redirects(0)
        .max_redirects_will_error(false)
        .proxy(None)
        .user_agent(concat!("paste-warden/", env!("CARGO_PKG_VERSION")))
        .build()
        .into();
    let mut resp = agent
        .get(LATEST_RELEASE_API)
        .header("Accept", "application/vnd.github+json")
        .call()
        .map_err(|_| CheckError::Network)?;
    let status = resp.status().as_u16();
    if status != 200 {
        return Err(CheckError::Status(status));
    }
    let body = resp
        .body_mut()
        .with_config()
        .limit(UPDATE_MAX_BODY_BYTES as u64)
        .read_to_vec()
        .map_err(|_| CheckError::Network)?;
    Ok(evaluate(current, &body, target))
}
