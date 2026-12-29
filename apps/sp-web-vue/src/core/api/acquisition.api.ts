import type { AcquisitionLifecycleFilter, AcquisitionScenesResponse } from './acquisition.types';
import { http } from './http';

export function getAcquisitionScenes(
  page: number,
  perPage: number,
  lifecycle: AcquisitionLifecycleFilter,
  signal?: AbortSignal,
): Promise<AcquisitionScenesResponse> {
  const params = { page, perPage, lifecycle: lifecycle === 'ANY' ? null : lifecycle };
  return http.get('/api/acquisition/scenes', { params, signal });
}
