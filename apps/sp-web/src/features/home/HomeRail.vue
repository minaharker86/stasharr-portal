<script setup lang="ts">
import ProgressSpinner from 'primevue/progressspinner';
import { computed, ref } from 'vue';
import { useRoute } from 'vue-router';
import { isSceneStatusRequestable, type SceneRequestContext } from '../../core/api/discover.types';
import type { HomeRailConfig, HomeRailItem } from '../../core/api/home.types';
import type { CardLinkTarget } from '../../shared/scene-card/card-link';
import SceneCard from '../../shared/scene-card/SceneCard.vue';
import { describeRail, kindLabel, seeAllLink } from './home-rails';
import type { RailContent } from './use-home-rails';

/** A row of scenes that scrolls sideways. It has no content while it loads. */
const { rail } = defineProps<{ rail: HomeRailConfig; content?: RailContent }>();
const emit = defineEmits<{ request: [scene: SceneRequestContext] }>();

const route = useRoute();
const viewport = ref<HTMLElement | null>(null);
const seeAll = computed(() => seeAllLink(rail));

function cardLink({ id, source, viewUrl }: HomeRailItem): CardLinkTarget {
  return source === 'STASH'
    ? { href: viewUrl ?? '' }
    : { to: { path: `/scene/${id}`, query: { returnTo: route.fullPath } } };
}

function scroll(direction: 1 | -1): void {
  const distance = Math.max((viewport.value?.clientWidth ?? 0) * 0.82, 320);
  viewport.value?.scrollBy({ left: direction * distance, behavior: 'smooth' });
}
</script>

<template>
  <section class="rail-section">
    <header class="rail-head">
      <div class="rail-copy">
        <p class="rail-kicker">{{ kindLabel(rail) }} Rail</p>
        <h2>{{ rail.title }}</h2>
        <p v-if="rail.subtitle">{{ rail.subtitle }}</p>
        <div class="rail-summary-line">
          <span v-for="text in describeRail(rail)" :key="text">{{ text }}</span>
        </div>
      </div>

      <div v-if="content?.items.length" class="rail-actions app-action-row">
        <RouterLink class="see-all-link" :to="seeAll">See all</RouterLink>
        <button
          type="button"
          class="scroll-button"
          :aria-label="`Scroll ${rail.title} left`"
          @click="scroll(-1)"
        >
          <i class="pi pi-angle-left" aria-hidden="true"></i>
        </button>
        <button
          type="button"
          class="scroll-button"
          :aria-label="`Scroll ${rail.title} right`"
          @click="scroll(1)"
        >
          <i class="pi pi-angle-right" aria-hidden="true"></i>
        </button>
      </div>
    </header>

    <div v-if="!content" class="rail-state is-loading" role="status">
      <ProgressSpinner
        class="app-blocking-spinner"
        stroke-width="4"
        :style="{ width: '2.15rem', height: '2.15rem' }"
      />
      <p>Loading {{ rail.title }}...</p>
    </div>
    <div v-if="content?.error" class="rail-state">
      <p>{{ content.error }}</p>
    </div>
    <div v-if="content?.items.length" ref="viewport" class="rail-viewport">
      <div class="rail-track">
        <SceneCard
          v-for="item in content.items"
          :key="item.id"
          class="rail-card"
          :item="item"
          :requestable="item.requestable && isSceneStatusRequestable(item.status)"
          variant="rail"
          :link="cardLink(item)"
          @request="emit('request', $event)"
        />
      </div>
    </div>
  </section>
</template>

<style scoped lang="scss">
@use './home-styles' as home;

h2,
p {
  margin: 0;
}

.rail-section {
  display: grid;
  gap: 0.72rem;
}

.rail-head {
  display: flex;
  justify-content: space-between;
  align-items: end;
  gap: 1rem;
}

.rail-copy {
  display: grid;
  gap: 0.22rem;
}

.rail-copy h2 {
  font-size: clamp(1.25rem, 2.2vw, 1.5rem);
}

.rail-copy p,
.rail-state p {
  color: var(--text-muted);
}

.rail-copy .rail-kicker {
  @include home.eyebrow;
}

.rail-summary-line {
  @include home.summary-line;
  margin-top: 0.2rem;
}

.rail-actions {
  gap: 0.55rem;
}

.see-all-link,
.scroll-button {
  @include home.button;
}

.scroll-button {
  width: 2.4rem;
  min-width: 2.4rem;
  height: 2.4rem;
  padding: 0;
}

.rail-viewport {
  /* Room for the ring and the growth of a card, which the scrolling would cut off. */
  margin: -0.5rem -0.6rem 0;
  padding: 0.5rem 0.6rem 0.75rem;
  scroll-padding-inline: 0.6rem;
  overflow-x: auto;
  overscroll-behavior-x: contain;
  scroll-snap-type: x proximity;
  scrollbar-width: thin;
}

.rail-track {
  display: grid;
  grid-auto-flow: column;
  grid-auto-columns: clamp(250px, 23vw, 320px);
  gap: 1rem;
}

.rail-card {
  scroll-snap-align: start;
}

.rail-state {
  border-radius: var(--radius-panel);
  border: 1px solid var(--surface-panel-muted-border);
  background: var(--surface-panel-muted-background);
  padding: 0.85rem 0.9rem;
}

/* About as tall as a row of cards, so the page does not jump when they arrive. */
.rail-state.is-loading {
  display: grid;
  place-content: center;
  justify-items: center;
  gap: 0.6rem;
  min-height: 13rem;
}

@media (max-width: 720px) {
  .rail-head {
    flex-direction: column;
    align-items: start;
  }

  .rail-track {
    grid-auto-columns: minmax(78vw, 78vw);
  }

  .scroll-button {
    display: none;
  }
}
</style>
