import { sendApiError } from '@/lib/ai-workforce/api-error';
import type { NextApiRequest, NextApiResponse } from 'next';
import { getCurrentUserWithTeam } from 'models/team';
import { throwIfNotAllowed } from 'models/user';
import { withTenant } from '@/lib/ai-workforce/tenant';

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  try {
    const user = await getCurrentUserWithTeam(req, res);
    throwIfNotAllowed(user, 'approval', 'read');
    const data = await withTenant(user.team.id, (tx) =>
      tx.approval.findMany({
        where: { teamId: user.team.id },
        include: { employee: true, task: true },
        orderBy: { createdAt: 'desc' },
      })
    );
    return res.status(200).json({ data });
  } catch (error: any) {
    return sendApiError(req, res, error, 'Request failed');
  }
}
