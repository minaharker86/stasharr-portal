export interface StudioFeedChildDto {
  id: string;
  name: string;
}

export interface StudioFeedItemDto {
  id: string;
  name: string;
  isFavorite: boolean;
  imageUrl: string | null;
  parentStudio: StudioFeedChildDto | null;
  childStudios: StudioFeedChildDto[];
  /** Includes direct child studios. Null until the studio index is ready. */
  sceneCount: number | null;
  /** New releases of this studio are requested automatically. */
  autoRequest: boolean;
}
