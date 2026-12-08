# PasteWarden threat model

> Version: Phase 0 first draft (2026-11). Reviewed at the end of every phase; updated whenever a feature or a known gap is added.
>
> English translation of [`THREAT_MODEL.md`](THREAT_MODEL.md). The Traditional Chinese file is the source; update both in the same PR.

## 1. What we protect

| Asset | Description |
|---|---|
| The user's computer | Not tricked into running malicious commands (ClickFix / FileFix) |
| The user's secrets | Personal data, card numbers, API keys, private keys, seed phrases and secrets the user registered are not pasted into web pages or chat apps by mistake |
| The user's funds | Cryptocurrency addresses are not swapped |
| The AI agent's environment | The agent is not tricked by web content (prompt injection) into running commands or leaking secrets |
| PasteWarden itself | Rules, updates and settings are not tampered with; PasteWarden does not become a new leak channel |

## 2. Trust boundaries

```
 [Web pages / documents / chat messages]  ← Untrusted: an attacker can fully control the content
          │ copy, a page writing the clipboard
          ▼
 ┌──────── System clipboard ────────┐  ← First boundary: PasteWarden watches it (desktop) or intercepts the write as it happens (extension)
 └───────────┬─────────────────────┘
             │ paste
             ▼
 [Win+R / terminal / web form / chat app / an AI agent's Bash tool]  ← Second boundary: run-entry warnings, confirm before paste, agent hooks
```

- Clipboard content is always **attacker-controlled input**: the detection engine must never panic or hang on any input (fuzzing + linear-time regex).
- Cloud LLMs are **untrusted third parties**: secrets must not be sent to them, and their answers can never lower a verdict.
- Rule packs and program updates come from the network and must have their signatures verified.

## 3. Threats we defend against (STRIDE)

| # | Threat | Type | Countermeasure | Phase |
|---|---|---|---|---|
| T1 | A fake verification page tells the user to paste and run a command (ClickFix / FileFix) | Elevation | Multi-layer deobfuscation + signal-based verdicts; clear the clipboard when the risk is high; the extension blocks at the moment the page writes; another warning at the run entry | 1, 3, 4 |
| T2 | A page swaps what the user copied (pastejacking) | Tampering | Compare the selected text with what is written | 3 |
| T3 | Invisible characters hide a command or prompt (zero-width, TAG, BiDi, homoglyphs) | Spoofing | Normalization + hidden-character detection | 1 |
| T4 | Obfuscation evades detection (`^`, backticks, string concatenation, encodings) | Evasion | Up to 5 layers of deobfuscation, and text that cannot be fully peeled is blocked (`cmd-reason-too-deep`); a red-team agent keeps looking for bypasses and the blue team patches them | 1, 5 |
| T5 | Clipboard malware swaps a wallet address (clipper) | Tampering | Timing + before/after comparison | 1, 4 |
| T6 | The user pastes a secret into a web page or chat app | Info disclosure | Detection + masking + confirm before paste | 1, 3, 4 |
| T7 | An AI agent is tricked by prompt injection into running a command | Elevation | A PreToolUse hook enforces the check (not left to the model's discretion) | 2 |
| T8 | An AI agent sends a secret out | Info disclosure | The hook checks the content of outgoing requests | 2 |
| T7b | When the hook errors or times out, the agent platform allows by default (fail-open) | Elevation | The hook catches every error and panic itself and returns deny; a short internal timeout; integration tests | 2 |
| T9 | An agent under prompt injection reads the clipboard through PasteWarden's MCP server | Info disclosure | **No** tool that reads the clipboard; all output masked; stdio only | 2 |
| T10 | A secret leaks when content is sent to an LLM for an explanation | Info disclosure | If Tier 1 finds a secret, calling a cloud model is refused; AI features are off by default | 5 |
| T11 | An attacker writes a prompt into the command to make the LLM say "this is safe" | Tampering | The LLM can only raise the risk level, never lower it; its output must pass schema validation | 5 |
| T12 | Very long input or pathological regex input freezes PasteWarden (ReDoS) | DoS | Linear-time regex only; every limit is a named constant; every rule is measured against pathological input | 1 |
| T13 | A rule pack or an update is replaced | Tampering | ed25519-signed rule packs; Tauri updater signatures; Artifact Attestations | 3, 6 |
| T14 | PasteWarden itself writes clipboard content to a log or file | Info disclosure | P3: no files, no logs; `zeroize`; review checklist. The diagnostics users export hold only fixed event names and sanitized codes, with leak tests ([spec](https://github.com/aionyx02/paste-warden/blob/dev/docs/spec/diagnostics.md)) | All |
| T15 | A registered secret is recovered from what is stored | Info disclosure | Only HMAC-SHA256 is stored, with the key in the OS keyring; plain SHA-256 is forbidden | 4 |
| T17 | A page forges or eavesdrops on the `CustomEvent` channel between the MAIN world and the content script (seeing verdicts, sending fake requests) | Spoofing / Info disclosure | The channel carries only "text to judge" and "verdict", never secrets in clear or settings; the isolated world's verdict wins; event names are random per page; a paired channel with no answer fails closed (the write is blocked) | 3 ✅ |
| T18 | A page gets an unhooked native `clipboard` function from an iframe to bypass write interception | Evasion | `all_frames` + `match_origin_as_fallback` inject into every frame; same-origin child frames are hooked when `contentWindow` is accessed or the frame is inserted. **Known gaps**: using `frames[i]` directly, or accessing a frame right after inserting it with `innerHTML`; `match_origin_as_fallback` is unverified on Firefox. The desktop app and run-entry warnings are the second line of defense | 3 ⚠️ |
| T16 | The channel between the extension and the desktop app is impersonated | Spoofing | Native Messaging accepts only known extension IDs; messages never contain secrets in clear | 4 |
| T19 | A page stacks a top-layer element (popover, `pointer-events:none`) over the blocking dialog and draws fake buttons to trick the user into pressing "Allow once" or "Paste original" (clickjacking) | Elevation | On Chromium these two buttons accept a mouse click only when IntersectionObserver v2 reports them as not covered; browsers without it accept only the keyboard (Tab, then Space) and show a hint. The userscript also offers "release what was just blocked" in the manager menu: the menu is browser UI, so a page can neither cover nor click it; it releases only the last item the dialog showed, within 1 minute, and the original text stays in memory only (v0.1.2). Blocking flows a page can trigger without a user gesture are rate-limited per tab (records and relays to the desktop app 10 per minute, dialogs 3 per 10 seconds) (2026-12-03 security review) | 3 |
| T20 | The userscript meets a strict CSP set on purpose by the page (`script-src 'self'`, no nonce) and the MAIN-world hook fails to inject; or, with delayed injection, the page hears the channel name first and forges replies | Evasion / Spoofing | When MAIN gets two replies it takes the stricter one (block wins), so a forged allow cannot override a real block. **Known gap**: when the CSP makes injection fail entirely, the userscript cannot intercept `navigator.clipboard.writeText`; `@inject-into page` in Violentmonkey / Tampermonkey is more reliable, and the extension is not affected. The desktop app and run-entry warnings are the second line of defense | 3 ⚠️ |
| T21 | The update check is abused: a forged GitHub answer (MITM, DNS) leads the user to a malicious installer, or the request is used to track users | Spoofing / Info disclosure | Fixed URL over HTTPS only, no redirects, no proxy environment variables, 10 s timeout, 256 KiB body cap; `tag_name` must be semver and the release page and download URLs must sit under `github.com/aionyx02/paste-warden/releases/…/<tag>/`, otherwise there is no update; the app never downloads or runs a file, it only opens the URL in the browser, and the page can only pass a link id to `open_link(id)`. The request carries only the version, no cookie or identifier; it can be turned off, and then no request is made (tested); the CLI checks only when run by hand ([spec](https://github.com/aionyx02/paste-warden/blob/dev/docs/spec/update-check.md)) | All |

## 4. Out of scope

Stated plainly so users don't get a false sense of security:

| Item | Why |
|---|---|
| Malware already on the computer (it can read the clipboard or log keys directly) | PasteWarden is not an antivirus; wallet-swap detection can only notice, not prevent |
| Windows running as administrator | Windows UIPI: a normal-privilege program can neither see nor intercept them |
| Context-menu paste, drag and drop, programs reading the clipboard themselves | The desktop app intercepts keyboard paste only (inside web pages, the extension can intercept the paste event) |
| The user sees the warning and still chooses "allow" | We can only warn and add friction; we can't decide for the user |
| Leaks through screenshots, photos, OCR | Not the clipboard |
| Background monitoring on iOS / Android | The OS doesn't allow it; on phones we only offer manual checks and the extension / userscript |
| Linux Wayland (GNOME) | No usable clipboard-monitoring protocol |
| Brand-new attacks outside the detection rules | An inherent limit of rule-based detection; the red team and the arena keep extending the rules |

## 5. Design principles (from docs/spec/detection-rules.md)

- **P1 Rather miss a block than clear wrongly**: the clipboard is cleared only when it is certainly a scam.
- **P3 Never retain clipboard content**, **P4 notifications never show a full secret**.
- **Rules are data**: a fix doesn't need an engine change, and rules can be reviewed and signed.
- **Guardrails live in code**: permissions, privacy and LLM limits are enforced by the program, not by prompts.
- **Secure by default**: strict mode, AI features off, zero telemetry. The only default network request is the update check (see T21), and it can be turned off.

## 6. To verify (update after the Phase 0 spikes)

- Whether Defender treats the keyboard hook as malicious (S3).
- How Native Messaging authenticates its peer (S9).
