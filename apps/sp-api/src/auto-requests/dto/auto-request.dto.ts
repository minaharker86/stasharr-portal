import {
  IsBoolean,
  IsInt,
  IsNotEmpty,
  IsString,
  Max,
  Min,
} from 'class-validator';

export const MAX_AUTO_REQUESTS_PER_DAY = 50;
export const DEFAULT_AUTO_REQUESTS_PER_DAY = 5;

export class UpdateStudioAutoRequestDto {
  @IsBoolean()
  enabled!: boolean;

  @IsInt()
  @Min(1)
  @Max(MAX_AUTO_REQUESTS_PER_DAY)
  maxPerDay!: number;
}

export class StudioAutoRequestDto {
  enabled!: boolean;
  maxPerDay!: number;
  requestedToday!: number;
  /** Includes the scenes that are retried. */
  waiting!: number;
  /** Whisparr has refused these at least once. */
  retrying!: number;
  /** Refused for too long, so they are not tried again. */
  failed!: number;
  /** Nothing can be requested without the root folder and quality profile. */
  defaultsReady!: boolean;
}

export class AutoRequestDefaultsDto {
  @IsString()
  @IsNotEmpty()
  rootFolderPath!: string;

  @IsInt()
  @Min(1)
  qualityProfileId!: number;
}

export class AutoRequestDefaultsResponseDto {
  defaults!: AutoRequestDefaultsDto | null;
  rootFolders!: { id: number; path: string; accessible: boolean }[];
  qualityProfiles!: { id: number; name: string }[];
}
