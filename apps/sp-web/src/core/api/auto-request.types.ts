/** The same limits as in the API's UpdateStudioAutoRequestDto. */
export const AUTO_REQUEST_MAX_PER_DAY = 50;

export interface StudioAutoRequestPayload {
  enabled: boolean;
  maxPerDay: number;
}

export interface StudioAutoRequest extends StudioAutoRequestPayload {
  requestedToday: number;
  /** Includes the scenes that are retried. */
  waiting: number;
  retrying: number;
  failed: number;
  /** Tells whether a root folder and quality profile were chosen in the settings. */
  defaultsReady: boolean;
}

export interface AutoRequestDefaults {
  rootFolderPath: string;
  qualityProfileId: number;
}

export interface AutoRequestDefaultsResponse {
  defaults: AutoRequestDefaults | null;
  rootFolders: { id: number; path: string; accessible: boolean }[];
  qualityProfiles: { id: number; name: string }[];
}
