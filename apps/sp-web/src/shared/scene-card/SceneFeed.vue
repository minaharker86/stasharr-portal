<script setup lang="ts">
import { computed, ref, shallowRef, watch, type ShallowRef, type StyleValue } from 'vue';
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
  /** Replaces the columns that fit in the grid. */
  gridStyle?: StyleValue;
}>();
defineSlots<{
  empty?(): unknown;
  /** Shows the scenes in another way than as cards. */
  list?(props: {
    items: CatalogScene[];
    loading: boolean;
    isRequestable: (item: CatalogScene) => boolean;
    isSelected: (item: CatalogScene) => boolean;
    select: (sceneId: string, selected: boolean) => void;
    request: (item: CatalogScene) => void;
  }): unknown;
  /** Comes after the scenes, when there are any. */
  footer?(): unknown;
}>();
const { items, loading } = feed;

const requestedScenes = shallowRef<SceneRequestContext[]>([]);

const isRequestable = (item: CatalogScene) =>
  item.requestable !== false && isSceneStatusRequestable(item.status);

const selectedIds = ref(new Set<string>());
const isSelected = (item: CatalogScene) => isRequestable(item) && selectedIds.value.has(item.id);
/** In the order of the page. A scene leaves the selection once it has been requested. */
const selected = computed(() => items.value.filter(isSelected));
// The scenes change with the filters and with the page. One that is out of sight must not stay
// selected.
watch(
  items,
  (loaded) => {
    const loadedIds = new Set(loaded.map(({ id }) => id));
    selectedIds.value.forEach((id) => {
      if (!loadedIds.has(id)) {
        selectedIds.value.delete(id);
      }
    });
  },
  { flush: 'sync' },
);

function select(sceneId: string, selected: boolean): void {
  if (selected) {
    selectedIds.value.add(sceneId);
  } else {
    selectedIds.value.delete(sceneId);
  }
}

function request(scenes: CatalogScene[]): void {
  requestedScenes.value = scenes.map(({ id, title, imageUrl }) => ({ id, title, imageUrl }));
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
  (change) => change && markRequested(change.sceneId),
);
</script>

<template>
  <FeedView :feed="feed" :loading-text="loadingText" :loading-more-text="loadingMoreText">
    <template #empty><slot name="empty"></slot></template>

    <SceneSelectionBar
      :count="selected.length"
      @request="request(selected)"
      @clear="selectedIds.clear()"
    />

    <slot
      name="list"
      :items="items"
      :loading="loading"
      :is-requestable="isRequestable"
      :is-selected="isSelected"
      :select="select"
      :request="(item: CatalogScene) => request([item])"
    >
      <section class="grid" :class="{ 'is-loading': loading }" :style="gridStyle">
        <SceneCard
          v-for="item in items"
          :key="item.id"
          :item="item"
          :requestable="isRequestable(item)"
          :selectable="isRequestable(item)"
          :selected="isSelected(item)"
          :link="{ sceneId: item.id }"
          studio-filter-page="scenes"
          @request="requestedScenes = [$event]"
          @update:selected="select(item.id, $event)"
        />
      </section>
    </slot>
    <slot name="footer"></slot>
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

.is-loading {
  opacity: 0.6;
}

@media (max-width: 560px) {
  .grid {
    grid-template-columns: 1fr;
    gap: 0.65rem;
  }
}
</style>
