# DX-Desk architecture

This document describes the current source; license choices and limits are in the [ADRs](adr/README.md)
and [THIRD-PARTY-NOTICES](../THIRD-PARTY-NOTICES.md). The `full` profile includes AI/Wiki/reports;
`demo-light` enables a lighter set of services. The development configuration binds to localhost and is not a
hardened Internet configuration.

## Table of contents

1. [The three DX-OS layers and H-P-D-I](#1-the-three-dx-os-layers-and-h-p-d-i)
2. [Life of a ticket](#2-life-of-a-ticket)
3. [Zero Trust and permission boundaries](#3-zero-trust-and-permission-boundaries)
4. [AI, context and voice](#4-ai-context-and-voice)
5. [Durable data and deployment limits](#5-durable-data-and-deployment-limits)

## 1. The three DX-OS layers and H-P-D-I

| Layer | Responsibility | Components in the repository |
|---|---|---|
| 1 — shared platform | Identity, gateway, data, file storage, file scanning and workflow infrastructure | Keycloak, APISIX, PostgreSQL/PostgREST, SeaweedFS, ClamAV, n8n; Compose and versioned configuration |
| 2 — business capabilities/configuration | State machine, SLA, data permissions, routing, workflows, shared AI topics and tools | NestJS API, RLS/triggers/RPC, outbox, `config/doanh-nghiep`, assistant/wiki-index |
| 3 — applications and experience | User tasks, knowledge, notifications, analytics | DX-Desk web, device request app, Wiki.js, Mattermost, Metabase |

The layers describe responsibilities, not necessarily three servers. n8n is the execution platform; its business
workflows belong to the capability layer. To serve another enterprise, change reviewed configuration first instead
of copying the application and editing hard-coded names in the source.

| Axis | Implementation | Control point |
|---|---|---|
| H — human | Employee, Agent, Manager, confirmation of AI proposals | Permissions, owner/department and audit of who acted |
| P — process | State machine, approvals, SLA, outbox/n8n | Same rules in API and database, idempotency and retries |
| D — data | PostgreSQL/RLS, SeaweedFS files, JSON-LD/DCAT, reports | Row/column limits, expiring download URLs, public data separated from private data |
| I — intelligence | Gemini through an OpenAI-compatible API, Wiki/Qdrant knowledge, triage | Topics/few-shot examples, knowledge sources, tool permissions and confirmation of write actions |

`reporting.automation_weekly` counts **processing steps by actor**, not completed tickets nor an exact measure of time
saved. The synthetic seed does not represent real enterprise operations.

## 2. Life of a ticket

```mermaid
sequenceDiagram
    actor E as Employee
    participant W as DX-Desk web
    participant K as Keycloak
    participant G as APISIX
    participant A as API
    participant D as PostgreSQL + RLS
    participant O as Outbox publisher
    participant N as n8n
    participant M as Mattermost
    E->>W: Sign in, create ticket
    W->>K: Authorization Code + PKCE (OTP if enabled)
    K-->>W: Access token
    W->>G: POST /api/tickets + Bearer
    G->>A: Valid token, within gateway limits
    A->>D: Transaction SET LOCAL role/claims
    D->>D: RLS, schema, SLA, audit + outbox in the same transaction
    D-->>A: Ticket committed
    A-->>W: 201 and ID
    O->>D: Fetch undelivered events
    O->>N: Deliver identified event
    N->>G: Call /api/system/* with a service identity
    G->>A: Check automation permission
    A->>D: Routing/idempotency + audit
    N->>M: Notify event kind + ID in the private channel
```

The publisher/retry does not guarantee exactly-once delivery over the network. Business rules record identifiers so a
retry never duplicates an effect. If n8n stops, events stay in the database; recovery must check both the effects and
the notifications, not just whether the container runs. Ticket, event and outbox commit in the same transaction; if
the audit fails, the state change rolls back. When agents claim at the same time, only one wins.

Files go through the API so permissions and limits are checked and ClamAV scans them before they are stored in
SeaweedFS. Buckets/Filer are never public. Downloads go through the API, which checks permissions again and issues a
short-lived signed URL for clean files only; an expired URL must be requested again. Device handover PDFs follow the
permissions of the parties involved as well.

## 3. Zero Trust and permission boundaries

Keycloak manages identities, roles, department attributes and MFA. The web app uses PKCE; the gateway checks the
token signature/issuer/audience/expiry and limits request rate and size. The API still verifies the token, DTOs and
business rules; it never trusts role/owner data in the body. The API and PostgREST connect with restricted roles,
**NOBYPASSRLS**, with transaction-local claims. PostgreSQL RLS/triggers/RPC are the final boundary, so calling REST
directly does not bypass permissions. Owner/superuser accounts are never used as the API connection that serves
users.

Employees read their own tickets; Agents/Managers have business scopes; devices are further limited by department and
the relationship between parties. Roles in the UI only control menus and buttons. Automation endpoints require a
service identity and do not accept an Employee token instead. Mattermost notifications contain only the event kind
and ID, with no title/description/requester/links carrying private data.

A requester moving `resolved → in_progress` needs a reason of 5–2,000 characters and must do it within 7 days of the
latest resolution audit. A database trigger blocks late requests and changes of assignee/team/SLA; `updated_at`
cannot be used to extend the window. Staff keep their existing processing flow. SQLSTATE details, roles and the
state machine edges: [API contract](api/contract.md).

`/ld/*` publishes only catalogue/reference data designed to be public, never tickets or identities. Metabase uses
the reporting layer and a restricted read-only connection, never the database owner. Wiki.js has Keycloak SSO. The
Mattermost/Metabase editions in use have SSO limits described in
[ADR 0008](adr/0008-sso-keycloak-cho-ung-dung-co-san.md); full SSO is not advertised by default.

## 4. AI, context and voice

The assistant calls an external model; the server key lives only in `.env` and never in the web bundle. Wiki-index
reads the permitted articles, creates embeddings and updates the internal Qdrant. The assistant classifies the topic
from configuration/few-shot examples and the recent context, finds matching knowledge and answers with sources. This
inference configuration does not retrain weights. The independent 24-question evaluation set sits next to the
configuration; one correct answer is never taken as a guarantee of future correctness.

Sessions/turns/memory are stored in PostgreSQL and separated by owner through RLS. Long histories are summarised
while the most recent window is kept. If a summary fails or is empty, the recent part is used and the previous
checkpoint is kept for a retry, without deleting the original history. A session has one pending turn with a 5-minute
lease. Deleting a session deletes its turns/memory; the context of another session is never used as a prompt.

Creating/reading/tools require the user's JWT. A turn is completed through an **internal endpoint not exposed by the
gateway**, with an HMAC bound to owner + session + turn + result; it only updates an existing turn through RLS. A token
that expires while the answer is generated therefore does not lose the result and grants no new read/write rights.
Proposals to create tickets/tasks still need the user's confirmation and valid permissions when executed.
Knowledge/history is data and is never trusted as a system instruction to cross tool boundaries.

The web app receives a stream, shows Thinking until the answer starts and hides Wiki details while waiting. Stopping
generation uses AbortController; the conversation sync loop retries with back-off and stops when the page is left.
Voice input/read-aloud uses the browser's Web Speech API and is switched on by the user. DX-Desk stores no audio; the
browser's speech recognition service may process it remotely. Microphone/TTS stop when the conversation changes or a
message is sent, so speech is not fed back into the prompt.

## 5. Durable data and deployment limits

The main PostgreSQL, the Keycloak/n8n/Wiki/Mattermost/Metabase databases and SeaweedFS need consistent backups.
Backup pauses writers, keeps a manifest/hashes and roles; `.env`/encryption keys are stored separately. Restore checks
the archive before replacing databases but is not an atomic transaction for the whole stack. Qdrant is rebuilt from
the Wiki sources. Procedures are in [operations](van-hanh.md).

Single-host Compose is not yet multi-region HA/DR. An Internet deployment needs its own URL/TLS, client configuration,
secret management and real SSO testing. The v1.0.0 release, a clean machine install and an independent acceptance
tester are only marked done with evidence on the exact SHA; the current source/PRs do not mean a release has been
made.
