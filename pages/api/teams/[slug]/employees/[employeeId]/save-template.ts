import { sendApiError } from '@/lib/ai-workforce/api-error';
import type { NextApiRequest, NextApiResponse } from 'next';
import { getCurrentUserWithTeam } from 'models/team';
import { throwIfNotAllowed } from 'models/user';
import { withTenant } from '@/lib/ai-workforce/tenant';
import { z } from 'zod';

const schema = z.object({ name: z.string().trim().min(1).max(120) });

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  try {
    if (req.method !== 'POST')
      return res.status(405).json({ error: { message: 'Method Not Allowed' } });
    const user = await getCurrentUserWithTeam(req, res);
    throwIfNotAllowed(user, 'employee_template', 'create');
    const parsed = schema.safeParse(req.body || {});
    if (!parsed.success)
      return res
        .status(400)
        .json({ error: { message: 'A valid template name is required' } });
    const employeeId = String(req.query.employeeId);
    const data = await withTenant(user.team.id, async (tx) => {
      const employee = await tx.digitalEmployee.findFirst({
        where: { id: employeeId, teamId: user.team.id },
        include: { tools: true, permissions: true },
      });
      if (!employee)
        throw Object.assign(new Error('Employee not found'), { status: 404 });
      return tx.employeeTemplate.create({
        data: {
          teamId: user.team.id,
          name: parsed.data.name,
          role: employee.role,
          goal: employee.goal,
          systemInstructions: employee.systemInstructions,
          model: employee.model,
          tools: employee.tools.map((t) => t.toolName),
          permissions: employee.permissions.map((p) => p.permission),
          memoryConfig: JSON.parse(
            JSON.stringify(employee.configuration ?? {})
          ),
          isOfficial: false,
        },
      });
    });
    return res.status(201).json({ data });
  } catch (error: any) {
    return sendApiError(req, res, error, 'Request failed');
  }
}
