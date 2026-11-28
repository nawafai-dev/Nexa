import dns from 'node:dns/promises';
import net from 'node:net';

function isBlockedIp(ip: string) {
  if (net.isIPv4(ip)) {
    const [a, b] = ip.split('.').map(Number);
    return (
      a === 10 ||
      a === 127 ||
      a === 0 ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 100 && b >= 64 && b <= 127) ||
      (a === 198 && (b === 18 || b === 19)) ||
      a >= 224
    );
  }
  const x = ip.toLowerCase();
  if (x.startsWith('::ffff:')) return isBlockedIp(x.slice('::ffff:'.length));
  return (
    x === '::1' ||
    x === '::' ||
    x.startsWith('fc') ||
    x.startsWith('fd') ||
    x.startsWith('fe8') ||
    x.startsWith('fe9') ||
    x.startsWith('fea') ||
    x.startsWith('feb')
  );
}

export async function assertSafeExternalUrl(raw: string) {
  const url = new URL(raw);
  if (!['http:', 'https:'].includes(url.protocol))
    throw new Error('Only HTTP(S) URLs are allowed');
  if (process.env.NODE_ENV === 'production' && url.protocol !== 'https:')
    throw new Error('HTTPS URLs are required in production');
  if (url.username || url.password)
    throw new Error('Credentials in URLs are not allowed');
  const host = url.hostname.toLowerCase();
  if (
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host === 'metadata.google.internal' ||
    host === 'metadata.google' ||
    host === 'instance-data' ||
    host === 'instance-data.ec2.internal'
  ) {
    throw new Error('Local/internal hosts are not allowed');
  }
  if (net.isIP(host) && isBlockedIp(host))
    throw new Error('Private or reserved IP addresses are not allowed');
  const records = await dns.lookup(host, { all: true });
  if (!records.length || records.some((r) => isBlockedIp(r.address))) {
    throw new Error('URL resolves to a private or reserved network');
  }
  return url;
}
