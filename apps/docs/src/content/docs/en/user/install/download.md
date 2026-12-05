---
title: Download
description: PasteWarden downloads for every platform, their status, and how to verify them.
sidebar:
  order: 0
---

Every file is on [GitHub Releases](https://github.com/aionyx02/paste-warden/releases/latest). PasteWarden is not in any app store; each release can be traced to its source and build record.

Either the extension or the desktop app works fully on its own; with both installed they talk to each other.

## Platforms and files

| Platform | Status | File | Install guide |
|---|---|---|---|
| Windows 10/11 | Available | `PasteWarden_<version>_x64_en-US.msi` or `PasteWarden_<version>_x64-setup.exe` | [Desktop](../desktop/#windows) |
| macOS 11+ (Apple silicon) | Preview: real-machine checks in progress | `PasteWarden_<version>_aarch64.dmg` | [Desktop](../desktop/#macos) |
| Linux (x64) | Preview: real-machine checks in progress | `PasteWarden_<version>_amd64.AppImage` or `.deb` | [Desktop](../desktop/#linux) |
| Chrome, Edge | Available | `PasteWarden_<version>_chrome-edge.zip` | [Chrome / Edge](../chrome-edge/) |
| Firefox | Use the userscript | A Mozilla-signed build is not available yet | [Firefox](../firefox/) |
| Other browsers, iOS Safari | Available (userscript) | `paste-warden.user.js` | [Userscript](../userscript/) |
| Android | Not available yet | — | — |

"Preview" means the code is done but the manual checklist has not been run on real hardware yet. Please report problems.

:::note[A warning when installing the desktop app is normal]
PasteWarden doesn't have a paid code signature yet, so your browser, Windows ("Windows protected your PC") and macOS ("Apple can't check app for malicious software") may show a warning. It means the system doesn't recognize the publisher, not that a virus was found. Follow the [desktop install steps](../desktop/#why-you-see-a-warning) to continue; you only need to do this the first time.
:::

## Verify a download (optional)

- **SHA-256**: every release has `SHA256SUMS` with the SHA-256 of each file; GitHub Releases also shows each file's sha256 next to it. On Windows, 7-Zip's context menu *CRC SHA → SHA-256* computes it for comparison.
- **Build provenance**: every file carries a GitHub artifact attestation proving it was built by this repository's release workflow. Developers can check it with the GitHub CLI: `gh attestation verify <file> --repo aionyx02/paste-warden`.

Both are optional; you don't need them to install.

:::danger[Never paste a terminal command to install anything]
**PasteWarden's install instructions will never ask you to paste a command into a terminal.** "Paste this command to install or verify" is exactly how ClickFix attacks work. Be suspicious of any instructions like that, whoever they claim to come from.
:::
