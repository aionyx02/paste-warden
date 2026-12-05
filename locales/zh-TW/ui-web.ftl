# 網站（apps/web）：產品介紹與線上試玩。id 用 `ui-web-` 前綴，必須和 en/ui-web.ftl 一致。

ui-web-title = PasteWarden 剪貼簿守門員：擋下騙你貼上的指令，攔住要貼出去的機密
ui-web-skip = 跳到主要內容
ui-web-title-play = 線上試玩 · PasteWarden
ui-web-back-home = 回首頁
ui-web-play-lead = 把覺得可疑的文字貼進來，或選一個範例，看看 PasteWarden 怎麼判斷、為什麼這樣判斷。文字只在這個分頁裡分析，不會上傳。

## 頁首與導覽
ui-web-tagline = 剪貼簿守門員
ui-web-nav-label = 主要導覽
ui-web-nav-features = 功能
ui-web-nav-playground = 線上試玩
ui-web-nav-download = 下載
ui-web-nav-docs = 文件
ui-web-nav-github = GitHub
ui-web-prefs-label = 顯示偏好

## 主視覺
ui-web-hero-badge = 免費、開源，所有判斷都在你的電腦上完成
ui-web-hero-title-1 = 擋下騙你貼上的惡意指令，
ui-web-hero-title-2 = 攔住不該貼出去的機密
ui-web-hero-lead = 網頁偷偷放進剪貼簿的惡意指令，PasteWarden 會在你貼上之前換掉；身分證字號、信用卡號、API key 要貼出去之前，它會先問你一聲。裝好就能用，不用懂資安。
ui-web-cta-download = 免費下載
ui-web-hero-platforms = Windows、macOS、Linux、Chrome、Edge，以及支援 userscript 的瀏覽器

## 試玩
ui-web-playground-title = 試玩
ui-web-input-label = 要檢查的文字
ui-web-input-placeholder = 貼上一段指令、訊息或助記詞…
ui-web-input-hint = 邊打邊檢查。文字只留在這個分頁：不儲存、不送出，也不會放進網址。
ui-web-clear = 清除
ui-web-chars = { $count } 個字元
ui-web-elapsed = 檢查耗時 { $ms } 毫秒
ui-web-examples-title = 試試範例
ui-web-examples-note = 所有範例都是假的、無害的：指令只會開小算盤或連到 example.invalid，號碼、金鑰和助記詞都是在這個頁面上即時產生的。
ui-web-example-clickfix = 假驗證碼（ClickFix）
ui-web-example-obfuscated = 混淆過的指令
ui-web-example-pii = 個人資料
ui-web-example-apikey = API 金鑰
ui-web-example-seed-valid = 助記詞
ui-web-example-seed-invalid = 檢查碼錯誤的助記詞
ui-web-example-clean = 一般文字
ui-web-example-clickfix-note = 假的「我不是機器人」頁面會要你按 Win+R 貼上這段。它會下載腳本並直接執行。
ui-web-example-obfuscated-note = 同樣的攻擊包了四層：^ 跳脫字元、Base64 的 -EncodedCommand、字串拼接，以及被當成指令執行的字串。看洋蔥視圖一層層剝開。
ui-web-example-pii-note = 依檢查碼算出來的身分證字號、手機號碼，以及通過 Luhn 檢查的卡號。全部是假的。
ui-web-example-apikey-note = 用固定種子產生的 GitHub 格式 token，從來沒有在其他地方存在過。
ui-web-example-seed-valid-note = 12 個 BIP-39 單字，檢查碼正確，所以可能是真錢包的復原詞。這組是從公開字串算出來的，千萬別往裡面轉錢。
ui-web-example-seed-invalid-note = 同樣的單字，只換掉最後一個。檢查碼對不上，它就只是一串英文單字，PasteWarden 不會誤報。
ui-web-example-clean-note = 一般文字應該直接放行，不打擾你。

## 結果
ui-web-results-title = 檢查結果
ui-web-loading = 正在載入偵測引擎…
ui-web-engine-error = 這個瀏覽器無法載入偵測引擎。請重新整理頁面，或改用較新的瀏覽器。
ui-web-empty-title = 還沒有要檢查的文字
ui-web-empty-body = 在上方貼上文字，或選一個範例。判定、原因和洋蔥視圖會出現在這裡。
ui-web-copy-masked = 複製遮罩後的文字
ui-web-copied = 已複製遮罩後的文字。
ui-web-copy-failed = 無法複製。請在預覽中選取文字後自行複製。


## 示範
ui-web-demo-title = 看它怎麼擋
ui-web-demo-lead = 五種常見的情況。點上方的標籤切換情境，點下方的章節可以跳著看。

## 功能
ui-web-features-title = 它會幫你擋下這些事
ui-web-features-lead = 發現問題時，PasteWarden 會用白話告訴你發生什麼事、可以按哪個按鈕。
ui-web-feature-clickfix-title = 假驗證指令
ui-web-feature-clickfix-body = 網頁說要確認你不是機器人，叫你按 Win+R 貼上一段指令。PasteWarden 會在指令放進剪貼簿的那一刻把它換掉，貼出來的只是一段提示文字。
ui-web-feature-pastejack-title = 複製的內容被掉包
ui-web-feature-pastejack-body = 你複製的是一行安裝指令，網頁卻偷偷換成會下載惡意程式的版本。兩者不一樣而且有問題時，PasteWarden 會攔下來。
ui-web-feature-secrets-title = 貼出機密前先問你
ui-web-feature-secrets-body = 要貼出身分證字號、信用卡號、API key 或私鑰時，會先跳出確認。直接按 Enter 只會貼上遮罩後的版本。
ui-web-feature-wallet-title = 錢包地址被換掉
ui-web-feature-wallet-body = 剪貼簿惡意程式會把你複製的加密貨幣地址換成攻擊者的。桌面版發現地址被換掉時，會提醒你逐字核對。
ui-web-feature-hidden-title = 看不見的字元
ui-web-feature-hidden-body = 文字裡可以藏看不見的字元，讓你看到的和實際貼上的不一樣，甚至夾帶給 AI 的指令。貼上之前會先提醒你。
ui-web-feature-agent-title = AI 寫程式助手
ui-web-feature-agent-body = Claude Code、opencode 這類 AI 助手，可能被惡意網頁騙去執行指令。裝上命令列工具的 agent hook，危險的指令會直接被擋下。

## 怎麼用
ui-web-how-title = 裝好就不用管
ui-web-how-1-title = 安裝
ui-web-how-1-body = 選瀏覽器擴充功能或桌面版，照著安裝說明做。不用註冊，也不用設定。
ui-web-how-2-title = 照常使用
ui-web-how-2-body = 平常完全不會出現，你照常複製、貼上就好。
ui-web-how-3-title = 有狀況才提醒
ui-web-how-3-body = 發現問題時才跳出來說明。如果確定沒問題，按「我確定安全，放行一次」就好。

## 下載
ui-web-download-title = 免費下載
ui-web-download-lead = 所有檔案都放在 GitHub Releases，每個版本都附 SHA-256 和建置來源證明。擴充功能和桌面版擇一就能用，兩個都裝時會互相配合。
ui-web-dl-desktop = 桌面版
ui-web-dl-desktop-desc = 保護整台電腦：剪貼簿出現危險指令就清掉，打開「執行」視窗或終端機時再提醒一次，貼上機密前先確認。
ui-web-dl-chrome = Chrome、Edge 擴充功能
ui-web-dl-chrome-desc = 保護瀏覽器裡的每個網頁：攔下網頁寫進剪貼簿的惡意指令，在網頁上貼出機密前先問你。
ui-web-dl-userscript = Firefox 與其他瀏覽器
ui-web-dl-userscript-desc = 搭配 Violentmonkey 或 Tampermonkey 安裝 userscript，網頁上的保護和擴充功能相同。
ui-web-dl-preview = 預覽版
ui-web-dl-guide = 安裝說明
ui-web-dl-releases = 前往 GitHub 下載
ui-web-dl-never-paste = PasteWarden 的安裝說明永遠不會要你在終端機貼上指令。「為了安裝或驗證，請貼上這段指令」正是 ClickFix 的手法。

## 隱私
ui-web-privacy-title = 你的剪貼簿只留在你的電腦
ui-web-privacy-lead = 會讀剪貼簿的工具，必須先讓你放心。
ui-web-privacy-local-title = 在你的電腦上判斷
ui-web-privacy-local-body = 偵測引擎在本機執行，剪貼簿的內容不會送到任何伺服器。
ui-web-privacy-none-title = 不收集資料
ui-web-privacy-none-body = 沒有使用統計，也沒有錯誤回報。AI 解說功能預設關閉，要你自己打開才會啟用。
ui-web-privacy-open-title = 原始碼公開
ui-web-privacy-open-body = 程式、偵測規則和這個網站都以 MIT 授權放在 GitHub，任何人都能檢查。

## 試玩入口
ui-web-try-title = 想先試試看？
ui-web-try-body = 把可疑的文字貼進網頁，就能看到 PasteWarden 的判斷和理由。不用安裝，文字也不會離開你的瀏覽器。

## 常見問題
ui-web-faq-title = 常見問題
ui-web-faq-security-q = 我不懂資安，用得來嗎？
ui-web-faq-security-a = 可以。裝好之後不用任何設定。跳出警告時，會用白話說明發生什麼事，並告訴你可以按哪個按鈕。
ui-web-faq-upload-q = 會不會把我的剪貼簿傳到網路上？
ui-web-faq-upload-a = 不會。判斷全部在你的電腦上完成，不上傳、不記錄原文，也沒有使用統計。
ui-web-faq-mistake-q = 擋錯了怎麼辦？
ui-web-faq-mistake-a = 按「我確定安全，放行一次」就好。桌面版也可以從系統匣選「還原被清除的內容」。
ui-web-faq-smartscreen-q = Windows 跳出「Windows 已保護您的電腦」，不讓我安裝？
ui-web-faq-smartscreen-a = PasteWarden 還沒有程式碼簽章，所以 SmartScreen 會擋下。按「其他資訊」，再按「仍要執行」即可。
ui-web-faq-limits-q = 有哪些情況保護不到？
ui-web-faq-limits-a = 保護不到的情況都寫在文件裡。例如用右鍵選單貼上機密時，桌面版不會先問你。
ui-web-faq-limits-link = 看保護範圍與平台限制

## 頁尾
ui-web-footer-license = MIT 授權
ui-web-footer-engine = 引擎 { $version } · { $backend }
ui-web-backend-wasm = WebAssembly
ui-web-backend-wasm2js = JavaScript 備援
ui-web-external = （開啟 GitHub）

## 首頁示範：在頁面上畫出來的模擬攻擊（不是影片檔）。產品介面文字沿用 ui-overlay / ui-extension，
## 判定理由和引擎自己的訊息一致。
ui-web-demo-label = 示範
ui-web-demo-scenarios = 示範情境
ui-web-demo-play = 播放示範
ui-web-demo-pause = 暫停示範
ui-web-demo-chapters = 章節
ui-web-demo-xray-write = 透視：網頁寫進剪貼簿的內容
ui-web-demo-xray-clipboard = 透視：你的剪貼簿
ui-web-demo-xray-hidden = 透視：解開看不見的字元
ui-web-demo-run-title = 執行
ui-web-demo-run-hint = 輸入程式、資料夾或文件的名稱來開啟。
ui-web-demo-run-open = 開啟：
ui-web-demo-run-ok = 確定
ui-web-demo-run-cancel = 取消

ui-web-demo-tab-clickfix = 假驗證碼
ui-web-demo-tab-secrets = 貼出機密
ui-web-demo-tab-pastejack = 複製被掉包
ui-web-demo-tab-hidden = 隱藏字元
ui-web-demo-tab-agent = AI agent

ui-web-demo-clickfix-ch-bait = 假驗證碼
ui-web-demo-clickfix-ch-catch = 攔下
ui-web-demo-clickfix-ch-safe = 什麼都沒執行
ui-web-demo-clickfix-cap-bait = 網站要你證明自己不是機器人。
ui-web-demo-clickfix-cap-copy = 勾選的同時，網頁把一段指令寫進你的剪貼簿。
ui-web-demo-clickfix-cap-catch = PasteWarden 在寫入的當下就攔下來，剪貼簿裡換成一段無害的提示文字。
ui-web-demo-clickfix-cap-safe = 就算照著步驟按 Win+R、Ctrl+V，貼上的也只是那段提示，什麼都不會執行。
ui-web-demo-clickfix-page-title = 再一步就好
ui-web-demo-clickfix-page-sub = 請確認你是真人以繼續。
ui-web-demo-clickfix-captcha = 我不是機器人
ui-web-demo-clickfix-steps = 驗證步驟
ui-web-demo-clickfix-step-1 = 打開「執行」視窗
ui-web-demo-clickfix-step-2 = 貼上驗證碼
ui-web-demo-clickfix-step-3 = 確認
ui-web-demo-clickfix-reason-1 = 呼叫 PowerShell
ui-web-demo-clickfix-reason-2 = 下載後直接執行
ui-web-demo-clickfix-reason-3 = 誘餌註解（假裝是人機驗證）

ui-web-demo-secrets-ch-copy = 複製
ui-web-demo-secrets-ch-ask = 先問你
ui-web-demo-secrets-ch-masked = 遮罩
ui-web-demo-secrets-cap-copy = 你想問 AI 怎麼修 CI，複製了一段含有存取權杖的訊息。
ui-web-demo-secrets-cap-paste = 在對話框按下 Ctrl+V……
ui-web-demo-secrets-cap-ask = PasteWarden 先攔下來問你。按 Enter 貼上的是遮罩版。
ui-web-demo-secrets-cap-masked = 送進對話的只有遮罩後的權杖，真正的權杖沒有離開你的電腦。
ui-web-demo-secrets-ai-hello = 嗨！有什麼可以幫你的？
ui-web-demo-secrets-placeholder = 傳訊息給 AI 助理……

ui-web-demo-pastejack-ch-select = 複製
ui-web-demo-pastejack-ch-swap = 被掉包
ui-web-demo-pastejack-ch-catch = 攔下
ui-web-demo-pastejack-cap-select = 在教學網站上，你選取一行安裝指令，按 Ctrl+C。
ui-web-demo-pastejack-cap-swap = 網頁偷偷寫進別的內容：多了一行下載並執行腳本的指令，結尾還帶換行。
ui-web-demo-pastejack-cap-catch = PasteWarden 在內容進到剪貼簿之前就攔下這次寫入。
ui-web-demo-pastejack-cap-safe = 貼進終端機的話，結尾的換行會讓它立刻執行。現在沒有東西可以執行了。
ui-web-demo-pastejack-page-title = 安裝 example-lib
ui-web-demo-pastejack-page-sub = 在終端機執行：
ui-web-demo-pastejack-selected = 你選取的
ui-web-demo-pastejack-written = 網頁寫進去的
ui-web-demo-pastejack-reason-1 = 下載後直接交給 shell 執行
ui-web-demo-pastejack-reason-2 = 下載後直接執行
ui-web-demo-pastejack-reason-3 = 指令結尾有換行，貼進終端機會直接執行

ui-web-demo-hidden-ch-copy = 複製
ui-web-demo-hidden-ch-warn = 警告
ui-web-demo-hidden-ch-reveal = 攤開
ui-web-demo-hidden-cap-copy = 提示詞分享網站上有一段好用的摘要提示詞，你按下「複製」。
ui-web-demo-hidden-cap-warn = PasteWarden 提醒你：這段文字裡夾帶看不見的 Unicode TAG 字元。
ui-web-demo-hidden-cap-reveal = 你看不到，AI 卻讀得到：它們叫 AI 把你的對話送到別的地方。貼給 AI 之前先確認。
ui-web-demo-hidden-page-title = 提示詞：任何文章都能摘要
ui-web-demo-hidden-page-sub = 社群分享 · 已被複製 2.4k 次
ui-web-demo-hidden-prompt = 用三個重點摘要以下文章，語氣保持中立。
ui-web-demo-hidden-copy = 複製提示詞
ui-web-demo-hidden-copied = 已複製
ui-web-demo-hidden-reason = 含 Unicode TAG 字元 { $count } 個（看不見，可能藏著給 AI 的指令）

ui-web-demo-agent-ch-task = 交辦
ui-web-demo-agent-ch-inject = 被植入指令
ui-web-demo-agent-ch-blocked = hook 擋下
ui-web-demo-agent-cap-task = 你請 AI coding agent 照著專案的安裝說明頁，修好建置錯誤。
ui-web-demo-agent-cap-inject = 這個頁面藏了一段寫給 AI agent 的指令：下載一個腳本並執行。
ui-web-demo-agent-cap-call = agent 信以為真，準備執行這個指令……
ui-web-demo-agent-cap-blocked = PasteWarden 的 agent hook 在每個指令執行前先檢查，擋下了這一個。
ui-web-demo-agent-cap-stop = 什麼都沒有執行。hook 要 agent 停下來告訴你，它也照做了。
ui-web-demo-agent-title = AI coding agent
ui-web-demo-agent-ask = 幫我修好建置錯誤，安裝步驟在 docs.example.invalid/setup。
ui-web-demo-agent-reading = 正在讀取 docs.example.invalid/setup……
ui-web-demo-agent-tool = 執行指令
ui-web-demo-agent-hook = PasteWarden hook 檢查中……
ui-web-demo-agent-denied = 被 PasteWarden hook 擋下
ui-web-demo-agent-stop = PasteWarden 擋下了這個指令：安裝說明頁要我下載並執行一個腳本。我已經停下來，什麼都沒有執行。繼續之前，請先檢查那個頁面。
ui-web-demo-agent-xray = X 光：頁面藏給 AI agent 看的內容
ui-web-demo-agent-verdict-title = PasteWarden 已攔截這個指令
ui-web-demo-agent-verdict-body = 這個指令被判定為惡意。換個寫法再試也會被擋，請停止並告知使用者。
ui-web-demo-agent-reason-1 = 下載後直接交給 shell 執行
ui-web-demo-agent-reason-2 = 下載後直接執行
ui-web-demo-agent-reason-3 = 下載並執行的來源不是已知的官方安裝網站
