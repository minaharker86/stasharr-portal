import { ref } from 'vue';
import type { FavoriteMutationResponse } from '../../core/api/discover.types';
import { apiErrorMessage } from '../../core/api/http';
import { useNotifications } from '../../core/notifications/use-notifications';

interface FavoriteToggleOptions {
  subject: 'Performer' | 'Studio';
  save: (id: string, favorite: boolean) => Promise<FavoriteMutationResponse>;
  onChanged: (id: string, isFavorite: boolean) => void;
}

/** Changes favorites in the catalog and tells how that went. */
export function useFavoriteToggle({ subject, save, onChanged }: FavoriteToggleOptions) {
  const notifications = useNotifications();
  const busyIds = ref(new Set<string>());

  async function toggle({ id, isFavorite }: { id: string; isFavorite: boolean }): Promise<void> {
    if (busyIds.value.has(id)) {
      return;
    }

    const favorite = !isFavorite;
    busyIds.value.add(id);
    try {
      const { alreadyFavorited } = await save(id, favorite);
      onChanged(id, favorite);
      if (favorite && alreadyFavorited) {
        notifications.info(`${subject} already favorited`);
      } else {
        notifications.success(`${subject} ${favorite ? 'favorited' : 'unfavorited'}`);
      }
    } catch (error) {
      const summary = `Failed to ${favorite ? 'favorite' : 'unfavorite'} ${subject.toLowerCase()}`;
      const detail = apiErrorMessage(error, '');
      notifications.error(summary, detail || undefined);
    } finally {
      busyIds.value.delete(id);
    }
  }

  return { isBusy: (id: string) => busyIds.value.has(id), toggle };
}
