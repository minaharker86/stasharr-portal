<script setup lang="ts">
import ProgressSpinner from 'primevue/progressspinner';
</script>

<template>
  <div class="app-blocking-loader" role="status" aria-live="polite">
    <ProgressSpinner
      class="app-blocking-spinner"
      stroke-width="4"
      :style="{ width: '2.25rem', height: '2.25rem' }"
    />
    <p><slot></slot></p>
  </div>
</template>

<style scoped lang="scss">
p {
  margin: 0;
}
</style>
