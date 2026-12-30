<script setup lang="ts">
import Button from 'primevue/button';
import Dialog from 'primevue/dialog';
import Message from 'primevue/message';
import MultiSelect from 'primevue/multiselect';
import ProgressSpinner from 'primevue/progressspinner';
import Select from 'primevue/select';
import ToggleSwitch from 'primevue/toggleswitch';
import { blockBodyScroll } from 'primevue/utils';
import { computed, onScopeDispose, onUnmounted, reactive, ref, shallowRef, watch } from 'vue';
import { getSceneRequestOptions, submitSceneRequest } from '../../core/api/discover.api';
import type { SceneRequestContext, SceneRequestOptions } from '../../core/api/discover.types';
import { apiErrorMessage } from '../../core/api/http';
import { useNotifications } from '../../core/notifications/use-notifications';
import { useStudioDialog } from '../studio-dialog/use-studio-dialog';

const OVERLAY_CLASS = 'app-overlay-panel app-overlay-panel--comfortable';
const BREAKPOINTS = { '960px': '94vw', '640px': '98vw' };

/** The scenes to request, all with the same options. The dialog is open while there are any. */
const scenes = defineModel<SceneRequestContext[]>('scenes', { required: true });
/** Emitted for each scene as soon as it has been requested. */
const emit = defineEmits<{ submitted: [sceneId: string] }>();
const notifications = useNotifications();
const { studioId: openStudioId } = useStudioDialog();

/** Stays set while the dialog fades out. */
const shownScenes = shallowRef(scenes.value);
const isBulk = computed(() => shownScenes.value.length > 1);
const options = shallowRef<SceneRequestOptions | null>(null);
const optionsError = ref<string | null>(null);
const submitting = ref(false);
const showErrors = ref(false);
const form = reactive({
  monitored: true,
  searchForMovie: true,
  rootFolderPath: '',
  qualityProfileId: null as number | null,
  tags: [] as number[],
});
let optionsRequest: AbortController | null = null;
let unmounted = false;

/** Scenes that no request was sent for yet. */
const untried = shallowRef<SceneRequestContext[]>([]);
const failures = shallowRef<{ scene: SceneRequestContext; message: string }[]>([]);
/**
 * What the next submit sends. Failed scenes wait for the others, because sending one again can
 * override an exclusion in Whisparr and has to be a separate choice.
 */
const pending = computed(() =>
  untried.value.length > 0 ? untried.value : failures.value.map(({ scene }) => scene),
);
const requestedCount = ref(0);
const batchSize = ref(0);
const attempted = ref(0);
const stopping = ref(false);

const submitLabel = computed(() => {
  if (submitting.value) {
    return 'Submitting...';
  }
  if (!isBulk.value) {
    return 'Submit Request';
  }
  if (untried.value.length === 0) {
    return `Retry Failed (${failures.value.length})`;
  }
  return untried.value.length === shownScenes.value.length
    ? `Request ${untried.value.length} Scenes`
    : `Request Remaining (${untried.value.length})`;
});
/** How far a request for several scenes has come. */
const progress = computed(() => {
  if (!isBulk.value) {
    return '';
  }
  if (submitting.value) {
    const current = Math.min(attempted.value + 1, batchSize.value);
    return `Requesting ${current} of ${batchSize.value}`;
  }
  return requestedCount.value > 0 || failures.value.length > 0
    ? `${requestedCount.value} of ${shownScenes.value.length} scenes requested`
    : '';
});

const rootFolders = computed(() =>
  (options.value?.rootFolders ?? []).map(({ path, accessible }) => ({
    label: accessible ? path : `${path} (Unavailable)`,
    value: path,
    disabled: !accessible,
  })),
);

// The rules match the API's SubmitSceneRequestDto.
const rootFolderError = computed(() => {
  if (form.rootFolderPath) {
    return null;
  }
  return rootFolders.value.length > 0
    ? 'Select a root folder.'
    : 'Whisparr has no root folder. Add one there, then open this dialog again.';
});
const qualityProfileError = computed(() => {
  if (form.qualityProfileId) {
    return null;
  }
  return options.value?.qualityProfiles.length
    ? 'Select a quality profile.'
    : 'Whisparr has no quality profile. Add one there, then open this dialog again.';
});

watch(
  scenes,
  (next) => {
    if (next.length > 0) {
      shownScenes.value = next;
      untried.value = next;
      failures.value = [];
      requestedCount.value = 0;
    }
    // The options are the same for every scene.
    void loadOptions(next[0]?.id);
  },
  { immediate: true },
);
onScopeDispose(() => optionsRequest?.abort());

async function loadOptions(sceneId: string | undefined): Promise<void> {
  optionsRequest?.abort();
  if (!sceneId) {
    return;
  }

  const request = (optionsRequest = new AbortController());
  options.value = null;
  optionsError.value = null;
  showErrors.value = false;
  try {
    const loaded = await getSceneRequestOptions(sceneId, request.signal);
    if (request.signal.aborted) {
      return;
    }
    const folder = loaded.rootFolders.find(({ accessible }) => accessible) ?? loaded.rootFolders[0];
    Object.assign(form, {
      ...loaded.defaults,
      rootFolderPath: folder?.path ?? '',
      qualityProfileId: loaded.qualityProfiles[0]?.id ?? null,
      tags: [],
    });
    options.value = loaded;
  } catch (error) {
    if (!request.signal.aborted) {
      optionsError.value = apiErrorMessage(error, 'Failed to load request options from the API.');
    }
  }
}

/**
 * PrimeVue lets the page scroll again when any dialog closes or is removed. The page has to stay
 * locked while the studio dialog is open around this one.
 */
function keepPageLocked(): void {
  if (openStudioId.value !== null) {
    blockBodyScroll();
  }
}
onUnmounted(() => {
  unmounted = true;
  stopping.value = true;
  keepPageLocked();
});

function close(): void {
  if (!submitting.value) {
    scenes.value = [];
  }
}

/**
 * Requests the scenes one after the other. Whisparr can also add several at once, but then a scene
 * that it refuses stops all of them.
 */
async function submit(): Promise<void> {
  const batch = pending.value;
  if (submitting.value || batch.length === 0) {
    return;
  }

  showErrors.value = true;
  const { qualityProfileId } = form;
  if (rootFolderError.value || !qualityProfileId) {
    return;
  }

  const payload = { ...form, qualityProfileId, tags: [...form.tags] };
  const batchIds = new Set(batch.map(({ id }) => id));
  failures.value = failures.value.filter((failure) => !batchIds.has(failure.scene.id));
  batchSize.value = batch.length;
  attempted.value = 0;
  stopping.value = false;
  submitting.value = true;
  for (const scene of batch) {
    try {
      await submitSceneRequest(scene.id, payload);
      requestedCount.value += 1;
      emit('submitted', scene.id);
    } catch (error) {
      const message = apiErrorMessage(error, 'Failed to submit request to the API.');
      failures.value = [...failures.value, { scene, message }];
    }
    attempted.value += 1;
    if (stopping.value) {
      break;
    }
  }
  untried.value = batch.slice(attempted.value);
  submitting.value = false;

  if (pending.value.length === 0) {
    notifications.success(
      isBulk.value
        ? `${requestedCount.value} scene requests submitted to Whisparr`
        : 'Scene request submitted to Whisparr',
      'Track progress on Acquisition.',
    );
    scenes.value = [];
  } else if (unmounted) {
    // The dialog can no longer show what is missing.
    notifications.info(
      `${requestedCount.value} of ${shownScenes.value.length} scene requests submitted`,
      'The rest were not requested.',
    );
  }
}
</script>

<template>
  <div class="request-dialog-host">
    <Dialog
      :visible="scenes.length > 0"
      class="request-dialog"
      aria-labelledby="request-dialog-title"
      append-to="self"
      modal
      :show-header="false"
      :draggable="false"
      :dismissable-mask="!submitting"
      :close-on-escape="!submitting"
      :breakpoints="BREAKPOINTS"
      :style="{ width: 'min(760px, 96vw)', maxHeight: 'min(86dvh, 780px)' }"
      :pt="{ mask: { class: 'request-dialog-mask' } }"
      @update:visible="close"
      @after-hide="keepPageLocked"
    >
      <div class="request-modal-shell">
        <div
          v-if="shownScenes[0]?.imageUrl"
          class="request-modal-art"
          :style="{ backgroundImage: `url(${JSON.stringify(shownScenes[0].imageUrl)})` }"
          aria-hidden="true"
        ></div>
        <div class="request-modal-shade" aria-hidden="true"></div>

        <div class="request-modal-content">
          <header class="request-modal-header">
            <div>
              <h2 id="request-dialog-title">Request in Whisparr</h2>
              <p v-if="isBulk">{{ shownScenes.length }} scenes, all with the options below</p>
              <p v-else-if="shownScenes[0]?.title">{{ shownScenes[0].title }}</p>
            </div>
            <Button
              class="close-modal"
              label="Close"
              autofocus
              :disabled="submitting"
              @click="close"
            />
          </header>

          <div class="request-modal-body">
            <Message v-if="optionsError" severity="error" class="app-inline-message">
              {{ optionsError }}
            </Message>

            <div
              v-else-if="!options"
              class="app-blocking-loader app-blocking-loader--modal"
              role="status"
              aria-live="polite"
            >
              <ProgressSpinner
                class="app-blocking-spinner"
                stroke-width="4"
                :style="{ width: '2rem', height: '2rem' }"
              />
              <p>Loading request options...</p>
            </div>

            <form v-else novalidate @submit.prevent="submit">
              <div class="field">
                <span id="request-root-folder-label">Root Folder</span>
                <Select
                  v-model="form.rootFolderPath"
                  aria-labelledby="request-root-folder-label"
                  :options="rootFolders"
                  option-label="label"
                  option-value="value"
                  option-disabled="disabled"
                  :overlay-class="OVERLAY_CLASS"
                  scroll-height="16rem"
                  placeholder="Select a root folder"
                  :invalid="showErrors && !!rootFolderError"
                />
                <Message
                  v-if="showErrors && rootFolderError"
                  severity="error"
                  class="app-inline-message"
                >
                  {{ rootFolderError }}
                </Message>
              </div>

              <div class="field">
                <span id="request-quality-profile-label">Quality Profile</span>
                <Select
                  v-model="form.qualityProfileId"
                  aria-labelledby="request-quality-profile-label"
                  :options="options.qualityProfiles"
                  option-label="name"
                  option-value="id"
                  :overlay-class="OVERLAY_CLASS"
                  scroll-height="16rem"
                  placeholder="Select a quality profile"
                  :invalid="showErrors && !!qualityProfileError"
                />
                <Message
                  v-if="showErrors && qualityProfileError"
                  severity="error"
                  class="app-inline-message"
                >
                  {{ qualityProfileError }}
                </Message>
              </div>

              <div class="checks">
                <label class="toggle-field" for="request-monitored">
                  <ToggleSwitch v-model="form.monitored" input-id="request-monitored" />
                  <span>Monitored</span>
                </label>
                <label class="toggle-field" for="request-search-now">
                  <ToggleSwitch v-model="form.searchForMovie" input-id="request-search-now" />
                  <span>Search Immediately</span>
                </label>
              </div>

              <div v-if="options.tags.length > 0" class="field">
                <span id="request-tags-label">Tags</span>
                <MultiSelect
                  v-model="form.tags"
                  aria-labelledby="request-tags-label"
                  :options="options.tags"
                  option-label="label"
                  option-value="id"
                  :overlay-class="OVERLAY_CLASS"
                  scroll-height="16rem"
                  :show-toggle-all="false"
                  :max-selected-labels="3"
                  display="chip"
                  placeholder="Select tags"
                />
              </div>

              <p v-if="isBulk" class="request-progress" role="status">{{ progress }}</p>

              <Message v-if="failures.length > 0" severity="error" class="app-inline-message">
                <ul v-if="isBulk" class="request-failures">
                  <li v-for="{ scene, message } in failures" :key="scene.id">
                    <strong>{{ scene.title }}</strong
                    >: {{ message }}
                  </li>
                </ul>
                <template v-else>{{ failures[0]?.message }}</template>
              </Message>

              <div class="request-actions">
                <Button type="submit" :disabled="submitting" :label="submitLabel" />
                <Button
                  v-if="isBulk && submitting"
                  class="secondary"
                  text
                  :label="stopping ? 'Stopping...' : 'Stop'"
                  :disabled="stopping"
                  @click="stopping = true"
                />
                <Button
                  v-else
                  class="secondary"
                  text
                  label="Cancel"
                  :disabled="submitting"
                  @click="close"
                />
              </div>
            </form>
          </div>
        </div>
      </div>
    </Dialog>
  </div>
</template>

<style scoped lang="scss">
@use '../seerr' as seerr;

.request-dialog-host {
  display: contents;
}

.request-dialog-host :deep(.request-dialog-mask) {
  // The opening animation of the library ends with this color.
  --px-mask-background: var(--media-dialog-scrim);
  backdrop-filter: blur(5px);
  padding: clamp(0.7rem, 2.4vw, 1.3rem);
}

.request-dialog-host :deep(.request-dialog) {
  border-radius: var(--radius-panel);
  overflow: hidden;
  border: 1px solid var(--media-dialog-border);
  box-shadow: var(--media-dialog-shadow);
  isolation: isolate;
  background: var(--media-dialog-background);
}

.request-dialog-host :deep(.request-dialog .p-dialog-content) {
  padding: 0;
  overflow: hidden;
  background: transparent;
}

.request-modal-shell {
  position: relative;
}

.request-modal-art {
  position: absolute;
  inset: -10%;
  background-size: cover;
  background-position: center;
  filter: blur(14px) saturate(0.9) brightness(0.56);
  transform: scale(1.12);
}

.request-modal-shade {
  position: absolute;
  inset: 0;
  background: var(--media-dialog-shade);
}

.request-modal-content {
  position: relative;
  z-index: 1;
  display: grid;
  max-height: min(86dvh, 780px);
  grid-template-rows: auto 1fr;
}

.request-modal-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 0.85rem;
  padding: 0.95rem 1rem 0.8rem;
  border-bottom: 1px solid var(--media-dialog-border);
}

.request-modal-header h2 {
  margin: 0;
  font-size: 1.5rem;
  color: transparent;
  width: fit-content;
  background: var(--media-dialog-heading-gradient);
  background-clip: text;
}

.request-modal-header p {
  margin: 0.16rem 0 0;
  color: var(--media-dialog-muted-text);
  font-size: 0.84rem;
}

.request-modal-body {
  overflow-y: auto;
  padding: 0.85rem 1rem 1rem;
}

.request-modal-body form {
  display: grid;
  gap: 0.72rem;
}

.field {
  display: grid;
  gap: 0.35rem;
  font-size: 0.875rem;
  color: var(--gray-400);
  font-weight: 700;
}

.checks {
  display: flex;
  flex-wrap: wrap;
  gap: 0.8rem;
}

.toggle-field {
  display: inline-flex;
  align-items: center;
  gap: 0.45rem;
  font-size: 0.82rem;
  color: var(--media-dialog-muted-text);
}

.request-progress {
  margin: 0;
  font-size: 0.84rem;
  color: var(--media-dialog-muted-text);
}

.request-progress:empty {
  display: none;
}

.request-failures {
  margin: 0;
  padding-left: 1.1rem;
  overflow-wrap: anywhere;
}

.request-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 0.45rem;
}

.request-modal-body :deep(.p-select),
.request-modal-body :deep(.p-multiselect) {
  width: 100%;
  border-radius: var(--radius-control);
  border-color: var(--media-dialog-field-border);
  background: var(--media-dialog-field-background);
  color: var(--media-dialog-field-text);
}

.request-modal-body :deep(.p-select:not(.p-disabled):hover),
.request-modal-body :deep(.p-multiselect:not(.p-disabled):hover) {
  border-color: color-mix(in srgb, var(--focus-ring) 70%, var(--media-dialog-field-border));
}

.request-modal-body :deep(.p-select.p-focus),
.request-modal-body :deep(.p-multiselect.p-focus) {
  border-color: var(--focus-ring);
  box-shadow: 0 0 0 1px color-mix(in srgb, var(--focus-ring) 48%, transparent);
}

// The library gives these their own color, which is unreadable on this dark dialog in light mode.
.request-modal-body :deep(.p-select-label:not(.p-placeholder)),
.request-modal-body :deep(.p-multiselect-label:not(.p-placeholder)) {
  color: inherit;
}

.request-modal-body :deep(.p-select-label),
.request-modal-body :deep(.p-multiselect-label),
.request-modal-body :deep(.p-select-option),
.request-modal-body :deep(.p-multiselect-option) {
  font-size: 0.84rem;
}

.request-modal-body :deep(.p-multiselect-chip) {
  background: var(--gray-800);
  border: 1px solid var(--gray-500);
  color: #ffffff;
}

.request-modal-body :deep(.app-inline-message) {
  border-color: var(--media-dialog-inline-border);
  background: var(--media-dialog-inline-background);
  color: var(--media-dialog-inline-text);
}

.request-modal-body :deep(.p-toggleswitch.p-toggleswitch-checked .p-toggleswitch-slider) {
  background: var(--indigo-500);
}

.request-modal-body :deep(.p-toggleswitch .p-toggleswitch-slider) {
  background: var(--gray-600);
  border: 1px solid var(--gray-500);
}

.request-dialog-host :deep(.close-modal.p-button) {
  @include seerr.button;
  @include seerr.small;
  border-color: var(--gray-600);
  background: rgb(31 41 55 / 80%);
  color: var(--gray-200);

  &:hover:not(:disabled) {
    background: var(--gray-700);
  }
}

.request-actions :deep(.p-button) {
  width: fit-content;
}

.request-actions :deep(.secondary.p-button) {
  color: var(--media-dialog-muted-text);
}

@media (max-width: 880px) {
  .request-modal-content {
    max-height: 92dvh;
  }

  .request-modal-header {
    padding: 0.78rem 0.78rem 0.68rem;
  }

  .request-modal-body {
    padding: 0.72rem 0.78rem 0.86rem;
  }
}
</style>
