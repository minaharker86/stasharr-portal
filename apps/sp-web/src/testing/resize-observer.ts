let callbacks: (() => void)[] = [];

/** jsdom has no layout, so a test says itself when elements have another size. */
export function stubResizeObserver(): void {
  callbacks = [];
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor(private readonly callback: () => void) {}
      observe(): void {
        callbacks.push(this.callback);
      }
      unobserve(): void {}
      disconnect(): void {
        callbacks = callbacks.filter((callback) => callback !== this.callback);
      }
    },
  );
}

export function reportResize(): void {
  callbacks.forEach((callback) => callback());
}
