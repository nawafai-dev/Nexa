import { PrismaClient } from '@prisma/client';

const args = process.argv.slice(2);

function option(name) {
  const index = args.indexOf(name);
  return index >= 0 ? args[index + 1] : undefined;
}

function requiredOption(name) {
  const value = option(name);
  if (!value || value.startsWith('--')) {
    throw new Error(`${name} is required`);
  }
  return value;
}

function printUsage() {
  console.log(`Usage:
  npm run reindex:gemini-knowledge -- --team <team-id> [--knowledge-base <knowledge-base-id>] [--batch-size 10]
  npm run reindex:gemini-knowledge -- --team <team-id> [--knowledge-base <knowledge-base-id>] --apply [--batch-size 10]

The command runs in preview mode unless --apply is passed. It preserves the old Chroma collection for rollback.`);
}

if (args.includes('--help') || args.includes('-h')) {
  printUsage();
  process.exit(0);
}

const teamId = requiredOption('--team');
const knowledgeBaseId = option('--knowledge-base');
const apply = args.includes('--apply');
const batchSize = Number(option('--batch-size') || 10);

if (!Number.isInteger(batchSize) || batchSize < 1 || batchSize > 100) {
  throw new Error('--batch-size must be an integer from 1 to 100');
}

const applicationDatabaseUrl = process.env.DATABASE_URL;
if (!applicationDatabaseUrl) {
  throw new Error('DATABASE_URL is required for this team-scoped operation');
}
if ((process.env.AI_EMBEDDING_PROVIDER || '').toLowerCase() !== 'gemini') {
  throw new Error(
    'AI_EMBEDDING_PROVIDER must be set to gemini before reindexing'
  );
}

const geminiApiKey = process.env.GOOGLE_API_KEY || process.env.GEMINI_API_KEY;
if (!geminiApiKey)
  throw new Error('GOOGLE_API_KEY or GEMINI_API_KEY is required');

const chromaUrl = (process.env.CHROMA_URL || '').replace(/\/$/, '');
const chromaTenant = process.env.CHROMA_TENANT;
const chromaDatabase = process.env.CHROMA_DATABASE;
if (!chromaUrl || !chromaTenant || !chromaDatabase) {
  throw new Error(
    'CHROMA_URL, CHROMA_TENANT, and CHROMA_DATABASE are required'
  );
}

const geminiBaseUrl = (
  process.env.GEMINI_API_BASE_URL ||
  'https://generativelanguage.googleapis.com/v1beta'
).replace(/\/$/, '');
const geminiEmbeddingModel =
  process.env.GEMINI_EMBEDDING_MODEL || 'gemini-embedding-2';
const geminiEmbeddingDimensions = Number(
  process.env.GEMINI_EMBEDDING_DIMENSIONS || 768
);
if (
  !Number.isInteger(geminiEmbeddingDimensions) ||
  geminiEmbeddingDimensions < 128 ||
  geminiEmbeddingDimensions > 3072
) {
  throw new Error(
    'GEMINI_EMBEDDING_DIMENSIONS must be an integer from 128 to 3072'
  );
}

const collectionPath = `/api/v2/tenants/${encodeURIComponent(
  chromaTenant
)}/databases/${encodeURIComponent(chromaDatabase)}/collections`;
const prisma = new PrismaClient({
  datasources: { db: { url: applicationDatabaseUrl } },
});

async function withTeamTenant(callback) {
  return prisma.$transaction(async (tx) => {
    await tx.$executeRawUnsafe(
      "SELECT set_config('app.tenant_id', $1, true)",
      teamId
    );
    return callback(tx);
  });
}

async function request(url, init = {}) {
  const response = await fetch(url, {
    ...init,
    headers: { 'Content-Type': 'application/json', ...(init.headers || {}) },
  });
  const text = await response.text();
  let payload = null;
  try {
    payload = text ? JSON.parse(text) : null;
  } catch {
    payload = text;
  }
  if (!response.ok) {
    throw new Error(`Request failed with HTTP ${response.status}`);
  }
  return payload;
}

async function geminiEmbedding(text, purpose) {
  const prepared =
    purpose === 'query'
      ? `task: search result | query: ${text}`
      : `title: none | text: ${text}`;
  const payload = await request(
    `${geminiBaseUrl}/models/${encodeURIComponent(
      geminiEmbeddingModel
    )}:embedContent`,
    {
      method: 'POST',
      headers: { 'x-goog-api-key': geminiApiKey },
      body: JSON.stringify({
        content: { parts: [{ text: prepared }] },
        output_dimensionality: geminiEmbeddingDimensions,
      }),
    }
  );
  const values = payload?.embedding?.values;
  if (
    !Array.isArray(values) ||
    values.length !== geminiEmbeddingDimensions ||
    values.some((value) => typeof value !== 'number' || !Number.isFinite(value))
  ) {
    throw new Error('Gemini returned an invalid embedding vector');
  }
  return values;
}

function chunks(items, size) {
  const groups = [];
  for (let index = 0; index < items.length; index += size) {
    groups.push(items.slice(index, index + size));
  }
  return groups;
}

async function getSourceRecords(collectionId) {
  const result = await request(
    `${chromaUrl}${collectionPath}/${encodeURIComponent(collectionId)}/get`,
    {
      method: 'POST',
      body: JSON.stringify({ include: ['documents', 'metadatas'] }),
    }
  );
  const ids = Array.isArray(result?.ids) ? result.ids : [];
  const documents = Array.isArray(result?.documents) ? result.documents : [];
  const metadatas = Array.isArray(result?.metadatas) ? result.metadatas : [];
  if (ids.length !== documents.length || ids.length !== metadatas.length) {
    throw new Error('Source Chroma collection returned incomplete records');
  }
  return ids.map((id, index) => {
    const document = documents[index];
    const metadata = metadatas[index];
    if (typeof id !== 'string' || typeof document !== 'string') {
      throw new Error('Source Chroma collection contains an invalid document');
    }
    return {
      id,
      document,
      metadata:
        metadata && typeof metadata === 'object' && !Array.isArray(metadata)
          ? metadata
          : {},
    };
  });
}

async function createCollection(knowledgeBaseId) {
  const name = `kb_gemini_${knowledgeBaseId.replace(/-/g, '').slice(0, 12)}_${Date.now()}`;
  const created = await request(`${chromaUrl}${collectionPath}`, {
    method: 'POST',
    body: JSON.stringify({ name, metadata: { 'hnsw:space': 'cosine' } }),
  });
  if (!created?.id)
    throw new Error('Chroma did not return a new collection id');
  return String(created.id);
}

async function deleteCollection(collectionId) {
  await request(
    `${chromaUrl}${collectionPath}/${encodeURIComponent(collectionId)}`,
    { method: 'DELETE' }
  ).catch(() => undefined);
}

async function addRecords(collectionId, records) {
  for (const batch of chunks(records, batchSize)) {
    const embeddings = [];
    for (const record of batch) {
      embeddings.push(await geminiEmbedding(record.document, 'document'));
    }
    await request(
      `${chromaUrl}${collectionPath}/${encodeURIComponent(collectionId)}/add`,
      {
        method: 'POST',
        body: JSON.stringify({
          ids: batch.map((record) => record.id),
          documents: batch.map((record) => record.document),
          metadatas: batch.map((record) => record.metadata),
          embeddings,
        }),
      }
    );
  }
}

try {
  const knowledgeBases = await withTeamTenant((tx) =>
    tx.knowledgeBase.findMany({
      where: {
        teamId,
        ...(knowledgeBaseId ? { id: knowledgeBaseId } : {}),
        collectionId: { not: null },
      },
      select: { id: true, name: true, collectionId: true },
      orderBy: { createdAt: 'asc' },
    })
  );

  if (knowledgeBases.length === 0) {
    console.log(
      JSON.stringify({ mode: apply ? 'apply' : 'preview', knowledgeBases: 0 })
    );
    process.exit(0);
  }

  const plan = [];
  for (const knowledgeBase of knowledgeBases) {
    const records = await getSourceRecords(knowledgeBase.collectionId);
    plan.push({
      knowledgeBaseId: knowledgeBase.id,
      name: knowledgeBase.name,
      sourceCollectionId: knowledgeBase.collectionId,
      documentCount: records.length,
    });
  }

  if (!apply) {
    console.log(
      JSON.stringify({ mode: 'preview', knowledgeBases: plan }, null, 2)
    );
    console.log(
      'No data was changed. Rerun with --apply after reviewing this plan.'
    );
    process.exit(0);
  }

  const results = [];
  for (const item of plan) {
    const records = await getSourceRecords(item.sourceCollectionId);
    let targetCollectionId = null;
    try {
      targetCollectionId = await createCollection(item.knowledgeBaseId);
      await addRecords(targetCollectionId, records);
      const updated = await withTeamTenant((tx) =>
        tx.knowledgeBase.updateMany({
          where: {
            id: item.knowledgeBaseId,
            teamId,
            collectionId: item.sourceCollectionId,
          },
          data: { collectionId: targetCollectionId },
        })
      );
      if (updated.count !== 1) {
        throw new Error(
          'Knowledge base changed during reindex; no collection reference was updated'
        );
      }
      results.push({
        knowledgeBaseId: item.knowledgeBaseId,
        name: item.name,
        documentCount: records.length,
        previousCollectionId: item.sourceCollectionId,
        collectionId: targetCollectionId,
      });
    } catch (error) {
      if (targetCollectionId) await deleteCollection(targetCollectionId);
      throw error;
    }
  }

  console.log(
    JSON.stringify({ mode: 'apply', knowledgeBases: results }, null, 2)
  );
  console.log(
    'Reindex completed. Previous Chroma collections were retained for rollback.'
  );
} finally {
  await prisma.$disconnect();
}
