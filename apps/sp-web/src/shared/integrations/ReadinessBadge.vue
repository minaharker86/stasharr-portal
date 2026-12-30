<script setup lang="ts">
import { integrationReadinessLabel, type ReadinessState } from '../../core/api/integrations.types';

defineProps<{ state: ReadinessState }>();
</script>

<template>
  <span class="state-badge" :class="state">{{ integrationReadinessLabel(state) }}</span>
</template>

<style scoped lang="scss">
.state-badge {
  display: inline-flex;
  align-items: center;
  border-radius: 999px;
  padding: 0 0.5rem;
  font-size: 0.75rem;
  font-weight: 600;
  border: 1px solid var(--border-strong);
  background: var(--surface-elevated);
  color: var(--text-primary);
  white-space: nowrap;
  line-height: 1.25rem;
}

.READY {
  border-color: var(--tone-success-border);
  background: var(--tone-success-background);
  color: var(--tone-success-text);
}

.SAVED {
  border-color: var(--tone-warning-border);
  background: var(--tone-warning-background);
  color: var(--tone-warning-text);
}

.TEST_FAILED {
  border-color: var(--tone-danger-border);
  background: var(--tone-danger-background);
  color: var(--tone-danger-text);
}

@media (max-width: 640px) {
  .state-badge {
    align-self: flex-start;
  }
}
</style>
