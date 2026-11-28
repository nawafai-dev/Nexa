import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';

const script = resolve(process.cwd(), 'scripts/preflight-config.mjs');
const nextAuthSecret = 'a'.repeat(32);
const baseEnvironment: NodeJS.ProcessEnv = {
  NEXA_ENVIRONMENT: 'staging',
  APP_URL: 'https://staging.nexa.test',
  NEXTAUTH_URL: 'https://staging.nexa.test',
  NEXTAUTH_SECRET: nextAuthSecret,
  DATABASE_URL:
    'postgresql://nexa_staging_app:password@db.nexa.test:5432/nexa_staging',
  HERMES_BASE_URL: 'https://hermes.nexa.test',
  HERMES_API_KEY: 'hermes-test-key',
  HERMES_REQUEST_TIMEOUT_MS: '10000',
  CHROMA_URL: 'https://chroma.nexa.test',
  CHROMA_TENANT: 'nexa_staging',
  CHROMA_DATABASE: 'nexa_staging',
  SMTP_HOST: 'smtp.nexa.test',
  SMTP_PORT: '587',
  SMTP_USER: 'nexa-staging',
  SMTP_PASSWORD: 'smtp-test-password',
  SMTP_FROM: 'Nexa Staging <noreply@nexa.test>',
  NEXT_PUBLIC_SENTRY_DSN: 'https://public@sentry.nexa.test/1',
  NEXT_PUBLIC_SENTRY_ENVIRONMENT: 'staging',
  NEXT_PUBLIC_SENTRY_RELEASE: 'nexa@stage-test',
};

function preflight(overrides: NodeJS.ProcessEnv = {}) {
  return spawnSync(process.execPath, [script, 'staging'], {
    cwd: process.cwd(),
    env: { ...process.env, ...baseEnvironment, ...overrides },
    encoding: 'utf8',
  });
}

describe('Nexa runtime configuration preflight', () => {
  test('accepts a complete isolated staging configuration', () => {
    const run = preflight();
    expect(run.status).toBe(0);
    expect(run.stdout).toContain('preflight passed for staging');
  });

  test('rejects missing provider secrets without printing their value', () => {
    const run = preflight({
      HERMES_API_KEY: '',
      SMTP_PASSWORD: 'never-print-this',
    });
    expect(run.status).toBe(1);
    expect(run.stderr).toContain('HERMES_API_KEY is required');
    expect(run.stderr).not.toContain('never-print-this');
  });
});
