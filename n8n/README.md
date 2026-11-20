# EstateFlow n8n setup

Import `workflows/estateflow-whatsapp-outbound.json` into n8n, then set these n8n environment variables:

```text
ESTATEFLOW_APP_URL=https://estateflow-ai-crm.restfulfoal32.chatgpt.site
ESTATEFLOW_N8N_SHARED_SECRET=<same random value as the Site runtime secret N8N_WEBHOOK_SHARED_SECRET>
```

Activate the workflow only after its webhook URL is protected by your n8n authentication layer. It accepts an outbound request body with `organizationId`, `toWaId`, `kind`, `correlationId`, and either `text` or `templateName`/`languageCode`.

Meta should send its webhooks directly to:

```text
https://estateflow-ai-crm.restfulfoal32.chatgpt.site/api/webhooks/whatsapp
```

The application verifies Meta's `X-Hub-Signature-256`, deduplicates inbound messages by provider ID, stores them in Supabase, and updates outbound delivery statuses. Do not put Meta or Supabase service keys in workflow exports.
