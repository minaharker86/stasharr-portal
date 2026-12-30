import { http } from './http';
import type {
  LibrarySceneSort,
  LibraryScenesFeedResponse,
  LibrarySortDirection,
  LibraryStudioOption,
  LibraryTagMatchMode,
  LibraryTagOption,
} from './library.types';

export interface LibraryFeedQuery {
  query: string;
  sort: LibrarySceneSort;
  direction: LibrarySortDirection;
  tagIds: string[];
  tagMode: LibraryTagMatchMode;
  studioIds: string[];
  favoritePerformersOnly: boolean;
  favoriteStudiosOnly: boolean;
  favoriteTagsOnly: boolean;
}

export function getLibraryScenes(
  page: number,
  perPage: number,
  filters: LibraryFeedQuery,
  signal?: AbortSignal,
): Promise<LibraryScenesFeedResponse> {
  const params = {
    page,
    perPage,
    query: filters.query || null,
    sort: filters.sort,
    direction: filters.direction,
    tagIds: filters.tagIds.join(',') || null,
    tagMode: filters.tagMode,
    studioIds: filters.studioIds.join(',') || null,
    favoritePerformersOnly: filters.favoritePerformersOnly || null,
    favoriteStudiosOnly: filters.favoriteStudiosOnly || null,
    favoriteTagsOnly: filters.favoriteTagsOnly || null,
  };
  return http.get('/api/library/scenes', { params, signal });
}

export function searchLibraryTags(
  query: string,
  signal?: AbortSignal,
): Promise<LibraryTagOption[]> {
  return http.get('/api/library/tags', { params: { query }, signal });
}

export function searchLibraryStudios(
  query: string,
  signal?: AbortSignal,
): Promise<LibraryStudioOption[]> {
  return http.get('/api/library/studios', { params: { query }, signal });
}
