<script setup lang="ts">
import Select from 'primevue/select';
import { computed, useTemplateRef } from 'vue';
import { useRoute } from 'vue-router';
import { getScenesFeed, searchSceneTags } from '../../core/api/discover.api';
import {
  SCENE_TITLE_FILTER_MAX_LENGTH,
  type SceneExplorerItem,
} from '../../core/api/discover.types';
import { useRuntimeHealthStore } from '../../core/api/runtime-health.store';
import { useSetupStore } from '../../core/api/setup.store';
import NamedIdPicker from '../../shared/filters/NamedIdPicker.vue';
import SortDirectionButton from '../../shared/filters/SortDirectionButton.vue';
import StudioNetworkPicker from '../../shared/filters/StudioNetworkPicker.vue';
import { FAVORITES_OPTIONS, TAG_MODE_OPTIONS } from '../../shared/filters/scene-options';
import { useTextFilter } from '../../shared/filters/use-text-filter';
import DisplayToggle from '../../shared/list-display/DisplayToggle.vue';
import ListPaginator from '../../shared/list-display/ListPaginator.vue';
import { useDisplayedList } from '../../shared/list-display/use-displayed-list';
import {
  buildReadinessPageAlert,
  firstUseEmptyStateCopy,
  initialIndexingGuidance,
} from '../../shared/readiness/readiness';
import { chooseWith, useRouteFilters, writeNamedIds } from '../../shared/route-query';
import SceneFeed from '../../shared/scene-card/SceneFeed.vue';
import {
  DEFAULTS,
  LEGACY_PARAMS,
  NO_FILTERS,
  SORT_OPTIONS,
  hasActiveFilters,
  parseSceneFilters,
  toFeedQuery,
} from './scene-filters';
import SceneTable from './SceneTable.vue';

const CARD_WIDTH_PX = 300;
const SINGLE_COLUMN_VIEWPORT_PX = 560;

const route = useRoute();
const { filters } = useRouteFilters(parseSceneFilters);
const setup = useSetupStore();
const runtimeHealth = useRuntimeHealthStore();

// --- Scenes ---

const feedQuery = computed(() => toFeedQuery(filters.value));
const controls = useTemplateRef('controls');
const {
  mode,
  setMode,
  paged,
  gridStyle,
  rowsPerPage,
  currentPage,
  goToPage,
  updateFilters: update,
  list,
  items,
  total,
  loading,
  error,
} = useDisplayedList<SceneExplorerItem>({
  list: 'scenes',
  query: () => feedQuery.value,
  load: (page, perPage, signal) => getScenesFeed(page, perPage, feedQuery.value, signal),
  errorMessages: {
    first: 'Failed to load scenes feed from the API.',
    more: 'Failed to load more scenes.',
  },
  gridWidthOf: () => controls.value,
  minCardWidth: (viewport) => (viewport <= SINGLE_COLUMN_VIEWPORT_PX ? Infinity : CARD_WIDTH_PX),
});

// --- Filters ---

const choose = chooseWith(update, DEFAULTS);

/** What is typed in the box. The shown scenes use the title in `filters`. */
const titleInput = useTextFilter(
  () => filters.value.title,
  (title) => void update({ title: title || null }, { replace: true }),
);

const isFiltered = computed(
  () => hasActiveFilters(filters.value) || titleInput.value.trim().length > 0,
);

function resetFilters(): void {
  titleInput.value = '';
  void update(NO_FILTERS);
}

if (LEGACY_PARAMS.some((key) => key in route.query)) {
  void update(Object.fromEntries(LEGACY_PARAMS.map((key) => [key, null])), { replace: true });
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
      <h1 class="app-page-title">Scenes</h1>
      <p>
        Browse the catalog provider configured for this Stasharr instance and keep lightweight
        acquisition status badges in view.
      </p>
      <p v-if="(!loading || items.length > 0) && !error" class="state">Total scenes: {{ total }}</p>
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

    <section ref="controls" class="controls-shell" aria-label="Scenes controls">
      <div class="controls-header">
        <span class="controls-title">Catalog Discovery</span>
        <div class="controls-actions">
          <DisplayToggle aria-label="Display" :model-value="mode" @update:model-value="setMode" />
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
            <StudioNetworkPicker
              :model-value="filters.studios"
              aria-labelledby="scenes-studios-label"
              fluid
              @update:model-value="update(writeNamedIds($event, 'studios', 'studioNames'))"
            />
          </div>
        </div>

        <div class="control-field">
          <span id="scenes-tags-label" class="control-label">Tag Filter</span>
          <div class="tag-input-row">
            <NamedIdPicker
              :model-value="filters.tags"
              :search="searchSceneTags"
              subject="tags"
              aria-labelledby="scenes-tags-label"
              filter-placeholder="Search tags"
              placeholder="Select matching tags"
              @update:model-value="update(writeNamedIds($event, 'tags', 'tagNames'))"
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
            <SortDirectionButton :direction="filters.dir" @change="choose('dir', $event)" />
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

    <SceneFeed
      :key="paged ? 'pages' : 'feed'"
      :feed="list"
      :grid-style="gridStyle"
      loading-text="Loading scenes feed..."
      loading-more-text="Loading more scenes..."
    >
      <template #empty>
        <section class="empty-shell app-state-block" data-testid="scenes-empty-state">
          <h2>{{ emptyState.title }}</h2>
          <p class="app-state-copy">{{ emptyState.message }}</p>
          <p v-if="!isFiltered" class="app-state-copy">{{ initialIndexingGuidance() }}</p>

          <div class="state-actions app-action-row">
            <button
              v-if="isFiltered"
              type="button"
              class="state-link primary"
              @click="resetFilters"
            >
              Clear filters
            </button>
            <template v-else>
              <RouterLink class="state-link primary" to="/settings/indexing"
                >Open indexing</RouterLink
              >
              <RouterLink class="state-link" to="/library">Open Library</RouterLink>
            </template>
            <RouterLink v-if="pageAlert" class="state-link" to="/settings/integrations">
              Repair integrations
            </RouterLink>
          </div>
        </section>
      </template>

      <template v-if="mode === 'table'" #list="{ select, request, ...table }">
        <SceneTable
          v-bind="table"
          :sort="filters.sort"
          :direction="filters.dir"
          @choose="choose"
          @select="select"
          @request="request"
        />
      </template>

      <template v-if="paged" #footer>
        <ListPaginator
          :page="currentPage"
          :rows="rowsPerPage"
          :total="total"
          @update:page="goToPage"
        />
      </template>
    </SceneFeed>
  </main>
</template>

<style scoped lang="scss">
@use '../../shared/seerr' as seerr;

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

.page-alert {
  margin-top: 0.9rem;
}

.page-alert p:last-child {
  color: var(--text-muted);
  max-width: 70ch;
}

.empty-shell {
  margin-top: 0.9rem;
}

.state-link {
  @include seerr.button;
}

.state-link.primary {
  @include seerr.primary;
}

.controls-shell {
  margin-top: 0.9rem;
  padding: 0.75rem;
  border-radius: var(--radius-panel);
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
  font-size: 1rem;
  font-weight: 700;
  color: var(--text-primary);
}

.reset-filters-button {
  @include seerr.button;
  @include seerr.small;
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
  font-size: 0.875rem;
  color: var(--text-muted);
  font-weight: 700;
}

.control-field input {
  width: 100%;
  box-sizing: border-box;
  border-radius: var(--radius-control);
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
  border-radius: var(--radius-control);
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

@media (max-width: 980px) {
  .controls-row {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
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
}
</style>
