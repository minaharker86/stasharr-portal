import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Interval } from '@nestjs/schedule';
import {
  AutoRequestScene,
  AutoRequestSceneStatus,
  StudioAutoRequest,
} from '@prisma/client';
import { SyncStateService } from '../indexing/sync-state.service';
import { PrismaService } from '../prisma/prisma.service';
import {
  CatalogProviderService,
  type ConfiguredCatalogProvider,
} from '../providers/catalog/catalog-provider.service';
import {
  StashdbAdapter,
  type StashdbNewScene,
} from '../providers/stashdb/stashdb.adapter';
import {
  WhisparrAdapter,
  WhisparrRefusedException,
} from '../providers/whisparr/whisparr.adapter';
import {
  RequestsService,
  SceneIncompleteException,
} from '../requests/requests.service';
import { AutoRequestsService } from './auto-requests.service';
import { AutoRequestDefaultsDto } from './dto/auto-request.dto';

const HOUR_MS = 60 * 60_000;
const DAY_MS = 24 * HOUR_MS;

export interface AutoRequestSummary {
  /** New scenes that were found. */
  processedCount: number;
  /** Scenes that were requested. */
  updatedCount: number;
}

/** Finds the new scenes of the chosen studios and requests them, up to a limit for each day. */
@Injectable()
export class AutoRequestJobService {
  static readonly JOB_NAME = 'studio-auto-request';
  private static readonly INTERVAL_MS = HOUR_MS;
  private static readonly LEASE_MS = 5 * 60_000;
  private static readonly PAGE_SIZE = 100;
  /** Looks back further than the last search, for scenes that the catalog listed late. */
  private static readonly OVERLAP_MS = DAY_MS;
  /** Older releases are a back catalog that someone is adding, not new scenes. */
  private static readonly MAX_RELEASE_AGE_MS = 30 * DAY_MS;
  /** Whisparr refuses a scene until its own metadata has it, which can take a while. */
  private static readonly RETRY_MS = 6 * HOUR_MS;
  private static readonly GIVE_UP_MS = 14 * DAY_MS;
  /** So many in a row mean that the catalog is down. */
  private static readonly MAX_FAILURES_IN_A_ROW = 3;

  private readonly logger = new Logger(AutoRequestJobService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly catalogProviderService: CatalogProviderService,
    private readonly stashdbAdapter: StashdbAdapter,
    private readonly whisparrAdapter: WhisparrAdapter,
    private readonly requestsService: RequestsService,
    private readonly syncStateService: SyncStateService,
    private readonly autoRequestsService: AutoRequestsService,
  ) {}

  /** Checks often, so that a restart does not delay the job. It runs once an hour. */
  @Interval(5 * 60_000)
  async handleInterval(): Promise<void> {
    try {
      await this.runIfDue();
    } catch (error) {
      this.logger.error(
        `Automatic requests failed: ${this.messageOf(error)}`,
        error instanceof Error ? error.stack : undefined,
      );
    }
  }

  async runIfDue(): Promise<AutoRequestSummary | null> {
    const jobName = AutoRequestJobService.JOB_NAME;
    const state = await this.prisma.syncState.findUnique({
      where: { jobName },
    });
    if (
      state?.finishedAt &&
      Date.now() - state.finishedAt.getTime() <
        AutoRequestJobService.INTERVAL_MS
    ) {
      return null;
    }

    const provider =
      await this.catalogProviderService.getConfiguredCatalogProviderOrNull();
    if (!provider) {
      return null;
    }
    const studios = await this.prisma.studioAutoRequest.findMany({
      where: { providerKey: provider.providerKey, enabled: true },
      orderBy: { studioId: 'asc' },
    });
    if (studios.length === 0) {
      return null;
    }

    return this.syncStateService.runWithLease(
      {
        jobName,
        leaseMs: AutoRequestJobService.LEASE_MS,
        onSuccess: (summary: AutoRequestSummary) => ({
          ...summary,
          runReason: 'interval',
        }),
      },
      () => this.run(provider, studios),
    );
  }

  private async run(
    provider: ConfiguredCatalogProvider,
    studios: StudioAutoRequest[],
  ): Promise<AutoRequestSummary> {
    let processedCount = 0;
    let updatedCount = 0;
    let failuresInARow = 0;
    let firstError: unknown = null;

    for (const studio of studios) {
      try {
        processedCount += await this.discover(provider, studio);
        failuresInARow = 0;
      } catch (error) {
        firstError ??= error;
        failuresInARow += 1;
        this.logger.warn(
          `Failed to look for new scenes of studio ${studio.studioId}: ${this.messageOf(error)}`,
        );
        if (failuresInARow >= AutoRequestJobService.MAX_FAILURES_IN_A_ROW) {
          break;
        }
      }
      await this.extendLease();
    }

    const waiting = await this.prisma.autoRequestScene.count({
      where: {
        providerKey: provider.providerKey,
        ...this.readyToRequest(),
        studio: { enabled: true },
      },
    });
    if (waiting > 0) {
      const defaults = await this.autoRequestsService.getDefaults();
      if (!defaults) {
        throw new Error(
          'Choose a root folder and quality profile for automatic requests in the settings.',
        );
      }
      const excludedIds = await this.whisparrAdapter.getExcludedIds(
        await this.requestsService.getWhisparrConfig(),
      );
      for (const studio of studios) {
        updatedCount += await this.requestWaiting(
          studio,
          defaults,
          excludedIds,
        );
      }
    }

    if (firstError) {
      throw firstError instanceof Error
        ? firstError
        : new Error(this.messageOf(firstError));
    }
    return { processedCount, updatedCount };
  }

  /** Adds the new scenes of a studio to those that wait, and returns how many there were. */
  private async discover(
    provider: ConfiguredCatalogProvider,
    { providerKey, studioId, enabledAt, discoveredUntil }: StudioAutoRequest,
  ): Promise<number> {
    const { PAGE_SIZE, OVERLAP_MS, MAX_RELEASE_AGE_MS } = AutoRequestJobService;
    const startedAt = new Date();
    const since = Math.max(
      enabledAt.getTime(),
      discoveredUntil.getTime() - OVERLAP_MS,
    );
    const isNew = ({ createdAt }: StashdbNewScene) =>
      createdAt.getTime() > since;

    const found: StashdbNewScene[] = [];
    for (let page = 1; ; page += 1) {
      const { total, scenes } = await this.stashdbAdapter.getNewestStudioScenes(
        {
          baseUrl: provider.baseUrl,
          apiKey: provider.apiKey,
          studioId,
          page,
          perPage: PAGE_SIZE,
        },
      );
      found.push(...scenes.filter(isNew));
      if (
        scenes.length === 0 ||
        !scenes.every(isNew) ||
        page * PAGE_SIZE >= total
      ) {
        break;
      }
      await this.extendLease();
    }

    const oldest = new Date(enabledAt.getTime() - MAX_RELEASE_AGE_MS)
      .toISOString()
      .slice(0, 10);
    const releases = found.filter(
      ({ releaseDate }) =>
        // A date can be only a year or a month, so compare just that part.
        releaseDate === null ||
        releaseDate >= oldest.slice(0, releaseDate.length),
    );

    return this.prisma.$transaction(async (tx) => {
      // Someone may have turned it off, or off and on again, since the search began.
      const { count } = await tx.studioAutoRequest.updateMany({
        where: { providerKey, studioId, enabled: true, enabledAt },
        data: { discoveredUntil: startedAt },
      });
      if (count === 0) {
        return 0;
      }
      const added = await tx.autoRequestScene.createMany({
        data: releases.map(({ id, createdAt }) => ({
          providerKey,
          sceneId: id,
          studioId,
          catalogCreatedAt: createdAt,
        })),
        skipDuplicates: true,
      });
      return added.count;
    });
  }

  private async requestWaiting(
    { providerKey, studioId }: StudioAutoRequest,
    defaults: AutoRequestDefaultsDto,
    excludedIds: Set<string>,
  ): Promise<number> {
    let requested = 0;
    // Everything is read again for each scene, because someone can change it in the meantime.
    for (;;) {
      const setting = await this.prisma.studioAutoRequest.findUnique({
        where: { providerKey_studioId: { providerKey, studioId } },
      });
      if (
        !setting?.enabled ||
        (await this.autoRequestsService.countRequestedToday(
          providerKey,
          studioId,
        )) >= setting.maxPerDay
      ) {
        return requested;
      }
      const scene = await this.prisma.autoRequestScene.findFirst({
        where: { providerKey, studioId, ...this.readyToRequest() },
        orderBy: [{ catalogCreatedAt: 'asc' }, { sceneId: 'asc' }],
      });
      if (!scene) {
        return requested;
      }
      if (await this.requestScene(scene, defaults, excludedIds)) {
        requested += 1;
      }
      await this.extendLease();
    }
  }

  /**
   * Tells whether the scene was requested. Afterwards it no longer waits, or not for now. Fails
   * when the problem is not this scene, so that the others are not tried either.
   */
  private async requestScene(
    scene: AutoRequestScene,
    defaults: AutoRequestDefaultsDto,
    excludedIds: Set<string>,
  ): Promise<boolean> {
    const { providerKey, sceneId, studioId } = scene;
    const { REQUESTED, SKIPPED, FAILED, PENDING } = AutoRequestSceneStatus;
    const where = { providerKey, sceneId, status: PENDING };
    const update = (
      data: Parameters<
        typeof this.prisma.autoRequestScene.updateMany
      >[0]['data'],
    ) => this.prisma.autoRequestScene.updateMany({ where, data });
    // An earlier try may have worked, and then the scene has to count for the limit.
    const mayBeOurs = scene.attemptedAt !== null;

    if (
      excludedIds.has(sceneId) ||
      excludedIds.has(studioId) ||
      (!mayBeOurs && (await this.isKnown(sceneId)))
    ) {
      await update({ status: SKIPPED });
      return false;
    }
    const { count } = await update({ attemptedAt: new Date() });
    if (count === 0) {
      return false;
    }

    let alreadyExists: boolean;
    try {
      ({ alreadyExists } = await this.requestsService.submitSceneRequest(
        sceneId,
        { ...defaults, monitored: true, searchForMovie: true, tags: [] },
      ));
    } catch (error) {
      if (error instanceof NotFoundException) {
        await update({ status: SKIPPED });
        return false;
      }
      if (
        error instanceof WhisparrRefusedException ||
        error instanceof SceneIncompleteException
      ) {
        const { RETRY_MS, GIVE_UP_MS } = AutoRequestJobService;
        const giveUp = Date.now() - scene.createdAt.getTime() >= GIVE_UP_MS;
        await update({
          status: giveUp ? FAILED : PENDING,
          attemptedAt: null,
          nextAttemptAt: new Date(Date.now() + RETRY_MS),
          lastError: error.message.slice(0, 1_000),
        });
        return false;
      }
      throw error;
    }

    if (alreadyExists && !mayBeOurs) {
      await update({ status: SKIPPED });
      return false;
    }
    const data = {
      status: REQUESTED,
      requestedAt: new Date(),
      lastError: null,
    };
    // The row is gone if someone just turned it off, but the request still counts for today.
    await this.prisma.autoRequestScene.upsert({
      where: { providerKey_sceneId: { providerKey, sceneId } },
      create: {
        providerKey,
        sceneId,
        studioId,
        catalogCreatedAt: scene.catalogCreatedAt,
        ...data,
      },
      update: data,
    });
    return true;
  }

  private async isKnown(sceneId: string): Promise<boolean> {
    const [requests, owned] = await Promise.all([
      this.prisma.request.count({ where: { stashId: sceneId } }),
      this.prisma.librarySceneIndex.count({
        where: { linkedStashId: sceneId },
      }),
    ]);
    return requests + owned > 0;
  }

  private readyToRequest() {
    return {
      status: AutoRequestSceneStatus.PENDING,
      OR: [{ nextAttemptAt: null }, { nextAttemptAt: { lte: new Date() } }],
    };
  }

  private extendLease(): Promise<void> {
    return this.syncStateService.extendLease(
      AutoRequestJobService.JOB_NAME,
      AutoRequestJobService.LEASE_MS,
    );
  }

  private messageOf(error: unknown): string {
    return error instanceof Error ? error.message : String(error);
  }
}
