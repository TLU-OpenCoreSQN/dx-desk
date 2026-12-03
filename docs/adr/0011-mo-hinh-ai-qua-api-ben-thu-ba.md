# 0011. AI model through a third-party API instead of local Ollama

- Status: **Decided** 23/11/2026 (team decision)
- Date: 23/11/2026
- Recorded by: TV1 (Nguyên, platform)
- Plan code: QĐ-5, TN-05 round 2; replaces the model part of [ADR 0005](0005-tn05-tai-nguyen.md)

## Context

The `full` profile ran Ollama inside Compose for three jobs: tool-calling chat for the IT assistant
(`qwen3:4b`), ticket triage suggestions in the API, and embedding Wiki pages into Qdrant (`bge-m3:567m`).
Models had to be pulled by hand; until they were, the assistant only replied "Trợ lý chưa xử lý được yêu cầu"
(the assistant could not handle the request) and `wiki-index` kept failing with HTTP 404. A 1.5–4B model also needs
an extra 2–4 GiB of RAM and a lot of CPU ([ADR 0010](0010-noi-chay-ban-internet.md)), beyond the demo machine and
the VPS.

## Decision

- Remove the `ollama` service, the `ollama-data` volume and `scripts/benchmark.mjs` (which only measured Ollama).
- Every model call goes through a **standard OpenAI-compatible API** (`chat/completions`, `embeddings`):
  - assistant: `apps/assistant/llm.mjs` (SSE chat streaming with tools, embeddings);
  - ticket triage suggestions: `apps/api/src/ticket-ai-suggestion.ts` (`response_format: json_object`,
    with the format described in the prompt; Gemini's `json_schema` was unstable when tested on 23/11/2026).
- The provider for now is **Google Gemini** through its OpenAI-compatible endpoint
  `https://generativelanguage.googleapis.com/v1beta/openai/`; default models `gemini-flash-latest`
  (chat) and `gemini-embedding-001` (embeddings).
- Configuration in `.env`: `AI_API_BASE_URL`, `AI_API_KEY`, `ASSISTANT_CHAT_MODEL`,
  `ASSISTANT_EMBED_MODEL`. Switching providers needs no code change. Since 30/11/2026,
  `ASSISTANT_EMBED_API_BASE_URL` and `ASSISTANT_EMBED_API_KEY` let embeddings use a separate provider.
  Leaving the two new variables empty keeps sharing the chat endpoint/key; if the endpoint differs, a separate
  embeddings key is required and the chat key is never forwarded.
- Qdrant and `wiki-index` are unchanged. The collection name is hashed from the embeddings endpoint and model, so
  changing the embeddings provider or model re-indexes automatically. Changing chat or rotating keys does not change
  the collection if embeddings stay the same. When upgrading from the old model-only hashing, `wiki-index`
  rebuilds the index itself; the old collection is kept so the previous version can be restored.

## Options considered

| Option | Pros | Cons | Conclusion |
|---|---|---|---|
| Keep local Ollama | Data never leaves the infrastructure | Manual model pulls, +2–4 GiB RAM, slow on CPU | Dropped |
| Native Gemini API | Covers chat and embeddings | Locked to one provider | Not chosen |
| OpenAI-compatible API, Gemini by default | Switch providers through `.env`; covers chat + tools + embeddings | Depends on the network and the provider's quota | **Chosen** |
| Drop vector search and search the Wiki by keyword | Wiki content is not sent outside | Less accurate for natural questions | Not chosen |

## Consequences

- **Chat gateways and topic steering (30/11/2026).** Before switching providers, fetch `/models`
  and then try chat streaming, tool calls and classification JSON: a listed ID may still be disabled.
  Never infer price/fine-tuning ability from a model name or from having an API key. If the gateway supports
  OpenAI-compatible calls directly, 9router is not needed; a router is only needed for protocol translation or
  managing several providers. The few-shot examples in `config/doanh-nghiep/assistant.json`, the independent
  evaluation in `assistant-evaluation.json` and Wiki RAG are inference-time steering layers that do not change model
  weights. Real fine-tuning needs a model/provider that allows it, reviewed data, a separate evaluation set and an
  agreed budget. External services/models must not be called open source models just because an adapter/router has
  an open license.

- **Data leaving the system.** Assistant questions, relevant Wiki excerpts, tool results (statistics, similar
  tickets) and ticket titles/descriptions for triage suggestions are sent to the provider.
  Use only synthetic data in demos; review the API plan's data terms before using real data.
- **Addendum 29/11/2026 — conversations and voice.** Recent turns and the conversation summary are included in the context sent to the model provider; summary requests also send conversation content outside. Voice input uses the browser's SpeechRecognition, which may send audio to an online service provided by the browser; it does not mean fully local audio processing. Reading answers aloud uses speechSynthesis, which may be local or online depending on the voice and browser. Do not read/speak sensitive data without the organisation's permission; check the terms of both the model provider and the speech service before using real data.
- **Secrets.** `AI_API_KEY` lives only in `.env` (ignored). Provider errors log only the HTTP code, never the
  response body.
- **Missing key or exhausted quota**: the assistant and AI suggestions report a generic error; the rest of DX-Desk
  works normally. The `assistant`/`wiki-index` logs record the cause.
- **RAM** of the `full` profile drops by the Ollama share; there is no more model download step.
- **Gemini Free Tier quota** (measured 23/11/2026): each chat model allows only **20 requests/day/project**
  (`gemini-flash-latest` currently points to `gemini-3.8-flash`); one question with tool calls costs 2–3 requests.
  New models often return 503 "high demand" at peak hours; `gemini-2.5-flash` is no longer open to new projects
  (404). The client retries twice on 429/503. Before the demo, enable billing for the Google AI Studio project or
  choose a model with a suitable quota.
- **Gemini 3 requires a thought signature**: returned tool calls carry `extra_content.google.thought_signature`,
  which must be sent back unchanged in the next turn, otherwise the API returns 400; `llm.mjs`/`chat.mjs` keep this
  field.
- **The W6 evaluation tool** (`tools/testing/week6-evaluate.mjs`) has moved to the OpenAI-compatible API
  (`/models`, `/chat/completions`). The provider publishes no weight digest, so reports record only the model name
  and cannot rule out silent model changes. The evaluation has not been rerun against the real API.
