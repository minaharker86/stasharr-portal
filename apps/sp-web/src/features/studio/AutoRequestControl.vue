<script setup lang="ts">
import Message from 'primevue/message';
import ToggleSwitch from 'primevue/toggleswitch';
import { computed, ref, watch } from 'vue';
import { getStudioAutoRequest, updateStudioAutoRequest } from '../../core/api/auto-request.api';
import { AUTO_REQUEST_MAX_PER_DAY } from '../../core/api/auto-request.types';
import { apiErrorMessage } from '../../core/api/http';
import LoadError from '../../shared/feed/LoadError.vue';
import { useStudioAutoRequestsStore } from '../../shared/studio-dialog/studio-auto-requests.store';
import { useResource } from '../../shared/use-resource';

/** Requests the new scenes of a studio automatically. Every change is saved right away. */
const { studioId } = defineProps<{ studioId: string }>();

const { data, error, reload } = useResource(
  (signal) => getStudioAutoRequest(studioId, signal),
  'Failed to load the automatic requests of this studio.',
);

const reported = useStudioAutoRequestsStore();

const enabled = ref(false);
/** Vue turns the text of a number field into a number, or an empty string. */
const maxPerDay = ref<number | string>('');
const saveError = ref<string | null>(null);
let saving = false;
let changed = false;

function showSaved(): void {
  if (data.value) {
    enabled.value = data.value.enabled;
    maxPerDay.value = data.value.maxPerDay;
  }
}
watch(data, () => {
  if (!saving) {
    showSaved();
  }
});

const validMax = computed(() => {
  const value = maxPerDay.value;
  return typeof value === 'number' &&
    Number.isInteger(value) &&
    value >= 1 &&
    value <= AUTO_REQUEST_MAX_PER_DAY
    ? value
    : null;
});

/** Sends one change at a time, so that the last one wins. */
async function save(): Promise<void> {
  changed = true;
  saveError.value = null;
  if (saving) {
    return;
  }
  saving = true;
  while (changed) {
    changed = false;
    try {
      data.value = await updateStudioAutoRequest(studioId, {
        enabled: enabled.value,
        // Turning it off must also work while the field is not valid.
        maxPerDay: validMax.value ?? data.value!.maxPerDay,
      });
      reported.report(studioId, data.value.enabled);
    } catch (failure) {
      if (!changed) {
        saveError.value = apiErrorMessage(failure, 'Failed to save the automatic requests.');
        showSaved();
      }
    }
  }
  saving = false;
}

function toggle(value: boolean): void {
  enabled.value = value;
  if (validMax.value === null) {
    maxPerDay.value = data.value!.maxPerDay;
  }
  void save();
}

function saveMax(): void {
  if (validMax.value !== null && validMax.value !== data.value?.maxPerDay) {
    void save();
  }
}

const status = computed(() => {
  if (!data.value) {
    return '';
  }
  const { requestedToday, waiting, retrying, failed } = data.value;
  return [
    `${requestedToday} requested today`,
    `${waiting} waiting`,
    ...(retrying > 0 ? [`${retrying} not accepted by Whisparr yet`] : []),
    ...(failed > 0 ? [`${failed} given up after two weeks`] : []),
  ].join(', ');
});
</script>

<template>
  <div class="auto-request">
    <LoadError v-if="error" :message="error" @retry="reload" />
    <template v-else-if="data">
      <div class="auto-request-row">
        <div class="auto-request-toggle">
          <ToggleSwitch
            :input-id="`auto-request-${studioId}`"
            :aria-describedby="`auto-request-note-${studioId}`"
            :model-value="enabled"
            :disabled="!data.defaultsReady && !enabled"
            @update:model-value="toggle"
          />
          <label :for="`auto-request-${studioId}`">Request new releases automatically</label>
        </div>

        <label v-if="enabled" class="auto-request-max">
          <span class="app-control-label">Max per day</span>
          <input
            v-model="maxPerDay"
            class="app-control-input"
            type="number"
            inputmode="numeric"
            min="1"
            :max="AUTO_REQUEST_MAX_PER_DAY"
            step="1"
            :aria-invalid="validMax === null"
            @change="saveMax"
          />
        </label>
      </div>

      <Message v-if="enabled && validMax === null" severity="error">
        Enter a whole number from 1 to {{ AUTO_REQUEST_MAX_PER_DAY }}. The limit is still
        {{ data.maxPerDay }}.
      </Message>
      <Message v-if="saveError" severity="error">{{ saveError }}</Message>
      <Message v-if="!data.defaultsReady" :severity="enabled ? 'warn' : 'info'">
        {{ enabled ? 'Nothing is requested until you choose' : 'First choose' }} a root folder and
        quality profile for automatic requests in the
        <RouterLink to="/settings/integrations">integration settings</RouterLink>.
      </Message>
      <p :id="`auto-request-note-${studioId}`" class="app-control-note" role="status">
        <template v-if="enabled">{{ status }}. Extra scenes wait for the next day.</template>
        <template v-else>
          Requests scenes that are added to the catalog from now on, without child studios.
        </template>
      </p>
    </template>
  </div>
</template>

<style scoped lang="scss">
.auto-request {
  display: grid;
  gap: 0.5rem;
  padding-top: 0.65rem;
  border-top: 1px solid var(--border-subtle);
}

.auto-request:empty {
  display: none;
}

.auto-request-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem 1.5rem;
  min-height: var(--app-control-height);
}

.auto-request-toggle,
.auto-request-max {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.auto-request-max .app-control-input {
  width: 5rem;
}

p {
  margin: 0;
}
</style>
