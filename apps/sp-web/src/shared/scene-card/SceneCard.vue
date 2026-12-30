<script setup lang="ts">
import { computed } from 'vue';
import type { RouteLocationRaw } from 'vue-router';
import type { SceneRequestContext, SceneStatus } from '../../core/api/discover.types';
import SceneStatusBadge from '../scene-status/SceneStatusBadge.vue';
import CardLink from './CardLink.vue';
import type { CardLinkTarget } from './card-link';
import SceneCardShell, { type SceneCardShellItem } from './SceneCardShell.vue';

export interface SceneCardItem extends SceneCardShellItem {
  id: string;
  studioId: string | null;
  releaseDate: string | null;
  status?: SceneStatus | null;
}

const {
  item,
  requestable = false,
  selectable = false,
  selected = false,
  variant = 'default',
  link,
  studioFilterPage = null,
  topBadges = [],
  footerLink = null,
  footerBadge = null,
} = defineProps<{
  item: SceneCardItem;
  /** Shows the Request button instead of the status. */
  requestable?: boolean;
  /** Shows a checkbox for choosing several scenes. */
  selectable?: boolean;
  selected?: boolean;
  variant?: 'default' | 'rail';
  link: CardLinkTarget;
  /** The page that the studio badge opens, filtered by that studio. */
  studioFilterPage?: 'scenes' | 'library' | null;
  topBadges?: readonly string[];
  footerLink?: { label: string; target: CardLinkTarget } | null;
  footerBadge?: string | null;
}>();

const emit = defineEmits<{
  request: [scene: SceneRequestContext];
  'update:selected': [selected: boolean];
}>();

const statusIcon = computed(() =>
  item.status && item.status.state !== 'NOT_REQUESTED' ? item.status : null,
);

const studioLink = computed<{ to: RouteLocationRaw } | null>(() =>
  studioFilterPage && item.studioId && item.studio
    ? {
        to: {
          path: `/${studioFilterPage}`,
          query: { studios: item.studioId, studioNames: item.studio },
        },
      }
    : null,
);

function requestScene(): void {
  emit('request', { id: item.id, title: item.title, imageUrl: item.imageUrl });
}
</script>

<template>
  <SceneCardShell
    :class="[
      'scene-card',
      {
        'scene-card-variant-rail': variant === 'rail',
        'is-selected': selected,
      },
    ]"
    :item="item"
    :variant="variant"
    :link="link"
    :studio-link="studioLink"
    :studio-link-label="`Filter ${studioFilterPage} by studio ${item.studio}`"
  >
    <template v-if="selectable" #topLeft>
      <label class="scene-select">
        <input
          type="checkbox"
          :checked="selected"
          :aria-label="`Select ${item.title}`"
          @change="emit('update:selected', ($event.target as HTMLInputElement).checked)"
        />
      </label>
    </template>

    <template v-if="statusIcon || topBadges.length > 0" #topRight>
      <SceneStatusBadge v-if="statusIcon" class="status-icon" :status="statusIcon" mode="icon" />
      <span v-for="badge in topBadges" :key="badge" class="top-badge">{{ badge }}</span>
    </template>

    <template #mediaFooter>
      <div class="media-footer">
        <component :is="variant === 'rail' ? 'h3' : 'h2'" class="media-title">
          {{ item.title }}
        </component>

        <div class="media-meta-row">
          <p class="media-date">
            <time v-if="item.releaseDate" :datetime="item.releaseDate">{{ item.releaseDate }}</time>
            <span v-else class="media-date-placeholder">No date</span>
          </p>

          <div class="media-action">
            <button v-if="requestable" type="button" class="request-cta" @click="requestScene">
              Request
            </button>
            <CardLink v-else-if="footerLink" class="footer-link" :target="footerLink.target">
              {{ footerLink.label }}
            </CardLink>
            <span v-else-if="footerBadge" class="footer-pill">{{ footerBadge }}</span>
            <SceneStatusBadge
              v-else-if="item.status"
              class="footer-status-badge"
              :status="item.status"
            />
          </div>
        </div>
      </div>
    </template>
  </SceneCardShell>
</template>

<style scoped lang="scss">
@use '../seerr' as seerr;

.scene-card {
  display: block;
  --scene-card-glass-border: var(--media-surface-glass-border);
  --scene-card-glass-background: var(--media-surface-glass-background);
  --scene-card-glass-shadow: var(--media-surface-glass-shadow);
  --scene-card-footer-padding: 0.7rem;
  --scene-card-footer-gap: 0.32rem;
  --scene-card-footer-gradient: var(--media-footer-gradient);
  --scene-card-footer-text: var(--media-surface-text);
  --scene-card-title-size: 1rem;
  --scene-card-title-line-height: 1.2;
  --scene-card-title-shadow: 0 2px 5px rgb(0 0 0 / 45%);
  --scene-card-date-size: 0.73rem;
  --scene-card-date-text: var(--media-surface-muted-text);
  --scene-card-meta-min-height: 1.8rem;
}

.scene-card-variant-rail {
  --scene-card-footer-padding: 0.8rem 0.75rem 0.7rem;
  --scene-card-footer-gap: 0.36rem;
  --scene-card-title-size: 1.02rem;
  --scene-card-title-line-height: 1.16;
  --scene-card-date-size: 0.72rem;
  --scene-card-meta-min-height: 1.85rem;
}

h2,
h3,
p {
  margin: 0;
}

.is-selected :deep(.media) {
  outline: 2px solid var(--focus-ring);
}

// Reaches into the corner of the card, so that a near miss does not open the scene.
.scene-select {
  display: grid;
  margin: -0.55rem;
  padding: 0.55rem;
  cursor: pointer;
}

.scene-select input {
  width: 1.25rem;
  height: 1.25rem;
  margin: 0;
  accent-color: var(--indigo-500);
  cursor: pointer;
}

.scene-select input:focus-visible {
  outline: 2px solid var(--focus-ring);
  outline-offset: 2px;
}

.status-icon {
  display: inline-flex;
}

.top-badge {
  display: inline-flex;
  align-items: center;
  padding: 0.18rem 0.48rem;
  border-radius: 999px;
  border: 1px solid var(--scene-card-glass-border);
  background: var(--scene-card-glass-background);
  color: var(--scene-card-footer-text);
  font-size: 0.7rem;
  font-weight: 600;
  box-shadow: var(--scene-card-glass-shadow);
}

.media-footer {
  padding: var(--scene-card-footer-padding);
  color: var(--scene-card-footer-text);
  background: var(--scene-card-footer-gradient);
  display: grid;
  gap: var(--scene-card-footer-gap);
}

.media-title {
  font-size: var(--scene-card-title-size);
  line-height: var(--scene-card-title-line-height);
  text-shadow: var(--scene-card-title-shadow);
  font-weight: 700;
}

.media-meta-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.45rem;
  min-height: var(--scene-card-meta-min-height);
}

.media-date {
  min-width: 0;
  font-size: var(--scene-card-date-size);
  color: var(--scene-card-date-text);
  text-shadow: 0 1px 4px rgb(0 0 0 / 40%);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.media-date-placeholder {
  opacity: 0.7;
}

.media-action {
  margin-left: auto;
  min-width: 5.1rem;
  display: inline-flex;
  justify-content: flex-end;
  align-items: center;
  pointer-events: auto;
}

.footer-status-badge.badge {
  padding: 0.12rem 0.48rem;
  font-size: 0.7rem;
  line-height: 1.2;
  box-shadow: none;
}

.request-cta {
  @include seerr.button;
  @include seerr.small;
  @include seerr.primary;
  width: fit-content;
  pointer-events: auto;
}

.footer-link,
.footer-pill {
  @include seerr.button;
  @include seerr.small;
  border-color: var(--media-surface-glass-border);
  background: var(--media-surface-glass-background);
  color: var(--media-surface-text);
  pointer-events: auto;
}

.footer-link {
  &:hover {
    background: var(--gray-700);
  }
}

.footer-pill {
  cursor: default;
}
</style>
