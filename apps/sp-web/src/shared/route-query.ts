import { computed, shallowRef, type ComputedRef } from 'vue';
import {
  useRoute,
  useRouter,
  type LocationQuery,
  type LocationQueryRaw,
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

/** Reads a filter that is on or off. It is written as `1`. */
export function readFlag(query: LocationQuery, key: string): boolean {
  return ['1', 'true'].includes(readParam(query, key) ?? '');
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

type FilterChanges = Record<string, LocationQueryValueRaw>;

export interface Filters<T> {
  filters: ComputedRef<T>;
  /** Changes only the given parameters. Null removes one. */
  update: (changes: FilterChanges, options?: { replace?: boolean }) => Promise<void>;
}

/** Keeps the filters of a page in its address, so that links and the Back button work. */
export function useRouteFilters<T>(parse: (query: LocationQuery) => T): Filters<T> {
  const route = useRoute();
  const router = useRouter();
  const { path } = route;

  // The route changes shortly before the page is removed. Its filters must not change then.
  const filters: ComputedRef<T> = computed((previous) =>
    route.path === path || previous === undefined ? parse(route.query) : previous,
  );

  return {
    filters,
    async update(changes, { replace = false } = {}) {
      await router.push({ query: withChanges(route.query, changes), replace });
    },
  };
}

/** Keeps the filters in memory, for a dialog over a page that owns the address. */
export function useLocalFilters<T>(parse: (query: LocationQuery) => T): Filters<T> {
  const query = shallowRef<LocationQuery>({});
  return {
    filters: computed(() => parse(query.value)),
    async update(changes) {
      query.value = withChanges(query.value, changes) as LocationQuery;
    },
  };
}

function withChanges(query: LocationQuery, changes: FilterChanges): LocationQueryRaw {
  return Object.fromEntries(
    Object.entries({ ...query, ...changes }).filter(([, value]) => value !== null),
  );
}

/** Returns a function that sets a filter, or removes it when it has its default value. */
export function chooseWith<D extends Record<string, string>>(
  update: Filters<unknown>['update'],
  defaults: D,
) {
  return (key: keyof D & string, value: string): void =>
    void update({ [key]: value === defaults[key] ? null : value });
}
