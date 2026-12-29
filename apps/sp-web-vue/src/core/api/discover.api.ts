import type {
  PerformerStudioOption,
  SceneFavoritesFilter,
  SceneFeedSort,
  SceneRequestOptions,
  SceneTagMatchMode,
  SceneTagOption,
  ScenesFeedResponse,
  SortDirection,
  SubmitSceneRequestPayload,
  SubmitSceneRequestResponse,
} from './discover.types';
import { http } from './http';

export interface ScenesFeedQuery {
  sort: SceneFeedSort;
  direction: SortDirection;
  tagIds: string[];
  tagMode: SceneTagMatchMode;
  favorites: SceneFavoritesFilter | null;
  studioIds: string[];
  title: string;
}

export function getScenesFeed(
  page: number,
  perPage: number,
  { tagIds, studioIds, title, ...query }: ScenesFeedQuery,
  signal?: AbortSignal,
): Promise<ScenesFeedResponse> {
  const params = {
    page,
    perPage,
    ...query,
    tagIds: tagIds.join(',') || null,
    studioIds: studioIds.join(',') || null,
    title: title || null,
  };
  return http.get('/api/scenes', { params, signal });
}

export function searchSceneTags(query: string, signal?: AbortSignal): Promise<SceneTagOption[]> {
  return http.get('/api/scenes/tags', { params: { query }, signal });
}

export function searchStudios(
  query: string,
  signal?: AbortSignal,
): Promise<PerformerStudioOption[]> {
  return http.get('/api/performers/studios', { params: { query }, signal });
}

export function getSceneRequestOptions(
  sceneId: string,
  signal?: AbortSignal,
): Promise<SceneRequestOptions> {
  return http.get(`/api/requests/${encodeURIComponent(sceneId)}/options`, { signal });
}

export function submitSceneRequest(
  sceneId: string,
  payload: SubmitSceneRequestPayload,
): Promise<SubmitSceneRequestResponse> {
  return http.post(`/api/requests/${encodeURIComponent(sceneId)}`, payload);
}
