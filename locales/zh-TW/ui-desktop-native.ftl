# 桌面版由 Rust 產生的字串（apps/desktop/src-tauri）：系統匣選單、通知、指令錯誤。
# React 介面的字串在 ui-desktop.ftl。

## 系統匣（舊版 TrayApp 選單）
ui-desktop-tray-status-normal = 防護中
ui-desktop-tray-status-degraded = 部分防護受限
ui-desktop-tray-status-failed = 防護沒有作用
ui-desktop-tray-restore = 還原被清除的內容
ui-desktop-tray-register-secret = 登記機密…
ui-desktop-tray-manage-secrets = 管理已登記的機密…
ui-desktop-tray-paste-menu = 貼上前確認（嚴格模式）
ui-desktop-tray-strict-registered = 攔截已登記的機密
ui-desktop-tray-strict-detected = 也攔截個資與 API key
ui-desktop-tray-allowlist = 允許清單…
ui-desktop-tray-update = 下載新版本 { $version }…
ui-desktop-tray-settings = 設定…
ui-desktop-tray-restart = 重新啟動 PasteWarden
ui-desktop-tray-quit = 結束

## 通知。通知不能點擊，還原一律從系統匣選單。
ui-desktop-toast-quarantine-title = 已攔截可疑的「貼上執行」指令
ui-desktop-toast-quarantine-head = 剪貼簿已清空，正常網站不會要你按 Win+R 貼上指令。
ui-desktop-toast-quarantine-tail = 若確定安全，請從 PasteWarden 的系統匣選單還原。
ui-desktop-toast-browser-blocked-title = 已攔截網頁塞進剪貼簿的指令
ui-desktop-toast-browser-blocked-head = 瀏覽器擴充功能已把剪貼簿換成提示文字。正常網站不會要你按 Win+R 貼上指令。
ui-desktop-toast-browser-pastejack-title = 網頁改了你複製的內容
ui-desktop-toast-browser-pastejack-head = 剪貼簿裡的內容和你選取的文字不一樣，貼上前請確認。
ui-desktop-toast-browser-warned-title = 網頁放進剪貼簿的內容看起來有風險
ui-desktop-toast-browser-warned-head = 貼上前請確認來源可信。
ui-desktop-toast-browser-site = 網站：{ $host }
ui-desktop-toast-suspicious-title = 剪貼簿裡是會執行程式的指令
ui-desktop-toast-suspicious-head = 貼上前請確認來源可信。
ui-desktop-toast-secret-title = 剪貼簿裡有機密資料
# $label：資料種類；$masked：遮罩後的值
ui-desktop-toast-secret-line = { $label } { $masked }
ui-desktop-toast-secret-more = …另有 { $count } 筆
ui-desktop-toast-secret-advice = 貼上前請確認對象與網站可信。
ui-desktop-toast-hidden-title = 剪貼簿裡有看不見或偽裝的字元
ui-desktop-toast-hidden-head = 貼上前請確認內容。
ui-desktop-toast-wallet-swap-title = 錢包地址可能被掉包
ui-desktop-toast-wallet-swap-detail = 剛複製的 { $currency ->
        [bitcoin] Bitcoin
        [ethereum] Ethereum
        [tron] Tron
        [solana] Solana
       *[xrp] XRP
    } 地址在 { $ms } 毫秒後被換成另一個地址，可能有剪貼簿劫持惡意程式。
ui-desktop-toast-wallet-swap-detail-other = 剛複製的 { $currency ->
        [bitcoin] Bitcoin
        [ethereum] Ethereum
        [tron] Tron
        [solana] Solana
       *[xrp] XRP
    } 地址在 { $ms } 毫秒後被換成另一個 { $other ->
        [bitcoin] Bitcoin
        [ethereum] Ethereum
        [tron] Tron
        [solana] Solana
       *[xrp] XRP
    } 地址，可能有剪貼簿劫持惡意程式。
ui-desktop-toast-wallet-swap-advice = 請勿貼上；假地址常與原地址頭尾相同，請逐字核對並掃毒。
ui-desktop-toast-elevated-title = PasteWarden 無法在這裡確認貼上
# $kind：ui-desktop-kind-* 訊息
ui-desktop-toast-elevated-unprotected = 這個視窗以系統管理員身分執行，PasteWarden 攔不到這裡的貼上；剪貼簿裡有{ $kind }。
ui-desktop-toast-secure-input-title = PasteWarden 暫時無法確認貼上
ui-desktop-toast-secure-input-unprotected = 有 App 開啟了安全輸入，PasteWarden 暫時攔不到貼上；剪貼簿裡有{ $kind }。
ui-desktop-toast-hook-lost-title = 貼上保護暫時失效
ui-desktop-toast-hook-lost-body = PasteWarden 收不到鍵盤事件，正在嘗試恢復。一直沒有恢復的話，可以從系統匣選單按「重新啟動 PasteWarden」。
ui-desktop-toast-not-pasted-title = 沒有貼上
ui-desktop-toast-paste-timeout = 檢查剪貼簿花太久，沒有貼上，請再貼一次。
ui-desktop-toast-cannot-read = 讀不到剪貼簿內容，請重新複製一次。
ui-desktop-toast-cannot-write = 無法寫入剪貼簿，請稍後再試。
ui-desktop-toast-cannot-send = 無法把貼上送回原本的視窗，請自己再貼一次。
ui-desktop-toast-still-masked-title = 剪貼簿還是遮罩版
ui-desktop-toast-still-masked-body = 無法換回原本的內容，需要的話請重新複製一次。
ui-desktop-toast-update-title = PasteWarden 有新版本 { $version }
ui-desktop-toast-update-body = 打開設定頁的「關於」或系統匣選單就能下載。
ui-desktop-toast-test-title = PasteWarden 測試通知
ui-desktop-toast-test-body = 看得到這則通知，代表有東西被攔下時你也會收到提醒。
ui-desktop-toast-restore-failed-title = 無法還原
ui-desktop-toast-restore-failed-body = 寫入剪貼簿失敗，內容仍保留，可以從系統匣選單再試一次。
ui-desktop-toast-settings-problem-title = PasteWarden 的設定有問題

## 指令錯誤（messageId）
ui-desktop-error-save-failed = 無法儲存設定。
ui-desktop-error-store-corrupt = 設定檔損毀，已改用預設值。
ui-desktop-error-key-unavailable = 無法從系統鑰匙圈讀取已登記機密的金鑰。
ui-desktop-error-worker-stopped = PasteWarden 沒有回應，請重新啟動。
ui-desktop-error-invalid-argument = 值不正確。
ui-desktop-error-allowlist-empty = 請輸入程式名稱。
ui-desktop-error-allowlist-too-long = 程式名稱太長。
ui-desktop-error-allowlist-duplicate = 這個程式已經在允許清單裡。
ui-desktop-error-allowlist-full = 允許清單已滿。
ui-desktop-error-allowlist-missing = 這個程式不在允許清單裡。
ui-desktop-error-label-too-long = 名稱最多 { $max } 個字。
ui-desktop-error-secrets-full = 最多只能登記 { $max } 筆機密。
ui-desktop-error-secret-missing = 這筆機密已經不存在。
ui-desktop-error-no-pending-paste = 目前沒有等待確認的貼上。
ui-desktop-error-nothing-to-restore = 沒有可以還原的內容。
ui-desktop-error-restore-failed = 無法還原內容。
ui-desktop-error-open-settings-failed = 無法開啟系統設定。
ui-desktop-error-unsupported = 這個系統不支援這項功能。

## 啟動時刪除舊版（C#）資料（Windows，phase-4.md §4.5）
ui-desktop-toast-legacy-removed-title = 請重新登記機密
ui-desktop-toast-legacy-removed-body = 舊版 ClipGuard 的資料已經刪除：它的金鑰無法搬到這個版本。請到設定裡重新登記機密。

## 儲存錯誤（crates/platform/src/store.rs StoreError::message_id）
# $file：檔名（settings.json、paste-guard.json、secrets.json；資料夾本身是空字串）
store-error-no-data-dir = 找不到可以存放 PasteWarden 設定的資料夾，重新啟動後設定不會保留。
store-error-io = 無法讀寫 PasteWarden 的資料（{ $file }）。
store-error-too-large = PasteWarden 的資料檔太大，已略過（{ $file }）。
# $field：值不正確的設定，可能是空字串
store-error-corrupt = PasteWarden 的資料檔損毀（{ $file }），已改用預設值。
store-error-key-unavailable = 系統鑰匙圈無法使用，所以無法登記機密。
store-error-key-access-denied = 系統鑰匙圈拒絕讀取已登記機密的金鑰。
store-error-key-corrupt = 系統鑰匙圈裡已登記機密的金鑰損毀。
store-error-key-missing = 系統鑰匙圈裡已登記機密的金鑰不見了，已登記的機密無法再辨識。請到設定裡清除已登記的機密，再重新登記。
store-error-key-platform = 無法使用系統鑰匙圈。
store-error-key-needs-consent = 要先經過你同意，PasteWarden 才能讀取鑰匙圈裡已登記機密的金鑰。
# macOS 鑰匙圈說明（phase-4.md §4.9.1）：設定頁看到這個 ID 就顯示說明卡
ui-desktop-keychain-needed = 要先經過你同意，PasteWarden 才能讀取鑰匙圈裡已登記機密的金鑰。請到設定的「登記的機密」看說明。
ui-desktop-secrets-not-loaded = 還沒有登記任何機密。
ui-desktop-error-autostart = 無法變更開機自動啟動的設定。
store-error-random = 系統無法產生隨機金鑰，請再試一次。
store-error-too-many-secrets = 最多只能登記 { $max } 筆機密。
store-error-registration = 無法登記這筆機密。
