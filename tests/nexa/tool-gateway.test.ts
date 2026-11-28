import {
  isSupportedApprovedTool,
  toolNeedsApproval,
} from '@/lib/ai-workforce/tool-gateway';

describe('Nexa tool safety', () => {
  test('sensitive CRM writes require approval', () => {
    expect(toolNeedsApproval('crm_create_company')).toBe(true);
    expect(toolNeedsApproval('crm_create_contact')).toBe(true);
  });
  test('read tools do not require approval', () => {
    expect(toolNeedsApproval('knowledge_search')).toBe(false);
  });

  test('allows only implemented sensitive tools after approval', () => {
    expect(isSupportedApprovedTool('crm_create_company')).toBe(true);
    expect(isSupportedApprovedTool('crm_update_company')).toBe(false);
    expect(isSupportedApprovedTool('knowledge_search')).toBe(false);
  });
});
