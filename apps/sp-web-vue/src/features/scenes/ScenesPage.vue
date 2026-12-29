<script setup lang="ts">
import Message from 'primevue/message';
import MultiSelect from 'primevue/multiselect';
import ProgressSpinner from 'primevue/progressspinner';
import Select from 'primevue/select';
import { computed, ref, watch } from 'vue';
import { onBeforeRouteLeave, useRoute } from 'vue-router';
import { getScenesFeed, searchSceneTags, searchStudios } from '../../core/api/discover.api';
import {
  SCENE_TITLE_FILTER_MAX_LENGTH,
  isSceneStatusRequestable,
  type SceneExplorerItem,
  type SceneRequestContext,
} from '../../core/api/discover.types';
import { useRuntimeHealthStore } from '../../core/api/runtime-health.store';
import { useSetupStore } from '../../core/api/setup.store';
import { useInfiniteFeed } from '../../shared/feed/use-infinite-feed';
import {
  buildReadinessPageAlert,
  firstUseEmptyStateCopy,
  initialIndexingGuidance,
} from '../../shared/readiness/readiness';
import { useRouteFilters, writeNamedIds, type NamedId } from '../../shared/route-query';
import SceneCard from '../../shared/scene-card/SceneCard.vue';
import SceneRequestDialog from '../../shared/scene-request/SceneRequestDialog.vue';
import { useDebounce } from '../../shared/use-debounce';
import { useRemoteSearch } from '../../shared/use-remote-search';
import {
  DEFAULTS,
  FAVORITES_OPTIONS,
  LEGACY_PARAMS,
  NO_FILTERS,
  SORT_OPTIONS,
  TAG_MODE_OPTIONS,
  hasActiveFilters,
  parseSceneFilters,
  toFeedQuery,
} from './scene-filters';

const PAGE_SIZE = 24;

const route = useRoute();
const { filters, update } = useRouteFilters(parseSceneFilters);
const setup = useSetupStore();
const runtimeHealth = useRuntimeHealthStore();

// --- Scenes ---

const feedQuery = computed(() => toFeedQuery(filters.value));
const { items, total, sentinel, loading, loadingMore, error, loadMoreError, retry, reload } =
  useInfiniteFeed<SceneExplorerItem>({
    load: (page, signal) => getScenesFeed(page, PAGE_SIZE, feedQuery.value, signal),
    errorMessages: {
      first: 'Failed to load scenes feed from the API.',
      more: 'Failed to load more scenes.',
    },
  });
watch(() => JSON.stringify(feedQuery.value), reload, { immediate: true });

const requestedScene = ref<SceneRequestContext | null>(null);

function markRequested(sceneId: string): void {
  items.value = items.value.map((item) =>
    item.id === sceneId ? { ...item, requestable: false, status: { state: 'REQUESTED' } } : item,
  );
}

// --- Filters ---

/** Sets a filter in the address, or removes it when it has its default value. */
function choose(key: keyof typeof DEFAULTS, value: string): void {
  update({ [key]: value === DEFAULTS[key] ? null : value });
}

const isAscending = computed(() => filters.value.dir === 'ASC');
const sortDirectionLabel = computed(() =>
  isAscending.value
    ? 'Sort direction: ascending. Toggle to descending.'
    : 'Sort direction: descending. Toggle to ascending.',
);

/** What is typed in the box. The shown scenes use the title in `filters`. */
const titleInput = ref('');
const titleDebounce = useDebounce((title: string) =>
  update({ title: title || null }, { replace: true }),
);
watch(
  () => filters.value.title,
  (title) => {
    if (titleInput.value.trim() !== title) {
      titleDebounce.cancel();
      titleInput.value = title;
    }
  },
  { immediate: true },
);
watch(titleInput, (title) => {
  if (title.trim() === filters.value.title) {
    titleDebounce.cancel();
  } else {
    titleDebounce.call(title.trim());
  }
});
// A late change of the title would cancel the navigation to another page.
onBeforeRouteLeave(titleDebounce.cancel);

const tagSearch = useRemoteSearch(searchSceneTags);
const tagOptions = computed(() => {
  const found = new Map(tagSearch.results.value.map(({ id, name }) => [id, { id, name }]));
  const selected = filters.value.tags.map((tag) => found.get(tag.id) ?? tag);
  return [...new Map([...selected, ...found.values()].map((tag) => [tag.id, tag])).values()];
});

const studioSearch = useRemoteSearch(searchStudios);
const studioGroups = computed(() => {
  const groups: { label: string; items: NamedId[] }[] = studioSearch.results.value.map(
    ({ id, name, childStudios }) => ({
      label: name,
      items: [{ id, name: `${name} (Network)` }, ...childStudios],
    }),
  );
  const found = new Set(groups.flatMap(({ items }) => items.map(({ id }) => id)));
  const others = filters.value.studios.filter(({ id }) => !found.has(id));
  return others.length > 0 ? [{ label: 'Selected', items: others }, ...groups] : groups;
});

function selectTags(ids: string[]): void {
  update(writeNamedIds(pick(ids, tagOptions.value), 'tags', 'tagNames'));
}

function selectStudios(ids: string[]): void {
  const found = studioSearch.results.value.flatMap((network) => [network, ...network.childStudios]);
  update(writeNamedIds(pick(ids, [...filters.value.studios, ...found]), 'studios', 'studioNames'));
}

function pick(ids: string[], options: NamedId[]): NamedId[] {
  const names = new Map(options.map(({ id, name }) => [id, name]));
  return ids.map((id) => ({ id, name: names.get(id) ?? id }));
}

function searchMessage(search: typeof tagSearch | typeof studioSearch, subject: string): string {
  if (search.failed.value) {
    return `Failed to load ${subject}.`;
  }
  if (!search.term.value) {
    return `Type to search ${subject}.`;
  }
  return search.loading.value ? `Searching ${subject}...` : `No matching ${subject}.`;
}

const isFiltered = computed(
  () => hasActiveFilters(filters.value) || titleInput.value.trim().length > 0,
);

function resetFilters(): void {
  titleInput.value = '';
  update(NO_FILTERS);
}

if (LEGACY_PARAMS.some((key) => key in route.query)) {
  update(Object.fromEntries(LEGACY_PARAMS.map((key) => [key, null])), { replace: true });
}

// --- Guidance ---

const pageAlert = computed(() =>
  buildReadinessPageAlert('scenes', setup.status, runtimeHealth.status),
);
const emptyState = computed(() => {
  if (isFiltered.value) {
    return {
      title: 'No scenes match the current filters',
      message: 'Change or clear the filters to see more scenes.',
    };
  }
  const copy = firstUseEmptyStateCopy('scenes');
  return pageAlert.value?.impactedServices.includes('CATALOG')
    ? {
        ...copy,
        message:
          'The catalog feed may be empty because the configured catalog provider needs repair.',
      }
    : copy;
});
</script>

<template>
  <main class="scenes-page">
    <header>
      <h1>Scenes</h1>
      <p>
        Browse the catalog provider configured for this Stasharr instance and keep lightweight
        acquisition status badges in view.
      </p>
      <p v-if="!loading && !error" class="state">Total scenes: {{ total }}</p>
    </header>

    <section
      v-if="pageAlert"
      class="page-alert app-page-alert"
      data-testid="scenes-readiness-alert"
      role="status"
    >
      <div class="app-page-alert__copy">
        <p class="eyebrow">{{ pageAlert.eyebrow }}</p>
        <h2>{{ pageAlert.title }}</h2>
        <p>{{ pageAlert.message }}</p>
      </div>

      <div class="page-alert-actions app-action-row">
        <RouterLink class="state-link primary" to="/settings/integrations">
          Repair integrations
        </RouterLink>
        <RouterLink class="state-link" to="/settings/indexing">Open indexing</RouterLink>
      </div>
    </section>

    <section class="controls-shell" aria-label="Scenes controls">
      <div class="controls-header">
        <span class="controls-title">Catalog Discovery</span>
        <div class="controls-actions">
          <button
            type="button"
            class="reset-filters-button"
            :disabled="!isFiltered"
            title="Clear filters and return to the default trending discovery view"
            @click="resetFilters"
          >
            Clear Filters
          </button>
        </div>
      </div>

      <div class="controls-row">
        <label class="control-field title-field">
          <span class="control-label">Scene Title</span>
          <input
            v-model="titleInput"
            class="title-input"
            type="search"
            :maxlength="SCENE_TITLE_FILTER_MAX_LENGTH"
            placeholder="Search scene titles"
          />
        </label>

        <div class="control-field">
          <span id="scenes-studios-label" class="control-label">Studio Filter</span>
          <div class="studio-picker-shell">
            <MultiSelect
              :model-value="filters.studios.map(({ id }) => id)"
              aria-labelledby="scenes-studios-label"
              filter
              filter-placeholder="Search studio networks"
              reset-filter-on-hide
              :loading="studioSearch.loading.value"
              fluid
              :options="studioGroups"
              option-group-label="label"
              option-group-children="items"
              option-label="name"
              option-value="id"
              :show-toggle-all="false"
              display="chip"
              :empty-message="searchMessage(studioSearch, 'studios')"
              :empty-filter-message="searchMessage(studioSearch, 'studios')"
              overlay-class="app-overlay-panel"
              placeholder="Choose studio networks or child studios"
              scroll-height="16rem"
              @update:model-value="selectStudios"
              @filter="studioSearch.setTerm($event.value)"
              @hide="studioSearch.setTerm('')"
            />
          </div>
        </div>

        <div class="control-field">
          <span id="scenes-tags-label" class="control-label">Tag Filter</span>
          <div class="tag-input-row">
            <MultiSelect
              :model-value="filters.tags.map(({ id }) => id)"
              aria-labelledby="scenes-tags-label"
              filter
              filter-placeholder="Search tags"
              reset-filter-on-hide
              :loading="tagSearch.loading.value"
              :options="tagOptions"
              option-label="name"
              option-value="id"
              :show-toggle-all="false"
              display="chip"
              :empty-message="searchMessage(tagSearch, 'tags')"
              :empty-filter-message="searchMessage(tagSearch, 'tags')"
              overlay-class="app-overlay-panel"
              placeholder="Select matching tags"
              scroll-height="16rem"
              @update:model-value="selectTags"
              @filter="tagSearch.setTerm($event.value)"
              @hide="tagSearch.setTerm('')"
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

        <div class="control-field">
          <span id="scenes-sort-label" class="control-label">Sort By</span>
          <div class="sort-with-direction">
            <Select
              :model-value="filters.sort"
              aria-labelledby="scenes-sort-label"
              :options="SORT_OPTIONS"
              option-label="label"
              option-value="value"
              overlay-class="app-overlay-panel"
              @update:model-value="choose('sort', $event)"
            />
            <button
              type="button"
              class="sort-direction-toggle"
              :aria-label="sortDirectionLabel"
              :title="sortDirectionLabel"
              @click="choose('dir', isAscending ? 'DESC' : 'ASC')"
            >
              <i
                :class="isAscending ? 'pi pi-sort-amount-up-alt' : 'pi pi-sort-amount-down-alt'"
                aria-hidden="true"
              ></i>
            </button>
          </div>
        </div>

        <div class="control-field">
          <span id="scenes-favorites-label" class="control-label">Catalog Favorites</span>
          <Select
            :model-value="filters.fav"
            aria-labelledby="scenes-favorites-label"
            :options="FAVORITES_OPTIONS"
            option-label="label"
            option-value="value"
            overlay-class="app-overlay-panel"
            @update:model-value="choose('fav', $event)"
          />
        </div>
      </div>

      <p class="controls-note">
        Discovery filters come from the catalog provider configured for this instance. Lifecycle
        badges show where each scene sits in the Whisparr to Stash pipeline.
      </p>
    </section>

    <div v-if="loading" class="app-blocking-loader" role="status" aria-live="polite">
      <ProgressSpinner
        class="app-blocking-spinner"
        stroke-width="4"
        :style="{ width: '2.25rem', height: '2.25rem' }"
      />
      <p>Loading scenes feed...</p>
    </div>

    <template v-else-if="error">
      <Message severity="error" class="app-page-message">{{ error }}</Message>
      <button type="button" class="retry-button" @click="retry">Retry</button>
    </template>

    <section
      v-else-if="items.length === 0"
      class="empty-shell app-state-block"
      data-testid="scenes-empty-state"
    >
      <h2>{{ emptyState.title }}</h2>
      <p class="app-state-copy">{{ emptyState.message }}</p>
      <p v-if="!isFiltered" class="app-state-copy">{{ initialIndexingGuidance() }}</p>

      <div class="state-actions app-action-row">
        <button v-if="isFiltered" type="button" class="state-link primary" @click="resetFilters">
          Clear filters
        </button>
        <template v-else>
          <RouterLink class="state-link primary" to="/settings/indexing">Open indexing</RouterLink>
          <RouterLink class="state-link" to="/library">Open Library</RouterLink>
        </template>
        <RouterLink v-if="pageAlert" class="state-link" to="/settings/integrations">
          Repair integrations
        </RouterLink>
      </div>
    </section>

    <template v-else>
      <section class="grid">
        <SceneCard
          v-for="item in items"
          :key="item.id"
          :item="item"
          :requestable="item.requestable && isSceneStatusRequestable(item.status)"
          :link="{ to: { path: `/scene/${item.id}`, query: { returnTo: route.fullPath } } }"
          studio-filter-page="scenes"
          @request="requestedScene = $event"
        />
      </section>

      <div ref="sentinel" class="load-sentinel"></div>

      <p v-if="loadingMore" class="state">Loading more scenes...</p>

      <div v-if="loadMoreError" class="load-more-error">
        <Message severity="error" class="app-inline-message">{{ loadMoreError }}</Message>
        <button type="button" class="retry-button" @click="retry">Retry</button>
      </div>
    </template>

    <SceneRequestDialog v-model:scene="requestedScene" @submitted="markRequested" />
  </main>
</template>

<style scoped lang="scss">
.scenes-page {
  color: var(--text-primary);
  max-width: min(1540px, 96vw);
  margin: 0 auto;
  padding: 1.2rem 1rem 1.5rem;
}

h1,
h2,
p {
  margin: 0;
}

header p,
header .state {
  margin-top: 0.5rem;
}

.eyebrow {
  margin: 0;
  font-size: 0.72rem;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--text-muted);
}

.state {
  margin-top: 1rem;
}

.page-alert {
  margin-top: 0.9rem;
  --app-alert-radius: 8px;
}

.page-alert p:last-child {
  color: var(--text-muted);
  max-width: 70ch;
}

.empty-shell {
  margin-top: 0.9rem;
  --app-state-radius: 8px;
}

.state-link {
  font: inherit;
  min-height: 2.25rem;
  padding: 0.42rem 0.72rem;
  border-radius: 6px;
  border: 1px solid var(--button-border);
  background: var(--button-bg);
  color: var(--button-text);
  font-size: 0.74rem;
  font-weight: 700;
  text-decoration: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
}

.state-link.primary {
  border-color: var(--tone-info-border);
  background: var(--tone-info-background);
  color: var(--tone-info-text);
}

.state-link:focus-visible {
  outline: 2px solid var(--focus-ring);
  outline-offset: 2px;
}

.controls-shell {
  margin-top: 0.9rem;
  padding: 0.75rem;
  border-radius: 10px;
  border: 1px solid var(--border-subtle);
  background: var(--surface-1);
  display: grid;
  gap: 0.65rem;
}

.controls-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
  min-width: 0;
  flex-wrap: wrap;
}

.controls-actions {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
}

.controls-title {
  font-size: 0.8rem;
  font-weight: 700;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  color: var(--text-primary);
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

.reset-filters-button:focus-visible {
  outline: 2px solid var(--focus-ring);
  outline-offset: 2px;
}

.controls-row {
  display: grid;
  grid-template-columns:
    minmax(0, 1.45fr)
    minmax(0, 1.55fr)
    minmax(0, 1fr)
    minmax(0, 1fr);
  gap: 0.6rem;
  align-items: start;
}

.control-field {
  display: grid;
  gap: 0.26rem;
  min-width: 0;
}

.control-label {
  font-size: 0.74rem;
  letter-spacing: 0.03em;
  text-transform: uppercase;
  color: var(--text-muted);
  font-weight: 700;
}

.control-field input {
  width: 100%;
  box-sizing: border-box;
  border-radius: 7px;
  border: 1px solid var(--border-strong);
  background: var(--surface-elevated);
  color: var(--text-primary);
  font-size: 0.85rem;
  padding: 0.38rem 0.44rem;
}

.title-field {
  grid-column: 1 / -1;
}

.control-field .title-input {
  height: 2.5rem;
  padding: 0 0.55rem;
}

.title-input:focus {
  outline: none;
  border-color: var(--focus-ring);
  box-shadow: 0 0 0 1px color-mix(in srgb, var(--focus-ring) 44%, transparent);
}

.sort-direction-toggle {
  width: 2.5rem;
  min-width: 2.5rem;
  height: 2.5rem;
  border-radius: 7px;
  border: 1px solid var(--border-strong);
  background: var(--surface-elevated);
  color: var(--text-primary);
  display: grid;
  place-items: center;
  cursor: pointer;
}

.sort-direction-toggle i {
  font-size: 1rem;
}

.sort-direction-toggle:focus-visible {
  outline: 2px solid var(--focus-ring);
  outline-offset: 2px;
}

.sort-with-direction {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 0.35rem;
  align-items: center;
  min-width: 0;
}

.studio-picker-shell {
  display: grid;
  gap: 0.35rem;
  min-width: 0;
}

.tag-input-row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 8.5rem);
  gap: 0.35rem;
  align-items: center;
  min-width: 0;
  max-width: 100%;
}

.tag-input-row > * {
  min-width: 0;
}

.controls-shell :deep(.p-select),
.controls-shell :deep(.p-inputtext),
.controls-shell :deep(.p-multiselect) {
  width: 100%;
}

.controls-shell :deep(.p-select),
.controls-shell :deep(.p-inputtext),
.controls-shell :deep(.p-multiselect) {
  border-radius: 7px;
  border-color: var(--border-strong);
  background: var(--surface-elevated);
  color: var(--text-primary);
}

.controls-shell :deep(.p-select.p-focus),
.controls-shell :deep(.p-inputtext:focus),
.controls-shell :deep(.p-multiselect.p-focus) {
  border-color: var(--focus-ring);
  box-shadow: 0 0 0 1px color-mix(in srgb, var(--focus-ring) 44%, transparent);
}

.studio-picker-shell :deep(.p-multiselect) {
  width: 100% !important;
  max-width: 100%;
  min-width: 0;
}

.studio-picker-shell :deep(.p-multiselect-label-container) {
  min-width: 0;
  width: 100%;
}

.studio-picker-shell :deep(.p-multiselect-label) {
  display: block;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.controls-note {
  font-size: 0.8rem;
  color: var(--text-muted);
}

.grid {
  margin-top: 0.9rem;
  display: grid;
  gap: 0.72rem;
  grid-template-columns: repeat(auto-fill, minmax(300px, 1fr));
}

@media (max-width: 980px) {
  .controls-row {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

.load-sentinel {
  height: 1px;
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

.load-more-error {
  margin-top: 0.5rem;
}

@media (max-width: 560px) {
  .controls-row {
    grid-template-columns: 1fr;
  }

  .tag-input-row {
    grid-template-columns: 1fr;
  }

  .tag-mode-select {
    min-width: 0;
  }

  .grid {
    grid-template-columns: 1fr;
    gap: 0.65rem;
  }
}
</style>
