import { workflow, node, trigger, ifElse, expr } from '@n8n/workflow-sdk';

const waCred = { whatsAppApi: { id: 'z46DtWVfkNHPFxiL', name: 'WhatsApp account' } };

const hook = trigger({
  type: 'n8n-nodes-base.webhook', version: 2,
  config: { name: 'Dashboard Send Webhook', parameters: { httpMethod: 'POST', path: 'estateflow-dashboard-send', responseMode: 'responseNode', options: {} } },
  output: [{ headers: {}, body: { to: '919999900001', text: 'hi' } }]
});

const check = node({
  type: 'n8n-nodes-base.code', version: 2,
  config: { name: 'Check Request', parameters: { jsCode: `const SECRET = '<N8N_WEBHOOK_SHARED_SECRET>';
const h = $json.headers || {};
if (h['x-estateflow-secret'] !== SECRET) return [{ json: { ok: false, status: 401, error: 'unauthorized' } }];
const b = $json.body || {};
const to = String(b.to || '').replace(/\\D/g, '');
const text = String(b.text || '').trim();
if (to.length < 8 || to.length > 15 || !text || text.length > 1500) return [{ json: { ok: false, status: 400, error: 'invalid input' } }];
return [{ json: { ok: true, to, text } }];` } },
  output: [{ ok: true, to: '919999900001', text: 'hi' }]
});

const valid = ifElse({ version: 2.2, config: { name: 'Request OK?', parameters: { conditions: { options: { caseSensitive: true, leftValue: '', typeValidation: 'strict' }, conditions: [{ leftValue: expr('{{ $json.ok }}'), operator: { type: 'boolean', operation: 'true', singleValue: true } }], combinator: 'and' } } } });

const send = node({
  type: 'n8n-nodes-base.whatsApp', version: 1.1,
  config: { name: 'Send WhatsApp Text', onError: 'continueErrorOutput', parameters: { operation: 'send', phoneNumberId: '1384122808127916', recipientPhoneNumber: expr('{{ $json.to }}'), textBody: expr('{{ $json.text }}'), additionalFields: {} }, credentials: waCred },
  output: [{ messages: [{ id: 'wamid.x' }] }]
});

const okReply = node({
  type: 'n8n-nodes-base.respondToWebhook', version: 1.4,
  config: { name: 'Respond Success', parameters: { respondWith: 'json', responseBody: expr('{{ JSON.stringify({ ok: true, messageId: $json.messages[0].id }) }}'), options: { responseCode: 200 } } },
  output: [{}]
});

const sendFailed = node({
  type: 'n8n-nodes-base.respondToWebhook', version: 1.4,
  config: { name: 'Respond Send Failed', parameters: { respondWith: 'json', responseBody: expr("{{ JSON.stringify({ ok: false, error: String(($json.error && ($json.error.message || $json.error.description)) || 'WhatsApp send failed').slice(0, 300) }) }}"), options: { responseCode: 502 } } },
  output: [{}]
});

const rejected = node({
  type: 'n8n-nodes-base.respondToWebhook', version: 1.4,
  config: { name: 'Respond Rejected', parameters: { respondWith: 'json', responseBody: expr('{{ JSON.stringify({ ok: false, error: $json.error }) }}'), options: { responseCode: expr('{{ $json.status }}') } } },
  output: [{}]
});

export default workflow('estateflow-dashboard-send', 'EstateFlow — Dashboard Send')
  .add(hook).to(check).to(valid
    .onTrue(send.to(okReply).onError(sendFailed))
    .onFalse(rejected));
