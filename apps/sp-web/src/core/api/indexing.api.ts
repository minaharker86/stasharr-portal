import { http } from './http';
import type { IndexingStatusResponse, ManualIndexingSyncJob } from './indexing.types';

export function getIndexingStatus(signal?: AbortSignal): Promise<IndexingStatusResponse> {
  return http.get('/api/indexing/status', { signal });
}

/** Runs a job and answers when it is done. */
export function syncIndex(job: ManualIndexingSyncJob): Promise<IndexingStatusResponse> {
  return http.post('/api/indexing/sync', undefined, { params: { job } });
}
