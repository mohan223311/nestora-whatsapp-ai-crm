import { workflow, node, trigger, ifElse, expr } from '@n8n/workflow-sdk';

const ORG = 'a14997e9-f623-40ca-85fa-8bf8437218ec';
const REF = 'wukxbcqphpoopvqdmvxq';
const sbCred = { supabaseOAuth2Api: { id: 'HjfZnlUZKNH49TGY', name: 'Supabase account' } };
const waCred = { whatsAppApi: { id: 'z46DtWVfkNHPFxiL', name: 'WhatsApp account' } };

const daily = trigger({
  type: 'n8n-nodes-base.scheduleTrigger', version: 1.3,
  config: { name: 'Daily 9 AM', parameters: { rule: { interval: [{ field: 'cronExpression', expression: '0 9 * * *' }] } } },
  output: [{}]
});

const newLeads = node({
  type: 'n8n-nodes-base.supabase', version: 1,
  config: { alwaysOutputData: true, executeOnce: true, name: 'Get New Leads', parameters: { authentication: 'oAuth2', operation: 'getAll', projectRef: REF, tableId: 'leads', limit: 200, matchType: 'allFilters', filters: { conditions: [
    { keyName: 'organization_id', condition: 'eq', keyValue: ORG },
    { keyName: 'created_at', condition: 'gte', keyValue: expr('{{ $now.minus({ hours: 24 }).toUTC().toISO() }}') } ] } }, credentials: sbCred },
  output: [{ id: 'l1', stage: 'new' }]
});

const visits = node({
  type: 'n8n-nodes-base.supabase', version: 1,
  config: { alwaysOutputData: true, executeOnce: true, name: 'Get Requested Visits', parameters: { authentication: 'oAuth2', operation: 'getAll', projectRef: REF, tableId: 'appointments', limit: 200, matchType: 'allFilters', filters: { conditions: [
    { keyName: 'organization_id', condition: 'eq', keyValue: ORG },
    { keyName: 'status', condition: 'eq', keyValue: 'requested' } ] } }, credentials: sbCred },
  output: [{ id: 'a1' }]
});

const followups = node({
  type: 'n8n-nodes-base.supabase', version: 1,
  config: { alwaysOutputData: true, executeOnce: true, name: 'Get Pending Follow-ups', parameters: { authentication: 'oAuth2', operation: 'getAll', projectRef: REF, tableId: 'followups', limit: 200, matchType: 'allFilters', filters: { conditions: [
    { keyName: 'organization_id', condition: 'eq', keyValue: ORG },
    { keyName: 'status', condition: 'eq', keyValue: 'pending' } ] } }, credentials: sbCred },
  output: [{ id: 'f1' }]
});

const handoffs = node({
  type: 'n8n-nodes-base.supabase', version: 1,
  config: { alwaysOutputData: true, executeOnce: true, name: 'Get Waiting Handoffs', parameters: { authentication: 'oAuth2', operation: 'getAll', projectRef: REF, tableId: 'conversations', limit: 200, matchType: 'allFilters', filters: { conditions: [
    { keyName: 'organization_id', condition: 'eq', keyValue: ORG },
    { keyName: 'ai_mode', condition: 'eq', keyValue: 'human' },
    { keyName: 'status', condition: 'eq', keyValue: 'pending' } ] } }, credentials: sbCred },
  output: [{ id: 'v1' }]
});

const build = node({
  type: 'n8n-nodes-base.code', version: 2,
  config: { name: 'Build Digest', parameters: { jsCode: `// Set OWNER_WA_ID (digits only, e.g. 919876543210) to also receive the digest on WhatsApp.
// WhatsApp only delivers free-form text if the owner messaged this number in the last 24h.
const OWNER_WA_ID = '';
const count = (name) => $(name).all().filter(i => i.json && i.json.id).length;
const leads = count('Get New Leads');
const visits = count('Get Requested Visits');
const fups = count('Get Pending Follow-ups');
const waiting = count('Get Waiting Handoffs');
const summary = 'Daily digest: ' + leads + ' new lead(s) in 24h, ' + visits + ' visit request(s) awaiting confirmation, ' + fups + ' pending follow-up(s), ' + waiting + ' conversation(s) waiting for a human.';
return [{ json: { summary, owner_wa_id: OWNER_WA_ID, leads, visits, fups, waiting } }];` } },
  output: [{ summary: 'Daily digest', owner_wa_id: '' }]
});

const saveDigest = node({
  type: 'n8n-nodes-base.supabase', version: 1,
  config: { name: 'Save Digest', parameters: { authentication: 'oAuth2', projectRef: REF, tableId: 'activities', fieldsUi: { fieldValues: [
    { fieldId: 'organization_id', fieldValue: ORG },
    { fieldId: 'actor_type', fieldValue: 'system' },
    { fieldId: 'activity_type', fieldValue: 'daily_digest' },
    { fieldId: 'summary', fieldValue: expr("{{ $('Build Digest').first().json.summary }}") } ] } }, credentials: sbCred },
  output: [{ id: 'act1' }]
});

const hasOwner = ifElse({ version: 2.2, config: { name: 'Owner Configured?', parameters: { conditions: { options: { caseSensitive: true, leftValue: '', typeValidation: 'strict' }, conditions: [{ leftValue: expr("{{ $('Build Digest').first().json.owner_wa_id }}"), operator: { type: 'string', operation: 'notEmpty', singleValue: true } }], combinator: 'and' } } } });

const sendOwner = node({
  type: 'n8n-nodes-base.whatsApp', version: 1.1,
  config: { onError: 'continueRegularOutput', name: 'Send Digest to Owner', parameters: { operation: 'send', phoneNumberId: '1384122808127916', recipientPhoneNumber: expr("{{ $('Build Digest').first().json.owner_wa_id }}"), textBody: expr("{{ $('Build Digest').first().json.summary }}"), additionalFields: {} }, credentials: waCred },
  output: [{ messages: [{ id: 'w' }] }]
});

export default workflow('estateflow-digest', 'EstateFlow — Daily Digest')
  .add(daily).to(newLeads).to(visits).to(followups).to(handoffs).to(build).to(saveDigest).to(hasOwner.onTrue(sendOwner));
