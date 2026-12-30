<script setup lang="ts" generic="Sort extends string">
import Select from 'primevue/select';
import ToggleSwitch from 'primevue/toggleswitch';
import { useId } from 'vue';
import type { SortDirection } from '../../core/api/discover.types';
import type { Option } from './scene-options';
import SortDirectionButton from './SortDirectionButton.vue';

/** The filters that the lists of performers and studios have in common. */
const { subject } = defineProps<{
  /** What the list contains, in the singular and with a capital. */
  subject: string;
  sortOptions: Option<Sort>[];
}>();
const name = defineModel<string>('name', { required: true });
const sort = defineModel<Sort>('sort', { required: true });
const direction = defineModel<SortDirection>('direction', { required: true });
const favoritesOnly = defineModel<boolean>('favoritesOnly', { required: true });

const id = useId();
</script>

<template>
  <section class="controls-shell" :aria-label="`${subject}s controls`">
    <div class="controls-row">
      <label class="control-field">
        <span class="control-label">Filter {{ subject }} Name</span>
        <input
          v-model="name"
          class="name-input"
          type="text"
          :placeholder="`Search ${subject.toLowerCase()} name`"
        />
      </label>

      <slot name="after-name"></slot>

      <div class="control-field">
        <span :id="`${id}-sort`" class="control-label">Sort By</span>
        <div class="sort-with-direction">
          <Select
            v-model="sort"
            :aria-labelledby="`${id}-sort`"
            :options="sortOptions"
            option-label="label"
            option-value="value"
            overlay-class="app-overlay-panel"
          />
          <SortDirectionButton :direction="direction" @change="direction = $event" />
        </div>
      </div>

      <slot name="after-sort"></slot>

      <!-- With more toggles than this one, they share a row below the other controls. -->
      <div class="control-field" :class="{ 'toggles-row': $slots.toggles }">
        <span v-if="!$slots.toggles" class="control-label">Favorites Only</span>
        <div class="toggles">
          <div class="toggle">
            <ToggleSwitch v-model="favoritesOnly" :input-id="`${id}-favorites`" />
            <label :for="`${id}-favorites`">Show favorites only</label>
          </div>
          <slot name="toggles"></slot>
        </div>
      </div>

      <slot></slot>
    </div>
  </section>
</template>

<style scoped lang="scss">
.controls-shell {
  margin-top: 0.9rem;
  padding: 0.75rem;
  border-radius: var(--radius-panel);
  border: 1px solid var(--border-subtle);
  background: var(--surface-1);
}

.controls-row {
  display: grid;
  grid-template-columns: var(--directory-controls-columns);
  gap: 0.6rem;
  align-items: start;
}

.control-field,
.controls-row :slotted(.control-field) {
  display: grid;
  gap: 0.26rem;
  min-width: 0;
}

.control-label,
.controls-row :slotted(.control-field) > .control-label {
  font-size: 0.875rem;
  color: var(--text-muted);
  font-weight: 700;
}

.controls-shell :deep(.p-select),
.name-input {
  width: 100%;
  height: 2.5rem;
  box-sizing: border-box;
  border-radius: var(--radius-control);
  border: 1px solid var(--border-strong);
  background: var(--surface-elevated);
  color: var(--text-primary);
  font-size: 0.85rem;
}

.name-input {
  font-family: inherit;
  padding: 0 0.55rem;
}

.controls-shell :deep(.p-select-label) {
  display: flex;
  align-items: center;
  min-height: calc(2.5rem - 2px);
  padding: 0 0.55rem;
}

.controls-shell :deep(.p-select-dropdown) {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 2rem;
}

.controls-shell :deep(.p-select.p-focus),
.name-input:focus {
  outline: none;
  border-color: var(--focus-ring);
  box-shadow: 0 0 0 1px color-mix(in srgb, var(--focus-ring) 44%, transparent);
}

.toggles-row {
  grid-column: 1 / -1;
  margin-top: 0.15rem;
  padding-top: 0.75rem;
  border-top: 1px solid var(--border-subtle);
}

.toggles {
  display: flex;
  flex-wrap: wrap;
  gap: 0.6rem 1.5rem;
}

.toggle,
.toggles :slotted(.toggle) {
  display: inline-flex;
  align-items: center;
  gap: 0.45rem;
  font-size: 0.84rem;
  color: var(--text-primary);
}

.toggle label,
.toggles :slotted(.toggle) label {
  cursor: pointer;
}

.sort-with-direction {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 0.35rem;
  align-items: center;
  min-width: 0;
}

@media (max-width: 980px) {
  .controls-row {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 600px) {
  .controls-row {
    grid-template-columns: 1fr;
  }
}
</style>
