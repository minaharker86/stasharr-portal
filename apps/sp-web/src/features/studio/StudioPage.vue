<script setup lang="ts">
import Select from 'primevue/select';
import { computed, watch } from 'vue';
import type { LocationQuery } from 'vue-router';
import {
  favoriteStudio,
  getScenesFeed,
  getStudioDetails,
  searchSceneTags,
  type ScenesFeedQuery,
} from '../../core/api/discover.api';
import {
  SCENE_TITLE_FILTER_MAX_LENGTH,
  type SceneExplorerItem,
  type StudioDetails,
  type StudioDetailsUrl,
} from '../../core/api/discover.types';
import { useFavoriteToggle } from '../../shared/favorites/use-favorite-toggle';
import BlockingLoader from '../../shared/feed/BlockingLoader.vue';
import LoadError from '../../shared/feed/LoadError.vue';
import { useInfiniteFeed } from '../../shared/feed/use-infinite-feed';
import { DETAIL_SORT_DEFAULTS, readDetailSort } from '../../shared/filters/detail-scene-filters';
import NamedIdPicker from '../../shared/filters/NamedIdPicker.vue';
import {
  DETAIL_SORT_OPTIONS,
  FAVORITES_OPTIONS,
  TAG_MODE_OPTIONS,
  valuesOf,
} from '../../shared/filters/scene-options';
import SortDirectionButton from '../../shared/filters/SortDirectionButton.vue';
import { useTextFilter } from '../../shared/filters/use-text-filter';
import { formatDate } from '../../shared/format-date-time';
import MediaHero from '../../shared/media-hero/MediaHero.vue';
import {
  chooseWith,
  readChoice,
  readNamedIds,
  readParam,
  useLocalFilters,
  useRouteFilters,
  writeNamedIds,
} from '../../shared/route-query';
import SceneFeed from '../../shared/scene-card/SceneFeed.vue';
import StudioLink from '../../shared/studio-dialog/StudioLink.vue';
import { useStudioFavoritesStore } from '../../shared/studio-dialog/studio-favorites.store';
import { useBackLink } from '../../shared/use-back-link';
import { useResource } from '../../shared/use-resource';
import AutoRequestControl from './AutoRequestControl.vue';

const PAGE_SIZE = 24;
const DEFAULTS = { ...DETAIL_SORT_DEFAULTS, fav: 'NONE', mode: 'OR' } as const;

/** The page is created again for another studio. */
const { studioId, inDialog = false } = defineProps<{
  studioId: string;
  /** The address then belongs to the page under the dialog. */
  inDialog?: boolean;
}>();

const backLink = useBackLink({ to: '/studios', label: 'Back to Studios' });

// --- Studio ---

const {
  data: studio,
  loading,
  error,
  reload,
} = useResource((signal) => getStudioDetails(studioId, signal), 'Failed to load studio details.');

const reportedFavorites = useStudioFavoritesStore();
const favorites = useFavoriteToggle({
  subject: 'Studio',
  save: favoriteStudio,
  onChanged: reportedFavorites.report,
});
// Also reported by a dialog above this page.
watch(
  () => reportedFavorites.lastChange,
  (change) => {
    if (change && studio.value?.id === change.id) {
      studio.value = { ...studio.value, isFavorite: change.isFavorite };
    }
  },
);

const flagsOf = ({ deleted }: StudioDetails) =>
  deleted ? [{ label: 'Marked Deleted', warning: true }] : [];
const siteName = ({ siteName, type }: StudioDetailsUrl) => siteName ?? type ?? 'Source';

// --- Scenes ---

function parseFilters(query: LocationQuery) {
  return {
    ...readDetailSort(query),
    fav: readChoice(query, 'fav', valuesOf(FAVORITES_OPTIONS), DEFAULTS.fav),
    mode: readChoice(query, 'mode', valuesOf(TAG_MODE_OPTIONS), DEFAULTS.mode),
    title: (readParam(query, 'title') ?? '').trim().slice(0, SCENE_TITLE_FILTER_MAX_LENGTH),
    tags: readNamedIds(query, 'tags', 'tagNames'),
  };
}

const { filters, update } = inDialog
  ? useLocalFilters(parseFilters)
  : useRouteFilters(parseFilters);
const choose = chooseWith(update, DEFAULTS);
const titleInput = useTextFilter(
  () => filters.value.title,
  (title) => void update({ title: title || null }, { replace: true }),
);

const feedQuery = computed<ScenesFeedQuery>(() => {
  const { sort, direction, fav, mode, title, tags } = filters.value;
  return {
    sort,
    direction,
    title,
    favorites: fav === 'NONE' ? null : fav,
    tagIds: tags.map(({ id }) => id),
    // The mode means nothing without tags, so changing it then must not reload the scenes.
    tagMode: tags.length > 0 ? mode : DEFAULTS.mode,
    studioIds: [studioId],
  };
});
const feed = useInfiniteFeed<SceneExplorerItem>({
  load: (page, signal) => getScenesFeed(page, PAGE_SIZE, feedQuery.value, signal),
  errorMessages: {
    first: 'Failed to load studio scenes.',
    more: 'Failed to load more studio scenes.',
  },
});
watch(() => JSON.stringify(feedQuery.value), feed.reload, { immediate: true });
</script>

<template>
  <!-- The page under the dialog already has the main landmark. -->
  <component
    :is="inDialog ? 'div' : 'main'"
    class="studio-page app-page-shell app-page-shell--wide"
  >
    <RouterLink v-if="!inDialog" class="app-back-link" :to="backLink.to">
      {{ backLink.label }}
    </RouterLink>

    <BlockingLoader v-if="loading">Loading studio details...</BlockingLoader>
    <LoadError v-else-if="error" :message="error" @retry="reload" />
    <template v-else-if="studio">
      <MediaHero
        variant="studio"
        :name="studio.name"
        :aliases="studio.aliases"
        :images="studio.images"
        :image-url="studio.imageUrl"
        :is-favorite="studio.isFavorite"
        :favorite-busy="favorites.isBusy(studio.id)"
        :flags="flagsOf(studio)"
        :facts="{ Created: formatDate(studio.createdAt), Updated: formatDate(studio.updatedAt) }"
        @toggle-favorite="favorites.toggle(studio)"
      />

      <div class="content-shell app-section-stack">
        <section v-if="studio.parentStudio" class="section app-section-panel">
          <h2>Parent Studio</h2>
          <article class="hierarchy-card">
            <StudioLink
              class="hierarchy-link-stretch"
              :studio-id="studio.parentStudio.id"
              :aria-label="`View studio ${studio.parentStudio.name}`"
            />
            <p class="hierarchy-name">{{ studio.parentStudio.name }}</p>
            <p v-if="studio.parentStudio.aliases.length > 0" class="hierarchy-meta">
              Aliases: {{ studio.parentStudio.aliases.join(', ') }}
            </p>
          </article>
        </section>

        <section v-if="studio.childStudios.length > 0" class="section app-section-panel">
          <h2>Child Studios</h2>
          <div class="child-grid">
            <article v-for="child in studio.childStudios" :key="child.id" class="child-card">
              <StudioLink
                class="hierarchy-link-stretch"
                :studio-id="child.id"
                :aria-label="`View studio ${child.name}`"
              />
              <img
                v-if="child.imageUrl"
                class="child-image"
                :src="child.imageUrl"
                :alt="`${child.name} logo`"
                loading="lazy"
              />
              <div v-else class="child-image placeholder" aria-hidden="true">
                {{ child.name.trim().charAt(0).toUpperCase() || '?' }}
              </div>
              <div class="child-meta">
                <p class="child-name">{{ child.name }}</p>
                <p v-if="child.aliases.length > 0" class="child-aliases">
                  {{ child.aliases.join(', ') }}
                </p>
                <span v-if="child.deleted" class="meta-chip warning">Deleted</span>
              </div>
            </article>
          </div>
        </section>

        <section v-if="studio.urls.length > 0" class="section app-section-panel">
          <h2>Source Links</h2>
          <ul class="source-list">
            <li v-for="entry in studio.urls" :key="entry.url">
              <a
                class="source-link"
                :href="entry.url"
                target="_blank"
                rel="noopener noreferrer"
                :aria-label="`Open ${siteName(entry)} in a new tab`"
                :title="siteName(entry)"
              >
                <img
                  v-if="entry.siteIcon"
                  class="source-link-icon"
                  :src="entry.siteIcon"
                  :alt="`${siteName(entry)} logo`"
                  loading="lazy"
                />
                <span v-else class="source-link-fallback">{{ siteName(entry) }}</span>
              </a>
            </li>
          </ul>
        </section>
      </div>

      <section
        class="section controls-shell app-section-panel app-control-shell"
        aria-label="Studio scene filters"
      >
        <h2>Scenes</h2>
        <div class="controls-row app-control-grid">
          <div class="app-control-field">
            <span id="studio-sort-label" class="app-control-label">Sort</span>
            <div class="app-control-inline">
              <Select
                :model-value="filters.sort"
                aria-labelledby="studio-sort-label"
                :options="DETAIL_SORT_OPTIONS"
                option-label="label"
                option-value="value"
                overlay-class="app-overlay-panel"
                @update:model-value="choose('sort', $event)"
              />
              <SortDirectionButton :direction="filters.direction" @change="choose('dir', $event)" />
            </div>
          </div>

          <div class="app-control-field">
            <span id="studio-favorites-label" class="app-control-label">Favorites</span>
            <Select
              :model-value="filters.fav"
              aria-labelledby="studio-favorites-label"
              :options="FAVORITES_OPTIONS"
              option-label="label"
              option-value="value"
              overlay-class="app-overlay-panel"
              @update:model-value="choose('fav', $event)"
            />
          </div>
        </div>

        <div class="filter-grid">
          <label class="app-control-field">
            <span class="app-control-label">Scene Title</span>
            <input
              v-model="titleInput"
              class="title-input app-control-input"
              type="search"
              :maxlength="SCENE_TITLE_FILTER_MAX_LENGTH"
              placeholder="Search scene titles"
            />
          </label>

          <div class="filter-panel app-control-field">
            <span id="studio-tags-label" class="app-control-label">Tags</span>
            <div class="tag-input-row app-control-inline">
              <NamedIdPicker
                :model-value="filters.tags"
                :search="searchSceneTags"
                subject="tags"
                aria-labelledby="studio-tags-label"
                filter-placeholder="Search scene tags"
                placeholder="Select tags"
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
        </div>

        <AutoRequestControl :studio-id="studioId" />
      </section>

      <SceneFeed
        :feed="feed"
        loading-text="Loading studio scenes..."
        loading-more-text="Loading more studio scenes..."
      >
        <template #empty>
          <p class="state">No scenes found for this studio and filters.</p>
        </template>
      </SceneFeed>
    </template>
  </component>
</template>

<style scoped lang="scss">
@use '../../shared/seerr' as seerr;

.studio-page {
  color: var(--text-primary);
}

h1,
h2,
p,
ul {
  margin: 0;
}

.meta-chip {
  border-radius: 999px;
  border: 1px solid var(--chip-border);
  background: var(--chip-bg);
  color: var(--chip-text);
  padding: 0 0.5rem;
  font-size: 0.75rem;
  font-weight: 600;
  line-height: 1.25rem;
}

.meta-chip.warning {
  border-color: var(--tone-warning-border);
  background: var(--tone-warning-background);
  color: var(--tone-warning-text);
}

.state {
  margin-top: 1rem;
}

.content-shell {
  margin-top: 0.95rem;
}

.section {
  --app-section-padding: 0.8rem;
}

.section h2 {
  font-size: 1.25rem;
}

.hierarchy-card {
  position: relative;
  border: 1px solid var(--border-subtle);
  border-radius: var(--radius-panel);
  background: var(--surface-2);
  padding: 0.65rem 0.7rem;
  display: grid;
  gap: 0.32rem;
}

.hierarchy-link-stretch {
  position: absolute;
  inset: 0;
  border-radius: var(--radius-panel);
  z-index: 0;
}

.hierarchy-link-stretch:focus-visible {
  outline: 2px solid var(--focus-ring);
  outline-offset: 2px;
}

.hierarchy-name,
.hierarchy-meta,
.child-name,
.child-aliases {
  position: relative;
  z-index: 1;
}

.hierarchy-name,
.child-name {
  font-size: 0.95rem;
  font-weight: 700;
}

.hierarchy-meta,
.child-aliases {
  font-size: 0.8rem;
  color: var(--text-muted);
}

.child-grid {
  display: grid;
  gap: 0.65rem;
  grid-template-columns: repeat(auto-fill, minmax(180px, 1fr));
}

.child-card {
  @include seerr.media-card;
  position: relative;
  overflow: hidden;
}

.child-image {
  width: 100%;
  aspect-ratio: 16 / 10;
  object-fit: contain;
  object-position: center;
  background: var(--surface-elevated);
  display: block;
}

.child-image.placeholder {
  display: grid;
  place-items: center;
  font-size: 1.2rem;
  font-weight: 700;
  color: var(--text-muted);
}

.child-meta {
  padding: 0.5rem 0.55rem 0.62rem;
  display: grid;
  gap: 0.28rem;
}

.source-list {
  list-style: none;
  padding: 0;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem;
}

.source-link {
  color: var(--text-primary);
  text-decoration: none;
  display: flex;
  align-items: center;
  justify-content: center;
  min-width: 2.2rem;
  min-height: 2.2rem;
  border-radius: var(--radius-control);
  border: 1px solid var(--border-subtle);
  background: var(--button-bg);
  padding: 0.3rem;
}

.source-link:focus-visible {
  outline: 2px solid var(--focus-ring);
  outline-offset: 2px;
}

.source-link-icon {
  width: auto;
  height: 1.25rem;
  max-width: 5.5rem;
  object-fit: contain;
  display: block;
}

.source-link-fallback {
  font-size: 0.72rem;
  font-weight: 600;
  color: var(--text-muted);
  white-space: nowrap;
  line-height: 1;
}

.controls-shell {
  --app-control-height: 2.46rem;
  margin-top: 0.95rem;
}

.controls-row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  gap: 0.6rem;
  align-items: start;
}

.filter-grid {
  margin-top: 0.55rem;
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  gap: 0.6rem;
  align-items: start;
}

.filter-panel {
  min-width: 0;
}

.tag-input-row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 0.35rem;
}

.tag-mode-select {
  min-width: 7.5rem;
}

@media (max-width: 980px) {
  .controls-row,
  .filter-grid {
    grid-template-columns: 1fr;
  }
}

@media (max-width: 700px) {
  .tag-input-row {
    grid-template-columns: 1fr;
  }

  .tag-mode-select {
    min-width: 0;
  }

  .child-grid {
    grid-template-columns: 1fr;
  }
}
</style>
