# 0005. TN-05 round 1 — measuring Tier 1 and Ollama resources

- Status: Tools and procedure in place; no measurements on the demo machine yet.
- Date: 21/10/2026.
- Owner: Séc (TV3), Nguyên supporting the environment, Quyền coordinating.
- Code: W2-10, TN-05.

## Goal

Measure the RAM of the seven Tier 1 services and the speed of models of about 1.5B/3B/4B running together on the
16 GB demo machine. Week 2 does not choose the final model; that belongs to round 2 in week 6.

## Procedure

1. Run the week 2 stack and confirm the seven services are healthy.
2. `docker compose --env-file .env -f infra/compose/docker-compose.yml --profile benchmark up -d ollama`.
3. Install each model with `docker compose ... exec ollama ollama pull <model>`.
   By default the tool measures `qwen2.5:1.5b`, `qwen2.5:3b`, `qwen3:4b`.
   You can pass `--models=<tag1>,<tag2>,<tag3>`.
4. Run `node scripts/benchmark.mjs`.
5. Store the JSON/CSV in `.local/reports/` and review the digests, machine configuration and results.
6. Copy the reviewed results into the team's report and update the plan file.

The script checks that all seven services are healthy and records Docker RAM, CPU, host RAM, the Docker/Ollama
versions, model digest and quantisation. Each model gets one warm-up run and then three measured runs with a fixed
prompt, temperature 0, seed 42, context 2048 and at most 128 tokens.
Speed = eval_count / eval_duration; Ollama times are in nanoseconds.
Each model is unloaded before moving to the next so several models are not held in RAM.

Docker RAM is a snapshot at measurement time, not a proven peak value.
Also record the Windows/WSL VM overhead when using Docker Desktop, and do not add Ollama RAM to the Tier 1 figure.
Never compare figures across machines as if they had the same configuration.

## Current result

> Update 03/11/2026 (W4-09): provisional per-service RAM figures exist for the `demo-light` and `full` profiles
> (no model loaded) on a 16 GB dev machine — see [tai-nguyen.md](../tai-nguyen.md).
> The Ollama model part is still unmeasured; the text below is kept as week 2 history.

**Not measured:** the work machine lacks Docker and Ollama. There is no fake results table.
The script fails clearly when a service/model is missing, still stores the error report and any measurements
taken, and sets `completed:false`.

If the 16 GB budget is exceeded or the speed is unsuitable, round 2 tries smaller models, fewer tools and fixed
demo questions. A model is never chosen on parameter count alone.
