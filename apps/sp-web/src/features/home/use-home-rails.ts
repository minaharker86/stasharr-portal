import { onScopeDispose, ref, shallowRef } from 'vue';
import { getScenesFeed } from '../../core/api/discover.api';
import { getHomeRailItems, getHomeRails } from '../../core/api/home.api';
import type { HomeRailConfig, HomeRailItem } from '../../core/api/home.types';
import { apiErrorMessage } from '../../core/api/http';

export interface RailContent {
  items: HomeRailItem[];
  error: string | null;
}

/** The rails of the Home page and the scenes in them. */
export function useHomeRails() {
  const rails = shallowRef<HomeRailConfig[]>([]);
  /** By the id of the rail. Null until the first load is done. */
  const contents = shallowRef<Record<string, RailContent> | null>(null);
  const loading = ref(false);
  const error = ref<string | null>(null);
  let request: AbortController | null = null;

  async function load(getRails: (signal: AbortSignal) => Promise<HomeRailConfig[]>): Promise<void> {
    request?.abort();
    const { signal } = (request = new AbortController());
    loading.value = true;
    error.value = null;
    try {
      const list = await getRails(signal);
      if (signal.aborted) {
        return;
      }
      rails.value = [...list].sort((a, b) => a.sortOrder - b.sortOrder);

      const enabled = rails.value.filter((rail) => rail.enabled);
      const loaded = await Promise.all(
        enabled.map(async (rail) => [rail.id, await loadContent(rail, signal)] as const),
      );
      if (signal.aborted) {
        return;
      }
      contents.value = Object.fromEntries(loaded);
    } catch (failure) {
      if (signal.aborted) {
        return;
      }
      error.value = apiErrorMessage(failure, 'Unable to load Home rail configuration right now.');
    }
    loading.value = false;
  }

  /** The scene can be in more than one rail. */
  function markRequested(sceneId: string): void {
    const updated = Object.entries(contents.value ?? {}).map(([id, content]) => {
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

  onScopeDispose(() => request?.abort());
  const reload = () => load(getHomeRails);
  void reload();
  return {
    rails,
    contents,
    loading,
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
