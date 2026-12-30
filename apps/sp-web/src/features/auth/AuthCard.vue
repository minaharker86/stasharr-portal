<script setup lang="ts">
/** The frame of the pages that are shown before someone is signed in. */
defineProps<{ eyebrow: string; title: string; lead: string; wide?: boolean }>();
</script>

<template>
  <main class="auth-page">
    <section class="auth-card" :class="{ wide }">
      <p class="eyebrow">{{ eyebrow }}</p>
      <h1 class="app-page-title">{{ title }}</h1>
      <p class="lead">{{ lead }}</p>
      <slot></slot>
    </section>
  </main>
</template>

<style scoped lang="scss">
.auth-page {
  min-height: 100vh;
  display: grid;
  place-items: center;
  padding: 2rem;
}

.auth-card {
  width: min(100%, 30rem);
  display: grid;
  gap: 1.2rem;
  padding: 2rem;
  border-radius: var(--radius-panel);
  background: color-mix(in srgb, var(--surface-1) 50%, transparent);
  border: 1px solid var(--border-subtle);
  box-shadow: var(--shadow-md);
}

.auth-card.wide {
  width: min(100%, 32rem);
}

.eyebrow {
  margin: 0;
  font-size: 0.78rem;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--focus-ring);
}

h1 {
  margin: 0;
}

.lead {
  margin: 0;
  color: var(--text-muted);
}

.auth-card :slotted(form) {
  display: grid;
  gap: 1rem;
}

@media (max-width: 640px) {
  .auth-page {
    padding: 1rem;
  }

  .auth-card {
    padding: 1.5rem;
  }
}
</style>
