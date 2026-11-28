import { randomUUID } from 'node:crypto';

type RequestLike = { headers?: Record<string, string | string[] | undefined> };
type ResponseLike = {
  status: (statusCode: number) => { json: (body: unknown) => unknown };
};

type ErrorWithStatus = Error & { status?: number };

function requestIdFrom(request: RequestLike) {
  const header = request.headers?.['x-request-id'];
  if (typeof header === 'string' && header.length <= 128) return header;
  return randomUUID();
}

export function sendApiError(
  request: RequestLike,
  response: ResponseLike,
  error: unknown,
  fallbackMessage = 'Request failed'
) {
  const requestId = requestIdFrom(request);
  const candidateStatus = Number(
    (error as ErrorWithStatus | undefined)?.status
  );
  const status =
    Number.isInteger(candidateStatus) &&
    candidateStatus >= 400 &&
    candidateStatus < 500
      ? candidateStatus
      : 500;
  const message =
    status < 500 && error instanceof Error && error.message
      ? error.message
      : fallbackMessage;

  if (status === 500) {
    console.error('Nexa API request failed', { requestId, error });
  }

  return response.status(status).json({ error: { message, requestId } });
}
