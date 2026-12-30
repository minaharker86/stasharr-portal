<script setup lang="ts">
import { defineAsyncComponent } from 'vue';
import DetailDialog from '../detail-dialog/DetailDialog.vue';
import { usePerformerDialog } from '../detail-dialog/use-route-dialog';

const PerformerPage = defineAsyncComponent(
  () => import('../../features/performer/PerformerPage.vue'),
);

const { openId, close } = usePerformerDialog();
</script>

<template>
  <DetailDialog
    class="performer-dialog"
    :open="openId !== null"
    header="Performer"
    close-label="Close performer"
    covered-by=".request-dialog, .scene-dialog"
    @close="close"
  >
    <!-- Another performer gets a new view, so that nothing of the previous one stays. -->
    <PerformerPage v-if="openId" :key="openId" :performer-id="openId" in-dialog />
  </DetailDialog>
</template>
