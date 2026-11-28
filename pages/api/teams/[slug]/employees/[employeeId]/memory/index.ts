import { sendApiError } from '@/lib/ai-workforce/api-error';
import type { NextApiRequest, NextApiResponse } from 'next';
import { getCurrentUserWithTeam } from 'models/team';
import { throwIfNotAllowed } from 'models/user';
import { withTenant } from '@/lib/ai-workforce/tenant';
import { memorySchema } from '@/lib/ai-workforce/validation';
import { auditEvent } from '@/lib/ai-workforce/audit';

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  try {
    const user = await getCurrentUserWithTeam(req, res);
    const employeeId = String(req.query.employeeId);
    if (req.method === 'GET') {
      throwIfNotAllowed(user, 'memory', 'read');
      const data = await withTenant(user.team.id, (tx) =>
        tx.employeeMemory.findMany({
          where: { teamId: user.team.id, employeeId },
          orderBy: { updatedAt: 'desc' },
        })
      );
      return res.status(200).json({ data });
    }
    if (req.method !== 'POST' && req.method !== 'DELETE')
      return res.status(405).json({ error: { message: 'Method Not Allowed' } });
    throwIfNotAllowed(
      user,
      'memory',
      req.method === 'POST' ? 'update' : 'delete'
    );
    if (req.method === 'POST') {
      const parsed = memorySchema.safeParse(req.body || {});
      if (!parsed.success)
        return res.status(400).json({
          error: {
            message: parsed.error.issues[0]?.message || 'Invalid memory',
          },
        });
      const metadata = JSON.parse(JSON.stringify(parsed.data.metadata || {}));
      const data = await withTenant(user.team.id, async (tx) => {
        const employee = await tx.digitalEmployee.findFirst({
          where: { id: employeeId, teamId: user.team.id },
        });
        if (!employee)
          throw Object.assign(new Error('Employee not found'), { status: 404 });
        return tx.employeeMemory.upsert({
          where: { employeeId_key: { employeeId, key: parsed.data.key } },
          create: {
            teamId: user.team.id,
            employeeId,
            key: parsed.data.key,
            value: parsed.data.value,
            metadata,
          },
          update: { value: parsed.data.value, metadata },
        });
      });
      await auditEvent({
        teamId: user.team.id,
        actorId: user.id,
        employeeId,
        action: 'Memory Changed',
        status: 'SUCCESS',
        metadata: { key: parsed.data.key },
      });
      return res.status(200).json({ data });
    }
    const key = String(req.query.key || '');
    if (!key || key.length > 160)
      return res
        .status(400)
        .json({ error: { message: 'Valid key is required' } });
    await withTenant(user.team.id, (tx) =>
      tx.employeeMemory.deleteMany({
        where: { teamId: user.team.id, employeeId, key },
      })
    );
    await auditEvent({
      teamId: user.team.id,
      actorId: user.id,
      employeeId,
      action: 'Memory Changed',
      status: 'DELETED',
      metadata: { key },
    });
    return res.status(204).end();
  } catch (error: any) {
    return sendApiError(req, res, error, 'Request failed');
  }
}
