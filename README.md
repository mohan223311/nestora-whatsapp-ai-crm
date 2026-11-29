# Nestora — WhatsApp AI Real-Estate Assistant

Customers message your WhatsApp number. An AI assistant answers them, shows properties with photos and books site visits. Your team watches and manages everything on a simple dashboard.

---

## Setup (step by step)

You will need: a computer with **Node.js** installed (download from nodejs.org, version 22 or newer) and free accounts on **GitHub, Supabase, n8n, OpenAI and Meta (WhatsApp)**.

### Step 1 — Download the project
Open a terminal and run:
```
git clone https://github.com/mohan223311/nestora-whatsapp-ai-crm.git
cd nestora-whatsapp-ai-crm
npm install
```

### Step 2 — Add your API keys
1. In the project folder, find the file named **`.env.example`**.
2. Make a copy of it and name the copy **`.env.local`**.
3. Open `.env.local` and paste your own value after each `=` sign:

| Line in the file | Where to get it |
| --- | --- |
| `SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_URL` | Supabase → Project Settings → API → *Project URL* |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Supabase → Project Settings → API → *anon / publishable key* |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase → Project Settings → API → *service_role key* (keep secret) |
| `WHATSAPP_ACCESS_TOKEN` | Meta for Developers → your app → WhatsApp → API Setup (use a *permanent* token) |
| `WHATSAPP_PHONE_NUMBER_ID` | Same page, under your test or business number |
| `WHATSAPP_BUSINESS_ACCOUNT_ID` | Same page, "WhatsApp Business Account ID" |
| `META_APP_SECRET` | Meta for Developers → App settings → Basic → *App secret* |
| `META_VERIFY_TOKEN` | Any word you make up (you will reuse it in Step 5) |
| `N8N_BASE_URL` | **Your n8n workflow URL**, for example `https://your-name.app.n8n.cloud` (no slash at the end) |
| `N8N_WEBHOOK_SHARED_SECRET` | Any long random password you make up (you will reuse it in Step 4) |
| `DASHBOARD_ALLOWED_EMAILS` | Email addresses of people allowed to open the dashboard, separated by commas |

> Never share or upload `.env.local`. It holds your private keys and is already excluded from GitHub.

### Step 3 — Create the database (Supabase)
1. Open your Supabase project → **SQL Editor**.
2. Open each file inside the folder **`supabase/migrations/`**, one by one **in name order** (the numbers at the start of the names go from small to big).
3. Paste the file's contents into the SQL Editor and click **Run**. Repeat for every file.

This creates all the tables and also adds sample properties with photos.

### Step 4 — Set up the AI workflows (n8n)
The ready-made workflows are the six `.json` files in the folder **`n8n/workflows/`**.

1. In n8n, click **Credentials → Add** and create four: **Supabase**, **WhatsApp**, **WhatsApp Trigger** and **OpenAI** (use the same keys as in Step 2).
2. Import the workflows **in this order**: in n8n click **Workflows → Add workflow → ⋯ menu → Import from file**, and pick each file:
   1. `6-visit-slots-tool.json`
   2. `5-error-alert.json`
   3. `1-ai-whatsapp-agent.json`
   4. `2-followup-scheduler.json`
   5. `3-dashboard-send.json`
   6. `4-daily-digest.json`
3. In each imported workflow, click every node showing a red warning and choose your credential from the drop-down.
4. In **AI WhatsApp Agent**, click the **get_visit_slots** box and choose the *Visit Slots Tool* workflow. In the Agent, Follow-up Scheduler and Daily Digest, open **Settings** (⋯ menu) and set **Error workflow** to *Error Alert*.
5. In **Dashboard Send**, open the box named **Check Request** and replace `CHANGE_ME_SAME_AS_N8N_WEBHOOK_SHARED_SECRET` with the password you chose for `N8N_WEBHOOK_SHARED_SECRET`.
6. Switch every workflow to **Published / Active**.
7. Copy your n8n address (everything before `/workflow/...` in your browser bar) into `N8N_BASE_URL` in `.env.local`.

### Step 5 — Connect WhatsApp to n8n
1. In n8n, open the workflow **AI WhatsApp Agent** and click the **WhatsApp Trigger** box. Copy the **Production URL** it shows.
2. In Meta for Developers → your app → **WhatsApp → Configuration**, paste that URL as the **Callback URL**, enter your `META_VERIFY_TOKEN` as the verify token, and tick **messages**.

### Step 6 — Start the dashboard
```
npm run dev
```
Open **http://localhost:5173** in your browser and sign in through `http://localhost:5173/signin-with-chatgpt?return_to=/`.

Want sample customers so the dashboard doesn't look empty? Run once:
```
node scripts/seed-demo.mjs
```
(They are fictional and can never receive real messages.)

### Step 7 — Test it
1. From your phone, send **"Hi"** to your WhatsApp number. The assistant should reply with buttons.
2. Open the **Chats** page on the dashboard to see the conversation. You can type a reply or attach a photo.

**Good to know:** WhatsApp only lets you send free-typed messages and photos within 24 hours after the customer last wrote to you.

**Stuck?** Check that every key in `.env.local` is filled in, every n8n workflow is Active, and that you restarted `npm run dev` after editing `.env.local`.

---

## Platform notes (vinext starter)

A clean full-stack starter running on [vinext](https://github.com/cloudflare/vinext), with optional Cloudflare D1 and Drizzle support.

## Prerequisites

- Node.js `>=22.13.0`
- Portable: Windows, macOS, or Linux; no Bash required
- Managed Linux: managed Linux runtime with Bash, `flock`, `curl`, `sha256sum`, and GNU `timeout`
- Git and `tar` (including Windows `tar.exe`) are required for publishing; portable publication does not require Bash

## Sites Lifecycle

The Sites initializer copies the shared starter and selects managed-linux only when `SITES_MANAGED_LINUX_CONTAINER=1`; otherwise it selects portable. It saves the selection only in ignored `.sites-runtime/execution-profile.json`. Both profiles copy/configure first, then use the plugin's separate `install-dependencies.mjs` step to measure installation independently. Edit source under `app/` and follow the Sites skill for installation, preview, builds, and publishing.

Run `node <plugin-root>/scripts/configure-execution-profile.mjs` only when the profile is unknown for the current checkout and environment. Profile changes do not alter tracked source or require reinstalling otherwise-valid dependencies; restart an existing preview to use the new selection. Do not commit or upload `.sites-runtime/`.

This starter does not use `wrangler.jsonc`.

Publish archives outside the source checkout or under its ignored `outputs/` directory. Local `.env*`, `.dev.vars*`, TypeScript build state, and tool runtime directories are ignored; keep the hosting manifest, migrations, and authored scripts in source control.

`install:ci` runs `npm ci` once against the shared lockfile, disables parent-workspace discovery, and includes required dev/optional dependencies despite production/omit settings. Sharp defaults to prebuilt binaries unless explicitly configured otherwise. Do not overlap installers.

- **Portable:** Preserve host HOME, npm cache, registry, proxy, temporary paths, retry/concurrency settings, and lifecycle-script policy. Use `--prefer-offline --no-audit --no-fund`.
- **Managed Linux:** Use the existing project-local HOME/cache/tmp setup and Linux install lock, tarball preflight, and timeout. Restore the image-seeded npm cache only when its lockfile hash matches; retain network fallback. Builds keep their existing timeout. These helpers are not invoked by the portable profile.

`scripts/sites-env.mjs` preserves the caller's HOME, npm cache, proxy, XDG, and temporary-directory configuration while defaulting Wrangler and Miniflare state to the checkout. If npm reports an unwritable cache, select a writable path with `npm_config_cache` for that install. The `dev` and `start` scripts also keep Wrangler logs inside the checkout. Generated `.sites-runtime/` and `.wrangler/` directories are disposable and ignored by Git.

On portable, `npm run dev` uses `vinext dev` with HMR, starting at port 5173. Vinext records the running server in ignored `.vinext/` state, rejects an ordinary duplicate launch, and recovers stale state after a stopped process; exactly simultaneous starts can race. Pass `--port <port>` or `--hostname <host>` after `npm run dev --` when needed; keep portable previews on loopback.

For managed Linux browser QA, follow the Sites skill's managed preview reference. The daemon runs the project's Vite dev script with `--host 0.0.0.0 --port 4173 --strictPort`; use the CLI's returned URL. The ignored local profile survives the daemon's cleared environment.

The portable profile simulates ChatGPT sign-in only for loopback development requests. Visit `/signin-with-chatgpt?return_to=/` to sign in as `local_seedy` (`seedy@sites.test`, display name `Seedy`) and `/signout-with-chatgpt?return_to=/` to sign out. The development cookie preserves that identity across server restarts. Mock auth is disabled in the managed-linux profile and is not included in production builds; hosted authentication remains dispatch-owned.

The Worker uses `vinext/server/fetch-handler`, including Vinext's config-aware image handling. After building, `npm start` runs that Worker locally through Wrangler on `127.0.0.1`, sharing `.wrangler/state` with dev preview and local D1 migrations; it does not deploy the site or simulate sign-in. Use the URL printed by the server. Pass `npm start -- --port <port>` to select a different built-preview port.

Local previews use Miniflare's placeholder `Request.cf` metadata without a network lookup. Set `CLOUDFLARE_CF_FETCH_ENABLED=true` to opt into fetching preview metadata; this setting does not change hosted request metadata.

Local tool usage metrics are disabled by default. Set `WRANGLER_SEND_METRICS=true` to opt in.

## Included Shape

- edit site code under `app/`
- `app/chatgpt-auth.ts` provides optional dispatch-owned ChatGPT sign-in helpers
- `.openai/hosting.json` declares optional Sites D1 and R2 bindings
- `vite.config.ts` simulates declared bindings for local development
- `worker/index.ts` is the production Worker entrypoint and preserves request-scoped connector bindings
- `scripts/vite/` contains the maintained Vite integrations and the vendored Sites plugin license
- `scripts/connector-preview/` contains the local connector preview Worker and session helpers
- the remaining `scripts/` files select execution profiles and run installation, development, and builds; the plugin's helpers orchestrate the Sites lifecycle
- `dist/` contains generated deployment output; `.vinext/`, `.wrangler/`, and `.sites-runtime/` contain ignored local tool state
- `db/index.ts` reads the D1 binding from the Cloudflare Worker environment
- `db/schema.ts` starts intentionally empty
- `@cloudflare/workers-types` provides Worker types; `cloudflare-env.d.ts` declares optional `DB`/`BUCKET` bindings—update these declarations if binding names change
- `examples/d1/` contains an optional D1 example surface
- `drizzle.config.ts` supports local migration generation when needed

## Workspace Auth Headers

Signed-in visitors receive both `oai-authenticated-user-id` and `oai-authenticated-user-email`. Private Sites require every visitor to sign in; public Sites may also have anonymous visitors, for whom neither header is present.

The user ID is stable for the same user on the same Site and different across Sites. Use it as the durable user key; use email and name for display or contact purposes.

SIWC-authenticated workspace sites may also receive `oai-authenticated-user-full-name` when the user's SIWC profile has a non-empty `name` claim. The full-name value is percent-encoded UTF-8 and is accompanied by `oai-authenticated-user-full-name-encoding: percent-encoded-utf-8`.

Treat the full name as optional and fall back to email when it is absent:

```tsx
import { headers } from "next/headers";

export default async function Home() {
  const requestHeaders = await headers();
  const userId = requestHeaders.get("oai-authenticated-user-id");
  const email = requestHeaders.get("oai-authenticated-user-email");
  const encodedFullName = requestHeaders.get("oai-authenticated-user-full-name");
  const fullName =
    encodedFullName &&
    requestHeaders.get("oai-authenticated-user-full-name-encoding") ===
      "percent-encoded-utf-8"
      ? decodeURIComponent(encodedFullName)
      : null;

  const displayName = fullName ?? email;
  // ...
}
```

## Optional Dispatch-Owned ChatGPT Sign-In

Import the ready-to-use helpers from `app/chatgpt-auth.ts` when the site needs optional or required ChatGPT sign-in:

- Use `getChatGPTUser()` for optional signed-in UI.
- Use the returned `userId` as the stable user key for user-owned records; do not use email as a durable identifier.
- Use `requireChatGPTUser(returnTo)` for server-rendered pages that should send anonymous visitors through Sign in with ChatGPT.
- In a Server Component, start sign-in with `<a href={chatGPTSignInPath(returnTo)} target="_top">`. The auth helper module is server-only; do not import it into a Client Component.
- Do not use `fetch`, XHR, a client-side router, or a framework link that can prefetch the sign-in route. SIWC must start as a top-level navigation.
- Never request the AuthAPI authorization endpoint directly. The dispatch-owned `/signin-with-chatgpt` route must start the SIWC flow.
- Use `chatGPTSignOutPath(returnTo)` for browser sign-out links or actions.
- Pass a same-origin relative `returnTo` path for the destination after sign-in or sign-out. The helper validates and safely encodes it.
- Mark protected pages with `export const dynamic = "force-dynamic"` because they depend on per-request identity headers.

Dispatch owns `/signin-with-chatgpt`, `/signout-with-chatgpt`, `/callback`, the OAuth cookies, and identity header injection. Do not implement app routes for those reserved paths. Routes that do not import and call the helper remain anonymous-compatible.

SIWC establishes identity only; it does not prove workspace membership. Use the Sites hosting platform's access policy controls for workspace-wide restrictions, or enforce explicit server-side membership or allowlist checks.

Use SIWC for account pages, user-specific dashboards, saved records, and write actions tied to the current ChatGPT user. Leave public content anonymous.

## Local D1 migrations

For a D1-backed local preview, generate SQL with `npm run db:generate`. Build once through the Sites skill's build entrypoint (or `npm run build` for standalone use) to generate `dist/server/wrangler.json`, rebuilding if bindings change. From the project root, apply each pending migration in order:

```sh
node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/state --file drizzle/0000_example.sql
```

Replace the filename with the pending migration and `DB` with your D1 binding name if different. Use `.wrangler/state`, not `.wrangler/state/v3`; Wrangler adds the versioned directories. Do not replay migrations already applied locally. This updates only the preview database; publishing applies production migrations separately.

## Diagnostic Commands

- `npm run install:ci`: perform the one locked dependency install
- `npm run dev`: start the Vite/Vinext development server
- `npm run build`: build the deployable Sites artifact
- `npm run start`: preview the built Worker locally with D1/R2 support
- `npm run db:generate`: generate Drizzle migrations after schema changes

When using the Sites plugin, follow its skill instructions for installation, builds, and publishing. These npm commands remain available for standalone use.

The portable build runs Vinext directly without a host `timeout` command. The managed-linux build uses `scripts/build-verified.sh` and its existing `SITES_BUILD_TIMEOUT` setting.

## Learn More

- [vinext Documentation](https://github.com/cloudflare/vinext)
- [Drizzle D1 Guide](https://orm.drizzle.team/docs/get-started/d1-new)
