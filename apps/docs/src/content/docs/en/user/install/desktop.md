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

## Why you see a warning

The first time you download or open PasteWarden, your browser, Windows or macOS may warn that the app is "unrecognized" or that it "can't be checked for malicious software". **This is expected.** Here's why:

- These warnings mean "**the system doesn't recognize the publisher**", not "a virus was found". Windows and macOS show the same warning for every app without a paid signature.
- Code-signing certificates and the Apple Developer Program cost a yearly fee. PasteWarden is an open-source student project and hasn't bought them yet.
- Every release is built automatically by GitHub from the public source code, with `SHA256SUMS` and a build-provenance attestation anyone can check (see [Download](../download/#verify-a-download-optional)).

Follow the steps below to continue. You only need to do this the first time.

:::caution[Only for files from the official download]
Only skip the warning for files you downloaded from [GitHub Releases](https://github.com/aionyx02/paste-warden/releases/latest) whose names start with `PasteWarden_`. If someone sent you the file, or your antivirus says it **found a virus or trojan** and quarantined the file, stop and [tell us](../../report/).
:::

## Windows

1. Download the `.msi` or the `-setup.exe` from [GitHub Releases](https://github.com/aionyx02/paste-warden/releases/latest) (either one; they install the same app).
2. **If your browser blocks the download** (Chrome says the file is unsafe, Edge says it "isn't commonly downloaded"): keep the file as described in [If your browser blocks the download](../download/#if-your-browser-blocks-the-download).
3. Open the downloaded file. When the blue "**Windows protected your PC**" window appears:
   1. Click "**More info**" under the text.
   2. Check that the "App" line shows a file name starting with `PasteWarden_`, then click "**Run anyway**".
4. When "**User Account Control**" asks whether to allow changes, click "**Yes**". The publisher shows as "Unknown" because the app isn't code-signed yet.
5. Follow the installer to the end.
6. Start PasteWarden and go through the first-run guide. "Start using PasteWarden" opens the settings: check that the protection status says "Protected", then click "Send a test notification". When the notification appears at the bottom right, you're done.

To uninstall, use **Settings → Apps**. Your settings and registered secrets are kept for a reinstall.

## macOS

:::caution[Preview]
The macOS app is done but still being checked on real hardware. Please report problems.
:::

1. Download the `.dmg` (if your browser blocks it, see [here](../download/#if-your-browser-blocks-the-download)), open it and drag PasteWarden into Applications.
2. Double-click PasteWarden in Applications. macOS warns that Apple can't check the app for malicious software, because the app isn't notarized by Apple yet. Click "**Done**" to close the warning. **Don't** click "Move to Trash".
3. Choose **Apple menu → System Settings**, then click "**Privacy & Security**" in the sidebar.
4. Scroll down to "**Security**". You'll see a message that PasteWarden was blocked; click "**Open Anyway**". The button is available for about an hour after you try to open the app; if it's gone, go back to step 2 and open the app again.
5. Enter your login password, then click "**OK**".
6. From now on, open it with a double-click like any other app.

   Apple's guide: [Apple can't check app for malicious software](https://support.apple.com/guide/mac-help/mchleab3a043/mac).
7. Paste interception needs **Accessibility** access. On first start the app explains why and opens **System Settings → Privacy & Security → Accessibility** for you; turn PasteWarden on. Without it, PasteWarden only notifies and does not intercept.

**Allow notifications**: macOS doesn't let new apps send notifications until you allow it. The first-run guide asks you to click "Allow notifications" and then choose "Allow" in the system prompt. Until you do, PasteWarden opens its own window to tell you when something is blocked. After the guide, the settings open: the protection status shows whether notifications and Accessibility are on (with a button to set up whichever isn't), and "Send a test notification" checks that you can see notifications.

**Accessibility after an update**: from v0.1.4 on, every version is signed with the same certificate, so macOS keeps the Accessibility grant when you update. Updating from an earlier version still needs one more grant: when PasteWarden asks, remove the old PasteWarden from the Accessibility list (select it, click "−"), then add it again with "+". Just switching it off and on doesn't work.

**Keychain prompt after an update (only if you registered secrets)**: the key for registered secrets lives in the macOS Keychain. PasteWarden has no Apple Developer ID, so macOS treats each new version as a new app and **asks once after every update** whether PasteWarden may access its keychain item. PasteWarden never lets that prompt appear out of nowhere: it first opens Settings and explains why and what it reads (only the one item it created, "PasteWarden", never your other passwords), and macOS asks only after you press Continue. Enter your login password and choose **Always Allow**; this version won't ask again. If you'd rather it didn't, clear your registered secrets on the same page; nothing else is affected. Without registered secrets, PasteWarden never touches the keychain.

## Linux

:::caution[Preview]
The Linux app is done but still being checked on real hardware. Please report problems.
:::

- **AppImage**: right-click it in your file manager → **Properties** → **Permissions**, tick "Allow executing file as program", then double-click it.
- **deb** (Debian, Ubuntu and derivatives): double-click the `.deb` and install it with your software center.

Wayland and X11 differ in what can be protected; see [What is protected, and platform limits](../../limits/).

## Running in the background and at login

PasteWarden has to keep running in the background to protect your clipboard:

- **Closing the window doesn't quit it.** On macOS its icon is in the menu bar at the top of the screen (not in the Dock); on Windows and Linux it's in the system tray (on Windows maybe under "^" at the right of the taskbar). To quit completely, choose Quit from the icon's menu.
- **It starts at login by default**, in the background, without opening a window. To stop that, turn off "Start at login" under "Startup and background" in Settings. On macOS you can also manage it in System Settings → General → Login Items.
