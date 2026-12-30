import { formatDate } from './format-date-time';

describe('formatDate', () => {
  it('shows the day of a timestamp without the time', () => {
    const day = new Date(2026, 2, 20, 12);
    expect(formatDate(day.toISOString())).toBe(
      day.toLocaleDateString(undefined, { dateStyle: 'medium' }),
    );
  });

  it('keeps the day of a date without a time', () => {
    const sameDay = new Date(2026, 2, 20).toLocaleDateString(undefined, { dateStyle: 'medium' });
    expect(formatDate('2026-03-20')).toBe(sameDay);
  });

  it('leaves out a missing value and keeps one that is not a date', () => {
    expect(formatDate(null)).toBeNull();
    expect(formatDate('unknown')).toBe('unknown');
  });
});
