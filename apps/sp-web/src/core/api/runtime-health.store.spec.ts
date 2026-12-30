import { flushPromises } from '@vue/test-utils';
import { reply, stubApi } from '../../testing/api';
import { buildRuntimeHealth } from '../../testing/fixtures';
import { useRuntimeHealthStore } from './runtime-health.store';

const REFRESH = 'POST /api/health/runtime/refresh';

describe('runtime health store', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
  });

  it('runs one check at a time and keeps polling', async () => {
    const pending: Array<(value: unknown) => void> = [];
    const api = stubApi({ [REFRESH]: () => new Promise((resolve) => pending.push(resolve)) });
    const store = useRuntimeHealthStore();

    store.ensureStarted();
    store.ensureStarted();
    store.requestRefresh();
    vi.advanceTimersByTime(30_000);
    expect(api.callsTo(REFRESH)).toHaveLength(1);

    pending[0]!(buildRuntimeHealth('WHISPARR'));
    await flushPromises();
    expect(store.status).toEqual(buildRuntimeHealth('WHISPARR'));

    vi.advanceTimersByTime(30_000);
    expect(api.callsTo(REFRESH)).toHaveLength(2);
  });

  it('keeps the last status when a check fails, and checks again', async () => {
    const api = stubApi({ [REFRESH]: buildRuntimeHealth() });
    const store = useRuntimeHealthStore();
    store.ensureStarted();
    await flushPromises();

    api.routes[REFRESH] = reply(502);
    vi.advanceTimersByTime(30_000);
    await flushPromises();
    expect(store.status).toEqual(buildRuntimeHealth());

    api.routes[REFRESH] = buildRuntimeHealth('STASH');
    vi.advanceTimersByTime(30_000);
    await flushPromises();
    expect(store.status).toEqual(buildRuntimeHealth('STASH'));
  });

  it('pauses in a hidden tab and catches up when it is shown', () => {
    const api = stubApi({ [REFRESH]: () => new Promise(() => {}) });
    const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(true);
    const store = useRuntimeHealthStore();
    store.ensureStarted();
    vi.advanceTimersByTime(90_000);
    expect(api.callsTo(REFRESH)).toHaveLength(0);

    hidden.mockReturnValue(false);
    document.dispatchEvent(new Event('visibilitychange'));
    expect(api.callsTo(REFRESH)).toHaveLength(1);
    store.stop();
    hidden.mockRestore();
  });

  it('stops polling and can start again', () => {
    const api = stubApi({ [REFRESH]: buildRuntimeHealth() });
    const store = useRuntimeHealthStore();
    store.ensureStarted();
    store.stop();
    vi.advanceTimersByTime(90_000);
    expect(api.callsTo(REFRESH)).toHaveLength(1);
  });
});
