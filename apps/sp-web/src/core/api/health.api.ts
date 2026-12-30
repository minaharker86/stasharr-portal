import { http } from './http';

export interface HealthStatusResponse {
  status: string;
  database: string;
  service: string;
  version: string;
}

export function getHealthStatus(signal?: AbortSignal): Promise<HealthStatusResponse> {
  return http.get('/api/v1/status', { signal });
}
