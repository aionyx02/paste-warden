# demo-fake-captcha

PasteWarden 發表用的**無害** ClickFix 靶頁（規格：`docs/plan/phase-6.md` §6.3）。

```sh
pnpm --filter demo-fake-captcha serve     # http://127.0.0.1:4321/（只有本機連得到）
```

- 按「我不是機器人」會把指令寫進剪貼簿，再顯示「Win+R → Ctrl+V → Enter」之類的步驟，跟真的 ClickFix 頁面一樣。左上角可以切換平台（Windows／macOS／Linux）、語言和深淺色。
- **指令無害**：只會連到 `example.invalid`（永遠解析不到的保留網域），下載失敗後什麼都不會發生。指令在 `public/commands.js` 裡用片段存放、執行時才組合。
- **只在 localhost 寫剪貼簿**：網址不是 `localhost`／`127.0.0.1`／`[::1]` 時，只顯示說明、不寫剪貼簿。伺服器也只綁在 `127.0.0.1`。不要部署到任何網站。
- 測試：`pnpm --filter demo-fake-captcha test`（引擎會擋下每個指令、伺服器只提供頁面）、`test:browser`（Playwright：本機會寫、其他網址不寫、語言與深淺色）。`cargo run -p xtask -- corpus lint` 會掃描這個資料夾，確認沒有完整的惡意指令。
