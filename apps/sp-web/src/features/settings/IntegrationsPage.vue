<script setup lang="ts">
import Button from 'primevue/button';
import Message from 'primevue/message';
import { useConfirm } from 'primevue/useconfirm';
import { computed, ref } from 'vue';
import { useRouter } from 'vue-router';
import { getHealthStatus } from '../../core/api/health.api';
import {
  integrationLabel,
  integrationReadinessState,
  isCatalogProviderType,
  type IntegrationType,
} from '../../core/api/integrations.types';
import { useRuntimeHealthStore } from '../../core/api/runtime-health.store';
import BlockingLoader from '../../shared/feed/BlockingLoader.vue';
import LoadError from '../../shared/feed/LoadError.vue';
import { panelCopy, readinessChecklist } from '../../shared/integrations/integration-copy';
import IntegrationPanel from '../../shared/integrations/IntegrationPanel.vue';
import ReadinessOverview from '../../shared/integrations/ReadinessOverview.vue';
import { useIntegrations } from '../../shared/integrations/use-integrations';
import { useResource } from '../../shared/use-resource';
import AutoRequestDefaults from './AutoRequestDefaults.vue';

const router = useRouter();
const confirm = useConfirm();
const runtimeHealth = useRuntimeHealthStore();
const {
  status,
  integrations,
  forms,
  running,
  messages,
  load,
  refresh,
  save,
  saveAndTest,
  reset,
  resetAll,
} = useIntegrations({ onChanged: runtimeHealth.requestRefresh });

const loadError = ref<string | null>(null);
async function loadPage(): Promise<void> {
  loadError.value = null;
  try {
    await load();
  } catch {
    loadError.value = 'Failed to load settings data from the API.';
  }
}
void loadPage();

const {
  data: health,
  loading: refreshingHealth,
  error: healthError,
  reload: reloadHealth,
} = useResource(async (signal) => {
  // The first load of the integrations belongs to the page.
  const [next] = await Promise.all([getHealthStatus(signal), status.value ? refresh() : undefined]);
  return next;
}, 'Failed to refresh health data.');

const provider = computed(() => status.value?.catalogProvider ?? null);
const checklist = computed(() =>
  status.value ? readinessChecklist('settings', status.value, integrations.value) : [],
);
const types = computed<IntegrationType[]>(() => [
  'STASH',
  'WHISPARR',
  ...(provider.value ? [provider.value] : []),
]);

/** What is wrong with the first service that is not ready. */
const nextRepair = computed(() => {
  if (!status.value) {
    return null;
  }
  const { required } = status.value;
  if (!provider.value) {
    return 'Catalog provider still needs setup.';
  }

  const broken = !required.catalog
    ? provider.value
    : !required.stash
      ? 'STASH'
      : !required.whisparr
        ? 'WHISPARR'
        : null;
  if (!broken) {
    return null;
  }
  const problem = {
    NOT_SAVED: 'still needs connection details.',
    SAVED: 'still needs Save & Test.',
    TEST_FAILED: 'needs repair.',
    READY: 'is ready.',
  }[integrationReadinessState(integrations.value[broken])];
  return `${integrationLabel(broken)} ${problem}`;
});

const summary = computed(() => {
  if (!provider.value) {
    return 'Catalog provider: not chosen. Return to setup to lock StashDB or FansDB for this instance.';
  }
  const chosen = `Catalog provider: ${integrationLabel(provider.value)}.`;
  if (!status.value?.required.catalog) {
    return `${chosen} It stays locked to this instance even while unhealthy. Repair it here with Save & Test, or reset catalog setup only if you need to switch providers.`;
  }
  return nextRepair.value
    ? `${chosen} Use Save & Test below to repair any required service that is no longer ready.`
    : `${chosen} Use Save & Test after future changes to keep integrations healthy.`;
});

function resetCopy(type: IntegrationType) {
  const label = integrationLabel(type);
  return isCatalogProviderType(type)
    ? {
        title: 'Reset catalog setup',
        text: 'Clear the locked catalog provider choice for this instance and return to setup if you need a different provider.',
        button: 'Reset catalog setup',
        question: 'Reset Catalog Setup?',
        details: `Resetting ${label} clears this instance's catalog provider choice. Return to setup to choose StashDB or FansDB again.`,
        accept: 'Reset catalog setup',
      }
    : {
        title: `Reset ${label} integration`,
        text: 'Clear the saved configuration and readiness history for this integration.',
        button: `Reset ${label} Integration`,
        question: `Reset ${label} Integration?`,
        details: 'Reset this integration and clear saved configuration?',
        accept: 'Confirm reset',
      };
}

function ask(header: string, message: string, label: string, accept: () => void): void {
  confirm.require({
    group: 'app-destructive',
    header,
    message,
    icon: 'pi pi-exclamation-triangle',
    rejectProps: { label: 'Cancel', text: true },
    acceptProps: { label, severity: 'danger' },
    accept,
  });
}

function askReset(type: IntegrationType): void {
  const copy = resetCopy(type);
  ask(copy.question, copy.details, copy.accept, async () => {
    // Only setup lets someone choose a catalog provider.
    if ((await reset(type)) && isCatalogProviderType(type)) {
      await router.push('/setup');
    }
  });
}

function askResetAll(): void {
  ask(
    'Reset All Integrations?',
    'Resetting all integrations clears Stash, Whisparr, and the catalog provider choice for this instance.',
    'Confirm reset all',
    async () => {
      if (await resetAll()) {
        await router.push('/setup');
      }
    },
  );
}
</script>

<template>
  <section class="integrations-page">
    <header class="page-head">
      <p class="eyebrow">Integrations</p>
      <h2>Repair integrations</h2>
      <p class="lede">
        Use the same readiness model as setup to restore Stash, Whisparr, and the locked catalog
        provider without guessing what is still broken.
      </p>
    </header>

    <div v-if="loadError"><LoadError :message="loadError" @retry="loadPage" /></div>
    <BlockingLoader v-else-if="!status">Loading integration settings...</BlockingLoader>
    <template v-else>
      <ReadinessOverview
        eyebrow="Readiness"
        :lead="nextRepair ?? 'Every required service has passed readiness checks.'"
        :items="checklist"
      >
        <div class="overview-notes">
          <div class="overview-meta">
            <p>
              Catalog provider:
              <strong>{{ provider ? integrationLabel(provider) : 'Not chosen' }}</strong>
            </p>
            <p>Primary repair path: <strong>Save &amp; Test</strong></p>
          </div>
          <p>{{ summary }}</p>
          <Message v-if="nextRepair" severity="warn">
            Repair needed: {{ nextRepair }}
            {{
              provider
                ? 'Use Save & Test on the affected integration below.'
                : 'Choose a catalog provider in setup.'
            }}
          </Message>
        </div>
      </ReadinessOverview>

      <section class="operations-grid">
        <article class="global-health">
          <div class="panel-head">
            <div>
              <p class="eyebrow">Runtime</p>
              <h3>Service health</h3>
            </div>
            <Button
              type="button"
              :disabled="refreshingHealth || !!running"
              :label="refreshingHealth ? 'Refreshing...' : 'Refresh health'"
              @click="reloadHealth"
            />
          </div>

          <div v-if="health" class="health-grid">
            <p>
              Service: <strong>{{ health.service }}</strong>
            </p>
            <p>
              API: <strong>{{ health.status }}</strong>
            </p>
            <p>
              Database: <strong>{{ health.database }}</strong>
            </p>
            <p>
              Version: <strong>{{ health.version }}</strong>
            </p>
          </div>

          <Message v-if="healthError" severity="error">{{ healthError }}</Message>
        </article>

        <article class="global-danger">
          <p class="eyebrow">Danger zone</p>
          <h3>Reset all integrations</h3>
          <p>
            Resetting all integrations clears Stash, Whisparr, and the locked catalog provider
            choice for this instance.
          </p>
          <Button
            type="button"
            severity="danger"
            data-testid="reset-all"
            :disabled="!!running"
            :label="running?.type === 'ALL' ? 'Resetting all...' : 'Reset all integrations'"
            @click="askResetAll"
          />
        </article>
      </section>

      <section class="cards">
        <IntegrationPanel
          v-for="type in types"
          :key="type"
          :type="type"
          :integration="integrations[type]"
          :form="forms[type]"
          :copy="panelCopy('settings', type, integrations, type === provider)"
          :action="running?.type === type ? running.action : null"
          :disabled="!!running"
          :message="messages[type]"
          :data-testid="`integration-${type}`"
          @save="save(type)"
          @save-and-test="saveAndTest(type)"
        >
          <template #footer>
            <!-- Loaded again after each test, because the options come from Whisparr. -->
            <AutoRequestDefaults
              v-if="
                type === 'WHISPARR' &&
                integrations.WHISPARR?.enabled &&
                integrationReadinessState(integrations.WHISPARR) === 'READY'
              "
              :key="integrations.WHISPARR.lastHealthyAt ?? ''"
            />
            <div class="danger-card">
              <h3>{{ resetCopy(type).title }}</h3>
              <p>{{ resetCopy(type).text }}</p>
              <Button
                type="button"
                severity="danger"
                :disabled="!!running"
                :label="
                  running?.type === type && running.action === 'reset'
                    ? 'Resetting...'
                    : resetCopy(type).button
                "
                @click="askReset(type)"
              />
            </div>
          </template>
        </IntegrationPanel>
      </section>
    </template>
  </section>
</template>

<style scoped lang="scss">
.integrations-page {
  display: grid;
  gap: 1rem;
}

h2,
h3,
p {
  margin: 0;
}

.page-head {
  display: grid;
  gap: 0.35rem;
  max-width: 58rem;
}

.eyebrow {
  text-transform: uppercase;
  letter-spacing: 0.08em;
  font-size: 0.72rem;
  color: var(--text-muted);
}

.lede {
  color: var(--text-muted);
}

.global-health,
.global-danger,
.danger-card {
  border: 1px solid var(--surface-panel-border);
  border-radius: var(--radius-panel);
  padding: 1rem;
  background: var(--surface-panel-background);
  box-shadow: var(--surface-panel-shadow);
}

.panel-head {
  display: flex;
  gap: 0.75rem;
  justify-content: space-between;
  align-items: flex-start;
}

.overview-meta,
.health-grid {
  display: grid;
  gap: 0.45rem;
  grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
}

.overview-notes,
.danger-card p {
  color: var(--text-muted);
}

.cards,
.operations-grid {
  display: grid;
  gap: 0.9rem;
}

.cards {
  align-items: start;
}

.operations-grid {
  grid-template-columns: repeat(auto-fit, minmax(260px, 1fr));
}

.global-health,
.global-danger,
.danger-card {
  display: grid;
  gap: 0.75rem;
}

.overview-notes {
  margin-bottom: 0.9rem;
}

@media (max-width: 640px) {
  .panel-head {
    flex-direction: column;
  }
}
</style>
