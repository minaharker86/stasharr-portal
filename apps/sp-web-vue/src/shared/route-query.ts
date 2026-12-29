import { computed, type ComputedRef } from 'vue';
import {
  useRoute,
  useRouter,
  type LocationQuery,
  type LocationQueryValue,
  type LocationQueryValueRaw,
} from 'vue-router';

export interface NamedId {
  id: string;
  name: string;
}

export function readParam(query: LocationQuery, key: string): string | null {
  const value: LocationQueryValue | LocationQueryValue[] | undefined = query[key];
  return (Array.isArray(value) ? value[0] : value) ?? null;
}

/** Reads one of the allowed values, or the fallback for anything else. */
export function readChoice<T extends string>(
  query: LocationQuery,
  key: string,
  allowed: readonly T[],
  fallback: T,
): T {
  const value = readParam(query, key);
  return allowed.find((choice) => choice === value) ?? fallback;
}

/** Reads `ids=a,b&names=First,Second`. An item without a name shows its id. */
export function readNamedIds(query: LocationQuery, idsKey: string, namesKey: string): NamedId[] {
  const ids = (readParam(query, idsKey) ?? '').split(',').map((id) => id.trim());
  const rawNames = readParam(query, namesKey) ?? '';
  // A link to a single item may contain a name with a comma.
  const names = ids.length === 1 ? [rawNames] : rawNames.split(',');

  const byId = new Map<string, NamedId>();
  ids.forEach((id, index) => {
    if (id && !byId.has(id)) {
      byId.set(id, { id, name: names[index]?.trim() || id });
    }
  });
  return [...byId.values()];
}

export function writeNamedIds(
  items: readonly NamedId[],
  idsKey: string,
  namesKey: string,
): Record<string, string | null> {
  const names = items.map(({ name }) => name.replace(/\s*,\s*/g, ' ').trim());
  return {
    [idsKey]: items.map(({ id }) => id).join(',') || null,
    [namesKey]: names.join(',') || null,
  };
}

/** Keeps the filters of a page in its address, so that links and the Back button work. */
export function useRouteFilters<T>(parse: (query: LocationQuery) => T) {
  const route = useRoute();
  const router = useRouter();
  const { path } = route;

  // The route changes shortly before the page is removed. Its filters must not change then.
  const filters: ComputedRef<T> = computed((previous) =>
    route.path === path || previous === undefined ? parse(route.query) : previous,
  );

  /** Changes only the given parameters. Null removes one. */
  function update(
    changes: Record<string, LocationQueryValueRaw>,
    { replace = false }: { replace?: boolean } = {},
  ): void {
    const query = Object.fromEntries(
      Object.entries({ ...route.query, ...changes }).filter(([, value]) => value !== null),
    );
    void router.push({ query, replace });
  }

  return { filters, update };
}
