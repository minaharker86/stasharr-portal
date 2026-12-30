<script setup lang="ts">
import { defineAsyncComponent } from 'vue';
import DetailDialog from '../detail-dialog/DetailDialog.vue';
import { useSceneDialog } from '../detail-dialog/use-route-dialog';

const ScenePage = defineAsyncComponent(() => import('../../features/scene/ScenePage.vue'));

const { openId, close } = useSceneDialog();
</script>

<template>
  <DetailDialog
    class="scene-dialog"
    :open="openId !== null"
    header="Scene"
    close-label="Close scene"
    covered-by=".request-dialog"
    @close="close"
  >
    <!-- Another scene gets a new view, so that nothing of the previous one stays. -->
    <ScenePage v-if="openId" :key="openId" :stash-id="openId" in-dialog />
  </DetailDialog>
</template>
