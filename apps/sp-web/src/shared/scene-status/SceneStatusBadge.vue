<script setup lang="ts">
import type { SceneStatus } from '../../core/api/discover.types';
import {
  sceneStatusBadgeLabel,
  sceneStatusBadgeModifier,
  sceneStatusIconClass,
} from './scene-status';

const { mode = 'badge' } = defineProps<{ status: SceneStatus; mode?: 'badge' | 'icon' }>();
</script>

<template>
  <span
    v-if="mode === 'icon'"
    :class="['icon', sceneStatusBadgeModifier(status)]"
    role="img"
    :aria-label="sceneStatusBadgeLabel(status)"
    :title="sceneStatusBadgeLabel(status)"
  >
    <i :class="sceneStatusIconClass(status)" aria-hidden="true"></i>
  </span>
  <span v-else :class="['badge', sceneStatusBadgeModifier(status)]">
    {{ sceneStatusBadgeLabel(status) }}
  </span>
</template>

<style scoped lang="scss">
.badge {
  display: inline-flex;
  align-items: center;
  width: fit-content;
  border-radius: 999px;
  border: 1px solid transparent;
  padding: 0 0.5rem;
  font-size: 0.75rem;
  font-weight: 600;
  line-height: 1.25rem;
  white-space: nowrap;
}

.icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 1.5rem;
  height: 1.5rem;
  border-radius: 999px;
  border: 1px solid transparent;
  backdrop-filter: blur(4px);
  box-shadow: var(--shadow-md);
}

.icon i {
  font-size: 0.85rem;
}

.not-requested {
  background: var(--badge-not-requested-bg);
  border-color: var(--badge-not-requested-border);
  color: var(--badge-not-requested-text);
}

.requested {
  background: var(--badge-requested-bg);
  border-color: var(--badge-requested-border);
  color: var(--badge-requested-text);
}

.downloading {
  background: var(--badge-downloading-bg);
  border-color: var(--badge-downloading-border);
  color: var(--badge-downloading-text);
}

.import-pending {
  background: var(--badge-import-pending-bg);
  border-color: var(--badge-import-pending-border);
  color: var(--badge-import-pending-text);
}

.available {
  background: var(--badge-available-bg);
  border-color: var(--badge-available-border);
  color: var(--badge-available-text);
}

.failed {
  background: var(--badge-failed-bg);
  border-color: var(--badge-failed-border);
  color: var(--badge-failed-text);
}
</style>
