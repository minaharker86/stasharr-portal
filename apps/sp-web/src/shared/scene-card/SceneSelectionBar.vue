<script setup lang="ts">
defineProps<{ count: number }>();
defineEmits<{ request: []; clear: [] }>();
</script>

<template>
  <!-- Always takes up its space, so that the cards stay in place when the first one is selected. -->
  <div class="selection-bar-host">
    <div :class="['selection-bar', { 'is-empty': count === 0 }]">
      <span class="selection-count" role="status">
        <template v-if="count > 0"
          >{{ count }} {{ count === 1 ? 'scene' : 'scenes' }} selected</template
        >
      </span>
      <template v-if="count > 0">
        <button type="button" class="selection-request" @click="$emit('request')">Request</button>
        <button type="button" class="selection-clear" @click="$emit('clear')">Clear</button>
      </template>
    </div>
  </div>
</template>

<style scoped lang="scss">
@use '../seerr' as seerr;

.selection-bar-host {
  position: sticky;
  top: 0.4rem;
  // Above everything on a card, and below the menus of the shell.
  z-index: 10;
  margin-top: 0.4rem;
  min-height: 2.9rem;
  pointer-events: none;
}

.selection-bar {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  width: fit-content;
  // Leaves room for the theme and image buttons in the corner.
  max-width: calc(100% - 4.9rem);
  padding: 0.4rem 0.5rem 0.4rem 0.8rem;
  border: 1px solid var(--surface-overlay-border);
  border-radius: var(--radius-panel);
  background: var(--surface-overlay-background);
  box-shadow: var(--surface-overlay-shadow);
  color: var(--surface-overlay-text);
  pointer-events: auto;
}

.selection-bar.is-empty {
  visibility: hidden;
}

.selection-count {
  font-size: 0.875rem;
  font-weight: 600;
}

.selection-request,
.selection-clear {
  @include seerr.button;
  @include seerr.small;
}

.selection-request {
  @include seerr.primary;
}
</style>
