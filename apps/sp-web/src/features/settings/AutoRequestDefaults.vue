<script setup lang="ts">
import Button from 'primevue/button';
import Message from 'primevue/message';
import Select from 'primevue/select';
import { computed, reactive, ref, watch } from 'vue';
import { getAutoRequestDefaults, updateAutoRequestDefaults } from '../../core/api/auto-request.api';
import { apiErrorMessage } from '../../core/api/http';
import { useNotifications } from '../../core/notifications/use-notifications';
import LoadError from '../../shared/feed/LoadError.vue';
import { useResource } from '../../shared/use-resource';

/** What the automatic requests of all studios use. */
const notifications = useNotifications();
const { data, loading, error, reload } = useResource(
  getAutoRequestDefaults,
  'Failed to load the options from Whisparr.',
);

const form = reactive({
  rootFolderPath: null as string | null,
  qualityProfileId: null as number | null,
});
const saving = ref(false);
const showErrors = ref(false);
const saveError = ref<string | null>(null);

const rootFolders = computed(() =>
  (data.value?.rootFolders ?? []).map(({ path, accessible }) => ({
    label: accessible ? path : `${path} (Unavailable)`,
    value: path,
    disabled: !accessible,
  })),
);

watch(data, (loaded) => {
  if (!loaded) {
    return;
  }
  // Whisparr may no longer have what was chosen before.
  const { defaults } = loaded;
  form.rootFolderPath =
    loaded.rootFolders.find(({ path }) => path === defaults?.rootFolderPath)?.path ?? null;
  form.qualityProfileId =
    loaded.qualityProfiles.find(({ id }) => id === defaults?.qualityProfileId)?.id ?? null;
});

async function save(): Promise<void> {
  showErrors.value = true;
  const { rootFolderPath, qualityProfileId } = form;
  if (saving.value || !rootFolderPath || !qualityProfileId) {
    return;
  }
  saving.value = true;
  saveError.value = null;
  try {
    data.value = await updateAutoRequestDefaults({ rootFolderPath, qualityProfileId });
    showErrors.value = false;
    notifications.success('Automatic request settings saved.');
  } catch (failure) {
    saveError.value = apiErrorMessage(failure, 'Failed to save the automatic request settings.');
  }
  saving.value = false;
}
</script>

<template>
  <section class="auto-request-defaults app-section-panel app-control-shell">
    <h3>Automatic requests</h3>
    <p class="app-control-note">
      Used for studios whose new releases are requested automatically. Turn that on from the page of
      a studio.
    </p>

    <LoadError v-if="error" :message="error" @retry="reload" />
    <p v-else-if="loading">Loading options from Whisparr...</p>
    <form v-else novalidate @submit.prevent="save">
      <div class="app-control-field">
        <span id="auto-request-root-label" class="app-control-label">Root Folder</span>
        <Select
          v-model="form.rootFolderPath"
          aria-labelledby="auto-request-root-label"
          :options="rootFolders"
          option-label="label"
          option-value="value"
          option-disabled="disabled"
          placeholder="Select a root folder"
          overlay-class="app-overlay-panel"
        />
        <Message v-if="showErrors && !form.rootFolderPath" severity="error">
          Select a root folder.
        </Message>
      </div>

      <div class="app-control-field">
        <span id="auto-request-quality-label" class="app-control-label">Quality Profile</span>
        <Select
          v-model="form.qualityProfileId"
          aria-labelledby="auto-request-quality-label"
          :options="data?.qualityProfiles ?? []"
          option-label="name"
          option-value="id"
          placeholder="Select a quality profile"
          overlay-class="app-overlay-panel"
        />
        <Message v-if="showErrors && !form.qualityProfileId" severity="error">
          Select a quality profile.
        </Message>
      </div>

      <Message v-if="saveError" severity="error">{{ saveError }}</Message>
      <div><Button type="submit" :disabled="saving" :label="saving ? 'Saving...' : 'Save'" /></div>
    </form>
  </section>
</template>

<style scoped lang="scss">
h3,
p {
  margin: 0;
}

form {
  display: grid;
  gap: 0.75rem;
}
</style>
