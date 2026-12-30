interface ApiCall {
  method: string;
  path: string;
  params: Record<string, string>;
  body: unknown;
}

class Reply {
  constructor(
    readonly status: number,
    readonly body?: unknown,
  ) {}
}

/** An API answer with a status other than 200. */
export const reply = (status: number, body?: unknown) => new Reply(status, body);

type Handler = (call: ApiCall) => unknown;

/**
 * Replaces the API. Keys look like `GET /api/scenes`. A value is the response body, a `reply`,
 * or a function that returns either one, also as a promise. Unknown routes fail the request.
 */
export function stubApi(routes: Record<string, unknown>) {
  const calls: ApiCall[] = [];

  vi.stubGlobal('fetch', async (input: string, init: RequestInit = {}) => {
    const url = new URL(input, 'http://localhost');
    const call: ApiCall = {
      method: init.method ?? 'GET',
      path: url.pathname,
      params: Object.fromEntries(url.searchParams),
      body: typeof init.body === 'string' ? JSON.parse(init.body) : undefined,
    };
    calls.push(call);

    const key = `${call.method} ${call.path}`;
    if (!(key in routes)) {
      throw new Error(`The test has no answer for ${key}`);
    }
    const route = routes[key];
    const result = await (typeof route === 'function' ? (route as Handler)(call) : route);
    init.signal?.throwIfAborted();

    const { status, body } = result instanceof Reply ? result : reply(200, result);
    return new Response(body === undefined ? null : JSON.stringify(body), { status });
  });

  return {
    routes,
    callsTo: (key: string) => calls.filter((call) => `${call.method} ${call.path}` === key),
  };
}
