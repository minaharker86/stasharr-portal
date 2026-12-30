import type {
  AutoRequestDefaults,
  AutoRequestDefaultsResponse,
  StudioAutoRequest,
  StudioAutoRequestPayload,
} from './auto-request.types';
import { http } from './http';

const studioPath = (studioId: string) =>
  `/api/studios/${encodeURIComponent(studioId)}/auto-request`;

export function getStudioAutoRequest(
  studioId: string,
  signal?: AbortSignal,
): Promise<StudioAutoRequest> {
  return http.get(studioPath(studioId), { signal });
}

export function updateStudioAutoRequest(
  studioId: string,
  payload: StudioAutoRequestPayload,
): Promise<StudioAutoRequest> {
  return http.put(studioPath(studioId), payload);
}

export function getAutoRequestDefaults(signal?: AbortSignal): Promise<AutoRequestDefaultsResponse> {
  return http.get('/api/auto-requests/defaults', { signal });
}

export function updateAutoRequestDefaults(
  payload: AutoRequestDefaults,
): Promise<AutoRequestDefaultsResponse> {
  return http.put('/api/auto-requests/defaults', payload);
}
