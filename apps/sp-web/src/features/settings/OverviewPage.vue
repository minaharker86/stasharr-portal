<script setup lang="ts">
import Message from 'primevue/message';
import { computed } from 'vue';
import { getHealthStatus } from '../../core/api/health.api';
import { integrationLabel } from '../../core/api/integrations.types';
import { useSetupStore } from '../../core/api/setup.store';
import { summarizeDegradedSetupState } from '../../core/api/setup.types';
import BlockingLoader from '../../shared/feed/BlockingLoader.vue';
import { useResource } from '../../shared/use-resource';

const setup = useSetupStore();
const { data: status, loading } = useResource(() => setup.refresh(), '');
const { data: health } = useResource(getHealthStatus, '');

const summary = computed(() => {
  if (!status.value) {
    return {
      tone: 'tone-warn',
      label: 'Unavailable',
      title: 'Required service status unavailable',
      lead: 'Required service readiness could not be loaded right now.',
    };
  }

  const ready = Object.values(status.value.required).filter(Boolean).length;
  const title = `${ready} of 3 required services ready`;
  const degraded = summarizeDegradedSetupState(status.value);
  return degraded
    ? { tone: 'tone-warn', label: 'Needs attention', title, lead: degraded.message }
    : {
        tone: 'tone-good',
        label: 'Healthy',
        title,
        lead: 'Every required integration is ready and the app is ready for normal use.',
      };
});

const provider = computed(() => {
  if (!status.value) {
    return 'Unknown';
  }
  const { catalogProvider } = status.value;
  return catalogProvider ? integrationLabel(catalogProvider) : 'Not chosen';
});
</script>

<template>
  <BlockingLoader v-if="loading">Loading settings overview...</BlockingLoader>
  <section v-else class="hero-card" :class="summary.tone">
    <div class="hero-head">
      <div class="hero-copy">
        <p class="eyebrow">Overview</p>
        <h2>{{ summary.title }}</h2>
        <p class="hero-lead">{{ summary.lead }}</p>
      </div>

      <span class="status-pill" :class="summary.tone">{{ summary.label }}</span>
    </div>

    <div class="hero-meta">
      <div class="meta-item">
        <span>Catalog provider</span>
        <strong>{{ provider }}</strong>
      </div>
      <div class="meta-item">
        <span>Runtime</span>
        <strong>{{ health?.service ?? 'Unknown' }}</strong>
      </div>
      <div class="meta-item">
        <span>Version</span>
        <strong>{{ health?.version ?? 'Unknown' }}</strong>
      </div>
    </div>

    <Message v-if="!status" severity="warn">
      Failed to load the latest integration readiness summary.
    </Message>
  </section>
</template>

<style scoped lang="scss">
h2,
p {
  margin: 0;
}

.hero-card {
  border: 1px solid var(--surface-panel-border);
  border-radius: var(--radius-panel);
  background: var(--surface-panel-background);
  box-shadow: var(--surface-panel-shadow);
  padding: 1.1rem;
  display: grid;
  gap: 0.95rem;
}

.hero-card.tone-good {
  border-color: var(--tone-success-border);
}

.hero-card.tone-warn {
  border-color: var(--tone-warning-border);
}

.hero-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 1rem;
}

.hero-copy {
  display: grid;
  gap: 0.35rem;
}

.eyebrow {
  font-size: 0.76rem;
  font-weight: 700;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: var(--text-muted);
}

.hero-lead {
  color: var(--text-muted);
  max-width: 56rem;
}

.status-pill {
  display: inline-flex;
  align-items: center;
  min-height: 2rem;
  padding: 0.3rem 0.7rem;
  border-radius: 999px;
  background: var(--tone-success-background);
  color: var(--tone-success-text);
  font-size: 0.82rem;
  font-weight: 700;
  white-space: nowrap;
}

.status-pill.tone-warn {
  background: var(--tone-warning-background);
  color: var(--tone-warning-text);
}

.hero-meta {
  display: grid;
  gap: 0.75rem;
  grid-template-columns: repeat(auto-fit, minmax(170px, 1fr));
}

.meta-item {
  display: grid;
  gap: 0.25rem;
}

.meta-item span {
  color: var(--text-muted);
  font-size: 0.82rem;
}

@media (max-width: 640px) {
  .hero-head {
    flex-direction: column;
  }
}
</style>
