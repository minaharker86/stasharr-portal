<script setup lang="ts">
import { useConfirm } from 'primevue/useconfirm';
import { computed, ref, shallowRef, watch } from 'vue';
import { deleteHomeRail, updateHomeRails } from '../../core/api/home.api';
import type { HomeRailConfig } from '../../core/api/home.types';
import { apiErrorMessage } from '../../core/api/http';
import { describeRail, kindLabel, labelOf, SOURCE_OPTIONS } from './home-rails';
import RailForm from './RailForm.vue';

/** Changes the order of the rails, turns them on or off, and manages custom rails. */
const { rails } = defineProps<{ rails: HomeRailConfig[] }>();
const emit = defineEmits<{
  close: [];
  saved: [rails: HomeRailConfig[]];
  /** A custom rail was created, changed or deleted. */
  changed: [];
}>();

const confirm = useConfirm();

/** The order and the enabled state are only saved together. */
const draft = shallowRef(rails);
watch(
  () => rails,
  () => (draft.value = rails),
);
const hasChanges = computed(
  () =>
    draft.value.length !== rails.length ||
    draft.value.some(({ id, enabled }, i) => id !== rails[i].id || enabled !== rails[i].enabled),
);

const saving = ref(false);
const deletingId = ref<string | null>(null);
const error = ref<string | null>(null);
/** The rail in the form, or `new`. */
const formRail = shallowRef<HomeRailConfig | 'new' | null>(null);

const busy = computed(() => saving.value || deletingId.value !== null);
// Reloading the rails would drop unsaved changes to the order, so only one kind of change is
// open at a time.
const canArrange = computed(() => !busy.value && !formRail.value);
const canEditRails = computed(() => canArrange.value && !hasChanges.value);

function move(index: number, offset: 1 | -1): void {
  const next = [...draft.value];
  next.splice(index + offset, 0, ...next.splice(index, 1));
  draft.value = next;
}

function setEnabled(id: string, enabled: boolean): void {
  draft.value = draft.value.map((rail) => (rail.id === id ? { ...rail, enabled } : rail));
}

async function save(): Promise<void> {
  saving.value = true;
  error.value = null;
  try {
    const payload = draft.value.map(({ id, enabled }) => ({ id, enabled }));
    emit('saved', await updateHomeRails({ rails: payload }));
  } catch (failure) {
    error.value = apiErrorMessage(failure, 'Unable to save Home rails right now.');
  } finally {
    saving.value = false;
  }
}

function askDelete(rail: HomeRailConfig): void {
  confirm.require({
    group: 'app-destructive',
    header: 'Delete Home Rail?',
    message: `Delete the Home rail "${rail.title}"?`,
    icon: 'pi pi-exclamation-triangle',
    rejectProps: { label: 'Cancel', text: true },
    acceptProps: { label: 'Delete rail', severity: 'danger' },
    accept: () => void remove(rail.id),
  });
}

async function remove(id: string): Promise<void> {
  deletingId.value = id;
  error.value = null;
  try {
    await deleteHomeRail(id);
    emit('changed');
  } catch (failure) {
    error.value = apiErrorMessage(failure, 'Unable to delete this Home rail right now.');
  } finally {
    deletingId.value = null;
  }
}

function onFormSaved(): void {
  formRail.value = null;
  emit('changed');
}
</script>

<template>
  <section class="editor-shell app-section-panel" aria-label="Customize Home rails">
    <div class="editor-head app-section-head">
      <div>
        <p class="eyebrow">Customize Home</p>
        <h2>Reorder built-ins and add custom Catalog or Stash scene rails</h2>
      </div>
      <div class="app-action-row">
        <button type="button" class="state-button secondary" @click="emit('close')">Close</button>
        <button
          type="button"
          class="state-button"
          :disabled="!hasChanges || !canArrange"
          @click="save"
        >
          {{ saving ? 'Saving...' : 'Save Order & Enabled State' }}
        </button>
      </div>
    </div>

    <p class="editor-note">
      Built-in rails stay fixed to their saved favorites or library query. Custom rails save their
      filter definition immediately when you create or edit them. Enable/disable and ordering
      changes are staged until you save this editor.
    </p>

    <p v-if="error" class="editor-error" role="alert">{{ error }}</p>

    <div class="editor-toolbar app-action-row">
      <button
        type="button"
        class="state-button"
        :disabled="!canEditRails"
        @click="formRail = 'new'"
      >
        Add Rail
      </button>
      <span v-if="hasChanges" class="toolbar-hint">
        Save or cancel ordering changes before editing custom rails.
      </span>
      <span v-else-if="formRail" class="toolbar-hint">
        Save or cancel the rail below before changing other rails.
      </span>
    </div>

    <div class="editor-list">
      <article
        v-for="(rail, index) in draft"
        :key="rail.id"
        class="editor-item"
        :data-testid="`rail-${rail.id}`"
      >
        <div class="editor-item-copy">
          <div class="editor-item-headline">
            <span class="rail-kind-pill">{{ kindLabel(rail) }}</span>
            <h3>{{ rail.title }}</h3>
          </div>
          <p>{{ rail.subtitle || 'No subtitle' }}</p>
          <div class="editor-summary-line">
            <span>{{ labelOf(SOURCE_OPTIONS, rail.source) }}</span>
            <span v-for="text in describeRail(rail)" :key="text">{{ text }}</span>
          </div>
        </div>

        <div class="editor-item-controls app-action-row">
          <label class="app-action-row">
            <input
              type="checkbox"
              :checked="rail.enabled"
              :disabled="!canArrange"
              :aria-label="`Show ${rail.title}`"
              @change="setEnabled(rail.id, ($event.target as HTMLInputElement).checked)"
            />
            <span>{{ rail.enabled ? 'Enabled' : 'Disabled' }}</span>
          </label>

          <div class="app-action-row">
            <button
              type="button"
              class="mini-button"
              :disabled="!canArrange || index === 0"
              @click="move(index, -1)"
            >
              Move Up
            </button>
            <button
              type="button"
              class="mini-button"
              :disabled="!canArrange || index === draft.length - 1"
              @click="move(index, 1)"
            >
              Move Down
            </button>
            <button
              v-if="rail.editable"
              type="button"
              class="mini-button"
              :disabled="!canEditRails"
              @click="formRail = rail"
            >
              Edit
            </button>
            <button
              v-if="rail.deletable"
              type="button"
              class="mini-button danger"
              :disabled="!canEditRails"
              @click="askDelete(rail)"
            >
              {{ deletingId === rail.id ? 'Deleting...' : 'Delete' }}
            </button>
          </div>
        </div>
      </article>
    </div>

    <RailForm
      v-if="formRail"
      :rail="formRail === 'new' ? null : formRail"
      @cancel="formRail = null"
      @saved="onFormSaved"
    />
  </section>
</template>

<style scoped lang="scss">
@use './home-styles' as home;

h2,
h3,
p {
  margin: 0;
}

.editor-shell {
  margin-top: 1rem;
  --app-section-radius: 18px;
  --app-section-padding: 1rem;
  --app-section-gap: 0.85rem;
  --app-section-border: 1px solid var(--surface-panel-tinted-border);
  --app-section-bg: var(--surface-panel-tinted-background);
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

.editor-error {
  color: var(--danger);
}

.editor-note,
.toolbar-hint {
  color: var(--text-muted);
}

.editor-toolbar {
  gap: 0.65rem;
}

.editor-list {
  display: grid;
  gap: 0.65rem;
}

.editor-item {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 0.8rem;
  padding: 0.8rem 0.85rem;
  border-radius: 14px;
  border: 1px solid var(--surface-panel-muted-border);
  background: var(--surface-panel-muted-background);
}

.editor-item-copy {
  display: grid;
  gap: 0.2rem;
}

.editor-item-headline {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem;
}

.editor-item-copy p {
  color: var(--text-muted);
}

.editor-summary-line {
  @include home.summary-line;
}

.rail-kind-pill {
  display: inline-flex;
  align-items: center;
  padding: 0.18rem 0.5rem;
  border-radius: 999px;
  border: 1px solid color-mix(in srgb, var(--border-strong) 70%, transparent);
  background: color-mix(in srgb, var(--surface-elevated) 86%, var(--surface-1));
  font-size: 0.72rem;
  text-transform: uppercase;
  letter-spacing: 0.06em;
}

.mini-button {
  padding: 0.38rem 0.62rem;
  border-radius: 999px;
  border: 1px solid var(--border-strong);
  background: var(--surface-elevated);
  color: var(--text-primary);
  cursor: pointer;
}

.mini-button.danger {
  border-color: color-mix(in srgb, var(--danger) 72%, transparent);
  color: color-mix(in srgb, var(--danger) 88%, white);
}

.mini-button:disabled,
.state-button:disabled {
  opacity: 0.55;
  cursor: default;
}

@media (max-width: 720px) {
  .editor-head,
  .editor-item,
  .editor-item-controls {
    flex-direction: column;
    align-items: start;
  }
}
</style>
