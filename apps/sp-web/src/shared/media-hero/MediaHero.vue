<script setup lang="ts">
import { computed, ref } from 'vue';

/** The top of the page of a performer or a studio: pictures, name, favorite and facts. */
const { images, imageUrl, facts } = defineProps<{
  variant: 'performer' | 'studio';
  name: string;
  subheading?: string | null;
  aliases: string[];
  images: { id: string; url: string }[];
  /** Shown when there are no `images`. */
  imageUrl: string | null;
  isFavorite: boolean;
  favoriteBusy: boolean;
  flags: { label: string; warning?: boolean }[];
  /** Facts without a value are left out. */
  facts: Record<string, string | number | null>;
}>();
const emit = defineEmits<{ toggleFavorite: [] }>();

const index = ref(0);
const activeUrl = computed(() => (images[index.value] ?? images[0])?.url ?? imageUrl);
const knownFacts = computed(() =>
  Object.entries(facts).filter(([, value]) => value !== null && value !== ''),
);

function step(offset: 1 | -1): void {
  index.value = (index.value + offset + images.length) % images.length;
}
</script>

<template>
  <section class="hero-shell" :class="variant">
    <div
      v-if="activeUrl"
      class="hero-backdrop"
      :style="{ backgroundImage: `url(${JSON.stringify(activeUrl)})` }"
      aria-hidden="true"
    ></div>
    <div class="hero-shade" aria-hidden="true"></div>

    <div class="hero-layout">
      <div class="media-column">
        <div class="carousel-main">
          <img v-if="activeUrl" :src="activeUrl" :alt="name" />
          <div v-else class="carousel-placeholder" aria-hidden="true">
            {{ name.trim().charAt(0).toUpperCase() || '?' }}
          </div>
        </div>

        <template v-if="images.length > 1">
          <div class="carousel-controls">
            <button type="button" @click="step(-1)">Previous</button>
            <button type="button" @click="step(1)">Next</button>
          </div>

          <div class="carousel-thumbs">
            <button
              v-for="(image, i) in images"
              :key="image.id"
              type="button"
              class="thumb"
              :class="{ active: index === i }"
              :aria-current="index === i"
              @click="index = i"
            >
              <img :src="image.url" :alt="`${name} image ${i + 1}`" />
            </button>
          </div>
        </template>
      </div>

      <div class="hero-info">
        <div class="title-row">
          <h1>{{ name }}</h1>
          <button
            type="button"
            class="favorite-indicator"
            :class="{ active: isFavorite }"
            :disabled="favoriteBusy"
            :aria-busy="favoriteBusy"
            :aria-label="`${isFavorite ? 'Unfavorite' : 'Favorite'} ${variant}`"
            :title="`${isFavorite ? 'Unfavorite' : 'Favorite'} ${variant}`"
            @click="emit('toggleFavorite')"
          >
            <i :class="isFavorite ? 'pi pi-star-fill' : 'pi pi-star'" aria-hidden="true"></i>
          </button>
        </div>

        <p v-if="subheading" class="subheading">{{ subheading }}</p>
        <p v-if="aliases.length > 0" class="aliases">Also known as: {{ aliases.join(', ') }}</p>

        <div v-if="flags.length > 0" class="meta-flags">
          <span
            v-for="flag in flags"
            :key="flag.label"
            class="meta-chip"
            :class="{ warning: flag.warning }"
          >
            {{ flag.label }}
          </span>
        </div>

        <div v-if="knownFacts.length > 0" class="metadata-grid">
          <div v-for="[label, value] in knownFacts" :key="label" class="metadata-item">
            <span class="label">{{ label }}</span>
            <span class="value">{{ value }}</span>
          </div>
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped lang="scss">
h1,
p {
  margin: 0;
}

.hero-shell.performer {
  position: relative;
  border-radius: 16px;
  overflow: hidden;
  min-height: 560px;
  border: 1px solid var(--media-detail-hero-border);
  box-shadow: var(--media-detail-hero-shadow);
  background: var(--media-detail-hero-background);

  .hero-backdrop {
    position: absolute;
    inset: 0;
    background-size: cover;
    background-position: center 20%;
    transform: scale(1.06);
    opacity: 0.72;
  }

  .hero-shade {
    position: absolute;
    inset: 0;
    background: var(--media-detail-hero-shade);
  }

  .hero-layout {
    position: relative;
    z-index: 1;
    min-height: 560px;
    padding: 1.4rem 1.1rem 1.1rem;
    display: grid;
    grid-template-columns: minmax(230px, 360px) 1fr;
    gap: 1rem;
    color: var(--media-detail-text);
  }

  .media-column {
    display: grid;
    gap: 0.6rem;
    align-content: start;
  }

  .carousel-main {
    border-radius: 12px;
    overflow: hidden;
    border: 1px solid var(--media-detail-card-border);
    box-shadow: var(--media-detail-card-shadow);
    background: var(--media-detail-card-background);
  }

  .carousel-main img {
    width: 100%;
    aspect-ratio: 3 / 4;
    object-fit: cover;
    display: block;
  }

  .carousel-placeholder {
    width: 100%;
    aspect-ratio: 3 / 4;
    display: grid;
    place-items: center;
    font-size: 2rem;
    font-weight: 700;
    color: var(--media-detail-placeholder-text);
    background: var(--media-detail-placeholder-background);
  }

  .carousel-controls {
    display: flex;
    gap: 0.4rem;
  }

  .carousel-controls button {
    width: fit-content;
    padding: 0.42rem 0.72rem;
    border-radius: 6px;
    border: 1px solid var(--button-border);
    background: var(--button-bg);
    color: var(--button-text);
    cursor: pointer;
  }

  .carousel-thumbs {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(62px, 1fr));
    gap: 0.35rem;
  }

  .thumb {
    border: 1px solid var(--media-detail-subtle-surface-border);
    border-radius: 8px;
    overflow: hidden;
    padding: 0;
    background: var(--media-detail-subtle-surface-background);
    cursor: pointer;
  }

  .thumb img {
    width: 100%;
    aspect-ratio: 1 / 1;
    object-fit: cover;
    display: block;
  }

  .hero-info {
    display: grid;
    gap: 0.75rem;
    align-content: start;
  }

  .title-row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.62rem;
  }

  .title-row h1 {
    font-size: clamp(1.7rem, 5.3vw, 3rem);
    line-height: 1.05;
    text-wrap: balance;
    text-shadow: var(--media-detail-title-shadow);
  }

  .favorite-indicator {
    padding: 0.1rem 0.28rem;
    border: 1px solid var(--media-detail-subtle-action-border);
    border-radius: 999px;
    background: var(--media-detail-subtle-action-background);
    color: var(--media-detail-action-text);
    cursor: pointer;
  }

  .favorite-indicator i {
    font-size: 1.25rem;
  }

  .favorite-indicator.active {
    color: var(--media-gold);
    cursor: default;
  }

  .favorite-indicator:focus-visible {
    outline: 2px solid var(--focus-ring);
    outline-offset: 2px;
  }

  .favorite-indicator:disabled {
    opacity: 0.95;
  }

  .subheading {
    width: fit-content;
    font-size: 0.86rem;
    font-weight: 700;
    letter-spacing: 0.05em;
    text-transform: uppercase;
    color: var(--media-detail-kicker-text);
    background: var(--media-detail-kicker-background);
    border: 1px solid var(--media-detail-kicker-border);
    border-radius: 999px;
    padding: 0.2rem 0.64rem;
  }

  .aliases {
    color: var(--media-detail-muted-text);
    line-height: 1.48;
  }

  .meta-flags {
    display: flex;
    flex-wrap: wrap;
    gap: 0.4rem;
  }

  .meta-chip {
    border-radius: 999px;
    border: 1px solid var(--media-detail-chip-border);
    background: var(--media-detail-chip-background);
    color: var(--media-detail-chip-text);
    font-size: 0.75rem;
    font-weight: 600;
    padding: 0.16rem 0.52rem;
  }

  .metadata-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(170px, 1fr));
    gap: 0.5rem;
  }

  .metadata-item {
    padding: 0.45rem 0.52rem;
    border-radius: 8px;
    border: 1px solid var(--media-detail-subtle-surface-border);
    background: var(--media-detail-subtle-surface-background);
    display: grid;
  }

  .metadata-item .label {
    font-size: 0.67rem;
    text-transform: uppercase;
    letter-spacing: 0.04em;
    color: var(--media-detail-muted-text);
    font-weight: 700;
  }

  .metadata-item .value {
    font-size: 0.84rem;
    color: var(--media-detail-text);
  }

  @media (max-width: 1080px) {
    .hero-layout {
      grid-template-columns: 1fr;
    }
  }
}

.hero-shell.studio {
  position: relative;
  border-radius: 14px;
  border: 1px solid var(--border-subtle);
  overflow: hidden;
  background: var(--surface-2);

  .hero-backdrop {
    position: absolute;
    inset: 0;
    background-size: cover;
    background-position: center;
  }

  .hero-shade {
    position: absolute;
    inset: 0;
    background: linear-gradient(
      90deg,
      rgb(10 17 24 / 84%) 0%,
      rgb(10 17 24 / 55%) 54%,
      rgb(10 17 24 / 70%) 100%
    );
  }

  .hero-layout {
    position: relative;
    z-index: 1;
    display: grid;
    grid-template-columns: minmax(230px, 300px) minmax(0, 1fr);
    gap: 1rem;
    padding: 1rem;
  }

  .media-column {
    display: grid;
    gap: 0.55rem;
  }

  .carousel-main {
    border-radius: 11px;
    overflow: hidden;
    border: 1px solid rgb(220 233 246 / 35%);
    background: rgb(9 17 28 / 48%);
    aspect-ratio: 4 / 3;
  }

  .carousel-main img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    display: block;
  }

  .carousel-placeholder {
    width: 100%;
    height: 100%;
    display: grid;
    place-items: center;
    font-size: 1.8rem;
    font-weight: 700;
    color: var(--text-on-media);
  }

  .carousel-controls {
    display: flex;
    gap: 0.45rem;
  }

  .carousel-controls button {
    border-radius: 999px;
    border: 1px solid var(--border-strong);
    background: var(--surface-elevated);
    color: var(--text-primary);
    padding: 0.32rem 0.7rem;
    cursor: pointer;
  }

  .carousel-thumbs {
    display: flex;
    gap: 0.35rem;
    overflow-x: auto;
    padding-bottom: 0.15rem;
  }

  .thumb {
    border: 1px solid rgb(220 233 246 / 30%);
    border-radius: 8px;
    padding: 0;
    width: 3.8rem;
    min-width: 3.8rem;
    height: 2.6rem;
    overflow: hidden;
    background: rgb(7 14 24 / 40%);
    cursor: pointer;
  }

  .thumb img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    display: block;
  }

  .thumb.active {
    border-color: var(--focus-ring);
  }

  .hero-info {
    color: var(--text-on-media);
    display: grid;
    gap: 0.66rem;
    align-content: start;
  }

  .title-row {
    display: flex;
    align-items: center;
    gap: 0.55rem;
    justify-content: space-between;
  }

  .title-row h1 {
    font-size: clamp(1.5rem, 2.3vw, 2rem);
    line-height: 1.12;
    margin: 0;
  }

  .favorite-indicator {
    width: 2rem;
    height: 2rem;
    border-radius: 999px;
    border: 1px solid rgb(220 233 246 / 45%);
    background: rgb(7 14 24 / 60%);
    color: rgb(255 255 255 / 85%);
    display: grid;
    place-items: center;
    padding: 0;
    cursor: pointer;
  }

  .favorite-indicator.active {
    color: #ffcf4a;
  }

  .aliases {
    font-size: 0.9rem;
    color: color-mix(in srgb, var(--text-on-media) 85%, #c8d8ea);
  }

  .meta-flags {
    display: flex;
    flex-wrap: wrap;
    gap: 0.35rem;
  }

  .meta-chip {
    border-radius: 999px;
    border: 1px solid rgb(220 233 246 / 35%);
    background: rgb(10 22 34 / 62%);
    color: var(--text-on-media);
    padding: 0.2rem 0.55rem;
    font-size: 0.72rem;
  }

  .meta-chip.warning {
    border-color: var(--warning-border);
    background: color-mix(in srgb, var(--warning-bg) 85%, transparent);
    color: var(--text-primary);
  }

  .metadata-grid {
    display: grid;
    gap: 0.45rem;
    grid-template-columns: repeat(auto-fit, minmax(160px, 1fr));
  }

  .metadata-item {
    border: 1px solid rgb(220 233 246 / 28%);
    border-radius: 8px;
    background: rgb(10 22 34 / 56%);
    padding: 0.42rem 0.55rem;
    display: grid;
    gap: 0.16rem;
  }

  .metadata-item .label {
    font-size: 0.68rem;
    letter-spacing: 0.04em;
    text-transform: uppercase;
    color: color-mix(in srgb, var(--text-on-media) 80%, #b1c2d6);
  }

  .metadata-item .value {
    font-size: 0.86rem;
    color: var(--text-on-media);
  }

  @media (max-width: 980px) {
    .hero-layout {
      grid-template-columns: 1fr;
    }
  }
}
</style>
