import type {
  DiscoverResponse,
  FavoriteMutationResponse,
  PerformerDetails,
  PerformerFeedResponse,
  PerformerGender,
  PerformerSort,
  PerformerStudioOption,
  SceneDetails,
  SceneFavoritesFilter,
  SceneFeedSort,
  SceneRequestOptions,
  SceneTagMatchMode,
  SceneTagOption,
  ScenesFeedResponse,
  SortDirection,
  StudioDetails,
  StudioFeedResponse,
  StudioFeedSort,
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

export function getSceneDetails(sceneId: string, signal?: AbortSignal): Promise<SceneDetails> {
  return http.get(`/api/scenes/${encodeURIComponent(sceneId)}`, { signal });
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

interface DirectoryQuery<Sort> {
  name: string;
  sort: Sort;
  direction: SortDirection;
  favoritesOnly: boolean;
}

export interface PerformersFeedQuery extends DirectoryQuery<PerformerSort> {
  gender: PerformerGender | null;
}

export interface StudiosFeedQuery extends DirectoryQuery<StudioFeedSort> {
  hideEmpty: boolean;
  autoRequestOnly: boolean;
}

export function getPerformersFeed(
  page: number,
  perPage: number,
  { name, favoritesOnly, ...query }: PerformersFeedQuery,
  signal?: AbortSignal,
): Promise<PerformerFeedResponse> {
  const params = {
    page,
    perPage,
    ...query,
    name: name || null,
    favoritesOnly: favoritesOnly || null,
  };
  return http.get('/api/performers', { params, signal });
}

export function getStudiosFeed(
  page: number,
  perPage: number,
  { name, favoritesOnly, hideEmpty, autoRequestOnly, ...query }: StudiosFeedQuery,
  signal?: AbortSignal,
): Promise<StudioFeedResponse> {
  const params = {
    page,
    perPage,
    ...query,
    name: name || null,
    favoritesOnly: favoritesOnly || null,
    hideEmpty: hideEmpty || null,
    autoRequestOnly: autoRequestOnly || null,
  };
  return http.get('/api/studios', { params, signal });
}

export function getPerformerDetails(
  performerId: string,
  signal?: AbortSignal,
): Promise<PerformerDetails> {
  return http.get(`/api/performers/${encodeURIComponent(performerId)}`, { signal });
}

export function getStudioDetails(studioId: string, signal?: AbortSignal): Promise<StudioDetails> {
  return http.get(`/api/studios/${encodeURIComponent(studioId)}`, { signal });
}

export interface PerformerScenesQuery {
  sort: SceneFeedSort;
  direction: SortDirection;
  studioIds: string[];
  tagIds: string[];
  onlyFavoriteStudios: boolean;
}

export function getPerformerScenesFeed(
  performerId: string,
  page: number,
  perPage: number,
  { studioIds, tagIds, onlyFavoriteStudios, ...query }: PerformerScenesQuery,
  signal?: AbortSignal,
): Promise<DiscoverResponse> {
  const params = {
    page,
    perPage,
    ...query,
    studioIds: studioIds.join(',') || null,
    tagIds: tagIds.join(',') || null,
    onlyFavoriteStudios: onlyFavoriteStudios || null,
  };
  return http.get(`/api/performers/${encodeURIComponent(performerId)}/scenes`, { params, signal });
}

export function favoritePerformer(
  performerId: string,
  favorite: boolean,
): Promise<FavoriteMutationResponse> {
  return http.post(`/api/performers/${encodeURIComponent(performerId)}/favorite`, { favorite });
}

export function favoriteStudio(
  studioId: string,
  favorite: boolean,
): Promise<FavoriteMutationResponse> {
  return http.post(`/api/scenes/studios/${encodeURIComponent(studioId)}/favorite`, { favorite });
}
