import { workflow, node, trigger, expr } from '@n8n/workflow-sdk';

const ORG = 'a14997e9-f623-40ca-85fa-8bf8437218ec';
const REF = 'wukxbcqphpoopvqdmvxq';
const sbCred = { supabaseOAuth2Api: { id: 'HjfZnlUZKNH49TGY', name: 'Supabase account' } };

const errTrigger = trigger({
  type: 'n8n-nodes-base.errorTrigger', version: 1,
  config: { name: 'Error Trigger', parameters: {} },
  output: [{ workflow: { name: 'x' }, execution: { id: '1', lastNodeExecuted: 'n', error: { message: 'm' } } }]
});

const logError = node({
  type: 'n8n-nodes-base.supabase', version: 1,
  config: { name: 'Log Workflow Error', parameters: { authentication: 'oAuth2', projectRef: REF, tableId: 'activities', fieldsUi: { fieldValues: [
    { fieldId: 'organization_id', fieldValue: ORG },
    { fieldId: 'actor_type', fieldValue: 'system' },
    { fieldId: 'activity_type', fieldValue: 'workflow_error' },
    { fieldId: 'summary', fieldValue: expr("{{ ('Workflow \"' + $json.workflow.name + '\" failed at node \"' + ($json.execution.lastNodeExecuted || 'unknown') + '\": ' + ($json.execution.error?.message || 'unknown error')).slice(0, 400) }}") },
    { fieldId: 'metadata', fieldValue: expr('{{ JSON.stringify({ execution_id: $json.execution.id, workflow_id: $json.workflow.id }) }}') } ] } }, credentials: sbCred },
  output: [{ id: 'act1' }]
});

export default workflow('estateflow-errors', 'EstateFlow — Error Alert')
  .add(errTrigger).to(logError);
