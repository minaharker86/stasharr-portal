<script setup lang="ts">
import Message from 'primevue/message';
import { computed } from 'vue';
import { getHealthStatus } from '../../core/api/health.api';
import BlockingLoader from '../../shared/feed/BlockingLoader.vue';
import { useResource } from '../../shared/use-resource';

const PROJECT_URL = 'https://github.com/minaharker86/stasharr-portal';
const LINKS = [
  ['GitHub repository', PROJECT_URL],
  ['Self-hosted quick start', `${PROJECT_URL}#self-hosted-quick-start`],
  ['Release history', `${PROJECT_URL}/releases`],
  ['Original project', 'https://github.com/enymawse/stasharr-portal'],
] as const;

const {
  data: health,
  loading,
  error,
} = useResource(getHealthStatus, 'Runtime metadata is unavailable right now.');

const metadata = computed<[string, string][]>(() => [
  ['Application', 'Stasharr'],
  ['Version', health.value?.version ?? 'Unknown'],
  ['Runtime service', health.value?.service ?? 'Unknown'],
  ['API status', health.value?.status ?? 'Unknown'],
  ['Database', health.value?.database ?? 'Unknown'],
  ['Access model', 'Single local admin'],
]);
</script>

<template>
  <section class="about-page">
    <header class="section-head">
      <p class="eyebrow">About</p>
      <h2>About Stasharr</h2>
      <p class="lede">
        Stasharr is a self-hosted console for discovering scenes, sending acquisitions to Whisparr,
        and validating availability against your local Stash library.
      </p>
    </header>

    <section class="about-grid">
      <article class="info-card">
        <p class="eyebrow">Runtime</p>
        <h3>App metadata</h3>

        <BlockingLoader v-if="loading">Loading runtime metadata...</BlockingLoader>
        <div v-else class="meta-grid">
          <div v-for="[label, value] in metadata" :key="label" class="meta-item">
            <span>{{ label }}</span>
            <strong>{{ value }}</strong>
          </div>
        </div>

        <Message v-if="error" severity="warn">{{ error }}</Message>
      </article>

      <article class="info-card">
        <p class="eyebrow">Project</p>
        <h3>Links</h3>
        <div class="link-list">
          <a
            v-for="[label, url] in LINKS"
            :key="url"
            :href="url"
            target="_blank"
            rel="noopener noreferrer"
            >{{ label }}</a
          >
        </div>
      </article>
    </section>
  </section>
</template>

<style scoped lang="scss">
.about-page {
  display: grid;
  gap: 1rem;
}

h2,
h3,
p {
  margin: 0;
}

.section-head {
  display: grid;
  gap: 0.35rem;
  max-width: 58rem;
}

.eyebrow {
  font-size: 0.76rem;
  font-weight: 700;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: var(--text-muted);
}

.lede {
  color: var(--text-muted);
}

.about-grid {
  display: grid;
  gap: 1rem;
  grid-template-columns: repeat(auto-fit, minmax(260px, 1fr));
}

.info-card {
  border: 1px solid var(--surface-panel-border);
  border-radius: var(--radius-panel);
  padding: 1rem;
  background: var(--surface-panel-background);
  box-shadow: var(--surface-panel-shadow);
  display: grid;
  gap: 0.85rem;
}

.meta-grid,
.meta-item,
.link-list {
  display: grid;
}

.meta-grid {
  gap: 0.75rem;
  grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
}

.meta-item {
  gap: 0.25rem;
}

.meta-item span {
  font-size: 0.82rem;
  color: var(--text-muted);
}

.link-list {
  gap: 0.65rem;
}

.link-list a {
  color: var(--focus-ring);
  text-decoration: none;
  font-weight: 700;
}

.link-list a:hover {
  text-decoration: underline;
}
</style>
