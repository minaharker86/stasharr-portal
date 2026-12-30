<script setup lang="ts">
import Button from 'primevue/button';
import Select from 'primevue/select';
import { computed, ref, shallowRef, watch } from 'vue';
import { useRoute } from 'vue-router';
import { favoritePerformer, favoriteStudio, getSceneDetails } from '../../core/api/discover.api';
import {
  isSceneStatusRequestable,
  type SceneRequestContext,
  type SceneTag,
} from '../../core/api/discover.types';
import FavoriteButton from '../../shared/favorites/FavoriteButton.vue';
import { useFavoriteToggle } from '../../shared/favorites/use-favorite-toggle';
import BlockingLoader from '../../shared/feed/BlockingLoader.vue';
import LoadError from '../../shared/feed/LoadError.vue';
import { formatGender } from '../../shared/performer-gender';
import SceneRequestDialog from '../../shared/scene-request/SceneRequestDialog.vue';
import SceneStatusBadge from '../../shared/scene-status/SceneStatusBadge.vue';
import { useStudioFavoritesStore } from '../../shared/studio-dialog/studio-favorites.store';
import StudioLink from '../../shared/studio-dialog/StudioLink.vue';
import { useBackLink } from '../../shared/use-back-link';
import { useResource } from '../../shared/use-resource';
import { lifecycleSteps, lifecycleSummary } from './scene-lifecycle';

const HERO_TAG_COUNT = 4;
const DESCRIPTION_LIMIT = 360;

/** The page is created again for another scene. */
const { stashId } = defineProps<{ stashId: string }>();

const route = useRoute();
const backLink = useBackLink({ to: '/scenes', label: 'Back to Scenes' });
const {
  data: scene,
  error,
  reload,
} = useResource(
  (signal) => getSceneDetails(stashId, signal),
  'Failed to load scene details from the API.',
);

const requested = shallowRef<SceneRequestContext | null>(null);

// --- Favorites ---

function setStudioFavorite(id: string, isFavorite: boolean): void {
  if (scene.value?.studioId === id) {
    scene.value = { ...scene.value, studioIsFavorite: isFavorite };
  }
}
const studioFavorites = useFavoriteToggle({
  subject: 'Studio',
  save: favoriteStudio,
  onChanged: setStudioFavorite,
});
const dialogFavorites = useStudioFavoritesStore();
watch(
  () => dialogFavorites.lastChange,
  (change) => change && setStudioFavorite(change.id, change.isFavorite),
);

const performerFavorites = useFavoriteToggle({
  subject: 'Performer',
  save: favoritePerformer,
  onChanged(id, isFavorite) {
    scene.value = scene.value && {
      ...scene.value,
      performers: scene.value.performers.map((performer) =>
        performer.id === id ? { ...performer, isFavorite } : performer,
      ),
    };
  },
});

// --- Links ---

const tagLink = ({ id, name }: SceneTag) => ({
  path: '/scenes',
  query: { tags: id, tagNames: name },
});

const copies = computed(() => (scene.value?.stash?.exists ? scene.value.stash.copies : []));
const chosenCopyId = ref<string | null>(null);
const copy = computed(
  () => copies.value.find(({ id }) => id === chosenCopyId.value) ?? copies.value[0],
);
const copyLinkLabel = computed(() =>
  copies.value.length > 1 ? `View in Stash (${copy.value?.label})` : 'View in Stash',
);
const whisparrUrl = computed(() =>
  scene.value?.whisparr?.exists ? scene.value.whisparr.viewUrl : null,
);
const requestable = computed(() => !!scene.value && isSceneStatusRequestable(scene.value.status));

// --- Text ---

const duration = computed(() => {
  const seconds = scene.value?.duration;
  if (!seconds || seconds <= 0) {
    return null;
  }
  const pad = (value: number) => Math.floor(value).toString().padStart(2, '0');
  return `${pad(seconds / 60)}:${pad(seconds % 60)}`;
});

const showAll = ref(false);
const description = computed(() => scene.value?.description?.replaceAll(/\s+/g, ' ').trim() ?? '');
const isLong = computed(() => description.value.length > DESCRIPTION_LIMIT);
const shownDescription = computed(() =>
  isLong.value && !showAll.value
    ? `${description.value.slice(0, DESCRIPTION_LIMIT - 3)}...`
    : description.value,
);
</script>

<template>
  <div class="scene-page">
    <main class="content app-page-shell">
      <RouterLink class="back-link app-back-link app-back-link--media" :to="backLink.to">
        {{ backLink.label }}
      </RouterLink>

      <LoadError v-if="error" :message="error" @retry="reload" />
      <BlockingLoader v-else-if="!scene">Loading scene details...</BlockingLoader>

      <template v-if="scene">
        <section class="hero-shell">
          <div
            v-if="scene.imageUrl"
            class="hero-backdrop"
            :style="{ backgroundImage: `url(${JSON.stringify(scene.imageUrl)})` }"
            aria-hidden="true"
          ></div>
          <div class="hero-shade" aria-hidden="true"></div>

          <div v-if="scene.studioImageUrl || scene.studioId" class="studio-affordance-cluster">
            <template v-if="scene.studioImageUrl">
              <StudioLink
                v-if="scene.studioId"
                class="studio-logo-overlay"
                :studio-id="scene.studioId"
                :aria-label="`View studio ${scene.studio ?? ''}`"
              >
                <img :src="scene.studioImageUrl" alt="" />
              </StudioLink>
              <a
                v-else-if="scene.studioUrl"
                class="studio-logo-overlay"
                :href="scene.studioUrl"
                target="_blank"
                rel="noopener noreferrer"
                :aria-label="`Open ${scene.studio?.trim() || 'studio'} in a new tab`"
              >
                <img :src="scene.studioImageUrl" alt="" />
              </a>
              <div v-else class="studio-logo-overlay" aria-hidden="true">
                <img :src="scene.studioImageUrl" alt="" />
              </div>
            </template>

            <FavoriteButton
              v-if="scene.studioId"
              class="studio-favorite-indicator"
              subject="studio"
              :name="scene.studio ?? ''"
              :is-favorite="scene.studioIsFavorite"
              :busy="studioFavorites.isBusy(scene.studioId)"
              @click="
                studioFavorites.toggle({ id: scene.studioId, isFavorite: scene.studioIsFavorite })
              "
            />
          </div>

          <div class="hero-layout">
            <div class="poster-card">
              <img
                v-if="scene.imageUrl"
                class="poster-image"
                :src="scene.imageUrl"
                :alt="scene.title"
              />
              <div v-else class="poster-image" aria-hidden="true"></div>
            </div>

            <div class="hero-info">
              <div class="title-row">
                <h1>{{ scene.title }}</h1>
                <SceneStatusBadge :status="scene.status" />
              </div>

              <p v-if="scene.releaseDate" class="release-subheading">{{ scene.releaseDate }}</p>

              <div class="meta-row">
                <span v-if="duration" class="meta-chip">{{ duration }}</span>
              </div>

              <div v-if="scene.tags.length > 0" class="hero-tags">
                <RouterLink
                  v-for="tag in scene.tags.slice(0, HERO_TAG_COUNT)"
                  :key="tag.id"
                  class="meta-chip tag-link"
                  :to="tagLink(tag)"
                  :aria-label="`Open scenes tagged ${tag.name}`"
                >
                  {{ tag.name }}
                </RouterLink>
              </div>

              <div v-if="copy || whisparrUrl || requestable" class="hero-actions app-action-row">
                <div v-if="copies.length > 1" class="stash-copy-selector">
                  <span id="scene-stash-copy-label">Stash Copies</span>
                  <Select
                    :model-value="copy?.id"
                    aria-labelledby="scene-stash-copy-label"
                    :options="copies"
                    option-label="label"
                    option-value="id"
                    overlay-class="app-overlay-panel"
                    @update:model-value="chosenCopyId = $event"
                  />
                </div>
                <Button
                  v-if="copy"
                  as="a"
                  class="external-action"
                  :href="copy.viewUrl"
                  target="_blank"
                  rel="noopener noreferrer"
                  :aria-label="`${copyLinkLabel} in a new tab`"
                  :title="`${copyLinkLabel} in a new tab`"
                >
                  <span>{{ copyLinkLabel }}</span>
                  <i class="pi pi-external-link external-action-icon" aria-hidden="true"></i>
                </Button>
                <Button
                  v-if="whisparrUrl"
                  as="a"
                  class="external-action"
                  :href="whisparrUrl"
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="View in Whisparr in a new tab"
                  title="View in Whisparr in a new tab"
                >
                  <span>View in Whisparr</span>
                  <i class="pi pi-external-link external-action-icon" aria-hidden="true"></i>
                </Button>
                <Button
                  v-if="requestable"
                  type="button"
                  class="request-button"
                  label="Request in Whisparr"
                  @click="requested = scene"
                />
              </div>

              <p v-if="scene.status.state === 'FAILED'" class="hero-action-helper">
                Resolve or retry this download in Whisparr.
              </p>
            </div>
          </div>
        </section>

        <div class="content-shell app-section-stack">
          <section class="app-section-panel">
            <h2>Lifecycle</h2>
            <p class="overview-text">{{ lifecycleSummary(scene) }}</p>

            <div class="lifecycle-grid">
              <article
                v-for="step in lifecycleSteps(scene)"
                :key="step.system"
                class="lifecycle-card"
              >
                <p class="overview-text">
                  <strong>{{ step.system }}</strong>
                </p>
                <p>
                  <strong>{{ step.title }}</strong>
                </p>
                <p class="overview-text">{{ step.detail }}</p>
              </article>
            </div>
          </section>

          <section v-if="description" class="overview-section app-section-panel">
            <h2>Overview</h2>
            <p class="overview-text">{{ shownDescription }}</p>
            <button
              v-if="isLong"
              type="button"
              class="description-toggle"
              :aria-expanded="showAll"
              @click="showAll = !showAll"
            >
              {{ showAll ? 'Show less' : 'Show more' }}
            </button>
          </section>

          <section v-if="scene.performers.length > 0" class="app-section-panel">
            <h2>Performers</h2>
            <div class="performer-grid">
              <article
                v-for="performer in scene.performers"
                :key="performer.id"
                class="performer-card"
              >
                <RouterLink
                  class="performer-link-stretch"
                  :to="{
                    path: `/performer/${encodeURIComponent(performer.id)}`,
                    query: { returnTo: route.fullPath },
                  }"
                  :aria-label="`View performer ${performer.name}`"
                />
                <FavoriteButton
                  class="performer-favorite"
                  subject="performer"
                  :name="performer.name"
                  :is-favorite="performer.isFavorite"
                  :busy="performerFavorites.isBusy(performer.id)"
                  @click="performerFavorites.toggle(performer)"
                />

                <img
                  v-if="performer.cardImageUrl ?? performer.imageUrl"
                  class="performer-image"
                  :src="(performer.cardImageUrl ?? performer.imageUrl)!"
                  :alt="performer.name"
                />
                <div v-else class="performer-image placeholder" aria-hidden="true">
                  {{ performer.name.trim().charAt(0).toUpperCase() || '?' }}
                </div>

                <div class="performer-meta">
                  <p class="performer-name">{{ performer.name }}</p>
                  <p v-if="performer.gender" class="performer-gender">
                    {{ formatGender(performer.gender) }}
                  </p>
                </div>
              </article>
            </div>
          </section>

          <section v-if="scene.tags.length > 0" class="app-section-panel">
            <h2>Tags</h2>
            <div class="app-chip-list">
              <RouterLink
                v-for="tag in scene.tags"
                :key="tag.id"
                class="app-chip tag-link"
                :to="tagLink(tag)"
                :aria-label="`Open scenes tagged ${tag.name}`"
              >
                {{ tag.name }}
              </RouterLink>
            </div>
          </section>
        </div>
      </template>

      <SceneRequestDialog v-model:scene="requested" @submitted="reload" />
    </main>
  </div>
</template>

<style scoped lang="scss">
.scene-page {
  min-height: 100dvh;
  color: var(--text-primary);
  background: linear-gradient(
    180deg,
    color-mix(in srgb, var(--app-bg) 84%, var(--surface-raised)) 0%,
    color-mix(in srgb, var(--app-bg) 92%, var(--surface-2)) 22%,
    var(--app-bg) 55%
  );
  font-family: var(--app-font-family);
}

.content {
  --app-page-max-width: min(1220px, 96vw);
  --app-page-padding-end: 2.2rem;
}

h1,
h2,
h3,
p {
  margin: 0;
}

.back-link {
  margin-bottom: 0.95rem;
}

.hero-shell {
  position: relative;
  border-radius: 16px;
  overflow: hidden;
  min-height: 500px;
  border: 1px solid var(--media-detail-hero-border);
  box-shadow: var(--media-detail-hero-shadow);
  background: var(--media-detail-hero-background);
}

.hero-backdrop {
  position: absolute;
  inset: 0;
  background-size: cover;
  background-position: center 20%;
  transform: scale(1.06);
  opacity: 0.74;
}

.hero-shade {
  position: absolute;
  inset: 0;
  background: var(--media-detail-hero-shade);
}

.studio-affordance-cluster {
  position: absolute;
  top: 0.85rem;
  right: 0.95rem;
  z-index: 2;
  display: inline-flex;
  align-items: center;
  gap: 0.42rem;
}

.studio-logo-overlay {
  height: 2.2rem;
  border-radius: 0.72rem;
  padding: 0.22rem 0.5rem;
  border: 1px solid var(--media-detail-glass-border);
  box-shadow:
    var(--media-detail-glass-shadow),
    inset 0 1px 0 rgb(255 255 255 / 24%);
  background: var(--media-detail-glass-background);
  display: flex;
  align-items: center;
  justify-content: center;
  backdrop-filter: blur(8px);
  text-decoration: none;
}

a.studio-logo-overlay:focus-visible {
  outline: 2px solid var(--focus-ring);
  outline-offset: 2px;
}

.studio-logo-overlay img {
  width: 100%;
  height: 100%;
  object-fit: contain;
  object-position: right center;
  filter: drop-shadow(0 1px 1px rgb(0 0 0 / 25%));
}

.studio-favorite-indicator,
.performer-favorite {
  width: 1.7rem;
  height: 1.7rem;
  display: grid;
  place-items: center;
  padding: 0;
  border: 1px solid var(--media-detail-subtle-action-border);
  border-radius: 999px;
  background: var(--media-detail-subtle-action-background);
  color: var(--media-detail-action-text);
  cursor: pointer;
}

.studio-favorite-indicator i,
.performer-favorite i {
  font-size: 0.95rem;
}

.studio-favorite-indicator.is-favorite,
.performer-favorite.is-favorite {
  color: var(--media-gold);
}

.studio-favorite-indicator:focus-visible,
.performer-favorite:focus-visible {
  outline: 2px solid var(--focus-ring);
  outline-offset: 2px;
}

.studio-favorite-indicator:disabled,
.performer-favorite:disabled {
  opacity: 0.75;
  cursor: wait;
}

.hero-layout {
  position: relative;
  z-index: 1;
  min-height: 500px;
  padding: 2rem 1.3rem 1.2rem;
  display: grid;
  grid-template-columns: minmax(210px, 280px) 1fr;
  align-items: end;
  gap: 1.2rem;
  color: var(--media-detail-text);
}

.poster-card {
  border-radius: 12px;
  overflow: hidden;
  border: 1px solid var(--media-detail-card-border);
  box-shadow: var(--media-detail-card-shadow);
  background: var(--media-detail-card-background);
}

.poster-image {
  width: 100%;
  aspect-ratio: 3 / 4;
  object-fit: cover;
  display: block;
  background: var(--media-detail-placeholder-background);
}

.hero-info {
  max-width: 760px;
  display: grid;
  gap: 0.78rem;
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

.release-subheading {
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

.meta-row {
  display: flex;
  flex-wrap: wrap;
  gap: 0.45rem;
}

.meta-chip {
  border-radius: 999px;
  border: 1px solid var(--media-detail-chip-border);
  background: var(--media-detail-chip-background);
  color: var(--media-detail-chip-text);
  font-size: 0.8rem;
  font-weight: 600;
  padding: 0.18rem 0.56rem;
}

.tag-link {
  color: inherit;
  text-decoration: none;
}

.tag-link:hover {
  border-color: color-mix(in srgb, var(--focus-ring) 62%, var(--media-detail-chip-border));
}

.tag-link:focus-visible {
  outline: 2px solid var(--focus-ring);
  outline-offset: 2px;
}

.hero-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 0.4rem;
}

.hero-actions {
  gap: 0.48rem;
}

.hero-actions :deep(.p-button) {
  text-decoration: none;
  border-radius: 8px;
  border: 1px solid var(--media-detail-action-border);
  background: var(--media-detail-action-background);
  color: var(--media-detail-action-text);
  font-size: 0.8rem;
  font-weight: 700;
  padding: 0.4rem 0.68rem;
  box-shadow: inset 0 1px 0 rgb(255 255 255 / 14%);
}

.hero-actions :deep(.p-button:not(:disabled):hover) {
  border-color: color-mix(in srgb, var(--focus-ring) 62%, var(--border-strong));
  background: color-mix(in srgb, var(--media-detail-action-background) 82%, var(--focus-ring) 18%);
}

.hero-actions :deep(.p-button:focus-visible) {
  outline: 2px solid var(--focus-ring);
  outline-offset: 2px;
}

.hero-actions .external-action {
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
  border-color: color-mix(in srgb, var(--focus-ring) 30%, var(--border-strong));
  background: color-mix(in srgb, var(--media-detail-action-background) 88%, var(--focus-ring) 12%);
}

.hero-actions .external-action:not(:disabled):hover {
  border-color: color-mix(in srgb, var(--focus-ring) 72%, var(--border-strong));
  background: color-mix(in srgb, var(--media-detail-action-background) 78%, var(--focus-ring) 22%);
}

.external-action-icon {
  font-size: 0.9em;
  font-weight: 700;
  opacity: 0.9;
}

.stash-copy-selector {
  display: inline-flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 0.35rem;
  color: var(--media-detail-action-text);
  font-size: 0.76rem;
  font-weight: 700;
}

.stash-copy-selector :deep(.p-select) {
  min-width: 10.8rem;
  border-radius: 8px;
  border-color: var(--media-detail-action-border);
  background: var(--media-detail-action-background);
  color: var(--media-detail-action-text);
  box-shadow: inset 0 1px 0 rgb(255 255 255 / 14%);
}

.stash-copy-selector :deep(.p-select-label) {
  color: var(--media-detail-action-text);
  font-size: 0.78rem;
  font-weight: 700;
}

.stash-copy-selector :deep(.p-select-dropdown) {
  color: var(--media-detail-action-text);
}

.stash-copy-selector :deep(.p-select.p-focus) {
  border-color: var(--focus-ring);
  box-shadow: 0 0 0 1px color-mix(in srgb, var(--focus-ring) 44%, transparent);
}

.request-button {
  font-size: 0.8rem;
  font-weight: 700;
}

.hero-action-helper {
  color: var(--media-detail-muted-text);
  line-height: 1.45;
  max-width: 36rem;
}

.description-toggle {
  width: fit-content;
  padding: 0.42rem 0.72rem;
  border-radius: 7px;
  border: 1px solid var(--button-border);
  background: var(--button-bg);
  color: var(--button-text);
  cursor: pointer;
}

.content-shell {
  margin-top: 0.9rem;
}

.lifecycle-grid {
  display: grid;
  gap: 0.75rem;
  grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
}

.lifecycle-card {
  display: grid;
  padding: 0.8rem;
  border: 1px solid var(--border-subtle);
  background: var(--surface-2);
}

.overview-text {
  color: var(--text-muted);
  line-height: 1.58;
}

.performer-grid {
  display: grid;
  gap: 0.75rem;
  grid-template-columns: repeat(auto-fill, minmax(165px, 1fr));
}

.performer-card {
  position: relative;
  border: 1px solid var(--border-subtle);
  border-radius: 10px;
  overflow: hidden;
  background: var(--surface-2);
  display: grid;
}

.performer-link-stretch {
  position: absolute;
  inset: 0;
  z-index: 0;
  border-radius: 10px;
}

.performer-link-stretch:focus-visible {
  outline: 2px solid var(--focus-ring);
  outline-offset: -2px;
}

.performer-favorite {
  position: absolute;
  top: 0.45rem;
  right: 0.5rem;
  z-index: 1;
}

.performer-image {
  width: 100%;
  aspect-ratio: 3 / 4;
  object-fit: cover;
  background: var(--surface-2);
}

.performer-image.placeholder {
  display: grid;
  place-items: center;
  font-size: 1.35rem;
  font-weight: 700;
  color: var(--media-detail-placeholder-text);
}

.performer-meta {
  padding: 0.55rem 0.6rem 0.62rem;
  display: grid;
  gap: 0.22rem;
}

.performer-name {
  font-weight: 600;
  line-height: 1.25;
}

.performer-gender {
  font-size: 0.82rem;
  color: var(--text-muted);
}

@media (max-width: 880px) {
  .hero-shell {
    min-height: 620px;
  }

  .hero-layout {
    grid-template-columns: 1fr;
    align-items: start;
    padding: 1.2rem 0.9rem 1rem;
    gap: 0.9rem;
  }

  .studio-affordance-cluster {
    top: 0.68rem;
    right: 0.68rem;
    gap: 0.35rem;
  }

  .studio-logo-overlay {
    height: 1.95rem;
  }

  .studio-favorite-indicator {
    width: 1.62rem;
    height: 1.62rem;
    font-size: 0.94rem;
  }
}
</style>
