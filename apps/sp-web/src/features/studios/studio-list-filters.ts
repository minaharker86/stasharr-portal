import type { LocationQuery } from 'vue-router';
import type { StudiosFeedQuery } from '../../core/api/discover.api';
import type { StudioFeedSort } from '../../core/api/discover.types';
import { parseDirectoryFilters } from '../../shared/filters/directory-filters';
import type { Option } from '../../shared/filters/scene-options';

export const SORT_OPTIONS: Option<StudioFeedSort>[] = [
  { value: 'NAME', label: 'Name' },
  { value: 'CREATED_AT', label: 'Created At' },
  { value: 'UPDATED_AT', label: 'Updated At' },
];

export const parseStudioListFilters = (query: LocationQuery): Omit<StudiosFeedQuery, 'hideEmpty'> =>
  parseDirectoryFilters(query, SORT_OPTIONS);
