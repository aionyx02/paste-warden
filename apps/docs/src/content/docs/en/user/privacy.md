---
title: Privacy promise
description: What PasteWarden never does, and what each extension permission is for.
sidebar:
  order: 20
---

PasteWarden handles the most sensitive things on your clipboard, so these rules are built into the architecture and can't be switched off:

- **Everything is judged locally.** The engine is WebAssembly running in your browser; clipboard content is never sent to a server.
- **The original text is never stored.** Clipboard content is not written to files, logs, error messages or notifications.
- **Secrets are always masked.** Any secret shown on screen or in history is masked. Secrets you register yourself are stored only as HMAC-SHA256 hashes.
- **History is a summary.** The popup's "recent blocks" keeps the domain, time, kind and masked string only.
- **No telemetry by default.** No usage statistics, no automatic crash reports. When you [report a bug](../report/), you export the diagnostics yourself and review them before attaching; they hold event codes only, never clipboard content.
- **Only "check for new versions" goes online by default.** Once a day it asks GitHub for the latest version number. It sends only the app's version, never clipboard content, identifiers or personal data; GitHub sees what it sees when you open its website (IP address and time). A new version is only announced, never downloaded or installed for you. Turn it off under About in the settings and nothing goes online. The CLI never checks by itself, only when you run `paste-warden update-check`. Everything else that goes online must be turned on by you.
- **AI features are off by default.** [LLM explanations](../../dev/llm/) must be turned on and configured by you. When personal data or keys are detected, the program refuses to send the content to a cloud model. AI can only raise a risk level, never lower the local engine's verdict.

## Extension permissions

| Permission | Why |
|---|---|
| Access to all sites (`<all_urls>`) | Intercept clipboard writes and check pastes in every page and iframe. Nothing else on the page is read |
| `storage` | Your settings and the block summaries |
| `clipboardWrite` | Replaces a malicious command a page wrote to the clipboard with a notice |
| `offscreen` (Chrome only) | Used only when the clipboard has to be overwritten |
| `nativeMessaging` | Finds the PasteWarden desktop app on this computer and links up; once linked, the desktop app shows the warnings, so you get one warning per event. It only tells the desktop app the rule, the site's host name and what was done, never what you copied. Does nothing without the desktop app; you can turn off "Link the desktop app automatically" in the settings |

PasteWarden does **not** ask for `tabs`, `history` or similar permissions and never reads your browsing history.

## Open source

All code, detection rules and the [threat model](../../dev/generated/threat-model/) are public on GitHub. Please check them.
