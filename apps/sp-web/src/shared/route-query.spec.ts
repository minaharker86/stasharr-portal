import { readChoice, readNamedIds, writeNamedIds } from './route-query';

describe('route query', () => {
  const read = (ids: string, names: string | null = null) =>
    readNamedIds({ ids, names }, 'ids', 'names');

  it('reads ids with their names', () => {
    expect(read(' a, b,,a', 'First, Second')).toEqual([
      { id: 'a', name: 'First' },
      { id: 'b', name: 'Second' },
    ]);
    expect(read('a,b', 'First')[1]).toEqual({ id: 'b', name: 'b' });
    expect(read('a')).toEqual([{ id: 'a', name: 'a' }]);
    expect(readNamedIds({}, 'ids', 'names')).toEqual([]);
  });

  it('keeps names with commas apart', () => {
    expect(read('a', 'One, Two')).toEqual([{ id: 'a', name: 'One, Two' }]);
    const items = [
      { id: 'a', name: 'One, Two' },
      { id: 'b', name: 'Three' },
    ];
    expect(writeNamedIds(items, 'ids', 'names')).toEqual({ ids: 'a,b', names: 'One Two,Three' });
    expect(writeNamedIds([], 'ids', 'names')).toEqual({ ids: null, names: null });
  });

  it('ignores values that are not allowed', () => {
    const choice = (value: string | string[] | null = null) =>
      readChoice({ key: value }, 'key', ['A', 'B'], 'A');
    expect([choice('B'), choice(['B', 'A']), choice('C'), choice()]).toEqual(['B', 'B', 'A', 'A']);
  });
});
