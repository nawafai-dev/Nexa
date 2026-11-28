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
    throwIfNotAllowed(user, 'usage', req.method === 'GET' ? 'read' : 'update');
    if (req.method === 'GET') {
      const data = await withTenant(user.team.id, (tx) =>
        tx.usageRecord.findMany({
          where: { teamId: user.team.id },
          orderBy: { createdAt: 'desc' },
          take: 200,
        })
      );
      return res.status(200).json({ data });
    }
    return res.status(405).json({ error: { message: 'Method Not Allowed' } });
  } catch (error: any) {
    return res
      .status(error.status || 500)
      .json({ error: { message: error.message || 'Request failed' } });
  }
}
