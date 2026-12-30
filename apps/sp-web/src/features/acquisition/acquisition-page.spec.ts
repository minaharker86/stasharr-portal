import type {
  AcquisitionSceneItem,
  AcquisitionScenesResponse,
} from '../../core/api/acquisition.types';
import type { SceneStatusState } from '../../core/api/discover.types';
import { reply } from '../../testing/api';
import { buildRuntimeHealth, buildScene } from '../../testing/fixtures';
import { byTestId, openPage, settle } from '../../testing/open-page';
import { operationalDetail } from './acquisition-copy';

const FEED = 'GET /api/acquisition/scenes';
const HEALTH = 'POST /api/health/runtime/refresh';

const buildItem = (
  state: SceneStatusState,
  overrides: Partial<AcquisitionSceneItem> = {},
): AcquisitionSceneItem => ({
  ...buildScene({ id: `scene-${state}`, title: `Scene ${state}`, status: { state } }),
  queueStatus: null,
  queueState: null,
  errorMessage: null,
  whisparrViewUrl: null,
  ...overrides,
});

function buildFeed(
  items: AcquisitionSceneItem[],
  overrides: Partial<AcquisitionScenesResponse> = {},
): AcquisitionScenesResponse {
  const count = (state: SceneStatusState) =>
    items.filter((item) => item.status.state === state).length;
  return {
    total: items.length,
    page: 1,
    perPage: 24,
    hasMore: false,
    countsByLifecycle: {
      REQUESTED: count('REQUESTED'),
      DOWNLOADING: count('DOWNLOADING'),
      IMPORT_PENDING: count('IMPORT_PENDING'),
      FAILED: count('FAILED'),
    },
    items,
    ...overrides,
  };
}

async function open(path: string, routes: Record<string, unknown>) {
  const page = await openPage(path, routes);
  return { ...page, requests: () => page.api.callsTo(FEED).map((call) => call.params) };
}

describe('acquisition page', () => {
  it('shows failed scenes first and links to the scene and to Whisparr', async () => {
    const { wrapper, requests } = await open('/acquisition', {
      [FEED]: buildFeed([
        buildItem('REQUESTED'),
        buildItem('DOWNLOADING'),
        buildItem('FAILED', {
          errorMessage: ' Disk full ',
          whisparrViewUrl: 'http://whisparr.local/movie/1',
        }),
        buildItem('IMPORT_PENDING'),
      ]),
    });
    expect(requests()).toEqual([{ page: '1', perPage: '24' }]);
    expect(wrapper.findAll('.lifecycle-section h3').map((title) => title.text())).toEqual([
      'Failed',
      'Awaiting Import',
      'Downloading',
      'Requested',
    ]);
    expect(wrapper.get(byTestId('summary-card-ANY')).text()).toContain('1 scene need attention');
    expect(wrapper.get(`${byTestId('summary-card-ANY')} strong`).text()).toBe('4');

    const failed = wrapper.get(byTestId('lifecycle-section-FAILED'));
    expect(failed.text()).toContain('Whisparr reported: Disk full');
    expect(failed.get('.card-title a').attributes('href')).toBe(
      '/scene/scene-FAILED?returnTo=/acquisition',
    );
    expect(failed.get('a[target="_blank"]').attributes('href')).toBe(
      'http://whisparr.local/movie/1',
    );
  });

  it('focuses on one group and back, and keeps the summary while it loads', async () => {
    let answer: (feed: unknown) => void = () => {};
    const all = buildFeed([buildItem('FAILED'), buildItem('REQUESTED')]);
    const { wrapper, requests, url } = await open('/acquisition', {
      [FEED]: ({ params }: { params: Record<string, string> }) =>
        params.lifecycle ? new Promise((resolve) => (answer = resolve)) : all,
    });
    const card = wrapper.get(byTestId('summary-card-FAILED'));
    await card.trigger('click');
    await settle();
    expect(url()).toBe('/acquisition?lifecycle=FAILED');
    expect(requests().at(-1)).toEqual({ page: '1', perPage: '24', lifecycle: 'FAILED' });
    expect(wrapper.text()).toContain('Loading acquisition feed...');
    expect(card.element.isConnected).toBe(true);
    expect(card.attributes('aria-pressed')).toBe('true');

    answer({ ...buildFeed([buildItem('FAILED')]), countsByLifecycle: all.countsByLifecycle });
    await settle();
    expect(wrapper.get('.section-shell h2').text()).toBe('Failed focus');
    await card.trigger('click');
    expect(requests()).toHaveLength(2);

    await wrapper.get('.section-shell-head button').trigger('click');
    await settle();
    expect(url()).toBe('/acquisition');
  });

  it('offers the rest of a group that is not completely loaded', async () => {
    const { wrapper, url } = await open('/acquisition', {
      [FEED]: buildFeed([buildItem('REQUESTED')], {
        countsByLifecycle: { REQUESTED: 30, DOWNLOADING: 0, IMPORT_PENDING: 0, FAILED: 0 },
      }),
    });
    const section = wrapper.get(byTestId('lifecycle-section-REQUESTED'));
    expect(section.get('.section-count').text()).toBe('1 scene shown of 30');
    await section.get('button').trigger('click');
    await settle();
    expect(url()).toBe('/acquisition?lifecycle=REQUESTED');
  });

  it('points to the integrations when Whisparr is down', async () => {
    const { wrapper } = await open('/acquisition', {
      [FEED]: buildFeed([]),
      [HEALTH]: buildRuntimeHealth('WHISPARR'),
    });
    expect(wrapper.get(byTestId('acquisition-degraded-state')).text()).toContain(
      'Whisparr needs attention',
    );
    const empty = wrapper.get(byTestId('acquisition-empty-state')).text();
    expect(empty).toContain('Whisparr or Stash is degraded');
    expect(empty).toContain('Repair integrations');
  });

  it('explains an empty group and an unknown one', async () => {
    const { wrapper } = await open('/acquisition?lifecycle=FAILED', { [FEED]: buildFeed([]) });
    const empty = wrapper.get(byTestId('acquisition-empty-state'));
    expect(empty.text()).toContain('No failed scenes right now');
    expect(empty.get('button').text()).toBe('Show all tracked');

    const other = await open('/acquisition?lifecycle=NOPE', { [FEED]: buildFeed([]) });
    expect(other.requests()).toEqual([{ page: '1', perPage: '24' }]);
  });

  it('checks the services again after a failure', async () => {
    const { wrapper, api } = await open('/acquisition', { [FEED]: reply(502) });
    expect(wrapper.get('.app-page-message').text()).toContain('Failed to load acquisition feed');
    expect(wrapper.find('.summary-shell').exists()).toBe(false);
    const checks = api.callsTo(HEALTH).length;
    await wrapper.get('.retry-button').trigger('click');
    await settle();
    expect(api.callsTo(HEALTH)).toHaveLength(checks + 1);
  });
});

describe('operationalDetail', () => {
  it.each([
    [
      'FAILED',
      { queueStatus: 'download_client-error' },
      'marked this item as download client error.',
    ],
    ['FAILED', {}, 'Open Whisparr to inspect'],
    ['IMPORT_PENDING', { queueState: 'importPending' }, 'is in importpending while Stash'],
    ['IMPORT_PENDING', {}, 'If this lingers'],
    ['DOWNLOADING', { queueStatus: 'Downloading' }, 'Use Whisparr when'],
    ['DOWNLOADING', { queueStatus: 'paused' }, 'currently reports paused.'],
    ['REQUESTED', { queueStatus: 'queued' }, 'currently reports queued.'],
  ] as const)('explains %s with %o', (state, overrides, expected) => {
    expect(operationalDetail(buildItem(state, overrides))).toContain(expected);
  });

  it('has nothing to add for a new request', () => {
    expect(operationalDetail(buildItem('REQUESTED'))).toBeNull();
  });
});
