<p align="center">
  <img src="assets/banner.svg" alt="PasteWarden" width="100%">
</p>

<p align="center"><b>繁體中文</b> · <a href="README.en.md">English</a></p>

# PasteWarden 剪貼簿守門員

複製、貼上每天要做幾百次，攻擊者也知道。PasteWarden 幫你看住剪貼簿：網頁偷塞進來的惡意指令先攔下，要貼出去的身分證字號、信用卡號、API key 先問你一聲。

裝好就能用，不用設定，也不用懂資安。平常完全不會出現，只有發現問題時才會跳出來，用白話告訴你發生什麼事、可以怎麼做。

**[下載](https://github.com/aionyx02/paste-warden/releases/latest)** · **[安裝說明](https://aionyx02.github.io/paste-warden/docs/user/install/download/)** · **[線上試玩](https://aionyx02.github.io/paste-warden/)**（不用安裝，文字不會離開你的瀏覽器）

| | 攔下危險指令 | 貼出機密前先確認 |
|---|---|---|
| **Chrome 擴充功能** | ![擴充功能攔下網站放進剪貼簿的指令](assets/screenshots/extension-blocked.png) | ![擴充功能在貼上前遮罩身分證與卡號](assets/screenshots/extension-paste.png) |
| **Windows 桌面版** | ![桌面版攔下剪貼簿裡的「貼上執行」指令並清空剪貼簿](assets/screenshots/desktop-quarantine.png) | ![桌面版在 Ctrl+V 前跳出確認](assets/screenshots/desktop-confirm.png) |

<details>
<summary><b>更多截圖</b></summary>

| | |
|---|---|
| **洋蔥視圖**：一層一層剝開混淆，看到最裡面實際會做什麼<br>![擴充功能展開四層解混淆過程](assets/screenshots/extension-onion.png) | **複製內容被竄改**：網站偷改你複製的文字，還藏了看不見的字元<br>![擴充功能提醒網站改了你複製的內容](assets/screenshots/extension-pastejack.png) |
| **錢包地址被掉包**（桌面版）<br>![桌面版警告錢包地址可能被掉包](assets/screenshots/desktop-wallet.png) | **還原被清除的內容**（桌面版系統匣）<br>![桌面版系統匣選單](assets/screenshots/desktop-tray.png) |
| **登記自己的機密**（桌面版）<br>![桌面版登記機密的表單](assets/screenshots/desktop-secrets.png) | **最近的攔截紀錄**（擴充功能彈出視窗）<br>![擴充功能彈出視窗與最近的攔截紀錄](assets/screenshots/extension-popup.png) |
| **深色模式**：跟著系統切換<br>![深色模式的攔截對話框](assets/screenshots/extension-dark.png) | **保護狀態**（桌面版設定）<br>![桌面版設定與保護狀態](assets/screenshots/desktop-settings.png) |

</details>

## 這些情況，PasteWarden 會出手

| 你可能遇到的事 | PasteWarden 怎麼做 |
|---|---|
| 網頁跳出「我不是機器人」，要你按 Win+R、貼上、Enter 完成驗證 | 這是 ClickFix 詐騙。網頁一把指令放進剪貼簿就被換掉，你貼上去只會看到一段提示文字 |
| 從網頁複製一段看起來正常的指令，貼出來卻多了別的東西 | 比對你選的文字和實際複製到的內容，不一樣而且可疑就警告你 |
| 把含有身分證字號、信用卡號的文字貼進網頁或聊天視窗 | 貼上前先問你。直接按 Enter 會貼遮罩版（例如 `A1*******9`），要貼原文得刻意選 |
| 複製了 API key、私鑰或錢包助記詞，差點貼到不該貼的地方 | 一樣先問你，預設貼遮罩版 |
| 複製的錢包地址被惡意程式偷換成別人的 | 跳出「錢包地址可能被掉包」，提醒你逐字核對 |
| 文字裡藏了看不見的字元，畫面上看到的和實際貼上的不一樣 | 提醒你剪貼簿裡有看不見或偽裝的字元，貼上前先確認 |
| AI 寫程式助手讀了惡意網頁，想執行裡面的指令 | 裝了 agent hook 的話，直接擋下這個指令（Claude Code、opencode） |

## 好用的地方

- **洋蔥視圖**：攻擊指令常常包了好幾層混淆。PasteWarden 一層一層剝開，讓你看到最裡面那層實際會做什麼。
- **誤擋可以放行**：確定內容沒問題時，按「我確定安全，放行一次」就好。桌面版也可以從系統匣「還原被清除的內容」。
- **登記自己的機密**（桌面版）：常用的密碼、金鑰可以登記起來，貼出去前一樣會先問你。PasteWarden 只存雜湊值（HMAC-SHA256），不存原文。
- **最近的攔截紀錄**：擴充功能的彈出視窗看得到最近攔了什麼，只記錄網站、時間、種類和遮罩後的值。
- **擴充功能、桌面版擇一就能用**：只用瀏覽器，裝擴充功能；也想保護終端機和「執行」視窗，加裝桌面版。兩個都裝時會互相配合。
- **跟著你的系統走**：深色、淺色、繁體中文、English 自動切換，也可以在設定裡手動改。

## 三步驟開始

1. 到 [Releases](https://github.com/aionyx02/paste-warden/releases/latest) 下載適合你的檔案（見下表）。
2. 照[安裝說明](https://aionyx02.github.io/paste-warden/docs/user/install/download/)安裝。
3. 完成。之後照常複製貼上，有狀況 PasteWarden 會告訴你。

| 平台 | 下載這個檔案 | 安裝說明 |
|---|---|---|
| Chrome、Edge | `_chrome-edge.zip` | [Chrome／Edge](https://aionyx02.github.io/paste-warden/docs/user/install/chrome-edge/) |
| Windows 10／11 | `.msi` 或 `-setup.exe` | [桌面版](https://aionyx02.github.io/paste-warden/docs/user/install/desktop/#windows) |
| macOS（預覽版） | `.dmg` | [桌面版](https://aionyx02.github.io/paste-warden/docs/user/install/desktop/#macos) |
| Linux（預覽版） | `.AppImage` 或 `.deb` | [桌面版](https://aionyx02.github.io/paste-warden/docs/user/install/desktop/#linux) |
| Firefox 與其他瀏覽器 | `paste-warden.user.js` | [Userscript](https://aionyx02.github.io/paste-warden/docs/user/install/userscript/) |

「預覽版」表示程式已經完成，但還沒在實機上跑完手動測試，遇到問題歡迎回報。

> [!NOTE]
> **下載或安裝時跳出警告是正常的。** PasteWarden 還沒有付費的程式碼簽章，瀏覽器可能會擋下載，Windows 會顯示「Windows 已保護您的電腦」，macOS 會顯示「Apple 無法檢查 App 是否為惡意軟體」。這表示系統不認識發行者，不是找到病毒。
> - **瀏覽器擋下載**：Chrome 按「⋮」→「下載內容」，在被禁止的檔案旁按「⋮」→「下載危險的檔案」；Edge 按「⋯」→「保留」→「顯示更多」→「仍然保留」。
> - **Windows**：按「其他資訊」→「仍要執行」。
> - **macOS**：按「完成」關掉警告，到「系統設定」→「隱私權與安全性」→「安全性」按「強制打開」，再輸入登入密碼。
>
> 完整步驟見[桌面版安裝說明](https://aionyx02.github.io/paste-warden/docs/user/install/desktop/#為什麼會跳出警告)。只對從本頁 Releases 下載的 `PasteWarden_` 檔案這樣做。

> [!IMPORTANT]
> **PasteWarden 的安裝說明永遠不會要你在終端機貼上指令。** 「為了安裝或驗證，請貼上這段指令」正是 ClickFix 的手法。

## 常見問題

**我不懂資安，用得來嗎？**
可以。裝好之後不需要任何設定。跳出警告時，會用白話說明發生什麼事，以及你可以按哪個按鈕。

**會不會把我的剪貼簿傳到網路上？**
不會。判斷全部在你的電腦上完成，不上傳、不記錄原文，也沒有使用統計。預設唯一會連網的是「檢查新版本」：每天問 GitHub 一次最新版本號，不送任何資料，可以在設定裡關掉。AI 解說功能預設關閉，要你自己打開。詳見[隱私承諾](https://aionyx02.github.io/paste-warden/docs/user/privacy/)。

**Windows 說「Windows 已保護您的電腦」，不讓我安裝？**
PasteWarden 還沒有程式碼簽章，所以 SmartScreen 會擋下，這表示 Windows 不認識發行者，不是找到病毒。按「其他資訊」，確認檔名是 `PasteWarden_` 開頭，再按「仍要執行」。詳見[安裝說明](https://aionyx02.github.io/paste-warden/docs/user/install/desktop/#windows)。

**macOS 說「Apple 無法檢查 App 是否為惡意軟體」，打不開？**
PasteWarden 還沒經過 Apple 公證。按「完成」關掉警告，到「系統設定」→「隱私權與安全性」，捲到「安全性」按「強制打開」，輸入登入密碼即可，之後就能正常打開。詳見[安裝說明](https://aionyx02.github.io/paste-warden/docs/user/install/desktop/#macos)。

**為什麼不上架 Chrome 線上應用程式商店？**
目前從 GitHub Releases 發布，每個版本都對得上原始碼和建置紀錄。檔案附有 `SHA256SUMS` 和 GitHub 建置來源證明，想確認檔案沒被竄改可以自行比對（選用）。

**遇到 bug 怎麼回報？**
到 [GitHub 開 issue](https://github.com/aionyx02/paste-warden/issues/new?template=bug_report.yml)，附上桌面版設定頁或擴充功能選項頁匯出的診斷資訊。診斷資訊只有事件代碼，不含剪貼簿內容，送出前可以先看過。詳見[回報問題](https://aionyx02.github.io/paste-warden/docs/user/report/)。

**有哪些情況保護不到？**
我們把保護不到的情況都寫在[保護範圍與平台限制](https://aionyx02.github.io/paste-warden/docs/user/limits/)。例如用右鍵選單貼上機密時，桌面版不會先問你。

## 開發者：命令列、agent hook、MCP

```sh
cargo install --path crates/cli            # 安裝 paste-warden（Windows 安裝程式已附帶，安裝時可直接勾選 agent hook）
paste-warden scan suspicious.txt           # exit code：0 沒問題、1 注意、2 危險、3 錯誤
paste-warden hook install claude-code      # 擋下 agent 執行的惡意指令（也支援 opencode）
paste-warden mcp                           # 唯讀的 stdio MCP server
paste-warden scan --llm suspicious.txt     # 加上 AI 解說（要先設定 llm.toml）
```

CLI 不讀剪貼簿；AI 功能（LLM 解說、hook、MCP）預設關閉。細節：[LLM 解說](docs/integrations/llm.md)、[agent hook](docs/integrations/agent-hooks.md)、[MCP](docs/integrations/mcp.md)、[WASM](docs/integrations/wasm.md)。

## 參與開發

```sh
cargo test --workspace
cargo run -p xtask -- corpus run
```

架構與進度見 [`docs/plan/roadmap.md`](docs/plan/roadmap.md)，偵測規格見 [`docs/spec/detection-rules.md`](docs/spec/detection-rules.md)，給 AI agent 的規則見 [`CLAUDE.md`](CLAUDE.md)。

## 授權

[MIT](LICENSE)。`rules/gitleaks.json` 轉換自 [gitleaks](https://github.com/gitleaks/gitleaks)（MIT），見 [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md)。
