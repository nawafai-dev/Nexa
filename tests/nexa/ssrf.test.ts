import { assertSafeExternalUrl } from '@/lib/ai-workforce/ssrf';

describe('Nexa SSRF protection', () => {
  test('rejects localhost', async () => {
    await expect(
      assertSafeExternalUrl('http://localhost:8080')
    ).rejects.toThrow();
  });
  test('rejects loopback IP', async () => {
    await expect(assertSafeExternalUrl('http://127.0.0.1')).rejects.toThrow();
  });
  test('rejects non-http schemes', async () => {
    await expect(assertSafeExternalUrl('file:///etc/passwd')).rejects.toThrow();
  });

  test('rejects IPv4 loopback mapped into IPv6', async () => {
    await expect(
      assertSafeExternalUrl('http://[::ffff:127.0.0.1]')
    ).rejects.toThrow();
  });

  test('rejects cloud metadata hostnames', async () => {
    await expect(
      assertSafeExternalUrl('http://metadata.google.internal')
    ).rejects.toThrow();
    await expect(
      assertSafeExternalUrl('http://instance-data.ec2.internal')
    ).rejects.toThrow();
  });

  test('requires HTTPS in production', async () => {
    const originalNodeEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = 'production';
    await expect(assertSafeExternalUrl('http://example.com')).rejects.toThrow();
    process.env.NODE_ENV = originalNodeEnv;
  });
});
