<script setup lang="ts">
import { computed } from 'vue';
import type { SortDirection } from '../../core/api/discover.types';

const { direction } = defineProps<{ direction: SortDirection }>();
const emit = defineEmits<{ change: [direction: SortDirection] }>();

const isAscending = computed(() => direction === 'ASC');
const label = computed(() =>
  isAscending.value
    ? 'Sort direction: ascending. Toggle to descending.'
    : 'Sort direction: descending. Toggle to ascending.',
);
</script>

<template>
  <button
    type="button"
    class="sort-direction-toggle"
    :aria-label="label"
    :title="label"
    @click="emit('change', isAscending ? 'DESC' : 'ASC')"
  >
    <i
      :class="isAscending ? 'pi pi-sort-amount-up-alt' : 'pi pi-sort-amount-down-alt'"
      aria-hidden="true"
    ></i>
  </button>
</template>

<style scoped lang="scss">
.sort-direction-toggle {
  --size: var(--app-control-height, 2.5rem);
  width: var(--size);
  min-width: var(--size);
  height: var(--size);
  border-radius: var(--radius-control);
  border: 1px solid var(--border-strong);
  background: var(--surface-elevated);
  color: var(--text-primary);
  display: grid;
  place-items: center;
  cursor: pointer;
}

.sort-direction-toggle i {
  font-size: 1rem;
}

.sort-direction-toggle:focus-visible {
  outline: 2px solid var(--focus-ring);
  outline-offset: 2px;
}
</style>
