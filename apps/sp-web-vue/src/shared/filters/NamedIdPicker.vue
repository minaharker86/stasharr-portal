<script setup lang="ts">
import MultiSelect from 'primevue/multiselect';
import { computed } from 'vue';
import type { NamedId } from '../route-query';
import { useRemoteSearch } from '../use-remote-search';
import { pickNamedIds, searchMessage } from './named-id-search';

/** Selects items, such as tags, that are looked up in the API by name. */
const { search, subject } = defineProps<{
  search: (term: string, signal: AbortSignal) => Promise<NamedId[]>;
  /** What the items are, in the plural and without a capital. */
  subject: string;
}>();
const selected = defineModel<NamedId[]>({ required: true });

const lookup = useRemoteSearch((term, signal) => search(term, signal));
const options = computed(() => {
  const found = new Map(lookup.results.value.map(({ id, name }) => [id, { id, name }]));
  const chosen = selected.value.map((item) => found.get(item.id) ?? item);
  return [...new Map([...chosen, ...found.values()].map((item) => [item.id, item])).values()];
});
const message = computed(() => searchMessage(lookup, subject));
</script>

<template>
  <MultiSelect
    :model-value="selected.map(({ id }) => id)"
    filter
    reset-filter-on-hide
    :loading="lookup.loading.value"
    :options="options"
    option-label="name"
    option-value="id"
    :show-toggle-all="false"
    display="chip"
    :empty-message="message"
    :empty-filter-message="message"
    overlay-class="app-overlay-panel"
    scroll-height="16rem"
    @update:model-value="selected = pickNamedIds($event, options)"
    @filter="lookup.setTerm($event.value)"
    @hide="lookup.setTerm('')"
  />
</template>
