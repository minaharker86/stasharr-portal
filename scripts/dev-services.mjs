// Configures the development Stash and Whisparr containers from compose.yaml.
// Safe to run repeatedly: anything already configured is left alone.
import { loadEnv, request, run, stashUrl, whisparrApiKey, whisparrUrl } from './lib/dev.mjs';

loadEnv();

await run(async () => {
  // Both run to completion so one failure does not hide the other.
  const results = await Promise.allSettled([setUpStash(), setUpWhisparr()]);
  const failures = results.filter((result) => result.status === 'rejected');
  if (failures.length > 0) {
    throw new Error(failures.map((failure) => failure.reason.message).join('\n'));
  }
});

async function setUpStash() {
  const status = await stashQuery('{ systemStatus { status } }');
  if (status === null) {
    console.log('Stash: has a login, so it is already configured.');
    return;
  }
  if (status.systemStatus.status !== 'SETUP') {
    console.log('Stash: already configured.');
    return;
  }

  // These paths match the volumes in compose.yaml.
  await stashQuery('mutation ($input: SetupInput!) { setup(input: $input) }', {
    input: {
      configLocation: '/root/.stash/config.yml',
      databaseFile: '/root/.stash/stash-go.sqlite',
      stashes: [{ path: '/data', excludeVideo: false, excludeImage: false }],
      generatedLocation: '/generated',
      cacheLocation: '/cache',
      storeBlobsInDatabase: false,
      blobsLocation: '/blobs',
    },
  });
  console.log('Stash: setup complete, using /data as the library.');
}

async function stashQuery(query, variables) {
  const { status, body } = await request('Stash', `${stashUrl()}/graphql`, {
    method: 'POST',
    body: { query, variables },
    allow: [401, 403],
  });
  if (status === 401 || status === 403) {
    return null;
  }
  if (body?.errors?.length) {
    throw new Error(`Stash: ${body.errors[0].message}`);
  }
  return body.data;
}

async function setUpWhisparr() {
  const url = `${whisparrUrl()}/api/v3/rootfolder`;
  const headers = { 'X-Api-Key': whisparrApiKey() };

  const { body: folders } = await request('Whisparr', url, { headers });
  if (folders.length > 0) {
    console.log('Whisparr: already has a root folder.');
    return;
  }

  await request('Whisparr', url, { method: 'POST', headers, body: { path: '/data' } });
  console.log('Whisparr: added /data as the root folder.');
}
