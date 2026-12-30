<script setup lang="ts">
import ProgressSpinner from 'primevue/progressspinner';
import { computed, ref, shallowRef } from 'vue';
import type { SceneRequestContext } from '../../core/api/discover.types';
import type { HomeRailConfig } from '../../core/api/home.types';
import { useRuntimeHealthStore } from '../../core/api/runtime-health.store';
import { useSetupStore } from '../../core/api/setup.store';
import LoadError from '../../shared/feed/LoadError.vue';
import {
  buildReadinessPageAlert,
  firstUseEmptyStateCopy,
  initialIndexingGuidance,
} from '../../shared/readiness/readiness';
import SceneRequestDialog from '../../shared/scene-request/SceneRequestDialog.vue';
import HomeRail from './HomeRail.vue';
import RailEditor from './RailEditor.vue';
import { useHomeRails } from './use-home-rails';

const setup = useSetupStore();
const runtimeHealth = useRuntimeHealthStore();
const { rails, contents, loading, error, reload, show, markRequested } = useHomeRails();

const editorOpen = ref(false);
const requestedScene = shallowRef<SceneRequestContext | null>(null);

const enabledRails = computed(() => rails.value.filter((rail) => rail.enabled));
const customRailCount = computed(() => rails.value.filter(({ kind }) => kind === 'CUSTOM').length);
const loadedRails = computed(() =>
  enabledRails.value.flatMap((rail) => {
    const content = contents.value?.[rail.id];
    return content ? [{ rail, content }] : [];
  }),
);
/** Rails without scenes are left out, unless they failed. */
const shownRails = computed(() =>
  loadedRails.value.filter(({ content }) => content.items.length > 0 || content.error),
);
const sceneCount = computed(() =>
  loadedRails.value.reduce((count, { content }) => count + content.items.length, 0),
);

const alert = computed(() => buildReadinessPageAlert('home', setup.status, runtimeHealth.status));
const EMPTY = firstUseEmptyStateCopy('home');

function closeEditor(savedRails: HomeRailConfig[]): void {
  editorOpen.value = false;
  void show(savedRails);
}
</script>

<template>
  <div class="home-page">
    <main class="content app-page-shell app-page-shell--xl">
      <section class="hero-shell">
        <div class="hero-grid">
          <div class="hero-copy">
            <p class="eyebrow">Home</p>
            <h1>Your rails, now driven by saved scene filters.</h1>
            <p class="lede">
              Keep the built-in favorites rails, mix in your local library, add custom catalog scene
              rails, and shape Home into a personal browsing screen instead of a fixed landing page.
            </p>
            <div class="hero-actions app-action-row">
              <button
                type="button"
                class="hero-link secondary"
                :disabled="!contents"
                :aria-expanded="editorOpen"
                @click="editorOpen = true"
              >
                Customize Home
              </button>
              <RouterLink class="hero-link" to="/performers">Find Favorite Performers</RouterLink>
              <RouterLink class="hero-link secondary" to="/studios">
                Find Favorite Studios
              </RouterLink>
            </div>
          </div>

          <div class="hero-facts">
            <div class="fact-card">
              <span class="fact-label">Active Rails</span>
              <strong>{{ enabledRails.length }}</strong>
            </div>
            <div class="fact-card">
              <span class="fact-label">Custom Rails</span>
              <strong>{{ customRailCount }}</strong>
            </div>
            <div class="fact-card wide">
              <span class="fact-label">Scenes Loaded</span>
              <strong>{{ sceneCount }}</strong>
            </div>
          </div>
        </div>
      </section>

      <section
        v-if="alert"
        class="home-alert app-page-alert"
        data-testid="home-readiness-alert"
        role="status"
      >
        <div class="app-page-alert__copy">
          <p class="eyebrow">{{ alert.eyebrow }}</p>
          <h2>{{ alert.title }}</h2>
          <p>{{ alert.message }}</p>
        </div>
        <div class="home-alert-actions app-action-row">
          <RouterLink class="hero-link" to="/settings/integrations">Repair integrations</RouterLink>
          <RouterLink class="hero-link secondary" to="/settings/indexing">Open indexing</RouterLink>
        </div>
      </section>

      <LoadError v-if="error" :message="error" @retry="reload" />
      <div
        v-else-if="!contents"
        class="home-state app-state-block"
        role="status"
        aria-live="polite"
      >
        <ProgressSpinner
          class="app-blocking-spinner"
          stroke-width="4"
          :style="{ width: '2.15rem', height: '2.15rem' }"
        />
        <p>Loading your Home rails...</p>
      </div>

      <template v-if="contents">
        <RailEditor
          v-if="editorOpen"
          :rails="rails"
          @close="editorOpen = false"
          @saved="closeEditor"
          @changed="reload"
        />

        <div v-if="shownRails.length > 0" class="rail-stack">
          <HomeRail
            v-for="{ rail, content } in shownRails"
            :key="rail.id"
            :rail="rail"
            :content="content"
            @request="requestedScene = $event"
          />
        </div>
        <template v-else-if="!loading && !error">
          <section v-if="enabledRails.length === 0" class="home-state app-state-block">
            <h2>No Home rails are enabled</h2>
            <p>
              Turn at least one rail back on or create a custom rail to restore your personalized
              landing page.
            </p>
            <div class="empty-links app-action-row">
              <button type="button" class="hero-link" @click="editorOpen = true">Edit Rails</button>
            </div>
          </section>
          <section v-else class="home-state app-state-block">
            <h2>{{ EMPTY.title }}</h2>
            <p>
              {{
                alert
                  ? 'Home rails may be empty because required integrations are degraded. Repair integrations, then refresh Home to reload rail data.'
                  : EMPTY.message
              }}
            </p>
            <p>{{ initialIndexingGuidance() }}</p>
            <div class="empty-links app-action-row">
              <RouterLink class="hero-link" to="/scenes">Browse Scenes</RouterLink>
              <RouterLink class="hero-link secondary" to="/settings/indexing">
                Open Indexing
              </RouterLink>
              <RouterLink class="hero-link secondary" to="/library">Browse Library</RouterLink>
              <button type="button" class="hero-link secondary" @click="editorOpen = true">
                Customize Home
              </button>
            </div>
          </section>
        </template>
      </template>

      <SceneRequestDialog v-model:scene="requestedScene" @submitted="markRequested" />
    </main>
  </div>
</template>

<style scoped lang="scss">
@use './home-styles' as home;

.home-page {
  min-height: 100dvh;
  color: var(--text-primary);
  background:
    radial-gradient(
      circle at top right,
      color-mix(in srgb, var(--focus-ring) 22%, transparent),
      transparent 32%
    ),
    linear-gradient(
      180deg,
      color-mix(in srgb, var(--app-bg) 84%, var(--surface-raised)) 0%,
      color-mix(in srgb, var(--app-bg) 92%, var(--surface-2)) 25%,
      var(--app-bg) 62%
    );
}

h1,
h2,
p {
  margin: 0;
}

.hero-shell {
  position: relative;
  overflow: hidden;
  border-radius: 22px;
  border: 1px solid var(--surface-panel-hero-border);
  background: var(--surface-panel-hero-background);
  box-shadow: var(--surface-hero-shadow);
}

.hero-shell::before {
  content: '';
  position: absolute;
  inset: auto -8% -22% auto;
  width: 26rem;
  height: 26rem;
  border-radius: 50%;
  background: var(--surface-hero-orb);
  pointer-events: none;
}

.hero-grid {
  position: relative;
  z-index: 1;
  display: grid;
  grid-template-columns: minmax(0, 1.45fr) minmax(280px, 0.82fr);
  gap: 1rem;
  padding: 1.45rem 1.3rem;
  align-items: end;
}

.hero-copy {
  display: grid;
  gap: 0.75rem;
  max-width: 52rem;
}

.eyebrow,
.fact-label {
  @include home.eyebrow;
}

.hero-copy h1 {
  font-size: clamp(2rem, 5.3vw, 4.4rem);
  line-height: 0.96;
  text-wrap: balance;
}

.lede,
.home-state p {
  color: color-mix(in srgb, var(--text-primary) 78%, var(--text-muted));
}

.hero-actions,
.empty-links {
  gap: 0.55rem;
}

.hero-link {
  @include home.pill-button;
}

.hero-link.secondary {
  background: var(--surface-hero-button-secondary-background);
}

.hero-facts {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0.65rem;
}

.fact-card {
  display: grid;
  gap: 0.28rem;
  padding: 0.8rem 0.85rem;
  border-radius: 16px;
  border: 1px solid var(--surface-hero-glass-border);
  background: var(--surface-hero-glass-background);
  box-shadow: var(--surface-hero-glass-shadow);
  backdrop-filter: blur(12px);
}

.fact-card strong {
  font-size: 1.25rem;
  line-height: 1.05;
}

.fact-card.wide {
  grid-column: 1 / -1;
}

.home-state {
  margin-top: 1rem;
  --app-state-radius: 18px;
  --app-state-padding: 1rem;
}

.home-alert {
  margin-top: 1rem;
  --app-alert-radius: 8px;
}

.home-alert p:last-child {
  color: var(--text-muted);
  max-width: 70ch;
}

.home-alert-actions {
  align-self: center;
}

.rail-stack {
  margin-top: 1.1rem;
  display: grid;
  gap: 1.25rem;
}

@media (max-width: 920px) {
  .hero-grid {
    grid-template-columns: 1fr;
  }

  .hero-facts {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}

@media (max-width: 720px) {
  .hero-facts {
    grid-template-columns: 1fr;
  }
}

@media (max-width: 560px) {
  .content {
    padding-inline: 0.8rem;
  }

  .hero-grid {
    padding: 1.1rem 0.95rem;
  }
}
</style>
