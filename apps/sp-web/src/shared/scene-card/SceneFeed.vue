<script setup lang="ts">
import { computed, ref, shallowRef, watch, type ShallowRef } from 'vue';
import {
  isSceneStatusRequestable,
  type DiscoverItem,
  type SceneRequestContext,
} from '../../core/api/discover.types';
import FeedView from '../feed/FeedView.vue';
import type { FeedState } from '../feed/use-infinite-feed';
import { useSceneChangesStore } from '../scene-dialog/scene-changes.store';
import SceneRequestDialog from '../scene-request/SceneRequestDialog.vue';
import SceneCard from './SceneCard.vue';
import SceneSelectionBar from './SceneSelectionBar.vue';

type CatalogScene = DiscoverItem & { requestable?: boolean };

/** Scenes from the catalog that can be requested. The `feed` must stay the same object. */
const { feed } = defineProps<{
  feed: Omit<FeedState, 'items'> & { items: ShallowRef<CatalogScene[]> };
  loadingText: string;
  loadingMoreText: string;
}>();
const { items } = feed;

const requestedScenes = shallowRef<SceneRequestContext[]>([]);

const isRequestable = (item: CatalogScene) =>
  item.requestable !== false && isSceneStatusRequestable(item.status);

const selectedIds = ref(new Set<string>());
/** In the order of the page. A scene leaves the selection once it has been requested. */
const selected = computed(() =>
  items.value.filter((item) => selectedIds.value.has(item.id) && isRequestable(item)),
);
// The list is emptied when the filters change. A scene that is out of sight must not stay selected.
watch(
  items,
  (loaded) => {
    if (loaded.length === 0) {
      selectedIds.value.clear();
    }
  },
  { flush: 'sync' },
);

function select(sceneId: string, isSelected: boolean): void {
  if (isSelected) {
    selectedIds.value.add(sceneId);
  } else {
    selectedIds.value.delete(sceneId);
  }
}

function requestSelected(): void {
  requestedScenes.value = selected.value.map(({ id, title, imageUrl }) => ({
    id,
    title,
    imageUrl,
  }));
}

function markRequested(sceneId: string): void {
  selectedIds.value.delete(sceneId);
  items.value = items.value.map((item) =>
    item.id === sceneId ? { ...item, requestable: false, status: { state: 'REQUESTED' } } : item,
  );
}

const sceneChanges = useSceneChangesStore();
watch(
  () => sceneChanges.lastRequest,
  (request) => request && markRequested(request.sceneId),
);
</script>

<template>
  <FeedView :feed="feed" :loading-text="loadingText" :loading-more-text="loadingMoreText">
    <template #empty><slot name="empty"></slot></template>

    <SceneSelectionBar
      :count="selected.length"
      @request="requestSelected"
      @clear="selectedIds.clear()"
    />

    <section class="grid">
      <SceneCard
        v-for="item in items"
        :key="item.id"
        :item="item"
        :requestable="isRequestable(item)"
        :selectable="isRequestable(item)"
        :selected="isRequestable(item) && selectedIds.has(item.id)"
        :link="{ sceneId: item.id }"
        studio-filter-page="scenes"
        @request="requestedScenes = [$event]"
        @update:selected="select(item.id, $event)"
      />
    </section>
  </FeedView>

  <SceneRequestDialog v-model:scenes="requestedScenes" @submitted="markRequested" />
</template>

<style scoped lang="scss">
.grid {
  margin-top: 0.4rem;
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
