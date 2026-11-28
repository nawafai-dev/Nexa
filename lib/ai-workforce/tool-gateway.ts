import { ApiError } from '@/lib/errors';
import type { Prisma } from '@prisma/client';
import { withTenant } from './tenant';

const SENSITIVE_TOOLS = new Set([
  'crm_create_company',
  'crm_update_company',
  'crm_create_contact',
  'crm_update_contact',
  'crm_create_lead',
  'crm_update_lead',
  'crm_create_deal',
  'crm_update_deal',
]);

const SUPPORTED_APPROVED_TOOLS = new Set([
  'crm_create_company',
  'crm_create_contact',
  'crm_create_deal',
]);

export type ToolContext = {
  teamId: string;
  employeeId: string;
  actorId?: string | null;
  taskId?: string | null;
};

export function toolNeedsApproval(toolName: string) {
  return SENSITIVE_TOOLS.has(toolName);
}

export function isSupportedApprovedTool(toolName: string) {
  return SUPPORTED_APPROVED_TOOLS.has(toolName);
}

async function getEmployee(tx: Prisma.TransactionClient, ctx: ToolContext) {
  const employee = await tx.digitalEmployee.findFirst({
    where: { id: ctx.employeeId, teamId: ctx.teamId },
    include: { tools: true, permissions: true },
  });
  if (!employee) throw new ApiError(404, 'Employee not found');
  return employee;
}

export async function assertToolAllowed(ctx: ToolContext, toolName: string) {
  return withTenant(ctx.teamId, async (tx) => {
    const employee = await getEmployee(tx, ctx);
    const enabled = employee.tools.some(
      (t) => t.toolName === toolName && t.enabled
    );
    if (!enabled)
      throw new ApiError(403, 'Tool is not enabled for this employee');
    const allowed = employee.permissions.some(
      (p) =>
        p.permission === '*' ||
        p.permission === toolName ||
        p.permission === `tool:${toolName}`
    );
    if (!allowed)
      throw new ApiError(403, 'Employee permission denied for this tool');
    return { requiresApproval: toolNeedsApproval(toolName) };
  });
}

export async function executeApprovedTool(
  ctx: ToolContext,
  toolName: string,
  input: Record<string, unknown>
) {
  if (!isSupportedApprovedTool(toolName)) {
    throw new ApiError(400, 'Unsupported approved tool');
  }
  await assertToolAllowed(ctx, toolName);
  return withTenant(ctx.teamId, async (tx) => {
    if (toolName === 'crm_create_company') {
      const name = String(input.name || '').trim();
      if (!name || name.length > 240)
        throw new ApiError(400, 'Company name is invalid');
      return tx.crmCompany.create({
        data: {
          teamId: ctx.teamId,
          name,
          website: input.website ? String(input.website).slice(0, 2048) : null,
          notes: input.notes ? String(input.notes).slice(0, 10000) : null,
        },
      });
    }
    if (toolName === 'crm_create_contact') {
      const name = String(input.name || '').trim();
      if (!name || name.length > 240)
        throw new ApiError(400, 'Contact name is invalid');
      const companyId = input.companyId ? String(input.companyId) : undefined;
      if (companyId) {
        const company = await tx.crmCompany.findFirst({
          where: { id: companyId, teamId: ctx.teamId },
        });
        if (!company) throw new ApiError(404, 'Company not found');
      }
      return tx.crmContact.create({
        data: {
          teamId: ctx.teamId,
          name,
          companyId,
          email: input.email ? String(input.email).slice(0, 320) : null,
          phone: input.phone ? String(input.phone).slice(0, 80) : null,
        },
      });
    }
    if (toolName === 'crm_create_deal') {
      const name = String(input.name || '').trim();
      if (!name || name.length > 240)
        throw new ApiError(400, 'Deal name is invalid');
      const companyId = input.companyId ? String(input.companyId) : undefined;
      if (companyId) {
        const company = await tx.crmCompany.findFirst({
          where: { id: companyId, teamId: ctx.teamId },
        });
        if (!company) throw new ApiError(404, 'Company not found');
      }
      return tx.crmDeal.create({
        data: {
          teamId: ctx.teamId,
          name,
          companyId,
          stage: input.stage ? String(input.stage).slice(0, 80) : 'OPEN',
        },
      });
    }
    throw new ApiError(400, `Unsupported tool: ${toolName}`);
  });
}
