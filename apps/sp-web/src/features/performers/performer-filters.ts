import type { LocationQuery } from 'vue-router';
import type { PerformersFeedQuery } from '../../core/api/discover.api';
import type { PerformerGender, PerformerSort } from '../../core/api/discover.types';
import { DIRECTORY_DEFAULTS, parseDirectoryFilters } from '../../shared/filters/directory-filters';
import { valuesOf, type Option } from '../../shared/filters/scene-options';
import { readChoice } from '../../shared/route-query';

export type GenderChoice = 'NONE' | PerformerGender;

export const SORT_OPTIONS: Option<PerformerSort>[] = [
  { value: 'NAME', label: 'Name' },
  { value: 'BIRTHDATE', label: 'Birthdate' },
  { value: 'SCENE_COUNT', label: 'Scene Count' },
  { value: 'CAREER_START_YEAR', label: 'Career Start Year' },
  { value: 'DEBUT', label: 'Debut' },
  { value: 'LAST_SCENE', label: 'Last Scene' },
  { value: 'CREATED_AT', label: 'Created At' },
  { value: 'UPDATED_AT', label: 'Updated At' },
];

export const GENDER_OPTIONS: Option<GenderChoice>[] = [
  { value: 'NONE', label: 'Any Gender' },
  { value: 'FEMALE', label: 'Female' },
  { value: 'MALE', label: 'Male' },
  { value: 'NON_BINARY', label: 'Non-Binary' },
  { value: 'TRANSGENDER_FEMALE', label: 'Transgender Female' },
  { value: 'TRANSGENDER_MALE', label: 'Transgender Male' },
  { value: 'INTERSEX', label: 'Intersex' },
  { value: 'UNKNOWN', label: 'Unknown' },
];

export const DEFAULTS = { ...DIRECTORY_DEFAULTS, gender: 'NONE' } as const;

export function parsePerformerFilters(query: LocationQuery): PerformersFeedQuery {
  const gender = readChoice(query, 'gender', valuesOf(GENDER_OPTIONS), DEFAULTS.gender);
  return {
    ...parseDirectoryFilters(query, SORT_OPTIONS),
    gender: gender === 'NONE' ? null : gender,
  };
}
