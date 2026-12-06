# 0002. Database roles and RLS permissions

- Status: Implemented, awaiting team review.
- Date: 21/10/2026.
- Owner per the plan: Quyền (TV2), with support from Nguyên.
- Code: W2-06.

## Decision

PostgREST signs in as `authenticator`; NestJS uses `api_login`.
Both are NOINHERIT, NOBYPASSRLS and not superusers.
Each transaction switches to `authenticated` and takes its identity from the verified JWT.
The database owner is used only for migrations and never in the API runtime.

Employees read their own tickets/device requests. Agents and Managers may read everything
to provide IT support. Only Managers create Critical tickets. Reference tables are read-only;
routing rules are for staff only. The new status, creator and timestamps are decided by the database.
INSERT is granted only on the allowed business columns.
Week 2 grants no UPDATE/DELETE yet and does not implement the status workflow.

All seven tables have ENABLE/FORCE RLS. The ticket creation audit is produced by a SECURITY DEFINER trigger
with a fixed search_path. The private schema is not exposed by PostgREST.
Migrations run as the development environment's postgres account; the trigger owner
can write the audit. When the migration owner changes, the trigger's permissions under FORCE RLS must be rechecked.

## Basis and scope

The slides only require "initial RLS" and do not describe team boundaries.
The rule that staff read everything is a week 2 implementation decision that the team must review
before adding assignment/teams in week 3. The JWT `sub` is treated as a UUID per the current Keycloak realm.
No user table holding passwords is built in the application database.

## Verification

`npm run integration --prefix tools/testing` uses real PostgreSQL and real PostgREST.
It covers two independent Employees, an Agent, a Manager, blocking forged owner/status, audit,
attachment metadata permissions and the Critical restriction.
The results of each run were summarised in the week 2 plan (`docs/archive/ke-hoach-tuan-2.md` at tag `v1.0.0`).

## Consequences

The API and PostgREST share one set of policies. The API passes on only the claims of the authenticated token.
Claims/requester are never taken from the request body.
Adding workflows, uploads or approvals later requires new endpoints, grants and policies
following least privilege, with tests on both the API and PostgREST paths.
