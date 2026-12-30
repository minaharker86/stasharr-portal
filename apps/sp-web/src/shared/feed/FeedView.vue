<script setup lang="ts">
import BlockingLoader from './BlockingLoader.vue';
import LoadError from './LoadError.vue';
import type { FeedState } from './use-infinite-feed';

/** Shows a list, or why there is nothing to show. The `feed` must stay the same object. */
const { feed } = defineProps<{ feed: FeedState; loadingText: string; loadingMoreText?: string }>();
const { items, sentinel, loading, loadingMore, error, loadMoreError, retry } = feed;
</script>

<template>
  <BlockingLoader v-if="loading && items.length === 0">{{ loadingText }}</BlockingLoader>
  <LoadError v-else-if="error" :message="error" @retry="retry" />
  <slot v-else-if="items.length === 0" name="empty"></slot>

  <template v-else>
    <slot></slot>
    <div ref="sentinel" class="load-sentinel"></div>
    <p v-if="loadingMore" class="loading-more">{{ loadingMoreText }}</p>
    <div v-if="loadMoreError" class="load-more-error">
      <LoadError :message="loadMoreError" @retry="retry" />
    </div>
  </template>
</template>

<style scoped lang="scss">
.load-sentinel {
  height: 1px;
}

.loading-more {
  margin: 1rem 0 0;
}

.load-more-error {
  margin-top: 0.5rem;
}
</style>
