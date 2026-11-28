import { sendApiError } from '@/lib/ai-workforce/api-error';
import { getCurrentUserWithTeam } from 'models/team';
import { throwIfNotAllowed } from 'models/user';
import type { NextApiRequest, NextApiResponse } from 'next';
import { withTenant } from '@/lib/ai-workforce/tenant';
import { taskSchema } from '@/lib/ai-workforce/validation';
import { auditEvent } from '@/lib/ai-workforce/audit';

function normalizeCapability(value: string) {
  return value.trim().toLowerCase().replace(/\./g, '_');
}

function employeeCanDelegateToManus(employee: {
  tools: Array<{ toolName: string; enabled: boolean }>;
  permissions: Array<{ permission: string }>;
}) {
  const toolEnabled = employee.tools.some(
    (tool) =>
      tool.enabled && normalizeCapability(tool.toolName) === 'manus_delegate'
  );
  const permissionGranted = employee.permissions.some((entry) => {
    const value = normalizeCapability(entry.permission);
    return (
      value === '*' ||
      value === 'manus_delegate' ||
      value === 'tool:manus_delegate'
    );
  });
  return toolEnabled && permissionGranted;
}

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  try {
    const user = await getCurrentUserWithTeam(req, res);
    if (req.method === 'GET') {
      throwIfNotAllowed(user, 'task', 'read');
      const data = await withTenant(user.team.id, (tx) =>
        tx.task.findMany({
          where: { teamId: user.team.id },
          include: {
            employee: true,
            executions: { orderBy: { startedAt: 'desc' }, take: 1 },
            usageRecords: { orderBy: { createdAt: 'desc' }, take: 1 },
          },
          orderBy: { createdAt: 'desc' },
        })
      );
      return res.status(200).json({ data });
    }
    if (req.method === 'POST') {
      throwIfNotAllowed(user, 'task', 'create');
      const parsed = taskSchema.safeParse(req.body || {});
      if (!parsed.success)
        return res.status(400).json({
          error: {
            message: parsed.error.issues[0]?.message || 'Invalid task input',
          },
        });
      const { employeeId, title, input, executionProvider } = parsed.data;
      const employee = await withTenant(user.team.id, (tx) =>
        tx.digitalEmployee.findFirst({
          where: { id: employeeId, teamId: user.team.id },
          include: { tools: true, permissions: true },
        })
      );
      if (!employee)
        return res
          .status(404)
          .json({ error: { message: 'Employee not found' } });
      if (
        executionProvider === 'MANUS' &&
        !employeeCanDelegateToManus(employee)
      ) {
        return res.status(403).json({
          error: {
            message: 'This employee is not allowed to delegate tasks to Manus',
          },
        });
      }
      const task = await withTenant(user.team.id, (tx) =>
        tx.task.create({
          data: {
            teamId: user.team.id,
            employeeId: employee.id,
            title,
            input,
            executionProvider,
            createdBy: user.id,
          },
        })
      );
      await auditEvent({
        teamId: user.team.id,
        actorId: user.id,
        employeeId: employee.id,
        taskId: task.id,
        action: 'Task Created',
        status: 'SUCCESS',
        metadata: { executionProvider },
      });
      return res.status(201).json({ data: task });
    }
    res.setHeader('Allow', 'GET, POST');
    return res.status(405).json({ error: { message: 'Method Not Allowed' } });
  } catch (error: any) {
    return sendApiError(req, res, error, 'Request failed');
  }
}
