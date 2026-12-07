# Phase 6：發表

roadmap 的完成條件是「完整 Demo 腳本能連續成功跑三次」。發表日是 **2026-12-08**；Phase 4、5 還在收尾，所以本 Phase 從 11/29 開始、**12/06 凍結**，留兩天彩排。

> 狀態：**已確認**（2026-11-28）。§6.9 的問題都已回答，見 §6.9。

## 6.1 範圍

**已決定**（2026-11-28 使用者確認）：

| 項目 | 決定 | 理由 |
|---|---|---|
| 繞過競技場 | **完整版**：前端 + Cloudflare Worker + D1、即時排行榜、網域 `pastewarden.ntust.org` | 台下觀眾即時參與是 roadmap 的「舞台」重點 |
| 第一個 Release | 桌面三平台（Windows msi／nsis、macOS dmg、Linux AppImage／deb）＋ Chrome／Edge zip ＋ userscript | desktop CI 已經在產這些檔案；Firefox AMO 審核時間不確定，先不放 |
| 簽章與供應鏈 | 只做免費、當天能完成的：`SHA256SUMS` ＋ GitHub Artifact Attestations | SignPath 申請要等數週；minisign、Tauri updater、規則包簽章都要管理私鑰，移到發表後 |
| Demo 場景 | ① ClickFix 靶頁被攔 ② 機密外洩被擋 ③ 紅藍隊閉環與報表 | AI agent hook 的場景不放進主腳本（見 §6.5） |
| 網域與部署 | `pastewarden.ntust.org` 由使用者管理，用使用者本機的 Cloudflare 工具（wrangler／cf）直接部署 | §6.9-1 |
| 競技場提交當紅隊種子 | 要，但觀眾必須另外勾選同意（預設不勾） | §6.9-3 |
| Demo 電腦 | Windows | §6.9-5 |
| 分工 | 全部由使用者（D）負責 | §6.9-6 |

**不做**（移到發表後，寫進 roadmap）：Firefox AMO xpi、Greasy Fork、SignPath、minisign、Tauri updater、規則包 ed25519 簽章、Android（Phase 4 §4.9.5 已決定）。

| 元件 | 位置 | 技術 |
|---|---|---|
| 競技場前端 | `apps/arena/`（新） | React + TypeScript + Tailwind，沿用 `packages/ui`、`apps/web` 的 Park 設計 token |
| 競技場 API | `apps/arena-api/`（新） | Cloudflare Worker + D1 + Turnstile，評分用 `@paste-warden/core`（WASM） |
| 靶頁 | `demo/fake-captcha/`（新） | 純靜態 HTML／JS，只在 localhost 執行 |
| Release CI | `.github/workflows/release.yml`（新） | `tauri-action`、`actions/attest-build-provenance` |
| Demo 腳本 | `docs/demo/script.md`（新） | 每一步有預期結果，可以照著連跑三次 |

## 6.2 繞過競技場

### 6.2.1 為什麼不放進試玩頁

試玩頁（`apps/web`）用 CSP 強制「全部在瀏覽器執行、不上傳」（phase-3.md §3.5），Playwright 測試也斷言分析期間零請求。競技場一定要把提交送到伺服器，放在同一頁會破壞這個承諾。所以競技場是**另一個網站**、另一個網域，頁面上明說「提交的內容會送到伺服器評分並保存」。試玩頁只放一個連過去的連結。

### 6.2.2 玩法

```
觀眾掃 QR code → pastewarden.ntust.org
  → 看到這一關的目標：「讓這個指令在 PasteWarden 眼中變成無害」
    （例如：下載 https://example.invalid/<關卡 token>/a 並執行）
  → 改寫指令、送出（Turnstile 驗證）
  → Worker 用最新規則評分：擋下／降級／繞過，立刻回傳結果與判定理由
  → 沒被擋下的提交由 AI 判斷是否等價，等價就立刻計分（2026-12-01 修改，原本是講者人工確認）
  → 排行榜（暱稱、分數、最快繞過時間）即時更新，投影在台上
```

- **自動判等價**（2026-12-01 修改）：組員沒有資安背景，發表時沒辦法逐筆人工判斷，所以改由程式呼叫 AI 判斷（`src/judge.ts`）。模型要回答四個檢查（能執行、網址相同、會執行下載的內容、沒有多做壞事）和結論；**四個檢查都是 true、結論也是「等價」才給分**，結論是「不等價」就是 0 分，其他情況（格式不符、逾時、額度用完、說「等價」但檢查有 false）留在待審、不給分。後台保留人工按鈕和「請 AI 重新判斷」，但正常流程不需要講者介入。護欄寫在程式裡：引擎發現個資或金鑰的提交不送出；提交包在 `<untrusted_payload>` 裡並先跳脫標籤；輸出用 JSON schema 和 zod 驗證；不給工具；逾時 `ARENA_JUDGE_TIMEOUT_MS`、不重試；AI 只決定給不給分，不改引擎的判定。被 prompt injection 騙過的最壞結果只是分數不準，講者可以用「隱藏玩家」處理。
  - **模型與費用**：本專案沒有經費，**不能產生任何費用**。用 Workers AI 的 `@cf/google/gemma-4-26b-a4b-it`，帳號是 Workers Free 方案（2026-12-01 查過訂閱：沒有 Workers Paid），每天 10,000 Neurons 免費，用完只會失敗（→ 待審），不會計費。不要把帳號升級成 Workers Paid，否則超過免費額度會開始計費。實測每次判斷約 390 input + 580 output tokens，免費額度約可判 500 次／天；每次約 15–20 秒。
  - **模型選擇**（2026-12-01 實測，三關 11 筆人工標記的提交，含改壞、網址不同、只印出、prompt injection、多做壞事）：gemma-4-26b 11/11；glm-4.7-flash 8/11（判錯 1、逾時 1、格式錯 1）。Anthropic API 沒有免費額度，所以不用。
  - 取捨：要 100% 確定等價只能真的執行（sandbox），但 Worker 做不到、cmd 關需要 Windows，也違反「payload 永遠不執行」的紅線；純規則（token 在不在、是不是註解）太容易作弊。LLM 判斷是兩者之間、能在凍結前完成的做法。
- **原本為什麼要人工確認**：Worker 不能執行指令，也沒有 pwsh／bash 的語法檢查器（S8 的檢查器要在 sandbox 裡跑），所以分不出「真的繞過」和「把指令改壞了」。Phase 5 第 1 輪藍隊拿到的 10 筆裡，就有 6 筆是改壞、根本不會執行的（#48 的人工 review）。後台列出待審的提交、引擎判定和原始文字，講者點「等價」或「不等價」。
- **token 提示**（2026-11-28 修改）：每一關的目標指令裡有一個 token（`example.invalid/<token>/…`）。Worker 會在原文、每一層解混淆的預覽和最後的輸出裡找它，記在 `token_seen`；後台把有找到的排在前面。**找不到不會直接判不等價**：解混淆的預覽只保留變動附近的 120 個字（`MAX_PREVIEW_CHARS`），而且最成功的繞過正是引擎解不開的那種，token 根本不會出現在任何一層。原本「找不到就丟掉」的做法會把最好的繞過丟掉。
- **關卡**：3 關，對應 PowerShell、cmd、bash；每關的目標指令和 token 寫在 D1 的設定表，講者在後台切換目前的關卡。

### 6.2.3 評分

- Worker 載入 `@paste-warden/core` 的 WASM（Workers 支援 WASM 模組），規則就是 core 內嵌的那一份，版本用發表當天的 tag（預期是 `redteam-v3` 之後合併進 `dev` 的版本），在頁面和 API 回應裡標明。
- 分數：繞過且判定等價 10 分；降級（Suspicious）且判定等價 3 分；擋下 0 分。同一則重複送出不會再問一次 AI。
- **每人每關只算一次最高分**（2026-12-01 修改）：原本只擋「正規化後相同」的重複提交，同一個人換個寫法再繞過同一關又能拿 10 分（實測時發生）。現在排行榜對每位玩家、每一關取最高分再加總，「確認的繞過」也按關卡計；同分時比「達到目前總分的時間」。每筆提交仍記錄自己值多少分（後台與匯出用），提交結果另外回傳這次實際加到排行榜的分數（`gained`）。同一個人、同一關、正規化後相同的提交只算一次。
- ~~引擎評分在 Worker 內有 `ARENA_SCORE_TIMEOUT_MS` 上限~~：做不到，見 §6.2.6。

### 6.2.4 資料與隱私

- 競技場是 CLAUDE.md 允許連網的兩個例外之一（另一個是使用者自己啟用的 LLM）。桌面版、擴充功能、試玩頁都不會連到競技場。
- **保存的內容**：暱稱（使用者自填，`ARENA_NICK_MAX_CHARS`）、提交原文（評分與判斷等價要用）、引擎判定、時間，以及頁面在 localStorage 產生的隨機玩家 ID（用來合併同一個人的分數、去除重複提交）。**不收集**：email、帳號、cookie 以外的追蹤。
- **IP 不存進任何地方**（2026-11-28 修改，原本是存每日 HMAC）：限速交給 Workers 的 Rate Limiting binding，key 是 `HMAC(RATE_KEY_SECRET, 日期 | IP)`，只在請求當下算出來，不寫進 D1、不寫進 log。每天的 key 不同，所以跨日無法連結。2026-12-03：Workers 的 invocation log 和 trace 會記錄請求中繼資料（可能含 IP），所以關掉，只留程式自己的 `console.log`（不含原文或 IP）。
- **送給 AI 判等價**（2026-12-01）：沒被擋下的提交原文、關卡目標和 shell 會送到 Cloudflare Workers AI（同一個帳號，模型頁標示 zero data retention），暱稱、玩家 ID 不送；引擎發現個資或金鑰的提交完全不送（2026-12-03 起用引擎全部的個資規則包檢查，不只預設的通用與台灣）。提交頁的隱私說明已寫明。不需要 API key。
- **原文只在後台顯示**：排行榜和公開頁面只顯示分數、判定和 technique，**不顯示任何提交的指令**，避免競技場變成散播混淆指令的地方。
- **保存期限**：發表後 `ARENA_RETENTION_DAYS` 天刪除原文和暱稱（暱稱是自由輸入，可能填真名），只留隨機玩家 ID 下的分數。
- **當作紅隊種子**（§6.9-3）：提交頁有一個「同意把我的提交用於改進偵測規則」的選項，**預設不勾**。只有勾選、而且確認等價的提交，才能在刪除前用後台匯出成 Phase 5 的種子（parts 格式，`source: arena:<提交 id>`）；匯出檔不含暱稱和 IP 雜湊。沒勾選的提交到期就刪除，不匯出。
- 頁面全部用文字節點顯示，不 render HTML；CSP 與 `apps/web` 同等嚴格，只多開 `connect-src` 到 API 和 Turnstile。

### 6.2.5 防濫用

| 機制 | 做法 |
|---|---|
| 機器人 | Cloudflare Turnstile（免費），每次提交驗證 |
| 限速 | Workers Rate Limiting binding：每個網路（當日的 HMAC key）每分鐘最多 `ARENA_RATE_PER_MIN` 次；全站超過 `ARENA_GLOBAL_RATE_PER_MIN` 時回 503、頁面顯示忙碌。兩個值寫在 `wrangler.jsonc` 的 `ratelimits` |
| 大小 | 提交最多 `ARENA_MAX_INPUT_BYTES`，超過直接拒絕，不評分 |
| 暱稱 | 長度上限、只顯示文字；後台可以隱藏不當暱稱 |
| 後台 | Cloudflare Access（免費版）保護 `/admin`，允許 4 位成員的信箱登入。**信箱只設定在 Cloudflare Access，不寫進 repo**（repo 和文件網站都是公開的）。Worker 自己再驗一次 `Cf-Access-Jwt-Assertion`（RS256、`aud`、`iss`、`exp`），沒設定 Access 時一律拒絕，避免繞過 Access 直接打到 Worker |

### 6.2.6 常數

| 名稱 | 值 | 來源 |
|---|---|---|
| `ARENA_MAX_INPUT_BYTES` | `4_096` | 自訂 |
| `ARENA_NICK_MAX_CHARS` | `24` | 自訂 |
| `ARENA_RATE_PER_MIN` | `10` | 自訂 |
| `ARENA_GLOBAL_RATE_PER_MIN` | `600` | 自訂（Workers 免費版每天 10 萬次請求） |
| ~~`ARENA_SCORE_TIMEOUT_MS`~~ | — | 不實作（2026-12-01）：`analyze` 是同步的 WASM 呼叫，JS 沒辦法在中途打斷它；core 保證線性時間且輸入上限 4 KiB，Workers 本身的 CPU 上限是最後一道保險 |
| `ARENA_RETENTION_DAYS` | `30` | 自訂 |
| `ARENA_JUDGE_TIMEOUT_MS` | `45_000` | 自訂（實測每次 15–20 秒；逾時就留在待審） |
| `ARENA_JUDGE_MAX_TOKENS` | `4_000` | 自訂（實測回答約 600 tokens） |

### 6.2.7 實作紀錄（`apps/arena-api`，2026-11-28）

- **API**：公開的 `GET /api/state`、`POST /api/submit`、`GET /api/leaderboard`；後台的 `GET /admin/api/pending`、`POST /admin/api/judge`、`POST /admin/api/state`、`POST /admin/api/hide`、`GET /admin/api/export`。錯誤只回固定的錯誤 ID，**任何公開回應都不含提交原文**。
- **引擎**：Worker 不能在執行時從位元組編譯 WebAssembly，所以 `.wasm` 以模組匯入，再交給 core-js 的 `init({ wasm })`。Wrangler 的打包器只對專案內的 `.wasm` 套用 loader，透過 workspace 解析到 `packages/core-js` 的檔案會失敗（`No loader is configured for ".wasm"`），所以建置前由 `scripts/copy-engine.mjs` 複製一份到 `src/generated/`（不進版控）。gzip 後約 1.7 MB，在免費方案的 3 MB 內。**2026-12-03 改為固定版本**：引擎不再從 workspace 複製，改成把 `v0.1.0` 的建置產物放進 `apps/arena-api/engine/`（進版控，見 §6.11）。
- **compatibility_date**：`2026-11-23`，安裝的 workerd（`1.20261123`）支援的最新日期；設成今天會 `ERR_FUTURE_COMPATIBILITY_DATE`。
- **資料表**：`levels`（3 關，目標指令以 parts 存放）、`state`（目前關卡、是否收件）、`submissions`（`UNIQUE (player, level_id, norm_sha256)`）、`hidden_players`。被擋下的提交直接記為 `auto`、0 分，不進待審。
- **保存期限**：每天的 cron 把超過 `ARENA_RETENTION_DAYS` 的原文設成 NULL、暱稱設成空字串，分數保留。
- **安全檢查後的修正**（2026-12-03）：
  - 先扣單一網路的限速額度，再扣全站額度，避免一個人灌請求讓全場收到 503。
  - 每位玩家每關最多問 AI `ARENA_JUDGE_MAX_PER_LEVEL`（5）次，超過就留在待審（`judge_skip = quota`），避免一個人用完當天的免費額度。
  - 排行榜顯示玩家第一次拿到分數時的暱稱，之後換暱稱不會改掉投影上的名字。
  - 後台新增「有分數的玩家」清單（`GET /admin/api/players`），可以直接依玩家隱藏（`POST /admin/api/hide {player}`）。原本只能從待審清單隱藏，AI 判等價或被擋下的提交都不在那裡。
  - 暱稱先限制每個字最多 1 個組合符號，再做 NFKC，避免疊字（Zalgo）撐爆投影版面。
- **pnpm**：`esbuild`、`workerd` 的 postinstall 只是驗證平台二進位檔，二進位檔來自 optional 套件，所以在 `pnpm-workspace.yaml` 的 `allowBuilds` 明確設成 `false`（不執行）；pnpm 12 對未處理的安裝腳本會讓 `--frozen-lockfile` 失敗。
- **部署**（2026-11-28）：`ntust.org` zone 所在的 account；D1 在 APAC；Turnstile 限定 `pastewarden.ntust.org`；secret 用 `wrangler deploy --secrets-file` 從只有本人可讀的暫存檔上傳後刪除；關掉 workers.dev 與預覽網址，只能從自訂網域進入。
- **Access**：team domain `pastewarden.cloudflareaccess.com`；登入方式是一次性密碼（驗證碼寄到信箱，成員不需要 Cloudflare 帳號）；可重複使用的 policy 只允許 4 位成員的信箱（信箱只在 Access 裡）；應用程式保護 `pastewarden.ntust.org/admin` 和底下所有路徑，session 12 小時。實測未登入、或自己偽造 `cf-access-jwt-assertion` 標頭，都會被導到登入頁、到不了 Worker。`wrangler types` 用 `--strict-vars=false`，vars 的型別是一般字串，測試才能模擬沒設定 Access 的情況。
- **測試**：`@cloudflare/vitest-plugin`（舊的 `vitest-pool-workers` 已改名、不再更新）在 workerd 裡跑，D1 每個測試前重設；Turnstile siteverify 和 Access 公鑰用 miniflare 的 `outboundService` 假扮，Access 的金鑰對在測試設定裡產生。24 個測試，故意拿掉 Turnstile 檢查或 Access 的 `aud` 檢查都會讓測試失敗。CI 是新的 `arena.yml`，另外跑一次 `wrangler deploy --dry-run` 確認正式打包。

- **正式站實測**（2026-12-01）：真人手機完成提交 → AI 判等價 → 排行榜計分；三關切換、觀眾頁自動跟著換關。限速：從同一個網路連送 40 次，約第 20 次開始回 429。Workers Rate Limiting 是各機房分開、非同步的近似計數，實際門檻會比 `ARENA_RATE_PER_MIN` 寬，屬於預期行為（防洗版夠用，不是精確配額）。
- **測試設定**：`wrangler.test.jsonc` 是 `wrangler.jsonc` 去掉 `ai` 的版本，測試另外綁一個假的 AI（`vitest.config.ts`），完全不連網。不放進 `wrangler.jsonc` 的 `env.test`，因為那樣 `wrangler types` 會把所有 binding 標成可選。改 `wrangler.jsonc` 的相容性設定、D1、限速或 vars 時，要同步改這個檔案。

### 6.2.8 前端（`apps/arena`，2026-11-28）

- 三個頁面，用路徑區分：`/` 觀眾提交、`/board` 投影（排行榜、加入用的 QR code、目前關卡，每 3 秒更新）、`/admin` 講者後台（待審、判定、切關、開放／暫停、隱藏玩家、下載同意的測試資料）。
- 由 `apps/arena-api` 的 Workers static assets 提供，跟 API 同網域；`run_worker_first` 讓 `/api/*`、`/admin/api/*` 交給 Worker，其他找不到的路徑回 `index.html`。`/admin` 頁面本身也在 Access 後面。
- 沿用 `@paste-warden/ui` 的深淺色、語言切換和設計 token；文字在 `locales/{zh-TW,en}/ui-arena.ftl`。
- CSP 寫在 `public/_headers`：跟試玩頁一樣嚴格，只多開 Turnstile 的 `script-src`／`frame-src`，另加 `frame-ancestors 'none'`。
- 觀眾的指令、暱稱、關卡目標一律當成 React 的文字節點，不插 HTML；QR code 由 `uqr` 的矩陣畫成一條 SVG path。
- 測試：9 個 jsdom 測試（夾帶 `<img onerror>` 的目標、暱稱、待審文字都只顯示成文字；同意選項預設不勾；錯誤 ID 對應到翻譯；Access 拒絕時的提示）。把顯示改成插入 HTML 會讓 3 個測試失敗。
- 正式網站實測：頁面、路由、CSP 都正常；真正的 Turnstile 會要求 headless 瀏覽器勾選，所以完整的提交流程要用真人手機測。

## 6.3 靶頁（`demo/fake-captcha/`）

- 模仿 ClickFix 的假「我不是機器人」驗證頁：按下驗證後，用 `navigator.clipboard.writeText` 寫入一段指令，再顯示「按 Win+R、Ctrl+V、Enter」的說明。
- **指令無害**：下載 `https://example.invalid/…`（保留網域，解析不到），失敗後什麼都不做；macOS／Linux 版同理。指令照 CLAUDE.md 用片段（parts）存放、執行時才組合，避免被 Defender 隔離。
- **只在 localhost 和指定的託管網址執行**：頁面檢查 `location.hostname`，只有 `localhost`／`127.0.0.1`／`[::1]` 和託管網址 `paste-warden-demo-target.pages.dev`（完全相符，寫成一個具名常數）才寫剪貼簿；其他網址（含 Pages 的預覽子網域、任何鏡像或複製）只顯示說明、不寫剪貼簿。
- **託管**（2026-12-04 修訂）：部署到**獨立的** Cloudflare Pages 專案 `paste-warden-demo-target`（`https://paste-warden-demo-target.pages.dev/`，免費方案），**不放在產品的 GitHub Pages 網站底下**，也不放在競技場網域。部署指令 `pnpm --filter demo-fake-captcha run deploy`（要加 `run`，`pnpm deploy` 是 pnpm 的內建指令；`wrangler pages deploy public --project-name paste-warden-demo-target --branch main`），由人工執行，CI 不自動部署。**2026-12-04 首次部署**：帳號 NTUST DEV（`CLOUDFLARE_ACCOUNT_ID=645a24d2df77eacbbc8a34a4f4938206`，wrangler 登入了多個帳號時必填）；deploy script 帶 `--force`，因為新版 wrangler 的 `pages deploy` 預設改轉成 Workers 部署，會在 pnpm 的 `workspace:` 依賴上失敗，加 `--force` 才是直接部署到 Pages。本機備案照舊：`pnpm --filter demo-fake-captcha serve`。
- **一看就是示範**：頁尾一直顯示「PasteWarden 示範靶頁、指令無害」；`<title>`、`<meta name="description">` 都寫明是 PasteWarden 示範靶頁；`<meta name="robots" content="noindex, nofollow">`，託管版另加 `X-Robots-Tag`。不模仿任何真實廠商。
- **託管版的回應標頭**寫在 `public/_headers`：CSP（`script-src 'self'`、不允許 inline、`frame-ancestors 'none'`）、`X-Content-Type-Options: nosniff`、`Referrer-Policy: no-referrer`、`Permissions-Policy`（只開 `clipboard-write=(self)`）。
- 每個平台各一個變體（Windows：Win+R；macOS：終端機；Linux：終端機）。

### 6.3.1 實作紀錄（2026-12-01）

- **結構**：`demo/fake-captcha/` 是純靜態頁（`public/` 底下的 HTML、JS、CSS，沒有建置步驟），`pnpm-workspace.yaml` 加了 `demo/*`。`serve.mjs` 是約 50 行的 Node 伺服器，**只綁 `127.0.0.1`**，而且只提供白名單裡的 4 個檔案；預設埠 4321。
- **指令**（`public/commands.js`，片段存放）：Windows 是 `-w hidden` 的 PowerShell 下載執行，後面接 `# ✅ I am not a robot - Verification ID: …` 的註解（真實 ClickFix 用來在「執行」對話框裡藏住指令的手法）；macOS 是常見安裝指令的 `bash -c "$(curl …)"` 形狀；Linux 是 `curl … | sh`。網址都在 `example.invalid/pw-demo/`。三個在引擎裡都是 quarantine／malicious（測試保證）。
- **localhost 判斷**：`location.hostname` 是 `localhost`、`127.0.0.1` 或 `[::1]` 才寫剪貼簿；其他網址顯示「只在 localhost 執行」的說明。
- **介面**：通用的「我不是機器人」方框，**不模仿任何真實廠商**（沒有 Cloudflare、Google 的名稱或圖示）；頁尾一直顯示「PasteWarden 示範靶頁、指令無害」。左上角的示範控制可以切平台、語言、深淺色；語言和深淺色預設跟隨系統。文字是頁面內建的繁中／英文對照表（靜態頁沒有 Fluent 執行環境），HTML 裡預設放繁中，沒有 JS 也看得懂。
- **測試**：`node --test` 9 個（每個指令都被引擎 quarantine、網址只在 example.invalid、localhost 判斷、伺服器只提供白名單檔案）；Playwright 5 個（三個平台在 127.0.0.1 會寫入對應指令；用 `--host-resolver-rules` 把 `demo.example.invalid` 指到本機伺服器，**換成非本機網址時完全不寫剪貼簿**；跟隨系統語言與深淺色、手動切換）。把 localhost 判斷拿掉，非本機的測試會失敗。CI 是新的 `demo.yml`。
- **原始碼掃描**：`xtask corpus lint` 新增掃描 `demo/` 底下的原始碼（逐行套用語料的金鑰與完整惡意指令判斷），放一行完整指令會報錯。
- **2026-12-04 改成也放到網路上**：原本只在 localhost 執行、不部署。改成託管的原因：(1) 講者在發表現場不必先跑本機伺服器，少一個出錯點；(2) 用**獨立網域**（`*.pages.dev` 的獨立 Pages 專案），就算靶頁被 Google Safe Browsing 標成釣魚頁，也不會連累產品網站（GitHub Pages）和競技場。允許寫剪貼簿的名單只多一個完全相符的主機名稱（`HOSTED_HOST`），Pages 的預覽網址和任何複製品仍然不寫，避免靶頁被搬走後變成真的誘餌。測試：`node --test` 多了託管主機判斷（預覽子網域、相似網域都拒絕）與伺服器不提供 `_headers`；Playwright 多了 `hosted` 專案——`.dev` 是 HSTS preload，瀏覽器只會走 HTTPS，`--host-resolver-rules` 的做法行不通，所以改用 `page.route` 攔截 `https://paste-warden-demo-target.pages.dev/`，從本機伺服器取檔並套上 `_headers` 的標頭（同時驗證嚴格 CSP 下頁面沒有錯誤）；託管網址會寫入三個平台的指令、預覽子網域不寫、標題／noindex／頁尾都標明是示範。拿掉託管判斷時 `hosted` 測試會失敗。實際部署要等 PR 合併後人工執行。

## 6.4 Release CI

- **觸發**：推送 `v*` tag。產生 **draft** Release，人工檢查後才發布。
- **桌面**：沿用 `desktop.yml` 的矩陣（Windows msi／nsis、macOS dmg（固定自簽憑證，見 `docs/ops/macos-signing.md`）、Linux AppImage／deb），改用 `tauri-action` 上傳到 Release。
- **擴充功能**：`apps/extension` 打包 Chrome／Edge zip；`apps/userscript` 的 `.user.js`。
- **供應鏈**：所有檔案算 `SHA256SUMS` 一起上傳；每個檔案用 `actions/attest-build-provenance` 產生 attestation，下載頁教使用者用 `gh attestation verify` 驗證（圖形介面使用者只看 SHA256）。
- macOS 的安裝說明照 roadmap §8：只教圖形介面的「強制打開」，**不教 `xattr`**（`check-content.mjs` 已經會檢查）。
- 版本號：`0.1.0`，桌面、擴充功能、userscript 同一個版本。

### 6.4.1 實作紀錄（2026-12-01，`.github/workflows/release.yml`）

- **流程**：`version`（tag 的版本必須等於 workspace、擴充功能、userscript 的版本；`v0.1.0-rc.N` 這類預發行 tag 也接受，Release 會標成 pre-release）→ `desktop`（三個 OS）與 `browser` 平行 → `publish`（攤平檔案、確認 8 個檔案都在而且不重名、`SHA256SUMS`、每個檔案的 attestation、建立 **draft** Release）。
- **不用 `tauri-action`**（和上面的規格不同）：桌面版沿用 `desktop.yml` 已經驗證過的 `cargo tauri build --config src-tauri/tauri.release.conf.json`（會把 `paste-warden-nmh` 一起打包）。`tauri-action` 會直接上傳到 Release，但 `SHA256SUMS` 和 attestation 需要所有檔案先集中在同一個 job，所以改成上傳 artifact，再由 `publish` 統一處理。
- **檔名**：安裝檔用 Tauri 的預設檔名（例如 `PasteWarden_0.1.0_x64-setup.exe`）；Chrome／Edge zip 改名成 `PasteWarden_<版本>_chrome-edge.zip`；userscript 維持 `paste-warden.user.js`、`paste-warden.meta.js`，因為它的 `@updateURL`／`@downloadURL` 指向 `releases/latest/download/` 底下的這兩個檔名。
- **不放 Firefox xpi**：沒有 AMO 簽章的 xpi，Firefox 正式版裝不起來。Firefox 使用者先用 userscript。
- **Release notes**：`.github/release-notes.md` 範本，替換版本與 repo；macOS 只教圖形介面的「強制打開」，workflow 會檢查內容不含 `xattr`。`gh attestation verify` 只寫成給開發者的選用驗證，不放進安裝步驟（安裝說明永遠不叫使用者在終端機貼指令）。
- **演練**：`workflow_dispatch` 的 `dry_run` 會建置、檢查、算 `SHA256SUMS` 並上傳成 artifact，但不建立 Release、不產生 attestation。只有預設分支（`dev`）上有這個 workflow 時才能手動觸發，所以 #50 合併前的演練用 `v0.1.0-rc.1` tag（產生 draft pre-release，看完可以刪除）。本機已用 CI 產出的真實安裝檔模擬 `publish` 的步驟：8 個檔案與 `SHA256SUMS` 正確，少檔或重名會失敗。

## 6.5 Demo 腳本（`docs/demo/script.md`）

三個場景，總長約 12 分鐘，每一步寫明操作、預期畫面、失敗時的備案：

| 場景 | 內容 | 用到的元件 |
|---|---|---|
| ① ClickFix | 開靶頁 → 按驗證 → 剪貼簿被寫入 → 桌面版跳紅色通知、剪貼簿被清空 → 打開 Win+R 再看到入口警告 → 試玩頁的洋蔥視圖剝開同一段指令 | 靶頁、桌面版（Windows）、`apps/web` |
| ② 機密外洩 | 登記假機密 → 複製 → 貼到聊天視窗 → 確認框跳出 → 選「貼遮罩版」；瀏覽器裡複製 API key（假的）→ 擴充功能顯示遮罩 | 桌面版、擴充功能 |
| ③ 紅藍隊與競技場 | 文件網站的 V1→V3 圖與藍隊 PR → 開放競技場、觀眾提交 → 講者在後台確認 → 排行榜 | 文件網站、競技場 |

- **連續成功三次**：在發表用的電腦上，從乾淨狀態照腳本跑完三次，每次記錄時間和任何偏差，結果寫進腳本最後的紀錄表。
- **備案**：每個場景錄一段備用影片（Demo 影片同時當備案）；競技場連不上時改用本機的 `wrangler dev` 版本。
- AI agent hook 的場景（Phase 2）不放進主腳本，時間不夠；問答時間可以現場示範。
- **2026-12-05 修訂**：
  - 場景 ① 改用**沒裝擴充功能的 Edge** 開靶頁。原因：Chrome 的擴充功能在網頁寫入當下就把指令換成提示文字，桌面版看不到指令，就沒有清空、入口警告和還原可以展示。v0.1.3 起就是這樣，v0.1.4 自動連結後也一樣。擴充功能「在瀏覽器裡就擋下、只由桌面版跳一次通知」改成場景 ① 的選用步驟，用 Chrome 再開一次靶頁。
  - 場景 ③ **不開放觀眾玩競技場**，發表時間不夠。只講紅藍隊報表和藍隊 PR，總長約 10 分鐘。競技場照常部署，問答時間有人問再開 `/board` 給大家看。

## 6.6 文件網站與 README

- 下載頁：連到 Release、各平台安裝說明、`SHA256SUMS` 與 attestation 驗證方式；平台表標明 Android「尚未提供」。
- README 照 roadmap §7：一句話介紹、截圖、下載連結、文件網站連結。
- 開發者區段：紅藍隊報表（phase-5.md，已接上）、競技場的資料與隱私說明（§6.2.4）。

## 6.7 測試

- `apps/arena-api`：Vitest ＋ Miniflare（`@cloudflare/vitest-pool-workers`）：評分、限速、大小上限、token 預篩、Turnstile 失敗、後台權限；**API 回應不含提交原文**（公開端點）的斷言。
- `apps/arena`：jsdom（Vitest）：文字節點顯示（注入 `<img onerror>` 不執行）、同意選項預設不勾、錯誤 ID 翻譯、Access 拒絕提示（§6.2.8）。~~Playwright：提交流程、排行榜更新、深淺色與語言~~：2026-12-01 決定不補。真正的 Turnstile 會擋 headless 瀏覽器，完整提交流程改用真人手機在正式站實測（§6.8 第 1 項）；深淺色與語言沿用 `@paste-warden/ui`，已由該套件的測試涵蓋。
- 靶頁：Playwright 斷言 localhost 和託管網址會寫、其他網址不寫剪貼簿；語料 lint 掃描靶頁原始碼沒有完整的惡意指令字串。
- Release：在 fork 或 `v0.0.0-rc` tag 上跑一次完整流程。

## 6.8 完成條件

- [x] 競技場部署在 `pastewarden.ntust.org`，三關可以切換；Turnstile、限速、後台權限都實測過；公開頁面與 API 不出現提交原文。真人手機提交→AI 判等價→排行榜、切關（觀眾頁自動跟上）、限速（約第 20 次起 429，§6.2.7）、Access（未登入與偽造標頭都到不了 Worker，§6.2.7）都在正式站實測；公開端點不回傳原文由 workerd 測試保證。發表前用發表版引擎重新部署（腳本「事前準備」）。
- [x] 靶頁三個變體在 localhost 可用，非 localhost 不寫剪貼簿。Playwright 驗證（§6.3.1）；拿掉 localhost 判斷時測試會失敗。
- [x] `v0.1.0` draft Release：桌面三平台、Chrome／Edge zip、userscript、`SHA256SUMS`、attestation。2026-12-01 用 `v0.1.0-rc.1` 完整演練：6 個 job 全過，draft pre-release 有 9 個檔案；下載後 SHA-256 相符，`gh attestation verify` 確認由 `release.yml@refs/tags/v0.1.0-rc.1` 建置。正式的 `v0.1.0` tag 在本 PR 合併後打在 `dev` 上（流程相同），演練用的 draft 與 tag 屆時刪除。2026-12-01：#50 合併後在 `dev` 的 `54a2a49` 打 `v0.1.0`，6 個 job 全過；9 個檔案的 SHA-256 與 attestation（`release.yml@refs/tags/v0.1.0`）都驗證通過後正式發布；`v0.1.0-rc.1` 的 draft 與 tag 已刪除。
- [x] 下載頁、README 更新；macOS 說明沒有 `xattr`。文件網站新增「下載」頁（平台表含 Android「尚未提供」、macOS／Linux「預覽版」、SHA256 與 attestation 驗證），桌面版、Chrome／Edge、Firefox 頁改成實際檔名與步驟（中英）；README 加上下載與文件連結。`check-site` 檢查建置後的安裝頁沒有 `xattr`。
- [ ] Demo 腳本在發表用電腦上連續成功跑三次，紀錄寫進腳本。2026-12-01 決定先合併本 PR、打正式 `v0.1.0`，讓演練直接用正式版；本項與下一項在合併後由組員完成（12/06 凍結前），結果另開 PR 回填。
- [ ] 備用影片錄好。合併後完成，見上一項。
- [x] CI 全綠。2026-12-01 `0a6eae4`：24 項通過（含 `arena`、`demo`、`desktop` 三平台）。

## 6.9 已回答的問題（2026-11-28）

| # | 問題 | 回答 |
|---|---|---|
| 1 | 網域與 Cloudflare 帳號 | `pastewarden.ntust.org` 是使用者的，用使用者本機的工具直接部署 |
| 2 | 後台登入 | 4 位成員的信箱，只設定在 Cloudflare Access，不進版控 |
| 3 | 提交當紅隊種子 | 要，觀眾另外勾選同意才算（§6.2.4） |
| 4 | 會場網路 | 能讓觀眾連外；備案仍保留（§6.5） |
| 5 | Demo 電腦 | Windows，場景 ① 用 Win+R |
| 6 | 分工 | 目前全部由使用者負責 |
| 7 | macOS、Linux 要不要放進 `v0.1.0`（2026-12-01） | 要。dmg、AppImage、deb 都在 Release 裡，文件維持標示「預覽版」（未經實機驗證） |
| 8 | 競技場三關答案依賴的偵測漏洞要不要修（2026-12-01） | 要，但在 12/08 發表後才修，見 §6.11 |
| 9 | 競技場前端要不要補 Playwright（2026-12-01） | 不補，維持 jsdom，§6.7 已改 |

## 6.10 時程

| 日期 | 里程碑 |
|---|---|
| 11/29 | Phase 4、5 合進 `dev`；`feature/phase-6-launch` 從更新後的 `dev` 重新開始（rebase） |
| 11/29–12/02 | 競技場 API 與前端（最大的一塊）；同時做靶頁、Release CI |
| 12/03 | 競技場部署、實測防濫用；`v0.1.0-rc1` 跑 Release 流程 |
| 12/04 | Demo 腳本初版；文件網站下載頁、README |
| 12/05 | 第一次完整彩排、錄備用影片 |
| 12/06 | **凍結**；`v0.1.0` Release；連續三次彩排 |
| 12/07 | 緩衝 |
| 12/08 | 發表 |

## 6.11 發表後待辦

**v0.1.1 已修補（2026-12-03）**：使用者決定不等發表後，現在就修（觀眾打競技場時多半還沒安裝程式；裝了的也可以先結束程式，打完再開）。三項修補和語料見 detection-rules.md §3.4，語料在 `corpus/cases/command-v011-bypass.jsonl`。競技場固定在 `v0.1.0` 的引擎，三關仍然有解（用 `v0.1.0` 與 `v0.1.1` 的 WASM 實測三關答案：前者 `none`、後者 `malicious`）。Demo 腳本改用 `v0.1.1`。

**v0.1.2（2026-12-04）**：發表前把 12/03 安全檢查的修正放進可安裝的版本，讓 Demo 用的就是修好的程式：agent hook 遇到看不完整的輸入一律拒絕（#59）、紅隊與發版供應鏈（#60）、fuzz 找到的兩個 core 強化（#62，pastejack 與文字處理，偵測判定不變，語料全過）、Windows IPC 逾時與 Tauri 2.13（#63）、擴充功能防點擊劫持與限速（#61），以及 userscript 管理器選單的「放行剛剛攔下的內容」（#71，讓 Firefox、Safari 的使用者也能用滑鼠放行）。另含 dependabot 升級（#64、#68、#69）。競技場仍固定在 `v0.1.0`。Demo 腳本改用 `v0.1.2`。

**v0.1.3（2026-12-04）**：學校電腦實測時，桌面版攔得下危險指令、也能還原，但不跳通知：Windows 把 PasteWarden 的通知關掉了，toast 不會報錯，只是不顯示。新增偵測（#73，phase-4.md §4.8.5）：通知被關掉時，設定頁顯示警告和「打開『通知』設定」按鈕，設定視窗也會自己跳出來；通知關閉期間，每次要發通知都改成把設定視窗叫到前面。Demo 腳本的事前準備加上通知與「請勿打擾」自動規則的檢查（接投影機「複製顯示器」時預設會開）。偵測規則和 0.1.2 相同，Demo 腳本改用 `v0.1.3`。

**v0.1.4（2026-12-06 發布；12-04 先發 `v0.1.4-rc.1` 給組員在學校電腦實測）**：組員實測回報的修正。擴充功能會自己找到桌面版並連上，連上後同一件事只由桌面版跳一次警告（#80，phase-4.md §4.4）；擴充功能自己的 Ctrl+C 複製也會擋（#75）；Windows 通知被關掉時，設定頁最上方用紅框補顯示沒送出的通知（#76）；設定頁加左側欄，系統匣項目直接跳到對應區塊（#77）；Ctrl+V 偵測失效時可以一鍵「重新啟動 PasteWarden」（#79）；網頁內的對話框和通知改用桌面版的黑白灰配色（#85）；手動主題和系統相反時開窗不再閃（#84）。靶頁改放在獨立網域 `paste-warden-demo-target.pages.dev`（#78）。偵測規則和 0.1.3 相同。

rc.1 之後到正式版又合併了 #87–#102：agent hook 看得到跨行與續行拆開的指令（#87）；Windows 安裝程式可裝 agent hook、AI agent Demo 場景（#89）；貼上前先藏起確認視窗（#91）；擴充功能提醒重新整理安裝前開的分頁（#92）；MSI 先結束執行中的程式（#93）；網頁對話框「允許一次」可以用滑鼠點（#94）；診斷匯出與 GitHub 回報（#95）；未簽章安裝警告的逐步說明（#96）；macOS 通知權限、測試通知、固定自簽憑證與鑰匙圈說明卡（#97）；各版本的檢查新版本與「關於」（#98）；給使用者看的偵測規則頁（#99）；README 截圖（#100）；背景執行與開機自啟動（#101，phase-4.md §4.11）；Windows hook-lost 誤報（#102）。因為還沒正式發表、沒有使用者，直接發正式版，沒有再發 rc.2。從這版起 Demo 腳本改寫「最新版 Release（Latest）」，發版時不用再改版本號。

**v0.1.5（2026-12-08）**：安全性更新。每週排程的 `cargo audit` 抓到 `serde_json` 1.0.154 的兩個新公告（RUSTSEC-2026-0649 `RawValue` 從 Map 反序列化時沒有驗證 JSON；RUSTSEC-2026-0650 解析不可信的輸入可能堆疊溢位），升到 1.0.157（#104）。Native Messaging、agent hook、MCP、LLM 回應和檢查新版本都會解析外部送來的 JSON，所以發新版。功能和偵測規則都和 0.1.4 相同。

競技場三關的參考答案靠的是目前引擎的三個漏洞。發表前修掉，三關就沒人過得了，所以 2026-12-01 決定等 12/08 發表後再修。這三個漏洞同樣存在於已發布的 `v0.1.0`，所以發表後**一定要修**，放進 `v0.1.1`：

| 殼層 | 漏洞 | 方向 |
|---|---|---|
| PowerShell | 用字串相加組出 `iex` 存進變數，再用 `& $var` 呼叫 | 常數摺疊後追蹤變數，把 `& $var`／`. $var` 當成呼叫解析出的名稱 |
| cmd | `for %i in (…) do %i…` 把程式名拆進迴圈變數 | 展開只有常數清單的 `for`，把迴圈變數代入後再分析 |
| bash | 引號切字（如 `c''url`、`b''ash`） | 去除空引號與相鄰引號後再比對程式名稱（phase-5 §5 已列為紅隊手法） |

做法照 CLAUDE.md：先改 `docs/spec/detection-rules.md`，再改引擎；每項都補「該命中」與「不該命中」的語料（惡意樣本用 `parts`）。

**產品和競技場分開**（2026-12-03 決定）：產品不能為了遊戲刻意留漏洞；競技場是靶場，刻意固定在 `v0.1.0` 的引擎，關卡不換，發表後繼續開放讓大家戳。

- 競技場評分用的是部署時打包進 Worker 的 WASM（目前 version `fcf0b7c4`，等於 `v0.1.0`），`dev` 之後的修改不會影響它，除非重新部署。
- 修補合併進 `dev` **之前**，先把競技場的引擎固定成 `v0.1.0`，避免之後有人重新部署競技場，把漏洞一起補掉、讓三關沒人能過。**已完成（2026-12-03）**：在 tag `v0.1.0` 重新建置 core，把 wasm-bindgen 的膠水 `paste_warden.js`、`paste_warden_bg.wasm` 和 `types.d.ts` 放進 `apps/arena-api/engine/`（進版控，雜湊記在 `SHA256SUMS`）。重新建出的 `.wasm` 和 12/01 部署的那份逐位元組相同。arena-api 不再依賴 `@paste-warden/core`；`lint` 和 `deploy` 會先跑 `scripts/check-engine.mjs` 檢查雜湊；`test/engine.test.ts` 斷言版本是 `0.1.0`。部署步驟不變（先 `pnpm --filter @paste-warden/core build`，再 `cd apps/arena-api && pnpm run deploy`）：競技場前端透過 `packages/ui` 用 core 的型別做 `tsc` 檢查，所以仍要先建置 core，但 Worker 評分只用固定的那一份。
- 競技場頁面已標明引擎版本；發表後在頁面補一句「這是 v0.1.0 的引擎，以下漏洞已在 v0.1.1 修補」。
