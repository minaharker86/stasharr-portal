<script setup lang="ts">
import Message from 'primevue/message';
import Select from 'primevue/select';
import { computed, reactive, ref, watch } from 'vue';
import { searchSceneTags } from '../../core/api/discover.api';
import type { SceneFeedSort } from '../../core/api/discover.types';
import {
  createHomeRail,
  searchStashStudios,
  searchStashTags,
  updateHomeRail,
} from '../../core/api/home.api';
import type {
  HomeRailConfig,
  HomeRailSource,
  HomeStashSceneSort,
  SaveHomeRailPayload,
} from '../../core/api/home.types';
import { apiErrorMessage } from '../../core/api/http';
import NamedIdPicker from '../../shared/filters/NamedIdPicker.vue';
import { TAG_MODE_OPTIONS, type FavoritesChoice } from '../../shared/filters/scene-options';
import StudioNetworkPicker from '../../shared/filters/StudioNetworkPicker.vue';
import type { NamedId } from '../../shared/route-query';
import {
  DIRECTION_OPTIONS,
  FAVORITES_OPTIONS,
  LOCAL_FAVORITES,
  railStudios,
  railTags,
  SORT_OPTIONS,
  SOURCE_OPTIONS,
} from './home-rails';

// The limits match the DTO of the API.
const LIMIT = { min: 6, max: 30, default: 16 };

/** Creates a custom rail, or changes the given one. */
const { rail } = defineProps<{ rail: HomeRailConfig | null }>();
const emit = defineEmits<{ cancel: []; saved: [] }>();

const config = rail?.config;
const catalogConfig = rail?.source === 'STASHDB' ? rail.config : null;
const stashConfig = rail?.source === 'STASH' ? rail.config : null;
const form = reactive({
  source: (rail?.source ?? 'STASHDB') as HomeRailSource,
  title: rail?.title ?? '',
  subtitle: rail?.subtitle ?? '',
  enabled: rail?.enabled ?? true,
  /** Empty when the field is empty. */
  limit: (config?.limit ?? LIMIT.default) as number | '',
  sort: (config?.sort ?? 'DATE') as SceneFeedSort | HomeStashSceneSort,
  direction: config?.direction ?? 'DESC',
  tagMode: config?.tagMode ?? 'OR',
  tags: (rail ? railTags(rail) : []) as NamedId[],
  studios: (rail ? railStudios(rail) : []) as NamedId[],
  // Only for the catalog
  favorites: (catalogConfig?.favorites ?? 'NONE') as FavoritesChoice,
  // Only for the local library
  titleQuery: stashConfig?.titleQuery ?? '',
  favoritePerformersOnly: stashConfig?.favoritePerformersOnly ?? false,
  favoriteStudiosOnly: stashConfig?.favoriteStudiosOnly ?? false,
  favoriteTagsOnly: stashConfig?.favoriteTagsOnly ?? false,
});

const isStash = computed(() => form.source === 'STASH');
// The two sources have different tags, studios and orders.
watch(
  () => form.source,
  (source) => {
    form.sort = SORT_OPTIONS[source][0].value;
    form.tags = [];
    form.studios = [];
  },
);

const showErrors = ref(false);
const saving = ref(false);
const saveError = ref<string | null>(null);
const errors = computed(() => ({
  title: form.title.trim() ? null : 'A title is required for custom Home rails.',
  limit:
    Number.isInteger(form.limit) &&
    Number(form.limit) >= LIMIT.min &&
    Number(form.limit) <= LIMIT.max
      ? null
      : `The item limit must be a whole number from ${LIMIT.min} to ${LIMIT.max}.`,
}));

function toPayload(): SaveHomeRailPayload {
  const shared = {
    direction: form.direction,
    tagIds: form.tags.map(({ id }) => id),
    tagNames: form.tags.map(({ name }) => name),
    tagMode: form.tags.length > 0 ? form.tagMode : null,
    studioIds: form.studios.map(({ id }) => id),
    studioNames: form.studios.map(({ name }) => name),
    limit: Number(form.limit),
  };
  return {
    source: form.source,
    title: form.title.trim(),
    subtitle: form.subtitle.trim() || null,
    enabled: form.enabled,
    config: isStash.value
      ? {
          ...shared,
          sort: form.sort as HomeStashSceneSort,
          titleQuery: form.titleQuery.trim() || null,
          favoritePerformersOnly: form.favoritePerformersOnly,
          favoriteStudiosOnly: form.favoriteStudiosOnly,
          favoriteTagsOnly: form.favoriteTagsOnly,
        }
      : {
          ...shared,
          sort: form.sort as SceneFeedSort,
          favorites: form.favorites === 'NONE' ? null : form.favorites,
        },
  };
}

async function submit(): Promise<void> {
  if (saving.value) {
    return;
  }
  showErrors.value = true;
  saveError.value = null;
  if (errors.value.title || errors.value.limit) {
    return;
  }

  saving.value = true;
  try {
    await (rail ? updateHomeRail(rail.id, toPayload()) : createHomeRail(toPayload()));
    emit('saved');
  } catch (error) {
    saveError.value = apiErrorMessage(error, 'Unable to save this Home rail right now.');
  } finally {
    saving.value = false;
  }
}
</script>

<template>
  <form
    class="rail-form-shell app-section-panel app-control-shell"
    novalidate
    @submit.prevent="submit"
  >
    <div class="rail-form-head app-section-head">
      <div>
        <p class="eyebrow">{{ rail ? 'Edit Rail' : 'Add Rail' }}</p>
        <h3>{{ rail ? 'Update custom Home scene rail' : 'Create a custom Home scene rail' }}</h3>
      </div>
      <div class="app-action-row">
        <button type="button" class="state-button secondary" @click="emit('cancel')">Cancel</button>
        <button type="submit" class="state-button" :disabled="saving">
          {{ saving ? 'Saving...' : rail ? 'Update Rail' : 'Create Rail' }}
        </button>
      </div>
    </div>

    <template v-if="showErrors">
      <Message v-if="errors.title" severity="error">{{ errors.title }}</Message>
      <Message v-if="errors.limit" severity="error">{{ errors.limit }}</Message>
    </template>
    <Message v-if="saveError" severity="error">{{ saveError }}</Message>

    <div class="rail-form-grid">
      <div class="app-control-field">
        <span id="home-rail-source-label" class="app-control-label">Source</span>
        <Select
          v-model="form.source"
          aria-labelledby="home-rail-source-label"
          :options="SOURCE_OPTIONS"
          option-label="label"
          option-value="value"
          overlay-class="app-overlay-panel"
          :disabled="!!rail"
        />
      </div>

      <p v-if="rail" class="editor-note">
        Source is fixed after creation. Create a new rail if you want to switch between Catalog and
        Stash.
      </p>

      <label class="app-control-field">
        <span class="app-control-label">Title</span>
        <input
          v-model="form.title"
          class="app-control-input"
          name="title"
          type="text"
          :aria-invalid="showErrors && !!errors.title"
          :placeholder="
            isStash
              ? 'Newest Library Scenes, Recently Updated Library...'
              : 'Weekend queue, New tags, Favorite studios...'
          "
        />
      </label>

      <label class="app-control-field">
        <span class="app-control-label">Subtitle</span>
        <input
          v-model="form.subtitle"
          class="app-control-input"
          name="subtitle"
          type="text"
          placeholder="Optional context for this rail"
        />
      </label>

      <div class="checkbox-field app-control-field">
        <span id="home-rail-enabled-label" class="app-control-label">Enabled</span>
        <label class="toggle-inline">
          <input v-model="form.enabled" type="checkbox" aria-labelledby="home-rail-enabled-label" />
          <span>{{ form.enabled ? 'Enabled' : 'Disabled' }}</span>
        </label>
      </div>

      <label class="app-control-field">
        <span class="app-control-label">Item Limit</span>
        <input
          v-model.number="form.limit"
          class="app-control-input"
          name="limit"
          type="number"
          :min="LIMIT.min"
          :max="LIMIT.max"
          step="1"
          :aria-invalid="showErrors && !!errors.limit"
        />
      </label>

      <div class="app-control-field">
        <span id="home-rail-sort-label" class="app-control-label">Sort</span>
        <Select
          v-model="form.sort"
          aria-labelledby="home-rail-sort-label"
          :options="SORT_OPTIONS[form.source]"
          option-label="label"
          option-value="value"
          overlay-class="app-overlay-panel"
        />
      </div>

      <div class="app-control-field">
        <span id="home-rail-direction-label" class="app-control-label">Direction</span>
        <Select
          v-model="form.direction"
          aria-labelledby="home-rail-direction-label"
          :options="DIRECTION_OPTIONS"
          option-label="label"
          option-value="value"
          overlay-class="app-overlay-panel"
        />
      </div>

      <label v-if="isStash" class="app-control-field">
        <span class="app-control-label">Title Contains</span>
        <input
          v-model="form.titleQuery"
          class="app-control-input"
          name="titleQuery"
          type="text"
          placeholder="Newest scenes, anthology, archive..."
        />
      </label>
      <div v-else class="app-control-field">
        <span id="home-rail-favorites-label" class="app-control-label">Favorites</span>
        <Select
          v-model="form.favorites"
          aria-labelledby="home-rail-favorites-label"
          :options="FAVORITES_OPTIONS"
          option-label="label"
          option-value="value"
          overlay-class="app-overlay-panel"
        />
      </div>

      <div class="app-control-field">
        <span id="home-rail-tag-mode-label" class="app-control-label">Tag Mode</span>
        <Select
          v-model="form.tagMode"
          aria-labelledby="home-rail-tag-mode-label"
          :options="TAG_MODE_OPTIONS"
          option-label="label"
          option-value="value"
          overlay-class="app-overlay-panel"
        />
      </div>
    </div>

    <!-- The key gives each source its own search. -->
    <div :key="form.source" class="rail-form-pickers">
      <div class="app-control-field">
        <span id="home-rail-tags-label" class="app-control-label">Tags</span>
        <NamedIdPicker
          v-model="form.tags"
          :search="isStash ? searchStashTags : searchSceneTags"
          :subject="isStash ? 'local tags' : 'tags'"
          aria-labelledby="home-rail-tags-label"
          :filter-placeholder="isStash ? 'Search local tags' : 'Search tags'"
          :placeholder="isStash ? 'Select local-library tags' : 'Select matching tags'"
        />
      </div>

      <div class="app-control-field">
        <span id="home-rail-studios-label" class="app-control-label">Studios</span>
        <StudioNetworkPicker
          v-if="isStash"
          v-model="form.studios"
          :search="searchStashStudios"
          subject="local studios"
          aria-labelledby="home-rail-studios-label"
          filter-placeholder="Search local studios"
          placeholder="Choose local studios"
        />
        <StudioNetworkPicker
          v-else
          v-model="form.studios"
          aria-labelledby="home-rail-studios-label"
        />
      </div>
    </div>

    <template v-if="isStash">
      <div class="rail-form-grid">
        <div
          v-for="{ key, label } in LOCAL_FAVORITES"
          :key="key"
          class="checkbox-field app-control-field"
        >
          <span :id="`home-rail-${key}-label`" class="app-control-label">Only {{ label }}</span>
          <label class="toggle-inline">
            <input
              v-model="form[key]"
              type="checkbox"
              :aria-labelledby="`home-rail-${key}-label`"
            />
            <span>{{ form[key] ? 'Enabled' : 'Disabled' }}</span>
          </label>
        </div>
      </div>

      <p class="editor-note">
        Stash rails use your local library filters only, including title search, local tags, local
        studios, and favorite performer, studio, or tag toggles.
      </p>
    </template>
  </form>
</template>

<style scoped lang="scss">
@use './home-styles' as home;

h3,
p {
  margin: 0;
}

.rail-form-shell {
  margin-top: 0.35rem;
  --app-section-gap: 0.9rem;
  --app-section-padding: 1rem;
  --app-section-radius: 16px;
  --app-section-border: 1px solid var(--surface-panel-hero-border);
  --app-section-bg: var(--surface-panel-hero-background);
  --app-control-height: 3rem;
  --app-control-radius: 12px;
  --app-control-border: color-mix(in srgb, var(--border-strong) 76%, transparent);
  --app-control-bg: color-mix(in srgb, var(--surface-elevated) 92%, var(--surface-1));
}

.eyebrow {
  @include home.eyebrow;
}

.state-button {
  @include home.pill-button;
}

.state-button.secondary {
  background: var(--surface-hero-button-secondary-background);
}

.state-button:disabled {
  opacity: 0.55;
  cursor: default;
}

.editor-note {
  color: var(--text-muted);
}

.rail-form-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 0.8rem;
}

.rail-form-pickers {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0.8rem;
}

.rail-form-shell .app-control-field {
  gap: 0.45rem;
}

.rail-form-shell .app-control-label {
  font-size: 0.8rem;
  font-weight: 700;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  color: color-mix(in srgb, var(--focus-ring) 72%, var(--text-primary));
}

.rail-form-shell .app-control-input {
  padding: 0.72rem 0.8rem;
}

.checkbox-field {
  align-content: start;
}

.toggle-inline {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  color: var(--text-primary);
}

@media (max-width: 720px) {
  .rail-form-head {
    flex-direction: column;
    align-items: start;
  }

  .rail-form-grid,
  .rail-form-pickers {
    grid-template-columns: 1fr;
  }
}
</style>
