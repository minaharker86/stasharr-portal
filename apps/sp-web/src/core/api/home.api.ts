import type { PerformerStudioOption, SceneTagOption } from './discover.types';
import type {
  HomeRailConfig,
  HomeRailContentResponse,
  SaveHomeRailPayload,
  UpdateHomeRailsPayload,
} from './home.types';
import { http } from './http';

const railUrl = (id: string) => `/api/home/rails/${encodeURIComponent(id)}`;

export function getHomeRails(signal?: AbortSignal): Promise<HomeRailConfig[]> {
  return http.get('/api/home/rails', { signal });
}

/** Only for rails of the local library. The others use the scenes feed. */
export function getHomeRailItems(
  id: string,
  signal?: AbortSignal,
): Promise<HomeRailContentResponse> {
  return http.get(`${railUrl(id)}/items`, { signal });
}

/** Saves the order of the rails and which ones are enabled. */
export function updateHomeRails(payload: UpdateHomeRailsPayload): Promise<HomeRailConfig[]> {
  return http.put('/api/home/rails', payload);
}

export function createHomeRail(payload: SaveHomeRailPayload): Promise<HomeRailConfig> {
  return http.post('/api/home/rails', payload);
}

export function updateHomeRail(id: string, payload: SaveHomeRailPayload): Promise<HomeRailConfig> {
  return http.patch(railUrl(id), payload);
}

export function deleteHomeRail(id: string): Promise<void> {
  return http.delete(railUrl(id));
}

export function searchStashTags(query: string, signal?: AbortSignal): Promise<SceneTagOption[]> {
  return http.get('/api/home/stash/tags', { params: { query }, signal });
}

export function searchStashStudios(
  query: string,
  signal?: AbortSignal,
): Promise<PerformerStudioOption[]> {
  return http.get('/api/home/stash/studios', { params: { query }, signal });
}
