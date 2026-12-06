<p align="center">
  <img src="assets/banner.svg" alt="PasteWarden" width="100%">
</p>

<p align="center"><a href="README.md">繁體中文</a> · <b>English</b></p>

# PasteWarden

You copy and paste hundreds of times a day, and attackers know it. PasteWarden watches your clipboard: it stops malicious commands that websites slip into it, and it asks before you paste out an ID number, a credit card number or an API key.

Install it and you are done. There is nothing to configure and no security knowledge needed. It stays out of the way and only speaks up when something is wrong, in plain language, with clear buttons for what to do next.

**[Download](https://github.com/aionyx02/paste-warden/releases/latest)** · **[Install guide](https://aionyx02.github.io/paste-warden/docs/en/user/install/download/)** · **[Try it online](https://aionyx02.github.io/paste-warden/)** (no install; your text never leaves the browser)

| | Dangerous command stopped | Confirm before pasting a secret |
|---|---|---|
| **Chrome extension** | ![The extension stops a command a website put on the clipboard](assets/screenshots/extension-blocked.png) | ![The extension masks an ID and a card number before pasting](assets/screenshots/extension-paste.png) |
| **Windows desktop app** | ![The desktop app stops a "paste and run" command and clears the clipboard](assets/screenshots/desktop-quarantine.png) | ![The desktop app asks before Ctrl+V](assets/screenshots/desktop-confirm.png) |

<details>
<summary><b>More screenshots</b></summary>

| | |
|---|---|
| **Onion view**: peels the obfuscation layer by layer to show what the innermost command does<br>![The extension shows four deobfuscation layers](assets/screenshots/extension-onion.png) | **Copied text tampered with**: the site changed what you copied and hid invisible characters in it<br>![The extension warns that the site changed what you copied](assets/screenshots/extension-pastejack.png) |
| **Wallet address swapped** (desktop app)<br>![The desktop app warns that a wallet address may have been swapped](assets/screenshots/desktop-wallet.png) | **Restore cleared content** (desktop tray menu)<br>![The desktop tray menu](assets/screenshots/desktop-tray.png) |
| **Register your own secrets** (desktop app)<br>![The desktop form for registering a secret](assets/screenshots/desktop-secrets.png) | **Recent blocks** (extension popup)<br>![The extension popup with recent blocks](assets/screenshots/extension-popup.png) |
| **Dark mode**: follows the system<br>![The blocked dialog in dark mode](assets/screenshots/extension-dark.png) | **Protection status** (desktop settings)<br>![Desktop settings and protection status](assets/screenshots/desktop-settings.png) |

The screenshots show the Traditional Chinese interface; the app switches to English with your system language.

</details>

## When PasteWarden steps in

| What happens to you | What PasteWarden does |
|---|---|
| A page shows "I'm not a robot" and tells you to press Win+R, paste and hit Enter | That is a ClickFix scam. The command is replaced the moment the page puts it on the clipboard, so pasting only shows a short notice |
| You copy a harmless-looking command, but something else comes out when you paste | It compares what you selected with what was actually copied and warns you when they differ in a suspicious way |
| You paste text with an ID number or a credit card number into a web page or a chat window | It asks first. Pressing Enter pastes a masked copy (such as `A1*******9`); pasting the original takes a deliberate choice |
| You copied an API key, a private key or a wallet seed phrase and nearly pasted it in the wrong place | Same thing: it asks first and defaults to the masked copy |
| Malware swaps the wallet address you copied for someone else's | It warns that the wallet address may have been swapped and tells you to check it character by character |
| The text hides invisible characters, so what you see is not what gets pasted | It warns that the clipboard holds invisible or disguised characters before you paste |
| Your AI coding assistant reads a malicious web page and tries to run a command from it | With the agent hook installed, the command is blocked (Claude Code, opencode) |

## Handy features

- **Onion view**: attack commands are often wrapped in several layers of obfuscation. PasteWarden peels them one by one so you can see what the innermost layer actually does.
- **Undo a false alarm**: if you are sure the content is fine, click "I'm sure it's safe, allow once". The desktop app can also restore cleared content from the tray menu.
- **Register your own secrets** (desktop app): register passwords or keys you use often and PasteWarden asks before they are pasted out. Only an HMAC-SHA256 hash is stored, never the secret itself.
- **Recent blocks**: the extension popup lists what was blocked recently, recording only the site, the time, the kind and the masked value.
- **Either one is enough**: use the extension if you only need the browser; add the desktop app to also cover terminals and the Run dialog. With both installed, they work together.
- **Follows your system**: dark or light, Traditional Chinese or English, switched automatically or set by hand in the settings.

## Get started in three steps

1. Download the file for your platform from [Releases](https://github.com/aionyx02/paste-warden/releases/latest) (see the table below).
2. Follow the [install guide](https://aionyx02.github.io/paste-warden/docs/en/user/install/download/).
3. That's it. Copy and paste as usual; PasteWarden tells you when something is off.

| Platform | Download | Install guide |
|---|---|---|
| Chrome, Edge | `_chrome-edge.zip` | [Chrome / Edge](https://aionyx02.github.io/paste-warden/docs/en/user/install/chrome-edge/) |
| Windows 10 / 11 | `.msi` or `-setup.exe` | [Desktop](https://aionyx02.github.io/paste-warden/docs/en/user/install/desktop/#windows) |
| macOS (preview) | `.dmg` | [Desktop](https://aionyx02.github.io/paste-warden/docs/en/user/install/desktop/#macos) |
| Linux (preview) | `.AppImage` or `.deb` | [Desktop](https://aionyx02.github.io/paste-warden/docs/en/user/install/desktop/#linux) |
| Firefox and other browsers | `paste-warden.user.js` | [Userscript](https://aionyx02.github.io/paste-warden/docs/en/user/install/userscript/) |

"Preview" means the app is finished but has not yet been through the manual test checklist on real hardware. Please report any problem.

> [!NOTE]
> **Warnings when downloading or installing are normal.** PasteWarden doesn't have a paid code signature yet, so your browser may block the download, Windows shows "Windows protected your PC" and macOS shows "Apple can't check app for malicious software". It means the system doesn't recognize the publisher, not that a virus was found.
> - **Browser blocks the download**: in Chrome, open "⋮" → "Downloads", then "⋮" next to the blocked file → "Download dangerous file"; in Edge, "…" → "Keep" → "Show more" → "Keep anyway".
> - **Windows**: click "More info" → "Run anyway".
> - **macOS**: click "Done" to close the warning, then in System Settings → Privacy & Security → Security, click "Open Anyway" and enter your login password.
>
> Full steps: [desktop install guide](https://aionyx02.github.io/paste-warden/docs/en/user/install/desktop/#why-you-see-a-warning). Only do this for `PasteWarden_` files downloaded from this repo's Releases.

> [!IMPORTANT]
> **PasteWarden's install instructions never ask you to paste a command into a terminal.** "Paste this command to install or verify" is exactly how ClickFix attacks work.

## FAQ

**I know nothing about security. Can I use it?**
Yes. There is nothing to set up after installing. When a warning appears, it explains in plain language what happened and which button to press.

**Does it send my clipboard anywhere?**
No. Everything is analyzed on your computer: nothing is uploaded, the original text is never logged, and there are no usage statistics. The only thing that goes online by default is "check for new versions": once a day it asks GitHub for the latest version number, sends no data, and can be turned off in the settings. AI explanations are off until you turn them on. See the [privacy promise](https://aionyx02.github.io/paste-warden/docs/en/user/privacy/).

**Windows says "Windows protected your PC" and won't install it.**
PasteWarden is not code-signed yet, so SmartScreen stops it. That means Windows doesn't recognize the publisher, not that it found a virus. Click "More info", check that the file name starts with `PasteWarden_`, then click "Run anyway". See the [install guide](https://aionyx02.github.io/paste-warden/docs/en/user/install/desktop/#windows).

**macOS says "Apple can't check app for malicious software" and won't open it.**
PasteWarden isn't notarized by Apple yet. Click "Done", open System Settings → Privacy & Security, scroll to Security, click "Open Anyway" and enter your login password. After that it opens normally. See the [install guide](https://aionyx02.github.io/paste-warden/docs/en/user/install/desktop/#macos).

**Why isn't it in the Chrome Web Store?**
It is released from GitHub Releases, so every version can be matched to its source code and build log. Each release includes `SHA256SUMS` and a GitHub build-provenance attestation if you want to check that a file was not tampered with (optional).

**How do I report a bug?**
[Open a GitHub issue](https://github.com/aionyx02/paste-warden/issues/new?template=bug_report.yml) and attach the diagnostics exported from the desktop app's settings or the extension's options page. Diagnostics hold event codes only, never clipboard content, and you can review them before sending. See [Report a bug](https://aionyx02.github.io/paste-warden/docs/en/user/report/).

**What can't it protect against?**
Everything it cannot cover is listed in [protection scope and platform limits](https://aionyx02.github.io/paste-warden/docs/en/user/limits/). For example, the desktop app does not ask before you paste a secret with the right-click menu.

## For developers: CLI, agent hooks, MCP

```sh
cargo install --path crates/cli            # install paste-warden (bundled with the Windows installer, which can also install the agent hook)
paste-warden scan suspicious.txt           # exit code: 0 clean, 1 warn, 2 dangerous, 3 error
paste-warden hook install claude-code      # block malicious commands run by the agent (opencode too)
paste-warden mcp                           # read-only stdio MCP server
paste-warden scan --llm suspicious.txt     # add an AI explanation (configure llm.toml first)
```

The CLI never reads the clipboard; AI features (LLM explanations, hooks, MCP) are off by default. Details: [LLM explanations](docs/integrations/llm.md), [agent hooks](docs/integrations/agent-hooks.md), [MCP](docs/integrations/mcp.md), [WASM](docs/integrations/wasm.md) (in Traditional Chinese).

## Contributing

```sh
cargo test --workspace
cargo run -p xtask -- corpus run
```

Architecture and progress: [`docs/plan/roadmap.md`](docs/plan/roadmap.md); detection spec: [`docs/spec/detection-rules.md`](docs/spec/detection-rules.md); rules for AI agents: [`CLAUDE.md`](CLAUDE.md). Project documents are written in Traditional Chinese.

## License

[MIT](LICENSE). `rules/gitleaks.json` is converted from [gitleaks](https://github.com/gitleaks/gitleaks) (MIT); see [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md).
