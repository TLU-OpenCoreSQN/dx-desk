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
| 1 — headless core services | Identity, gateway, structured/unstructured data, scanning and workflow execution | Keycloak, APISIX, PostgreSQL/PostgREST, SeaweedFS, ClamAV, n8n and Qdrant; APIs/protocols with technical administration separate from end-user work |
| 2 — shared H-P-D-I capabilities and experience | Workspace, knowledge, collaboration, process APIs, SQL/BI, role-scoped AI and reusable configuration | Portal/shared NestJS APIs, Wiki.js, Mattermost, Metabase, assistant and wiki-index; shared process contracts and configuration schema |
| 3 — domain scenarios | IT support and device requests using the shared capabilities | Ticket categories, routing/SLA/approval rules and device preparation/handover in the existing applications and `config/doanh-nghiep`; not a separate deployed service |

The layers describe responsibilities, not a backend/frontend split or three separate servers. The same process
can implement both a shared capability and domain-specific behaviour. n8n is the Tier 1 execution platform;
shared workflow contracts are Tier 2, while the particular IT/device rules are Tier 3. Wiki, collaboration and BI
are user-facing Tier 2 capabilities rather than automatically Tier 3 because they have a UI. Configuration has
both a reusable schema and enterprise-specific values. Existing settings can change without editing the platform;
a new domain behaviour may still require application code. PostgreSQL RLS remains the final permission boundary.

![Current logical architecture](images/architecture.png)

The [SVG](images/architecture.svg) embeds an editable diagrams.net graph. Only representative dependencies
are drawn; the runtime sequence below gives the ticket path. Model APIs are external, not an in-house model
runtime. Portal/device traffic uses APISIX; Wiki.js, Mattermost and Metabase keep their configured service URLs.

This scope does not include a separate historical lakehouse, OT sensor/digital-twin ingestion or an NGSI-LD
broker. The JSON-LD/DCAT reference catalogue is not a substitute for those services. SQL, audit events and
migrations document the implemented data paths, not a complete lineage platform. CI, Compose restart policies
and backup/restore do not constitute an automatic GitOps reconciler or multi-host HA.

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
All write proposals still need valid permissions and the user's selected execution mode when executed;
the saved conversation mode controls confirmation, with role-scoped automatic execution available.
Knowledge/history is data and is never trusted as a system instruction to cross tool boundaries.

Role-scoped API agents extend the existing assistant. `Agent` can read permitted tickets, histories,
attachment metadata, device requests and operational aggregates; claim tickets in an active team; reply to
assigned tickets; and use the existing ticket/device transitions. `Manager` can inspect the same resources
within existing permissions, reassign to an active technician of the routed team and approve/reject devices
only in the correct department, never their own request. Manager is a business role, not infrastructure admin.
No new public read policy or database-owner connection is introduced. Private assistant tasks remain owner-only.
Attachment metadata does not imply OCR or understanding of binary file contents.
Assignment eligibility is a trusted roster projection of the Keycloak `Agent` role, never model input.
Migration 033 defaults existing entries to ineligible until synchronized; `setup-automation.mjs` refreshes demo
accounts and the CSV importer refreshes configured memberships. Synchronize the roster after role changes or
deactivation. Manager-only users cannot assign to themselves, even with a stale eligible flag.

The agent reads a current resource before proposing a mutation. Confirmation binds exact arguments and owner;
execution rechecks permissions/version and records its result in the same transaction as the action. Repeating
an action ID returns that result instead of performing it twice. Replies advance the ticket version and AI
effects retain the human delegator's identity with `actor_type=ai`. Device mutations use the existing locked RPC;
the application role never receives direct UPDATE permission on device requests. Tool rounds and calls are
bounded, queries are parameterized and paginated, and reports aggregate all readable rows rather than one page.
Business-data questions use API tools without requiring the Wiki embedding provider to be available.
Agent timestamps explicitly include the Vietnam offset. Confirmation cards show canonical action summaries,
not a model-generated claim of success; the existing applied/failed result remains authoritative.
Computer use is not part of this implementation.

Execution mode is stored per conversation. New staff chats default to `autonomous` unless the owner has explicitly
saved another preference. Employee defaults to personal Full access with only owner-scoped tools available.
`assist` delegates only staff claims and replies; `autonomous` delegates API writes already allowed for the role.
The mode never grants staff tools to an Employee.
The assistant snapshots the mode into each proposal. The server checkpoints an eligible automatic proposal in the
pending turn's `executing` phase before calling the signed API; manual offers are finalized awaiting confirmation.
Merely opening old history never triggers an action. Automatic calls carry a mode-bound HMAC;
the API locks the conversation and rechecks its current mode, the captured mode, role, resource version and workflow.
Downgrading the mode revokes pending automatic execution. Read-only/guidance questions never authorize automatic writes.
API reads return allowed transitions and the assistant rejects invalid edges before offering them; approval does not
skip directly from `pending_approval` to `in_progress`. Failed automatic actions are shown as failed, never silently
converted into another confirmation request. The autonomous mode is labeled “Toàn quyền (Full access)” in the UI.
Migration 035 stores the last explicitly selected preference per owner under RLS, so it survives different browser
sessions. New staff conversations use that server preference even after viewing an older confirm-mode chat. The
current mode is displayed in the header; existing chats keep their captured mode until explicitly changed.
An old manual preview remains unexecuted after switching modes; its confirmation controls are replaced by an
explanation to send a continuation request for fresh reads. Merely changing the mode never executes old proposals.
Full access write eligibility is decided before presenting tools: read-only questions cannot generate manual
fallback previews. Explicit follow-ups such as “làm theo đề xuất trên” can execute the discussed plan through the
same fresh-read, role and workflow checks as direct commands.

Full access runs record a bounded plan of all requested actions before writing. The planner cannot add tools outside
the authorized catalogue, mark its own actions complete, or discard unfinished steps. The executor advances steps
only after a verified API result, reports blocked steps and continues other permitted work. A model-generated final
answer cannot end the loop while planned work remains pending. The plan is checkpointed with the original request,
survives reload/continuation and renders Vietnamese progress in the web app. A repeated original request also
reconciles prior manual receipts, rather than treating already-approved items as fresh work.

Delegated writes return verified results to the tool loop, which continues through the remaining requested actions
and then produces a Vietnamese summary. The turn retains an action journal rather than only the last proposal;
checkpoints/finalization merge committed receipts so a delayed snapshot cannot restore a pending action. After
every write the assistant must read the resource again before using its new version. Chat metadata keeps a compact
receipt while the transactional action audit retains the authoritative result. Raw internal result JSON is excluded
from model conversation history, visible answers, copying and read-aloud, including historical responses.

Employee has a personal Agent with live category forms, owner-scoped ticket/device lists and details/history,
ticket search/statistics, `create_ticket`, `reply_ticket` and `create_device_request`.
New conversations default to personal Full access; the employee can select confirmation
instead. The UI never offers staff assist/Full access options to employees. Automatic API requests from an Employee
are restricted to those three writes; forged modes cannot grant approval, assignment or staff reference/report tools. Normal ticket
creation still sets the requester from the verified identity, runs RLS and routes access requests to approval.

Creating a ticket reads the live category form first and passes actual values in the signed `fields` JSON string.
Missing required fields stop the creation; neither a placeholder nor an invented value satisfies the assistant
contract. `request_inputs` saves a specific Vietnamese clarification with work state `needs_input`. A subsequent
input response resumes the same request, preserves earlier supplied values and creates only after validation.
Cancellation/new commands start separate work. The work record also retains a bounded reference list of recently
read/acted-on records independently of summaries, without treating those references as write authorization.

Each turn saves its original work request and hashes of completed actions. A same-chat “làm tiếp” uses that request,
the journal and fresh reads to finish remaining work; it skips already committed transitions even when the model
rephrases their notes. This work state is loaded independently of conversation-summary compaction. Lease expiry
also preserves the work state and committed receipts. New explicit requests start a separate work record.

Opt-in acceptance on a local demo: set `AGENT_ACCEPTANCE_LIVE=true` and `DEMO_USER_PASSWORD`, then run
`node tools/testing/agent-acceptance.mjs`. It calls the configured model and creates marked synthetic records;
it does not reset existing data. Results and screenshots are written under `.local/agent-validation/`.

The web app receives a stream, shows Thinking until the answer starts and hides Wiki details while waiting.
Session runs belong to the assistant service, not to the browser connection. F5, tab closure and navigation do not
cancel accepted jobs. The server checkpoints bounded partial output/phase approximately once per second in the
owner-scoped pending turn through an internal, exact-body HMAC endpoint. Reopened clients poll this record and
prefer active conversations; checkpoints cannot overwrite completed turns. Stateless chat retains disconnect
cancellation. Runs have an eight-minute deadline and a two-job concurrency limit; signed progress renews five-minute leases that
recover interrupted jobs if the service itself restarts. This is a single-worker service, not a restart-resumable
distributed queue. No user refresh token or credential is stored in the database.
Automatic execution happens on the server even while the browser is closed, with the original JWT, current
resource/version checks and the existing idempotency key. Finalization preserves already committed action results
if an HTTP response was lost. Logout clears browser caches; background operations keep their original authorization
and API permission checks. Raw screen paths in answers render as Vietnamese screen-name links.
Explicit Stop calls the authenticated owner-only `/assistant/stop` endpoint; transport cancellation alone never
means Stop. A mutation already being committed is reconciled instead of being presented as undone.
Continue submits a new turn in the same conversation with its saved context and fresh
resource reads; it does not resume the provider's internal computation or replay an already applied proposal.
Copy preserves the exact message text. Editing sends a new turn rather than rewriting action audit/history.
The last selected conversation ID is remembered per account; its contents are fetched through the authorized API.
Tool batches accept up to 20 calls. Confirmation mode retains a 20-call/8-round budget; delegated staff modes have
60 calls/16 rounds and at most 20 writes per turn. Larger workloads receive a scoped continuation response and
retain completed work for “làm tiếp”; permission, workflow and version checks apply to every individual action.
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

## Application container distribution

The API, portal, device app and AI Agent have separate Dockerfiles. The Agent image also supplies the Wiki
indexer command; only enterprise configuration is mounted, not application source. Frontend OIDC settings
are provided at startup so the same image works on local or public origins. The logical service boundaries
and permission checks above are unchanged. See [container-images.md](container-images.md) for the distribution
diagram, exact-SHA CI gate, tags, package visibility and deployment commands.
