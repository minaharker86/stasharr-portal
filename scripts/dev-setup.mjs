// Creates the Stasharr admin account and connects the development services.
// Reads the DEV_ADMIN_* and CATALOG_* values from .env. The API must be running.
// Safe to run repeatedly: configured integrations are left alone.
// With --wait, waits for the API to start first.
import { setTimeout as sleep } from 'node:timers/promises';
import { env, loadEnv, request, run, stashUrl, whisparrApiKey, whisparrUrl } from './lib/dev.mjs';

const CATALOG_URLS = {
  STASHDB: 'https://stashdb.org/graphql',
  FANSDB: 'https://fansdb.cc/graphql',
};

loadEnv();

const apiUrl = env('STASHARR_URL', `http://localhost:${env('PORT', '3000')}`);
let cookie = '';

await run(async () => {
  const catalogProvider = env('CATALOG_PROVIDER', 'STASHDB').toUpperCase();
  if (!CATALOG_URLS[catalogProvider]) {
    throw new Error('CATALOG_PROVIDER must be STASHDB or FANSDB.');
  }

  if (process.argv.includes('--wait')) {
    await waitForApi();
  }
  await signIn();

  const { body: integrations } = await api('/api/integrations');
  const existing = new Map(integrations.map((integration) => [integration.type, integration]));
  const failures = [];

  await connect('STASH', { baseUrl: stashUrl() });
  await connect('WHISPARR', { baseUrl: whisparrUrl(), apiKey: whisparrApiKey() });
  await connectCatalog();

  const { body: setup } = await api('/api/setup/status');
  await api('/api/auth/logout', {});
  if (failures.length > 0) {
    throw new Error(failures.join('\n'));
  }
  console.log(
    setup.setupComplete
      ? 'Stasharr setup is complete.'
      : 'Stasharr setup is not complete yet. Finish it in the web app.',
  );

  async function connectCatalog() {
    const saved = Object.keys(CATALOG_URLS).find((type) => existing.get(type)?.baseUrl);
    if (saved && saved !== catalogProvider) {
      console.log(`${saved}: already chosen as the catalog provider, left alone.`);
      return;
    }
    const apiKey = env('CATALOG_API_KEY');
    if (!apiKey && existing.get(catalogProvider)?.status !== 'CONFIGURED') {
      console.log(`${catalogProvider}: skipped, because CATALOG_API_KEY is not set in .env.`);
      return;
    }
    await connect(catalogProvider, { baseUrl: CATALOG_URLS[catalogProvider], apiKey });
  }

  async function connect(type, settings) {
    const current = existing.get(type);
    if (current?.status === 'CONFIGURED') {
      console.log(`${type}: already configured.`);
      return;
    }
    if (current?.baseUrl && current.baseUrl !== settings.baseUrl) {
      console.log(`${type}: has a different address saved (${current.baseUrl}), left alone.`);
      return;
    }

    // The same call as "Save & Test" in the web app.
    const { body } = await api(`/api/integrations/${type}/test`, settings);
    if (body.status === 'CONFIGURED') {
      console.log(`${type}: connected.`);
    } else {
      failures.push(`${type}: connection failed: ${body.lastErrorMessage}`);
    }
  }
});

async function waitForApi() {
  const deadline = Date.now() + 120_000;
  while (Date.now() < deadline) {
    try {
      await api('/api/v1/status');
      return;
    } catch {
      await sleep(1000);
    }
  }
  throw new Error(`Stasharr: the API did not respond at ${apiUrl} within 2 minutes.`);
}

async function signIn() {
  const { body: status } = await api('/api/auth/status');
  const username = env('DEV_ADMIN_USERNAME', 'admin');
  const password = env('DEV_ADMIN_PASSWORD');
  if (!password) {
    throw new Error('Set DEV_ADMIN_PASSWORD in .env. It needs at least 12 characters.');
  }

  const path = status.bootstrapRequired ? '/api/auth/bootstrap' : '/api/auth/login';
  const { headers } = await api(path, { username, password });
  cookie = headers
    .getSetCookie()
    .map((value) => value.split(';')[0])
    .join('; ');
  console.log(
    status.bootstrapRequired
      ? `Admin: created the account "${username}".`
      : `Admin: signed in as "${username}".`,
  );
}

function api(path, body) {
  return request('Stasharr', `${apiUrl}${path}`, {
    method: body ? 'POST' : 'GET',
    headers: cookie ? { Cookie: cookie } : {},
    body,
  });
}
