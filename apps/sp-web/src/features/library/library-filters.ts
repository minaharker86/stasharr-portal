import type { LocationQuery } from 'vue-router';
import type { LibraryFeedQuery } from '../../core/api/library.api';
import type {
  LibrarySceneSort,
  LibrarySortDirection,
  LibraryTagMatchMode,
} from '../../core/api/library.types';
import {
  readChoice,
  readFlag,
  readNamedIds,
  readParam,
  type NamedId,
} from '../../shared/route-query';

/** Each sort option with its short names for ascending and descending. */
export const SORT_OPTIONS: {
  value: LibrarySceneSort;
  label: string;
  summary: Record<LibrarySortDirection, string>;
}[] = [
  {
    value: 'RELEASE_DATE',
    label: 'Release Date',
    summary: { ASC: 'Release oldest', DESC: 'Release newest' },
  },
  {
    value: 'UPDATED_AT',
    label: 'Recently Updated',
    summary: { ASC: 'Updated oldest', DESC: 'Updated newest' },
  },
  {
    value: 'CREATED_AT',
    label: 'Recently Added',
    summary: { ASC: 'Added oldest', DESC: 'Added newest' },
  },
  { value: 'TITLE', label: 'Title', summary: { ASC: 'Title A-Z', DESC: 'Title Z-A' } },
];

/** The filters that are in use when the address does not name them. */
export const DEFAULTS = { sort: 'RELEASE_DATE', dir: 'DESC', mode: 'OR' } as const;

export const FAVORITE_FILTERS = [
  { key: 'favoritePerformersOnly', label: 'Favorite performers' },
  { key: 'favoriteStudiosOnly', label: 'Favorite studios' },
  { key: 'favoriteTagsOnly', label: 'Favorite tags' },
] as const;

/** Every parameter of this page. Null removes it from the address. */
export const NO_FILTERS = {
  query: null,
  sort: null,
  dir: null,
  favoritePerformersOnly: null,
  favoriteStudiosOnly: null,
  favoriteTagsOnly: null,
  mode: null,
  tags: null,
  tagNames: null,
  studios: null,
  studioNames: null,
};

export interface LibraryFilters {
  query: string;
  sort: LibrarySceneSort;
  dir: LibrarySortDirection;
  mode: LibraryTagMatchMode;
  tags: NamedId[];
  studios: NamedId[];
  favoritePerformersOnly: boolean;
  favoriteStudiosOnly: boolean;
  favoriteTagsOnly: boolean;
}

export function parseLibraryFilters(query: LocationQuery): LibraryFilters {
  const sorts = SORT_OPTIONS.map(({ value }) => value);
  return {
    query: (readParam(query, 'query') ?? '').trim(),
    sort: readChoice(query, 'sort', sorts, DEFAULTS.sort),
    dir: readChoice(query, 'dir', ['ASC', 'DESC'], DEFAULTS.dir),
    mode: readChoice(query, 'mode', ['OR', 'AND'], DEFAULTS.mode),
    tags: readNamedIds(query, 'tags', 'tagNames'),
    studios: readNamedIds(query, 'studios', 'studioNames'),
    favoritePerformersOnly: readFlag(query, 'favoritePerformersOnly'),
    favoriteStudiosOnly: readFlag(query, 'favoriteStudiosOnly'),
    favoriteTagsOnly: readFlag(query, 'favoriteTagsOnly'),
  };
}

/** Whether a filter hides scenes. The order of the scenes does not count. */
export function isNarrowed(filters: LibraryFilters): boolean {
  return (
    filters.query !== '' ||
    filters.tags.length > 0 ||
    filters.studios.length > 0 ||
    FAVORITE_FILTERS.some(({ key }) => filters[key])
  );
}

export function hasActiveFilters(filters: LibraryFilters): boolean {
  return (
    isNarrowed(filters) ||
    filters.sort !== DEFAULTS.sort ||
    filters.dir !== DEFAULTS.dir ||
    filters.mode !== DEFAULTS.mode
  );
}

export function toFeedQuery({ dir, mode, tags, studios, ...filters }: LibraryFilters) {
  return {
    ...filters,
    direction: dir,
    tagIds: tags.map(({ id }) => id),
    // The mode means nothing without tags, so changing it then must not reload the scenes.
    tagMode: tags.length > 0 ? mode : DEFAULTS.mode,
    studioIds: studios.map(({ id }) => id),
  } satisfies LibraryFeedQuery;
}
