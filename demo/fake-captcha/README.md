# demo-fake-captcha

PasteWarden 發表用的**無害** ClickFix 靶頁（規格：`docs/plan/phase-6.md` §6.3）。

託管版：<https://paste-warden-demo-target.pages.dev/>（獨立的 Cloudflare Pages 專案，不在產品網站底下）。

```sh
pnpm --filter demo-fake-captcha serve     # 本機備案：http://127.0.0.1:4321/（只有本機連得到）
# 部署到 Cloudflare Pages（要加 run；需要 wrangler 登入；人工執行）。帳號是 NTUST DEV：
CLOUDFLARE_ACCOUNT_ID=645a24d2df77eacbbc8a34a4f4938206 pnpm --filter demo-fake-captcha run deploy
```

- 按「我不是機器人」會把指令寫進剪貼簿，再顯示「Win+R → Ctrl+V → Enter」之類的步驟，跟真的 ClickFix 頁面一樣。左上角可以切換平台（Windows／macOS／Linux）、語言和深淺色。
- **指令無害**：只會連到 `example.invalid`（永遠解析不到的保留網域），下載失敗後什麼都不會發生。指令在 `public/commands.js` 裡用片段存放、執行時才組合。
- **只在 localhost 和託管網址寫剪貼簿**：網址是 `localhost`／`127.0.0.1`／`[::1]` 或 `paste-warden-demo-target.pages.dev`（`public/commands.js` 的 `HOSTED_HOST`，完全相符）才寫；其他網址（含 Pages 的預覽網址、任何鏡像或複製）只顯示說明、不寫剪貼簿。本機伺服器只綁在 `127.0.0.1`。**只部署到這個獨立的 Pages 專案**，不要放到產品網站（GitHub Pages）或競技場網域：靶頁萬一被 Safe Browsing 標記，才不會連累產品網站。
- **一看就是示範**：標題、description、頁尾都寫明「PasteWarden 示範靶頁」，`noindex`；託管版的 CSP 等標頭在 `public/_headers`（本機伺服器不提供這個檔案）。
- 測試：`pnpm --filter demo-fake-captcha test`（引擎會擋下每個指令、伺服器只提供頁面）、`test:browser`（Playwright：本機和託管網址會寫、其他網址與預覽網址不寫、`_headers` 的 CSP 下沒有錯誤、語言與深淺色）。`cargo run -p xtask -- corpus lint` 會掃描這個資料夾，確認沒有完整的惡意指令。
