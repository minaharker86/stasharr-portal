import { http } from './http';
import type {
  IntegrationResponse,
  IntegrationTestResponse,
  IntegrationType,
  UpdateIntegrationPayload,
} from './integrations.types';

export function getIntegrations(signal?: AbortSignal): Promise<IntegrationResponse[]> {
  return http.get('/api/integrations', { signal });
}

export function updateIntegration(
  type: IntegrationType,
  payload: UpdateIntegrationPayload,
): Promise<IntegrationResponse> {
  return http.put(`/api/integrations/${type}`, payload);
}

/** Saves the settings too, unless the test fails and the saved ones worked before. */
export function testIntegration(
  type: IntegrationType,
  payload: UpdateIntegrationPayload,
): Promise<IntegrationTestResponse> {
  return http.post(`/api/integrations/${type}/test`, payload);
}

export function resetIntegration(type: IntegrationType): Promise<IntegrationResponse> {
  return http.delete(`/api/integrations/${type}`);
}

export function resetAllIntegrations(): Promise<IntegrationResponse[]> {
  return http.delete('/api/integrations');
}
