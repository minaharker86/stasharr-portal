interface CacheEntry {
  startedAt: number;
  value: Promise<unknown>;
}

/**
 * Keeps answers of other services in memory for a short time. Calls for the same key share one
 * request, also while it is running. Failures are not kept.
 */
export class RequestCache {
  private readonly entries = new Map<string, CacheEntry>();

  constructor(private readonly maxEntries = 200) {}

  /** The caller must not change the result, because later calls get the same object. */
  get<T>(key: string, maxAgeMs: number, load: () => Promise<T>): Promise<T> {
    const cached = this.entries.get(key);
    if (cached && Date.now() - cached.startedAt < maxAgeMs) {
      return cached.value as Promise<T>;
    }

    const entry = { startedAt: Date.now(), value: load() };
    // Deleted first, so that the order of the map is from old to new.
    this.entries.delete(key);
    this.entries.set(key, entry);
    entry.value.catch(() => {
      if (this.entries.get(key) === entry) {
        this.entries.delete(key);
      }
    });

    if (this.entries.size > this.maxEntries) {
      const [oldest] = this.entries.keys();
      this.entries.delete(oldest);
    }

    return entry.value;
  }

  /** Requests that are still running finish for their callers, but are not kept. */
  clear(): void {
    this.entries.clear();
  }
}
