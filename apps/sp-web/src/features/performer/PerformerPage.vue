<script setup lang="ts">
import Select from 'primevue/select';
import ToggleSwitch from 'primevue/toggleswitch';
import { computed, watch } from 'vue';
import type { LocationQuery } from 'vue-router';
import {
  favoritePerformer,
  getPerformerDetails,
  getPerformerScenesFeed,
  searchSceneTags,
  type PerformerScenesQuery,
} from '../../core/api/discover.api';
import type { DiscoverItem, PerformerDetails } from '../../core/api/discover.types';
import { useFavoriteToggle } from '../../shared/favorites/use-favorite-toggle';
import BlockingLoader from '../../shared/feed/BlockingLoader.vue';
import LoadError from '../../shared/feed/LoadError.vue';
import { useInfiniteFeed } from '../../shared/feed/use-infinite-feed';
import { DETAIL_SORT_DEFAULTS, readDetailSort } from '../../shared/filters/detail-scene-filters';
import NamedIdPicker from '../../shared/filters/NamedIdPicker.vue';
import { DETAIL_SORT_OPTIONS } from '../../shared/filters/scene-options';
import SortDirectionButton from '../../shared/filters/SortDirectionButton.vue';
import StudioNetworkPicker from '../../shared/filters/StudioNetworkPicker.vue';
import { formatDate } from '../../shared/format-date-time';
import MediaHero from '../../shared/media-hero/MediaHero.vue';
import { usePerformerFavoritesStore } from '../../shared/performer-dialog/performer-favorites.store';
import { formatGender } from '../../shared/performer-gender';
import {
  chooseWith,
  readFlag,
  readNamedIds,
  useLocalFilters,
  useRouteFilters,
  writeNamedIds,
} from '../../shared/route-query';
import SceneFeed from '../../shared/scene-card/SceneFeed.vue';
import { useBackLink } from '../../shared/use-back-link';
import { useResource } from '../../shared/use-resource';

const PAGE_SIZE = 24;

/** The page is created again for another performer. */
const { performerId, inDialog = false } = defineProps<{
  performerId: string;
  /** The address then belongs to the page under the dialog. */
  inDialog?: boolean;
}>();

const backLink = useBackLink({ to: '/performers', label: 'Back to Performers' });

// --- Performer ---

const {
  data: performer,
  loading,
  error,
  reload,
} = useResource(
  (signal) => getPerformerDetails(performerId, signal),
  'Failed to load performer details.',
);

const reportedFavorites = usePerformerFavoritesStore();
const favorites = useFavoriteToggle({
  subject: 'Performer',
  save: favoritePerformer,
  onChanged: reportedFavorites.report,
});
// Also reported by a dialog above this page.
watch(
  () => reportedFavorites.lastChange,
  (change) => {
    if (change && performer.value?.id === change.id) {
      performer.value = { ...performer.value, isFavorite: change.isFavorite };
    }
  },
);

const factsOf = (details: PerformerDetails) => ({
  Gender: formatGender(details.gender),
  Age: details.age,
  'Birth Date': details.birthDate,
  Country: details.country,
  Ethnicity: details.ethnicity,
  'Eye Color': details.eyeColor,
  'Hair Color': details.hairColor,
  Height: details.height,
  'Cup Size': details.cupSize,
  'Band Size': details.bandSize,
  'Waist Size': details.waistSize,
  'Hip Size': details.hipSize,
  'Breast Type': details.breastType,
  'Career Start Year': details.careerStartYear,
  'Career End Year': details.careerEndYear,
  Created: formatDate(details.createdAt),
  Updated: formatDate(details.updatedAt),
});

const flagsOf = ({ deleted, mergedIntoId, mergedIds }: PerformerDetails) => [
  ...(deleted ? [{ label: 'Marked Deleted', warning: true }] : []),
  ...(mergedIntoId ? [{ label: `Merged Into: ${mergedIntoId}` }] : []),
  ...(mergedIds.length > 0 ? [{ label: `Merged IDs: ${mergedIds.join(', ')}` }] : []),
];

// --- Scenes ---

const parseFilters = (query: LocationQuery) => ({
  ...readDetailSort(query),
  onlyFavoriteStudios: readFlag(query, 'favStudios'),
  studios: readNamedIds(query, 'studios', 'studioNames'),
  tags: readNamedIds(query, 'tags', 'tagNames'),
});
const { filters, update } = inDialog
  ? useLocalFilters(parseFilters)
  : useRouteFilters(parseFilters);
const choose = chooseWith(update, DETAIL_SORT_DEFAULTS);

const feedQuery = computed<PerformerScenesQuery>(() => {
  const { studios, tags, ...query } = filters.value;
  return { ...query, studioIds: studios.map(({ id }) => id), tagIds: tags.map(({ id }) => id) };
});
const feed = useInfiniteFeed<DiscoverItem>({
  load: (page, signal) =>
    getPerformerScenesFeed(performerId, page, PAGE_SIZE, feedQuery.value, signal),
  errorMessages: {
    first: 'Failed to load performer scenes.',
    more: 'Failed to load more performer scenes.',
  },
});
watch(() => JSON.stringify(feedQuery.value), feed.reload, { immediate: true });
</script>

<template>
  <div class="performer-page" :class="{ 'is-in-dialog': inDialog }">
    <!-- The page under the dialog already has the main landmark. -->
    <component :is="inDialog ? 'div' : 'main'" class="content app-page-shell app-page-shell--xl">
      <RouterLink v-if="!inDialog" class="app-back-link app-back-link--media" :to="backLink.to">
        {{ backLink.label }}
      </RouterLink>

      <BlockingLoader v-if="loading">Loading performer details...</BlockingLoader>
      <LoadError v-else-if="error" :message="error" @retry="reload" />
      <template v-else-if="performer">
        <MediaHero
          variant="performer"
          :name="performer.name"
          :subheading="performer.disambiguation"
          :aliases="performer.aliases"
          :images="performer.images"
          :image-url="performer.imageUrl"
          :is-favorite="performer.isFavorite"
          :favorite-busy="favorites.isBusy(performer.id)"
          :flags="flagsOf(performer)"
          :facts="factsOf(performer)"
          @toggle-favorite="favorites.toggle(performer)"
        />

        <section
          class="section app-section-panel app-control-shell"
          aria-label="Performer scene filters"
        >
          <h2>Scenes</h2>
          <div class="controls-row">
            <div class="app-control-field">
              <span id="performer-sort-label" class="app-control-label">Sort</span>
              <div class="app-control-inline">
                <Select
                  :model-value="filters.sort"
                  aria-labelledby="performer-sort-label"
                  :options="DETAIL_SORT_OPTIONS"
                  option-label="label"
                  option-value="value"
                  overlay-class="app-overlay-panel"
                  @update:model-value="choose('sort', $event)"
                />
                <SortDirectionButton
                  :direction="filters.direction"
                  @change="choose('dir', $event)"
                />
              </div>
            </div>

            <div class="app-control-field">
              <span id="performer-favorite-studios-label" class="app-control-label">
                Only Favorite Studios
              </span>
              <label class="toggle-label">
                <ToggleSwitch
                  :model-value="filters.onlyFavoriteStudios"
                  aria-labelledby="performer-favorite-studios-label"
                  @update:model-value="update({ favStudios: $event ? '1' : null })"
                />
                <span>Enabled</span>
              </label>
            </div>
          </div>

          <div class="filter-grid">
            <div class="filter-panel">
              <div class="app-control-field">
                <span id="performer-studios-label" class="app-control-label">Studios</span>
                <StudioNetworkPicker
                  :model-value="filters.studios"
                  aria-labelledby="performer-studios-label"
                  @update:model-value="update(writeNamedIds($event, 'studios', 'studioNames'))"
                />
              </div>
            </div>

            <div class="filter-panel">
              <div class="app-control-field">
                <span id="performer-tags-label" class="app-control-label">Tags</span>
                <NamedIdPicker
                  :model-value="filters.tags"
                  :search="searchSceneTags"
                  subject="tags"
                  aria-labelledby="performer-tags-label"
                  filter-placeholder="Search scene tags"
                  placeholder="Select tags"
                  @update:model-value="update(writeNamedIds($event, 'tags', 'tagNames'))"
                />
              </div>
            </div>
          </div>
        </section>

        <SceneFeed
          :feed="feed"
          loading-text="Loading performer scenes..."
          loading-more-text="Loading more scenes..."
        >
          <template #empty>
            <p class="state">No scenes found for this performer and filters.</p>
          </template>
        </SceneFeed>
      </template>
    </component>
  </div>
</template>

<style scoped lang="scss">
.performer-page {
  min-height: 100dvh;
  color: var(--text-primary);
}

.performer-page.is-in-dialog {
  min-height: 0;
}

.content {
  --app-page-max-width: min(1540px, 96vw);
  --app-page-padding-end: 1.8rem;
}

h1,
h2,
p {
  margin: 0;
}

.state {
  margin-top: 1rem;
}

.section {
  margin-top: 0.9rem;
}

.controls-row {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0.55rem;
}

.toggle-label {
  display: inline-flex;
  align-items: center;
  gap: 0.45rem;
  font-size: 0.84rem;
}

.filter-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0.6rem;
}

.filter-panel {
  border-radius: var(--radius-panel);
  border: 1px solid var(--surface-panel-muted-border);
  background: var(--surface-panel-muted-background);
  padding: 0.65rem;
  display: grid;
  gap: 0.55rem;
}

@media (max-width: 1080px) {
  .filter-grid {
    grid-template-columns: 1fr;
  }
}

@media (max-width: 600px) {
  .controls-row {
    grid-template-columns: 1fr;
  }
}
</style>
