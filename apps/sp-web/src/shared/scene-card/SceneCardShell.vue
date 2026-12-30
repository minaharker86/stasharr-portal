<script setup lang="ts">
import { computed } from 'vue';
import CardLink from './CardLink.vue';
import type { CardLinkTarget } from './card-link';

export interface SceneCardShellItem {
  title: string;
  imageUrl: string | null;
  cardImageUrl: string | null;
  studio: string | null;
  studioImageUrl: string | null;
}

const {
  item,
  variant = 'default',
  link,
  studioLink = null,
  studioLinkLabel,
} = defineProps<{
  item: SceneCardShellItem;
  variant?: 'default' | 'rail';
  link: CardLinkTarget;
  studioLink?: CardLinkTarget | null;
  studioLinkLabel?: string;
}>();

defineSlots<{
  placeholder?(): unknown;
  topRight?(): unknown;
  mediaFooter?(): unknown;
  body?(): unknown;
}>();

const thumbnailUrl = computed(() => item.cardImageUrl ?? item.imageUrl);
const studioName = computed(() => item.studio ?? 'Studio');
const hasStudio = computed(() => Boolean(item.studioImageUrl || item.studio));
</script>

<template>
  <div :class="['scene-card-shell', { 'scene-card-shell-variant-rail': variant === 'rail' }]">
    <article class="card">
      <div class="media">
        <CardLink class="media-link-stretch" :target="link" :aria-label="item.title" />

        <img
          v-if="thumbnailUrl"
          class="thumbnail"
          :src="thumbnailUrl"
          :alt="item.title"
          loading="lazy"
        />
        <div v-else class="thumbnail placeholder" aria-hidden="true">
          <slot name="placeholder" />
        </div>

        <div v-if="hasStudio || $slots.topRight" class="media-top">
          <component
            :is="studioLink ? CardLink : 'div'"
            v-if="hasStudio"
            v-bind="
              studioLink
                ? {
                    target: studioLink,
                    class: 'studio-badge-link',
                    'aria-label': studioLinkLabel ?? studioName,
                  }
                : { class: 'studio-badge-plain' }
            "
          >
            <div v-if="item.studioImageUrl" class="studio-badge logo-plaque" :title="studioName">
              <img :src="item.studioImageUrl" :alt="`${studioName} logo`" loading="lazy" />
            </div>
            <div v-else class="studio-badge text-badge" :title="studioName">{{ studioName }}</div>
          </component>

          <div v-if="$slots.topRight" class="media-top-right"><slot name="topRight" /></div>
        </div>

        <div v-if="$slots.mediaFooter" class="media-bottom"><slot name="mediaFooter" /></div>
      </div>

      <slot name="body" />
    </article>
  </div>
</template>

<style scoped lang="scss">
.scene-card-shell {
  display: block;
  --scene-card-card-radius: 8px;
  --scene-card-card-border: 0;
  --scene-card-card-background: transparent;
  --scene-card-card-shadow: none;
  --scene-card-card-overflow: visible;
  --scene-card-media-radius: 7px;
  --scene-card-media-shadow: none;
  --scene-card-top-padding: 0.55rem;
  --scene-card-top-gap: 0.5rem;
  --scene-card-text-badge-max-width: min(5.8rem, 37%);
  --scene-card-text-badge-min-width: 1.75rem;
  --scene-card-text-badge-height: 1.15rem;
  --scene-card-text-badge-padding: 0.1rem 0.3rem;
  --scene-card-text-badge-radius: 0.55rem;
  --scene-card-text-badge-font-size: 0.56rem;
  --scene-card-text-badge-font-weight: 600;
  --scene-card-logo-min-width: 1.75rem;
  --scene-card-logo-height: 1.15rem;
  --scene-card-logo-padding: 0.12rem 0.28rem;
  --scene-card-logo-radius: 0.55rem;
  --scene-card-placeholder-background:
    linear-gradient(
      130deg,
      color-mix(in srgb, var(--surface-2) 88%, var(--surface-1)),
      color-mix(in srgb, var(--surface-2) 78%, var(--surface-raised))
    ),
    radial-gradient(
      circle at 18% 25%,
      color-mix(in srgb, var(--surface-1) 45%, transparent),
      transparent 55%
    );
}

.scene-card-shell-variant-rail {
  --scene-card-card-radius: 12px;
  --scene-card-media-radius: 12px;
  --scene-card-media-shadow: var(--shadow-md);
  --scene-card-top-padding: 0.6rem;
  --scene-card-text-badge-max-width: min(5.8rem, 40%);
}

.card {
  border-radius: var(--scene-card-card-radius);
  border: var(--scene-card-card-border);
  padding: 0;
  background: var(--scene-card-card-background);
  box-shadow: var(--scene-card-card-shadow);
  overflow: var(--scene-card-card-overflow);
  display: grid;
  gap: 0;
}

.media {
  position: relative;
  aspect-ratio: 10 / 7;
  border-radius: var(--scene-card-media-radius);
  overflow: hidden;
  background: var(--surface-2);
  box-shadow: var(--scene-card-media-shadow);
}

.media-link-stretch {
  position: absolute;
  inset: 0;
  z-index: 0;
  border-radius: var(--scene-card-card-radius);
}

.media-link-stretch:focus-visible {
  outline: 2px solid var(--focus-ring);
  outline-offset: 3px;
}

.thumbnail {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.thumbnail.placeholder {
  background: var(--scene-card-placeholder-background);
}

.media-top {
  position: absolute;
  inset: 0 0 auto;
  display: flex;
  justify-content: space-between;
  align-items: start;
  gap: var(--scene-card-top-gap);
  padding: var(--scene-card-top-padding);
  z-index: 2;
  pointer-events: none;
}

.media-top-right {
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  margin-left: auto;
  pointer-events: auto;
}

.studio-badge {
  border: 1px solid var(--scene-card-glass-border, var(--media-surface-glass-border));
  box-shadow:
    var(--scene-card-glass-shadow, var(--media-surface-glass-shadow)),
    inset 0 1px 0 color-mix(in srgb, var(--surface-1) 25%, transparent);
  backdrop-filter: blur(7px);
}

.studio-badge-link {
  display: inline-flex;
  text-decoration: none;
  pointer-events: auto;
}

.studio-badge-link:focus-visible {
  outline: 2px solid var(--focus-ring);
  outline-offset: 2px;
  border-radius: var(--scene-card-text-badge-radius);
}

.logo-plaque {
  min-width: var(--scene-card-logo-min-width);
  height: var(--scene-card-logo-height);
  border-radius: var(--scene-card-logo-radius);
  padding: var(--scene-card-logo-padding);
  background:
    linear-gradient(
      180deg,
      color-mix(in srgb, var(--surface-elevated) 92%, var(--surface-1)),
      color-mix(in srgb, var(--surface-2) 88%, transparent)
    ),
    color-mix(
      in srgb,
      var(--scene-card-glass-background, var(--media-surface-glass-background)) 34%,
      transparent
    );
  display: flex;
  align-items: center;
  justify-content: center;
}

.logo-plaque img {
  width: 100%;
  height: 100%;
  object-fit: contain;
  object-position: left center;
  filter: drop-shadow(0 1px 1px rgb(0 0 0 / 25%));
  display: block;
}

.text-badge {
  max-width: var(--scene-card-text-badge-max-width);
  min-width: var(--scene-card-text-badge-min-width);
  height: var(--scene-card-text-badge-height);
  padding: var(--scene-card-text-badge-padding);
  border-radius: var(--scene-card-text-badge-radius);
  background:
    linear-gradient(
      180deg,
      color-mix(in srgb, var(--surface-elevated) 92%, var(--surface-1)),
      color-mix(in srgb, var(--surface-2) 85%, transparent)
    ),
    color-mix(
      in srgb,
      var(--scene-card-glass-background, var(--media-surface-glass-background)) 58%,
      transparent
    );
  color: var(--text-primary);
  font-size: var(--scene-card-text-badge-font-size);
  font-weight: var(--scene-card-text-badge-font-weight);
  display: inline-flex;
  align-items: center;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  letter-spacing: 0.01em;
  text-shadow: 0 1px 0 color-mix(in srgb, var(--surface-1) 35%, transparent);
}

.media-bottom {
  position: absolute;
  inset: auto 0 0;
  z-index: 3;
  pointer-events: none;
}

@media (max-width: 560px) {
  .media {
    aspect-ratio: 16 / 10;
  }

  .text-badge {
    max-width: 40%;
  }

  .logo-plaque,
  .text-badge {
    height: 1.05rem;
  }
}
</style>
