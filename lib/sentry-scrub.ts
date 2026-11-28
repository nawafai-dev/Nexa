type SentryLikeEvent = {
  request?: unknown;
  user?: unknown;
  extra?: unknown;
  contexts?: unknown;
};

type UnknownRecord = Record<string, unknown>;

const SENSITIVE_KEY =
  /authorization|cookie|password|secret|token|api[-_]?key|prompt|input|email|ip_address/i;

function asRecord(value: unknown): UnknownRecord | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as UnknownRecord)
    : null;
}

function scrubRecord(value: unknown, depth = 0): void {
  const record = asRecord(value);
  if (!record || depth > 4) return;

  for (const [key, nested] of Object.entries(record)) {
    if (SENSITIVE_KEY.test(key)) {
      record[key] = '[redacted]';
      continue;
    }
    if (Array.isArray(nested)) {
      nested.forEach((item) => scrubRecord(item, depth + 1));
    } else {
      scrubRecord(nested, depth + 1);
    }
  }
}

export function scrubSentryEvent<T extends SentryLikeEvent>(event: T): T {
  const request = asRecord(event.request);
  if (request) {
    request.data = '[redacted]';
    request.cookies = '[redacted]';
    scrubRecord(request.headers);
  }
  scrubRecord(event.user);
  scrubRecord(event.extra);
  scrubRecord(event.contexts);
  return event;
}
