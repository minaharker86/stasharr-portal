import {
  BadRequestException,
  ConflictException,
  Injectable,
} from '@nestjs/common';
import {
  AutoRequestSceneStatus,
  IntegrationType,
  Prisma,
} from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CatalogProviderService } from '../providers/catalog/catalog-provider.service';
import { WhisparrAdapter } from '../providers/whisparr/whisparr.adapter';
import { RequestsService } from '../requests/requests.service';
import {
  AutoRequestDefaultsDto,
  AutoRequestDefaultsResponseDto,
  DEFAULT_AUTO_REQUESTS_PER_DAY,
  StudioAutoRequestDto,
  UpdateStudioAutoRequestDto,
} from './dto/auto-request.dto';

/** The settings for automatic requests. AutoRequestJobService makes the requests. */
@Injectable()
export class AutoRequestsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly catalogProviderService: CatalogProviderService,
    private readonly whisparrAdapter: WhisparrAdapter,
    private readonly requestsService: RequestsService,
  ) {}

  async getStudio(studioId: string): Promise<StudioAutoRequestDto> {
    const { providerKey } =
      await this.catalogProviderService.getConfiguredCatalogProvider();
    const { PENDING, FAILED } = AutoRequestSceneStatus;
    const scenes = { providerKey, studioId };
    const setting = await this.prisma.studioAutoRequest.findUnique({
      where: { providerKey_studioId: { providerKey, studioId } },
    });
    const [requestedToday, waiting, retrying, failed, defaults] =
      await Promise.all([
        this.countRequestedToday(providerKey, studioId),
        this.prisma.autoRequestScene.count({
          where: { ...scenes, status: PENDING },
        }),
        this.prisma.autoRequestScene.count({
          where: { ...scenes, status: PENDING, nextAttemptAt: { not: null } },
        }),
        this.prisma.autoRequestScene.count({
          where: {
            ...scenes,
            status: FAILED,
            catalogCreatedAt: { gt: setting?.enabledAt ?? new Date() },
          },
        }),
        this.getDefaults(),
      ]);

    return {
      enabled: setting?.enabled ?? false,
      maxPerDay: setting?.maxPerDay ?? DEFAULT_AUTO_REQUESTS_PER_DAY,
      requestedToday,
      waiting,
      retrying,
      failed,
      defaultsReady: defaults !== null,
    };
  }

  async updateStudio(
    studioId: string,
    { enabled, maxPerDay }: UpdateStudioAutoRequestDto,
  ): Promise<StudioAutoRequestDto> {
    const { providerKey } =
      await this.catalogProviderService.getConfiguredCatalogProvider();
    const where = { providerKey_studioId: { providerKey, studioId } };

    await this.prisma.$transaction(async (tx) => {
      const existing = await tx.studioAutoRequest.findUnique({ where });
      if (existing?.enabled === enabled) {
        await tx.studioAutoRequest.update({ where, data: { maxPerDay } });
        return;
      }
      if (enabled && !(await this.getDefaults())) {
        throw new ConflictException(
          'Choose a root folder and quality profile for automatic requests in the settings first.',
        );
      }

      // Turning it on again starts from now, so nothing that waited before counts.
      const now = new Date();
      const data = {
        enabled,
        maxPerDay,
        ...(enabled ? { enabledAt: now, discoveredUntil: now } : {}),
      };
      await tx.studioAutoRequest.upsert({
        where,
        create: {
          providerKey,
          studioId,
          enabledAt: now,
          discoveredUntil: now,
          ...data,
        },
        update: data,
      });
      await tx.autoRequestScene.deleteMany({
        where: {
          providerKey,
          studioId,
          status: AutoRequestSceneStatus.PENDING,
        },
      });
    });

    return this.getStudio(studioId);
  }

  /** A day starts at midnight in the time zone of the server. */
  countRequestedToday(providerKey: string, studioId: string): Promise<number> {
    const midnight = new Date();
    midnight.setHours(0, 0, 0, 0);
    return this.prisma.autoRequestScene.count({
      where: {
        providerKey,
        studioId,
        status: AutoRequestSceneStatus.REQUESTED,
        requestedAt: { gte: midnight },
      },
    });
  }

  /** Kept with the Whisparr settings, so a reset of Whisparr clears them too. */
  async getDefaults(): Promise<AutoRequestDefaultsDto | null> {
    const value = (await this.readWhisparrSettings()).autoRequest;
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      return null;
    }
    const { rootFolderPath, qualityProfileId } = value;
    return typeof rootFolderPath === 'string' &&
      typeof qualityProfileId === 'number'
      ? { rootFolderPath, qualityProfileId }
      : null;
  }

  async getDefaultsWithOptions(): Promise<AutoRequestDefaultsResponseDto> {
    const config = await this.requestsService.getWhisparrConfig();
    const [defaults, rootFolders, qualityProfiles] = await Promise.all([
      this.getDefaults(),
      this.whisparrAdapter.getRootFolders(config),
      this.whisparrAdapter.getQualityProfiles(config),
    ]);
    return { defaults, rootFolders, qualityProfiles };
  }

  async updateDefaults({
    rootFolderPath,
    qualityProfileId,
  }: AutoRequestDefaultsDto): Promise<AutoRequestDefaultsResponseDto> {
    const options = await this.getDefaultsWithOptions();
    if (
      !options.rootFolders.some(
        ({ path, accessible }) => path === rootFolderPath && accessible,
      )
    ) {
      throw new BadRequestException(
        'Selected root folder is not available in Whisparr.',
      );
    }
    if (!options.qualityProfiles.some(({ id }) => id === qualityProfileId)) {
      throw new BadRequestException(
        'Selected quality profile does not exist in Whisparr.',
      );
    }

    const defaults = { rootFolderPath, qualityProfileId };
    await this.prisma.integrationConfig.update({
      where: { type: IntegrationType.WHISPARR },
      data: {
        config: {
          ...(await this.readWhisparrSettings()),
          autoRequest: defaults,
        },
      },
    });
    return { ...options, defaults };
  }

  private async readWhisparrSettings(): Promise<Prisma.JsonObject> {
    const integration = await this.prisma.integrationConfig.findUnique({
      where: { type: IntegrationType.WHISPARR },
    });
    const config = integration?.config;
    return config && typeof config === 'object' && !Array.isArray(config)
      ? config
      : {};
  }
}
