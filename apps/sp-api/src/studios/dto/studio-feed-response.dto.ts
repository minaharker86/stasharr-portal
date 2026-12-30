import { StudioFeedItemDto } from './studio-feed-item.dto';

export interface StudioFeedResponseDto {
  total: number;
  page: number;
  perPage: number;
  hasMore: boolean;
  /** False until the studio index is ready. Empty studios cannot be hidden before. */
  sceneCountsReady: boolean;
  items: StudioFeedItemDto[];
}
