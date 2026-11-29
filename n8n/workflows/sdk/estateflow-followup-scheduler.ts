import { workflow, node, trigger, ifElse, expr } from '@n8n/workflow-sdk';

const ORG = 'a14997e9-f623-40ca-85fa-8bf8437218ec';
const REF = 'wukxbcqphpoopvqdmvxq';
const sbCred = { supabaseOAuth2Api: { id: 'HjfZnlUZKNH49TGY', name: 'Supabase account' } };
const waCred = { whatsAppApi: { id: 'z46DtWVfkNHPFxiL', name: 'WhatsApp account' } };

const schedule = trigger({
  type: 'n8n-nodes-base.scheduleTrigger', version: 1.3,
  config: { name: 'Every 5 Minutes', parameters: { rule: { interval: [{ field: 'minutes', minutesInterval: 5 }] } } },
  output: [{}]
});

const getDue = node({
  type: 'n8n-nodes-base.supabase', version: 1,
  config: { name: 'Get Due Follow-ups', parameters: { authentication: 'oAuth2', operation: 'getAll', projectRef: REF, tableId: 'followups', limit: 20, orderBy: 'due_at.asc', matchType: 'allFilters', filters: { conditions: [
    { keyName: 'organization_id', condition: 'eq', keyValue: ORG },
    { keyName: 'status', condition: 'eq', keyValue: 'pending' },
    { keyName: 'due_at', condition: 'lte', keyValue: expr('{{ $now.toUTC().toISO() }}') } ] } }, credentials: sbCred },
  output: [{ id: 'f1', contact_id: 'c1', attempts: 0 }]
});

const claim = node({
  type: 'n8n-nodes-base.supabase', version: 1,
  config: { name: 'Claim Follow-up', parameters: { authentication: 'oAuth2', operation: 'update', projectRef: REF, tableId: 'followups', matchType: 'allFilters', filters: { conditions: [
    { keyName: 'id', condition: 'eq', keyValue: expr('{{ $json.id }}') },
    { keyName: 'status', condition: 'eq', keyValue: 'pending' } ] }, fieldsUi: { fieldValues: [
    { fieldId: 'status', fieldValue: 'processing' },
    { fieldId: 'attempts', fieldValue: expr('{{ ($json.attempts || 0) + 1 }}') } ] } }, credentials: sbCred },
  output: [{ id: 'f1', contact_id: 'c1', status: 'processing' }]
});

const getContact = node({
  type: 'n8n-nodes-base.supabase', version: 1,
  config: { name: 'Get Contact', parameters: { authentication: 'oAuth2', operation: 'getAll', projectRef: REF, tableId: 'contacts', limit: 1, matchType: 'allFilters', filters: { conditions: [
    { keyName: 'id', condition: 'eq', keyValue: expr('{{ $json.contact_id }}') },
    { keyName: 'organization_id', condition: 'eq', keyValue: ORG } ] } }, credentials: sbCred },
  output: [{ id: 'c1', wa_id: '919999900001', full_name: 'Test', do_not_contact: false }]
});

const latestInbound = node({
  type: 'n8n-nodes-base.supabase', version: 1,
  config: { alwaysOutputData: true, name: 'Latest Inbound Message', parameters: { authentication: 'oAuth2', operation: 'getAll', projectRef: REF, tableId: 'messages', limit: 1, orderBy: 'created_at.desc', matchType: 'allFilters', filters: { conditions: [
    { keyName: 'organization_id', condition: 'eq', keyValue: ORG },
    { keyName: 'contact_id', condition: 'eq', keyValue: expr('{{ $json.id }}') },
    { keyName: 'direction', condition: 'eq', keyValue: 'inbound' } ] } }, credentials: sbCred },
  output: [{ created_at: '2026-11-20T10:00:00Z' }]
});

const decide = node({
  type: 'n8n-nodes-base.code', version: 2,
  config: { name: 'Check Eligibility', parameters: { jsCode: `const fu = $('Claim Follow-up').item.json;
const contact = $('Get Contact').item.json;
const last = $input.item.json;
let skip = null;
if (!contact.id) skip = 'contact_missing';
else if (contact.do_not_contact || contact.consent_status === 'opted_out') skip = 'opted_out';
// Testing mode: no 24h-window pre-check; WhatsApp rejects out-of-window free text and the error is stored on the follow-up.
const name = (contact.full_name || '').split(' ')[0];
return { json: {
  followup_id: fu.id, organization_id: fu.organization_id, wa_id: contact.wa_id, skip_reason: skip, eligible: !skip,
  text: 'Hi' + (name ? ' ' + name : '') + ', just following up on your property enquiry. Let us know if you would like to continue or arrange a site visit.'
} };` } },
  output: [{ followup_id: 'f1', wa_id: '919999900001', eligible: true, skip_reason: null, text: 'Hi' }]
});

const eligible = ifElse({ version: 2.2, config: { name: 'Eligible?', parameters: { conditions: { options: { caseSensitive: true, leftValue: '', typeValidation: 'strict' }, conditions: [{ leftValue: expr('{{ $json.eligible }}'), operator: { type: 'boolean', operation: 'true', singleValue: true } }], combinator: 'and' } } } });

const send = node({
  type: 'n8n-nodes-base.whatsApp', version: 1.1,
  config: { onError: 'continueErrorOutput', name: 'Send Follow-up', parameters: { operation: 'send', phoneNumberId: '1384122808127916', recipientPhoneNumber: expr('{{ $json.wa_id }}'), textBody: expr('{{ $json.text }}'), additionalFields: {} }, credentials: waCred },
  output: [{ messages: [{ id: 'wamid.f1' }] }]
});

const complete = node({
  type: 'n8n-nodes-base.supabase', version: 1,
  config: { name: 'Mark Completed', parameters: { authentication: 'oAuth2', operation: 'update', projectRef: REF, tableId: 'followups', matchType: 'allFilters', filters: { conditions: [
    { keyName: 'id', condition: 'eq', keyValue: expr("{{ $('Check Eligibility').item.json.followup_id }}") } ] }, fieldsUi: { fieldValues: [
    { fieldId: 'status', fieldValue: 'completed' },
    { fieldId: 'completed_at', fieldValue: expr('{{ $now.toUTC().toISO() }}') } ] } }, credentials: sbCred },
  output: [{ id: 'f1' }]
});

const markFailed = node({
  type: 'n8n-nodes-base.supabase', version: 1,
  config: { name: 'Mark Failed', parameters: { authentication: 'oAuth2', operation: 'update', projectRef: REF, tableId: 'followups', matchType: 'allFilters', filters: { conditions: [
    { keyName: 'id', condition: 'eq', keyValue: expr("{{ $('Check Eligibility').item.json.followup_id }}") } ] }, fieldsUi: { fieldValues: [
    { fieldId: 'status', fieldValue: 'failed' },
    { fieldId: 'last_error', fieldValue: expr("{{ ($json.error && ($json.error.message || $json.error.description) ? String($json.error.message || $json.error.description) : 'whatsapp_send_failed').slice(0, 250) }}") } ] } }, credentials: sbCred },
  output: [{ id: 'f1' }]
});

const skipFollowup = node({
  type: 'n8n-nodes-base.supabase', version: 1,
  config: { name: 'Mark Skipped', parameters: { authentication: 'oAuth2', operation: 'update', projectRef: REF, tableId: 'followups', matchType: 'allFilters', filters: { conditions: [
    { keyName: 'id', condition: 'eq', keyValue: expr('{{ $json.followup_id }}') } ] }, fieldsUi: { fieldValues: [
    { fieldId: 'status', fieldValue: 'cancelled' },
    { fieldId: 'last_error', fieldValue: expr('{{ $json.skip_reason }}') } ] } }, credentials: sbCred },
  output: [{ id: 'f1' }]
});

export default workflow('estateflow-followups', 'EstateFlow — Follow-up Scheduler')
  .add(schedule).to(getDue).to(claim).to(getContact).to(latestInbound).to(decide).to(eligible
    .onTrue(send.to(complete).onError(markFailed))
    .onFalse(skipFollowup));
