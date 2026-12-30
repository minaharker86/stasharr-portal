import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { PrismaService } from '../prisma/prisma.service';
import { CatalogProviderService } from '../providers/catalog/catalog-provider.service';
import { WhisparrAdapter } from '../providers/whisparr/whisparr.adapter';
import { RequestsService } from '../requests/requests.service';
import { AutoRequestsService } from './auto-requests.service';
import { UpdateStudioAutoRequestDto } from './dto/auto-request.dto';

const DEFAULTS = { rootFolderPath: '/data', qualityProfileId: 1 };

describe('AutoRequestsService', () => {
  const setting = {
    findUnique: jest.fn(),
    update: jest.fn(),
    upsert: jest.fn(),
  };
  const scene = { count: jest.fn(), deleteMany: jest.fn() };
  const integration = { findUnique: jest.fn(), update: jest.fn() };
  const prisma = {
    studioAutoRequest: setting,
    autoRequestScene: scene,
    integrationConfig: integration,
    $transaction: (work: (tx: unknown) => unknown) => work(prisma),
  };
  const service = new AutoRequestsService(
    prisma as unknown as PrismaService,
    {
      getConfiguredCatalogProvider: () =>
        Promise.resolve({ providerKey: 'STASHDB' }),
    } as unknown as CatalogProviderService,
    {
      getRootFolders: () =>
        Promise.resolve([
          { id: 1, path: '/data', accessible: true },
          { id: 2, path: '/gone', accessible: false },
        ]),
      getQualityProfiles: () => Promise.resolve([{ id: 1, name: 'HD' }]),
    } as unknown as WhisparrAdapter,
    { getWhisparrConfig: () => Promise.resolve({}) } as RequestsService,
  );

  beforeEach(() => {
    jest.resetAllMocks();
    setting.findUnique.mockResolvedValue(null);
    scene.count.mockResolvedValue(0);
    integration.findUnique.mockResolvedValue({
      config: { other: 1, autoRequest: DEFAULTS },
    });
  });

  it('is off for a studio that was never changed', async () => {
    await expect(service.getStudio('studio-1')).resolves.toEqual({
      enabled: false,
      maxPerDay: 5,
      requestedToday: 0,
      waiting: 0,
      retrying: 0,
      failed: 0,
      defaultsReady: true,
    });
  });

  it('starts from now when it is turned on', async () => {
    const before = Date.now();
    await service.updateStudio('studio-1', { enabled: true, maxPerDay: 3 });
    const [[{ update }]] = setting.upsert.mock.calls as [
      [{ update: { enabledAt: Date } }],
    ];
    expect(update).toMatchObject({ enabled: true, maxPerDay: 3 });
    expect(update.enabledAt.getTime()).toBeGreaterThanOrEqual(before);
  });

  it('forgets the waiting scenes when it is turned off', async () => {
    setting.findUnique.mockResolvedValue({ enabled: true });
    await service.updateStudio('studio-1', { enabled: false, maxPerDay: 3 });
    expect(scene.deleteMany).toHaveBeenCalledWith({
      where: {
        providerKey: 'STASHDB',
        studioId: 'studio-1',
        status: 'PENDING',
      },
    });
  });

  it('keeps the start and the waiting scenes when only the limit changes', async () => {
    setting.findUnique.mockResolvedValue({ enabled: true });
    await service.updateStudio('studio-1', { enabled: true, maxPerDay: 9 });
    expect(setting.update.mock.calls[0]).toEqual([
      expect.objectContaining({ data: { maxPerDay: 9 } }),
    ]);
    expect(setting.upsert).not.toHaveBeenCalled();
    expect(scene.deleteMany).not.toHaveBeenCalled();
  });

  it('cannot be turned on without defaults', async () => {
    integration.findUnique.mockResolvedValue({ config: null });
    await expect(
      service.updateStudio('studio-1', { enabled: true, maxPerDay: 3 }),
    ).rejects.toThrow('Choose a root folder');
    expect(setting.upsert).not.toHaveBeenCalled();
  });

  it('saves the defaults next to other settings', async () => {
    await service.updateDefaults(DEFAULTS);
    expect(integration.update).toHaveBeenCalledWith({
      where: { type: 'WHISPARR' },
      data: { config: { other: 1, autoRequest: DEFAULTS } },
    });
  });

  it.each([
    [{ ...DEFAULTS, rootFolderPath: '/gone' }, 'root folder'],
    [{ ...DEFAULTS, qualityProfileId: 7 }, 'quality profile'],
  ])('rejects defaults that Whisparr does not offer', async (dto, message) => {
    await expect(service.updateDefaults(dto)).rejects.toThrow(message);
    expect(integration.update).not.toHaveBeenCalled();
  });

  it.each([
    [1, true],
    [50, true],
    [0, false],
    [51, false],
    [1.5, false],
    ['5', false],
  ])('validates a limit of %p', async (maxPerDay, valid) => {
    const dto = plainToInstance(UpdateStudioAutoRequestDto, {
      enabled: true,
      maxPerDay,
    });
    expect((await validate(dto)).length === 0).toBe(valid);
  });
});
