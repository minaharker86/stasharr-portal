/** Shows a date from the API in the format of the browser, or the fallback when there is none. */
export function formatDateTime(value: string | null | undefined, fallback: string): string {
  if (!value) {
    return fallback;
  }
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString();
}
