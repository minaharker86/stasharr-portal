<script setup lang="ts">
import SelectButton from 'primevue/selectbutton';
import type { ListDisplayMode } from '../../core/preferences/list-display.store';
import type { Option } from '../filters/scene-options';

/** Needs an `aria-label` or `aria-labelledby`. */
const mode = defineModel<ListDisplayMode>({ required: true });

const OPTIONS: Option<ListDisplayMode>[] = [
  { value: 'infinite', label: 'Scroll' },
  { value: 'grid', label: 'Grid' },
  { value: 'table', label: 'Table' },
];
</script>

<template>
  <SelectButton
    v-model="mode"
    class="display-toggle"
    :options="OPTIONS"
    option-label="label"
    option-value="value"
    :allow-empty="false"
  />
</template>

<style scoped lang="scss">
.display-toggle {
  --p-togglebutton-background: var(--surface-elevated);
  --p-togglebutton-border-color: var(--border-strong);
  --p-togglebutton-color: var(--text-muted);
  --p-togglebutton-hover-background: var(--surface-elevated);
  --p-togglebutton-hover-color: var(--text-primary);
  --p-togglebutton-checked-background: var(--surface-elevated);
  --p-togglebutton-checked-border-color: var(--border-strong);
  --p-togglebutton-checked-color: var(--button-primary-text);
  --p-togglebutton-content-checked-background: var(--button-primary-bg);
}

.display-toggle :deep(.p-togglebutton) {
  height: 2.5rem;
  font-size: 0.85rem;
}
</style>
