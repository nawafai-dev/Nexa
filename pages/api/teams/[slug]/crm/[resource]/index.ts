import { sendApiError } from '@/lib/ai-workforce/api-error';
import type { NextApiRequest, NextApiResponse } from 'next';
import { getCurrentUserWithTeam } from 'models/team';
import { throwIfNotAllowed } from 'models/user';
import { withTenant } from '@/lib/ai-workforce/tenant';
import { z } from 'zod';

const input = z.object({
  name: z.string().trim().min(1).max(240),
  companyId: z.string().uuid().optional().nullable(),
  website: z.string().url().max(2048).optional().nullable(),
  email: z.string().email().max(320).optional().nullable(),
  phone: z.string().max(80).optional().nullable(),
  status: z.string().max(80).optional(),
  stage: z.string().max(80).optional(),
  notes: z.string().max(10000).optional().nullable(),
});

const map: Record<string, string> = {
  companies: 'crmCompany',
  contacts: 'crmContact',
  leads: 'crmLead',
  deals: 'crmDeal',
};

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  try {
    const user = await getCurrentUserWithTeam(req, res);
    throwIfNotAllowed(user, 'crm', req.method === 'GET' ? 'read' : 'create');
    const resource = String(req.query.resource);
    const model = map[resource];
    if (!model)
      return res
        .status(404)
        .json({ error: { message: 'Unknown CRM resource' } });
    const result = await withTenant(user.team.id, async (tx: any) => {
      if (req.method === 'GET')
        return tx[model].findMany({
          where: { teamId: user.team.id },
          orderBy: { createdAt: 'desc' },
        });
      if (req.method !== 'POST')
        throw Object.assign(new Error('Method Not Allowed'), { status: 405 });
      const parsed = input.safeParse(req.body || {});
      if (!parsed.success)
        throw Object.assign(
          new Error(parsed.error.issues[0]?.message || 'Invalid CRM input'),
          { status: 400 }
        );
      const x = parsed.data;
      if (x.companyId) {
        const company = await tx.crmCompany.findFirst({
          where: { id: x.companyId, teamId: user.team.id },
        });
        if (!company)
          throw Object.assign(new Error('Company not found'), { status: 404 });
      }
      const data: any = {
        teamId: user.team.id,
        name: x.name,
        notes: x.notes || null,
      };
      if (resource === 'companies')
        Object.assign(data, { website: x.website || null });
      if (resource === 'contacts')
        Object.assign(data, {
          companyId: x.companyId || null,
          email: x.email || null,
          phone: x.phone || null,
        });
      if (resource === 'leads')
        Object.assign(data, {
          companyId: x.companyId || null,
          status: x.status || 'NEW',
        });
      if (resource === 'deals')
        Object.assign(data, {
          companyId: x.companyId || null,
          stage: x.stage || 'OPEN',
        });
      return tx[model].create({ data });
    });
    return res.status(req.method === 'POST' ? 201 : 200).json({ data: result });
  } catch (error: any) {
    return sendApiError(req, res, error, 'Request failed');
  }
}
