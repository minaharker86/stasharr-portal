<script setup lang="ts">
import { useRoute } from 'vue-router';

const NAV_ITEMS = [
  { label: 'Overview', route: '/settings' },
  { label: 'Integrations', route: '/settings/integrations' },
  { label: 'Indexing', route: '/settings/indexing' },
  { label: 'Account', route: '/settings/account' },
  { label: 'About', route: '/settings/about' },
];

const route = useRoute();
</script>

<template>
  <div class="settings-page">
    <section class="settings-shell">
      <header class="shell-head">
        <div class="shell-copy">
          <p class="eyebrow">Self-hosted control</p>
          <h1>Settings</h1>
          <p>
            Manage integrations, indexing, account security, and app metadata from one focused area.
          </p>
        </div>
      </header>

      <nav class="settings-nav" aria-label="Settings sections">
        <RouterLink
          v-for="item in NAV_ITEMS"
          :key="item.route"
          :to="item.route"
          class="settings-nav-link"
          :class="{ active: route.path === item.route }"
          :data-testid="`settings-nav-${item.label.toLowerCase()}`"
        >
          {{ item.label }}
        </RouterLink>
      </nav>

      <RouterView />
    </section>
  </div>
</template>

<style scoped lang="scss">
.settings-page {
  min-height: 100dvh;
  color: var(--text-primary);
}

.settings-shell {
  max-width: min(1220px, 96vw);
  margin: 0 auto;
  padding: 1.2rem 1rem 1.8rem;
  display: grid;
  gap: 1rem;
}

h1,
p {
  margin: 0;
}

.shell-head {
  display: grid;
  gap: 0.35rem;
  padding: 1.15rem 1.2rem;
  border-radius: 22px;
  border: 1px solid var(--surface-panel-hero-border);
  background: var(--surface-panel-hero-background);
}

.shell-copy {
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

.shell-copy p:last-child {
  color: var(--text-muted);
}

.settings-nav {
  display: flex;
  flex-wrap: wrap;
  gap: 0.6rem;
}

.settings-nav-link {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 2.5rem;
  padding: 0.65rem 1rem;
  border-radius: 999px;
  border: 1px solid var(--border-subtle);
  background: color-mix(in srgb, var(--surface-elevated) 88%, transparent);
  color: var(--text-primary);
  text-decoration: none;
  font-weight: 700;
  transition:
    border-color 140ms ease,
    background-color 140ms ease,
    transform 140ms ease;
}

.settings-nav-link:hover {
  border-color: var(--border-strong);
  transform: translateY(-1px);
}

.settings-nav-link.active {
  border-color: var(--tone-info-border);
  background: var(--tone-info-background);
  color: var(--tone-info-text);
}

@media (max-width: 640px) {
  .settings-shell {
    padding-inline: 0.85rem;
  }
}
</style>
