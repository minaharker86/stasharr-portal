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
  border-radius: var(--radius-panel);
  overflow: hidden;
  min-height: 560px;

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
    border-radius: var(--radius-card);
    overflow: hidden;
    border: 1px solid var(--card-ring);
    box-shadow: var(--shadow-lg);
    background: var(--media-detail-placeholder-background);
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
    border-radius: var(--radius-control);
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
    border: 1px solid var(--media-detail-glass-border);
    border-radius: var(--radius-control);
    overflow: hidden;
    padding: 0;
    background: var(--media-detail-glass-background);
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
    font-size: clamp(1.5rem, 4vw, 2.25rem);
    line-height: 1.05;
    text-wrap: balance;
    font-weight: 700;
  }

  .favorite-indicator {
    padding: 0.1rem 0.28rem;
    border: 1px solid var(--media-detail-glass-border);
    border-radius: 999px;
    background: var(--media-detail-glass-background);
    color: var(--media-detail-text);
    cursor: pointer;
  }

  .favorite-indicator i {
    font-size: 1.25rem;
  }

  .favorite-indicator.active {
    color: var(--warning-color);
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
    font-size: 1rem;
    font-weight: 400;
    color: var(--media-detail-muted-text);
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
    border: 1px solid var(--chip-border);
    background: var(--chip-bg);
    color: var(--chip-text);
    font-size: 0.75rem;
    font-weight: 600;
    padding: 0 0.5rem;
    line-height: 1.25rem;
  }

  .metadata-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(170px, 1fr));
    gap: 0.5rem;
  }

  .metadata-item {
    padding: 0.45rem 0.52rem;
    border-radius: var(--radius-panel);
    border: 1px solid var(--media-detail-glass-border);
    background: var(--media-detail-glass-background);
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
    overflow-wrap: anywhere;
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
  border-radius: var(--radius-panel);
  overflow: hidden;

  .hero-backdrop {
    position: absolute;
    inset: 0;
    background-size: cover;
    background-position: center;
  }

  .hero-shade {
    position: absolute;
    inset: 0;
    background: var(--media-detail-hero-shade);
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
    border-radius: var(--radius-card);
    overflow: hidden;
    border: 1px solid var(--card-ring);
    background: var(--media-detail-placeholder-background);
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
    color: var(--media-detail-placeholder-text);
  }

  .carousel-controls {
    display: flex;
    gap: 0.45rem;
  }

  .carousel-controls button {
    border-radius: var(--radius-control);
    border: 1px solid var(--button-border);
    background: var(--button-bg);
    color: var(--button-text);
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
    border: 1px solid var(--media-detail-glass-border);
    border-radius: var(--radius-control);
    padding: 0;
    width: 3.8rem;
    min-width: 3.8rem;
    height: 2.6rem;
    overflow: hidden;
    background: var(--media-detail-glass-background);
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
    color: var(--media-detail-text);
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
    font-size: clamp(1.5rem, 4vw, 2.25rem);
    line-height: 1.12;
    font-weight: 700;
  }

  .favorite-indicator {
    width: 2rem;
    height: 2rem;
    border-radius: 999px;
    border: 1px solid var(--media-detail-glass-border);
    background: var(--media-detail-glass-background);
    color: var(--media-detail-text);
    display: grid;
    place-items: center;
    padding: 0;
    cursor: pointer;
  }

  .favorite-indicator.active {
    color: var(--warning-color);
  }

  .aliases {
    font-size: 0.9rem;
    color: var(--media-detail-muted-text);
  }

  .meta-flags {
    display: flex;
    flex-wrap: wrap;
    gap: 0.35rem;
  }

  .meta-chip {
    border-radius: 999px;
    border: 1px solid var(--chip-border);
    background: var(--chip-bg);
    color: var(--chip-text);
    padding: 0 0.5rem;
    font-size: 0.75rem;
    font-weight: 600;
    line-height: 1.25rem;
  }

  .meta-chip.warning {
    border-color: var(--tone-warning-border);
    background: var(--tone-warning-background);
    color: var(--tone-warning-text);
  }

  .metadata-grid {
    display: grid;
    gap: 0.45rem;
    grid-template-columns: repeat(auto-fit, minmax(160px, 1fr));
  }

  .metadata-item {
    border: 1px solid var(--media-detail-glass-border);
    border-radius: var(--radius-panel);
    background: var(--media-detail-glass-background);
    padding: 0.42rem 0.55rem;
    display: grid;
    gap: 0.16rem;
  }

  .metadata-item .label {
    font-size: 0.68rem;
    letter-spacing: 0.04em;
    text-transform: uppercase;
    color: var(--media-detail-muted-text);
  }

  .metadata-item .value {
    overflow-wrap: anywhere;
    font-size: 0.86rem;
    color: var(--media-detail-text);
  }

  @media (max-width: 980px) {
    .hero-layout {
      grid-template-columns: 1fr;
    }
  }
}
</style>
