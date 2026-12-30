import type { LocationQuery } from 'vue-router';
import type { StudiosFeedQuery } from '../../core/api/discover.api';
import type { StudioFeedSort } from '../../core/api/discover.types';
import type { StudiosDisplayMode } from '../../core/preferences/studios-display.store';
import { parseDirectoryFilters } from '../../shared/filters/directory-filters';
import type { Option } from '../../shared/filters/scene-options';
import { readParam } from '../../shared/route-query';

export const SORT_OPTIONS: Option<StudioFeedSort>[] = [
  { value: 'NAME', label: 'Name' },
  { value: 'CREATED_AT', label: 'Created At' },
  { value: 'UPDATED_AT', label: 'Updated At' },
];

export const DISPLAY_OPTIONS: Option<StudiosDisplayMode>[] = [
  { value: 'infinite', label: 'Scroll' },
  { value: 'grid', label: 'Grid' },
  { value: 'table', label: 'Table' },
];

export function parseStudioListFilters(query: LocationQuery): {
  feed: Omit<StudiosFeedQuery, 'hideEmpty'>;
  /** Only used by the displays that have pages. */
  page: number;
} {
  const page = Number(readParam(query, 'page'));
  return {
    feed: parseDirectoryFilters(query, SORT_OPTIONS),
    page: Number.isInteger(page) && page > 0 ? page : 1,
  };
}
