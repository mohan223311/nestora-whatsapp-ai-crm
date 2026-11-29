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

## AI agent build (n8n cloud, built via n8n MCP)

Workflow sources (n8n Workflow SDK) live in `workflows/sdk/`. Live copies in n8n cloud:

| Workflow | n8n ID | State |
|---|---|---|
| EstateFlow — AI WhatsApp Agent | `VL08K5JOuxpz2GRs` | **published (live)** — buttons, photos, adds sale/rent filter + real visit slots. Requires `20261120220000_listing_type_and_visit_slots.sql` (applied). |
| EstateFlow — Visit Slots Tool | `uVJX8pP7OhES1Sts` | published (sub-workflow used by v3's `get_visit_slots` tool) |
| EstateFlow — Follow-up Scheduler | `9j0bOEcVZZKIAW18` | published |
| EstateFlow — Daily Digest | `LV6jRTSscE4NzrUB` | published (9 AM Asia/Kolkata) |
| EstateFlow — Dashboard Send | `Ve7pxcK6iiVA5Kg1` | published — webhook `/webhook/estateflow-dashboard-send`, header `x-estateflow-secret` (= `N8N_WEBHOOK_SHARED_SECRET`). Dashboard replies go through it so they use n8n's working WhatsApp credential instead of a separate (24h) token. The repo copy has a placeholder secret. |
| EstateFlow — Error Alert | `C0WUKBFKeZpF4WwR` | published (error workflow for the three above; logs to `activities`) |

### AI WhatsApp Agent flow
1. Dedupe by provider message ID, save contact/conversation/message to Supabase.
2. STOP / UNSUBSCRIBE keyword → mark `do_not_contact`, confirm, end.
3. AI paused (human mode) or opted out → no reply.
4. **Button qualification flow** (Flow Router): a new lead's first greeting, or the words `menu`/`start`, sends buttons:
   Buy/Rent/Invest → property type (list) → bedrooms (buttons, apartments/villas only) → budget (list; monthly ranges for rent) → asks for city/area as text.
   Answers are saved to the lead (`intent`, `property_type`, `bedrooms`, `budget_min/max`, `stage=qualified`). Button IDs carry all state (`q.<step>.<...>`), so no extra DB column is needed.
5. Any other text goes to the AI agent (OpenAI via n8n Gateway credits, `gpt-4o-mini`; Gateway rejects `gpt-4.1-mini`). Tools: search_properties, update_lead, handoff_to_human, note_for_team, create_followup, request_site_visit. IDs for org/contact/lead/conversation are fixed from trusted context, never model-supplied.

Interactive messages are sent with an HTTP Request to the Graph API using the existing n8n "WhatsApp account" credential (the WhatsApp node cannot send buttons). **Not yet verified against live Meta** — check the first real flow message.

### Property photos
`search_properties` returns `image_url`. The agent ends recommendations with `SHOW_PHOTOS: <ids>`; the workflow strips that line, validates the ids against the DB (org-scoped, status=available), and sends each listing's `image_url` as a WhatsApp image with a DB-built caption (title, locality, asking price, BHK, area). The model never supplies image links.

### One-time database step (required)
Run `supabase/migrations/20261120210000_property_images_and_demo_inventory.sql` in the Supabase SQL editor of the EstateFlow project. It adds `properties.image_url/images`, grants service_role access, and seeds 16 fictional Hyderabad listings with Unsplash stock photos (re-runnable; it replaces only rows whose description starts with "Demo listing (fictional)").

### Known limits
- Testing mode: follow-ups and dashboard replies do not pre-check the 24h window; WhatsApp rejects out-of-window free text and the error is stored (follow-up `last_error` / dashboard toast). Message the test number first to open a window.
- Visit requests are stored as `requested`; no slot/availability engine yet (M8).
- Digest is saved to `activities`; WhatsApp delivery to the owner only if `OWNER_WA_ID` is set and the owner messaged within 24h.
- Listings have no sale/rent flag yet, so the Rent button path finds nothing until a `listing_type` column is added.
- Delivery-status updates are handled by the app webhook, not n8n.

### Staff dashboard
Code: `app/page.tsx` (shell), `components/dashboard/*` (one file per section), `app/api/crm/route.ts` + `lib/crm.ts` (server API, Supabase service role, never in the browser). Light/dark themes via CSS tokens in `app/globals.css`.

Sections: Overview (KPIs, conversation volume + pipeline charts, needs-attention list, activity feed), Chats (live tracker: search, filters, previews, delivery ticks, customer panel, AI vs team stats, take over / resume AI / reply), Pipeline (drag-and-drop, add lead), Contacts (opt-out switch), Properties (filters, add, edit, status), Site visits (grouped by day, confirm / cancel / done), Follow-ups (schedule / cancel / errors), Analytics, Settings.

Access requires a signed-in user whose email is in `DASHBOARD_ALLOWED_EMAILS`; needs `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` (and `WHATSAPP_ACCESS_TOKEN` for replies). Dev-only: the loopback mock user `seedy@sites.test` is accepted outside production builds. Verified locally against the live Supabase project with a headless browser (dark/light, desktop/mobile, drag-and-drop, modals); not deployed.

### Sequences, team and demo data (added)
- **Follow-up sequences** (`followup_sequences`): ordered steps, each with a delay counted from enrolment and a message (`{{name}}` = first name). Enrol from the Sequences page or a lead's drawer; optionally mark one sequence *auto-enroll* so leads that finish the WhatsApp questions join it (agent workflow nodes `Find Auto-Enroll Sequence` → `Build Enrollment` → `Enroll Step`). The scheduler skips/cancels a step when the customer replied >1h after enrolment, opted out, or the contact is a demo contact; moving a lead to Won/Lost cancels its pending steps.
- **Lead drawer** (click any lead): edit details, internal notes + activity timeline, assign to a team member, enrol in a sequence, open chat, delete. **Export CSV** for leads, contacts, properties and single chats (`/api/crm/export`). **Team members** are managed in Settings.
- Requires migration `supabase/migrations/20261120230000_team_sequences_and_delete.sql` (applied).
- **Demo data:** `node scripts/seed-demo.mjs` (add `--reset` to rebuild). 14 fictional people with full chats, leads in every stage, visits, follow-ups, notes and activity. Demo contacts use invalid numbers (`91 0000…`) and `source = 'demo'`; nothing is ever sent to them.

### Branding and Site visits calendar
- The platform name, tagline and logo live in `components/dashboard/brand.tsx` (`BRAND` + `<Logo/>`); the favicon is `public/favicon.svg`. Current brand: **Nestora**. Internal names (n8n workflows, repo folders) still say EstateFlow.
- **Site visits** is a calendar (month / week / list) with a day agenda, visit detail popup (confirm, mark done, reschedule, cancel, open lead) and *Schedule visit* (staff booking; start on the hour 08:00–19:00 IST; double-booking is rejected by the database). Demo visits skip Sundays.


## Moved to self-hosted n8n (https://n8n-uwfl.srv2012265.hstgr.cloud)

Workflows were recreated on the new instance (same node graphs). After the move you must:
1. Create credentials: **Supabase** (`supabaseApi`: project URL + service-role key), **WhatsApp API** (access token + business account id), **WhatsApp Trigger OAuth** (Meta app id/secret), **OpenAI** (API key; the n8n Gateway credits do not exist on self-hosted).
2. Open each workflow, assign the credentials to the red nodes, set **Settings → Error workflow = EstateFlow — Error Alert** on the Agent, Scheduler and Digest (and timezone Asia/Kolkata on the Digest).
3. Publish: Agent, Dashboard Send, Daily Digest, Follow-up Scheduler, Error Alert, Visit Slots Tool.
4. Point the Meta WhatsApp webhook at the new instance and set `N8N_BASE_URL` in the app (done in `.env.local`).
