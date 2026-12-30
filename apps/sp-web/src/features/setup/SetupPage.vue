<script setup lang="ts">
import Button from 'primevue/button';
import { computed, ref } from 'vue';
import { useRoute } from 'vue-router';
import { integrationLabel, type CatalogProviderType } from '../../core/api/integrations.types';
import BlockingLoader from '../../shared/feed/BlockingLoader.vue';
import LoadError from '../../shared/feed/LoadError.vue';
import { panelCopy, readinessChecklist } from '../../shared/integrations/integration-copy';
import IntegrationPanel from '../../shared/integrations/IntegrationPanel.vue';
import ReadinessOverview from '../../shared/integrations/ReadinessOverview.vue';
import { useIntegrations } from '../../shared/integrations/use-integrations';
import { initialIndexingGuidance, setupCompleteSummary } from '../../shared/readiness/readiness';

const cameFromBootstrap = useRoute().query.from === 'bootstrap';
const { status, integrations, forms, running, messages, load, save, saveAndTest, reset } =
  useIntegrations();

const loadError = ref<string | null>(null);
async function loadPage(): Promise<void> {
  loadError.value = null;
  try {
    await load();
  } catch {
    loadError.value = 'Failed to load setup data from the API.';
  }
}
void loadPage();

const provider = computed(() => status.value?.catalogProvider ?? null);
const providerLabel = computed(() => provider.value && integrationLabel(provider.value));
const checklist = computed(() =>
  status.value ? readinessChecklist('setup', status.value, integrations.value) : [],
);
const catalogTypes = computed<CatalogProviderType[]>(() =>
  provider.value ? [provider.value] : ['STASHDB', 'FANSDB'],
);
const cardGroups = computed(() => [catalogTypes.value, ['STASH', 'WHISPARR'] as const]);

const nextStep = computed(() => {
  if (!status.value || status.value.setupComplete) {
    return 'Every required service has passed readiness checks.';
  }
  const { required } = status.value;
  if (!provider.value) {
    return 'Next step: choose a catalog provider and run Save & Test.';
  }
  if (!required.catalog) {
    return integrations.value[provider.value]?.status === 'ERROR'
      ? `Next step: repair ${providerLabel.value} and run Save & Test again. Reset catalog setup only if you need a different provider.`
      : `Next step: finish ${providerLabel.value} with Save & Test.`;
  }
  return `Next step: Save & Test ${required.stash ? 'Whisparr' : 'Stash'}.`;
});

const summary = computed(() => {
  if (status.value?.setupComplete) {
    return `This Stasharr instance uses ${providerLabel.value ?? 'its catalog provider'} with Stash and Whisparr ready.`;
  }
  if (!provider.value) {
    return 'Choose the catalog provider for this Stasharr instance, then continue through the remaining required services.';
  }
  return status.value?.required.catalog
    ? `${providerLabel.value} is locked in as the catalog provider. Finish the remaining required services to complete setup.`
    : `Catalog remains locked to ${providerLabel.value} until it is healthy. Repair it below, or reset catalog setup only if you need a different provider.`;
});
</script>

<template>
  <main class="setup-page">
    <header>
      <h1>Stasharr Setup</h1>
      <p>
        Finish the required integrations in order, keep the chosen catalog provider locked, and
        repair failures without guessing what is still blocking setup.
      </p>
    </header>

    <LoadError v-if="loadError" :message="loadError" @retry="loadPage" />
    <BlockingLoader v-else-if="!status">Loading setup status...</BlockingLoader>
    <template v-else>
      <section
        v-if="cameFromBootstrap && !status.setupComplete"
        class="handoff-panel app-page-alert"
        data-testid="setup-bootstrap-handoff"
        role="status"
      >
        <div class="app-page-alert__copy">
          <p class="eyebrow">Admin account ready</p>
          <h2>Connect the required integrations next</h2>
          <p class="handoff-text">
            Setup locks in one catalog provider, then verifies Stash and Whisparr so the app can
            open with working discovery, local library, and acquisition status.
          </p>
        </div>
      </section>

      <ReadinessOverview
        class="overview"
        eyebrow="Readiness checklist"
        :lead="nextStep"
        :items="checklist"
      >
        <p class="overview-summary">{{ summary }}</p>
      </ReadinessOverview>

      <section
        v-if="status.setupComplete"
        class="setup-complete-panel app-state-block"
        data-testid="setup-complete-panel"
        role="status"
      >
        <p class="eyebrow">Setup complete</p>
        <h2>Stasharr is ready to open</h2>
        <p class="app-state-copy">
          {{ setupCompleteSummary(providerLabel ?? 'The catalog provider') }}
        </p>
        <p class="app-state-copy">{{ initialIndexingGuidance() }}</p>

        <div class="app-action-row">
          <RouterLink class="action-link is-primary" to="/home">Go to Home</RouterLink>
          <RouterLink class="action-link" to="/settings/indexing">
            Open indexing settings
          </RouterLink>
          <RouterLink class="action-link" to="/scenes">Browse Scenes</RouterLink>
        </div>
      </section>

      <template v-else>
        <section v-for="(types, index) in cardGroups" :key="index" class="cards">
          <div v-for="type in types" :key="type" class="card">
            <IntegrationPanel
              :type="type"
              :integration="integrations[type]"
              :form="forms[type]"
              :copy="panelCopy('setup', type, integrations, type === provider)"
              :action="running?.type === type ? running.action : null"
              :disabled="!!running"
              :message="messages[type]"
              @save="save(type)"
              @save-and-test="saveAndTest(type)"
            >
              <template v-if="type === provider" #actions>
                <Button
                  type="button"
                  text
                  :disabled="!!running"
                  :label="running?.action === 'reset' ? 'Resetting...' : 'Reset catalog setup'"
                  @click="reset(type)"
                />
              </template>
            </IntegrationPanel>
          </div>
        </section>
      </template>
    </template>
  </main>
</template>

<style scoped lang="scss">
.setup-page {
  box-sizing: border-box;
  max-width: 960px;
  min-height: 100dvh;
  margin: 0 auto;
  padding: 1.5rem;
  color: var(--text-primary);
}

h1,
h2,
p {
  margin: 0;
}

header p {
  margin-top: 0.5rem;
  max-width: 56rem;
}

.eyebrow {
  text-transform: uppercase;
  letter-spacing: 0.08em;
  font-size: 0.72rem;
  color: var(--text-muted);
}

.handoff-panel,
.overview,
.setup-complete-panel,
.cards {
  margin-top: 1rem;
}

.handoff-panel {
  --app-alert-radius: 8px;
}

.handoff-text {
  color: var(--text-muted);
  max-width: 68ch;
}

.overview-summary {
  margin: 0.9rem 0 1rem;
  color: var(--text-muted);
}

.setup-complete-panel {
  --app-state-radius: 8px;
  --app-state-border: 1px solid var(--tone-success-border);
  --app-state-bg: var(--tone-success-background);
}

.action-link {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 2.35rem;
  padding: 0.45rem 0.78rem;
  border-radius: 6px;
  border: 1px solid var(--button-border);
  background: var(--button-bg);
  color: var(--button-text);
  font-size: 0.85rem;
  font-weight: 700;
  text-decoration: none;
}

.action-link.is-primary {
  border-color: var(--tone-success-border);
  background: color-mix(in srgb, var(--success-bg) 82%, var(--surface-elevated));
  color: var(--tone-success-text);
}

.action-link:focus-visible {
  outline: 2px solid var(--focus-ring);
  outline-offset: 2px;
}

.cards {
  display: grid;
  gap: 1rem;
  grid-template-columns: repeat(auto-fit, minmax(280px, 1fr));
  align-items: start;
}

.card {
  border: 1px solid var(--border-subtle);
  border-radius: 14px;
  padding: 1rem;
  background: var(--surface-1);
}

.setup-page :deep(.p-button) {
  padding: 0.45rem 0.75rem;
  border-radius: 6px;
  border: 1px solid var(--button-border);
  background: var(--button-bg);
  color: var(--button-text);
}

@media (max-width: 640px) {
  .setup-page {
    padding: 1rem;
  }
}
</style>
