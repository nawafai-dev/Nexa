import type { NextApiRequest, NextApiResponse } from 'next';
import { getCurrentUserWithTeam } from 'models/team';
import { throwIfNotAllowed } from 'models/user';
import { withTenant } from '@/lib/ai-workforce/tenant';
import { z } from 'zod';

const schema = z.object({
  name: z.string().trim().min(1).max(120),
  role: z.string().trim().min(1).max(120),
  goal: z.string().trim().min(1).max(10_000),
  systemInstructions: z.string().max(30_000).optional(),
  model: z.string().max(120).optional(),
  tools: z.array(z.string().max(120)).max(50).default([]),
  permissions: z.array(z.string().max(160)).max(100).default([]),
  memoryConfig: z.record(z.unknown()).default({}),
});

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  try {
    const user = await getCurrentUserWithTeam(req, res);
    if (req.method === 'GET') {
      throwIfNotAllowed(user, 'employee_template', 'read');
      const data = await withTenant(user.team.id, (tx) =>
        tx.employeeTemplate.findMany({
          where: {
            OR: [{ isOfficial: true, teamId: null }, { teamId: user.team.id }],
          },
          orderBy: [{ isOfficial: 'desc' }, { createdAt: 'desc' }],
        })
      );
      return res.status(200).json({ data });
    }
    if (req.method === 'POST') {
      throwIfNotAllowed(user, 'employee_template', 'create');
      const parsed = schema.safeParse(req.body || {});
      if (!parsed.success)
        return res.status(400).json({
          error: {
            message: parsed.error.issues[0]?.message || 'Invalid template',
          },
        });
      const data = await withTenant(user.team.id, (tx) =>
        tx.employeeTemplate.create({
          data: {
            ...parsed.data,
            memoryConfig: JSON.parse(JSON.stringify(parsed.data.memoryConfig)),
            teamId: user.team.id,
            isOfficial: false,
          },
        })
      );
      return res.status(201).json({ data });
    }
    return res.status(405).json({ error: { message: 'Method Not Allowed' } });
  } catch (error: any) {
    return res
      .status(error.status || 500)
      .json({ error: { message: error.message || 'Request failed' } });
  }
}
