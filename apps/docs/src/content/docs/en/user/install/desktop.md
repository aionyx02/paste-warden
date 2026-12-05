---
title: Desktop
description: Installing the Windows, macOS and Linux desktop app.
sidebar:
  order: 4
---

The desktop app protects places outside the browser: it clears suspicious commands from the clipboard, warns again when you open the Run dialog or a terminal, and asks before secrets are pasted. Either the extension or the desktop app works fully on its own; with both installed they talk to each other.

For what the desktop app can and can't protect, see [What is protected, and platform limits](../../limits/). Files are on [GitHub Releases](https://github.com/aionyx02/paste-warden/releases/latest); file names per platform are on [Download](../download/).

:::danger[Never paste a terminal command to install anything]
**PasteWarden's install instructions will never ask you to paste a command into a terminal.** "Paste this command to install or verify" is exactly how ClickFix attacks work. Be suspicious of any instructions like that, whoever they claim to come from.
:::

## Windows

1. Download the `.msi` or the `-setup.exe` (either one; they install the same app).
2. Open it. PasteWarden is not code-signed yet, so SmartScreen may stop it: choose **More info** → **Run anyway**.
3. Start PasteWarden and go through the first-run guide. When the tray icon shows "Protected", you're done.

To uninstall, use **Settings → Apps**. Your settings and registered secrets are kept for a reinstall.

## macOS

:::caution[Preview]
The macOS app is done but still being checked on real hardware. Please report problems.
:::

1. Download the `.dmg`, open it and drag PasteWarden into Applications.
2. The first time you open it, macOS blocks it because it isn't notarized by Apple. Open **System Settings → Privacy & Security**, find PasteWarden near the bottom, and click **Open Anyway**.
3. Paste interception needs **Accessibility** access. On first start the app explains why and opens **System Settings → Privacy & Security → Accessibility** for you; turn PasteWarden on. Without it, PasteWarden only notifies and does not intercept.

**Allow notifications**: macOS doesn't let new apps send notifications until you allow it. The first-run guide asks you to click "Allow notifications" and then choose "Allow" in the system prompt. Until you do, PasteWarden opens its own window to tell you when something is blocked. The settings page's protection status also shows whether notifications and Accessibility are on, with a button to set up whichever isn't.

**After every update, grant Accessibility again**: PasteWarden has no Apple developer signature, so macOS treats each new version as a different app. If PasteWarden asks after an update, remove the old PasteWarden from the Accessibility list (select it, click "−"), then add it again with "+".

## Linux

:::caution[Preview]
The Linux app is done but still being checked on real hardware. Please report problems.
:::

- **AppImage**: right-click it in your file manager → **Properties** → **Permissions**, tick "Allow executing file as program", then double-click it.
- **deb** (Debian, Ubuntu and derivatives): double-click the `.deb` and install it with your software center.

Wayland and X11 differ in what can be protected; see [What is protected, and platform limits](../../limits/).
