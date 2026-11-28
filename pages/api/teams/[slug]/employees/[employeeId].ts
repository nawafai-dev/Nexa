import { sendApiError } from '@/lib/ai-workforce/api-error';
import { getCurrentUserWithTeam } from 'models/team';
import { throwIfNotAllowed } from 'models/user';
import type { NextApiRequest, NextApiResponse } from 'next';
import { withTenant } from '@/lib/ai-workforce/tenant';
import { employeeSchema } from '@/lib/ai-workforce/validation';
import { auditEvent } from '@/lib/ai-workforce/audit';

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  try {
    const user = await getCurrentUserWithTeam(req, res);
    const employeeId = String(req.query.employeeId);
    const existing = await withTenant(user.team.id, (tx) =>
      tx.digitalEmployee.findFirst({
        where: { id: employeeId, teamId: user.team.id },
        include: { tools: true, permissions: true },
      })
    );
    if (!existing)
      return res.status(404).json({ error: { message: 'Employee not found' } });
    if (req.method === 'GET') {
      throwIfNotAllowed(user, 'digital_employee', 'read');
      return res.status(200).json({ data: existing });
    }
    if (req.method === 'PATCH') {
      throwIfNotAllowed(user, 'digital_employee', 'update');
      const parsed = employeeSchema.partial().safeParse(req.body || {});
      if (!parsed.success)
        return res.status(400).json({
          error: {
            message:
              parsed.error.issues[0]?.message || 'Invalid employee input',
          },
        });
      const {
        name,
        role,
        goal,
        systemInstructions,
        model,
        status,
        configuration,
        tools,
        permissions,
      } = parsed.data as any;
      const data: any = {};
      if (name !== undefined) data.name = String(name);
      if (role !== undefined) data.role = String(role);
      if (goal !== undefined) data.goal = String(goal);
      if (systemInstructions !== undefined)
        data.systemInstructions = systemInstructions
          ? String(systemInstructions)
          : null;
      if (model !== undefined) data.model = model ? String(model) : null;
      if (status !== undefined) data.status = String(status);
      if (configuration !== undefined) data.configuration = configuration;
      const employee = await withTenant(user.team.id, async (tx) => {
        if (Array.isArray(tools)) {
          await tx.employeeTool.deleteMany({ where: { employeeId } });
          data.tools = {
            create: tools.map((tool: any) => ({
              toolName: String(tool.toolName || tool),
              enabled: tool.enabled !== false,
              configuration: tool.configuration || {},
            })),
          };
        }
        if (Array.isArray(permissions)) {
          await tx.employeePermission.deleteMany({ where: { employeeId } });
          data.permissions = {
            create: permissions.map((permission: string) => ({
              permission: String(permission),
            })),
          };
        }
        return tx.digitalEmployee.update({
          where: { id: employeeId },
          data,
          include: { tools: true, permissions: true },
        });
      });
      await auditEvent({
        teamId: user.team.id,
        actorId: user.id,
        employeeId,
        action: 'Employee Updated',
        status: 'SUCCESS',
      });
      return res.status(200).json({ data: employee });
    }
    if (req.method === 'DELETE') {
      throwIfNotAllowed(user, 'digital_employee', 'delete');
      await withTenant(user.team.id, (tx) =>
        tx.digitalEmployee.delete({
          where: { id: employeeId, teamId: user.team.id },
        })
      );
      await auditEvent({
        teamId: user.team.id,
        actorId: user.id,
        employeeId,
        action: 'Employee Deleted',
        status: 'SUCCESS',
      });
      return res.status(204).end();
    }
    res.setHeader('Allow', 'GET, PATCH, DELETE');
    return res.status(405).json({ error: { message: 'Method Not Allowed' } });
  } catch (error: any) {
    return sendApiError(req, res, error, 'Request failed');
  }
}
