# 檢查新版本與「關於」（2026-12-06）

PasteWarden 不上架商店，裝好之後不會自己更新。使用者不知道有新版，修好的漏洞和誤報就到不了他們手上。所以每個版本都會檢查 GitHub 上有沒有新版，並提醒使用者下載。

這是**唯一預設會連網的功能**（使用者 2026-12-06 決定）：預設開啟，可以關閉。其他連網功能（競技場、LLM）都要使用者自己啟用。

## 原則

1. **只問一件事**：用 `GET https://api.github.com/repos/aionyx02/paste-warden/releases/latest` 取得最新正式版的資訊。
   - 不帶 cookie、不帶任何識別碼、不帶任何使用者資料。
   - 只帶 GitHub API 要求的 `User-Agent`（`paste-warden/<版本>`）和 `Accept: application/vnd.github+json`。
   - GitHub 看得到的只有 IP、時間和版本號，和打開 GitHub 網頁時一樣。
2. **不自動下載、不自動安裝**：只顯示提醒，使用者按了才用瀏覽器打開下載網址。程式本身不下載、不執行任何檔案。
3. **網址寫死、結果要驗證**：
   - `tag_name` 必須是 `v<semver>`。
   - 下載網址必須以 `https://github.com/aionyx02/paste-warden/releases/download/<tag_name>/` 開頭。
   - 更新說明網址必須是 `https://github.com/aionyx02/paste-warden/releases/tag/<tag_name>`。
   - 任何一項不符就當作「沒有新版」，不顯示也不打開網址。
4. **只比正式版**：`/releases/latest` 不含預發行版。比較用 semver。目前版本比較新時（例如自己編譯的 dev 版、`-rc` 版），不提醒。
5. **頻率與上限**：
   - 啟動 `UPDATE_FIRST_CHECK_DELAY_MS` = 60 秒後查一次，之後每 `UPDATE_CHECK_INTERVAL_MS` = 24 小時一次。
   - 逾時 `UPDATE_TIMEOUT_MS` = 10 秒；回應最多 `UPDATE_MAX_BODY_BYTES` = 256 KiB；不跟隨轉址；不使用 proxy 環境變數。
   - 失敗就安靜放棄，等下一次，不顯示錯誤，也不重試轟炸（GitHub 對未驗證的請求每小時限 60 次）。
6. **關掉就完全不連網**：設定裡的「自動檢查新版本」關掉後，不發出任何請求。有測試保證。手動的「立即檢查」只在使用者按下時連一次。
7. 查到的結果只放在記憶體（擴充功能放 `storage.local`，只存版本號、網址和檢查時間），不寫 log。

## 各版本

| 版本 | 自動檢查 | 提醒方式 | 下載 |
|---|---|---|---|
| 桌面版 | 預設開；設定頁「關於」可以關 | 每個新版本跳**一則**通知；系統匣選單多一項「下載新版 vX.Y.Z」；設定頁「關於」顯示新版和按鈕 | 按鈕用瀏覽器打開這個平台的安裝檔：Windows 依安裝位置選 `.msi`（裝在 Program Files）或 `-setup.exe`；macOS `.dmg`；Linux 在 AppImage 裡執行時給 `.AppImage`，否則 `.deb` |
| 擴充功能 | 預設開；選項頁「關於」可以關 | **不主動跳任何視窗或通知**（使用者要求）。只在打開彈出視窗、選項頁時顯示「有新版本」 | 按鈕下載 `PasteWarden_<版本>_chrome-edge.zip`，旁邊連到更新步驟（解壓縮覆蓋原資料夾，再到擴充功能頁重新載入） |
| userscript | 由腳本管理器處理：`@updateURL` 指向 `releases/latest/download/paste-warden.meta.js`，Tampermonkey、Violentmonkey 預設會定期檢查並更新 | 管理器自己的提示 | 管理器自動更新；選單另有「關於 PasteWarden」打開文件網站 |
| CLI | **不自動檢查**：CLI 被 agent hook 每次工具呼叫都執行，自動連網會拖慢每一次呼叫，也會在使用者不知情時連網 | `paste-warden update-check` 手動執行 | 輸出最新版號、更新說明網址和下載網址；有新版時 exit code 10，沒有 0，查詢失敗 3 |

擴充功能用 `fetch` 從 background 查詢（GitHub API 允許跨來源請求），不需要新的權限。實作細節與偏離（2026-12-06，`apps/extension/src/lib/update.ts`）：

- **`User-Agent` 由瀏覽器決定**：網頁和擴充功能的 `fetch` 不能改 `User-Agent`，所以送出的是瀏覽器原本的 UA，和打開 GitHub 網頁時一樣，沒有多送任何東西。另外設 `credentials: 'omit'`、`redirect: 'error'`、`referrerPolicy: 'no-referrer'`。
- **排程放在 `storage.local`**：service worker 隨時會被關掉，計時器不可靠，所以除了版本號、兩個網址和檢查時間，還存一個「下次檢查時間」`nextCheckAt`（只是時間戳）。background 每次啟動、彈出視窗或選項頁打開時（`update-status` 訊息）看是否到期，到期才查；第一次在安裝後 60 秒排程。沒有用 `alarms`，也就不需要新權限。從 storage 讀回的結果會重新驗證網址。
- **Firefox 版**：Releases 目前沒有 Firefox 的安裝檔，所以 Firefox 版的「下載」打開更新說明頁，「更新步驟」連到 Firefox 安裝說明。
- `update-status`、`update-check` 只接受來自擴充功能自己頁面（彈出視窗、選項頁）的訊息，content script 送的會被忽略。

## 「關於」

桌面版設定頁、擴充功能選項頁的「關於」都有：

- 名稱、版本、一句話說明。
- 連結：GitHub 專案 `https://github.com/aionyx02/paste-warden`、文件與線上試玩 `https://aionyx02.github.io/paste-warden/`、回報問題（GitHub issue 表單）。
- 「自動檢查新版本」開關、「立即檢查」按鈕、上次檢查時間，以及有新版時的下載按鈕。

桌面版打開網址用 `open_link(id)`：`id` 只能是 `repo`、`site`、`issue`、`release`、`download`，對應寫死的網址或上面驗證過的網址，前端不能傳入任意網址。

## 測試

- 版本比較（含預發行、`v` 前綴、格式錯誤）。
- 從 GitHub 回應挑出各平台的安裝檔；網址不符合前綴時拒絕。
- 自動檢查關掉時不發出請求。
- 擴充功能：關掉時 background 不呼叫 `fetch`；彈出視窗與選項頁有新版時顯示提示，沒有時不顯示。
