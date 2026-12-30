<script setup lang="ts">
import ToggleSwitch from 'primevue/toggleswitch';
import { computed, ref, useTemplateRef, watch } from 'vue';
import { favoriteStudio, getStudiosFeed } from '../../core/api/discover.api';
import type { StudioFeedItem } from '../../core/api/discover.types';
import { useStudiosDisplayStore } from '../../core/preferences/studios-display.store';
import FavoriteButton from '../../shared/favorites/FavoriteButton.vue';
import { useFavoriteToggle } from '../../shared/favorites/use-favorite-toggle';
import FeedView from '../../shared/feed/FeedView.vue';
import DirectoryControls from '../../shared/filters/DirectoryControls.vue';
import { DIRECTORY_DEFAULTS } from '../../shared/filters/directory-filters';
import { useTextFilter } from '../../shared/filters/use-text-filter';
import DisplayToggle from '../../shared/list-display/DisplayToggle.vue';
import ListPaginator from '../../shared/list-display/ListPaginator.vue';
import ListTable from '../../shared/list-display/ListTable.vue';
import SortHeader from '../../shared/list-display/SortHeader.vue';
import { useDisplayedList } from '../../shared/list-display/use-displayed-list';
import { chooseWith, useRouteFilters } from '../../shared/route-query';
import StudioLink from '../../shared/studio-dialog/StudioLink.vue';
import { useStudioAutoRequestsStore } from '../../shared/studio-dialog/studio-auto-requests.store';
import { useStudioFavoritesStore } from '../../shared/studio-dialog/studio-favorites.store';
import { SORT_OPTIONS, parseStudioListFilters } from './studio-list-filters';

const CARD_WIDTH_PX = 220;
const SINGLE_COLUMN_VIEWPORT_PX = 600;
const CHILD_PREVIEW_COUNT = 3;

const { filters } = useRouteFilters(parseStudioListFilters);
const display = useStudiosDisplayStore();

// --- Studios ---

const query = computed(() => ({ ...filters.value, hideEmpty: display.hideEmpty }));
const sceneCountsReady = ref(true);
const controls = useTemplateRef<{ $el: HTMLElement }>('controls');

const {
  mode,
  setMode,
  paged,
  gridStyle,
  rowsPerPage,
  currentPage,
  goToPage,
  changeLayout,
  updateFilters,
  list,
  items,
  total,
  loading,
  error,
  reload,
  patchItem,
} = useDisplayedList<StudioFeedItem>({
  list: 'studios',
  query: () => query.value,
  async load(page, perPage, signal) {
    const response = await getStudiosFeed(page, perPage, query.value, signal);
    if (!signal.aborted) {
      sceneCountsReady.value = response.sceneCountsReady;
    }
    return response;
  },
  errorMessages: {
    first: 'Failed to load studios feed from the API.',
    more: 'Failed to load more studios.',
  },
  gridWidthOf: () => controls.value?.$el,
  minCardWidth: (viewport) => (viewport <= SINGLE_COLUMN_VIEWPORT_PX ? Infinity : CARD_WIDTH_PX),
});

function setHideEmpty(hideEmpty: boolean): void {
  changeLayout(() => display.setHideEmpty(hideEmpty));
}

// --- Filters ---

const choose = chooseWith(updateFilters, DIRECTORY_DEFAULTS);
const nameInput = useTextFilter(
  () => filters.value.name,
  (name) => void updateFilters({ q: name || null }, { replace: true }),
);

// --- Favorites ---

const setFavorite = (id: string, isFavorite: boolean) => patchItem(id, { isFavorite });

const favorites = useFavoriteToggle({
  subject: 'Studio',
  save: favoriteStudio,
  onChanged(id, isFavorite) {
    if (!filters.value.favoritesOnly || isFavorite) {
      setFavorite(id, isFavorite);
    } else {
      reload();
    }
  },
});

const dialogFavorites = useStudioFavoritesStore();
watch(
  () => dialogFavorites.lastChange,
  (change) => change && setFavorite(change.id, change.isFavorite),
);

// --- Automatic requests ---

const AUTO_REQUEST_LABEL = 'New releases are requested automatically';

const dialogAutoRequests = useStudioAutoRequestsStore();
watch(
  () => dialogAutoRequests.lastChange,
  (change) => change && patchItem(change.id, { autoRequest: change.autoRequest }),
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
      :sort="filters.sort"
      :direction="filters.direction"
      :favorites-only="filters.favoritesOnly"
      @update:sort="choose('sort', $event)"
      @update:direction="choose('dir', $event)"
      @update:favorites-only="updateFilters({ fav: $event ? '1' : null })"
    >
      <template #after-sort>
        <div class="control-field">
          <span id="studios-display-label" class="control-label">Display</span>
          <DisplayToggle
            aria-labelledby="studios-display-label"
            :model-value="mode"
            @update:model-value="setMode"
          />
        </div>
      </template>

      <template #toggles>
        <div class="toggle">
          <ToggleSwitch
            input-id="studios-auto-request"
            :model-value="filters.autoRequestOnly"
            @update:model-value="updateFilters({ auto: $event ? '1' : null })"
          />
          <label for="studios-auto-request">Show automatic requests only</label>
        </div>
        <div class="toggle">
          <ToggleSwitch
            input-id="studios-hide-empty"
            :model-value="display.hideEmpty"
            @update:model-value="setHideEmpty"
          />
          <label for="studios-hide-empty">Hide empty studios</label>
        </div>
      </template>
    </DirectoryControls>

    <p v-if="filters.autoRequestOnly && !sceneCountsReady" class="counts-pending" role="status">
      The list of studios is still being collected, so studios with automatic requests cannot be
      found yet.
    </p>
    <p v-else-if="display.hideEmpty && !sceneCountsReady" class="counts-pending" role="status">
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

      <ListTable v-if="mode === 'table'" class="studio-table" :loading="loading">
        <template #head>
          <tr>
            <th scope="col" class="logo-column">Logo</th>
            <SortHeader
              value="NAME"
              :sort="filters.sort"
              :direction="filters.direction"
              @choose="choose"
            >
              Name
            </SortHeader>
            <th scope="col">Parent Studio</th>
            <th scope="col" class="number-column">Scenes</th>
            <th scope="col" class="auto-column" :title="AUTO_REQUEST_LABEL">Auto</th>
            <th scope="col" class="actions-column">Actions</th>
          </tr>
        </template>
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
              class="table-link"
              :studio-id="item.parentStudio.id"
              >{{ item.parentStudio.name }}</StudioLink
            >
            <template v-else>—</template>
          </td>
          <td class="number-column">{{ item.sceneCount?.toLocaleString() ?? '—' }}</td>
          <td class="auto-column">
            <i
              v-if="item.autoRequest"
              class="auto-request-icon pi pi-cloud-download"
              role="img"
              :aria-label="AUTO_REQUEST_LABEL"
              :title="AUTO_REQUEST_LABEL"
            ></i>
            <template v-else>—</template>
          </td>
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
      </ListTable>

      <section v-else class="studio-grid" :class="{ 'is-loading': loading }" :style="gridStyle">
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

          <i
            v-if="item.autoRequest"
            class="auto-request-badge pi pi-cloud-download"
            role="img"
            :aria-label="AUTO_REQUEST_LABEL"
            :title="AUTO_REQUEST_LABEL"
          ></i>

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

      <ListPaginator
        v-if="paged"
        :page="currentPage"
        :rows="rowsPerPage"
        :total="total"
        @update:page="goToPage"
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
  --directory-controls-columns: minmax(0, 1.5fr) minmax(0, 1fr) auto;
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

/* Matches the star in the other corner. */
.auto-request-badge {
  position: absolute;
  top: 0.45rem;
  left: 0.5rem;
  z-index: 1;
  width: 1.7rem;
  height: 1.7rem;
  display: grid;
  place-items: center;
  border: 1px solid var(--media-surface-glass-border);
  border-radius: 999px;
  background: var(--media-surface-glass-background);
  color: var(--media-surface-text);
  font-size: 0.95rem;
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

.logo-column {
  width: 5.5rem;
}

.auto-column {
  width: 5rem;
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

@media (max-width: 600px) {
  .studio-grid {
    grid-template-columns: 1fr;
  }
}
</style>
