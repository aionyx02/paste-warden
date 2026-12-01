PasteWarden（剪貼簿守門員）{{VERSION}}。把剪貼簿當成信任邊界：攔下網站塞進剪貼簿的 ClickFix 指令、隱藏字元與錢包地址掉包，並在個資、API key、登記的機密被貼出去之前先確認。偵測全部在你的電腦上完成，預設不連網。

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

## 第一次打開

- **Windows**：還沒有程式碼簽章，SmartScreen 可能會擋下。按「其他資訊」→「仍要執行」。
- **macOS**：還沒有經過 Apple 公證。第一次打開被擋下時，到**系統設定 → 隱私權與安全性**，在頁面下方找到 PasteWarden，按**強制打開**。攔截貼上需要「輔助使用」權限，App 第一次啟動時會帶你設定。

**PasteWarden 的安裝說明永遠不會要你在終端機貼上指令。**「為了安裝或驗證，請貼上這段指令」正是 ClickFix 攻擊的手法。

## 驗證下載的檔案

- 每個檔案的 SHA-256 列在 `SHA256SUMS`，可以和你下載的檔案比對。
- 每個檔案都有 GitHub 的建置來源證明（artifact attestation），證明它是由這個 repo 的 Release 流程建置的。開發者可以用 GitHub CLI 的 `gh attestation verify <檔案> --repo {{REPO}}` 檢查。這是選用的進階驗證，安裝時不需要。

---

PasteWarden {{VERSION}} — guards the clipboard in both directions: blocks ClickFix commands, hidden characters and wallet-address swaps that websites put on it, and asks before IDs, API keys and registered secrets are pasted out. Analysis runs locally; nothing is sent anywhere by default.

- **Windows**: not code-signed yet; if SmartScreen stops it, choose *More info → Run anyway*.
- **macOS**: not notarized; the first time it is blocked, open *System Settings → Privacy & Security* and click *Open Anyway* next to PasteWarden. Paste interception needs Accessibility access; the app walks you through it.
- **PasteWarden's install instructions never ask you to paste a command into a terminal.** That request is exactly how ClickFix attacks work.
- Checksums are in `SHA256SUMS`; every file carries a GitHub build-provenance attestation (`gh attestation verify <file> --repo {{REPO}}`, optional).
