import type { LocationQuery } from 'vue-router';
import type { ScenesFeedQuery } from '../../core/api/discover.api';
import {
  SCENE_TITLE_FILTER_MAX_LENGTH,
  type SceneFavoritesFilter,
  type SceneFeedSort,
  type SceneTagMatchMode,
  type SortDirection,
} from '../../core/api/discover.types';
import { readChoice, readNamedIds, readParam, type NamedId } from '../../shared/route-query';

export type FavoritesChoice = 'NONE' | SceneFavoritesFilter;

interface Option<T> {
  value: T;
  label: string;
}

export const SORT_OPTIONS: Option<SceneFeedSort>[] = [
  { value: 'TRENDING', label: 'Trending' },
  { value: 'DATE', label: 'Release Date' },
  { value: 'TITLE', label: 'Title' },
  { value: 'CREATED_AT', label: 'Created At' },
  { value: 'UPDATED_AT', label: 'Updated At' },
];
export const FAVORITES_OPTIONS: Option<FavoritesChoice>[] = [
  { value: 'NONE', label: 'Any Scene' },
  { value: 'ALL', label: 'All Favorites' },
  { value: 'PERFORMER', label: 'Favorite Performers' },
  { value: 'STUDIO', label: 'Favorite Studios' },
];
export const TAG_MODE_OPTIONS: Option<SceneTagMatchMode>[] = [
  { value: 'OR', label: 'OR (Any)' },
  { value: 'AND', label: 'AND (All)' },
];

/** The filters that are in use when the address does not name them. */
export const DEFAULTS = { sort: 'TRENDING', dir: 'DESC', fav: 'NONE', mode: 'OR' } as const;

/** Every parameter of this page. Null removes it from the address. */
export const NO_FILTERS = {
  sort: null,
  dir: null,
  fav: null,
  mode: null,
  title: null,
  tags: null,
  tagNames: null,
  studios: null,
  studioNames: null,
};

/** Old links to this page may contain filters that belong to the library now. */
export const LEGACY_PARAMS = [
  'lifecycle',
  'availability',
  'stashFavPerformers',
  'stashFavStudios',
  'stashFavTags',
];

export interface SceneFilters {
  sort: SceneFeedSort;
  dir: SortDirection;
  fav: FavoritesChoice;
  mode: SceneTagMatchMode;
  title: string;
  tags: NamedId[];
  studios: NamedId[];
}

const valuesOf = <T>(options: Option<T>[]): T[] => options.map(({ value }) => value);

export function parseSceneFilters(query: LocationQuery): SceneFilters {
  return {
    sort: readChoice(query, 'sort', valuesOf(SORT_OPTIONS), DEFAULTS.sort),
    dir: readChoice(query, 'dir', ['ASC', 'DESC'], DEFAULTS.dir),
    fav: readChoice(query, 'fav', valuesOf(FAVORITES_OPTIONS), DEFAULTS.fav),
    mode: readChoice(query, 'mode', valuesOf(TAG_MODE_OPTIONS), DEFAULTS.mode),
    title: (readParam(query, 'title') ?? '').trim().slice(0, SCENE_TITLE_FILTER_MAX_LENGTH),
    tags: readNamedIds(query, 'tags', 'tagNames'),
    studios: readNamedIds(query, 'studios', 'studioNames'),
  };
}

export function hasActiveFilters(filters: SceneFilters): boolean {
  return (
    filters.sort !== DEFAULTS.sort ||
    filters.dir !== DEFAULTS.dir ||
    filters.fav !== DEFAULTS.fav ||
    filters.mode !== DEFAULTS.mode ||
    filters.title !== '' ||
    filters.tags.length > 0 ||
    filters.studios.length > 0
  );
}

export function toFeedQuery(filters: SceneFilters): ScenesFeedQuery {
  return {
    sort: filters.sort,
    direction: filters.dir,
    tagIds: filters.tags.map(({ id }) => id),
    // The mode means nothing without tags, so changing it then must not reload the scenes.
    tagMode: filters.tags.length > 0 ? filters.mode : DEFAULTS.mode,
    favorites: filters.fav === 'NONE' ? null : filters.fav,
    studioIds: filters.studios.map(({ id }) => id),
    title: filters.title,
  };
}
