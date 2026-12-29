type QueryValue = string | number | boolean | null | undefined;

interface RequestOptions {
  /** Entries that are null or undefined are left out. */
  params?: Record<string, QueryValue>;
  signal?: AbortSignal;
}

/** A failed request. `status` is 0 when there was no response from the API. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    /** The explanation from the API, if it sent one. */
    readonly apiMessage: string | null = null,
  ) {
    super(apiMessage ?? `Request failed with status ${status}`);
    this.name = 'ApiError';
  }
}

/** What to tell the user about a failed request. */
export function apiErrorMessage(error: unknown, fallback: string): string {
  return (error instanceof ApiError && error.apiMessage) || fallback;
}

let handleSessionExpired: () => void = () => {};

/** Sets what happens when the API rejects a request because nobody is signed in. */
export function onSessionExpired(handler: () => void): void {
  handleSessionExpired = handler;
}

export const http = {
  get: <T>(path: string, options?: RequestOptions) => send<T>('GET', path, undefined, options),
  post: <T>(path: string, body: unknown = {}, options?: RequestOptions) =>
    send<T>('POST', path, body, options),
  put: <T>(path: string, body: unknown, options?: RequestOptions) =>
    send<T>('PUT', path, body, options),
  patch: <T>(path: string, body: unknown, options?: RequestOptions) =>
    send<T>('PATCH', path, body, options),
  delete: <T>(path: string, options?: RequestOptions) =>
    send<T>('DELETE', path, undefined, options),
};

async function send<T>(
  method: string,
  path: string,
  body: unknown,
  { params, signal }: RequestOptions = {},
): Promise<T> {
  let response: Response;
  let text: string;
  try {
    response = await fetch(path + toQueryString(params), {
      method,
      signal,
      headers: {
        Accept: 'application/json',
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    text = await response.text();
  } catch (error) {
    // A cancelled request is not a failure, so callers must be able to tell it apart.
    if (signal?.aborted) {
      throw error;
    }
    throw new ApiError(0);
  }

  if (response.ok) {
    if (!text) {
      return undefined as T;
    }
    try {
      return JSON.parse(text) as T;
    } catch {
      throw new ApiError(response.status);
    }
  }

  // The auth routes answer 401 for a wrong password, which the forms explain themselves.
  if (response.status === 401 && !path.startsWith('/api/auth/')) {
    handleSessionExpired();
  }
  throw new ApiError(response.status, readApiMessage(text));
}

function toQueryString(params: Record<string, QueryValue> = {}): string {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== null && value !== undefined) {
      query.set(key, String(value));
    }
  }
  return query.size > 0 ? `?${query}` : '';
}

function readApiMessage(text: string): string | null {
  try {
    const message: unknown = JSON.parse(text)?.message;
    const first: unknown = Array.isArray(message) ? message[0] : message;
    return typeof first === 'string' ? first : null;
  } catch {
    return null;
  }
}
