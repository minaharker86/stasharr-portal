import type { LocationQuery } from 'vue-router';
import type { SortDirection } from '../../core/api/discover.types';
import { readChoice, readFlag, readParam } from '../route-query';
import { valuesOf, type Option } from './scene-options';

/** Performers and studios are sorted by name when the address does not say otherwise. */
export const DIRECTORY_DEFAULTS = { sort: 'NAME', dir: 'ASC' } as const;

export interface DirectoryFilters<Sort> {
  name: string;
  sort: Sort;
  direction: SortDirection;
  favoritesOnly: boolean;
}

export function parseDirectoryFilters<Sort extends string>(
  query: LocationQuery,
  sortOptions: Option<Sort | 'NAME'>[],
): DirectoryFilters<Sort | 'NAME'> {
  return {
    name: (readParam(query, 'q') ?? '').trim(),
    sort: readChoice(query, 'sort', valuesOf(sortOptions), DIRECTORY_DEFAULTS.sort),
    direction: readChoice(query, 'dir', ['ASC', 'DESC'], DIRECTORY_DEFAULTS.dir),
    favoritesOnly: readFlag(query, 'fav'),
  };
}
