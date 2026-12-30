import { Injectable, Logger } from '@nestjs/common';
import { Prisma, SyncJobStatus, SyncState } from '@prisma/client';
import { createHash } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service';
import {
  CatalogProviderService,
  type ConfiguredCatalogProvider,
} from '../providers/catalog/catalog-provider.service';
import type { CatalogProviderKey } from '../providers/catalog/catalog-provider.util';
import {
  StashdbAdapter,
  type StashdbSortDirection,
  type StashdbStudioFeedItem,
  type StashdbStudioFeedSort,
} from '../providers/stashdb/stashdb.adapter';
import { SyncStateService } from './sync-state.service';

export interface StudioIndexQuery {
  page: number;
  perPage: number;
  name?: string;
  sort: StashdbStudioFeedSort;
  direction: StashdbSortDirection;
  favoritesOnly: boolean;
  hideEmpty: boolean;
  /** Only these studios. */
  ids?: string[];
}

export type IndexedStudio = Omit<
  StashdbStudioFeedItem,
  'createdAt' | 'updatedAt'
> & { sceneCount: number };

export interface StudioIndexSyncSummary {
  processedCount: number;
  updatedCount: number;
}

/**
 * Keeps a local copy of the studios of the catalog with their scene counts. The catalog can
 * neither return nor filter by these counts in its list of studios.
 */
@Injectable()
export class StudioIndexService {
  private static readonly SYNC_INTERVAL_MS = 24 * 60 * 60_000;
  private static readonly RETRY_INTERVAL_MS = 60 * 60_000;
  private static readonly LEASE_MS = 5 * 60_000;
  /** The catalog returns at most 100 studios a page. */
  private static readonly PAGE_SIZE = 100;
  /** Every page costs the catalog 100 counts, so give it time in between. */
  private static readonly PAGE_PAUSE_MS = 1_000;

  private readonly logger = new Logger(StudioIndexService.name);
  /** Favorites that changed after the sync started to load its current page. */
  private readonly recentFavorites = new Map<string, boolean>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly catalogProviderService: CatalogProviderService,
    private readonly stashdbAdapter: StashdbAdapter,
    private readonly syncStateService: SyncStateService,
  ) {}

  /** Runs once a day, and an hour after a failure. */
  async syncIfDue(): Promise<StudioIndexSyncSummary | null> {
    const provider =
      await this.catalogProviderService.getConfiguredCatalogProviderOrNull();
    if (!provider) {
      return null;
    }

    const jobName = this.jobName(provider.providerKey);
    const state = await this.prisma.syncState.findUnique({
      where: { jobName },
    });
    if (state && !this.isDue(state, provider)) {
      return null;
    }

    return this.syncStateService.runWithLease(
      {
        jobName,
        leaseMs: StudioIndexService.LEASE_MS,
        onSuccess: (summary: StudioIndexSyncSummary) => ({
          ...summary,
          cursor: this.sourceFingerprint(provider),
          runReason: 'interval',
        }),
      },
      () => this.sync(provider),
    );
  }

  /** Returns null until the first sync with the current catalog settings has finished. */
  async findStudios(
    provider: ConfiguredCatalogProvider,
    query: StudioIndexQuery,
  ): Promise<{ total: number; studios: IndexedStudio[] } | null> {
    const state = await this.prisma.syncState.findUnique({
      where: { jobName: this.jobName(provider.providerKey) },
    });
    if (!state || !this.isReady(state, provider)) {
      return null;
    }

    const name = query.name?.trim();
    const where: Prisma.StudioIndexWhereInput = {
      providerKey: provider.providerKey,
      ...(name ? { sortName: { contains: name.toLowerCase() } } : {}),
      ...(query.favoritesOnly ? { isFavorite: true } : {}),
      ...(query.hideEmpty ? { sceneCount: { gt: 0 } } : {}),
      ...(query.ids ? { id: { in: query.ids } } : {}),
    };
    const [total, rows] = await this.prisma.$transaction([
      this.prisma.studioIndex.count({ where }),
      this.prisma.studioIndex.findMany({
        where,
        orderBy: this.orderBy(query),
        skip: (query.page - 1) * query.perPage,
        take: query.perPage,
      }),
    ]);

    return {
      total,
      studios: rows.map((row) => ({
        id: row.id,
        name: row.name,
        isFavorite: row.isFavorite,
        imageUrl: row.imageUrl,
        parentStudio:
          row.parentStudioId !== null && row.parentStudioName !== null
            ? { id: row.parentStudioId, name: row.parentStudioName }
            : null,
        childStudios:
          row.childStudios as unknown as IndexedStudio['childStudios'],
        sceneCount: row.sceneCount,
      })),
    };
  }

  /** Never fails, because the catalog has already saved the favorite. */
  async setFavorite(
    providerKey: CatalogProviderKey,
    studioId: string,
    isFavorite: boolean,
  ): Promise<void> {
    this.recentFavorites.set(studioId, isFavorite);
    try {
      await this.prisma.studioIndex.updateMany({
        where: { providerKey, id: studioId },
        data: { isFavorite },
      });
    } catch (error) {
      this.logger.warn(
        `Failed to update the favorite of studio ${studioId} in the index: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    }
  }

  private async sync(
    provider: ConfiguredCatalogProvider,
  ): Promise<StudioIndexSyncSummary> {
    const { PAGE_SIZE } = StudioIndexService;
    const startedAt = new Date();
    const seenIds = new Set<string>();
    const totals = new Set<number>();

    for (let page = 1; ; page += 1) {
      this.recentFavorites.clear();
      const { total, studios } = await this.stashdbAdapter.getStudiosFeed({
        baseUrl: provider.baseUrl,
        apiKey: provider.apiKey,
        page,
        perPage: PAGE_SIZE,
        sort: 'NAME',
        direction: 'ASC',
        trackRuntimeHealth: false,
      });
      const isLastPage = page * PAGE_SIZE >= total;
      // A catalog with smaller pages would otherwise leave gaps in the index.
      if (studios.length === 0 || (!isLastPage && studios.length < PAGE_SIZE)) {
        throw new Error(
          `The catalog returned ${studios.length} studios on page ${page}, with ${total} in total.`,
        );
      }

      const sceneCounts = await this.stashdbAdapter.getStudioSceneCounts(
        studios.map(({ id }) => id),
        { baseUrl: provider.baseUrl, apiKey: provider.apiKey },
      );
      await this.savePage(provider.providerKey, studios, sceneCounts);

      totals.add(total);
      studios.forEach(({ id }) => seenIds.add(id));
      if (isLastPage) {
        break;
      }
      await this.syncStateService.extendLease(
        this.jobName(provider.providerKey),
        StudioIndexService.LEASE_MS,
      );
      await this.pause();
    }

    // A change of the catalog during the sync can move a studio to a page that was already
    // loaded. Only remove studios when none can be missing for that reason.
    const [total] = totals;
    if (totals.size === 1 && seenIds.size === total) {
      await this.prisma.studioIndex.deleteMany({
        where: {
          providerKey: provider.providerKey,
          lastSyncedAt: { lt: startedAt },
        },
      });
    }

    return { processedCount: seenIds.size, updatedCount: seenIds.size };
  }

  private async savePage(
    providerKey: CatalogProviderKey,
    studios: StashdbStudioFeedItem[],
    sceneCounts: Map<string, number>,
  ): Promise<void> {
    const lastSyncedAt = new Date();
    await this.prisma.$transaction(
      studios.map((studio) => {
        const data = {
          name: studio.name,
          sortName: studio.name.trim().toLowerCase(),
          imageUrl: studio.imageUrl,
          parentStudioId: studio.parentStudio?.id ?? null,
          parentStudioName: studio.parentStudio?.name ?? null,
          childStudios: studio.childStudios,
          isFavorite: this.recentFavorites.get(studio.id) ?? studio.isFavorite,
          sceneCount: sceneCounts.get(studio.id)!,
          catalogCreatedAt: this.parseDate(studio.createdAt),
          catalogUpdatedAt: this.parseDate(studio.updatedAt),
          lastSyncedAt,
        };
        return this.prisma.studioIndex.upsert({
          where: { providerKey_id: { providerKey, id: studio.id } },
          create: { providerKey, id: studio.id, ...data },
          update: data,
        });
      }),
    );
  }

  private orderBy({
    sort,
    direction,
  }: StudioIndexQuery): Prisma.StudioIndexOrderByWithRelationInput[] {
    const order = direction === 'DESC' ? 'desc' : 'asc';
    const date = { sort: order, nulls: 'last' } as const;
    const first: Prisma.StudioIndexOrderByWithRelationInput =
      sort === 'CREATED_AT'
        ? { catalogCreatedAt: date }
        : sort === 'UPDATED_AT'
          ? { catalogUpdatedAt: date }
          : { sortName: order };
    return [first, { id: order }];
  }

  private isReady(
    state: SyncState,
    provider: ConfiguredCatalogProvider,
  ): boolean {
    return (
      state.lastSuccessAt !== null &&
      state.cursor === this.sourceFingerprint(provider)
    );
  }

  private isDue(
    state: SyncState,
    provider: ConfiguredCatalogProvider,
  ): boolean {
    const age = (date: Date | null) =>
      date ? Date.now() - date.getTime() : Infinity;
    if (
      state.status === SyncJobStatus.FAILED &&
      age(state.finishedAt) < StudioIndexService.RETRY_INTERVAL_MS
    ) {
      return false;
    }
    return (
      !this.isReady(state, provider) ||
      age(state.lastSuccessAt) >= StudioIndexService.SYNC_INTERVAL_MS
    );
  }

  /** Favorites belong to an account, so another key or address needs a new sync. */
  private sourceFingerprint({
    baseUrl,
    apiKey,
  }: ConfiguredCatalogProvider): string {
    return createHash('sha256')
      .update(JSON.stringify([baseUrl, apiKey]))
      .digest('hex')
      .slice(0, 16);
  }

  private jobName(providerKey: CatalogProviderKey): string {
    return `studio-index-${providerKey.toLowerCase()}`;
  }

  private parseDate(value: string | null): Date | null {
    const date = value ? new Date(value) : null;
    return date && !Number.isNaN(date.getTime()) ? date : null;
  }

  private pause(): Promise<void> {
    return new Promise((resolve) =>
      setTimeout(resolve, StudioIndexService.PAGE_PAUSE_MS),
    );
  }
}
