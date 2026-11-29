import { workflow, node, trigger, expr } from '@n8n/workflow-sdk';

const ORG = 'a14997e9-f623-40ca-85fa-8bf8437218ec';
const REF = 'wukxbcqphpoopvqdmvxq';
const sbCred = { supabaseOAuth2Api: { id: 'HjfZnlUZKNH49TGY', name: 'Supabase account' } };

const start = trigger({
  type: 'n8n-nodes-base.executeWorkflowTrigger', version: 1.3,
  config: { name: 'Visit Slots Trigger', parameters: { inputSource: 'workflowInputs', workflowInputs: { values: [{ name: 'date', type: 'string' }] } } },
  output: [{ date: '2026-11-23' }]
});

const booked = node({
  type: 'n8n-nodes-base.supabase', version: 1,
  config: { name: 'Get Booked Visits', alwaysOutputData: true, parameters: { authentication: 'oAuth2', operation: 'getAll', projectRef: REF, tableId: 'appointments', limit: 100, matchType: 'allFilters', filters: { conditions: [
    { keyName: 'organization_id', condition: 'eq', keyValue: ORG },
    { keyName: 'starts_at', condition: 'gte', keyValue: expr("{{ String($json.date).slice(0, 10) + 'T00:00:00+05:30' }}") },
    { keyName: 'starts_at', condition: 'lte', keyValue: expr("{{ String($json.date).slice(0, 10) + 'T23:59:59+05:30' }}") } ] } }, credentials: sbCred },
  output: [{ id: 'a1', status: 'requested', starts_at: '2026-11-23T05:00:00+00:00' }]
});

const compute = node({
  type: 'n8n-nodes-base.code', version: 2,
  config: { name: 'Compute Free Slots', parameters: { jsCode: `// Business hours: Mon-Sat, 10:00-17:00 start times, 1-hour visits, Asia/Kolkata (+05:30).
const date = String($('Visit Slots Trigger').first().json.date || '').slice(0, 10);
if (!/^\\d{4}-\\d{2}-\\d{2}$/.test(date)) return [{ json: { error: 'date must be formatted YYYY-MM-DD', slots: [] } }];
const booked = new Set($input.all().map(i => i.json).filter(r => r.id && ['requested', 'confirmed'].includes(r.status)).map(r => new Date(r.starts_at).getTime()));
const dow = new Date(date + 'T12:00:00+05:30').getUTCDay();
if (dow === 0) return [{ json: { date, timezone: 'Asia/Kolkata', slots: [], note: 'Closed on Sundays. Offer another day.' } }];
const earliest = Date.now() + 2 * 3600 * 1000;
const slots = [];
for (let h = 10; h <= 17; h++) {
  const hh = String(h).padStart(2, '0');
  const iso = date + 'T' + hh + ':00:00+05:30';
  const t = new Date(iso).getTime();
  if (t < earliest || booked.has(t)) continue;
  slots.push({ starts_at: iso, label: hh + ':00 IST' });
}
return [{ json: { date, timezone: 'Asia/Kolkata', slots, note: slots.length ? 'Offer only these slots.' : 'No free slots that day. Offer another day.' } }];` } },
  output: [{ date: '2026-11-23', slots: [] }]
});

export default workflow('estateflow-visit-slots', 'EstateFlow — Visit Slots Tool')
  .add(start).to(booked).to(compute);
