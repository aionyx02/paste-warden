---
title: LLM explanations
description: paste-warden scan --llm, a model of your choice explains suspicious commands and can only raise the risk.
sidebar:
  order: 30
---

`paste-warden scan --llm` sends the local engine's findings and the masked text to a model you configure, which explains the command in plain words and gives its own verdict. It is **off by default** and only available on the command line; the desktop app, the extension, [agent hooks](../agent-hooks/) and the [MCP server](../mcp/) never call a model.

Full guide (config examples, fields, error codes), in Traditional Chinese: [`docs/integrations/llm.md`](https://github.com/aionyx02/paste-warden/blob/dev/docs/integrations/llm.md)

## Quick start

Write `~/.config/paste-warden/llm.toml` (Windows: `%APPDATA%\PasteWarden\llm.toml`):

```toml
enabled = true
provider = "anthropic"            # or "openai_compatible", which also needs base_url
model = "claude-sonnet-5-5"
api_key_env = "ANTHROPIC_API_KEY" # the name of the environment variable, not the key
```

```sh
paste-warden llm check            # send a harmless sample to check the endpoint
paste-warden scan --llm FILE      # add the AI explanation to a scan
```

For a local model (Ollama, LM Studio) use `provider = "openai_compatible"`, `base_url = "http://127.0.0.1:11434/v1"` and `local = true`; no key is needed.

## Key points

- **AI can only raise the risk.** Content the local engine calls dangerous stays dangerous whatever the model says.
- **By default only commands the local engine finds suspicious are sent** (`only_high_risk = true`). With `false` every scan asks, and the model can raise content the engine missed.
- **Nothing with secrets goes to a cloud model**, and what is sent is always masked, at most 8,000 characters.
- The answer must pass a JSON schema and length checks or it is discarded and the local result stands.
- No tools are offered to the model, 20-second timeout, no redirects, no proxy from environment variables.

Spec: [Phase 5 §5.6](https://github.com/aionyx02/paste-warden/blob/dev/docs/plan/phase-5.md)
