<script setup lang="ts">
/** The look of a list as a table. The slots contain rows. */
defineProps<{ loading: boolean }>();
</script>

<template>
  <div class="list-table" :class="{ 'is-loading': loading }">
    <table>
      <thead>
        <slot name="head"></slot>
      </thead>
      <tbody>
        <slot></slot>
      </tbody>
    </table>
  </div>
</template>

<style scoped lang="scss">
@use '../seerr' as seerr;

.list-table {
  margin-top: 0.9rem;
  border: 1px solid var(--border-subtle);
  border-radius: var(--radius-panel);
  overflow-x: auto;
}

.is-loading {
  opacity: 0.6;
}

table {
  width: 100%;
  border-collapse: collapse;
}

.list-table :deep(th),
.list-table :deep(td) {
  padding: 0.75rem 1rem;
  border-bottom: 1px solid var(--border-subtle);
  text-align: left;
}

.list-table :deep(th) {
  background: var(--table-head-background);
  font-weight: 600;
  color: var(--table-head-text);
  font-size: 0.75rem;
  letter-spacing: 0.05em;
  text-transform: uppercase;
}

.list-table :deep(tbody tr) {
  background: var(--surface-1);
}

.list-table :deep(tbody tr:hover) {
  background: var(--surface-2);
}

.list-table :deep(.number-column) {
  width: 6.5rem;
  text-align: right;
  font-variant-numeric: tabular-nums;
}

.list-table :deep(.actions-column) {
  width: 6.5rem;
}

.list-table :deep(.table-name),
.list-table :deep(.table-link) {
  color: var(--text-primary);
  text-decoration: none;
}

.list-table :deep(.table-name) {
  font-weight: 700;
}

.list-table :deep(.table-name:hover),
.list-table :deep(.table-link:hover) {
  text-decoration: underline;
}

.list-table :deep(.table-actions) {
  display: flex;
  gap: 0.35rem;
}

.list-table :deep(.table-action) {
  @include seerr.button;
  width: 2rem;
  height: 2rem;
  padding: 0;
}

.list-table :deep(.table-action.is-favorite) {
  color: var(--warning-color);
}

.list-table :deep(.table-action:disabled) {
  opacity: 0.75;
  cursor: wait;
}

.list-table :deep(.table-name:focus-visible),
.list-table :deep(.table-link:focus-visible),
.list-table :deep(.table-action:focus-visible) {
  outline: 2px solid var(--focus-ring);
  outline-offset: 2px;
}
</style>
