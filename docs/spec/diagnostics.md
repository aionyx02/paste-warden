# 診斷資訊匯出與問題回報

使用者操作到一半遇到問題時，要能把「發生了什麼」交給開發者，而且不洩漏剪貼簿內容。桌面版和瀏覽器擴充功能各自記錄最近的事件，使用者在設定頁按「匯出診斷資訊」，看過內容後再自己決定要不要附在 GitHub issue 裡。

## 原則

1. **平常只放在記憶體。** 桌面版在記憶體裡保留最近 `DIAG_MAX_EVENTS` = 500 筆事件；擴充功能放在 `storage.session`，最多 `DIAG_MAX_EVENTS` = 200 筆，瀏覽器關閉就清除。只有使用者按匯出才會產生檔案。唯一的例外是桌面版的崩潰紀錄（見下文）。
2. **只記代碼，不記內容。** 事件名稱和欄位名稱是程式裡寫死的常數；欄位值一律經過 `sanitize`：只留 `A–Z a–z 0–9 . _ : / @ + - ,` 這些字元，其他字元換成 `_`，最多 80 個字元；用 `,` 串接的清單（例如規則 ID）每一項各自最多 80 個字元，整個欄位最多 480 個字元。所以就算呼叫端不小心傳了一段文字進來，也不可能出現完整的句子或號碼以外的格式。
3. **不能記的東西**（P3、P4、THREAT_MODEL T14）：

   | 不能記 | 原因 |
   |---|---|
   | 剪貼簿原文、網頁寫入的內容 | P3 |
   | 遮罩後的值（`A12****789`） | 仍然洩漏部分號碼 |
   | 登記機密的值、標籤、雜湊 | P3 |
   | 視窗標題、完整網址、路徑 | 可能含個資；網址只記網域 |
   | LLM 的回答 | 可能引用內容 |

4. **可以記的東西**：版本、作業系統與瀏覽器版本、設定值、防護狀態、事件時間、判定等級、處置、風險分數、規則 ID、種類 ID、字數與數量、錯誤代碼、目標程式的執行檔名稱（`notepad.exe`）、網域。
5. **使用者先看過才送出。** 匯出畫面先顯示全文，再讓使用者複製或存檔。回報按鈕只打開 GitHub 的 issue 表單，不把診斷內容放進網址：網址有長度限制，而且使用者應該自己貼上。

## 格式（`format 1`）

純文字，UTF-8，換行是 `\n`。

```
PasteWarden diagnostics (format 1)
product: desktop
version: 0.1.4
platform: windows x86_64
generated: 2026-12-06T08:30:00.000Z

[status]
watch=active
intercept=degraded(hook-lost)

[settings]
locale=system
theme=dark

[events]
2026-12-06T08:29:58.120Z clip.verdict level=malicious action=quarantine score=96 kinds=- rules=clickfix.powershell,download.exec source=chrome.exe
2026-12-06T08:30:01.005Z paste.choice choice=masked target=notepad.exe

[crash]
none
```

- 每一節都有，沒有內容時寫 `none`。
- `[events]` 從舊到新排列；被擠掉的事件數寫在 `[events]` 的第一行：`dropped=12`（沒有就不寫）。
- 時間一律是 UTC 的 ISO 8601，到毫秒。
- 欄位用空白分隔的 `key=value`；多個值用 `,` 串接；沒有值寫 `-`。

## 事件

桌面版（`apps/desktop/src-tauri/src/diagnostics.rs`）：

| 事件 | 欄位 |
|---|---|
| `status.change` | `watch`、`write`、`foreground`、`intercept`：`active`、`degraded(原因)`、`unavailable(原因)` |
| `clip.verdict` | `level`、`action`（`none`、`warn`、`quarantine`）、`score`、`kinds`（機密種類，含 `registered`）、`rules`（指令原因與機密規則 ID）、`hidden`（隱藏字元原因數）、`chars`、`self`（是否為自己寫入）、`source`（前景程式的執行檔名稱） |
| `paste.intercept` | `reason`（`pending`、`intercept`）、`target`（目標程式的執行檔名稱）、`busy`（已有確認框） |
| `paste.choice` | `choice`（`cancel`、`masked`、`original`；確認框逾時記為 `cancel`）、`target` |
| `paste.error` | `step`（`read`、`write`、`send`）、`code` |
| `restore` | `result`（`ok`、`write-failed`） |
| `notify` | `id`（通知標題的訊息 ID） |
| `browser.verdict` | `kind`、`severity`、`action`、`notify`、`domain`（擴充功能轉來的判定） |
| `settings.change` | 外觀：`locale`、`theme`、`onboarding`；貼上保護：`intercept_registered`、`intercept_detected`、`allowlist`（數量） |
| `log` | `msg`：原本寫到 stderr 的 `diag!` 訊息（啟動步驟、host 狀態、hook 探測與重裝、Native Messaging、通知狀態、錯誤代碼），經過 `sanitize` |

`[status]` 另外有 `probe_lost`、`foreground_elevated`、`session_locked`、`intercept_installed`、`confirm_open`、`restore_available`、`registered_secrets`（數量）；`[settings]` 是外觀、貼上保護、偵測開關、個資包和系統語言。允許清單只寫數量，不寫程式名稱。

擴充功能（`apps/extension/src/lib/diagnostics.ts`）：

| 事件 | 欄位 |
|---|---|
| `ext.start` | `version`、`browser`、`reason`（`startup`、`install`、`update`） |
| `engine.ready` | `backend`（`wasm`、`wasm2js`）、`ms`；只記最上層頁框，同一分頁 10 分鐘內最多一筆 |
| `engine.error` | `code`、`top` |
| `verdict` | `via`（`writeText`、`write`、`setData`、`itemsAdd`、`execCommand`、`frame`（使用者自己按 Ctrl+C 也記成 `execCommand`）、`paste`）、`level`、`action`、`score`、`rule`（規則 ID）、`kinds`（機密種類）、`domain`、`shown`（`page`、`desktop`） |
| `dialog` | `kind`（`blocked`、`paste`）、`choice` |
| `native` | `state`、`failures`；只在狀態改變時記 |
| `clipboard.write` | `via`（`content`、`offscreen`、`background`）、`result`、失敗時加 `code` |
| `ratelimit` | `what`（`record`、`desktop-notify`、`dialog`）；同一分頁同一種每分鐘最多一筆 |
| `error` | `where`（`copy`、`write`、`paste`）、`code` |

和最初的表不同的地方：`backend` 直接用引擎回報的 `wasm2js`，不另外縮寫成 `w2j`，免得對照時還要換算；`verdict` 多記 `rule` 和 `shown`，才分得出是哪條規則、警告由網頁還是桌面版顯示；`clipboard.write` 多了 `content`，因為「放行一次」會先在內容腳本裡寫，失敗才交給背景。

內容腳本用 `diag` 訊息請背景記錄，背景再 `sanitize` 一次（只收已知的事件名稱、`a-z0-9_` 的欄位名稱、字串／數字／布林／字串陣列的值，每筆最多 12 個欄位），每個分頁每分鐘最多 `DIAG_MAX_PER_MINUTE` = 30 筆，超過的直接丟掉，網頁無法灌爆紀錄。選項頁匯出時讀 `storage.session`，`[status]` 寫 `enabled`、`desktop`（連結狀態）、`packs`（實際生效的規則包）、`backend`（最近一筆 `engine.ready`）；`[settings]` 寫所有非機密設定，允許清單只寫筆數。

## 桌面版的崩潰紀錄

程式 panic 時記憶體裡的事件會跟著消失，所以 panic hook 會把一行寫進資料目錄的 `crash.txt`：時間、版本、執行緒名稱、發生的原始碼位置（`file:line`）。**不寫 panic 的訊息本身**，因為訊息可能是用變數組出來的。這個檔案最多保留最近 5 行，下次匯出時放在 `[crash]` 一節，使用者可以在匯出畫面清除。

## 回報

- `.github/ISSUE_TEMPLATE/bug_report.yml`：版本、平台、重現步驟、預期與實際結果、診斷資訊（textarea）。
- 桌面版設定頁與擴充功能選項頁的「在 GitHub 回報問題」按鈕打開 `https://github.com/aionyx02/paste-warden/issues/new?template=bug_report.yml`。桌面版用作業系統開啟網址（Windows `rundll32.exe url.dll,FileProtocolHandler`、macOS `open`、Linux `xdg-open`），網址寫死在程式裡。Windows 不用 `explorer.exe <網址>`：網址帶查詢字串（`?template=…`）時，它不會當成網址處理，而是打開「文件」資料夾。
- userscript 沒有設定頁，不提供匯出；請改用擴充功能或瀏覽器的 console。

## 測試

- 桌面版：worker 測試在剪貼簿放假身分證字號、假 API key、登記的機密，跑過攔截、貼遮罩版、貼原文之後匯出，斷言匯出內容不含原文、遮罩值和登記機密的標籤；`sanitize` 的單元測試；ring buffer 上限與 `dropped`。
- 擴充功能：同樣的洩漏測試（單元測試，對 guard 與 background 的記錄函式），以及選項頁的 e2e：按匯出看得到 `[events]`。
