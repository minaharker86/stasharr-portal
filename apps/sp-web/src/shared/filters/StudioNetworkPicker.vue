<script setup lang="ts">
import MultiSelect from 'primevue/multiselect';
import { computed } from 'vue';
import { searchStudios } from '../../core/api/discover.api';
import type { NamedId } from '../route-query';
import { useRemoteSearch } from '../use-remote-search';
import { pickNamedIds, searchMessage } from './named-id-search';

/** Selects studios. The options are grouped by the network they belong to. */
const { search = searchStudios, subject = 'studios' } = defineProps<{
  /** Looks up studios of the catalog, unless another search is given. */
  search?: typeof searchStudios;
  /** What the studios are, in the plural and without a capital. */
  subject?: string;
}>();
const selected = defineModel<NamedId[]>({ required: true });

const lookup = useRemoteSearch((term, signal) => search(term, signal));
const groups = computed(() => {
  const networks: { label: string; items: NamedId[] }[] = lookup.results.value.map(
    ({ id, name, childStudios }) => ({
      label: name,
      items: [{ id, name: `${name} (Network)` }, ...childStudios],
    }),
  );
  const found = new Set(networks.flatMap(({ items }) => items.map(({ id }) => id)));
  const others = selected.value.filter(({ id }) => !found.has(id));
  return others.length > 0 ? [{ label: 'Selected', items: others }, ...networks] : networks;
});
const message = computed(() => searchMessage(lookup, subject));

function select(ids: string[]): void {
  const found = lookup.results.value.flatMap((network) => [network, ...network.childStudios]);
  selected.value = pickNamedIds(ids, [...selected.value, ...found]);
}
</script>

<template>
  <MultiSelect
    :model-value="selected.map(({ id }) => id)"
    filter
    filter-placeholder="Search studio networks"
    reset-filter-on-hide
    :loading="lookup.loading.value"
    :options="groups"
    option-group-label="label"
    option-group-children="items"
    option-label="name"
    option-value="id"
    :show-toggle-all="false"
    display="chip"
    :empty-message="message"
    :empty-filter-message="message"
    overlay-class="app-overlay-panel"
    placeholder="Choose studio networks or child studios"
    scroll-height="16rem"
    @update:model-value="select"
    @filter="lookup.setTerm($event.value)"
    @hide="lookup.setTerm('')"
  />
</template>
