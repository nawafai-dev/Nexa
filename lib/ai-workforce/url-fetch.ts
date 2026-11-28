import { assertSafeExternalUrl } from './ssrf';

const MAX_BYTES = 2 * 1024 * 1024;

export async function fetchSafeTextUrl(raw: string) {
  let url = await assertSafeExternalUrl(raw);
  for (let i = 0; i < 3; i++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10_000);
    try {
      const response = await fetch(url, {
        redirect: 'manual',
        signal: controller.signal,
        headers: {
          'User-Agent': 'Nexa-KnowledgeFetcher/1.0',
          Accept: 'text/html,text/plain,application/xhtml+xml',
        },
      });
      if ([301, 302, 303, 307, 308].includes(response.status)) {
        const location = response.headers.get('location');
        if (!location) throw new Error('Redirect without location');
        url = await assertSafeExternalUrl(new URL(location, url).toString());
        continue;
      }
      if (!response.ok)
        throw new Error(`Remote source returned ${response.status}`);
      const type = response.headers.get('content-type') || '';
      if (!/(text\/|application\/(xhtml\+xml|json))/.test(type))
        throw new Error('URL must return text or HTML content');
      const length = Number(response.headers.get('content-length') || 0);
      if (length > MAX_BYTES) throw new Error('Remote document is too large');
      const text = await response.text();
      if (Buffer.byteLength(text, 'utf8') > MAX_BYTES)
        throw new Error('Remote document is too large');
      return {
        url: url.toString(),
        content: text
          .replace(/<script[\s\S]*?<\/script>/gi, ' ')
          .replace(/<style[\s\S]*?<\/style>/gi, ' ')
          .replace(/<[^>]+>/g, ' ')
          .replace(/\s+/g, ' ')
          .trim(),
      };
    } finally {
      clearTimeout(timer);
    }
  }
  throw new Error('Too many redirects');
}
