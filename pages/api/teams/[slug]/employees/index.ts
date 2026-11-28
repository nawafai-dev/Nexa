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
    if (req.method === 'GET') {
      throwIfNotAllowed(user, 'digital_employee', 'read');
      const data = await withTenant(user.team.id, (tx) =>
        tx.digitalEmployee.findMany({
          where: { teamId: user.team.id },
          include: { tools: true, permissions: true, template: true },
          orderBy: { createdAt: 'desc' },
        })
      );
      return res.status(200).json({ data });
    }
    if (req.method === 'POST') {
      throwIfNotAllowed(user, 'digital_employee', 'create');
      const parsed = employeeSchema.safeParse(req.body || {});
      if (!parsed.success)
        return res.status(400).json({
          error: {
            message:
              parsed.error.issues[0]?.message || 'Invalid employee input',
          },
        });
      const input = parsed.data;
      const employee = await withTenant(user.team.id, async (tx) => {
        if (input.templateId) {
          const template = await tx.employeeTemplate.findFirst({
            where: {
              id: input.templateId,
              OR: [
                { teamId: user.team.id },
                { isOfficial: true, teamId: null },
              ],
            },
          });
          if (!template) throw new Error('Template not found');
        }
        return tx.digitalEmployee.create({
          data: {
            teamId: user.team.id,
            name: input.name,
            role: input.role,
            goal: input.goal,
            systemInstructions: input.systemInstructions ?? null,
            model: input.model ?? null,
            templateId: input.templateId ?? null,
            configuration: JSON.parse(
              JSON.stringify(input.configuration ?? {})
            ),
            tools: {
              create: (input.tools || []).map((tool) =>
                typeof tool === 'string'
                  ? { toolName: tool }
                  : {
                      toolName: tool.toolName,
                      enabled: tool.enabled !== false,
                      configuration: JSON.parse(
                        JSON.stringify(tool.configuration || {})
                      ),
                    }
              ),
            },
            permissions: {
              create: (input.permissions || []).map((permission) => ({
                permission,
              })),
            },
          },
          include: { tools: true, permissions: true, template: true },
        });
      });
      await auditEvent({
        teamId: user.team.id,
        actorId: user.id,
        employeeId: employee.id,
        action: 'Employee Created',
        status: 'SUCCESS',
      });
      return res.status(201).json({ data: employee });
    }
    res.setHeader('Allow', 'GET, POST');
    return res.status(405).json({ error: { message: 'Method Not Allowed' } });
  } catch (error: any) {
    return sendApiError(req, res, error, 'Request failed');
  }
}
