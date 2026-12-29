let observers: FakeObserver[] = [];
let nearEnd = false;

class FakeObserver {
  private readonly targets = new Set<Element>();

  constructor(private readonly callback: IntersectionObserverCallback) {
    observers.push(this);
  }

  /** Like the real one, this reports the current state of a new target. */
  observe(target: Element): void {
    this.targets.add(target);
    queueMicrotask(() => this.report(target));
  }

  unobserve(target: Element): void {
    this.targets.delete(target);
  }

  disconnect(): void {
    this.targets.clear();
  }

  reportAll(): void {
    this.targets.forEach((target) => this.report(target));
  }

  private report(target: Element): void {
    if (this.targets.has(target)) {
      const entry = { isIntersecting: nearEnd, target } as IntersectionObserverEntry;
      this.callback([entry], this as unknown as IntersectionObserver);
    }
  }
}

/** jsdom has no layout, so a test says itself when the end of a list is near the screen. */
export function stubIntersectionObserver(): void {
  observers = [];
  nearEnd = false;
  vi.stubGlobal('IntersectionObserver', FakeObserver);
}

export function setNearEnd(value: boolean): void {
  nearEnd = value;
  observers.forEach((observer) => observer.reportAll());
}
