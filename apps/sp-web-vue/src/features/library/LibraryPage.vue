<script setup lang="ts">
import Select from 'primevue/select';
import { computed, ref, watch } from 'vue';
import { useRoute } from 'vue-router';
import {
  getLibraryScenes,
  searchLibraryStudios,
  searchLibraryTags,
} from '../../core/api/library.api';
import type { LibrarySceneItem } from '../../core/api/library.types';
import { useRuntimeHealthStore } from '../../core/api/runtime-health.store';
import { useSetupStore } from '../../core/api/setup.store';
import FeedView from '../../shared/feed/FeedView.vue';
import { useInfiniteFeed } from '../../shared/feed/use-infinite-feed';
import NamedIdPicker from '../../shared/filters/NamedIdPicker.vue';
import SortDirectionButton from '../../shared/filters/SortDirectionButton.vue';
import { TAG_MODE_OPTIONS } from '../../shared/filters/scene-options';
import { useTextFilter } from '../../shared/filters/use-text-filter';
import {
  buildReadinessPageAlert,
  firstUseEmptyStateCopy,
  initialIndexingGuidance,
} from '../../shared/readiness/readiness';
import { chooseWith, useRouteFilters, writeNamedIds, type NamedId } from '../../shared/route-query';
import SceneCard from '../../shared/scene-card/SceneCard.vue';
import type { CardLinkTarget } from '../../shared/scene-card/card-link';
import {
  DEFAULTS,
  FAVORITE_FILTERS,
  NO_FILTERS,
  SORT_OPTIONS,
  hasActiveFilters,
  isNarrowed,
  parseLibraryFilters,
  toFeedQuery,
} from './library-filters';

const PAGE_SIZE = 24;
const DATE_TIME = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });

const route = useRoute();
const { filters, update } = useRouteFilters(parseLibraryFilters);
const setup = useSetupStore();
const runtimeHealth = useRuntimeHealthStore();

// --- Scenes ---

const latestSyncAt = ref<string | null>(null);
const feedQuery = computed(() => toFeedQuery(filters.value));
const feed = useInfiniteFeed<LibrarySceneItem>({
  async load(page, signal) {
    const response = await getLibraryScenes(page, PAGE_SIZE, feedQuery.value, signal);
    latestSyncAt.value = response.latestSyncAt;
    return response;
  },
  errorMessages: {
    first: 'Failed to load the local library feed from the API.',
    more: 'Failed to load more local library scenes.',
  },
});
const { items, total, loading, error } = feed;
watch(() => JSON.stringify(feedQuery.value), feed.reload, { immediate: true });

const cardLink = ({ activeCatalogSceneId, viewUrl }: LibrarySceneItem): CardLinkTarget =>
  activeCatalogSceneId
    ? { to: { path: `/scene/${activeCatalogSceneId}`, query: { returnTo: route.fullPath } } }
    : { href: viewUrl };

// --- Filters ---

const choose = chooseWith(update, DEFAULTS);
const queryInput = useTextFilter(
  () => filters.value.query,
  (query) => void update({ query: query || null }, { replace: true }),
);

const setTags = (tags: NamedId[]) => void update(writeNamedIds(tags, 'tags', 'tagNames'));
const setStudios = (studios: NamedId[]) =>
  void update(writeNamedIds(studios, 'studios', 'studioNames'));

const narrowed = computed(() => isNarrowed(filters.value));
const canReset = computed(
  () => hasActiveFilters(filters.value) || queryInput.value.trim().length > 0,
);

function resetFilters(): void {
  queryInput.value = '';
  void update(NO_FILTERS);
}

/** Every filter that hides scenes, with what removes it. */
const chips = computed(() => {
  const { query, tags, studios } = filters.value;
  return [
    ...(query
      ? [{ key: 'query', label: `Query: ${query}`, remove: () => void update({ query: null }) }]
      : []),
    ...studios.map(({ id, name }) => ({
      key: `studio-${id}`,
      label: `Studio: ${name}`,
      remove: () => setStudios(studios.filter((studio) => studio.id !== id)),
    })),
    ...tags.map(({ id, name }) => ({
      key: `tag-${id}`,
      label: `Tag: ${name}`,
      remove: () => setTags(tags.filter((tag) => tag.id !== id)),
    })),
    ...FAVORITE_FILTERS.filter(({ key }) => filters.value[key]).map(({ key, label }) => ({
      key,
      label,
      remove: () => void update({ [key]: null }),
    })),
  ];
});

// --- Guidance ---

const summary = computed(() => {
  const count = total.value.toLocaleString();
  const one = total.value === 1;
  const { sort, dir } = filters.value;
  const order = SORT_OPTIONS.find(({ value }) => value === sort)!.summary[dir];
  return narrowed.value
    ? `${count} ${one ? 'match' : 'matches'} / ${order}`
    : `${count} local ${one ? 'scene' : 'scenes'} / ${order}`;
});

const pageAlert = computed(() => {
  const alert = buildReadinessPageAlert('library', setup.status, runtimeHealth.status);
  if (alert?.eyebrow !== 'Runtime Outage') {
    return alert;
  }
  const syncedAt = latestSyncAt.value ? new Date(latestSyncAt.value) : null;
  const freshness =
    syncedAt && !Number.isNaN(syncedAt.getTime())
      ? `Currently showing projected library data synced through ${DATE_TIME.format(syncedAt)}.`
      : 'Current library sync freshness is unknown.';
  return { ...alert, message: `${alert.message} ${freshness}` };
});

const emptyState = computed(() => {
  if (narrowed.value) {
    return {
      title: 'Nothing matches the current library view',
      message:
        'Clear or adjust the current filters to bring local scenes back into view. If you just imported something, Stash or indexing may still be catching up.',
    };
  }
  const copy = firstUseEmptyStateCopy('library');
  if (pageAlert.value) {
    return {
      ...copy,
      message:
        'Library may be empty because Stash is degraded. Repair the integration, then run Sync All from Indexing & Sync if the local library still has not appeared.',
    };
  }
  return latestSyncAt.value
    ? {
        ...copy,
        message:
          'Indexing has run, but Stasharr did not find local scenes for this view. Check Stash for imported scenes, then run Sync All after new imports.',
      }
    : copy;
});
</script>

<template>
  <main class="library-page app-page-shell app-page-shell--wide">
    <header class="app-page-header__copy">
      <h1>Library</h1>
      <p class="app-page-lede">Browse scenes already indexed from your local Stash library.</p>
      <p v-if="!loading && !error" class="state app-page-meta">{{ summary }}</p>
    </header>

    <section
      v-if="pageAlert"
      class="page-alert app-page-alert"
      data-testid="library-degraded-state"
      role="status"
    >
      <div class="page-alert-copy app-page-alert__copy">
        <p class="page-alert-title app-page-alert__title">{{ pageAlert.title }}</p>
        <p>{{ pageAlert.message }}</p>
      </div>

      <div class="page-alert-actions app-action-row">
        <RouterLink class="secondary-link small" to="/settings/integrations">
          Repair integrations
        </RouterLink>
        <RouterLink class="secondary-link small" to="/settings/indexing">Open Indexing</RouterLink>
        <RouterLink class="secondary-link small" to="/acquisition">Track Imports</RouterLink>
      </div>
    </section>

    <section
      class="controls-shell app-section-panel app-control-shell"
      aria-label="Library controls"
    >
      <div class="controls-header app-control-shell__header">
        <span class="controls-title app-control-title">Local Library</span>
        <div class="controls-actions app-action-row">
          <button
            type="button"
            class="reset-filters-button"
            :disabled="!canReset"
            title="Clear filters and return to the default local library view"
            @click="resetFilters"
          >
            Clear Filters
          </button>
        </div>
      </div>

      <div class="controls-row app-control-grid">
        <label class="control-field--query app-control-field">
          <span class="app-control-label">Text Query</span>
          <input
            v-model="queryInput"
            class="app-control-input"
            type="search"
            inputmode="search"
            placeholder="Search titles, descriptions, or studios"
          />
        </label>

        <div class="control-field--studio app-control-field">
          <span id="library-studios-label" class="app-control-label">Studio Filter</span>
          <NamedIdPicker
            :model-value="filters.studios"
            :search="searchLibraryStudios"
            subject="local studios"
            aria-labelledby="library-studios-label"
            filter-placeholder="Search local studios"
            placeholder="Choose local studios"
            @update:model-value="setStudios"
          />
        </div>

        <div class="control-field--tag app-control-field">
          <span id="library-tags-label" class="app-control-label">Tag Filter</span>
          <div class="tag-input-row app-control-inline">
            <NamedIdPicker
              :model-value="filters.tags"
              :search="searchLibraryTags"
              subject="local tags"
              aria-labelledby="library-tags-label"
              filter-placeholder="Search local tags"
              placeholder="Select matching tags"
              @update:model-value="setTags"
            />
            <Select
              class="tag-mode-select"
              :model-value="filters.mode"
              aria-label="Tag matching"
              :options="TAG_MODE_OPTIONS"
              option-label="label"
              option-value="value"
              overlay-class="app-overlay-panel"
              @update:model-value="choose('mode', $event)"
            />
          </div>
        </div>

        <div class="control-field--sort app-control-field">
          <span id="library-sort-label" class="app-control-label">Sort By</span>
          <div class="app-control-inline">
            <Select
              :model-value="filters.sort"
              aria-labelledby="library-sort-label"
              :options="SORT_OPTIONS"
              option-label="label"
              option-value="value"
              overlay-class="app-overlay-panel"
              @update:model-value="choose('sort', $event)"
            />
            <SortDirectionButton :direction="filters.dir" @change="choose('dir', $event)" />
          </div>
        </div>

        <div class="control-field--favorites app-control-field">
          <span id="library-favorites-label" class="app-control-label">
            Local Favorite Overlays
          </span>
          <div
            class="local-favorites-toggles"
            role="group"
            aria-labelledby="library-favorites-label"
          >
            <button
              v-for="{ key, label } in FAVORITE_FILTERS"
              :key="key"
              type="button"
              class="filter-toggle"
              :class="{ 'is-active': filters[key] }"
              :aria-pressed="filters[key]"
              @click="update({ [key]: filters[key] ? null : '1' })"
            >
              {{ label }}
            </button>
          </div>
        </div>
      </div>

      <p class="controls-note app-control-note">
        Filters apply to indexed local scenes. Favorite overlay toggles use Stash favorites only.
      </p>

      <div v-if="chips.length > 0" class="active-filters" data-testid="library-active-filters">
        <span class="active-filters-label">Active filters</span>
        <div class="active-filters-list">
          <button
            v-for="chip in chips"
            :key="chip.key"
            type="button"
            class="filter-chip"
            :title="`Remove filter ${chip.label}`"
            @click="chip.remove"
          >
            {{ chip.label }}
            <i class="pi pi-times" aria-hidden="true"></i>
          </button>
        </div>
      </div>
    </section>

    <FeedView
      :feed="feed"
      loading-text="Loading local library..."
      loading-more-text="Loading more local scenes..."
    >
      <template #empty>
        <section class="state-shell app-state-block" data-testid="library-empty-state">
          <h2>{{ emptyState.title }}</h2>
          <p class="app-state-copy">{{ emptyState.message }}</p>
          <p v-if="!narrowed" class="app-state-copy">{{ initialIndexingGuidance() }}</p>

          <div class="state-actions app-action-row">
            <template v-if="narrowed">
              <button type="button" class="secondary-link" @click="resetFilters">
                Clear filters
              </button>
              <RouterLink class="primary-link" to="/scenes">Browse Scenes</RouterLink>
              <RouterLink class="secondary-link" to="/acquisition">Track Imports</RouterLink>
            </template>
            <template v-else>
              <RouterLink class="primary-link" to="/acquisition">Track Imports</RouterLink>
              <RouterLink class="secondary-link" to="/settings/indexing">Open Indexing</RouterLink>
              <RouterLink class="secondary-link" to="/scenes">Browse Scenes</RouterLink>
              <RouterLink v-if="pageAlert" class="secondary-link" to="/settings/integrations">
                Repair integrations
              </RouterLink>
            </template>
          </div>
        </section>
      </template>

      <section class="grid">
        <SceneCard
          v-for="item in items"
          :key="item.id"
          :item="item"
          :link="cardLink(item)"
          studio-filter-page="library"
          :top-badges="['Local']"
          :footer-link="
            item.activeCatalogSceneId
              ? { label: 'View in Stash', target: { href: item.viewUrl } }
              : null
          "
          :footer-badge="item.activeCatalogSceneId ? null : 'Local only'"
        />
      </section>
    </FeedView>
  </main>
</template>

<style scoped lang="scss">
.library-page {
  color: var(--text-primary);
  --library-chip-border: color-mix(in srgb, var(--border-strong) 62%, transparent);
  --library-accent-border: color-mix(in srgb, var(--focus-ring) 48%, transparent);
  --library-accent-bg: color-mix(in srgb, var(--focus-ring) 16%, var(--surface-elevated));
  --library-accent-text: color-mix(in srgb, var(--focus-ring) 82%, var(--text-primary));
}

h1,
h2,
p {
  margin: 0;
}

a {
  color: inherit;
}

.state {
  margin-top: 1rem;
  color: var(--text-muted);
}

.page-alert {
  margin-top: 0.9rem;
  --app-alert-padding: 0.75rem 0.85rem;
  --app-alert-radius: 10px;
}

.page-alert-copy p:last-child {
  color: var(--text-muted);
  line-height: 1.52;
  max-width: 72ch;
}

.controls-shell {
  margin-top: 0.9rem;
  --app-section-padding: 0.75rem;
  --app-section-radius: 10px;
}

.controls-row {
  display: grid;
  grid-template-columns: repeat(12, minmax(0, 1fr));
  gap: 0.6rem;
  align-items: start;
}

.control-field--query {
  grid-column: span 4;
}

.control-field--studio,
.control-field--tag {
  grid-column: span 3;
}

.control-field--sort {
  grid-column: span 2;
}

.control-field--favorites {
  grid-column: 1 / -1;
}

.tag-input-row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 8.5rem);
  gap: 0.35rem;
  min-width: 0;
}

.tag-input-row > * {
  min-width: 0;
}

.sort-direction-toggle,
.reset-filters-button,
.filter-toggle,
.filter-chip,
.local-favorites-toggles {
  display: flex;
  flex-wrap: wrap;
  gap: 0.45rem;
}

.filter-toggle {
  min-height: 2.5rem;
  border-radius: 999px;
  border: 1px solid var(--button-border);
  background: var(--button-bg);
  color: var(--button-text);
  padding: 0.38rem 0.68rem;
  font-size: 0.74rem;
  font-weight: 700;
  letter-spacing: 0.02em;
  cursor: pointer;
}

.filter-toggle.is-active {
  border-color: var(--library-accent-border);
  background: var(--library-accent-bg);
  color: var(--library-accent-text);
}

.reset-filters-button {
  padding: 0.38rem 0.68rem;
  border-radius: 999px;
  border: 1px solid var(--button-border);
  background: var(--button-bg);
  color: var(--button-text);
  font-size: 0.74rem;
  font-weight: 700;
  letter-spacing: 0.02em;
  cursor: pointer;
}

.reset-filters-button:disabled {
  opacity: 0.5;
  cursor: default;
}

.controls-note {
  font-size: 0.8rem;
  color: var(--text-muted);
}

.active-filters {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.45rem 0.5rem;
}

.active-filters-label {
  font-size: 0.72rem;
  font-weight: 700;
  letter-spacing: 0.03em;
  text-transform: uppercase;
  color: var(--text-muted);
}

.active-filters-list {
  display: flex;
  flex-wrap: wrap;
  gap: 0.45rem;
}

.filter-chip {
  border: 1px solid var(--library-chip-border);
  border-radius: 999px;
  background: var(--surface-elevated);
  color: var(--text-primary);
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
  padding: 0.28rem 0.58rem;
  font-size: 0.78rem;
  cursor: pointer;
}

.filter-chip i {
  font-size: 0.72rem;
}

.state-shell {
  margin-top: 0.9rem;
  --app-state-padding: 1rem;
  --app-state-radius: 10px;
  --app-state-gap: 0.65rem;
}

.primary-link,
.secondary-link {
  font: inherit;
  min-height: 2.25rem;
  padding: 0.42rem 0.72rem;
  border-radius: 999px;
  border: 1px solid var(--button-border);
  background: var(--button-bg);
  color: var(--button-text);
  font-size: 0.74rem;
  font-weight: 700;
  letter-spacing: 0.02em;
  text-decoration: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
}

.primary-link {
  border-color: var(--library-accent-border);
  background: var(--library-accent-bg);
  color: var(--library-accent-text);
}

.small {
  min-height: 2.1rem;
  padding: 0.36rem 0.64rem;
}

.grid {
  margin-top: 0.9rem;
  display: grid;
  gap: 0.72rem;
  grid-template-columns: repeat(auto-fill, minmax(300px, 1fr));
}

.retry-button {
  margin-top: 0.5rem;
  padding: 0.45rem 0.75rem;
  border-radius: 6px;
  border: 1px solid var(--button-border);
  background: var(--button-bg);
  color: var(--button-text);
  cursor: pointer;
}

.reset-filters-button:focus-visible,
.filter-toggle:focus-visible,
.filter-chip:focus-visible,
.primary-link:focus-visible,
.secondary-link:focus-visible {
  outline: 2px solid var(--focus-ring);
  outline-offset: 2px;
}

@media (max-width: 1180px) {
  .control-field--query,
  .control-field--studio,
  .control-field--tag,
  .control-field--sort {
    grid-column: span 6;
  }
}

@media (max-width: 760px) {
  .page-alert {
    flex-direction: column;
    align-items: stretch;
  }

  .control-field--query,
  .control-field--studio,
  .control-field--tag,
  .control-field--sort,
  .control-field--favorites {
    grid-column: 1 / -1;
  }

  .tag-input-row {
    grid-template-columns: 1fr;
  }
}

@media (max-width: 560px) {
  .grid {
    grid-template-columns: 1fr;
    gap: 0.65rem;
  }
}
</style>
