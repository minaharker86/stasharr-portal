<script setup lang="ts">
defineProps<{ label: string; icon: string; pressed: boolean }>();
defineEmits<{ toggle: [] }>();
</script>

<template>
  <button
    type="button"
    class="global-toggle"
    :aria-label="label"
    :aria-pressed="pressed"
    :title="label"
    @click="$emit('toggle')"
  >
    <i :class="['pi', icon]" aria-hidden="true"></i>
  </button>
</template>

<style scoped lang="scss">
.global-toggle {
  inline-size: 2.1rem;
  block-size: 2.1rem;
  display: inline-grid;
  place-items: center;
  border-radius: 999px;
  border: 1px solid var(--button-border);
  background: var(--button-bg);
  color: var(--button-text);
  box-shadow: var(--shadow-sm);
  padding: 0;
  cursor: pointer;
  font-size: 0.9rem;
  backdrop-filter: blur(5px);
}

.global-toggle:hover {
  background: var(--button-hover-bg);
}

.global-toggle:focus-visible {
  outline: 2px solid var(--focus-ring);
  outline-offset: 2px;
}
</style>
