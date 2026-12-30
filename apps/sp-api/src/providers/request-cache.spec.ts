import { RequestCache } from './request-cache';

describe('RequestCache', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('shares one request until the answer is too old', async () => {
    const cache = new RequestCache();
    let calls = 0;
    const get = () => cache.get('a', 1_000, () => Promise.resolve(++calls));

    await expect(Promise.all([get(), get()])).resolves.toEqual([1, 1]);
    jest.advanceTimersByTime(999);
    await expect(get()).resolves.toBe(1);
    jest.advanceTimersByTime(1);
    await expect(get()).resolves.toBe(2);
  });

  it('does not keep failures', async () => {
    const cache = new RequestCache();
    await expect(
      cache.get('a', 1_000, () => Promise.reject(new Error('down'))),
    ).rejects.toThrow('down');
    await expect(
      cache.get('a', 1_000, () => Promise.resolve('up')),
    ).resolves.toBe('up');
  });

  it('does not keep a request that was running when the cache was cleared', async () => {
    const cache = new RequestCache();
    let finish!: (value: string) => void;
    const running = cache.get(
      'a',
      1_000,
      () => new Promise<string>((resolve) => (finish = resolve)),
    );
    cache.clear();
    finish('old');

    await expect(running).resolves.toBe('old');
    await expect(
      cache.get('a', 1_000, () => Promise.resolve('new')),
    ).resolves.toBe('new');
  });

  it('drops the oldest answer when it is full', async () => {
    const cache = new RequestCache(2);
    const load = jest.fn(() => Promise.resolve(null));
    for (const key of ['a', 'b', 'c', 'b', 'c', 'a']) {
      await cache.get(key, 1_000, load);
    }
    expect(load).toHaveBeenCalledTimes(4);
  });
});
