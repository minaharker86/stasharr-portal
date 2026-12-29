<script setup lang="ts">
import { useImageObscurationStore } from '../core/preferences/image-obscuration.store';
import GlobalToggle from './GlobalToggle.vue';

const images = useImageObscurationStore();
</script>

<template>
  <GlobalToggle
    :label="images.isObscured ? 'Show images' : 'Obscure images'"
    :icon="images.isObscured ? 'pi-eye-slash' : 'pi-eye'"
    :pressed="images.isObscured"
    @toggle="images.toggle"
  />
</template>
