/** Shows a date from the API in the format of the browser, or the fallback when there is none. */
export function formatDateTime(value: string | null | undefined, fallback: string): string {
  if (!value) {
    return fallback;
  }
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString();
}

/** Shows only the day, such as "Mar 20, 2026". Null when there is no value. */
export function formatDate(value: string | null): string | null {
  if (!value) {
    return null;
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return value;
  }
  // A date without a time is midnight in UTC, which can be the day before in the local time zone.
  const timeZone = /^\d{4}-\d{2}-\d{2}$/.test(value) ? 'UTC' : undefined;
  return date.toLocaleDateString(undefined, { dateStyle: 'medium', timeZone });
}
