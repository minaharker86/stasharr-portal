<script setup lang="ts">
import { ref, type ShallowRef } from 'vue';
import { useRoute } from 'vue-router';
import {
  isSceneStatusRequestable,
  type DiscoverItem,
  type SceneRequestContext,
} from '../../core/api/discover.types';
import FeedView from '../feed/FeedView.vue';
import type { FeedState } from '../feed/use-infinite-feed';
import SceneRequestDialog from '../scene-request/SceneRequestDialog.vue';
import SceneCard from './SceneCard.vue';

type CatalogScene = DiscoverItem & { requestable?: boolean };

/** Scenes from the catalog that can be requested. The `feed` must stay the same object. */
const { feed, tone = 'media' } = defineProps<{
  feed: Omit<FeedState, 'items'> & { items: ShallowRef<CatalogScene[]> };
  loadingText: string;
  loadingMoreText: string;
  tone?: 'media' | 'surface';
}>();
const { items } = feed;

const route = useRoute();
const requestedScene = ref<SceneRequestContext | null>(null);

function markRequested(sceneId: string): void {
  items.value = items.value.map((item) =>
    item.id === sceneId ? { ...item, requestable: false, status: { state: 'REQUESTED' } } : item,
  );
}
</script>

<template>
  <FeedView :feed="feed" :loading-text="loadingText" :loading-more-text="loadingMoreText">
    <template #empty><slot name="empty"></slot></template>

    <section class="grid">
      <SceneCard
        v-for="item in items"
        :key="item.id"
        :item="item"
        :requestable="item.requestable !== false && isSceneStatusRequestable(item.status)"
        :tone="tone"
        :link="{ to: { path: `/scene/${item.id}`, query: { returnTo: route.fullPath } } }"
        studio-filter-page="scenes"
        @request="requestedScene = $event"
      />
    </section>
  </FeedView>

  <SceneRequestDialog v-model:scene="requestedScene" @submitted="markRequested" />
</template>

<style scoped lang="scss">
.grid {
  margin-top: 0.9rem;
  display: grid;
  gap: 0.72rem;
  grid-template-columns: repeat(auto-fill, minmax(300px, 1fr));
}

@media (max-width: 560px) {
  .grid {
    grid-template-columns: 1fr;
    gap: 0.65rem;
  }
}
</style>
