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
          <h1 class="app-page-title">Settings</h1>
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
  gap: 2rem;
  overflow-x: auto;
  scrollbar-width: none;
  border-bottom: 1px solid var(--border-strong);
}

.settings-nav-link {
  padding: 1rem 0.25rem;
  border-bottom: 2px solid transparent;
  color: var(--text-muted);
  font-size: 0.875rem;
  font-weight: 500;
  line-height: 1.25rem;
  text-decoration: none;
  white-space: nowrap;
  transition:
    border-color 300ms ease,
    color 300ms ease;
}

.settings-nav-link:hover {
  border-color: var(--gray-400);
  color: var(--text-primary);
}

.settings-nav-link.active {
  border-color: var(--indigo-600);
  color: var(--focus-ring);
}

.settings-nav-link:focus-visible {
  outline: 2px solid var(--focus-ring);
  outline-offset: -2px;
}

@media (max-width: 640px) {
  .settings-shell {
    padding-inline: 0.85rem;
  }
}
</style>
