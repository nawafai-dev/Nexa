import { scrubSentryEvent } from '@/lib/sentry-scrub';

describe('Nexa Sentry data filtering', () => {
  test('redacts request credentials, identities, and task input before monitoring', () => {
    const event = scrubSentryEvent({
      request: {
        headers: {
          authorization: 'Bearer private-token',
          cookie: 'session=private',
          'x-request-id': 'safe-request-id',
        },
        cookies: { session: 'private' },
        data: { input: 'private prompt' },
      },
      user: { email: 'person@example.test', id: 'safe-user-id' },
      extra: {
        apiKey: 'private-key',
        result: 'safe-result',
        nested: { password: 'private-password' },
      },
    });

    expect(event.request).toMatchObject({
      cookies: '[redacted]',
      data: '[redacted]',
      headers: {
        authorization: '[redacted]',
        cookie: '[redacted]',
        'x-request-id': 'safe-request-id',
      },
    });
    expect(event.user).toMatchObject({
      email: '[redacted]',
      id: 'safe-user-id',
    });
    expect(event.extra).toMatchObject({
      apiKey: '[redacted]',
      result: 'safe-result',
      nested: { password: '[redacted]' },
    });
  });
});
