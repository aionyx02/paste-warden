---
title: Report a bug
description: Export diagnostics and attach them to a GitHub issue.
sidebar:
  order: 30
---

If something goes wrong, [open a GitHub issue](https://github.com/aionyx02/paste-warden/issues/new?template=bug_report.yml) with the steps to reproduce it and the **diagnostics**. Diagnostics make it much easier for us to find the cause.

## What diagnostics contain

- Version, operating system, protection status and settings (the allowlist and registered secrets appear only as counts).
- Recent event codes, such as "judged malicious, quarantined", "a paste was intercepted and the masked version was chosen" or "clipboard write failed".
- On the desktop app, where in the code the last 5 crashes happened (`file:line`).

**Never included**: what you copied or pasted, secrets or their masked form, the names of registered secrets, window titles, full URLs (domains only), AI answers. Every value is filtered down to letters, digits and a few symbols.

The history lives in memory only (the latest 500 events on the desktop app, 200 in the extension). It is gone when the desktop app quits or the browser closes, and it is never sent automatically. The only file is the desktop app's crash record `crash.txt` in the data directory, which you can clear from the export screen.

## Export

### Desktop app

1. Open Settings from the tray icon and scroll to **Diagnostics and bug reports**.
2. Click "Show diagnostics" and read through them.
3. Click "Copy" and paste into the issue, or "Save to Downloads" and attach the file.
4. "Report a bug on GitHub" opens the issue form in your browser.

### Browser extension

1. Right-click the extension icon → Options, and find **Diagnostics and bug reports**.
2. Click "Export diagnostics", read them, then "Copy" or "Download".
3. "Report a problem on GitHub" opens the issue form.

The userscript has no settings page and no export. Reproduce the problem with the extension, or describe the errors in the browser console in the issue (hide any secrets first).

## Before you report

- Click "Clear history" (desktop) or "Clear log" (extension), reproduce the problem once, then export: the result is easier to read.
- **Don't paste real secrets or full malicious commands into the issue.** Use fake data, or describe what the command looked like.
- Don't report security vulnerabilities publicly. Use GitHub [Security Advisories](https://github.com/aionyx02/paste-warden/security/advisories/new) to tell us privately.

Full format and field specification: [`docs/spec/diagnostics.md`](https://github.com/aionyx02/paste-warden/blob/dev/docs/spec/diagnostics.md).
