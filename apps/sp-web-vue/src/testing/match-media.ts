/** jsdom has no matchMedia. Returns a function that changes which queries match. */
export function stubMatchMedia(...initial: string[]): (...matching: string[]) => void {
  let matching = initial;
  const listeners = new Map<(event: MediaQueryListEvent) => void, string>();

  vi.stubGlobal('matchMedia', (query: string) => ({
    media: query,
    matches: matching.includes(query),
    addEventListener: (_: string, listener: (event: MediaQueryListEvent) => void) =>
      listeners.set(listener, query),
    removeEventListener: (_: string, listener: (event: MediaQueryListEvent) => void) =>
      listeners.delete(listener),
  }));

  return (...next) => {
    matching = next;
    for (const [listener, query] of listeners) {
      listener({ matches: next.includes(query) } as MediaQueryListEvent);
    }
  };
}
