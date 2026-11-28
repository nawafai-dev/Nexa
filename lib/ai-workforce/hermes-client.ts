export type HermesRun = {
  run_id?: string;
  id?: string;
  status?: string;
  result?: string;
  output?: string;
  error?: string;
  [key: string]: unknown;
};

const baseUrl = (
  process.env.HERMES_BASE_URL || 'http://127.0.0.1:8642'
).replace(/\/$/, '');
const apiKey = process.env.HERMES_API_KEY;
const configuredTimeout = Number(
  process.env.HERMES_REQUEST_TIMEOUT_MS || 10_000
);
const requestTimeoutMs =
  Number.isFinite(configuredTimeout) && configuredTimeout >= 1_000
    ? Math.min(configuredTimeout, 60_000)
    : 10_000;

async function hermesFetch(path: string, init: RequestInit = {}) {
  const headers = new Headers(init.headers);
  headers.set('Content-Type', 'application/json');
  if (apiKey) headers.set('Authorization', `Bearer ${apiKey}`);

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), requestTimeoutMs);
  let response: Response;
  try {
    response = await fetch(`${baseUrl}${path}`, {
      ...init,
      headers,
      signal: controller.signal,
    });
  } catch (error) {
    if (controller.signal.aborted) {
      throw new Error('Hermes request timed out');
    }
    throw error;
  } finally {
    clearTimeout(timeout);
  }
  const text = await response.text();
  let data: unknown = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }
  if (!response.ok) {
    const message =
      typeof data === 'object' && data && 'error' in data
        ? JSON.stringify((data as { error: unknown }).error)
        : String(data || response.statusText);
    throw new Error(`Hermes ${response.status}: ${message}`);
  }
  return data as HermesRun;
}

export async function createHermesRun(input: {
  prompt: string;
  instructions?: string | null;
  model?: string | null;
  sessionKey?: string;
}) {
  const headers: Record<string, string> = {};
  if (input.sessionKey) headers['X-Hermes-Session-Key'] = input.sessionKey;
  return hermesFetch('/v1/runs', {
    method: 'POST',
    headers,
    body: JSON.stringify({
      input: input.prompt,
      instructions: input.instructions || undefined,
      model: input.model || undefined,
    }),
  });
}

export async function getHermesRun(runId: string) {
  return hermesFetch(`/v1/runs/${encodeURIComponent(runId)}`);
}

export async function stopHermesRun(runId: string) {
  return hermesFetch(`/v1/runs/${encodeURIComponent(runId)}/stop`, {
    method: 'POST',
    body: '{}',
  });
}
