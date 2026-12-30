<script setup lang="ts">
import { computed } from 'vue';
import type { ChecklistItem } from './integration-copy';
import ReadinessBadge from './ReadinessBadge.vue';

/** How many required services are ready, and what is left to do for each of them. */
const { items } = defineProps<{ eyebrow: string; lead: string; items: ChecklistItem[] }>();

const readyCount = computed(() => items.filter(({ ready }) => ready).length);
</script>

<template>
  <section class="readiness-overview">
    <div class="overview-head">
      <div>
        <p class="eyebrow">{{ eyebrow }}</p>
        <h2>{{ readyCount }} of {{ items.length }} required services ready</h2>
        <p class="overview-lead">{{ lead }}</p>
      </div>
      <div class="progress-pill" :class="{ 'is-complete': readyCount === items.length }">
        {{ readyCount }}/{{ items.length }} ready
      </div>
    </div>

    <slot></slot>

    <div class="checklist-grid">
      <article v-for="item in items" :key="item.title" class="checklist-item" :class="item.state">
        <div class="checklist-item-head">
          <h3>{{ item.title }}</h3>
          <ReadinessBadge :state="item.state" />
        </div>
        <p>{{ item.summary }}</p>
      </article>
    </div>
  </section>
</template>

<style scoped lang="scss">
.readiness-overview {
  border: 1px solid var(--surface-panel-border);
  border-radius: var(--radius-panel);
  padding: 1rem;
  background: var(--surface-panel-background);
  box-shadow: var(--surface-panel-shadow);
}

h2,
h3,
p {
  margin: 0;
}

.eyebrow {
  text-transform: uppercase;
  letter-spacing: 0.08em;
  font-size: 0.72rem;
  color: var(--text-muted);
}

.overview-head,
.checklist-item-head {
  display: flex;
  gap: 0.75rem;
  justify-content: space-between;
  align-items: flex-start;
}

.overview-lead {
  margin-top: 0.45rem;
  font-size: 1.02rem;
}

.progress-pill {
  border-radius: 999px;
  border: 1px solid var(--border-strong);
  padding: 0.2rem 0.6rem;
  background: var(--surface-elevated);
  color: var(--text-primary);
  font-size: 0.75rem;
  white-space: nowrap;
  font-weight: 600;
}

.progress-pill.is-complete {
  border-color: var(--tone-success-border);
  background: var(--tone-success-background);
  color: var(--tone-success-text);
}

.checklist-grid {
  display: grid;
  gap: 0.9rem;
  grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
}

.checklist-item {
  border-radius: var(--radius-control);
  border: 1px solid var(--border-strong);
  padding: 0.85rem;
  background: var(--surface-elevated);
}

.checklist-item.READY {
  border-color: var(--tone-success-border);
  background: var(--tone-success-background);
  color: var(--tone-success-text);
}

.checklist-item.SAVED {
  border-color: var(--tone-warning-border);
  background: var(--tone-warning-background);
  color: var(--tone-warning-text);
}

.checklist-item.TEST_FAILED {
  border-color: var(--tone-danger-border);
  background: var(--tone-danger-background);
  color: var(--tone-danger-text);
}

@media (max-width: 640px) {
  .overview-head,
  .checklist-item-head {
    flex-direction: column;
  }

  .progress-pill {
    align-self: flex-start;
  }
}
</style>
