import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const allowedEnvironments = new Set(['development', 'staging', 'production']);
const environment =
  process.argv[2] || process.env.NEXA_ENVIRONMENT || 'development';

function isConfigured(value) {
  if (!value || !value.trim()) return false;
  const normalized = value.trim().toLowerCase();
  return !(
    normalized.includes('example.invalid') ||
    normalized.includes('change-me') ||
    normalized.startsWith('<') ||
    normalized.startsWith('replace-')
  );
}

function safeUrl(
  variable,
  errors,
  { httpsRequired = false, allowPublicDsnUser = false } = {}
) {
  const value = process.env[variable];
  if (!isConfigured(value)) {
    errors.push(`${variable} is required`);
    return;
  }
  try {
    const url = new URL(value);
    if (!['http:', 'https:'].includes(url.protocol)) {
      errors.push(`${variable} must use HTTP or HTTPS`);
      return;
    }
    if (httpsRequired && url.protocol !== 'https:') {
      errors.push(`${variable} must use HTTPS outside development`);
    }
    if ((url.username || url.password) && !allowPublicDsnUser) {
      errors.push(`${variable} must not embed credentials in its URL`);
    }
  } catch {
    errors.push(`${variable} must be a valid URL`);
  }
}

function databaseUrl(errors, strict) {
  const value = process.env.DATABASE_URL;
  if (!isConfigured(value)) {
    errors.push('DATABASE_URL is required');
    return;
  }
  try {
    const url = new URL(value);
    if (!['postgres:', 'postgresql:'].includes(url.protocol)) {
      errors.push('DATABASE_URL must be a PostgreSQL URL');
      return;
    }
    if (strict && ['postgres', 'root', 'admin'].includes(url.username)) {
      errors.push('DATABASE_URL must use a non-owner application role');
    }
  } catch {
    errors.push('DATABASE_URL must be a valid PostgreSQL URL');
  }
}

function allOrNone(errors, variables, label, required) {
  const configured = variables.filter((variable) =>
    isConfigured(process.env[variable])
  );
  if (required && configured.length !== variables.length) {
    errors.push(`${label} is required in this environment`);
  } else if (configured.length > 0 && configured.length !== variables.length) {
    errors.push(`${label} must be configured as a complete set`);
  }
}

export function validateRuntimeConfig(targetEnvironment = environment) {
  const errors = [];
  if (!allowedEnvironments.has(targetEnvironment)) {
    return [
      `NEXA_ENVIRONMENT must be one of: ${[...allowedEnvironments].join(', ')}`,
    ];
  }

  const strict = targetEnvironment !== 'development';
  for (const variable of ['APP_URL', 'NEXTAUTH_URL']) {
    safeUrl(variable, errors, { httpsRequired: strict });
  }
  databaseUrl(errors, strict);

  if (
    strict &&
    (!isConfigured(process.env.NEXTAUTH_SECRET) ||
      process.env.NEXTAUTH_SECRET.length < 32)
  ) {
    errors.push(
      'NEXTAUTH_SECRET must contain at least 32 characters outside development'
    );
  }

  for (const variable of ['HERMES_BASE_URL', 'CHROMA_URL']) {
    safeUrl(variable, errors, { httpsRequired: strict });
  }
  if (strict && !isConfigured(process.env.HERMES_API_KEY)) {
    errors.push('HERMES_API_KEY is required outside development');
  }
  for (const variable of ['CHROMA_TENANT', 'CHROMA_DATABASE']) {
    if (!isConfigured(process.env[variable]))
      errors.push(`${variable} is required`);
    if (
      strict &&
      /^default_(tenant|database)$/i.test(process.env[variable] || '')
    ) {
      errors.push(
        `${variable} must not use a Chroma default namespace outside development`
      );
    }
  }

  const timeout = Number(process.env.HERMES_REQUEST_TIMEOUT_MS || 10_000);
  if (!Number.isInteger(timeout) || timeout < 1_000 || timeout > 60_000) {
    errors.push(
      'HERMES_REQUEST_TIMEOUT_MS must be an integer between 1000 and 60000'
    );
  }

  allOrNone(
    errors,
    ['SMTP_HOST', 'SMTP_PORT', 'SMTP_FROM'],
    'SMTP configuration',
    strict
  );
  if (strict) {
    allOrNone(
      errors,
      ['SMTP_HOST', 'SMTP_PORT', 'SMTP_USER', 'SMTP_PASSWORD', 'SMTP_FROM'],
      'SMTP authentication',
      true
    );
  }
  const smtpPort = Number(process.env.SMTP_PORT);
  if (
    isConfigured(process.env.SMTP_PORT) &&
    (!Number.isInteger(smtpPort) || smtpPort < 1 || smtpPort > 65535)
  ) {
    errors.push('SMTP_PORT must be a valid port number');
  }

  if (strict || isConfigured(process.env.NEXT_PUBLIC_SENTRY_DSN)) {
    safeUrl('NEXT_PUBLIC_SENTRY_DSN', errors, {
      httpsRequired: strict,
      allowPublicDsnUser: true,
    });
  }
  for (const variable of [
    'NEXT_PUBLIC_SENTRY_ENVIRONMENT',
    'NEXT_PUBLIC_SENTRY_RELEASE',
  ]) {
    if (strict && !isConfigured(process.env[variable])) {
      errors.push(`${variable} is required outside development`);
    }
  }

  return errors;
}

const invokedDirectly =
  Boolean(process.argv[1]) &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (invokedDirectly) {
  const errors = validateRuntimeConfig();
  if (errors.length) {
    console.error(`Nexa configuration preflight failed for ${environment}:`);
    for (const error of errors) console.error(`- ${error}`);
    process.exitCode = 1;
  } else {
    console.log(`Nexa configuration preflight passed for ${environment}.`);
  }
}
