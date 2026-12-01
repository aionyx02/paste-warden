<p align="center">
  <img src="assets/banner.svg" alt="PasteWarden" width="100%">
</p>

# PasteWarden 剪貼簿守門員

把剪貼簿當成信任邊界：**擋下貼進來的惡意指令，攔住貼出去的機密。** 全部在本機執行，零遙測。

**[下載](https://github.com/aionyx02/paste-warden/releases/latest)** · **[安裝說明與文件](https://aionyx02.github.io/paste-warden/docs/user/install/download/)** · **[線上試玩](https://aionyx02.github.io/paste-warden/)**（不用安裝，全部在瀏覽器裡分析）

| | 攔截 / 保護狀態 | 貼出機密前先確認 |
|---|---|---|
| **Chrome 擴充功能** | ![擴充功能攔下網站放進剪貼簿的指令](assets/screenshots/extension-blocked.png) | ![擴充功能在貼上前遮罩身分證與卡號](assets/screenshots/extension-paste.png) |
| **Windows 桌面版** | ![桌面版設定與保護狀態](assets/screenshots/desktop-settings.png) | ![桌面版在 Ctrl+V 前跳出確認](assets/screenshots/desktop-confirm.png) |

## 防什麼

- **進來**：假人機驗證叫你按 Win+R 貼上（ClickFix / FileFix）、網頁偷換複製內容、隱藏字元、錢包地址掉包、AI agent 被網頁騙去執行指令。
- **出去**：身分證、統編、信用卡、手機、API key、私鑰、助記詞，以及你自己登記的機密。

## 下載與安裝

| 平台 | 檔案（[Releases](https://github.com/aionyx02/paste-warden/releases/latest)） | 說明 |
|---|---|---|
| Windows 10／11 | `.msi` 或 `-setup.exe` | [桌面版](https://aionyx02.github.io/paste-warden/docs/user/install/desktop/#windows) |
| macOS（預覽版） | `.dmg` | [桌面版](https://aionyx02.github.io/paste-warden/docs/user/install/desktop/#macos) |
| Linux（預覽版） | `.AppImage` 或 `.deb` | [桌面版](https://aionyx02.github.io/paste-warden/docs/user/install/desktop/#linux) |
| Chrome、Edge | `_chrome-edge.zip` | [Chrome／Edge](https://aionyx02.github.io/paste-warden/docs/user/install/chrome-edge/) |
| Firefox 與其他瀏覽器 | `paste-warden.user.js` | [Userscript](https://aionyx02.github.io/paste-warden/docs/user/install/userscript/) |

每個版本都附 `SHA256SUMS` 和 GitHub 建置來源證明。**安裝說明永遠不會要你在終端機貼上指令**，那正是 ClickFix 的手法。

## 開發者：命令列、agent hook、MCP

```sh
cargo install --path crates/cli            # 安裝 paste-warden
paste-warden scan suspicious.txt           # exit code：0 沒問題、1 注意、2 危險、3 錯誤
paste-warden hook install claude-code      # 擋下 agent 執行的惡意指令（也支援 opencode）
paste-warden mcp                           # 唯讀的 stdio MCP server
```

CLI 不讀剪貼簿；AI 功能（LLM 解說、hook、MCP）預設關閉。細節：[agent hook](docs/integrations/agent-hooks.md)、[MCP](docs/integrations/mcp.md)、[WASM](docs/integrations/wasm.md)。

## 開發

```sh
cargo test --workspace
cargo run -p xtask -- corpus run
```

架構與進度見 [`docs/plan/roadmap.md`](docs/plan/roadmap.md)，偵測規格見 [`docs/spec/detection-rules.md`](docs/spec/detection-rules.md)，給 AI agent 的規則見 [`CLAUDE.md`](CLAUDE.md)。

## English

PasteWarden treats the clipboard as a trust boundary: it blocks fake-CAPTCHA "paste into Win+R" attacks, pastejacking, invisible characters and wallet swaps, masks personal data and API keys before you paste them, and guards AI coding agents against prompt-injected commands. Everything runs locally.

**[Download](https://github.com/aionyx02/paste-warden/releases/latest)** (Windows, macOS and Linux preview, Chrome / Edge, userscript) · **[Install guide and docs](https://aionyx02.github.io/paste-warden/docs/en/user/install/download/)** · **[Try it in the browser](https://aionyx02.github.io/paste-warden/)**

## 授權

[MIT](LICENSE)。`rules/gitleaks.json` 轉換自 [gitleaks](https://github.com/gitleaks/gitleaks)（MIT），見 [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md)。
