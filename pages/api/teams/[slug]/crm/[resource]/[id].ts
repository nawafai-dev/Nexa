import { sendApiError } from '@/lib/ai-workforce/api-error';
import type { NextApiRequest, NextApiResponse } from 'next';
import { getCurrentUserWithTeam } from 'models/team';
import { throwIfNotAllowed } from 'models/user';
import { withTenant } from '@/lib/ai-workforce/tenant';
import { z } from 'zod';

const map: Record<string, string> = {
  companies: 'crmCompany',
  contacts: 'crmContact',
  leads: 'crmLead',
  deals: 'crmDeal',
};
const patch = z.object({
  name: z.string().trim().min(1).max(240).optional(),
  website: z.string().url().max(2048).nullable().optional(),
  email: z.string().email().max(320).nullable().optional(),
  phone: z.string().max(80).nullable().optional(),
  status: z.string().max(80).optional(),
  stage: z.string().max(80).optional(),
  notes: z.string().max(10000).nullable().optional(),
  companyId: z.string().uuid().nullable().optional(),
});

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  try {
    const user = await getCurrentUserWithTeam(req, res);
    const resource = String(req.query.resource),
      id = String(req.query.id),
      model = map[resource];
    if (!model)
      return res
        .status(404)
        .json({ error: { message: 'Unknown CRM resource' } });
    throwIfNotAllowed(
      user,
      'crm',
      req.method === 'GET'
        ? 'read'
        : req.method === 'DELETE'
          ? 'delete'
          : 'update'
    );
    const data = await withTenant(user.team.id, async (tx: any) => {
      const existing = await tx[model].findFirst({
        where: { id, teamId: user.team.id },
      });
      if (!existing)
        throw Object.assign(new Error('CRM record not found'), { status: 404 });
      if (req.method === 'GET') return existing;
      if (req.method === 'DELETE') {
        await tx[model].delete({ where: { id } });
        return null;
      }
      const parsed = patch.safeParse(req.body || {});
      if (!parsed.success)
        throw Object.assign(
          new Error(parsed.error.issues[0]?.message || 'Invalid CRM input'),
          { status: 400 }
        );
      if (parsed.data.companyId) {
        const company = await tx.crmCompany.findFirst({
          where: { id: parsed.data.companyId, teamId: user.team.id },
        });
        if (!company)
          throw Object.assign(new Error('Company not found'), { status: 404 });
      }
      return tx[model].update({ where: { id }, data: parsed.data });
    });
    return res
      .status(req.method === 'DELETE' ? 204 : 200)
      .json(req.method === 'DELETE' ? undefined : { data });
  } catch (error: any) {
    return sendApiError(req, res, error, 'Request failed');
  }
}
