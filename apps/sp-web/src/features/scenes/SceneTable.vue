<script setup lang="ts">
import type { DiscoverItem, SortDirection } from '../../core/api/discover.types';
import ListTable from '../../shared/list-display/ListTable.vue';
import SortHeader from '../../shared/list-display/SortHeader.vue';
import SceneLink from '../../shared/scene-dialog/SceneLink.vue';
import SceneStatusBadge from '../../shared/scene-status/SceneStatusBadge.vue';
import StudioLink from '../../shared/studio-dialog/StudioLink.vue';

defineProps<{
  items: readonly DiscoverItem[];
  loading: boolean;
  sort: string;
  direction: SortDirection;
  isRequestable: (item: DiscoverItem) => boolean;
  isSelected: (item: DiscoverItem) => boolean;
}>();
const emit = defineEmits<{
  choose: [filter: 'sort' | 'dir', value: string];
  request: [item: DiscoverItem];
  select: [sceneId: string, selected: boolean];
}>();
</script>

<template>
  <ListTable class="scene-table" :loading="loading">
    <template #head>
      <tr>
        <th scope="col" class="select-column"><span class="visually-hidden">Select</span></th>
        <th scope="col" class="image-column">Image</th>
        <SortHeader
          value="TITLE"
          :sort="sort"
          :direction="direction"
          @choose="(filter, value) => emit('choose', filter, value)"
        >
          Title
        </SortHeader>
        <th scope="col">Studio</th>
        <SortHeader
          class="date-column"
          value="DATE"
          :sort="sort"
          :direction="direction"
          @choose="(filter, value) => emit('choose', filter, value)"
        >
          Release Date
        </SortHeader>
        <th scope="col">Status</th>
        <th scope="col" class="actions-column">Actions</th>
      </tr>
    </template>

    <tr v-for="item in items" :key="item.id">
      <td class="select-column">
        <label v-if="isRequestable(item)" class="row-select">
          <input
            type="checkbox"
            :checked="isSelected(item)"
            :aria-label="`Select ${item.title}`"
            @change="emit('select', item.id, ($event.target as HTMLInputElement).checked)"
          />
        </label>
      </td>
      <td class="image-column">
        <img
          v-if="item.cardImageUrl ?? item.imageUrl"
          class="table-image"
          :src="(item.cardImageUrl ?? item.imageUrl)!"
          alt=""
          loading="lazy"
        />
        <div v-else class="table-image" aria-hidden="true"></div>
      </td>
      <td class="title-column">
        <SceneLink class="table-name" :scene-id="item.id">{{ item.title }}</SceneLink>
      </td>
      <td>
        <StudioLink v-if="item.studioId" class="table-link" :studio-id="item.studioId">{{
          item.studio ?? 'Studio'
        }}</StudioLink>
        <template v-else>{{ item.studio ?? '—' }}</template>
      </td>
      <td class="date-column">
        <time v-if="item.releaseDate" :datetime="item.releaseDate">{{ item.releaseDate }}</time>
        <template v-else>—</template>
      </td>
      <td><SceneStatusBadge :status="item.status" /></td>
      <td class="actions-column">
        <div class="table-actions">
          <SceneLink
            class="table-action"
            :scene-id="item.id"
            :aria-label="`View scene ${item.title}`"
            title="View scene"
          >
            <i class="pi pi-eye" aria-hidden="true"></i>
          </SceneLink>
          <button
            v-if="isRequestable(item)"
            type="button"
            class="request-cta"
            :aria-label="`Request ${item.title}`"
            @click="emit('request', item)"
          >
            Request
          </button>
        </div>
      </td>
    </tr>
  </ListTable>
</template>

<style scoped lang="scss">
@use '../../shared/seerr' as seerr;

.scene-table .select-column {
  width: 2.5rem;
  padding-right: 0;
}

.visually-hidden {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}

// Reaches around the box, so that it is easy to hit.
.row-select {
  display: grid;
  width: fit-content;
  margin: -0.55rem;
  padding: 0.55rem;
  cursor: pointer;
}

.row-select input {
  width: 1.25rem;
  height: 1.25rem;
  margin: 0;
  accent-color: var(--indigo-500);
  cursor: pointer;
}

.row-select input:focus-visible {
  outline: 2px solid var(--focus-ring);
  outline-offset: 2px;
}

.image-column {
  width: 7rem;
}

.table-image {
  display: block;
  width: 5rem;
  aspect-ratio: 16 / 10;
  object-fit: cover;
  border-radius: 4px;
  background: var(--surface-elevated);
}

.title-column {
  min-width: 12rem;
}

.date-column {
  white-space: nowrap;
}

.request-cta {
  @include seerr.button;
  @include seerr.small;
  @include seerr.primary;
}
</style>
