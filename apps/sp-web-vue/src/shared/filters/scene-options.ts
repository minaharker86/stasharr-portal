import type {
  SceneFavoritesFilter,
  SceneFeedSort,
  SceneTagMatchMode,
} from '../../core/api/discover.types';

export interface Option<T> {
  value: T;
  label: string;
}

export type FavoritesChoice = 'NONE' | SceneFavoritesFilter;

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

/** The orders for the scenes of one studio or performer. */
export const DETAIL_SORT_OPTIONS: Option<SceneFeedSort>[] = [
  { value: 'DATE', label: 'Date' },
  { value: 'TITLE', label: 'Title' },
  { value: 'TRENDING', label: 'Trending' },
  { value: 'CREATED_AT', label: 'Created At' },
  { value: 'UPDATED_AT', label: 'Updated At' },
];

export const valuesOf = <T>(options: Option<T>[]): T[] => options.map(({ value }) => value);
