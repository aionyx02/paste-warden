# 桌面版的 React 介面（apps/desktop/src）：設定頁、貼上確認框、第一次執行的導覽。
# id 一律用 `ui-desktop-` 前綴。系統匣、通知這類原生文字在 ui-desktop-native.ftl。
# `$platform` 是 windows、macos 或 linux。

## 共用
ui-desktop-cancel = 取消
ui-desktop-quit = 結束 PasteWarden
ui-desktop-restart = 重新啟動 PasteWarden
ui-desktop-error-generic = 發生錯誤，請再試一次。
ui-desktop-open-accessibility = 打開「輔助使用」設定

## Windows 關閉了 PasteWarden 的通知（phase-4.md §4.8.5）
ui-desktop-notify-off-title = Windows 關閉了 PasteWarden 的通知
ui-desktop-notify-disabled-app = 危險指令仍然會從剪貼簿清掉，但你不會看到提醒。按下面的按鈕打開 Windows 的「通知」設定，在應用程式清單找到 PasteWarden 並打開。在那之前，有東西被攔下時這個視窗會自己跳出來。
ui-desktop-notify-disabled-user = 這台電腦關閉了所有應用程式的通知。危險指令仍然會從剪貼簿清掉，但你不會看到提醒。按下面的按鈕打開 Windows 的「通知」設定，把最上面的「通知」打開。在那之前，有東西被攔下時這個視窗會自己跳出來。
ui-desktop-notify-disabled-policy = 通知被學校或公司的系統管理員關閉了，PasteWarden 沒辦法打開。危險指令仍然會從剪貼簿清掉，有東西被攔下時這個視窗會自己跳出來。
ui-desktop-notify-off-title-macos = macOS 關閉了 PasteWarden 的通知
ui-desktop-notify-disabled-app-macos = 危險指令仍然會從剪貼簿清掉，但你不會看到提醒。按下面的按鈕打開「系統設定 → 通知」，在 PasteWarden 打開「允許通知」。在那之前，有東西被攔下時這個視窗會自己跳出來。
ui-desktop-notify-not-asked-title = 還沒允許 PasteWarden 傳送通知
ui-desktop-notify-not-asked = macOS 預設不讓新的 App 傳送通知。不允許的話，危險指令仍然會從剪貼簿清掉，但第一次攔截時你只會看到系統的詢問視窗，看不到發生了什麼。按「允許通知」，再在系統跳出的視窗選「允許」。在那之前，有東西被攔下時這個視窗會自己跳出來。
ui-desktop-allow-notifications = 允許通知
ui-desktop-missed-heading-macos = { $time } 發生的事（PasteWarden 還不能傳送通知，所以顯示在這裡）
ui-desktop-test-notification = 傳送測試通知
ui-desktop-test-notification-sent-windows = 已送出。沒看到的話：檢查右下角的「請勿打擾」（或專注模式）是否開著；再到「設定 → 系統 → 通知 → PasteWarden」確認「顯示通知橫幅」有打開。接投影機時 Windows 可能會自動開啟請勿打擾。
ui-desktop-test-notification-sent-macos = 已送出。沒看到的話：檢查選單列的「專注模式」（例如「勿擾模式」）是否開著；再到「系統設定 → 通知 → PasteWarden」確認「允許通知」有打開，而且通知的顯示方式不是「無」。分享螢幕或鏡像輸出時 macOS 可能會自動開啟專注模式。
ui-desktop-open-notifications = 打開「通知」設定
ui-desktop-missed-heading = { $time } 發生的事（Windows 的通知被關掉了，所以改在這裡告訴你）
ui-desktop-missed-dismiss = 我知道了

## 保護狀態（§4.8.1）
ui-desktop-status-loading = 正在讀取保護狀態…
ui-desktop-status-title-normal = 所有保護都正常運作。
ui-desktop-status-title-degraded = 有部分保護打了折扣，原因寫在下面。
ui-desktop-status-title-failed = 有保護沒有在運作，原因寫在下面。
ui-desktop-area-watch = 監聽剪貼簿
ui-desktop-area-write = 清空、遮罩與還原
ui-desktop-area-foreground = 前景視窗（入口警告、允許清單）
ui-desktop-area-intercept = 貼上前確認
ui-desktop-state-active = 正常
ui-desktop-state-degraded = 部分受限
ui-desktop-state-unavailable = 無法使用
ui-desktop-status-unknown = 這項保護目前受到限制。

# 每個 Reason 一則（crates/platform/src/status.rs、§4.9.4）
ui-desktop-status-hook-lost = 貼上保護暫時失效：PasteWarden 收不到鍵盤事件，正在嘗試恢復。這段期間貼上機密不會先問你。一直沒有恢復的話，可以按「重新啟動 PasteWarden」。
ui-desktop-status-elevated-foreground = 目前的視窗以系統管理員身分執行，PasteWarden 攔不到這裡的貼上。惡意指令仍然會在複製時清掉。
ui-desktop-status-disabled-in-settings = 你在設定裡關掉了這項保護。
ui-desktop-status-secure-input = 有 App 開啟了安全輸入（例如密碼欄位或終端機的「安全鍵盤輸入」），這段期間攔不到貼上。
ui-desktop-status-no-accessibility = 沒有「輔助使用」權限，所以只會通知、不會在貼上前攔下來。授權後就會開始攔截。
ui-desktop-status-no-accessibility-after-update = 更新後 macOS 需要重新授權。系統設定裡舊的 PasteWarden 可能還顯示為開啟，但已經失效，請先移除再重新加入。
ui-desktop-status-pasteboard-access-ask = 每次讀剪貼簿 macOS 都會詢問。請到「系統設定 → 隱私權與安全性」，把 PasteWarden 讀取剪貼簿的權限改成「永遠允許」。
ui-desktop-status-pasteboard-access-denied = 系統設定拒絕 PasteWarden 讀取剪貼簿，所以無法檢查複製的內容。可以到「系統設定 → 隱私權與安全性」，把 PasteWarden 讀取剪貼簿的權限改成「永遠允許」。
ui-desktop-status-no-data-control = 這個桌面環境（例如 GNOME）不允許程式在背景讀剪貼簿。請用系統匣的「檢查剪貼簿」，或改裝瀏覽器擴充功能。
ui-desktop-status-xwayland-unverified = 只能透過 XWayland 監聽剪貼簿，在原生 Wayland App 裡複製的內容可能收不到。
ui-desktop-status-cosmic-disabled = COSMIC 預設不開放背景讀剪貼簿，要設定環境變數 COSMIC_DATA_CONTROL_ENABLED=1 後重新登入。
ui-desktop-status-no-foreign-toplevel = 拿不到目前的前景視窗，所以入口警告和允許清單都停用。
ui-desktop-status-wayland-no-intercept = Wayland 不允許程式攔截按鍵，所以只會通知、不會在貼上前攔下來。
ui-desktop-status-x11-no-intercept = 這個版本在 X11 上不攔截貼上（會和你的快捷鍵工具衝突），只會通知。
ui-desktop-status-no-display = 找不到圖形介面（沒有 Wayland 也沒有 X11），無法監聽剪貼簿。
ui-desktop-status-no-secret-service = 找不到 Secret Service（例如 GNOME Keyring、KWallet），沒辦法安全保存金鑰，所以無法登記機密。
ui-desktop-status-android-no-background = Android 不允許程式在背景讀剪貼簿。請在選取文字的選單或「分享」裡選 PasteWarden 來檢查。
ui-desktop-status-host-failed = PasteWarden 無法連上系統，目前沒辦法保護剪貼簿。請重新啟動 PasteWarden；一直發生的話請重新開機。

## 重新授權「輔助使用」（只用圖形介面）
ui-desktop-reauth-step-1 = 按下面的按鈕，或打開「系統設定 → 隱私權與安全性 → 輔助使用」。
ui-desktop-reauth-step-2 = 在清單裡選 PasteWarden，按下方的「−」移除。開關看起來是開的也要移除。
ui-desktop-reauth-step-3 = 按「+」，到「應用程式」資料夾選 PasteWarden，再把它的開關打開。
ui-desktop-reauth-step-4 = 回到 PasteWarden，狀態幾秒內會更新。一分鐘後還沒恢復的話，從選單列圖示結束 PasteWarden 再重新打開。

## 設定頁
ui-desktop-settings-title = 剪貼簿守門員設定
ui-desktop-settings-subtitle = 所有檢查都在這台電腦上完成，剪貼簿內容不會送到任何地方。
ui-desktop-nav-label = 設定目錄
ui-desktop-section-status = 保護狀態
ui-desktop-section-paste-guard = 貼上機密前先確認
ui-desktop-section-paste-guard-desc = 剪貼簿裡有機密時，貼上前先讓你選擇取消、貼遮罩版或貼原文。
ui-desktop-paste-guard-keyboard-only = 只攔鍵盤貼上（{ $platform ->
        [macos] Cmd+V
       *[other] Ctrl+V
    } 等）。右鍵選單、「編輯 → 貼上」和拖放都攔不到，詳見下方的「保護範圍」。
ui-desktop-paste-guard-registered = 貼上登記的機密前先確認
ui-desktop-paste-guard-registered-desc = 你在下面登記過的密碼、金鑰等。
ui-desktop-paste-guard-detected = 貼上偵測到的機密前先確認
ui-desktop-paste-guard-detected-desc = 身分證字號、信用卡號、API key、私鑰、助記詞等。
ui-desktop-section-allowlist = 允許清單
ui-desktop-section-allowlist-desc = 貼到這些 App 時不會先問你，例如密碼管理器。用程式名稱比對，必須完全相同。
ui-desktop-allowlist-label = 程式名稱
ui-desktop-allowlist-placeholder = { $platform ->
        [windows] 例如 KeePassXC.exe
        [macos] 例如 org.keepassxc.keepassxc
       *[other] 例如 keepassxc
    }
ui-desktop-allowlist-add = 加入
ui-desktop-allowlist-none = 目前沒有自訂的 App。
ui-desktop-allowlist-remove = 從允許清單移除 { $name }
ui-desktop-allowlist-empty-name = 請輸入程式名稱。
ui-desktop-section-secrets = 登記的機密
ui-desktop-section-secrets-desc = 登記你常用的密碼或金鑰，偵測規則認不出來的機密也能在貼上前提醒你。
ui-desktop-secrets-secret = 要登記的機密
ui-desktop-secrets-confirm = 再輸入一次
ui-desktop-secrets-label = 名稱（選填）
ui-desktop-secrets-label-placeholder = 例如：公司 VPN 密碼
ui-desktop-secrets-add = 登記
ui-desktop-secrets-added = 已登記。
ui-desktop-secrets-privacy = PasteWarden 只保存機密的 HMAC 雜湊，不保存原文，也無法再顯示它。名稱會以明文保存，請不要把機密寫在名稱裡。
ui-desktop-secrets-list = 已登記
ui-desktop-secrets-none = 還沒有登記任何機密。
ui-desktop-secrets-meta = { $length } 個字元 · { $date } 登記
ui-desktop-secrets-remove = 移除
ui-desktop-secrets-remove-label = 移除「{ $label }」
ui-desktop-secrets-remove-confirm = 確定移除
ui-desktop-secrets-forget = 清除所有登記的機密
ui-desktop-secrets-forget-desc = 刪除所有已登記的機密。如果 PasteWarden 說系統金鑰儲存區（Windows 認證管理員、macOS 鑰匙圈）裡的金鑰不見了，可以用這個清掉，再重新登記。
ui-desktop-secrets-forget-confirm = 全部清除
ui-desktop-secrets-keychain-note = 比對用的金鑰存在系統的金鑰儲存區（macOS 鑰匙圈、Windows 認證管理員），不會寫在一般檔案裡。

## macOS 鑰匙圈說明（phase-4.md §4.9.1）：在 macOS 跳出鑰匙圈視窗之前顯示
ui-desktop-keychain-title = 讀取鑰匙圈之前，先跟你說明
ui-desktop-keychain-paused = 在你按「繼續」之前，PasteWarden 不會讀取鑰匙圈，登記機密的偵測也先暫停。其他保護照常運作。
ui-desktop-keychain-why-title = 為什麼需要鑰匙圈
ui-desktop-keychain-why = 你登記的機密只以 HMAC 雜湊保存，比對時要用一把金鑰。這把金鑰是 PasteWarden 在你第一次登記時自己產生的，存在 macOS 鑰匙圈裡。
ui-desktop-keychain-scope-title = 會存取什麼
ui-desktop-keychain-scope = 只有 PasteWarden 自己建立的一筆項目：名稱「PasteWarden」、帳號「registered-secrets-hmac-key」。不會讀取你的其他密碼、憑證或鑰匙圈項目，金鑰也不會離開這台 Mac。
ui-desktop-keychain-prompt-title = 按「繼續」之後
ui-desktop-keychain-prompt = macOS 會跳出「「PasteWarden」想存取鑰匙圈中的密碼「PasteWarden」」。這是 macOS 自己的視窗：輸入這台 Mac 的登入密碼，再按「永遠允許」。密碼由 macOS 驗證，PasteWarden 拿不到。
ui-desktop-keychain-update-title = 為什麼更新後又問一次
ui-desktop-keychain-update = PasteWarden 沒有 Apple 開發者簽章，macOS 會把每個新版本當成新的程式，所以每次更新後會再問一次。按「永遠允許」之後，這個版本就不會再問；只按「允許」的話，下次開啟 PasteWarden 時會再問。
ui-desktop-keychain-continue = 繼續
ui-desktop-keychain-pending = 你剛才輸入的機密先保留在記憶體裡，不會寫進檔案。按「繼續」並在 macOS 視窗允許後，會自動完成登記，不用重新輸入；10 分鐘內沒有完成就會丟棄。
ui-desktop-keychain-pending-done = 已完成登記你剛才輸入的機密。
ui-desktop-keychain-denied = macOS 沒有允許讀取，登記機密的偵測仍然暫停。要再試一次，請按「繼續」，在 macOS 的視窗裡按「永遠允許」。
ui-desktop-keychain-forget-hint = 不想讓 PasteWarden 讀取鑰匙圈的話，可以清除所有登記的機密。其他保護不受影響。
ui-desktop-section-scope = 保護範圍
ui-desktop-section-scope-desc = 不同的貼上方式受到的保護不一樣。這張表會跟著上方的保護狀態即時更新。
ui-desktop-scope-caption = 每種貼上方式受到哪些保護
ui-desktop-scope-col-method = 貼上方式
ui-desktop-scope-col-copy = 複製當下（清掉惡意指令）
ui-desktop-scope-col-confirm = 貼上前確認（機密）
ui-desktop-scope-cell-covered = 涵蓋
ui-desktop-scope-cell-partial = 目前受限
ui-desktop-scope-cell-not-covered = 不涵蓋
ui-desktop-scope-cell-unavailable = 目前無法使用
ui-desktop-scope-method-keyboard = 鍵盤（{ $platform ->
        [macos] Cmd+V
       *[other] Ctrl+V
    }）
ui-desktop-scope-method-context-menu = 右鍵選單的「貼上」
ui-desktop-scope-method-edit-menu = App 的「編輯 → 貼上」
ui-desktop-scope-method-drag-drop = 拖放
ui-desktop-scope-method-remote-desktop = 遠端桌面的剪貼簿同步
ui-desktop-scope-method-elevated = 貼到系統管理員視窗
ui-desktop-scope-method-secure-input = 開啟安全輸入時
ui-desktop-scope-method-middle-click = 滑鼠中鍵（PRIMARY 選取）
ui-desktop-scope-note-commands = 惡意指令在你複製的當下就被清掉，剪貼簿裡已經沒有東西，所以不論用哪種方式貼上都貼不出來。
ui-desktop-scope-note-secrets = 機密的「貼上前確認」只在鍵盤貼上時有效。用右鍵、選單或拖放貼上機密時，PasteWarden 不會先問你。
ui-desktop-scope-note-elevated = 系統管理員視窗不是完全沒有保護：惡意指令一樣在複製時清掉，入口警告也照常顯示；只有機密的貼上前確認攔不到。
ui-desktop-section-limits = { $platform ->
        [windows] Windows 上的已知限制
        [macos] macOS 上的已知限制
       *[other] Linux 上的已知限制
    }
ui-desktop-limits-windows-1 = 以系統管理員身分執行的視窗收不到 PasteWarden 的按鍵攔截，機密貼進去前不會先問你。
ui-desktop-limits-windows-2 = 複製後立刻貼上時，PasteWarden 會先等分析完成（最多 2 秒）；超過時間就不貼，並跳出提醒。
ui-desktop-limits-macos-1 = PasteWarden 每 250 毫秒檢查一次剪貼簿。複製後不到這個時間就按 Cmd+V，可能來不及攔下。
ui-desktop-limits-macos-2 = 有 App 開啟安全輸入時（例如密碼欄位、終端機的「安全鍵盤輸入」），攔不到貼上。
ui-desktop-limits-macos-3 = 從 v0.1.4 之前的版本更新後，要到「輔助使用」移除舊的項目再重新加入一次，貼上攔截才會恢復；之後的更新會保留授權。
ui-desktop-limits-linux-1 = 這個版本在 Linux 上不攔截貼上，只在複製時清掉惡意指令並提醒你。
ui-desktop-limits-linux-2 = 不監聽滑鼠中鍵用的 PRIMARY 選取。KeePassXC 等密碼管理器也會把密碼放在那裡，用中鍵就能貼出去。
ui-desktop-limits-linux-3 = GNOME 不允許程式在背景讀剪貼簿，建議改裝瀏覽器擴充功能。
ui-desktop-limits-linux-4 = Wayland 下如果拿不到前景視窗，入口警告和允許清單會停用。
ui-desktop-section-appearance = 外觀與語言
ui-desktop-section-appearance-desc = 預設跟隨系統，也可以手動指定。
ui-desktop-section-startup = 開機與背景執行
ui-desktop-section-startup-desc = PasteWarden 要一直在背景執行才能保護剪貼簿。
ui-desktop-autostart = 開機時自動啟動
ui-desktop-autostart-desc = 登入電腦後自動在背景啟動，不會打開視窗。預設開啟。
# $platform：windows、macos、linux
ui-desktop-background = { $platform ->
    [macos] 關閉視窗後，PasteWarden 會繼續在背景保護你：圖示在畫面上方的選單列，Dock 裡不會有圖示。要完全結束，請按選單列圖示，再按「結束」。
    [windows] 關閉視窗後，PasteWarden 會繼續在背景保護你：圖示在工作列右側的系統匣（可能收在「^」裡）。要完全結束，請對圖示按右鍵，再按「結束」。
   *[other] 關閉視窗後，PasteWarden 會繼續在背景保護你：圖示在系統匣。要完全結束，請從圖示的選單按「結束」。
}
ui-desktop-section-diagnostics = 診斷與回報問題
ui-desktop-section-diagnostics-desc = 遇到問題時，把診斷資訊附在 GitHub issue 裡，我們比較容易找到原因。
ui-desktop-diag-privacy = 診斷資訊只有版本、保護狀態、設定和最近的事件代碼（例如「攔截了一次貼上，使用者選了遮罩版」），不含剪貼簿內容、機密、視窗標題或完整網址。只存在記憶體裡，不會自動送出；先看過內容，再自己決定要不要附上。
ui-desktop-diag-show = 顯示診斷資訊
ui-desktop-diag-refresh = 重新整理
ui-desktop-diag-preview = 診斷資訊內容
ui-desktop-diag-copy = 複製
ui-desktop-diag-save = 存到「下載」資料夾
ui-desktop-diag-clear = 清除紀錄
ui-desktop-diag-report = 到 GitHub 回報問題
ui-desktop-diag-copied = 已複製，可以貼到 GitHub issue 的「診斷資訊」欄位。
ui-desktop-diag-saved = 已存到 { $path }
ui-desktop-diag-cleared = 已清除事件紀錄和崩潰紀錄。
ui-desktop-diag-opened = 已在瀏覽器開啟回報表單。
ui-desktop-update-none = 沒有可以下載的新版本。
ui-desktop-diag-save-failed = 無法儲存診斷資訊。
ui-desktop-diag-open-failed = 無法開啟瀏覽器，請自行前往 github.com/aionyx02/paste-warden/issues。
ui-desktop-section-about = 關於
ui-desktop-about-version = PasteWarden 剪貼簿守門員 { $version }
ui-desktop-about-privacy = 不收集使用資料、不自動回報錯誤，也不會把剪貼簿內容送到網路上。
ui-desktop-about-tagline = 把剪貼簿當成信任邊界：擋下假驗證指令、隱藏字元和地址掉包，也防止機密被貼出去。
ui-desktop-about-repo = GitHub 專案
ui-desktop-about-site = 文件與線上試玩
ui-desktop-update-auto = 自動檢查新版本
ui-desktop-update-auto-desc = 每天向 GitHub 查一次有沒有新版，只送出版本號，不送任何剪貼簿內容或個人資料。關掉後完全不連網。
ui-desktop-update-check-now = 立即檢查
ui-desktop-update-checking = 正在檢查…
ui-desktop-update-latest = 已經是最新版。
ui-desktop-update-failed = 現在無法連上 GitHub，稍後會再試。
ui-desktop-update-last-checked = 上次檢查：{ $time }
ui-desktop-update-available = 有新版本 { $latest }（目前是 { $current }）
ui-desktop-update-how = 按下載後用瀏覽器下載安裝檔，執行它就會覆蓋舊版，設定和登記的機密都會保留。
ui-desktop-update-download = 下載 { $version }
ui-desktop-update-open-page = 打開下載頁
ui-desktop-update-notes = 更新內容

## 機密種類（確認框）
ui-desktop-kind-national-id = 身分證字號
ui-desktop-kind-resident-certificate = 居留證號
ui-desktop-kind-business-id = 統一編號
ui-desktop-kind-credit-card = 信用卡號
ui-desktop-kind-mobile-phone = 手機號碼
ui-desktop-kind-api-key = API key 或私鑰
ui-desktop-kind-registered = 你登記的機密
ui-desktop-kind-phone-number = 電話號碼
ui-desktop-kind-bank-account = 銀行帳號
ui-desktop-kind-mnemonic = 錢包助記詞
ui-desktop-kind-other = 其他機密

## 貼上確認框
ui-desktop-confirm-title = 剪貼簿裡有機密
ui-desktop-confirm-desc = 你要貼上的內容含有機密，要怎麼處理？
ui-desktop-confirm-desc-target = 你要貼到 { $target } 的內容含有機密，要怎麼處理？
ui-desktop-confirm-kinds = 偵測到
ui-desktop-confirm-preview = 遮罩版預覽
ui-desktop-confirm-keys = 按 Enter 或 Esc 會取消，什麼都不貼。
ui-desktop-confirm-cancel = 取消
ui-desktop-confirm-masked = 貼遮罩版
ui-desktop-confirm-original = 貼原文
ui-desktop-confirm-waiting = 沒有等待確認的貼上。

## 第一次執行的導覽
ui-desktop-onboarding-title = 歡迎使用剪貼簿守門員
ui-desktop-onboarding-progress = 第 { $step } 步，共 { $total } 步
ui-desktop-onboarding-next = 下一步
ui-desktop-onboarding-back = 上一步
ui-desktop-onboarding-welcome-title = 歡迎使用剪貼簿守門員
ui-desktop-onboarding-welcome-1 = PasteWarden 會在背景檢查你複製的內容。網頁騙你複製的惡意指令，會在複製的當下被清掉。
ui-desktop-onboarding-welcome-2 = 剪貼簿裡有身分證字號、信用卡號、API key 或你登記的密碼時，用鍵盤貼上前會先問你。
ui-desktop-onboarding-welcome-privacy = 所有檢查都在這台電腦上完成，剪貼簿內容不會送到任何地方。
ui-desktop-onboarding-limits-title = 先說清楚：哪些情況保護不到
ui-desktop-onboarding-limits-intro = PasteWarden 只看得到鍵盤的貼上快速鍵。右鍵選單的「貼上」、App 的「編輯 → 貼上」、拖放、遠端桌面的剪貼簿同步，它都攔不到。
ui-desktop-onboarding-limits-commands = 惡意指令不受影響：它們在複製的當下就被清掉，不論怎麼貼都貼不出來。
ui-desktop-onboarding-limits-secrets = 但機密的貼上前確認只在鍵盤貼上時有效。用其他方式貼上機密時，PasteWarden 不會先問你。
ui-desktop-onboarding-limits-later = 之後可以在設定頁的「保護範圍」再看一次這張表。
ui-desktop-onboarding-limits-ack = 我知道了
ui-desktop-onboarding-mac-accessibility-title = 允許 PasteWarden 攔截貼上
ui-desktop-onboarding-mac-accessibility-why = 要在你按 Cmd+V 時先攔下來問你，macOS 需要你在「輔助使用」裡允許 PasteWarden。PasteWarden 只看貼上的快速鍵，不記錄你打的字。
ui-desktop-onboarding-mac-accessibility-without = 不授權也可以：PasteWarden 仍然會檢查複製的內容並通知你，只是不會在貼上前攔下來。
ui-desktop-onboarding-mac-step-1 = 按下面的按鈕，打開「系統設定 → 隱私權與安全性 → 輔助使用」。
ui-desktop-onboarding-mac-step-2 = 在清單裡找到 PasteWarden，把開關打開。清單裡沒有的話，按「+」到「應用程式」資料夾選 PasteWarden。
ui-desktop-onboarding-mac-step-3 = 回到這裡，授權成功後會顯示「已取得權限」。
ui-desktop-onboarding-mac-granted = 已取得權限，貼上攔截已經啟用。
ui-desktop-onboarding-mac-notify-title = 允許 PasteWarden 傳送通知
ui-desktop-onboarding-mac-notify-why = 攔下危險指令或發現你要貼出機密時，PasteWarden 會用通知告訴你。macOS 預設不讓新的 App 傳送通知，現在先允許，第一次攔截時才不會只看到系統的詢問視窗。
ui-desktop-onboarding-mac-notify-step-1 = 按下面的「允許通知」。
ui-desktop-onboarding-mac-notify-step-2 = 系統跳出「“PasteWarden”想要傳送通知」時，選「允許」。
ui-desktop-onboarding-mac-notify-granted = 已允許通知。
ui-desktop-onboarding-done-title = 設定完成
ui-desktop-onboarding-done-1 = 按「開始使用」後會打開設定頁，可以確認保護狀態、傳送測試通知、登記機密。之後 PasteWarden 會常駐在系統匣（macOS 是選單列），從那裡的選單隨時能再打開設定。
ui-desktop-onboarding-done-2 = 保護打折扣的時候，圖示會改變，設定頁也會寫明原因。
ui-desktop-onboarding-finish = 開始使用
