<script setup lang="ts">
/** The frame of the pages that are shown before someone is signed in. */
defineProps<{ eyebrow: string; title: string; lead: string; wide?: boolean }>();
</script>

<template>
  <main class="auth-page">
    <section class="auth-card" :class="{ wide }">
      <p class="eyebrow">{{ eyebrow }}</p>
      <h1>{{ title }}</h1>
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
  background:
    radial-gradient(
      circle at top right,
      color-mix(in srgb, var(--p-primary-color) 14%, transparent) 0,
      transparent 42%
    ),
    linear-gradient(180deg, var(--surface-0) 0%, var(--surface-50) 100%);
}

.auth-card {
  width: min(100%, 30rem);
  display: grid;
  gap: 1.2rem;
  padding: 2rem;
  border-radius: 1.5rem;
  background: color-mix(in srgb, var(--surface-0) 95%, white 5%);
  border: 1px solid color-mix(in srgb, var(--surface-300) 70%, transparent);
  box-shadow: 0 1rem 2.5rem color-mix(in srgb, black 10%, transparent);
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
  color: var(--p-primary-color);
}

h1 {
  margin: 0;
  font-size: clamp(2rem, 4vw, 2.5rem);
  line-height: 1.05;
}

.lead {
  margin: 0;
  color: var(--text-color-secondary);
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
