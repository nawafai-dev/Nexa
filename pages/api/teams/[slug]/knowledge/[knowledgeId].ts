import { sendApiError } from '@/lib/ai-workforce/api-error';
import { getCurrentUserWithTeam } from 'models/team';
import { throwIfNotAllowed } from 'models/user';
import type { NextApiRequest, NextApiResponse } from 'next';
import { addDocument } from '@/lib/ai-workforce/knowledge-client';
import { randomUUID } from 'crypto';
import { withTenant } from '@/lib/ai-workforce/tenant';
import { auditEvent } from '@/lib/ai-workforce/audit';

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  try {
    const user = await getCurrentUserWithTeam(req, res);
    const id = String(req.query.knowledgeId);
    const kb = await withTenant(user.team.id, (tx) =>
      tx.knowledgeBase.findFirst({ where: { id, teamId: user.team.id } })
    );
    if (!kb)
      return res
        .status(404)
        .json({ error: { message: 'Knowledge base not found' } });
    if (req.method === 'POST') {
      throwIfNotAllowed(user, 'knowledge', 'create');
      if (!kb.collectionId)
        return res.status(409).json({
          error: { message: 'Knowledge collection is not configured' },
        });
      const { name, content } = req.body || {};
      if (!content)
        return res
          .status(400)
          .json({ error: { message: 'content is required' } });
      if (String(content).length > 2_000_000)
        return res
          .status(413)
          .json({ error: { message: 'Document is too large' } });
      const documentId = randomUUID();
      await addDocument(kb.collectionId, documentId, String(content), {
        teamId: user.team.id,
        knowledgeBaseId: kb.id,
        name: String(name || 'document'),
      });
      await withTenant(user.team.id, (tx) =>
        tx.knowledgeDocument.create({
          data: {
            id: randomUUID(),
            teamId: user.team.id,
            knowledgeBaseId: kb.id,
            name: String(name || 'document').slice(0, 240),
            sourceType: 'TXT',
            sizeBytes: Buffer.byteLength(String(content)),
            collectionDocumentId: documentId,
          },
        })
      );
      await auditEvent({
        teamId: user.team.id,
        actorId: user.id,
        action: 'Knowledge Changed',
        status: 'SUCCESS',
        metadata: { knowledgeBaseId: kb.id },
      });
      return res.status(201).json({ data: { added: true } });
    }
    if (req.method === 'DELETE') {
      throwIfNotAllowed(user, 'knowledge', 'delete');
      await withTenant(user.team.id, (tx) =>
        tx.knowledgeBase.delete({ where: { id } })
      );
      return res.status(204).end();
    }
    res.setHeader('Allow', 'POST, DELETE');
    return res.status(405).json({ error: { message: 'Method Not Allowed' } });
  } catch (error: any) {
    return sendApiError(req, res, error, 'Request failed');
  }
}
