import { sendApiError } from '@/lib/ai-workforce/api-error';
import { getCurrentUserWithTeam } from 'models/team';
import { throwIfNotAllowed } from 'models/user';
import type { NextApiRequest, NextApiResponse } from 'next';
import {
  ensureCollection,
  addDocument,
} from '@/lib/ai-workforce/knowledge-client';
import { randomUUID } from 'crypto';
import { fetchSafeTextUrl } from '@/lib/ai-workforce/url-fetch';
import { withTenant } from '@/lib/ai-workforce/tenant';
import { auditEvent } from '@/lib/ai-workforce/audit';

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  try {
    const user = await getCurrentUserWithTeam(req, res);
    if (req.method === 'GET') {
      throwIfNotAllowed(user, 'knowledge', 'read');
      const data = await withTenant(user.team.id, (tx) =>
        tx.knowledgeBase.findMany({
          where: { teamId: user.team.id },
          include: { documents: true },
          orderBy: { createdAt: 'desc' },
        })
      );
      return res.status(200).json({ data });
    }
    if (req.method === 'POST') {
      throwIfNotAllowed(user, 'knowledge', 'create');
      const { name, description, document, url } = req.body || {};
      if (!name || String(name).length > 240)
        return res
          .status(400)
          .json({ error: { message: 'A valid name is required' } });
      const kb = await withTenant(user.team.id, (tx) =>
        tx.knowledgeBase.create({
          data: {
            teamId: user.team.id,
            name: String(name),
            description: description
              ? String(description).slice(0, 10_000)
              : null,
          },
        })
      );
      const collectionName = `kb_${user.team.id.replace(/-/g, '').slice(0, 12)}_${kb.id.replace(/-/g, '').slice(0, 12)}`;
      try {
        const collectionId = await ensureCollection(collectionName);
        await withTenant(user.team.id, (tx) =>
          tx.knowledgeBase.update({
            where: { id: kb.id },
            data: { collectionId },
          })
        );
        let content = document?.content ? String(document.content) : '';
        let sourceType = document?.sourceType || 'TXT';
        let sourceUrl: string | null = null;
        if (url) {
          const fetched = await fetchSafeTextUrl(String(url));
          content = fetched.content;
          sourceType = 'WEB';
          sourceUrl = fetched.url;
        }
        if (!content || content.length > 2_000_000)
          throw new Error('Knowledge content is missing or too large');
        const docId = randomUUID();
        await addDocument(collectionId, docId, content, {
          teamId: user.team.id,
          knowledgeBaseId: kb.id,
          name: String(document?.name || name),
        });
        await withTenant(user.team.id, (tx) =>
          tx.knowledgeDocument.create({
            data: {
              id: randomUUID(),
              teamId: user.team.id,
              knowledgeBaseId: kb.id,
              name: String(document?.name || name).slice(0, 240),
              sourceType,
              sourceUrl,
              sizeBytes: Buffer.byteLength(content),
              status: 'READY',
              collectionDocumentId: docId,
            },
          })
        );
      } catch (chromaError: any) {
        await withTenant(user.team.id, (tx) =>
          tx.knowledgeBase.delete({ where: { id: kb.id } })
        );
        console.error('Knowledge store unavailable', chromaError);
        throw new Error('Knowledge store unavailable');
      }
      await auditEvent({
        teamId: user.team.id,
        actorId: user.id,
        action: 'Knowledge Changed',
        status: 'SUCCESS',
        metadata: { knowledgeBaseId: kb.id },
      });
      return res.status(201).json({
        data: await withTenant(user.team.id, (tx) =>
          tx.knowledgeBase.findUnique({
            where: { id: kb.id },
            include: { documents: true },
          })
        ),
      });
    }
    res.setHeader('Allow', 'GET, POST');
    return res.status(405).json({ error: { message: 'Method Not Allowed' } });
  } catch (error: any) {
    return sendApiError(req, res, error, 'Request failed');
  }
}
