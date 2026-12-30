<script setup lang="ts">
import { computed } from 'vue';
import type { SortDirection } from '../../core/api/discover.types';

/** A column header that sorts the list, or turns the order around when it already does. */
const { value, sort, direction } = defineProps<{
  /** How this column sorts. */
  value: string;
  /** How the list is sorted now. */
  sort: string;
  direction: SortDirection;
}>();
const emit = defineEmits<{ choose: [filter: 'sort' | 'dir', value: string] }>();

const order = computed(() => {
  if (sort !== value) {
    return { aria: 'none', icon: 'pi pi-sort-alt' } as const;
  }
  return direction === 'ASC'
    ? ({ aria: 'ascending', icon: 'pi pi-sort-amount-up-alt' } as const)
    : ({ aria: 'descending', icon: 'pi pi-sort-amount-down-alt' } as const);
});

function choose(): void {
  if (sort === value) {
    emit('choose', 'dir', direction === 'ASC' ? 'DESC' : 'ASC');
  } else {
    emit('choose', 'sort', value);
  }
}
</script>

<template>
  <th scope="col" :aria-sort="order.aria">
    <button type="button" class="sort-button" @click="choose">
      <slot></slot> <i :class="order.icon" aria-hidden="true"></i>
    </button>
  </th>
</template>

<style scoped lang="scss">
.sort-button {
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  padding: 0;
  border: 0;
  background: none;
  color: inherit;
  font: inherit;
  letter-spacing: inherit;
  text-transform: inherit;
  white-space: nowrap;
  cursor: pointer;
}

.sort-button:focus-visible {
  outline: 2px solid var(--focus-ring);
  outline-offset: 2px;
}
</style>
