# n8n credentials

The week 2 hello workflow needs no credentials. When a workflow must call an external service,
put the n8n export in `credentials.json` in this directory (gitignored).
Never commit credentials, access tokens or encryption keys.

Import with `node scripts/dxdesk.mjs credentials-import`, then
`node scripts/dxdesk.mjs n8n-reload`.
Keep `N8N_ENCRYPTION_KEY` stable between runs.
The import command uses the stack's own n8n image and database; it does not modify n8n code.
