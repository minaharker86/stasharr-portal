import type { IndexingJobStatusResponse } from '../../core/api/indexing.types';
import { reply } from '../../testing/api';
import { HEALTH, buildSetupStatus } from '../../testing/fixtures';
import { byTestId, openPage, settle, toasts } from '../../testing/open-page';
import { formatDuration, formatRunReason } from './indexing-jobs';

const STATUS = 'GET /api/v1/status';

describe('settings', () => {
  it('keeps the frame while moving between the sections', async () => {
    const { wrapper, url } = await openPage('/settings', { [STATUS]: HEALTH });
    const frame = wrapper.get('.settings-shell').element;
    expect(wrapper.get(byTestId('settings-nav-overview')).classes()).toContain('active');
    await wrapper.get(byTestId('settings-nav-about')).trigger('click');
    await settle();
    expect(url()).toBe('/settings/about');
    expect(wrapper.get('.settings-shell').element).toBe(frame);
    expect(wrapper.findAll('.settings-nav .active').map((link) => link.text())).toEqual(['About']);
  });

  it('shows on the overview what needs attention', async () => {
    const { wrapper } = await openPage('/settings', {
      [STATUS]: HEALTH,
      'GET /api/setup/status': { ...buildSetupStatus({ stash: false }), setupComplete: true },
    });
    expect(wrapper.get('.hero-card').text()).toContain('2 of 3 required services ready');
    expect(wrapper.get('.status-pill').text()).toBe('Needs attention');
    expect(wrapper.get('.hero-meta').text()).toContain('1.2.3');
  });

  it('does not call the services healthy when their status is unknown', async () => {
    const { api, wrapper, router } = await openPage('/settings/about', { [STATUS]: HEALTH });
    api.routes['GET /api/setup/status'] = reply(500);
    await router.push('/settings');
    await settle();
    expect(wrapper.get('.hero-card').text()).toContain('Required service status unavailable');
    expect(wrapper.get('.hero-card').text()).not.toContain('Healthy');
    expect(wrapper.get('.status-pill').classes()).toContain('tone-warn');
  });

  it('shows the version and the links of the project', async () => {
    const { wrapper } = await openPage('/settings/about', { [STATUS]: HEALTH });
    expect(wrapper.get('.meta-grid').text()).toContain('1.2.3');
    expect(wrapper.findAll('.link-list a').map((link) => link.attributes('href'))).toEqual([
      'https://github.com/minaharker86/stasharr-portal',
      'https://github.com/minaharker86/stasharr-portal#self-hosted-quick-start',
      'https://github.com/minaharker86/stasharr-portal/releases',
      'https://github.com/enymawse/stasharr-portal',
    ]);
  });
});

describe('account settings', () => {
  const CHANGE = 'POST /api/auth/change-password';
  const NEXT = 'a-new-password';

  async function open(response?: unknown) {
    const page = await openPage('/settings/account', { [CHANGE]: response });
    const { wrapper } = page;
    const inputs = () => wrapper.findAll<HTMLInputElement>('.account-card input');
    const change = async (...values: string[]) => {
      for (const [index, value] of values.entries()) {
        await inputs()[index].setValue(value);
      }
      await wrapper.get('.account-card form').trigger('submit');
      await settle();
    };
    const messages = () =>
      wrapper.findAll('.account-card .p-message').map((message) => message.text());
    return { ...page, inputs, change, messages };
  }

  it('changes the password and empties the form', async () => {
    const { api, inputs, change, messages, wrapper } = await open(reply(204));
    expect(wrapper.get('.identity-pill').text()).toBe('admin');
    await change('old', NEXT, NEXT);
    expect(api.callsTo(CHANGE)[0].body).toEqual({ currentPassword: 'old', newPassword: NEXT });
    expect(messages()).toEqual(['Password updated. Other sessions were signed out.']);
    expect(inputs().map(({ element }) => element.value)).toEqual(['', '', '']);
  });

  it.each([
    ['', NEXT, NEXT, 'Enter your current password.'],
    ['old', 'short', 'short', 'Password must be 12 to 128 characters.'],
    ['old', NEXT, 'other', 'New password and confirmation must match.'],
  ])('explains an invalid form (%j, %j, %j)', async (current, next, confirmation, message) => {
    const { api, change, messages } = await open();
    await change(current, next, confirmation);
    expect(messages()).toEqual([message]);
    expect(api.callsTo(CHANGE)).toHaveLength(0);
  });

  it('stays signed in after a wrong password', async () => {
    const { url, change, messages } = await open(reply(401));
    await change('wrong', NEXT, NEXT);
    expect(messages()).toEqual(['Current password is incorrect.']);
    expect(url()).toBe('/settings/account');
  });
});

describe('indexing settings', () => {
  const LOAD = 'GET /api/indexing/status';
  const SYNC = 'POST /api/indexing/sync';

  const job = (
    jobName: string,
    overrides: Partial<IndexingJobStatusResponse> = {},
  ): IndexingJobStatusResponse => ({
    jobName,
    status: 'SUCCEEDED',
    startedAt: null,
    finishedAt: null,
    leaseUntil: null,
    cursor: null,
    lastError: null,
    lastSuccessAt: null,
    lastDurationMs: 4_000,
    processedCount: 12,
    updatedCount: 5,
    lastRunReason: 'interval',
    ...overrides,
  });
  const status = (...jobs: IndexingJobStatusResponse[]) => ({
    totals: {
      indexedScenes: 240,
      acquisitionTrackedScenes: 28,
      metadataBacklogScenes: 9,
      metadataHydration: { pending: 7, retryable: 2 },
    },
    freshness: {
      indexStatusMaxAgeMs: 30 * 60_000,
      requestRowsFresh: true,
      whisparrMoviesFresh: true,
      stashAvailabilityFresh: false,
      canResolveUnknownScenesAsNotRequested: true,
      lastIndexWriteAt: null,
      acquisitionCountsSource: 'scene-index-summary',
    },
    jobs,
  });
  const QUEUE = job('scene-index-whisparr-queue');

  it('shows the totals and the jobs', async () => {
    const { wrapper } = await openPage('/settings/indexing', {
      [LOAD]: status(
        QUEUE,
        job('scene-index-library-projection', { status: 'FAILED', lastError: 'It broke.' }),
        job('scene-index-something-new'),
      ),
    });
    expect(wrapper.get('.summary-card-hero h2').text()).toBe('Needs Attention');
    expect(wrapper.get('.metric-grid').text()).toContain('240');
    expect(wrapper.get(byTestId('job-scene-index-whisparr-queue')).text()).toContain(
      'Every 30 seconds',
    );
    expect(wrapper.get('.error-block').text()).toContain('It broke.');
    expect(wrapper.get(byTestId('job-scene-index-something-new')).text()).toContain(
      'Something New',
    );
  });

  it('runs one job at a time', async () => {
    let finish!: (value: unknown) => void;
    const { api, wrapper } = await openPage('/settings/indexing', {
      [LOAD]: status(QUEUE),
      [SYNC]: () => new Promise((resolve) => (finish = resolve)),
    });
    const trigger = wrapper.get<HTMLButtonElement>(byTestId('trigger-scene-index-whisparr-queue'));
    const syncAll = wrapper.get<HTMLButtonElement>(byTestId('sync-all'));
    await trigger.trigger('click');
    expect(api.callsTo(SYNC).map(({ params }) => params)).toEqual([{ job: 'queue' }]);
    expect(trigger.text()).toBe('Syncing...');
    expect(syncAll.element.disabled).toBe(true);

    finish(status(QUEUE));
    await settle();
    expect(syncAll.element.disabled).toBe(false);
    expect(toasts()).toEqual(['Whisparr Queue finished']);

    await syncAll.trigger('click');
    expect(api.callsTo(SYNC)[1].params).toEqual({ job: 'all' });
  });

  it('keeps the page when a refresh or a job fails', async () => {
    const { api, wrapper } = await openPage('/settings/indexing', {
      [LOAD]: status(QUEUE),
      [SYNC]: reply(500),
    });
    await wrapper.get(byTestId('sync-all')).trigger('click');
    await settle();
    expect(wrapper.text()).toContain('Failed to run Sync All.');
    api.routes[LOAD] = reply(500);
    await wrapper.get(byTestId('refresh-status')).trigger('click');
    await settle();
    expect(wrapper.text()).toContain('Failed to refresh indexing status.');
    expect(wrapper.find('.jobs-list').exists()).toBe(true);
  });

  it.each([
    [null, 'n/a'],
    [900, '900 ms'],
    [4_000, '4s'],
    [90_000, '1m 30s'],
    [3_600_000, '1h'],
    [5_400_000, '1h 30m'],
  ])('writes a duration of %j', (duration, text) => {
    expect(formatDuration(duration)).toBe(text);
  });

  it('writes the reason of a run', () => {
    expect(formatRunReason('manual-sync:all')).toBe('manual sync / all');
  });
});
