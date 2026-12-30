import { reply, stubApi } from '../../testing/api';
import { ApiError, http, onSessionExpired } from './http';

describe('http', () => {
  const sessionExpired = vi.fn();

  beforeEach(() => {
    sessionExpired.mockReset();
    onSessionExpired(sessionExpired);
  });

  it('sends query parameters and leaves out empty ones', async () => {
    const api = stubApi({ 'GET /api/things': { ok: true } });
    const params = { q: 'a & b', page: 2, fav: false, tag: undefined, studio: null };
    await expect(http.get('/api/things', { params })).resolves.toEqual({ ok: true });
    expect(api.callsTo('GET /api/things')[0]!.params).toEqual({
      q: 'a & b',
      page: '2',
      fav: 'false',
    });
  });

  it('sends a JSON body and accepts an empty response', async () => {
    const api = stubApi({ 'PUT /api/things': reply(204) });
    await expect(http.put('/api/things', { name: 'x' })).resolves.toBeUndefined();
    expect(api.callsTo('PUT /api/things')[0]!.body).toEqual({ name: 'x' });
  });

  it.each([
    [{ message: 'Broken' }, 'Broken'],
    [{ message: ['First', 'Second'] }, 'First'],
    [{ message: { nested: true } }, null],
    [undefined, null],
  ])('reads the API message from %j', async (body, apiMessage) => {
    stubApi({ 'GET /api/things': reply(500, body) });
    await expect(http.get('/api/things')).rejects.toMatchObject({ status: 500, apiMessage });
  });

  it('reports a response that is not JSON', async () => {
    vi.stubGlobal('fetch', async () => new Response('<html>', { status: 200 }));
    await expect(http.get('/api/things')).rejects.toBeInstanceOf(ApiError);
    vi.stubGlobal('fetch', async () => new Response('<html>', { status: 502 }));
    await expect(http.get('/api/things')).rejects.toMatchObject({ status: 502, apiMessage: null });
  });

  it('uses status 0 when the API cannot be reached', async () => {
    vi.stubGlobal('fetch', async () => {
      throw new TypeError('Failed to fetch');
    });
    await expect(http.get('/api/things')).rejects.toMatchObject({ name: 'ApiError', status: 0 });
  });

  it('keeps a cancelled request apart from a failed one', async () => {
    stubApi({ 'GET /api/things': {} });
    const controller = new AbortController();
    const request = http.get('/api/things', { signal: controller.signal });
    controller.abort();
    await expect(request).rejects.toMatchObject({ name: 'AbortError' });
  });

  it('reports an expired session, except for the auth routes', async () => {
    stubApi({ 'GET /api/things': reply(401), 'POST /api/auth/login': reply(401) });
    await expect(http.post('/api/auth/login')).rejects.toMatchObject({ status: 401 });
    expect(sessionExpired).not.toHaveBeenCalled();
    await expect(http.get('/api/things')).rejects.toMatchObject({ status: 401 });
    expect(sessionExpired).toHaveBeenCalledOnce();
  });
});
