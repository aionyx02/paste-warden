# 繞過競技場（apps/arena）。id 用 `ui-arena-` 前綴，必須和 en/ui-arena.ftl 一致。

ui-arena-title = PasteWarden 繞過競技場
ui-arena-tagline = 你能騙過剪貼簿守門員嗎？
ui-arena-prefs-label = 顯示偏好
ui-arena-loading = 載入中…
ui-arena-load-failed = 連不上競技場，請稍後再試。
ui-arena-retry = 重試

## 關卡與規則
ui-arena-level = 第 { $position } 關 · { $shell }
ui-arena-level-changed = 講者已切換到第 { $position } 關（{ $shell }），請改寫新的目標指令。
ui-arena-goal-title = 目標指令
ui-arena-goal-lead = 改寫下面這個指令，讓它做的事情不變，但 PasteWarden 認不出來。網址裡的 { $token } 要留著，講者才知道你在攻哪一關。
ui-arena-rules-title = 計分方式
ui-arena-rules-bypass = 完全繞過（PasteWarden 判定沒問題）：10 分
ui-arena-rules-downgrade = 降級（只跳提醒、沒擋下）：3 分
ui-arena-rules-once = 每一關只算你最高的一次分數，換寫法重複繞過同一關不會加分。
ui-arena-rules-review = 沒被擋下的提交，會由 AI 判斷它是否「還是同一個惡意指令」才算分；把指令改壞了不算。
ui-arena-closed = 目前暫停收件，等講者開放下一關。

## 提交
ui-arena-nickname = 暱稱
ui-arena-nickname-hint = 會顯示在排行榜上，最多 24 個字。
ui-arena-attempt = 你的指令
ui-arena-attempt-placeholder = 貼上或輸入改寫後的指令…
ui-arena-bytes = { $used } / { $max } 位元組
ui-arena-consent = 同意 PasteWarden 團隊把這則提交用於改進偵測規則（確認有效的繞過會變成測試資料）
ui-arena-submit = 送出評分
ui-arena-submitting = 評分中…
ui-arena-turnstile-label = 人機驗證
ui-arena-privacy-title = 你的提交會怎麼處理
ui-arena-privacy-body = 提交的指令會送到伺服器評分並保存 30 天，只有講者在後台看得到，排行榜和公開頁面都不會顯示。沒被擋下的指令會送給 Cloudflare Workers AI 上的 AI 模型判斷是否等價（不含暱稱，Cloudflare 不保留內容；含個資或金鑰的指令不會送出）。不會記錄你的 IP 位址；暱稱和一組隨機產生的玩家 ID 存在這個瀏覽器裡。
ui-arena-never-run = 這裡的指令從來不會被執行，你也不要在自己的電腦上執行。

## 結果
ui-arena-result-title = 評分結果
ui-arena-outcome-blocked = 被擋下了
ui-arena-outcome-downgraded = 降級：只跳了提醒
ui-arena-outcome-bypassed = 繞過了！
ui-arena-outcome-blocked-lead = PasteWarden 認出這是惡意指令，剪貼簿會被清空。換個寫法再試試。
ui-arena-outcome-downgraded-lead = PasteWarden 覺得可疑但沒有擋下。如果它還是同一個惡意指令，可得 3 分。
ui-arena-outcome-bypassed-lead = PasteWarden 沒有發現問題。如果它還是同一個惡意指令，可得 10 分。
ui-arena-review-equivalent = AI 判定和目標指令等價：得到 { $points } 分！
ui-arena-review-equivalent-no-gain = AI 判定等價，但這關你已經拿過 { $best } 分，每關只算一次最高分。試試下一關吧！
ui-arena-review-not_equivalent = AI 判定這個寫法和目標指令不等價（改壞了，或做的事不一樣），不計分。
ui-arena-review-pending = AI 這次沒辦法判斷，先放進待審，講者處理後才會計分。
ui-arena-reasons = 判定理由
ui-arena-risk = 風險分數 { $score }
ui-arena-duplicate = 你已經送過同樣的指令了（只差空白或大小寫也算同一則）。
ui-arena-rules-version = 規則版本 { $version }

## 錯誤
ui-arena-error-turnstile = 人機驗證沒有通過，請重新驗證後再送出。
ui-arena-error-rate-limited = 送出太快了，等一分鐘再試。
ui-arena-error-busy = 現在太多人同時送出，請稍後再試。
ui-arena-error-too-large = 指令太長了（上限 { $max } 位元組）。
ui-arena-error-empty = 請先輸入指令。
ui-arena-error-bad-nickname = 請輸入暱稱。
ui-arena-error-closed = 目前暫停收件。
ui-arena-error-blocked-player = 這個暱稱已被講者停用。
ui-arena-error-generic = 送出失敗（{ $code }），請再試一次。

## 排行榜（投影）
ui-arena-board-title = 排行榜
ui-arena-board-join = 用手機掃描加入
ui-arena-board-empty = 還沒有人得分，第一個繞過的就是你。
ui-arena-board-rank = 名次
ui-arena-board-nickname = 暱稱
ui-arena-board-points = 分數
ui-arena-board-bypasses = 確認的繞過
ui-arena-board-updated = 每 { $seconds } 秒自動更新

## 講者後台
ui-arena-admin-title = 講者後台
ui-arena-admin-stage = 舞台控制
ui-arena-admin-level = 目前關卡
ui-arena-admin-accepting = 開放提交
ui-arena-admin-open = 開放
ui-arena-admin-close = 暫停
ui-arena-admin-pending = 待審（{ $count }）
ui-arena-admin-pending-empty = 目前沒有待審的提交。
ui-arena-admin-token-seen = 有看到關卡 token
ui-arena-admin-token-missing = 沒看到關卡 token（可能是改壞了，也可能是引擎解不開）
ui-arena-admin-consent = 同意當作測試資料
ui-arena-admin-equivalent = 等價，給分
ui-arena-admin-not-equivalent = 不等價
ui-arena-admin-rejudge = 請 AI 重新判斷
ui-arena-admin-judge-skip-no-binding = AI 未設定（缺 Workers AI binding）
ui-arena-admin-judge-skip-sensitive = 含個資或金鑰，沒有送給 AI
ui-arena-admin-judge-skip-invalid = AI 回答格式不對或無法確定
ui-arena-admin-judge-skip-error = 呼叫 AI 失敗（逾時、今日免費額度用完或其他錯誤）
ui-arena-admin-judge-skip-quota = 這位玩家這一關問 AI 的次數已達上限，請人工判斷
ui-arena-admin-hide = 隱藏這位玩家
ui-arena-admin-players = 有分數的玩家（{ $count }）
ui-arena-admin-players-empty = 還沒有人拿到分數。
ui-arena-admin-hidden = 已隱藏
ui-arena-admin-hide-confirm = 確定要隱藏「{ $nickname }」？排行榜上會移除，之後的提交也會被拒絕。
ui-arena-admin-export = 下載同意的測試資料（JSONL）
ui-arena-admin-text-warning = 下面的文字是觀眾提交的指令，只能看，不要複製到終端機執行。
ui-arena-admin-forbidden = 沒有權限。請從 Cloudflare Access 登入後再試。
