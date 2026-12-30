import { onScopeDispose, ref, shallowRef, watch } from 'vue';
import { getScenesFeed } from '../../core/api/discover.api';
import { getHomeRailItems, getHomeRails } from '../../core/api/home.api';
import type { HomeRailConfig, HomeRailItem } from '../../core/api/home.types';
import { apiErrorMessage } from '../../core/api/http';
import { useSceneChangesStore } from '../../shared/scene-dialog/scene-changes.store';

export interface RailContent {
  items: HomeRailItem[];
  error: string | null;
}

/** The rails of the Home page and the scenes in them. */
export function useHomeRails() {
  const rails = shallowRef<HomeRailConfig[]>([]);
  /** True once the list of rails is known. Their scenes can still be loading. */
  const ready = ref(false);
  /** By the id of the rail. A rail is missing until its scenes arrive. */
  const contents = shallowRef<Record<string, RailContent>>({});
  const error = ref<string | null>(null);
  let request: AbortController | null = null;

  async function load(getRails: (signal: AbortSignal) => Promise<HomeRailConfig[]>): Promise<void> {
    request?.abort();
    const { signal } = (request = new AbortController());
    error.value = null;
    try {
      const list = await getRails(signal);
      if (signal.aborted) {
        return;
      }
      rails.value = [...list].sort((a, b) => a.sortOrder - b.sortOrder);
      ready.value = true;
    } catch (failure) {
      if (signal.aborted) {
        return;
      }
      error.value = apiErrorMessage(failure, 'Unable to load Home rail configuration right now.');
      return;
    }

    // Each rail shows up as soon as it arrives, so a slow one does not hold up the others.
    for (const rail of rails.value.filter(({ enabled }) => enabled)) {
      void loadContent(rail, signal).then((content) => {
        if (!signal.aborted) {
          contents.value = { ...contents.value, [rail.id]: content };
        }
      });
    }
  }

  /** The scene can be in more than one rail. */
  function markRequested(sceneId: string): void {
    const updated = Object.entries(contents.value).map(([id, content]) => {
      const items = content.items.map(
        (item): HomeRailItem =>
          item.id === sceneId && item.source !== 'STASH'
            ? { ...item, requestable: false, status: { state: 'REQUESTED' } }
            : item,
      );
      return [id, { ...content, items }];
    });
    contents.value = Object.fromEntries(updated);
  }

  const sceneChanges = useSceneChangesStore();
  watch(
    () => sceneChanges.lastRequest,
    (change) => change && markRequested(change.sceneId),
  );

  onScopeDispose(() => request?.abort());
  const reload = () => load(getHomeRails);
  void reload();
  return {
    rails,
    ready,
    contents,
    error,
    reload,
    /** Shows rails that the API has just returned. */
    show: (list: HomeRailConfig[]) => load(async () => list),
    markRequested,
  };
}

/** A rail that fails does not stop the others. */
async function loadContent(rail: HomeRailConfig, signal: AbortSignal): Promise<RailContent> {
  try {
    if (rail.source === 'STASH') {
      const { items, message } = await getHomeRailItems(rail.id, signal);
      return { items, error: message };
    }

    const { limit, sort, direction, favorites, tagIds, tagMode, studioIds } = rail.config;
    const query = {
      sort,
      direction,
      favorites,
      tagIds,
      tagMode: tagMode ?? 'OR',
      studioIds,
      title: '',
    } as const;
    const { items } = await getScenesFeed(1, limit, query, signal);
    return { items: items.map((item) => ({ ...item, viewUrl: null })), error: null };
  } catch {
    return { items: [], error: `Unable to load ${rail.title} right now.` };
  }
}
