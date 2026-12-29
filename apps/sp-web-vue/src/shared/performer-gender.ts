import type { PerformerGender } from '../core/api/discover.types';

/** Writes `NON_BINARY` as `Non Binary`. */
export function formatGender(gender: PerformerGender | null): string | null {
  return (
    gender &&
    gender
      .split('_')
      .map((word) => word.charAt(0) + word.slice(1).toLowerCase())
      .join(' ')
  );
}
