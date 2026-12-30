<script setup lang="ts">
import Paginator from 'primevue/paginator';

/** Moves through a list with pages. It hides when there is only one. */
defineProps<{ rows: number; total: number }>();
/** The first page is 1. */
const page = defineModel<number>('page', { required: true });
</script>

<template>
  <Paginator
    class="list-paginator"
    :first="(page - 1) * rows"
    :rows="rows"
    :total-records="total"
    :always-show="false"
    template="CurrentPageReport FirstPageLink PrevPageLink PageLinks NextPageLink LastPageLink"
    current-page-report-template="{first}–{last} of {totalRecords}"
    @page="page = $event.page + 1"
  />
</template>

<style scoped lang="scss">
.list-paginator {
  --p-paginator-background: transparent;
  --p-paginator-color: var(--text-primary);
  --p-paginator-nav-button-color: var(--text-muted);
  --p-paginator-nav-button-hover-background: var(--surface-raised);
  --p-paginator-nav-button-hover-color: var(--text-primary);
  --p-paginator-nav-button-selected-background: var(--button-primary-bg);
  --p-paginator-nav-button-selected-color: var(--button-primary-text);
  --p-paginator-current-page-report-color: var(--text-muted);
  margin-top: 0.9rem;
}
</style>
