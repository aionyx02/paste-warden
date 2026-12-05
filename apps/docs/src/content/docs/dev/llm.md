---
title: LLM 解說
description: paste-warden scan --llm：讓你設定的模型解釋可疑指令，只能提高風險。
sidebar:
  order: 30
---

`paste-warden scan --llm` 把本機引擎的分析結果和遮罩後的內容送給你設定的模型，請它用白話解釋這段指令，並給出自己的判定。這個功能**預設關閉**，目前只有命令列能用；桌面版、擴充功能、[agent hook](../agent-hooks/) 和 [MCP server](../mcp/) 都不會呼叫模型。

完整說明（設定範例、欄位、錯誤代碼）：[`docs/integrations/llm.md`](https://github.com/aionyx02/paste-warden/blob/dev/docs/integrations/llm.md)

## 快速開始

在 `~/.config/paste-warden/llm.toml`（Windows：`%APPDATA%\PasteWarden\llm.toml`）寫入：

```toml
enabled = true
provider = "anthropic"            # 或 "openai_compatible"，要另外寫 base_url
model = "claude-sonnet-5-5"
api_key_env = "ANTHROPIC_API_KEY" # 環境變數的名稱，不是 key 本身
```

```sh
paste-warden llm check            # 送一筆無害樣本，確認端點正常
paste-warden scan --llm FILE      # 分析時加上 AI 解說
```

本機模型（Ollama、LM Studio）用 `provider = "openai_compatible"`、`base_url = "http://127.0.0.1:11434/v1"` 加上 `local = true`，不需要 key。

## 重點

- **AI 只能提高風險**：本機判定為危險的內容，模型說安全也一樣是危險。
- **預設只問本機覺得可疑的指令**（`only_high_risk = true`）；設成 `false` 時每次都問，AI 可以把本機漏掉的內容調高。
- **含有機密就不送雲端**，送出的文字一律是遮罩後的，最多 8 000 字。
- 模型的回答要通過 JSON schema 和長度檢查，不合格就整份丟棄，照常顯示本機結果。
- 不提供任何工具給模型、20 秒 timeout、不跟隨轉址、不用環境變數的 proxy。

規格：[Phase 5 §5.6](https://github.com/aionyx02/paste-warden/blob/dev/docs/plan/phase-5.md)
