import type { NamedId } from '../route-query';
import type { useRemoteSearch } from '../use-remote-search';

/** Finds the names for the ids that a picker reports. */
export function pickNamedIds(ids: string[], options: readonly NamedId[]): NamedId[] {
  const names = new Map(options.map(({ id, name }) => [id, name]));
  return ids.map((id) => ({ id, name: names.get(id) ?? id }));
}

/** Explains why a picker has no options. */
export function searchMessage(
  {
    failed,
    term,
    loading,
  }: Pick<ReturnType<typeof useRemoteSearch>, 'failed' | 'term' | 'loading'>,
  subject: string,
): string {
  if (failed.value) {
    return `Failed to load ${subject}.`;
  }
  if (!term.value) {
    return `Type to search ${subject}.`;
  }
  return loading.value ? `Searching ${subject}...` : `No matching ${subject}.`;
}
