// Shared helpers for the development setup scripts.
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const ENV_FILE = fileURLToPath(new URL('../../.env', import.meta.url));

// Variables already set in the shell win over .env, as they do in Compose.
export function loadEnv() {
  if (existsSync(ENV_FILE)) {
    process.loadEnvFile(ENV_FILE);
  }
}

export const env = (name, fallback = '') => process.env[name]?.trim() || fallback;

// The defaults match compose.yaml.
export const stashUrl = () => `http://localhost:${env('STASH_HOST_PORT', '9999')}`;
export const whisparrUrl = () => `http://localhost:${env('WHISPARR_HOST_PORT', '6969')}`;
export const whisparrApiKey = () => env('WHISPARR_API_KEY', '0123456789abcdef0123456789abcdef');

export async function request(service, url, { method = 'GET', headers = {}, body, allow = [] } = {}) {
  let response;
  try {
    response = await fetch(url, {
      method,
      headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...headers },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(30_000),
    });
  } catch (error) {
    const reason = error.cause?.code ?? error.message;
    throw new Error(`${service}: could not reach ${new URL(url).origin} (${reason}).`);
  }

  const text = await response.text();
  let parsed = null;
  try {
    parsed = text ? JSON.parse(text) : null;
  } catch {
    // Some error pages are not JSON.
  }

  if (!response.ok && !allow.includes(response.status)) {
    const detail = parsed?.message ?? parsed?.[0]?.errorMessage ?? response.statusText;
    throw new Error(`${service}: request failed with ${response.status}: ${[detail].flat().join(' ')}`);
  }

  return { status: response.status, headers: response.headers, body: parsed };
}

export async function run(main) {
  try {
    await main();
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
