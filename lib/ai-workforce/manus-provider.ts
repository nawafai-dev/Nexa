import type { AIProvider, AIRunResult } from './provider';

type JsonRecord = Record<string, unknown>;

const baseUrl = (
  process.env.MANUS_API_BASE_URL || 'https://api.manus.ai'
).replace(/\/$/, '');
const apiKey = process.env.MANUS_API_KEY;

function asRecord(value: unknown): JsonRecord | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as JsonRecord)
    : null;
}

function textFrom(value: unknown): string {
  if (typeof value === 'string') return value.trim();
  if (Array.isArray(value))
    return value.map(textFrom).filter(Boolean).join('\n');
  const record = asRecord(value);
  if (!record) return '';
  for (const key of ['text', 'content', 'message', 'output', 'value']) {
    const text = textFrom(record[key]);
    if (text) return text;
  }
  return '';
}

function eventsFrom(payload: unknown): JsonRecord[] {
  const root = asRecord(payload);
  if (!root) return [];
  for (const candidate of [root.data, root.messages, root.events]) {
    if (Array.isArray(candidate)) {
      return candidate
        .map(asRecord)
        .filter((event): event is JsonRecord => event !== null);
    }
  }
  return [];
}

function assistantResult(events: JsonRecord[]): string | undefined {
  for (const event of [...events].reverse()) {
    const message = asRecord(event.assistant_message) || event;
    const text = textFrom(message.content ?? message.text ?? message.message);
    if (text) return text;
  }
  return undefined;
}

async function manusFetch(
  path: string,
  init: RequestInit = {}
): Promise<unknown> {
  if (!apiKey) throw new Error('Manus API key is not configured');
  const headers = new Headers(init.headers);
  headers.set('x-manus-api-key', apiKey);
  headers.set('Accept', 'application/json');
  if (init.body) headers.set('Content-Type', 'application/json');

  const response = await fetch(`${baseUrl}${path}`, { ...init, headers });
  const payload = await response.json().catch(() => null);
  const record = asRecord(payload);
  if (!response.ok || record?.ok === false) {
    throw new Error('Manus API request failed');
  }
  return payload;
}

export const manusProvider: AIProvider = {
  async createRun(input) {
    const payload = await manusFetch('/v2/task.create', {
      method: 'POST',
      body: JSON.stringify({
        message: { content: [{ type: 'text', text: input.prompt }] },
        locale: 'ar',
        interactive_mode: false,
        hide_in_task_list: true,
        share_visibility: 'private',
        agent_profile: 'manus-1.6-lite',
        title: (input.title || 'Nexa delegated task').slice(0, 120),
      }),
    });
    const data = asRecord(payload);
    const runId = typeof data?.task_id === 'string' ? data.task_id : '';
    if (!runId) throw new Error('Manus did not return a task id');
    return { runId, status: 'RUNNING' };
  },

  async getRun(runId) {
    const query = new URLSearchParams({
      task_id: runId,
      order: 'desc',
      limit: '30',
    });
    const payload = await manusFetch(
      `/v2/task.listMessages?${query.toString()}`
    );
    const events = eventsFrom(payload);
    const statusEvent = [...events]
      .reverse()
      .map((event) => asRecord(event.status_update))
      .find((event) => event && typeof event.agent_status === 'string');
    const status = String(statusEvent?.agent_status || 'running').toLowerCase();
    const result = assistantResult(events);

    if (status === 'stopped') {
      return {
        runId,
        status: 'COMPLETED',
        result: result || 'Manus completed the delegated task.',
      } satisfies AIRunResult;
    }
    if (status === 'error') {
      return {
        runId,
        status: 'FAILED',
        error: 'Manus reported a task error.',
      } satisfies AIRunResult;
    }
    return { runId, status: 'RUNNING' } satisfies AIRunResult;
  },

  async stopRun(runId) {
    await manusFetch('/v2/task.stop', {
      method: 'POST',
      body: JSON.stringify({ task_id: runId }),
    });
  },
};
