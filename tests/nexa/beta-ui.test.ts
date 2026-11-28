import fs from 'fs';
import path from 'path';
import { getDisabledBetaRedirect } from '../../lib/beta-route-guard';

const root = path.resolve(__dirname, '..', '..');
const read = (relativePath: string) =>
  fs.readFileSync(path.join(root, relativePath), 'utf8');
const deferredRoutes = new Map<string, boolean>([
  ['products', false],
  ['customers', false],
  ['billing', false],
]);

describe('Nexa Beta interface readiness', () => {
  test('ships a real Nexa icon, manifest, and social image', () => {
    for (const relativePath of [
      'public/brand/nexa-logo-lockup.png',
      'public/brand/nexa-mark.png',
      'public/favicon.ico',
      'public/icon-192.png',
      'public/icon-512.png',
      'public/apple-touch-icon.png',
      'public/og-nexa.png',
      'public/site.webmanifest',
    ]) {
      expect(fs.existsSync(path.join(root, relativePath))).toBe(true);
    }
    expect(read('public/site.webmanifest')).toContain('"name": "Nexa"');
  });

  test('renders the approved brand asset in the hero and does not expose pricing', () => {
    const hero = read('components/defaultLanding/HeroSection.tsx');
    const home = read('pages/index.tsx');
    expect(hero).toContain('/brand/nexa-logo-lockup.png');
    expect(hero).not.toContain('/logo.svg');
    expect(home).not.toContain('PricingSection');
    expect(home).not.toContain('FAQSection');
  });

  test.each([
    'pages/teams/[slug]/employees/index.tsx',
    'pages/teams/[slug]/tasks/index.tsx',
    'pages/teams/[slug]/knowledge/index.tsx',
    'pages/teams/[slug]/approvals.tsx',
  ])('%s uses the common loading, empty, and error states', (page) => {
    expect(read(page)).toContain('ResourceState');
  });

  test('sets RTL from the server document through client toast placement and form styles', () => {
    const document = read('pages/_document.tsx');
    const app = read('pages/_app.tsx');
    const styles = read('styles/globals.css');
    expect(document).toContain("dir={isRtl ? 'rtl' : 'ltr'}");
    expect(app).toContain(
      "document.documentElement.dir = isRtl ? 'rtl' : 'ltr'"
    );
    expect(app).toContain("position={isRtl ? 'top-left' : 'top-right'}");
    expect(styles).toContain("html[dir='rtl'] input");
  });

  test('redirects deferred Beta pages including the Arabic locale', () => {
    expect(
      getDisabledBetaRedirect(
        ' /teams/acme/products'.trim(),
        'https://nexa.test',
        deferredRoutes
      )?.pathname
    ).toBe('/teams/acme/overview');
    expect(
      getDisabledBetaRedirect(
        '/teams/acme/customers',
        'https://nexa.test',
        deferredRoutes
      )?.pathname
    ).toBe('/teams/acme/overview');
    expect(
      getDisabledBetaRedirect(
        '/ar/teams/acme/products',
        'https://nexa.test',
        deferredRoutes
      )?.pathname
    ).toBe('/ar/teams/acme/overview');
    expect(
      getDisabledBetaRedirect(
        '/teams/acme/tasks',
        'https://nexa.test',
        deferredRoutes
      )
    ).toBeNull();
  });
});
