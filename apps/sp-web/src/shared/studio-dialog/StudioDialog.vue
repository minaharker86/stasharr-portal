<script setup lang="ts">
import { defineAsyncComponent } from 'vue';
import DetailDialog from '../detail-dialog/DetailDialog.vue';
import { useStudioDialog } from '../detail-dialog/use-route-dialog';

const StudioPage = defineAsyncComponent(() => import('../../features/studio/StudioPage.vue'));

const { openId, close } = useStudioDialog();
</script>

<template>
  <DetailDialog
    class="studio-dialog"
    :open="openId !== null"
    header="Studio"
    close-label="Close studio"
    covered-by=".request-dialog, .scene-dialog, .performer-dialog"
    @close="close"
  >
    <!-- Another studio gets a new view, so that nothing of the previous one stays. -->
    <StudioPage v-if="openId" :key="openId" :studio-id="openId" in-dialog />
  </DetailDialog>
</template>
