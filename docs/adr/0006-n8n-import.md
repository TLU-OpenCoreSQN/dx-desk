# 0006. n8n runs outside the repository, imported at operation time

- Status: Procedure implemented; runtime/restart passed on CI (31/10/2026).
- Date: 21/10/2026.
- Owner: Nguyên (TV1), with Quyền following QĐ-4.
- Code: W2-04, QĐ-4.

## Decision

Use the n8n image pinned in `.env.example`; never copy/modify n8n source code into the repository.
Workflows written by the team live in `config/doanh-nghiep/workflows/` (the W6-13 enterprise configuration
source); their JSON/IDs are checked before import and they are published before the main n8n service starts.
The hello workflow needs no credentials.

`node scripts/dxdesk.mjs n8n-reload` stops the service, imports the workflows, publishes them and starts it again.
If a workflow needs credentials, put the export in `infra/n8n/credentials/credentials.json`
(gitignored), run `credentials-import`, then reload the workflows. The encryption key must stay stable; never
store real secrets in Git or logs.

## QĐ-4 verification

`node scripts/stack-test.mjs --restart-n8n` calls the webhook through APISIX, restarts the service and waits for
the webhook to work again. The CI stack job runs a second startup and checks again.
The machine currently lacks Docker, so runtime stability is not yet claimed.

Update 31/10/2026: CI run #42 (`41160760838`, SHA `d2ee443` on `main`) PASSED
`n8n imported workflow responds`, `n8n workflow survives restart` and the webhook re-check after the second
`make up`. That is a technical result; keeping n8n still awaits the organisers' confirmation of its
license/scope (W2-11).

n8n stays the current choice in week 2. If import/restart is not stable across logged attempts, record the errors
and evaluate Node-RED/Kestra per the week 2–4 plan.
n8n is never claimed to be an OSI-approved component; see THIRD-PARTY-NOTICES.
