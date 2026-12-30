<script setup lang="ts">
import Paginator from 'primevue/paginator';
import SelectButton from 'primevue/selectbutton';
import ToggleSwitch from 'primevue/toggleswitch';
import { computed, onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from 'vue';
import { favoriteStudio, getStudiosFeed } from '../../core/api/discover.api';
import type { StudioFeedItem } from '../../core/api/discover.types';
import {
  useStudiosDisplayStore,
  type StudiosDisplayMode,
} from '../../core/preferences/studios-display.store';
import FavoriteButton from '../../shared/favorites/FavoriteButton.vue';
import { useFavoriteToggle } from '../../shared/favorites/use-favorite-toggle';
import FeedView from '../../shared/feed/FeedView.vue';
import { useInfiniteFeed } from '../../shared/feed/use-infinite-feed';
import { usePagedList } from '../../shared/feed/use-paged-list';
import DirectoryControls from '../../shared/filters/DirectoryControls.vue';
import { DIRECTORY_DEFAULTS } from '../../shared/filters/directory-filters';
import { useTextFilter } from '../../shared/filters/use-text-filter';
import { chooseWith, useRouteFilters } from '../../shared/route-query';
import StudioLink from '../../shared/studio-dialog/StudioLink.vue';
import { useStudioFavoritesStore } from '../../shared/studio-dialog/studio-favorites.store';
import { DISPLAY_OPTIONS, SORT_OPTIONS, parseStudioListFilters } from './studio-list-filters';

const FEED_PAGE_SIZE = 24;
const TABLE_ROWS = 25;
const GRID_ROWS = 3;
const GRID_MIN_CARD_WIDTH_PX = 220;
const GRID_GAP_PX = 12;
const SINGLE_COLUMN_VIEWPORT_PX = 600;
const CHILD_PREVIEW_COUNT = 3;
const FEED_ERROR = 'Failed to load studios feed from the API.';

// --- Filters ---

const { filters, update } = useRouteFilters(parseStudioListFilters);
/** Every filter starts again at the first page. */
const updateFilters: typeof update = (changes, options) =>
  update({ ...changes, page: null }, options);
const choose = chooseWith(updateFilters, DIRECTORY_DEFAULTS);
const nameInput = useTextFilter(
  () => filters.value.feed.name,
  (name) => void updateFilters({ q: name || null }, { replace: true }),
);

function sortByName(): void {
  const { sort, direction } = filters.value.feed;
  if (sort === 'NAME') {
    choose('dir', direction === 'ASC' ? 'DESC' : 'ASC');
  } else {
    choose('sort', 'NAME');
  }
}

const nameOrder = computed(() => {
  const { sort, direction } = filters.value.feed;
  if (sort !== 'NAME') {
    return { aria: 'none', icon: 'pi pi-sort-alt' } as const;
  }
  return direction === 'ASC'
    ? ({ aria: 'ascending', icon: 'pi pi-sort-amount-up-alt' } as const)
    : ({ aria: 'descending', icon: 'pi pi-sort-amount-down-alt' } as const);
});

// --- Pages ---

const display = useStudiosDisplayStore();
const paged = computed(() => display.mode !== 'infinite');
const columns = ref(1);
const rowsPerPage = computed(() =>
  display.mode === 'grid' ? columns.value * GRID_ROWS : TABLE_ROWS,
);
/** The page until the address has it too, so that a change of the layout loads only once. */
const pendingPage = ref<number | null>(null);
const currentPage = computed(() => pendingPage.value ?? filters.value.page);

async function changeLayout(change: () => void, page: number): Promise<void> {
  pendingPage.value = page;
  change();
  await goToPage(page, { replace: true });
  pendingPage.value = null;
}

function setHideEmpty(hideEmpty: boolean): void {
  void changeLayout(() => display.setHideEmpty(hideEmpty), 1);
}

function goToPage(page: number, options?: { replace: boolean }): Promise<void> {
  return update({ page: page > 1 ? String(page) : null }, options);
}

function setDisplay(mode: StudiosDisplayMode): void {
  void changeLayout(() => display.setMode(mode), 1);
}

// The controls are as wide as the grid, and they are there before the studios.
const controls = useTemplateRef<{ $el: HTMLElement }>('controls');
const resizeObserver = new ResizeObserver(() => {
  const next = measureColumns();
  if (next === columns.value) {
    return;
  }
  const firstStudio = (currentPage.value - 1) * rowsPerPage.value;
  if (display.mode === 'grid') {
    // Stay on the page with the studio that was the first one before.
    void changeLayout(
      () => (columns.value = next),
      Math.floor(firstStudio / (next * GRID_ROWS)) + 1,
    );
  } else {
    columns.value = next;
  }
});

function measureColumns(): number {
  if (window.innerWidth <= SINGLE_COLUMN_VIEWPORT_PX) {
    return 1;
  }
  const width = controls.value?.$el.offsetWidth ?? 0;
  return Math.max(1, Math.floor((width + GRID_GAP_PX) / (GRID_MIN_CARD_WIDTH_PX + GRID_GAP_PX)));
}

// --- Studios ---

const query = computed(() => ({ ...filters.value.feed, hideEmpty: display.hideEmpty }));
const sceneCountsReady = ref(true);

async function loadStudios(page: number, perPage: number, signal: AbortSignal) {
  const response = await getStudiosFeed(page, perPage, query.value, signal);
  if (!signal.aborted) {
    sceneCountsReady.value = response.sceneCountsReady;
  }
  return response;
}

const feed = useInfiniteFeed<StudioFeedItem>({
  load: (page, signal) => loadStudios(page, FEED_PAGE_SIZE, signal),
  errorMessages: { first: FEED_ERROR, more: 'Failed to load more studios.' },
});
const pages = usePagedList<StudioFeedItem>({
  load: loadStudios,
  errorMessage: FEED_ERROR,
  // Happens after removing a favorite, and with old links.
  onPastEnd: (lastPage) => void goToPage(lastPage, { replace: true }),
});
const list = computed(() => (paged.value ? pages : feed));
const items = computed(() => list.value.items.value);
const total = computed(() => list.value.total.value);
const loading = computed(() => list.value.loading.value);
const error = computed(() => list.value.error.value);

const showCurrentPage = () => void pages.show(currentPage.value, rowsPerPage.value);

onMounted(() => {
  // The number of studios on a page of the grid depends on its width.
  columns.value = measureColumns();
  resizeObserver.observe(controls.value!.$el);

  watch(
    [
      () => JSON.stringify([display.mode, query.value]),
      () => paged.value && currentPage.value,
      () => paged.value && rowsPerPage.value,
    ],
    ([list], [previousList]) => {
      if (list !== previousList) {
        pages.clear();
      }
      if (paged.value) {
        showCurrentPage();
      } else {
        feed.reload();
      }
    },
    { immediate: true },
  );
});
onBeforeUnmount(() => resizeObserver.disconnect());

// --- Favorites ---

function setFavorite(id: string, isFavorite: boolean): void {
  for (const { items: studios } of [feed, pages]) {
    studios.value = studios.value.map((item) => (item.id === id ? { ...item, isFavorite } : item));
  }
}

const favorites = useFavoriteToggle({
  subject: 'Studio',
  save: favoriteStudio,
  onChanged(id, isFavorite) {
    if (!filters.value.feed.favoritesOnly || isFavorite) {
      setFavorite(id, isFavorite);
    } else if (paged.value) {
      showCurrentPage();
    } else {
      feed.reload();
    }
  },
});

const dialogFavorites = useStudioFavoritesStore();
watch(
  () => dialogFavorites.lastChange,
  (change) => change && setFavorite(change.id, change.isFavorite),
);

const initial = (name: string) => name.trim().charAt(0).toUpperCase() || '?';
</script>

<template>
  <main class="studios-page">
    <header>
      <h1 class="app-page-title">Studios</h1>
      <p>Studio feed from the catalog provider configured for this instance.</p>
      <p v-if="(!loading || items.length > 0) && !error" class="state">
        Total studios: {{ total }}
      </p>
    </header>

    <DirectoryControls
      ref="controls"
      v-model:name="nameInput"
      class="controls"
      subject="Studio"
      :sort-options="SORT_OPTIONS"
      :sort="filters.feed.sort"
      :direction="filters.feed.direction"
      :favorites-only="filters.feed.favoritesOnly"
      @update:sort="choose('sort', $event)"
      @update:direction="choose('dir', $event)"
      @update:favorites-only="updateFilters({ fav: $event ? '1' : null })"
    >
      <div class="control-field">
        <span class="control-label">Has Scenes</span>
        <div class="hide-empty-row">
          <ToggleSwitch
            input-id="studios-hide-empty"
            :model-value="display.hideEmpty"
            @update:model-value="setHideEmpty"
          />
          <label for="studios-hide-empty">Hide empty studios</label>
        </div>
      </div>

      <div class="control-field">
        <span id="studios-display-label" class="control-label">Display</span>
        <SelectButton
          class="display-toggle"
          aria-labelledby="studios-display-label"
          :options="DISPLAY_OPTIONS"
          option-label="label"
          option-value="value"
          :allow-empty="false"
          :model-value="display.mode"
          @update:model-value="setDisplay"
        />
      </div>
    </DirectoryControls>

    <p v-if="display.hideEmpty && !sceneCountsReady" class="counts-pending" role="status">
      Scene counts are still being collected, so studios without scenes are shown for now.
    </p>

    <FeedView
      :key="paged ? 'pages' : 'feed'"
      :feed="list"
      loading-text="Loading studios feed..."
      loading-more-text="Loading more studios..."
    >
      <template #empty>
        <p class="state">No studios are available for the current filters.</p>
        <p v-if="display.hideEmpty && sceneCountsReady" class="empty-hidden">
          Studios without scenes are hidden.
          <button type="button" class="show-empty" @click="setHideEmpty(false)">
            Show empty studios
          </button>
        </p>
      </template>

      <div v-if="display.mode === 'table'" class="studio-table" :class="{ 'is-loading': loading }">
        <table>
          <thead>
            <tr>
              <th scope="col" class="logo-column">Logo</th>
              <th scope="col" :aria-sort="nameOrder.aria">
                <button type="button" class="name-sort" @click="sortByName">
                  Name <i :class="nameOrder.icon" aria-hidden="true"></i>
                </button>
              </th>
              <th scope="col">Parent Studio</th>
              <th scope="col" class="scenes-column">Scenes</th>
              <th scope="col" class="actions-column">Actions</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="item in items" :key="item.id">
              <td class="logo-column">
                <img
                  v-if="item.imageUrl"
                  class="table-logo"
                  :src="item.imageUrl"
                  alt=""
                  loading="lazy"
                />
                <div v-else class="table-logo placeholder" aria-hidden="true">
                  {{ initial(item.name) }}
                </div>
              </td>
              <td>
                <StudioLink class="table-name" :studio-id="item.id">{{ item.name }}</StudioLink>
              </td>
              <td>
                <StudioLink
                  v-if="item.parentStudio"
                  class="table-parent"
                  :studio-id="item.parentStudio.id"
                  >{{ item.parentStudio.name }}</StudioLink
                >
                <template v-else>—</template>
              </td>
              <td class="scenes-column">{{ item.sceneCount?.toLocaleString() ?? '—' }}</td>
              <td class="actions-column">
                <div class="table-actions">
                  <FavoriteButton
                    class="table-action"
                    subject="studio"
                    :name="item.name"
                    :is-favorite="item.isFavorite"
                    :busy="favorites.isBusy(item.id)"
                    @click="favorites.toggle(item)"
                  />
                  <StudioLink
                    class="table-action"
                    :studio-id="item.id"
                    :aria-label="`View studio ${item.name}`"
                    title="View studio"
                  >
                    <i class="pi pi-eye" aria-hidden="true"></i>
                  </StudioLink>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <section
        v-else
        class="studio-grid"
        :class="{ 'is-loading': loading }"
        :style="
          display.mode === 'grid'
            ? { gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }
            : undefined
        "
      >
        <article v-for="item in items" :key="item.id" class="studio-card">
          <StudioLink
            class="studio-link-stretch"
            :studio-id="item.id"
            :aria-label="`View studio ${item.name}`"
          />

          <FavoriteButton
            class="favorite-star"
            subject="studio"
            :name="item.name"
            :is-favorite="item.isFavorite"
            :busy="favorites.isBusy(item.id)"
            @click="favorites.toggle(item)"
          />

          <img
            v-if="item.imageUrl"
            class="studio-image"
            :src="item.imageUrl"
            :alt="`${item.name} logo`"
            loading="lazy"
          />
          <div v-else class="studio-image placeholder" aria-hidden="true">
            {{ initial(item.name) }}
          </div>

          <div class="studio-meta">
            <p class="studio-name">{{ item.name }}</p>
            <p v-if="item.sceneCount !== null" class="child-summary">
              Scenes: {{ item.sceneCount.toLocaleString() }}
            </p>
            <template v-if="item.childStudios.length > 0">
              <p class="child-summary">Child studios: {{ item.childStudios.length }}</p>
              <div class="child-chips">
                <span
                  v-for="child in item.childStudios.slice(0, CHILD_PREVIEW_COUNT)"
                  :key="child.id"
                  class="child-chip"
                >
                  {{ child.name }}
                </span>
                <span v-if="item.childStudios.length > CHILD_PREVIEW_COUNT" class="child-chip">
                  +{{ item.childStudios.length - CHILD_PREVIEW_COUNT }}
                </span>
              </div>
            </template>
            <p v-else-if="item.parentStudio" class="child-summary">
              Parent studio: {{ item.parentStudio.name }}
            </p>
            <p v-else class="child-summary muted">No child studios</p>
          </div>
        </article>
      </section>

      <Paginator
        v-if="paged"
        class="studio-paginator"
        :first="(currentPage - 1) * rowsPerPage"
        :rows="rowsPerPage"
        :total-records="total"
        :always-show="false"
        template="CurrentPageReport FirstPageLink PrevPageLink PageLinks NextPageLink LastPageLink"
        current-page-report-template="{first}–{last} of {totalRecords}"
        @page="goToPage($event.page + 1)"
      />
    </FeedView>
  </main>
</template>

<style scoped lang="scss">
@use '../../shared/seerr' as seerr;

.studios-page {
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

.controls {
  --directory-controls-columns: minmax(0, 1.5fr) minmax(0, 1fr) auto auto auto;
}

.hide-empty-row {
  display: inline-flex;
  align-items: center;
  gap: 0.45rem;
  font-size: 0.84rem;
}

.hide-empty-row label {
  cursor: pointer;
}

.empty-hidden {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.75rem;
  margin-top: 0.75rem;
  color: var(--text-muted);
}

.show-empty {
  @include seerr.button;
}

.counts-pending {
  margin-top: 0.9rem;
  color: var(--text-muted);
}

.state {
  margin-top: 1rem;
}

.studio-grid {
  margin-top: 0.9rem;
  display: grid;
  gap: 0.75rem;
  grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
}

.studio-card {
  @include seerr.media-card;
  position: relative;
  overflow: hidden;
  display: grid;
}

.studio-link-stretch {
  position: absolute;
  inset: 0;
  z-index: 0;
  border-radius: var(--radius-card);
}

.studio-link-stretch:focus-visible {
  outline: 2px solid var(--focus-ring);
  outline-offset: 3px;
}

.studio-image {
  width: 100%;
  aspect-ratio: 16 / 10;
  display: block;
  object-fit: contain;
  object-position: center;
  background: var(--surface-elevated);
}

.studio-image.placeholder {
  display: grid;
  place-items: center;
  font-size: 1.6rem;
  font-weight: 700;
  color: var(--text-muted);
}

.studio-meta {
  padding: 0.65rem 0.68rem 0.72rem;
  display: grid;
  gap: 0.4rem;
}

.studio-name {
  font-size: 1rem;
  font-weight: 700;
  line-height: 1.25;
}

.child-summary {
  font-size: 0.82rem;
  color: var(--text-muted);
}

.child-summary.muted {
  opacity: 0.85;
}

.child-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 0.35rem;
}

.child-chip {
  border: 1px solid var(--chip-border);
  background: var(--chip-bg);
  border-radius: 999px;
  padding: 0 0.5rem;
  font-size: 0.72rem;
  color: var(--chip-text);
  line-height: 1.25rem;
}

.is-loading {
  opacity: 0.6;
}

.display-toggle {
  --p-togglebutton-background: var(--surface-elevated);
  --p-togglebutton-border-color: var(--border-strong);
  --p-togglebutton-color: var(--text-muted);
  --p-togglebutton-hover-background: var(--surface-elevated);
  --p-togglebutton-hover-color: var(--text-primary);
  --p-togglebutton-checked-background: var(--surface-elevated);
  --p-togglebutton-checked-border-color: var(--border-strong);
  --p-togglebutton-checked-color: var(--button-primary-text);
  --p-togglebutton-content-checked-background: var(--button-primary-bg);
}

.display-toggle :deep(.p-togglebutton) {
  height: 2.5rem;
  font-size: 0.85rem;
}

.studio-table {
  margin-top: 0.9rem;
  border: 1px solid var(--border-subtle);
  border-radius: var(--radius-panel);
  overflow-x: auto;
}

table {
  width: 100%;
  border-collapse: collapse;
}

th,
td {
  padding: 0.75rem 1rem;
  border-bottom: 1px solid var(--border-subtle);
  text-align: left;
}

th {
  background: var(--table-head-background);
  font-weight: 600;
  color: var(--table-head-text);
  font-size: 0.75rem;
  letter-spacing: 0.05em;
  text-transform: uppercase;
}

tbody tr {
  background: var(--surface-1);
}

tbody tr:hover {
  background: var(--surface-2);
}

.logo-column {
  width: 5.5rem;
}

.scenes-column {
  width: 6.5rem;
  text-align: right;
  font-variant-numeric: tabular-nums;
}

.actions-column {
  width: 6.5rem;
}

.table-logo {
  display: block;
  width: 4rem;
  height: 2rem;
  object-fit: contain;
}

.table-logo.placeholder {
  display: grid;
  place-items: center;
  border-radius: 4px;
  background: var(--surface-elevated);
  color: var(--text-muted);
  font-weight: 700;
}

.table-name {
  color: var(--text-primary);
  font-weight: 700;
  text-decoration: none;
}

.table-parent {
  color: var(--text-primary);
  text-decoration: none;
}

.table-name:hover,
.table-parent:hover {
  text-decoration: underline;
}

.name-sort {
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  padding: 0;
  border: 0;
  background: none;
  color: inherit;
  font: inherit;
  cursor: pointer;
}

.table-actions {
  display: flex;
  gap: 0.35rem;
}

.table-action {
  @include seerr.button;
  width: 2rem;
  height: 2rem;
  padding: 0;
}

.table-action.is-favorite {
  color: var(--warning-color);
}

.table-action:disabled {
  opacity: 0.75;
  cursor: wait;
}

.table-name:focus-visible,
.table-parent:focus-visible,
.name-sort:focus-visible,
.table-action:focus-visible {
  outline: 2px solid var(--focus-ring);
  outline-offset: 2px;
}

.studio-paginator {
  --p-paginator-background: transparent;
  --p-paginator-color: var(--text-primary);
  --p-paginator-nav-button-color: var(--text-muted);
  --p-paginator-nav-button-hover-background: var(--surface-raised);
  --p-paginator-nav-button-hover-color: var(--text-primary);
  --p-paginator-nav-button-selected-background: var(--button-primary-bg);
  --p-paginator-nav-button-selected-color: var(--button-primary-text);
  --p-paginator-current-page-report-color: var(--text-muted);
  margin-top: 0.9rem;
}

@media (max-width: 600px) {
  .studio-grid {
    grid-template-columns: 1fr;
  }
}
</style>
