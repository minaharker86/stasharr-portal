/** Writes `NON_BINARY` as `Non Binary`. */
export function formatGender(gender: string | null): string | null {
  return (
    gender &&
    gender
      .split('_')
      .map((word) => word.charAt(0) + word.slice(1).toLowerCase())
      .join(' ')
  );
}
