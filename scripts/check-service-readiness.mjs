import nodemailer from 'nodemailer';
import pg from 'pg';
import { validateRuntimeConfig } from './preflight-config.mjs';

const { Client } = pg;
const environment =
  process.argv[2] || process.env.NEXA_ENVIRONMENT || 'development';
const requestTimeoutMs = Number(
  process.env.NEXA_SERVICE_CHECK_TIMEOUT_MS || 5_000
);

function result(service, ok, code) {
  return { service, ok, code };
}

async function fetchWithTimeout(url, options = {}) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), requestTimeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timeout);
  }
}

async function checkPostgres() {
  const client = new Client({
    connectionString: process.env.DATABASE_URL,
    connectionTimeoutMillis: requestTimeoutMs,
  });
  try {
    await client.connect();
    await client.query('SELECT 1');
    return result('postgres', true, 'ready');
  } catch {
    return result('postgres', false, 'unavailable');
  } finally {
    await client.end().catch(() => undefined);
  }
}

async function checkHermes() {
  try {
    const base = new URL(process.env.HERMES_BASE_URL);
    const probe = new URL('/v1/runs/nexa-readiness-probe', base);
    const headers = process.env.HERMES_API_KEY
      ? { Authorization: `Bearer ${process.env.HERMES_API_KEY}` }
      : {};
    const response = await fetchWithTimeout(probe, { headers });
    // A missing probe run is expected. Any HTTP response proves that the API
    // service is reachable; 5xx remains unhealthy.
    return result(
      'hermes',
      response.status < 500,
      response.status < 500 ? 'reachable' : 'server_error'
    );
  } catch {
    return result('hermes', false, 'unavailable');
  }
}

async function checkChroma() {
  try {
    const base = new URL(process.env.CHROMA_URL);
    const heartbeat = await fetchWithTimeout(
      new URL('/api/v2/heartbeat', base)
    );
    if (!heartbeat.ok) return result('chroma', false, 'heartbeat_failed');

    const tenant = encodeURIComponent(process.env.CHROMA_TENANT);
    const database = encodeURIComponent(process.env.CHROMA_DATABASE);
    const collections = await fetchWithTimeout(
      new URL(
        `/api/v2/tenants/${tenant}/databases/${database}/collections`,
        base
      ),
      { headers: { 'Content-Type': 'application/json' } }
    );
    return result(
      'chroma',
      collections.ok,
      collections.ok ? 'ready' : 'namespace_unavailable'
    );
  } catch {
    return result('chroma', false, 'unavailable');
  }
}

async function checkSmtp() {
  if (
    environment === 'development' &&
    ['localhost', '127.0.0.1'].includes(process.env.SMTP_HOST)
  ) {
    for (let attempt = 0; attempt < 5; attempt += 1) {
      try {
        const mailpit = await fetchWithTimeout(
          'http://127.0.0.1:8025/api/v1/info'
        );
        if (mailpit.ok) return result('smtp', true, 'mailpit_ready');
      } catch {
        // Mailpit may still be starting after Docker Compose returns.
      }
      await new Promise((resolve) => setTimeout(resolve, 1_000));
    }
  }
  const transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT),
    ...(process.env.SMTP_USER && process.env.SMTP_PASSWORD
      ? {
          auth: {
            user: process.env.SMTP_USER,
            pass: process.env.SMTP_PASSWORD,
          },
        }
      : {}),
    connectionTimeout: requestTimeoutMs,
    greetingTimeout: requestTimeoutMs,
    socketTimeout: requestTimeoutMs,
  });
  try {
    await transporter.verify();
    return result('smtp', true, 'ready');
  } catch {
    return result('smtp', false, 'unavailable');
  } finally {
    transporter.close();
  }
}

const configurationErrors = validateRuntimeConfig(environment);
if (configurationErrors.length) {
  console.error(
    `Nexa service readiness did not start for ${environment}: invalid configuration.`
  );
  for (const error of configurationErrors) console.error(`- ${error}`);
  process.exitCode = 1;
} else {
  const checks = await Promise.all([
    checkPostgres(),
    checkHermes(),
    checkChroma(),
    checkSmtp(),
  ]);
  for (const check of checks) {
    console.log(
      `${check.service}: ${check.ok ? 'ready' : 'not_ready'} (${check.code})`
    );
  }
  if (checks.some((check) => !check.ok)) process.exitCode = 1;
}
