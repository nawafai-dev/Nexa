import { sendApiError } from '@/lib/ai-workforce/api-error';

function createResponse() {
  const response = {
    statusCode: 0,
    body: undefined as unknown,
    status(code: number) {
      this.statusCode = code;
      return this;
    },
    json(body: unknown) {
      this.body = body;
      return body;
    },
  };
  return response;
}

describe('Nexa API error responses', () => {
  test('does not expose internal messages in server errors', () => {
    const logSpy = jest.spyOn(console, 'error').mockImplementation();
    const response = createResponse();
    sendApiError(
      { headers: { 'x-request-id': 'security-test-request' } },
      response,
      new Error('database password=do-not-leak'),
      'Safe fallback'
    );

    expect(response.statusCode).toBe(500);
    expect(response.body).toEqual({
      error: { message: 'Safe fallback', requestId: 'security-test-request' },
    });
    expect(logSpy).toHaveBeenCalled();
    logSpy.mockRestore();
  });

  test('preserves approved client errors without changing their status', () => {
    const response = createResponse();
    const error = Object.assign(new Error('Input is invalid'), { status: 400 });
    sendApiError({}, response, error);

    expect(response.statusCode).toBe(400);
    expect(response.body).toMatchObject({
      error: { message: 'Input is invalid' },
    });
  });
});
