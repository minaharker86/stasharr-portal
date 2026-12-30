<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { useRoute } from 'vue-router';
import { getAcquisitionScenes } from '../../core/api/acquisition.api';
import type {
  AcquisitionCountsByLifecycle,
  AcquisitionLifecycleFilter,
  AcquisitionSceneItem,
} from '../../core/api/acquisition.types';
import { useRuntimeHealthStore } from '../../core/api/runtime-health.store';
import { useSetupStore } from '../../core/api/setup.store';
import FeedView from '../../shared/feed/FeedView.vue';
import { useInfiniteFeed } from '../../shared/feed/use-infinite-feed';
import { buildReadinessPageAlert, initialIndexingGuidance } from '../../shared/readiness/readiness';
import { readChoice, useRouteFilters } from '../../shared/route-query';
import SceneStatusBadge from '../../shared/scene-status/SceneStatusBadge.vue';
import {
  LIFECYCLES,
  copyFor,
  emptyStateCopy,
  operationalDetail,
  sceneCount,
} from './acquisition-copy';

const PAGE_SIZE = 24;
const LIFECYCLE_FILTERS = ['ANY', ...LIFECYCLES.map(({ state }) => state)] as const;

const route = useRoute();
const setup = useSetupStore();
const runtimeHealth = useRuntimeHealthStore();

// --- Scenes ---

const { filters: lifecycle, update } = useRouteFilters<AcquisitionLifecycleFilter>((query) =>
  readChoice(query, 'lifecycle', LIFECYCLE_FILTERS, 'ANY'),
);
const counts = ref<AcquisitionCountsByLifecycle | null>(null);
const feed = useInfiniteFeed<AcquisitionSceneItem>({
  async load(page, signal) {
    const response = await getAcquisitionScenes(page, PAGE_SIZE, lifecycle.value, signal);
    counts.value = response.countsByLifecycle;
    return response;
  },
  errorMessages: {
    first: 'Failed to load acquisition feed from the API.',
    more: 'Failed to load more acquisition scenes.',
  },
});
const { items, total, error } = feed;
watch(lifecycle, feed.reload, { immediate: true });
// Broken services are a common reason for a failure, so check them again right away.
watch(error, (message) => message && runtimeHealth.requestRefresh());

function focusOn(next: AcquisitionLifecycleFilter): void {
  if (next !== lifecycle.value) {
    void update({ lifecycle: next === 'ANY' ? null : next });
  }
}

const detailsLink = (item: AcquisitionSceneItem) => ({
  path: `/scene/${item.id}`,
  query: { returnTo: route.fullPath },
});

// --- Texts ---

const totalTracked = computed(() =>
  Object.values(counts.value ?? {}).reduce((sum: number, count: number) => sum + count, 0),
);
const failedCount = computed(() => counts.value?.FAILED ?? 0);

const summaryCards = computed(() => [
  {
    lifecycle: 'ANY' as const,
    label: 'All Tracked',
    tone: 'overview',
    count: totalTracked.value,
    summary:
      totalTracked.value === 0
        ? 'Nothing is moving through acquisition right now.'
        : failedCount.value > 0
          ? `${sceneCount(failedCount.value)} need attention before the rest.`
          : 'Imported scenes leave this page and continue in Library.',
  },
  ...LIFECYCLES.map(({ state, label, tone, summary }) => ({
    lifecycle: state,
    label,
    tone,
    count: counts.value?.[state] ?? 0,
    summary,
  })),
]);

const intro = computed(() => {
  const focus = copyFor(lifecycle.value);
  if (focus) {
    return {
      title: `${focus.label} focus`,
      summary: `${total.value} ${focus.label.toLowerCase()} scenes match the current focus.`,
      hint: focus.description,
    };
  }
  return {
    title: 'Look here first, then work down the pipeline',
    summary:
      failedCount.value > 0
        ? `${sceneCount(failedCount.value)} need attention first. The remaining sections show what is still progressing normally.`
        : `${sceneCount(totalTracked.value)} are moving through Whisparr and toward your library right now.`,
    hint: 'Failed scenes surface first, then import handoff work, active downloads, and passive queued requests.',
  };
});

const sections = computed(() =>
  LIFECYCLES.map((copy) => {
    const scenes = items.value.filter(({ status }) => status.state === copy.state);
    const count = counts.value?.[copy.state] ?? 0;
    return {
      ...copy,
      scenes,
      hasMore: count > scenes.length,
      countLabel:
        count === scenes.length
          ? sceneCount(count)
          : `${sceneCount(scenes.length)} shown of ${count}`,
    };
  }).filter(({ scenes }) => scenes.length > 0),
);

const pageAlert = computed(() =>
  buildReadinessPageAlert('acquisition', setup.status, runtimeHealth.status),
);
const emptyState = computed(() => emptyStateCopy(lifecycle.value, pageAlert.value !== null));
</script>

<template>
  <main class="acquisition-page app-page-shell">
    <header class="page-head app-page-header">
      <div class="page-copy app-page-header__copy">
        <h1>Acquisition</h1>
        <p class="app-page-lede">
          Track requested scenes through Whisparr and into your Stash library.
        </p>
      </div>
    </header>

    <section
      v-if="pageAlert"
      class="page-alert app-page-alert"
      data-testid="acquisition-degraded-state"
      role="status"
    >
      <div class="page-alert-copy app-page-alert__copy">
        <p class="app-page-eyebrow">{{ pageAlert.eyebrow }}</p>
        <h2>{{ pageAlert.title }}</h2>
        <p>{{ pageAlert.message }}</p>
      </div>

      <div class="page-alert-actions app-action-row">
        <RouterLink class="primary-link small" to="/settings/integrations">
          Repair integrations
        </RouterLink>
        <RouterLink class="secondary-link small" to="/settings/indexing">Open Indexing</RouterLink>
        <RouterLink class="secondary-link small" to="/scenes">Open Scenes</RouterLink>
      </div>
    </section>

    <!-- Stays while another focus loads, so that the pressed button keeps the keyboard focus. -->
    <section v-if="counts && !error" class="summary-shell" aria-label="Acquisition summary">
      <button
        v-for="card in summaryCards"
        :key="card.lifecycle"
        type="button"
        class="summary-card"
        :class="{ 'is-active': lifecycle === card.lifecycle }"
        :aria-pressed="lifecycle === card.lifecycle"
        :data-tone="card.tone"
        :data-testid="`summary-card-${card.lifecycle}`"
        @click="focusOn(card.lifecycle)"
      >
        <span class="summary-card-label">{{ card.label }}</span>
        <strong class="summary-card-count">{{ card.count }}</strong>
        <span class="summary-card-copy">{{ card.summary }}</span>
      </button>
    </section>

    <FeedView
      :feed="feed"
      loading-text="Loading acquisition feed..."
      loading-more-text="Loading more acquisition scenes..."
    >
      <template #empty>
        <section
          class="state-shell empty-shell app-state-block"
          data-testid="acquisition-empty-state"
        >
          <p class="app-page-eyebrow">Pipeline Quiet</p>
          <h2>{{ emptyState.title }}</h2>
          <p class="app-state-copy">{{ emptyState.message }}</p>
          <p v-if="lifecycle === 'ANY'" class="app-state-copy">{{ initialIndexingGuidance() }}</p>

          <div class="state-actions app-action-row">
            <button
              v-if="lifecycle !== 'ANY'"
              type="button"
              class="secondary-action"
              @click="focusOn('ANY')"
            >
              Show all tracked
            </button>
            <RouterLink class="primary-link" to="/scenes">Open Scenes</RouterLink>
            <RouterLink class="secondary-link" to="/settings/indexing">Open Indexing</RouterLink>
            <RouterLink class="secondary-link" to="/library">Open Library</RouterLink>
            <RouterLink v-if="pageAlert" class="secondary-link" to="/settings/integrations">
              Repair integrations
            </RouterLink>
          </div>
        </section>
      </template>

      <section class="section-shell app-section-panel">
        <div class="section-shell-head app-section-head">
          <div class="app-section-head__copy">
            <p class="app-page-eyebrow">Operational View</p>
            <h2>{{ intro.title }}</h2>
            <p class="app-section-copy">{{ intro.summary }}</p>
            <p class="app-section-copy app-section-copy--muted">{{ intro.hint }}</p>
          </div>

          <button
            v-if="lifecycle !== 'ANY'"
            type="button"
            class="secondary-action"
            @click="focusOn('ANY')"
          >
            Show all tracked
          </button>
        </div>

        <section
          v-for="section in sections"
          :key="section.state"
          class="lifecycle-section app-section-panel"
          :data-tone="section.tone"
          :data-testid="`lifecycle-section-${section.state}`"
        >
          <div class="lifecycle-section-head app-section-head">
            <div class="app-section-head__copy">
              <div class="section-title-row">
                <h3>{{ section.label }}</h3>
                <span class="section-count">{{ section.countLabel }}</span>
                <span v-if="section.state === 'FAILED'" class="section-priority">
                  Needs attention
                </span>
              </div>
              <p>{{ section.description }}</p>
            </div>

            <button
              v-if="lifecycle === 'ANY' && section.hasMore"
              type="button"
              class="secondary-action compact"
              @click="focusOn(section.state)"
            >
              View all {{ section.label.toLowerCase() }}
            </button>
          </div>

          <div class="acquisition-list">
            <article
              v-for="item in section.scenes"
              :key="item.id"
              class="acquisition-card"
              :data-state="item.status.state"
            >
              <RouterLink
                class="card-art-link"
                :to="detailsLink(item)"
                :aria-label="`Open scene details for ${item.title}`"
              >
                <img
                  v-if="item.cardImageUrl ?? item.imageUrl"
                  class="card-art"
                  :src="(item.cardImageUrl ?? item.imageUrl)!"
                  :alt="item.title"
                  loading="lazy"
                />
                <div v-else class="card-art placeholder" aria-hidden="true"></div>
              </RouterLink>

              <div class="card-body">
                <div class="card-status-row">
                  <SceneStatusBadge class="row-status-badge" :status="item.status" />
                  <p v-if="item.releaseDate" class="release-date">
                    <time :datetime="item.releaseDate">{{ item.releaseDate }}</time>
                  </p>
                  <span v-if="item.studio" class="studio-pill">{{ item.studio }}</span>
                </div>

                <div class="card-copy">
                  <h4 class="card-title">
                    <RouterLink :to="detailsLink(item)">{{ item.title }}</RouterLink>
                  </h4>
                  <p class="helper" :class="{ 'helper-failed': section.state === 'FAILED' }">
                    {{ section.helper }}
                  </p>
                  <p
                    v-if="operationalDetail(item)"
                    class="detail"
                    :class="{ 'detail-failed': section.state === 'FAILED' }"
                  >
                    {{ operationalDetail(item) }}
                  </p>
                </div>

                <div class="card-actions app-action-row">
                  <RouterLink class="primary-link small" :to="detailsLink(item)">
                    Scene details
                  </RouterLink>
                  <a
                    v-if="item.whisparrViewUrl"
                    class="secondary-link small"
                    :href="item.whisparrViewUrl"
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label="View in Whisparr in a new tab"
                    title="View in Whisparr in a new tab"
                  >
                    View in Whisparr
                  </a>
                </div>
              </div>
            </article>
          </div>
        </section>
      </section>
    </FeedView>
  </main>
</template>

<style scoped lang="scss">
.acquisition-page {
  color: var(--text-primary);
}

h1,
h2,
h3,
h4,
p {
  margin: 0;
}

a {
  color: inherit;
}

.page-alert,
.state-shell,
.section-shell {
  margin-top: 1.1rem;
}

.page-alert {
  --app-alert-border: 1px solid var(--acquisition-alert-border);
  --app-alert-radius: 18px;
  --app-alert-padding: 1rem 1.1rem;
  --app-alert-bg: var(--acquisition-alert-bg);
}

.page-alert-copy p:last-child {
  color: var(--text-muted);
  max-width: 66ch;
}

.summary-shell {
  margin-top: 1.1rem;
  display: grid;
  gap: 0.75rem;
  grid-template-columns: repeat(6, minmax(0, 1fr));
}

.summary-card {
  grid-column: span 1;
  width: 100%;
  min-height: 8.7rem;
  border-radius: 18px;
  border: 1px solid var(--acquisition-overview-border);
  padding: 0.95rem 1rem;
  text-align: left;
  color: var(--text-primary);
  cursor: pointer;
  background: var(--acquisition-overview-bg);
  transition:
    transform 140ms ease,
    border-color 140ms ease,
    box-shadow 140ms ease;
}

.summary-card[data-tone='overview'] {
  grid-column: span 2;
}

.summary-card:hover {
  transform: translateY(-1px);
}

.summary-card.is-active {
  border-color: color-mix(in srgb, var(--focus-ring) 62%, transparent);
  box-shadow:
    0 18px 36px rgb(12 20 30 / 12%),
    0 0 0 1px color-mix(in srgb, var(--focus-ring) 18%, transparent);
}

.summary-card-label {
  display: block;
  font-size: 0.8rem;
  font-weight: 700;
  color: var(--text-muted);
  text-transform: uppercase;
  letter-spacing: 0.05em;
}

.summary-card-count {
  display: block;
  margin-top: 0.35rem;
  font-size: clamp(1.7rem, 3vw, 2.35rem);
  line-height: 1;
}

.summary-card-copy {
  display: block;
  margin-top: 0.55rem;
  font-size: 0.88rem;
  line-height: 1.45;
  color: var(--text-muted);
}

.state-shell {
  --app-state-border: 1px dashed color-mix(in srgb, var(--border-strong) 60%, transparent);
  --app-state-radius: 18px;
  --app-state-padding: 1.2rem;
  --app-state-gap: 0.8rem;
  --app-state-bg: color-mix(in srgb, var(--surface-elevated) 94%, var(--surface-1));
}

.empty-shell {
  padding: 1.35rem 1.2rem;
}

.section-shell {
  --app-section-border: 1px solid color-mix(in srgb, var(--border-strong) 55%, transparent);
  --app-section-radius: 22px;
  --app-section-padding: 1rem;
  --app-section-bg: color-mix(in srgb, var(--surface-elevated) 94%, var(--surface-1));
}

.lifecycle-section {
  margin-top: 1rem;
  --app-section-radius: 18px;
  --app-section-padding: 0.95rem;
  --app-section-border: 1px solid color-mix(in srgb, var(--border-strong) 52%, transparent);
  --app-section-bg: color-mix(in srgb, var(--surface-elevated) 92%, var(--surface-1));
}

.summary-card[data-tone='attention'],
.lifecycle-section[data-tone='attention'] {
  background: var(--acquisition-attention-bg);
  border-color: var(--acquisition-attention-border);
}

.summary-card[data-tone='pending'],
.lifecycle-section[data-tone='pending'] {
  background: var(--acquisition-pending-bg);
  border-color: var(--acquisition-pending-border);
}

.summary-card[data-tone='active'],
.lifecycle-section[data-tone='active'] {
  background: var(--acquisition-active-bg);
  border-color: var(--acquisition-active-border);
}

.summary-card[data-tone='passive'],
.lifecycle-section[data-tone='passive'] {
  background: var(--acquisition-passive-bg);
  border-color: var(--acquisition-passive-border);
}

.lifecycle-section-head p {
  color: var(--text-muted);
  line-height: 1.45;
  max-width: 68ch;
}

.section-title-row {
  display: flex;
  align-items: center;
  gap: 0.6rem;
  flex-wrap: wrap;
}

.section-count,
.section-priority,
.studio-pill,
.release-date {
  display: inline-flex;
  align-items: center;
  min-height: 1.8rem;
  border-radius: 999px;
  padding: 0.18rem 0.62rem;
  font-size: 0.76rem;
}

.section-count,
.studio-pill,
.release-date {
  border: 1px solid var(--acquisition-chip-border);
  background: var(--acquisition-chip-bg);
  color: var(--acquisition-chip-text);
}

.section-count {
  font-weight: 700;
}

.section-priority {
  border: 1px solid var(--acquisition-attention-border);
  background: color-mix(in srgb, var(--badge-failed-bg) 82%, var(--surface-elevated));
  color: var(--acquisition-attention-copy);
  font-weight: 700;
}

.acquisition-list {
  margin-top: 0.85rem;
  display: grid;
  gap: 0.8rem;
}

.acquisition-card {
  display: grid;
  grid-template-columns: minmax(160px, 220px) minmax(0, 1fr);
  gap: 0.95rem;
  padding: 0.75rem;
  border-radius: 16px;
  border: 1px solid var(--acquisition-card-border);
  background: var(--acquisition-card-bg);
}

.acquisition-card[data-state='FAILED'] {
  border-color: var(--acquisition-attention-border);
  box-shadow: 0 0 0 1px color-mix(in srgb, var(--badge-failed-border) 24%, transparent);
}

.acquisition-card[data-state='IMPORT_PENDING'] {
  border-color: var(--acquisition-pending-border);
}

.acquisition-card[data-state='DOWNLOADING'] {
  border-color: var(--acquisition-active-border);
}

.card-art-link {
  border-radius: 12px;
  overflow: hidden;
  min-height: 0;
  background: var(--surface-2);
  display: block;
  align-self: stretch;
}

.card-art-link:focus-visible,
.card-title a:focus-visible,
.primary-link:focus-visible,
.secondary-link:focus-visible,
.summary-card:focus-visible,
.secondary-action:focus-visible {
  outline: 2px solid var(--focus-ring);
  outline-offset: 3px;
}

.card-art {
  width: 100%;
  height: 100%;
  min-height: 100%;
  aspect-ratio: 4 / 3;
  object-fit: cover;
  display: block;
}

.card-art.placeholder {
  background: linear-gradient(
    135deg,
    color-mix(in srgb, var(--surface-2) 88%, var(--surface-elevated)),
    var(--acquisition-placeholder-end)
  );
}

.card-body {
  display: grid;
  gap: 0.75rem;
  align-content: start;
}

.card-status-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.55rem;
}

.studio-pill {
  max-width: min(16rem, 100%);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.row-status-badge.badge {
  padding: 0.18rem 0.62rem;
  font-size: 0.74rem;
  line-height: 1.2;
  box-shadow: none;
}

.card-copy {
  display: grid;
  gap: 0.34rem;
}

.card-title {
  font-size: 1.08rem;
  line-height: 1.25;
}

.card-title a {
  text-decoration: none;
}

.card-title a:hover {
  text-decoration: underline;
}

.helper,
.detail {
  max-width: 70ch;
  line-height: 1.5;
}

.helper {
  font-size: 0.92rem;
}

.detail {
  color: var(--text-muted);
  font-size: 0.86rem;
}

.helper-failed,
.detail-failed {
  color: var(--acquisition-attention-copy);
}

.primary-link,
.secondary-link,
.secondary-action {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 2.3rem;
  border-radius: 999px;
  padding: 0.45rem 0.88rem;
  text-decoration: none;
  font-size: 0.86rem;
  font-weight: 700;
  transition:
    transform 140ms ease,
    border-color 140ms ease,
    background 140ms ease;
}

.primary-link:hover,
.secondary-link:hover,
.secondary-action:hover {
  transform: translateY(-1px);
}

.primary-link {
  border: 1px solid color-mix(in srgb, var(--focus-ring) 52%, transparent);
  background: color-mix(in srgb, var(--focus-ring) 14%, var(--surface-elevated));
}

.secondary-link,
.secondary-action {
  border: 1px solid color-mix(in srgb, var(--border-strong) 56%, transparent);
  background: color-mix(in srgb, var(--surface-elevated) 96%, var(--surface-1));
}

.secondary-action {
  cursor: pointer;
}

.small,
.compact {
  min-height: 2rem;
  padding: 0.34rem 0.72rem;
  font-size: 0.8rem;
}

@media (max-width: 1100px) {
  .summary-shell {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .summary-card[data-tone='overview'] {
    grid-column: span 2;
  }
}

@media (max-width: 860px) {
  .page-alert,
  .section-shell-head,
  .lifecycle-section-head {
    flex-direction: column;
  }

  .acquisition-card {
    grid-template-columns: 1fr;
  }

  .card-art-link {
    max-width: 100%;
  }
}

@media (max-width: 640px) {
  .acquisition-page {
    padding-inline: 0.85rem;
  }

  .summary-shell {
    grid-template-columns: 1fr;
  }

  .summary-card[data-tone='overview'] {
    grid-column: span 1;
  }
}
</style>
