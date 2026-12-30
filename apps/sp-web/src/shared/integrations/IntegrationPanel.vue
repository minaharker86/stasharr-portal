<script setup lang="ts">
import Button from 'primevue/button';
import InputText from 'primevue/inputtext';
import Message from 'primevue/message';
import ToggleSwitch from 'primevue/toggleswitch';
import { computed, ref } from 'vue';
import {
  integrationLabel,
  integrationReadinessState,
  isCatalogProviderType,
  type IntegrationResponse,
  type IntegrationType,
} from '../../core/api/integrations.types';
import { formatDateTime } from '../format-date-time';
import type { PanelCopy } from './integration-copy';
import ReadinessBadge from './ReadinessBadge.vue';
import type { ActionMessage, IntegrationAction, IntegrationForm } from './use-integrations';

/** The state and the settings of one integration. */
const { type, integration, form, disabled } = defineProps<{
  type: IntegrationType;
  integration?: IntegrationResponse;
  /** Changed in place while someone types. */
  form: IntegrationForm;
  copy: PanelCopy;
  /** What is running for this integration. */
  action: IntegrationAction | null;
  /** Set while anything runs, also for another integration. */
  disabled: boolean;
  message?: Readonly<ActionMessage>;
}>();
const emit = defineEmits<{ save: []; saveAndTest: [] }>();

const showErrors = ref(false);
const baseUrlError = computed(() => {
  const url = form.baseUrl.trim();
  if (!url) {
    return 'Enter the base URL.';
  }
  return /^https?:\/\/\S+$/i.test(url) && URL.canParse(url)
    ? null
    : 'Enter a full URL, such as http://localhost:9999.';
});

function submit(action: 'save' | 'saveAndTest'): void {
  if (disabled) {
    return;
  }
  showErrors.value = true;
  if (baseUrlError.value) {
    return;
  }
  showErrors.value = false;
  if (action === 'save') {
    emit('save');
  } else {
    emit('saveAndTest');
  }
}
</script>

<template>
  <article class="integration-panel">
    <div class="card-head">
      <div>
        <p class="eyebrow">{{ copy.section }}</p>
        <h2>{{ integrationLabel(type) }}</h2>
      </div>
      <ReadinessBadge :state="integrationReadinessState(integration)" />
    </div>

    <p class="card-summary">{{ copy.summary }}</p>
    <p v-if="copy.help" class="meta">{{ copy.help }}</p>

    <div class="health-meta">
      <p>Last healthy test: {{ formatDateTime(integration?.lastHealthyAt, 'Never') }}</p>
      <p>Last failed test: {{ formatDateTime(integration?.lastErrorAt, 'None') }}</p>
    </div>

    <Message v-if="integration?.lastErrorMessage" severity="error">
      {{ integration.lastErrorMessage }}
    </Message>

    <form novalidate @submit.prevent="submit('saveAndTest')">
      <div class="fields">
        <label>
          Name
          <InputText v-model="form.name" type="text" autocomplete="off" />
        </label>

        <label>
          Base URL
          <InputText
            v-model="form.baseUrl"
            type="text"
            autocomplete="off"
            placeholder="http://localhost:9999"
            :invalid="showErrors && !!baseUrlError"
          />
        </label>
        <Message v-if="showErrors && baseUrlError" severity="error">{{ baseUrlError }}</Message>

        <label>
          API Key
          <InputText
            v-model="form.apiKey"
            type="password"
            autocomplete="off"
            placeholder="Enter to update key"
          />
        </label>
        <Message v-if="integration?.hasApiKey" severity="info">
          API key already stored. Leave blank to keep it, unless you change to a different server.
        </Message>

        <label v-if="!isCatalogProviderType(type)" class="toggle-row">
          <ToggleSwitch v-model="form.enabled" />
          <span>Enabled</span>
        </label>
      </div>

      <div class="actions">
        <Button
          type="submit"
          :disabled="disabled"
          :label="action === 'saveAndTest' ? 'Saving & testing...' : 'Save & Test'"
        />
        <Button
          type="button"
          text
          :disabled="disabled"
          :label="action === 'save' ? 'Saving...' : 'Save only'"
          @click="submit('save')"
        />
        <slot name="actions"></slot>
      </div>

      <p class="action-hint">{{ copy.hint }}</p>
      <Message v-if="message" :severity="message.severity">{{ message.text }}</Message>
    </form>

    <slot name="footer"></slot>
  </article>
</template>

<style scoped lang="scss">
.integration-panel {
  border: 1px solid var(--surface-panel-border);
  border-radius: var(--radius-panel);
  padding: 1rem;
  background: var(--surface-panel-background);
  box-shadow: var(--surface-panel-shadow);
  display: grid;
  gap: 0.8rem;
}

h2,
p {
  margin: 0;
}

.card-head,
.actions {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 0.75rem;
}

.eyebrow {
  font-size: 0.72rem;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--text-muted);
}

.card-summary {
  font-size: 0.98rem;
}

.meta,
.health-meta,
.action-hint {
  color: var(--text-muted);
}

.health-meta {
  display: grid;
  gap: 0.32rem;
}

form {
  display: grid;
  gap: 0.75rem;
}

.fields {
  display: grid;
  gap: 0.65rem;
}

label {
  display: grid;
  gap: 0.26rem;
  font-size: 0.875rem;
  color: var(--text-muted);
  font-weight: 700;
}

label :deep(.p-inputtext) {
  border-radius: var(--radius-control);
  border: 1px solid var(--border-strong);
  background: var(--surface-elevated);
  color: var(--text-primary);
  padding: 0.5rem 0.62rem;
  width: 100%;
  box-sizing: border-box;
}

label :deep(.p-inputtext.p-invalid) {
  border-color: var(--danger);
}

.toggle-row {
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
}

.actions {
  justify-content: flex-start;
  flex-wrap: wrap;
}

@media (max-width: 640px) {
  .card-head {
    flex-direction: column;
  }
}
</style>
