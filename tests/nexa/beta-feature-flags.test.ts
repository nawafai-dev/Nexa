const featureVariables = [
  'FEATURE_TEAM_SSO',
  'FEATURE_TEAM_DSYNC',
  'FEATURE_TEAM_WEBHOOK',
  'FEATURE_TEAM_API_KEY',
  'FEATURE_TEAM_PAYMENTS',
  'FEATURE_TEAM_DELETION',
  'STRIPE_SECRET_KEY',
  'STRIPE_WEBHOOK_SECRET',
] as const;

const original = Object.fromEntries(
  featureVariables.map((name) => [name, process.env[name]])
);

function loadEnvironment() {
  jest.resetModules();
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  return require('../../lib/env')
    .default as typeof import('../../lib/env').default;
}

describe('Nexa Beta feature flags', () => {
  beforeEach(() => {
    for (const name of featureVariables) delete process.env[name];
  });

  afterAll(() => {
    for (const name of featureVariables) {
      const value = original[name];
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  });

  test('hides deferred integrations by default', () => {
    const env = loadEnvironment();
    expect(env.teamFeatures).toMatchObject({
      sso: false,
      dsync: false,
      webhook: false,
      apiKey: false,
      payments: false,
      deleteTeam: false,
      auditLog: true,
    });
  });

  test('requires an explicit flag and complete Stripe credentials for payments', () => {
    process.env.FEATURE_TEAM_PAYMENTS = 'true';
    let env = loadEnvironment();
    expect(env.teamFeatures.payments).toBe(false);

    process.env.STRIPE_SECRET_KEY = 'stripe-secret';
    process.env.STRIPE_WEBHOOK_SECRET = 'stripe-webhook-secret';
    env = loadEnvironment();
    expect(env.teamFeatures.payments).toBe(true);
  });
});
