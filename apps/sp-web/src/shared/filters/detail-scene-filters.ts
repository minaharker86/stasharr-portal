import type { LocationQuery } from 'vue-router';
import type { SceneFeedSort, SortDirection } from '../../core/api/discover.types';
import { readChoice } from '../route-query';
import { DETAIL_SORT_OPTIONS, valuesOf } from './scene-options';

/** The order for the scenes of one studio or performer when the address does not name it. */
export const DETAIL_SORT_DEFAULTS = { sort: 'DATE', dir: 'DESC' } as const;

export function readDetailSort(query: LocationQuery): {
  sort: SceneFeedSort;
  direction: SortDirection;
} {
  return {
    sort: readChoice(query, 'sort', valuesOf(DETAIL_SORT_OPTIONS), DETAIL_SORT_DEFAULTS.sort),
    direction: readChoice(query, 'dir', ['ASC', 'DESC'], DETAIL_SORT_DEFAULTS.dir),
  };
}
