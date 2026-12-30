import type { LocationQueryRaw } from 'vue-router';
import type { SceneFeedSort, SortDirection } from '../../core/api/discover.types';
import type { HomeRailConfig, HomeRailSource, HomeStashSceneSort } from '../../core/api/home.types';
import {
  FAVORITES_OPTIONS as SCENE_FAVORITES_OPTIONS,
  type FavoritesChoice,
  type Option,
} from '../../shared/filters/scene-options';
import { writeNamedIds, type NamedId } from '../../shared/route-query';

export const SOURCE_OPTIONS: Option<HomeRailSource>[] = [
  { value: 'STASHDB', label: 'Catalog' },
  { value: 'STASH', label: 'Stash' },
];

/** The first one is the default. */
export const SORT_OPTIONS: {
  STASHDB: Option<SceneFeedSort>[];
  STASH: Option<HomeStashSceneSort>[];
} = {
  STASHDB: [
    { value: 'DATE', label: 'Release Date' },
    { value: 'TITLE', label: 'Title' },
    { value: 'TRENDING', label: 'Trending' },
    { value: 'CREATED_AT', label: 'Created At' },
    { value: 'UPDATED_AT', label: 'Updated At' },
  ],
  STASH: [
    { value: 'CREATED_AT', label: 'Recently Added' },
    { value: 'UPDATED_AT', label: 'Recently Updated' },
    { value: 'TITLE', label: 'Title' },
  ],
};

export const DIRECTION_OPTIONS: Option<SortDirection>[] = [
  { value: 'DESC', label: 'Newest First' },
  { value: 'ASC', label: 'Oldest First' },
];

export const FAVORITES_OPTIONS: Option<FavoritesChoice>[] = SCENE_FAVORITES_OPTIONS.map((option) =>
  option.value === 'NONE' ? { ...option, label: 'No Favorites Filter' } : option,
);

export const LOCAL_FAVORITES = [
  { key: 'favoritePerformersOnly', label: 'Favorite Performers' },
  { key: 'favoriteStudiosOnly', label: 'Favorite Studios' },
  { key: 'favoriteTagsOnly', label: 'Favorite Tags' },
] as const;

export const kindLabel = ({ kind }: HomeRailConfig) => (kind === 'BUILTIN' ? 'Built-in' : 'Custom');

export const labelOf = <T>(options: Option<T>[], value: T): string =>
  options.find((option) => option.value === value)?.label ?? String(value);

/** What a rail shows, in a few short texts. */
export function describeRail(rail: HomeRailConfig): string[] {
  const { tagIds, studioIds, limit } = rail.config;
  const counts = [
    `${limit} items`,
    ...(tagIds.length > 0 ? [`${tagIds.length} tags`] : []),
    ...(studioIds.length > 0 ? [`${studioIds.length} studios`] : []),
  ];

  if (rail.source === 'STASHDB') {
    const { sort, favorites } = rail.config;
    return [
      labelOf(SORT_OPTIONS.STASHDB, sort),
      labelOf(FAVORITES_OPTIONS, favorites ?? 'NONE'),
      ...counts,
    ];
  }

  const { config } = rail;
  const favorites = LOCAL_FAVORITES.filter(({ key }) => config[key]).map(({ label }) => label);
  return [
    labelOf(SORT_OPTIONS.STASH, config.sort),
    'Local Library',
    ...(favorites.length > 0 ? [`Stash Local ${favorites.join(' + ')}`] : []),
    ...(config.titleQuery ? [`Title contains "${config.titleQuery}"`] : []),
    ...counts,
  ];
}

export const railTags = ({ config }: HomeRailConfig) => toNamedIds(config.tagIds, config.tagNames);
export const railStudios = ({ config }: HomeRailConfig) =>
  toNamedIds(config.studioIds, config.studioNames);

function toNamedIds(ids: string[], names: string[]): NamedId[] {
  return ids.map((id, index) => ({ id, name: names[index] ?? id }));
}

/** The page that shows every scene of a rail. */
export function seeAllLink(rail: HomeRailConfig): { path: string; query: LocationQueryRaw } {
  const { config } = rail;
  const query: LocationQueryRaw = {
    sort: config.sort,
    dir: config.direction,
    mode: config.tagIds.length > 0 ? (config.tagMode ?? 'OR') : null,
    ...writeNamedIds(railTags(rail), 'tags', 'tagNames'),
    ...writeNamedIds(railStudios(rail), 'studios', 'studioNames'),
  };
  if (rail.source === 'STASHDB') {
    query.fav = rail.config.favorites;
  } else {
    query.query = rail.config.titleQuery || null;
    for (const { key } of LOCAL_FAVORITES) {
      query[key] = rail.config[key] ? '1' : null;
    }
  }

  const used = Object.entries(query).filter(([, value]) => value !== null);
  return {
    path: rail.source === 'STASHDB' ? '/scenes' : '/library',
    query: Object.fromEntries(used),
  };
}
