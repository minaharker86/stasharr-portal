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
  variant = 'default',
  tone = 'media',
  link,
  studioFilterPage = null,
  topBadges = [],
  footerLink = null,
  footerBadge = null,
} = defineProps<{
  item: SceneCardItem;
  /** Shows the Request button instead of the status. */
  requestable?: boolean;
  variant?: 'default' | 'rail';
  tone?: 'media' | 'surface';
  link: CardLinkTarget;
  /** The page that the studio badge opens, filtered by that studio. */
  studioFilterPage?: 'scenes' | 'library' | null;
  topBadges?: readonly string[];
  footerLink?: { label: string; target: CardLinkTarget } | null;
  footerBadge?: string | null;
}>();

const emit = defineEmits<{ request: [scene: SceneRequestContext] }>();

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
        'scene-card-tone-surface': tone === 'surface',
      },
    ]"
    :item="item"
    :variant="variant"
    :link="link"
    :studio-link="studioLink"
    :studio-link-label="`Filter ${studioFilterPage} by studio ${item.studio}`"
  >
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
  --scene-card-action-border: var(--media-action-border);
  --scene-card-action-background: var(--media-action-background);
  --scene-card-action-text: var(--media-action-text);
  --scene-card-subtle-action-border: var(--media-subtle-action-border);
  --scene-card-subtle-action-background: var(--media-subtle-action-background);
  --scene-card-subtle-surface-border: var(--media-subtle-surface-border);
  --scene-card-subtle-surface-background: var(--media-subtle-surface-background);
}

.scene-card-variant-rail {
  --scene-card-footer-padding: 0.8rem 0.75rem 0.7rem;
  --scene-card-footer-gap: 0.36rem;
  --scene-card-footer-gradient: var(--media-footer-gradient-rail);
  --scene-card-title-size: 1.02rem;
  --scene-card-title-line-height: 1.16;
  --scene-card-date-size: 0.72rem;
  --scene-card-meta-min-height: 1.85rem;
}

.scene-card-tone-surface {
  --scene-card-glass-border: color-mix(in srgb, var(--border-strong) 44%, transparent);
  --scene-card-glass-background: color-mix(in srgb, var(--surface-1) 88%, var(--surface-elevated));
  --scene-card-glass-shadow: 0 8px 18px rgb(10 17 29 / 10%);
  --scene-card-footer-gradient: linear-gradient(
    to top,
    color-mix(in srgb, var(--surface-1) 98%, transparent) 0%,
    color-mix(in srgb, var(--surface-elevated) 94%, transparent) 44%,
    color-mix(in srgb, var(--surface-elevated) 16%, transparent) 100%
  );
  --scene-card-footer-text: var(--text-primary);
  --scene-card-title-shadow: 0 1px 0 color-mix(in srgb, var(--surface-1) 44%, transparent);
  --scene-card-date-text: var(--text-muted);
  --scene-card-action-border: color-mix(in srgb, var(--border-strong) 50%, transparent);
  --scene-card-action-background: color-mix(in srgb, var(--surface-1) 90%, var(--surface-elevated));
  --scene-card-action-text: var(--text-primary);
  --scene-card-subtle-action-border: color-mix(in srgb, var(--border-strong) 44%, transparent);
  --scene-card-subtle-action-background: color-mix(
    in srgb,
    var(--surface-1) 84%,
    var(--surface-elevated)
  );
  --scene-card-subtle-surface-border: color-mix(in srgb, var(--border-strong) 40%, transparent);
  --scene-card-subtle-surface-background: color-mix(
    in srgb,
    var(--surface-1) 80%,
    var(--surface-2)
  );
}

h2,
h3,
p {
  margin: 0;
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
  font-size: 0.63rem;
  font-weight: 700;
  letter-spacing: 0.03em;
  text-transform: uppercase;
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
  text-decoration: none;
  margin: 0;
  padding: 0.24rem 0.54rem;
  border-radius: 7px;
  border: 1px solid var(--scene-card-action-border);
  background: var(--scene-card-action-background);
  color: var(--scene-card-action-text);
  font-size: 0.73rem;
  font-weight: 700;
  width: fit-content;
  cursor: pointer;
  pointer-events: auto;
}

.footer-link,
.footer-pill {
  margin: 0;
  padding: 0.24rem 0.54rem;
  border-radius: 7px;
  border: 1px solid var(--scene-card-subtle-action-border);
  background: var(--scene-card-subtle-action-background);
  color: var(--scene-card-action-text);
  font-size: 0.72rem;
  font-weight: 700;
  line-height: 1.2;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  pointer-events: auto;
}

.footer-link {
  text-decoration: none;
}

.footer-pill {
  border-color: var(--scene-card-subtle-surface-border);
  background: var(--scene-card-subtle-surface-background);
}
</style>
