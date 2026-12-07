# 擴充功能與 userscript（apps/extension、apps/userscript）。id 一律用 `ui-ext-` 前綴。
# content script 用到的字串（提示文字、通知）只能是單行、只用一般變數。

## 攔下指令後改寫進剪貼簿的文字（貼出來也必須無害）
ui-ext-clipboard-notice = [PasteWarden 剪貼簿守門員] 已攔截：這個網站想把一段指令放進你的剪貼簿。不要把網站給的指令貼進「執行」視窗、終端機或 PowerShell。

## 頁面上不擋操作的通知
ui-ext-toast-warn-title = 貼上前先確認
ui-ext-toast-warn-body = 這個網站放進剪貼簿的內容看起來有風險。
ui-ext-toast-pastejack-title = 這個網站改了你複製的內容
ui-ext-toast-pastejack-body = 剪貼簿裡的內容和你選取的文字不一樣。
ui-ext-toast-dismiss = 關閉
ui-ext-toast-brand = 剪貼簿守門員

## userscript 管理器選單（Violentmonkey、Tampermonkey 的選單，網頁蓋不住也按不到）
ui-ext-menu-release-at = 放行 { $time } 攔下的內容
ui-ext-menu-release = 放行剛剛攔下的內容
ui-ext-release-done-title = 已放行
ui-ext-release-done-body = 剛剛攔下的內容已經放進剪貼簿。貼進終端機或「執行」視窗之前，請再確認一次。
ui-ext-release-failed-title = 沒有放行成功
ui-ext-release-failed-body = 瀏覽器不讓剪貼簿守門員寫入剪貼簿。請改用對話框裡的「我確定安全，放行一次」：按 Tab 移到按鈕，再按空白鍵。
ui-ext-release-none-title = 沒有可以放行的內容
ui-ext-release-none-body = 只能放行 1 分鐘內攔下、而且對話框裡顯示過的內容。

## 彈出視窗
ui-ext-popup-status-on = 正在保護這個頁面
ui-ext-popup-status-off = 保護已關閉
ui-ext-popup-status-paused = 已在 { $host } 暫停
ui-ext-popup-status-unavailable = 這個頁面無法使用剪貼簿守門員。瀏覽器內建頁面和擴充功能商店不允許擴充功能執行；如果是在安裝或重新載入剪貼簿守門員之前就開著的分頁，重新整理這個頁面就能使用。
ui-ext-popup-page-stats = 這個頁面：攔截 { $blocked } 次、警告 { $warned } 次
ui-ext-popup-engine = 引擎：{ $backend }
ui-ext-popup-toggle-enabled = 保護
ui-ext-popup-toggle-site = 在這個網站暫停
ui-ext-popup-recent = 最近的攔截紀錄
ui-ext-popup-recent-empty = 還沒有攔截過任何東西。
ui-ext-popup-recent-note = 只記錄網站、時間、種類和遮罩後的值，不會記錄你複製的內容。
ui-ext-popup-clear = 清除
ui-ext-popup-settings = 設定
ui-ext-kind-command = 攔下指令
ui-ext-kind-warning = 警告
ui-ext-kind-pastejack = 複製內容被竄改
ui-ext-kind-secret = 貼上機密

## 設定頁
ui-ext-options-title = 剪貼簿守門員設定
ui-ext-options-privacy = 所有檢查都在你的瀏覽器裡完成，複製和貼上的內容不會送到任何地方。
ui-ext-options-protection = 保護
ui-ext-opt-enabled = 開啟保護
ui-ext-opt-enabled-desc = 一次開關下面所有檢查。
ui-ext-opt-guard-writes = 攔下網站放進剪貼簿的指令
ui-ext-opt-guard-writes-desc = 假的「驗證你是真人」頁面會幫你複製一段指令，騙你貼進「執行」視窗或終端機。剪貼簿守門員會把它換成無害的提示文字。
ui-ext-opt-guard-paste = 貼上機密前先確認
ui-ext-opt-guard-paste-desc = 在網頁貼上身分證字號、信用卡號或 API key 時，讓你選擇貼遮罩版或原文。密碼欄位不處理。
ui-ext-opt-pastejack = 偵測複製內容被竄改
ui-ext-opt-pastejack-desc = 網頁偷換或偷加你複製的文字時提醒你。
ui-ext-options-strictness = 嚴格度
ui-ext-opt-block-malicious = 攔下惡意指令
ui-ext-opt-block-malicious-desc = 關閉時只警告，指令照樣寫進剪貼簿。
ui-ext-opt-warn-suspicious = 可疑指令也警告
ui-ext-opt-warn-suspicious-desc = 不確定是惡意、但值得再看一眼的指令。
ui-ext-opt-detect-secrets = 偵測機密和個資
ui-ext-opt-detect-secrets-desc = 身分證字號、信用卡號、API key、私鑰、助記詞。
ui-ext-opt-detect-hidden = 偵測看不見的字元
ui-ext-opt-detect-hidden-desc = 零寬字元、文字方向控制字元，會讓你看到的和實際內容不一樣。
ui-ext-options-packs = 個資規則包
ui-ext-options-packs-desc = 要找哪些國家的身分證號、電話格式。信用卡、IBAN、國際電話和 API key 一律會檢查。
ui-ext-opt-packs-auto = 依瀏覽器語言自動選擇
ui-ext-pack-universal = 通用
ui-ext-pack-tw = 台灣
ui-ext-pack-cn = 中國
ui-ext-pack-jp = 日本
ui-ext-pack-kr = 韓國
ui-ext-pack-hk = 香港
ui-ext-pack-sg = 新加坡
ui-ext-pack-us = 美國
ui-ext-options-appearance = 語言與外觀
ui-ext-options-appearance-desc = 網頁上的警告跟隨系統的深淺色，不跟隨網頁本身。
ui-ext-options-allowlist = 允許清單
ui-ext-options-allowlist-desc = 剪貼簿守門員在這些網站（含子網域）完全不介入，適合你信任的內部工具。
ui-ext-allowlist-label = 網站主機名稱
ui-ext-allowlist-placeholder = intranet.example.com
ui-ext-allowlist-add = 新增
ui-ext-allowlist-remove = 移除 { $host }
ui-ext-allowlist-empty = 目前沒有網站。
ui-ext-allowlist-invalid = 請輸入主機名稱，例如 intranet.example.com。

## 設定頁：連結桌面版（Native Messaging）
ui-ext-options-desktop = 桌面版
ui-ext-options-desktop-desc = 如果你也安裝了剪貼簿守門員桌面版，擴充功能會自動找到它並連上。連上之後，警告統一由桌面版顯示，同一件事只跳一次；擴充功能只告訴桌面版規則、網站主機名稱和處理方式，不會有你複製的內容。沒有桌面版時，擴充功能也能完整運作。
ui-ext-opt-link-desktop = 自動連結桌面版
ui-ext-opt-link-desktop-desc = 有安裝桌面版時自動連上，警告改由桌面版顯示；攔下的內容仍在網頁上詢問，按「放行一次」時桌面版也不會再擋。關掉的話，所有警告都在網頁上顯示。
ui-ext-desktop-check = 重新檢查
ui-ext-desktop-state-off = 自動連結已關閉，警告由擴充功能在網頁上顯示。
ui-ext-desktop-state-absent = 找不到桌面版。擴充功能會繼續獨立保護你，稍後再自動檢查。
ui-ext-desktop-state-not-running = 已安裝桌面版，但目前沒有執行。
ui-ext-desktop-state-incompatible = 桌面版和擴充功能的版本不相容，請兩者都更新；在那之前擴充功能會獨立運作。
ui-ext-desktop-state-running = 已連接桌面版，警告由桌面版顯示。

## 診斷與回報（docs/spec/diagnostics.md）

ui-ext-diag-title = 診斷與回報
ui-ext-diag-desc = 遇到問題時，匯出診斷資訊附在回報裡，我們才能找出原因。內容只有版本、設定和最近發生的事件代碼（例如攔截、放行、錯誤），不含你複製或貼上的內容，也不含完整網址；紀錄只放在瀏覽器裡，關掉瀏覽器就清除。送出前請先看過一遍。
ui-ext-diag-export = 匯出診斷資訊
ui-ext-diag-preview = 診斷資訊（請看過再送出）
ui-ext-diag-copy = 複製
ui-ext-diag-download = 下載
ui-ext-diag-clear = 清除紀錄
ui-ext-diag-report = 在 GitHub 回報問題
ui-ext-diag-copied = 已複製，可以貼到 GitHub 回報表單的「診斷資訊」欄位。
ui-ext-diag-copy-failed = 無法複製，請改用「下載」，或在上面的文字框全選後自行複製。
ui-ext-diag-cleared = 已清除診斷紀錄。

## 新版本提醒與「關於」（docs/spec/update-check.md）：只在彈出視窗和設定頁顯示，不主動跳出
ui-ext-update-available = 有新版本 v{ $version }
ui-ext-update-download = 下載
ui-ext-update-steps = 更新步驟
ui-ext-update-notes = 更新說明
ui-ext-options-about = 關於
ui-ext-about-name = 剪貼簿守門員 PasteWarden
ui-ext-about-version = 版本 { $version }
ui-ext-about-desc = 把剪貼簿當成信任邊界：攔下網站偷放進剪貼簿的指令，也在你貼出機密之前先提醒你。
ui-ext-about-repo = GitHub 專案
ui-ext-about-site = 文件與線上試玩
ui-ext-about-issue = 回報問題
ui-ext-opt-update-check = 自動檢查新版本
ui-ext-opt-update-check-desc = 每天向 GitHub 查一次有沒有新版本，只查詢版本，不會送出任何個人資料或你複製的內容。有新版時只在這裡和彈出視窗提醒，不會自動下載。
ui-ext-update-check-now = 立即檢查
ui-ext-update-checking = 正在檢查…
ui-ext-update-last-checked = 上次檢查：{ $time }
ui-ext-update-never-checked = 還沒有檢查過。
ui-ext-update-latest = 已經是最新版本。
ui-ext-update-failed = 無法連到 GitHub，請稍後再試。

## userscript 管理器選單：關於
ui-ext-menu-about = 關於 PasteWarden
