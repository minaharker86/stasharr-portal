<script setup lang="ts">
import Select from 'primevue/select';
import { watch } from 'vue';
import { favoritePerformer, getPerformersFeed } from '../../core/api/discover.api';
import type { PerformerFeedItem } from '../../core/api/discover.types';
import FavoriteButton from '../../shared/favorites/FavoriteButton.vue';
import { useFavoriteToggle } from '../../shared/favorites/use-favorite-toggle';
import FeedView from '../../shared/feed/FeedView.vue';
import { useInfiniteFeed } from '../../shared/feed/use-infinite-feed';
import DirectoryControls from '../../shared/filters/DirectoryControls.vue';
import { useTextFilter } from '../../shared/filters/use-text-filter';
import { usePerformerFavoritesStore } from '../../shared/performer-dialog/performer-favorites.store';
import PerformerLink from '../../shared/performer-dialog/PerformerLink.vue';
import { formatGender } from '../../shared/performer-gender';
import { chooseWith, useRouteFilters } from '../../shared/route-query';
import { DEFAULTS, GENDER_OPTIONS, SORT_OPTIONS, parsePerformerFilters } from './performer-filters';

const PAGE_SIZE = 24;

const { filters, update } = useRouteFilters(parsePerformerFilters);
const choose = chooseWith(update, DEFAULTS);
const nameInput = useTextFilter(
  () => filters.value.name,
  (name) => void update({ q: name || null }, { replace: true }),
);

const feed = useInfiniteFeed<PerformerFeedItem>({
  load: (page, signal) => getPerformersFeed(page, PAGE_SIZE, filters.value, signal),
  errorMessages: {
    first: 'Failed to load performers feed from the API.',
    more: 'Failed to load more performers.',
  },
});
const { items, total, loading, error } = feed;
watch(() => JSON.stringify(filters.value), feed.reload, { immediate: true });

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
    if (!change) {
      return;
    }
    const { id, isFavorite } = change;
    if (filters.value.favoritesOnly && !isFavorite) {
      feed.reload();
      return;
    }
    items.value = items.value.map((item) => (item.id === id ? { ...item, isFavorite } : item));
  },
);
</script>

<template>
  <main class="performers-page">
    <header>
      <h1 class="app-page-title">Performers</h1>
      <p>Performer feed from the catalog provider configured for this instance.</p>
      <p v-if="!loading && !error" class="state">Total performers: {{ total }}</p>
    </header>

    <DirectoryControls
      v-model:name="nameInput"
      class="controls"
      subject="Performer"
      :sort-options="SORT_OPTIONS"
      :sort="filters.sort"
      :direction="filters.direction"
      :favorites-only="filters.favoritesOnly"
      @update:sort="choose('sort', $event)"
      @update:direction="choose('dir', $event)"
      @update:favorites-only="update({ fav: $event ? '1' : null })"
    >
      <template #after-name>
        <div class="control-field">
          <span id="performers-gender-label" class="control-label">Gender</span>
          <Select
            :model-value="filters.gender ?? 'NONE'"
            aria-labelledby="performers-gender-label"
            :options="GENDER_OPTIONS"
            option-label="label"
            option-value="value"
            overlay-class="app-overlay-panel"
            @update:model-value="choose('gender', $event)"
          />
        </div>
      </template>
    </DirectoryControls>

    <FeedView
      :feed="feed"
      loading-text="Loading performers feed..."
      loading-more-text="Loading more performers..."
    >
      <template #empty>
        <p class="state">No performers are available for the current filters.</p>
      </template>

      <section class="performer-grid">
        <article v-for="item in items" :key="item.id" class="performer-card">
          <PerformerLink
            class="performer-link-stretch"
            :performer-id="item.id"
            :aria-label="`View performer ${item.name}`"
          />

          <FavoriteButton
            class="favorite-star"
            subject="performer"
            :name="item.name"
            :is-favorite="item.isFavorite"
            :busy="favorites.isBusy(item.id)"
            @click="favorites.toggle(item)"
          />

          <img
            v-if="item.cardImageUrl ?? item.imageUrl"
            class="performer-image"
            :src="(item.cardImageUrl ?? item.imageUrl)!"
            :alt="item.name"
            loading="lazy"
          />
          <div v-else class="performer-image placeholder" aria-hidden="true">
            {{ item.name.trim().charAt(0).toUpperCase() }}
          </div>

          <div class="performer-meta">
            <p class="performer-name">{{ item.name }}</p>
            <div class="performer-stats">
              <p v-if="item.gender" class="performer-gender">{{ formatGender(item.gender) }}</p>
              <p class="performer-scene-count">Scenes: {{ item.sceneCount }}</p>
            </div>
          </div>
        </article>
      </section>
    </FeedView>
  </main>
</template>

<style scoped lang="scss">
@use '../../shared/seerr' as seerr;

.performers-page {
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
  --directory-controls-columns: minmax(0, 1.45fr) repeat(3, minmax(0, 1fr));
}

.state {
  margin-top: 1rem;
}

.performer-grid {
  margin-top: 0.9rem;
  display: grid;
  gap: 0.75rem;
  grid-template-columns: repeat(auto-fill, minmax(170px, 1fr));
}

.performer-card {
  @include seerr.media-card;
  position: relative;
  overflow: hidden;
  display: grid;
}

.performer-link-stretch {
  position: absolute;
  inset: 0;
  z-index: 0;
  border-radius: var(--radius-card);
}

.performer-link-stretch:focus-visible {
  outline: 2px solid var(--focus-ring);
  outline-offset: 3px;
}

.performer-image {
  width: 100%;
  aspect-ratio: 3 / 4;
  object-fit: cover;
  background: var(--surface-2);
}

.performer-image.placeholder {
  display: grid;
  place-items: center;
  font-size: 1.35rem;
  font-weight: 700;
  color: var(--text-muted);
}

.performer-meta {
  padding: 0.55rem 0.6rem 0.62rem;
  display: grid;
  gap: 0.3rem;
}

.performer-name {
  font-weight: 600;
  line-height: 1.25;
}

.performer-stats {
  display: grid;
  gap: 0.1rem;
}

.performer-gender,
.performer-scene-count {
  font-size: 0.82rem;
  color: var(--text-muted);
}

@media (max-width: 600px) {
  .performer-grid {
    grid-template-columns: repeat(auto-fill, minmax(150px, 1fr));
  }
}
</style>
