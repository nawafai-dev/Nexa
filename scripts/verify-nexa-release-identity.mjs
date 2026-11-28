import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const writeIndex = process.argv.indexOf('--write-manifest');
const manifestPath =
  writeIndex >= 0
    ? path.resolve(root, process.argv[writeIndex + 1] || '')
    : null;

const requiredFiles = [
  'pages/index.tsx',
  'public/brand/nexa-logo-lockup.png',
  'public/brand/nexa-mark.png',
  'components/shared/ResourceState.tsx',
  'lib/beta-route-guard.ts',
  'middleware.ts',
  'lib/ai-workforce/hermes-client.ts',
  'pages/api/teams/[slug]/tasks/[taskId]/run.ts',
  'ops/docker/docker-compose.yml',
];

const publicFiles = [
  'pages/index.tsx',
  'components/defaultLanding/HeroSection.tsx',
  'components/defaultLanding/FeatureSection.tsx',
  'locales/en/common.json',
  'locales/ar/common.json',
];

const forbiddenMarkers = [
  /Enterprise SaaS Starter Kit/i,
  /github\.com\/boxyhq\/saas-starter-kit/i,
  /Lorem Ipsum is simply dummy text/i,
  /USD 30k \/ month/i,
];

const missing = requiredFiles.filter(
  (file) => !fs.existsSync(path.join(root, file))
);
if (missing.length) {
  console.error(
    `Nexa release identity check failed: missing required files: ${missing.join(', ')}`
  );
  process.exit(1);
}

const landing = fs.readFileSync(path.join(root, 'pages/index.tsx'), 'utf8');
if (
  !landing.includes('/brand/nexa-logo-lockup.png') ||
  !landing.includes('nexa-logo-alt')
) {
  console.error(
    'Nexa release identity check failed: public page does not use the approved Nexa logo.'
  );
  process.exit(1);
}

const violations = [];
for (const file of publicFiles) {
  const absolute = path.join(root, file);
  if (!fs.existsSync(absolute)) continue;
  const content = fs.readFileSync(absolute, 'utf8');
  for (const marker of forbiddenMarkers) {
    if (marker.test(content)) violations.push(`${file}: ${marker}`);
  }
}
if (violations.length) {
  console.error(
    `Nexa release identity check failed: legacy BoxyHQ markers found in public UI:\n${violations.join('\n')}`
  );
  process.exit(1);
}

const hash = crypto.createHash('sha256');
for (const file of requiredFiles.concat(publicFiles).sort()) {
  const absolute = path.join(root, file);
  if (fs.existsSync(absolute)) {
    hash.update(file);
    hash.update(fs.readFileSync(absolute));
  }
}

const manifest = {
  schemaVersion: 1,
  product: 'Nexa',
  releaseSurface: 'Nexa Beta UI + Hermes/Chroma Docker',
  identityFingerprint: hash.digest('hex'),
  requiredFiles,
  verifiedAt: new Date().toISOString(),
};

if (manifestPath) {
  fs.mkdirSync(path.dirname(manifestPath), { recursive: true });
  fs.writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, {
    mode: 0o644,
  });
}
console.log(JSON.stringify(manifest));
