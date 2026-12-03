# Architecture decision records (ADR)

Each decision or trial record is written as one file `NNNN-short-name.md` following the [template](0000-mau.md): context, decision, options considered, result or trial record, consequences. File numbers are reserved in advance in the table below to avoid clashes; when a new number is needed, add a row to the table in the same pull request.

File names stay in Vietnamese so existing links keep working. TV1–TV3 are team member codes.

| No. | Subject | Plan code | Recorded by | Status |
|---|---|---|---|---|
| [0001](0001-apisix-standalone.md) | APISIX in standalone mode | W2-03 | TV1 | Decided 19/10/2026 |
| [0002](0002-vai-tro-csdl-rls.md) | Shared database roles and RLS | W2-06 | TV2 | Implemented, awaiting review |
| [0003](0003-tn02-jwt-claims.md) | TN-02: claims inside NestJS transactions | W2-07, TN-02 | TV2 | Verified per the week 2 plan |
| [0004](0004-tn01-appsmith-react.md) | TN-01: choosing the React fallback | W2-09, TN-01 | TV3 | Accepted in W5-01 |
| [0005](0005-tn05-tai-nguyen.md) | TN-05 round 1: measurement tools and procedure | W2-10, TN-05 | TV3 | Provisional measurements on a dev machine (W4-09) |
| [0006](0006-n8n-import.md) | n8n, importing workflows and credentials | W2-04 | TV1 | Procedure in place, awaiting runtime |
| [0007](0007-vi-tri-quet-clamav.md) | TN-03: where ClamAV scans attachments | W3-06, TN-03, QĐ-3 | TV1 | Decided (QĐ-3), awaiting EICAR on Docker/CI |
| [0008](0008-sso-keycloak-cho-ung-dung-co-san.md) | TN-04: SSO for Wiki.js, Mattermost TE, Metabase OSS | W3-08, TN-04, QĐ-2 | TV1 | QĐ-2 decided; Mattermost TE ran at runtime in CI (03/11) |
| [0009](0009-gateway-jwt-va-url-tai-tep.md) | JWT at the gateway and file download capabilities | W3-06/07 | Week 3 completion round | Implemented, tested on the real gateway |
| [0010](0010-noi-chay-ban-internet.md) | Where the Internet version runs (VPS, fallback tunnel) | QĐ-7 | TV1 | Decided 12/11/2026 (rent a VPS) |
| [0011](0011-mo-hinh-ai-qua-api-ben-thu-ba.md) | AI model through a third-party API (OpenAI-compatible, Gemini by default) instead of Ollama | QĐ-5, TN-05 | TV1 | Decided 23/11/2026 |
| [0012](0012-he-token-giao-dien-doanh-nghiep.md) | Shared UI token system, accent presets removed | #83 | TV1 | Proposed, awaiting team approval |
