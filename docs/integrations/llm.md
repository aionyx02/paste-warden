# LLM 解說：讓 AI 再看一次可疑指令

`paste-warden scan --llm` 會把本機引擎（Tier 1）的分析結果和遮罩後的內容送給你設定的模型，請它用白話解釋這段指令在做什麼，並給出自己的判定（Tier 2）。

這個功能**預設關閉**，而且目前只有命令列能用。桌面版、瀏覽器擴充功能、agent hook 和 MCP server 都不會呼叫模型。

## 先知道這幾件事

- **AI 只能把風險調高，不能調低。** 本機判定為危險的內容，模型說安全也一樣是危險。模型被 payload 裡的 prompt injection 騙了，也沒辦法替惡意指令放行。
- **預設只問本機已經覺得可疑的指令。** 本機判定為沒問題時不會呼叫模型（`only_high_risk = true`）。想讓 AI 也看本機沒抓到的內容，見[設定欄位](#設定欄位)。
- **含有機密就不送雲端。** 本機引擎找到個資或 API key 時，只要端點不是本機模型，就不發出請求。
- **送出去的一律是遮罩後的文字**，最多 8 000 字，超過的部分截掉並告訴模型。
- 沒有設定檔、設定檔有錯或模型回答不合格時，照常顯示本機結果，只多一行提示。

## 開始使用

1. 建立設定檔：

   | 系統 | 位置 |
   |---|---|
   | macOS、Linux | `~/.config/paste-warden/llm.toml` |
   | Windows | `%APPDATA%\PasteWarden\llm.toml` |

   也可以放在別的地方，執行時用 `--llm-config PATH` 指定。

2. 依你用的模型填入內容（範例見下一節）。

3. 確認端點能用：

   ```sh
   paste-warden llm check
   ```

   這會送一筆內建的無害樣本，確認連線、模型和 JSON 格式都正常。成功時 exit code 是 0：

   ```
   AI 端點正常：openai_compatible / local-model 回傳的 JSON 通過驗證（樣本判定：malicious）。
   ```

4. 分析時加上 `--llm`：

   ```sh
   paste-warden scan --llm suspicious.txt
   pbpaste | paste-warden scan --llm -        # macOS：分析剪貼簿內容（CLI 本身不讀剪貼簿）
   ```

桌面版的安裝檔都附有 `paste-warden` 命令列：Windows 在安裝目錄，macOS 在 `PasteWarden.app/Contents/MacOS/`，deb 在 `/usr/bin/`。也可以用 `cargo install --path crates/cli` 自己編譯。

## 設定範例

### Anthropic

```toml
enabled = true
provider = "anthropic"
model = "claude-sonnet-5-5"
api_key_env = "ANTHROPIC_API_KEY"
```

`api_key_env` 填的是**環境變數的名稱**，不是 key 本身。key 不寫進設定檔，執行前先設定好環境變數：

```sh
export ANTHROPIC_API_KEY=...        # PowerShell：$env:ANTHROPIC_API_KEY = "..."
```

沒有寫 `base_url` 時用 `https://api.anthropic.com`。

### OpenAI 相容的雲端服務

OpenAI、OpenRouter 這類提供 `/chat/completions` 的服務都用這個寫法：

```toml
enabled = true
provider = "openai_compatible"
base_url = "https://api.openai.com/v1"
model = "<模型名稱>"
api_key_env = "OPENAI_API_KEY"
```

`base_url` 寫到 `/chat/completions` 前面那一段為止。模型要支援 structured output（`response_format` 的 `json_schema`），不然回答通不過驗證。

### 本機模型（Ollama、LM Studio）

```toml
enabled = true
provider = "openai_compatible"
base_url = "http://127.0.0.1:11434/v1"
model = "qwen3:0.6b"
local = true
```

本機模型不需要 API key。`local = true` 而且 `base_url` 的主機真的是本機（`127.0.0.0/8`、`::1`、`localhost`）時，內容含有機密也會送出，因為資料不會離開這台電腦；送出的文字仍然是遮罩後的。只寫 `local = true`、主機卻不是本機時，一樣當作雲端處理。

## 設定欄位

| 欄位 | 預設 | 說明 |
|---|---|---|
| `enabled` | `false` | 不是 `true` 就完全不連線 |
| `provider` | `openai_compatible` | `openai_compatible` 或 `anthropic` |
| `base_url` | Anthropic：`https://api.anthropic.com` | `openai_compatible` 一定要寫。本機以外的主機必須用 `https://`；不能含帳號密碼（`user:pass@`） |
| `model` | （必填） | 模型名稱，最多 200 字 |
| `api_key_env` | 不送 key | 存放 API key 的環境變數名稱 |
| `local` | `false` | 端點在這台電腦上，見上一節 |
| `only_high_risk` | `true` | `true`：本機判定指令沒問題時不問模型。`false`：每次都問，AI 可以把本機漏掉的內容調高成「需要注意」或「危險」 |

寫錯欄位名稱（例如把 `enabled` 拼錯）會被當成設定檔錯誤，不會默默用預設值開啟或關閉別的東西。

## 輸出

人看的格式會在本機結果後面加一段：

```
✗ 危險：不要執行或貼上這段內容

指令判定：惡意（風險分數 96/100）
原因：
  - 呼叫 PowerShell
  - 下載後直接執行
  …

AI 解說（openai_compatible / local-model；AI 只能提高風險，不能降低）：
  AI 判定：惡意
  這段指令用隱藏視窗啟動 PowerShell，從網路下載內容後直接執行。…
  手法：clickfix, hidden_window, download_execute
```

`--json` 時 Report JSON 多一個 `llm` 欄位，`action` 是合併後的結果：

```json
{
  "action": "quarantine",
  "llm": {
    "level": "malicious",
    "explanation": "這段指令用隱藏視窗啟動 PowerShell，從網路下載內容後直接執行。…",
    "techniques": ["clickfix", "hidden_window", "download_execute"],
    "provider": "openai_compatible",
    "model": "local-model"
  }
}
```

- `explanation` 用 `--locale` 的語言（`zh-TW` 或 `en`），最多 600 字。
- `techniques` 最多 8 個，只能是這些值：`clickfix`、`filefix`、`download_execute`、`encoded_command`、`obfuscation`、`hidden_window`、`pastejacking`、`hidden_characters`、`wallet_swap`、`credential_theft`、`persistence`、`defense_evasion`、`prompt_injection`、`social_engineering`、`other`。
- `command.level` 仍然是本機的判定；只有 `action` 會因為 AI 而提高：

  | AI 判定 | 本機結果 → 最後結果 |
  |---|---|
  | `malicious` | 任何結果 → 隔離（`quarantine`） |
  | `suspicious` | 放行 → 需要注意（`warn`）；其他不變 |
  | `none` | 不變 |

- exit code 跟著合併後的 `action`：0 放行、1 需要注意、2 隔離、3 錯誤。

## 沒有出現 AI 解說時

提示訊息寫在 stderr，stdout 照常是本機結果，所以 `--json` 的輸出不會被打亂。

| 訊息 | 原因 |
|---|---|
| AI 功能未開啟 | 找不到設定檔，或 `enabled` 不是 `true` |
| 本機分析沒有發現可疑指令，依設定（only_high_risk）不詢問模型 | 見[設定欄位](#設定欄位)的 `only_high_risk` |
| 內容含有機密，不會送到雲端模型 | 本機引擎找到個資或 API key，而端點不是本機模型 |
| AI 設定檔無法使用（`代碼`） | 設定檔有問題，見下表 |
| AI 解說已捨棄（`代碼`） | 請求失敗，或模型的回答不合格，見下表 |

設定檔的錯誤代碼：

| 代碼 | 原因 |
|---|---|
| `read` | 讀不到檔案（權限之類） |
| `parse` | 不是合法的 TOML，或有不認得的欄位、`provider` 值 |
| `api_key_env_missing` | `api_key_env` 指定的環境變數沒有設定 |
| `missing_base_url` | `openai_compatible` 沒有寫 `base_url` |
| `invalid_base_url` | `base_url` 不是 `http://` 或 `https://` 開頭的網址 |
| `userinfo_in_base_url` | `base_url` 含帳號密碼 |
| `insecure_scheme` | 本機以外的主機用了 `http://` |
| `invalid_model` | `model` 是空的、太長或含控制字元 |

請求和回答的錯誤代碼：

| 代碼 | 原因 |
|---|---|
| `timeout` | 20 秒內沒有完成 |
| `connect` | 連不上端點（網址、port 或服務沒開） |
| `redirect` | 端點回了轉址。PasteWarden 不跟隨轉址，請把 `base_url` 改成最終的網址 |
| `transport` | 其他連線錯誤（例如 TLS） |
| `http_status 401` 之類 | 端點回傳錯誤狀態碼：401、403 多半是 key 不對，404 多半是 `base_url` 或 `model` 寫錯 |
| `response_too_large` | 回應超過 64 KiB |
| `invalid_envelope` | 回應不是該 API 應有的格式，`provider` 可能選錯 |
| `invalid_output_schema` | 模型的 JSON 不符合格式，常見於不支援 structured output 的模型 |
| `invalid_output_explanation_length` | 解說超過 600 字 |
| `invalid_output_unsafe_characters` | 解說含控制字元或 bidi 字元 |
| `invalid_output_techniques` | 手法重複或超過 8 個 |
| `tool_calls` | 模型想呼叫工具，整份丟棄 |
| `model_refused` | 模型拒絕回答 |
| `truncated` | 回答超過 512 token 被截斷 |

## 安全設計

這些限制寫在程式碼裡（`crates/llm`），不靠 prompt：

1. 本機引擎找到機密，而端點不是本機時，不發請求。
2. 內容包在 `<untrusted_payload>` 裡，標籤字元先跳脫，內容關不掉標籤。
3. 模型的回答必須通過 JSON schema 和長度、字元檢查，任何一項不合格就整份丟棄。
4. AI 只能提高風險，不能降低本機的判定（有 property test 保證）。
5. 請求不提供任何工具；回答要求呼叫工具就丟棄。連線有 20 秒 timeout，輸出最多 512 token。

另外：

- 不跟隨轉址，也不使用環境變數裡的 proxy 設定，避免送往本機的請求被轉到雲端。
- API key 只從環境變數讀進記憶體，不寫檔、不出現在錯誤訊息裡，用完就清除（`zeroize`）。
- 不記錄 prompt 或模型的回答。

規格：[Phase 5 §5.6](../plan/phase-5.md)。
