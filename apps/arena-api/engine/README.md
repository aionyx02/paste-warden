# 競技場的引擎（固定在 v0.1.0）

競技場是靶場，評分刻意固定在發表版 `v0.1.0` 的引擎，不跟著 `dev` 更新（`docs/plan/phase-6.md` §6.11）。產品之後修掉的繞過漏洞，在這裡仍然存在，三關才有解。

| 檔案                                      | 來源                                                                                               |
| ----------------------------------------- | -------------------------------------------------------------------------------------------------- |
| `paste_warden.js`、`paste_warden_bg.wasm` | 在 tag `v0.1.0` 執行 `pnpm --filter @paste-warden/core build` 產生的 `packages/core-js/dist/wasm/` |
| `types.d.ts`                              | 同一次建置的 `packages/core-js/dist/types.d.ts`                                                    |
| `paste_warden.d.ts`                       | 手寫，只宣告 Worker 用到的函式                                                                     |

`SHA256SUMS` 記錄前三個檔案的雜湊，`pnpm --filter @paste-warden/arena-api lint` 會檢查（`scripts/check-engine.mjs`）。

**不要**換成新版引擎。真的要換（例如競技場改用新關卡），在同一個 PR 更新 §6.11、這份 README、`SHA256SUMS`，以及 `test/engine.test.ts` 的版本。
