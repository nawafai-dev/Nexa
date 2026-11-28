const baseUrl = (process.env.CHROMA_URL || 'http://127.0.0.1:8000').replace(
  /\/$/,
  ''
);
const tenant = process.env.CHROMA_TENANT || 'default_tenant';
const database = process.env.CHROMA_DATABASE || 'default_database';
const embeddingProvider = (
  process.env.AI_EMBEDDING_PROVIDER || 'openrouter'
).toLowerCase();
const openRouterBaseUrl = (
  process.env.OPENROUTER_BASE_URL || 'https://openrouter.ai/api/v1'
).replace(/\/$/, '');
const openRouterEmbeddingModel =
  process.env.OPENROUTER_EMBEDDING_MODEL ||
  'liquid/lfm-2.5-embedding-350m:free';
const geminiBaseUrl = (
  process.env.GEMINI_API_BASE_URL ||
  'https://generativelanguage.googleapis.com/v1beta'
).replace(/\/$/, '');
const geminiEmbeddingModel =
  process.env.GEMINI_EMBEDDING_MODEL || 'gemini-embedding-2';
const geminiEmbeddingDimensions = Number(
  process.env.GEMINI_EMBEDDING_DIMENSIONS || 768
);
const embeddingTimeoutMs = Number(
  process.env.EMBEDDING_REQUEST_TIMEOUT_MS || 15_000
);

type EmbeddingPurpose = 'document' | 'query';

async function chromaFetch(path: string, init: RequestInit = {}) {
  const response = await fetch(`${baseUrl}${path}`, {
    ...init,
    headers: { 'Content-Type': 'application/json', ...(init.headers || {}) },
  });
  const text = await response.text();
  let data: unknown = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }
  if (!response.ok)
    throw new Error(
      `Chroma ${response.status}: ${
        typeof data === 'string' ? data : JSON.stringify(data)
      }`
    );
  return data as Record<string, unknown>;
}

function validEmbedding(value: unknown): value is number[] {
  return (
    Array.isArray(value) &&
    value.length > 0 &&
    value.every((item) => typeof item === 'number' && Number.isFinite(item))
  );
}

async function embeddingFetch(
  url: string,
  headers: Record<string, string>,
  body: Record<string, unknown>
): Promise<unknown> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), embeddingTimeoutMs);
  try {
    const response = await fetch(url, {
      method: 'POST',
      signal: controller.signal,
      headers: { 'Content-Type': 'application/json', ...headers },
      body: JSON.stringify(body),
    });
    if (!response.ok) throw new Error('Embedding provider request failed');
    return (await response.json()) as unknown;
  } finally {
    clearTimeout(timeout);
  }
}

async function createOpenRouterEmbedding(input: string): Promise<number[]> {
  const apiKey = process.env.OPENROUTER_API_KEY;
  if (!apiKey) throw new Error('Embedding provider is not configured');
  const payload = await embeddingFetch(
    `${openRouterBaseUrl}/embeddings`,
    { Authorization: `Bearer ${apiKey}` },
    { model: openRouterEmbeddingModel, input: [input] }
  );
  const embedding =
    payload &&
    typeof payload === 'object' &&
    Array.isArray((payload as { data?: unknown }).data)
      ? (payload as { data: Array<{ embedding?: unknown }> }).data[0]?.embedding
      : null;
  if (!validEmbedding(embedding)) {
    throw new Error('Embedding provider returned an invalid vector');
  }
  return embedding;
}

async function createGeminiEmbedding(
  input: string,
  purpose: EmbeddingPurpose
): Promise<number[]> {
  const apiKey = process.env.GOOGLE_API_KEY || process.env.GEMINI_API_KEY;
  if (!apiKey) throw new Error('Embedding provider is not configured');
  if (
    !Number.isInteger(geminiEmbeddingDimensions) ||
    geminiEmbeddingDimensions < 128 ||
    geminiEmbeddingDimensions > 3072
  ) {
    throw new Error('Gemini embedding dimensions are invalid');
  }

  const preparedInput =
    purpose === 'query'
      ? `task: search result | query: ${input}`
      : `title: none | text: ${input}`;
  const payload = await embeddingFetch(
    `${geminiBaseUrl}/models/${encodeURIComponent(
      geminiEmbeddingModel
    )}:embedContent`,
    { 'x-goog-api-key': apiKey },
    {
      content: { parts: [{ text: preparedInput }] },
      output_dimensionality: geminiEmbeddingDimensions,
    }
  );
  const embedding =
    payload &&
    typeof payload === 'object' &&
    (payload as { embedding?: { values?: unknown } }).embedding?.values;
  if (!validEmbedding(embedding)) {
    throw new Error('Embedding provider returned an invalid vector');
  }
  return embedding;
}

async function createEmbedding(
  input: string,
  purpose: EmbeddingPurpose
): Promise<number[]> {
  if (embeddingProvider === 'gemini') {
    return createGeminiEmbedding(input, purpose);
  }
  if (embeddingProvider === 'openrouter') {
    return createOpenRouterEmbedding(input);
  }
  throw new Error('Unsupported embedding provider');
}

const collectionPath = `/api/v2/tenants/${encodeURIComponent(tenant)}/databases/${encodeURIComponent(database)}/collections`;

export async function ensureCollection(name: string) {
  try {
    const collections = await chromaFetch(collectionPath);
    const found = Array.isArray(collections)
      ? collections.find((collection: any) => collection?.name === name)
      : null;
    if (found?.id) return String(found.id);
  } catch {
    // Creation below handles an absent collection.
  }

  const created = await chromaFetch(collectionPath, {
    method: 'POST',
    body: JSON.stringify({ name, metadata: { 'hnsw:space': 'cosine' } }),
  });
  return String(created.id);
}

export async function addDocument(
  collectionId: string,
  id: string,
  document: string,
  metadata: Record<string, string>
) {
  const embedding = await createEmbedding(document, 'document');
  return chromaFetch(
    `${collectionPath}/${encodeURIComponent(collectionId)}/add`,
    {
      method: 'POST',
      body: JSON.stringify({
        ids: [id],
        documents: [document],
        metadatas: [metadata],
        embeddings: [embedding],
      }),
    }
  );
}

export async function queryCollection(
  collectionId: string,
  queryText: string,
  nResults = 5
) {
  const queryEmbedding = await createEmbedding(queryText, 'query');
  return chromaFetch(
    `${collectionPath}/${encodeURIComponent(collectionId)}/query`,
    {
      method: 'POST',
      body: JSON.stringify({
        query_embeddings: [queryEmbedding],
        n_results: nResults,
        include: ['documents'],
      }),
    }
  );
}
