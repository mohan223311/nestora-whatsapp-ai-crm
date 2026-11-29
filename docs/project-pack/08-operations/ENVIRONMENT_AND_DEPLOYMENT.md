# Environment and Deployment Checklist

## Local development
- Node.js LTS and package manager pinned.
- Supabase local CLI or dedicated development project.
- n8n local/dev instance with HTTPS tunnel only for temporary webhook testing.
- Meta developer app and test WhatsApp number.
- Separate OpenAI development key with usage limits.
- Seeded fictional organization and data.

## Staging
- Separate Supabase project and n8n instance/credentials.
- Verified staging webhook URL.
- Meta test configuration where possible.
- Test template names and approved statuses recorded.
- Error notifications enabled.
- Database backups and migration process verified.

## Production
- HTTPS custom domain.
- Production Meta app/number and approved templates.
- Long-lived/system-user access token managed securely and rotated.
- Supabase backups, point-in-time recovery where available.
- n8n persistent storage, encryption key, backups and execution retention.
- Monitoring for webhook failures, message failures, scheduler lag and AI errors.
- Rate limits and abuse protection.
- Privacy notice, consent process, opt-out handling and retention policy.
- Restore drill and incident response contact.

## Release checklist
- [ ] All migrations applied to staging.
- [ ] RLS tests pass.
- [ ] Meta webhook signature verified.
- [ ] Duplicate event test passes.
- [ ] Template and service-window checks verified against current policy.
- [ ] Human handoff test passes.
- [ ] Follow-up idempotency test passes.
- [ ] Appointment conflict test passes.
- [ ] Secrets absent from client bundle and Git history.
- [ ] Logs redact tokens and unnecessary PII.
- [ ] Backup/restore process tested.
