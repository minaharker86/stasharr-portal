<script setup lang="ts">
import Button from 'primevue/button';
import Message from 'primevue/message';
import { computed, ref, shallowRef } from 'vue';
import { apiErrorMessage } from '../../core/api/http';
import { getIndexingStatus, syncIndex } from '../../core/api/indexing.api';
import type { IndexingStatusResponse, ManualIndexingSyncJob } from '../../core/api/indexing.types';
import { useNotifications } from '../../core/notifications/use-notifications';
import BlockingLoader from '../../shared/feed/BlockingLoader.vue';
import LoadError from '../../shared/feed/LoadError.vue';
import { formatDateTime } from '../../shared/format-date-time';
import {
  describeJob,
  formatDuration,
  formatRunReason,
  freshnessChecks,
  indexHealth,
  JOB_STATUS_LABELS,
  type IndexingJob,
} from './indexing-jobs';

const notifications = useNotifications();

const status = shallowRef<IndexingStatusResponse | null>(null);
const loadError = ref<string | null>(null);
const result = ref<{ severity: 'success' | 'error'; text: string } | null>(null);
/** Only one thing runs at a time. */
const running = ref<ManualIndexingSyncJob | 'refresh' | null>(null);

async function refresh(): Promise<void> {
  if (running.value) {
    return;
  }
  running.value = 'refresh';
  loadError.value = null;
  result.value = null;
  try {
    status.value = await getIndexingStatus();
  } catch (error) {
    if (status.value) {
      const text = apiErrorMessage(error, 'Failed to refresh indexing status.');
      result.value = { severity: 'error', text };
    } else {
      loadError.value = apiErrorMessage(error, 'Failed to load indexing status from the API.');
    }
  } finally {
    running.value = null;
  }
}
void refresh();

async function sync(job: ManualIndexingSyncJob, label: string): Promise<void> {
  if (running.value) {
    return;
  }
  running.value = job;
  result.value = null;
  try {
    status.value = await syncIndex(job);
    const text = `${label} finished and indexing status was refreshed.`;
    result.value = { severity: 'success', text };
    notifications.success(`${label} finished`);
  } catch (error) {
    const text = apiErrorMessage(error, `Failed to run ${label}.`);
    result.value = { severity: 'error', text };
    notifications.error(text);
  } finally {
    running.value = null;
  }
}

const health = computed(() => status.value && indexHealth(status.value));
const jobs = computed(() => (status.value?.jobs ?? []).map(describeJob));
const metrics = computed<[string, string][]>(() => {
  if (!status.value) {
    return [];
  }
  const { totals, freshness } = status.value;
  return [
    ['Indexed scenes', totals.indexedScenes.toLocaleString()],
    ['Acquisition-tracked', totals.acquisitionTrackedScenes.toLocaleString()],
    ['Metadata backlog', totals.metadataBacklogScenes.toLocaleString()],
    ['Pending metadata', totals.metadataHydration.pending.toLocaleString()],
    ['Retryable metadata', totals.metadataHydration.retryable.toLocaleString()],
    ['Counts source', freshness.acquisitionCountsSource],
  ];
});

function jobDetails(job: IndexingJob): [string, string][] {
  return [
    ['Cadence', job.cadence],
    ['Started', formatDateTime(job.startedAt, 'Not recorded')],
    ['Last success', formatDateTime(job.lastSuccessAt, 'Never')],
    ['Last finish', formatDateTime(job.finishedAt, 'Never')],
    ['Duration', formatDuration(job.lastDurationMs)],
    ['Processed', job.processedCount?.toLocaleString() ?? 'n/a'],
    ['Updated', job.updatedCount?.toLocaleString() ?? 'n/a'],
    ['Last reason', formatRunReason(job.lastRunReason)],
  ];
}
</script>

<template>
  <section class="indexing-page">
    <header class="page-head">
      <div class="page-copy">
        <p class="eyebrow">Indexing</p>
        <h2>Indexing &amp; Sync</h2>
        <p class="lede">Indexing keeps Acquisition, Library, and status overlays fresh.</p>
        <p class="lede secondary">
          Use manual sync when you want to refresh data immediately after external changes.
        </p>
      </div>
    </header>

    <div v-if="loadError"><LoadError :message="loadError" @retry="refresh" /></div>
    <BlockingLoader v-else-if="!status || !health">Loading indexing status...</BlockingLoader>
    <template v-else>
      <Message v-if="result" :severity="result.severity">{{ result.text }}</Message>

      <section class="summary-grid">
        <article class="summary-card summary-card-hero" :class="health.tone">
          <div class="summary-head">
            <div>
              <p class="eyebrow">Index Health</p>
              <h2>{{ health.label }}</h2>
            </div>
            <Button
              type="button"
              data-testid="refresh-status"
              :disabled="!!running"
              :label="running === 'refresh' ? 'Refreshing...' : 'Refresh status'"
              @click="refresh"
            />
          </div>

          <p class="summary-copy">{{ health.description }}</p>

          <div class="inline-stats">
            <div class="inline-stat">
              <span>Last index write</span>
              <strong>{{ formatDateTime(status.freshness.lastIndexWriteAt, 'Never') }}</strong>
            </div>
            <div class="inline-stat">
              <span>Freshness window</span>
              <strong>{{ formatDuration(status.freshness.indexStatusMaxAgeMs) }}</strong>
            </div>
            <div class="inline-stat">
              <span>Tracked jobs</span>
              <strong>{{ jobs.length }}</strong>
            </div>
          </div>
        </article>

        <article class="summary-card">
          <p class="eyebrow">Snapshot</p>
          <div class="metric-grid">
            <div v-for="[label, value] in metrics" :key="label" class="metric-card">
              <span>{{ label }}</span>
              <strong>{{ value }}</strong>
            </div>
          </div>
        </article>

        <article class="summary-card">
          <p class="eyebrow">Freshness Signals</p>
          <div class="check-list">
            <div
              v-for="check in freshnessChecks(status)"
              :key="check.label"
              class="check-item"
              :class="check.ok ? 'ok' : 'warn'"
            >
              <span>{{ check.label }}</span>
              <strong>{{ check.ok ? 'OK' : 'Stale' }}</strong>
            </div>
          </div>
        </article>

        <article class="summary-card action-card">
          <p class="eyebrow">Manual Actions</p>
          <h2>Refresh indexed state on demand</h2>
          <p class="summary-copy">
            Metadata backfill improves local card detail and images over time.
          </p>

          <Button
            type="button"
            data-testid="sync-all"
            :disabled="!!running"
            :label="running === 'all' ? 'Syncing...' : 'Sync All'"
            @click="sync('all', 'Sync All')"
          />

          <p class="action-hint">
            Safe manual jobs: Whisparr Queue, Whisparr Movies, Library Projection, and Metadata
            Backfill.
          </p>
        </article>
      </section>

      <section class="jobs-shell">
        <div class="section-head">
          <div>
            <h2>Background Jobs</h2>
            <p>See cadence, last outcome, timing, counts, and any stored error.</p>
          </div>
        </div>

        <div class="jobs-list">
          <article
            v-for="job in jobs"
            :key="job.jobName"
            class="job-card"
            :class="`is-${job.status.toLowerCase()}`"
            :data-testid="`job-${job.jobName}`"
          >
            <div class="job-head">
              <div class="job-copy">
                <div class="job-title-row">
                  <h3>{{ job.label }}</h3>
                  <span class="status-pill" :class="`status-${job.status.toLowerCase()}`">
                    {{ JOB_STATUS_LABELS[job.status] }}
                  </span>
                </div>
                <p class="job-purpose">{{ job.purpose }}</p>
              </div>

              <Button
                v-if="job.triggerJob"
                type="button"
                :data-testid="`trigger-${job.jobName}`"
                :disabled="!!running || job.status === 'RUNNING'"
                :label="running === job.triggerJob ? 'Syncing...' : 'Sync now'"
                @click="sync(job.triggerJob, job.label)"
              />
              <span v-else class="job-passive">Automatic or internal</span>
            </div>

            <div class="job-meta-grid">
              <div v-for="[label, value] in jobDetails(job)" :key="label" class="meta-item">
                <span>{{ label }}</span>
                <strong>{{ value }}</strong>
              </div>
            </div>

            <div v-if="job.lastError" class="error-block">
              <h4>Last Error</h4>
              <p>{{ job.lastError }}</p>
            </div>
          </article>
        </div>
      </section>
    </template>
  </section>
</template>

<style scoped lang="scss">
.indexing-page {
  color: var(--text-primary);
  display: grid;
  gap: 1rem;
}

h2,
h3,
h4,
p {
  margin: 0;
}

.page-head {
  display: grid;
  gap: 0.35rem;
  padding: 1.1rem 1.15rem;
  border-radius: 20px;
  border: 1px solid var(--surface-panel-hero-border);
  background: var(--surface-panel-hero-background);
}

.page-copy {
  display: grid;
  gap: 0.35rem;
}

.eyebrow {
  font-size: 0.76rem;
  font-weight: 700;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: var(--text-muted);
}

.lede {
  max-width: 58rem;
  color: var(--text-primary);
}

.lede.secondary {
  color: var(--text-muted);
}

.summary-grid {
  display: grid;
  gap: 0.95rem;
  grid-template-columns: repeat(auto-fit, minmax(260px, 1fr));
}

.summary-card,
.job-card {
  border: 1px solid var(--surface-panel-border);
  border-radius: 16px;
  background: var(--surface-panel-background);
  box-shadow: var(--surface-panel-shadow);
}

.summary-card {
  padding: 1rem;
  display: grid;
  gap: 0.8rem;
}

.summary-card-hero {
  grid-column: span 2;
}

.summary-card-hero.tone-good {
  border-color: var(--tone-success-border);
}

.summary-card-hero.tone-warn {
  border-color: var(--tone-warning-border);
}

.summary-card-hero.tone-info {
  border-color: var(--tone-info-border);
}

.summary-head,
.section-head,
.job-head,
.job-title-row {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 0.75rem;
}

.summary-copy,
.section-head p,
.job-purpose,
.action-hint {
  color: var(--text-muted);
}

.inline-stats,
.metric-grid,
.job-meta-grid {
  display: grid;
  gap: 0.7rem;
}

.inline-stats {
  grid-template-columns: repeat(auto-fit, minmax(170px, 1fr));
}

.inline-stat,
.metric-card,
.meta-item,
.check-item {
  display: grid;
  gap: 0.25rem;
}

.inline-stat span,
.metric-card span,
.meta-item span,
.check-item span {
  color: var(--text-muted);
  font-size: 0.82rem;
}

.inline-stat strong,
.metric-card strong,
.meta-item strong,
.check-item strong {
  font-size: 0.96rem;
}

.metric-grid,
.job-meta-grid {
  grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
}

.metric-card,
.check-item {
  padding: 0.75rem;
  border-radius: 12px;
  border: 1px solid color-mix(in srgb, var(--border-subtle) 86%, transparent);
  background: color-mix(in srgb, var(--surface-elevated) 84%, var(--surface-1));
}

.check-list {
  display: grid;
  gap: 0.6rem;
}

.check-item {
  grid-template-columns: 1fr auto;
  align-items: center;
}

.check-item.ok strong {
  color: var(--tone-success-text);
}

.check-item.warn strong {
  color: var(--tone-warning-text);
}

.action-card h2 {
  font-size: 1.1rem;
}

.jobs-shell {
  display: grid;
  gap: 0.8rem;
}

.jobs-list {
  display: grid;
  gap: 0.9rem;
}

.job-card {
  padding: 1rem;
  display: grid;
  gap: 0.9rem;
}

.job-card.is-running {
  border-color: var(--tone-info-border);
}

.job-card.is-failed {
  border-color: color-mix(in srgb, var(--danger) 52%, var(--border-subtle));
}

.job-copy {
  display: grid;
  gap: 0.35rem;
}

.status-pill,
.job-passive {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 2rem;
  padding: 0.3rem 0.7rem;
  border-radius: 999px;
  font-size: 0.82rem;
  font-weight: 700;
  white-space: nowrap;
}

.status-pill.status-idle {
  background: color-mix(in srgb, var(--surface-elevated) 78%, transparent);
  color: var(--text-muted);
}

.status-pill.status-running {
  background: var(--tone-info-background);
  color: var(--tone-info-text);
}

.status-pill.status-succeeded {
  background: var(--tone-success-background);
  color: var(--tone-success-text);
}

.status-pill.status-failed {
  background: var(--tone-danger-background);
  color: var(--tone-danger-text);
}

.job-passive {
  border: 1px solid var(--border-subtle);
  color: var(--text-muted);
}

.error-block {
  display: grid;
  gap: 0.35rem;
  padding: 0.8rem;
  border-radius: 12px;
  border: 1px solid var(--tone-danger-border);
  background: var(--tone-danger-background);
}

.error-block h4 {
  font-size: 0.92rem;
}

.error-block p {
  color: var(--text-primary);
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  font-family: 'IBM Plex Mono', 'SFMono-Regular', Consolas, 'Liberation Mono', monospace;
  font-size: 0.82rem;
}

.indexing-page :deep(.p-button) {
  padding: 0.45rem 0.78rem;
  border-radius: 9px;
  border: 1px solid var(--button-border);
  background: var(--button-bg);
  color: var(--button-text);
  cursor: pointer;
}

.indexing-page :deep(.p-button:disabled) {
  opacity: 0.7;
  cursor: default;
}

@media (max-width: 920px) {
  .summary-card-hero {
    grid-column: span 1;
  }
}

@media (max-width: 720px) {
  .page-head,
  .summary-head,
  .section-head,
  .job-head,
  .job-title-row {
    flex-direction: column;
    align-items: flex-start;
  }
}
</style>
