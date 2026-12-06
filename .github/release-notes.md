PasteWarden（剪貼簿守門員）{{VERSION}}。把剪貼簿當成信任邊界：攔下網站塞進剪貼簿的 ClickFix 指令、隱藏字元與錢包地址掉包，並在個資、API key、登記的機密被貼出去之前先確認。偵測全部在你的電腦上完成，剪貼簿內容不會上傳。預設只有「檢查新版本」會連到 GitHub，可以在設定裡關掉。

完整說明：https://github.com/{{REPO}}#readme

## 下載

| 平台 | 檔案 |
|---|---|
| Windows 10／11 | `PasteWarden_{{VERSION}}_x64_en-US.msi`，或 `PasteWarden_{{VERSION}}_x64-setup.exe` |
| macOS 11 以上（Apple 晶片） | `PasteWarden_{{VERSION}}_aarch64.dmg` |
| Linux | `PasteWarden_{{VERSION}}_amd64.AppImage`，或 `PasteWarden_{{VERSION}}_amd64.deb` |
| Chrome、Edge | `PasteWarden_{{VERSION}}_chrome-edge.zip`：解壓縮後在擴充功能頁開啟「開發人員模式」，按「載入未封裝項目」選擇資料夾 |
| 其他瀏覽器（userscript） | `paste-warden.user.js`：先安裝 Tampermonkey 或 Violentmonkey，再打開這個檔案 |

只裝擴充功能或只裝桌面版都能完整運作，兩者都裝時會互通。

桌面版預設開機自動啟動，關閉視窗後會在選單列／系統匣繼續執行；可以在設定的「開機與背景執行」關掉自動啟動。

## 第一次打開

**跳出警告是正常的。** PasteWarden 還沒有付費的程式碼簽章，系統不認識發行者才會警告，不是找到病毒。只需要在第一次安裝時處理一次：

- **瀏覽器擋下載**：
  - Chrome 顯示「這個檔案不安全」時，按「⋮」→「下載內容」，在被禁止的檔案旁按「⋮」→「下載危險的檔案」。
  - Edge 顯示「通常不會下載」時，按「⋯」→「保留」→「顯示更多」→「仍然保留」。
  - 完整步驟：https://aionyx02.github.io/paste-warden/docs/user/install/download/
- **Windows**：
  1. 出現「Windows 已保護您的電腦」時，按「其他資訊」，確認檔名是 `PasteWarden_` 開頭，再按「仍要執行」。
  2. 「使用者帳戶控制」詢問時按「是」。
- **macOS**：
  1. 按兩下 App，出現「Apple 無法檢查 App 是否為惡意軟體」時按「完成」（不要按「移到垃圾桶」）。
  2. 到「系統設定」→「隱私權與安全性」，捲到「安全性」，按「強制打開」（約一小時內有效）。
  3. 輸入登入密碼，按「好」。
  4. 攔截貼上需要「輔助使用」權限，App 第一次啟動時會帶你設定。
  5. 登記過機密的話，更新後 macOS 會問一次能不能讀取鑰匙圈。PasteWarden 會先打開設定頁說明，按「繼續」後輸入登入密碼並選「永遠允許」。它只讀取自己建立的那一筆項目。

完整步驟：https://aionyx02.github.io/paste-warden/docs/user/install/desktop/

只對從這個頁面下載、檔名是 `PasteWarden_` 開頭的檔案這樣做。防毒軟體說偵測到病毒時請不要繼續，並回報給我們。

**PasteWarden 的安裝說明永遠不會要你在終端機貼上指令。**「為了安裝或驗證，請貼上這段指令」正是 ClickFix 攻擊的手法。

## 驗證下載的檔案

- 每個檔案的 SHA-256 列在 `SHA256SUMS`，可以和你下載的檔案比對。
- 每個檔案都有 GitHub 的建置來源證明（artifact attestation），證明它是由這個 repo 的 Release 流程建置的。開發者可以用 GitHub CLI 的 `gh attestation verify <檔案> --repo {{REPO}}` 檢查。這是選用的進階驗證，安裝時不需要。

---

PasteWarden {{VERSION}} — guards the clipboard in both directions: blocks ClickFix commands, hidden characters and wallet-address swaps that websites put on it, and asks before IDs, API keys and registered secrets are pasted out. Analysis runs locally; nothing is sent anywhere by default.

- **A warning on first install is normal**: PasteWarden has no paid code signature yet, so the system doesn't recognize the publisher. It doesn't mean a virus was found. Full steps: https://aionyx02.github.io/paste-warden/docs/en/user/install/desktop/
- **Browser blocks the download**: in Chrome, *⋮ → Downloads*, then *⋮* next to the blocked file → *Download dangerous file*; in Edge, *… → Keep → Show more → Keep anyway*.
- **Windows**: on "Windows protected your PC", choose *More info*, check the file name starts with `PasteWarden_`, then *Run anyway*; answer *Yes* to User Account Control.
- **macOS**: when Apple can't check the app for malicious software, click *Done* (not *Move to Trash*), open *System Settings → Privacy & Security*, scroll to *Security*, click *Open Anyway* (available for about an hour) and enter your login password. Paste interception needs Accessibility access; the app walks you through it. If you registered secrets, macOS asks once after each update whether PasteWarden may read its keychain item: the app explains first, then press Continue, enter your login password and choose *Always Allow*. It reads only the one item it created.
- **Runs in the background and starts at login by default**: closing the window keeps it running in the menu bar / system tray; turn off start at login under *Startup and background* in Settings.
- **PasteWarden's install instructions never ask you to paste a command into a terminal.** That request is exactly how ClickFix attacks work.
- Checksums are in `SHA256SUMS`; every file carries a GitHub build-provenance attestation (`gh attestation verify <file> --repo {{REPO}}`, optional).
