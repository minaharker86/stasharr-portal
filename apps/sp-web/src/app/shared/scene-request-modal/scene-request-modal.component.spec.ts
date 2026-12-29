import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Subject, of, throwError } from 'rxjs';
import { DiscoverService } from '../../core/api/discover.service';
import { SceneRequestOptions } from '../../core/api/discover.types';
import { AppNotificationsService } from '../../core/notifications/app-notifications.service';
import { SceneRequestModalComponent } from './scene-request-modal.component';

@Component({
  imports: [SceneRequestModalComponent],
  template: `<app-scene-request-modal
    [open]="open()"
    [sceneId]="sceneId()"
    sceneTitle="Test Scene"
    (closed)="closed()"
    (submitted)="submitted($event)"
  />`,
})
class HostComponent {
  readonly open = signal(true);
  readonly sceneId = signal<string | null>('scene-1');
  readonly closed = vi.fn();
  readonly submitted = vi.fn();
}

function buildOptions(overrides: Partial<SceneRequestOptions> = {}): SceneRequestOptions {
  return {
    scene: { stashId: 'scene-1', title: 'Test Scene', studio: null },
    defaults: { monitored: true, searchForMovie: false },
    rootFolders: [
      { id: 1, path: '/offline', accessible: false },
      { id: 2, path: '/data', accessible: true },
    ],
    qualityProfiles: [
      { id: 4, name: 'HD' },
      { id: 5, name: 'UHD' },
    ],
    tags: [{ id: 9, label: 'stasharr' }],
    ...overrides,
  };
}

describe('SceneRequestModalComponent', () => {
  const getSceneRequestOptions = vi.fn();
  const submitSceneRequest = vi.fn();
  const success = vi.fn();

  beforeEach(() => {
    getSceneRequestOptions.mockReset().mockReturnValue(of(buildOptions()));
    submitSceneRequest.mockReset().mockReturnValue(of({ accepted: true }));
    success.mockReset();
    TestBed.configureTestingModule({
      providers: [
        {
          provide: DiscoverService,
          useValue: { getSceneRequestOptions, submitSceneRequest },
        },
        { provide: AppNotificationsService, useValue: { success } },
      ],
    });
  });

  afterEach(() => {
    TestBed.resetTestingModule();
  });

  async function render(setup: (host: HostComponent) => void = () => {}) {
    const fixture = TestBed.createComponent(HostComponent);
    const host = fixture.componentInstance;
    setup(host);
    const settle = async () => {
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();
    };
    await settle();

    const dialog = () => document.querySelector<HTMLElement>('.request-dialog');
    const click = async (label: string) => {
      const button = Array.from(dialog()!.querySelectorAll('button')).find(
        (candidate) => candidate.textContent?.trim() === label,
      );
      expect(button, label).toBeDefined();
      button!.click();
      await settle();
    };
    return { host, settle, dialog, click };
  }

  it('loads nothing while closed', async () => {
    const { dialog } = await render((host) => host.open.set(false));
    expect(dialog()).toBeNull();
    expect(getSceneRequestOptions).not.toHaveBeenCalled();
  });

  it('submits the defaults with the first accessible folder and first profile', async () => {
    const { host, dialog, click } = await render();
    expect(dialog()?.textContent).toContain('Test Scene');
    expect(dialog()?.textContent).toContain('/data');

    await click('Submit Request');

    expect(submitSceneRequest).toHaveBeenCalledExactlyOnceWith('scene-1', {
      monitored: true,
      rootFolderPath: '/data',
      searchForMovie: false,
      qualityProfileId: 4,
      tags: [],
    });
    expect(success).toHaveBeenCalledOnce();
    expect(host.submitted).toHaveBeenCalledExactlyOnceWith('scene-1');
    expect(host.closed).toHaveBeenCalledOnce();
  });

  it('sends changed toggles', async () => {
    const { dialog, settle, click } = await render();
    dialog()!.querySelector<HTMLInputElement>('input#request-monitored')!.click();
    dialog()!.querySelector<HTMLInputElement>('input#request-search-now')!.click();
    await settle();
    await click('Submit Request');

    expect(submitSceneRequest.mock.lastCall?.[1]).toMatchObject({
      monitored: false,
      searchForMovie: true,
    });
  });

  it('hides the tags field when Whisparr has no tags', async () => {
    getSceneRequestOptions.mockReturnValue(of(buildOptions({ tags: [] })));
    const { dialog } = await render();
    expect(dialog()?.textContent).toContain('Quality Profile');
    expect(dialog()?.textContent).not.toContain('Tags');
  });

  it('does not submit without a quality profile', async () => {
    getSceneRequestOptions.mockReturnValue(of(buildOptions({ qualityProfiles: [] })));
    const { host, click } = await render();
    await click('Submit Request');
    expect(submitSceneRequest).not.toHaveBeenCalled();
    expect(host.closed).not.toHaveBeenCalled();
  });

  it('cannot be closed or resubmitted while submitting, and keeps the form on failure', async () => {
    const response = new Subject<never>();
    submitSceneRequest.mockReturnValue(response);
    const { host, dialog, click, settle } = await render();

    await click('Submit Request');
    await click('Submitting...');
    await click('Close');
    await click('Cancel');
    expect(submitSceneRequest).toHaveBeenCalledOnce();
    expect(host.closed).not.toHaveBeenCalled();

    response.error(new Error('failed'));
    await settle();
    expect(dialog()?.textContent).toContain('Failed to submit request to the API.');
    expect(host.submitted).not.toHaveBeenCalled();

    await click('Cancel');
    expect(host.closed).toHaveBeenCalledOnce();
  });

  it('reports a failed options request and loads again when reopened', async () => {
    getSceneRequestOptions.mockReturnValueOnce(throwError(() => new Error('failed')));
    const { host, dialog, settle } = await render();
    expect(dialog()?.textContent).toContain('Failed to load request options from the API.');

    host.open.set(false);
    await settle();
    host.open.set(true);
    await settle();
    expect(getSceneRequestOptions).toHaveBeenCalledTimes(2);
    expect(dialog()?.textContent).toContain('Submit Request');
  });

  it('reuses options for the same scene and loads them for another', async () => {
    const { host, settle } = await render();
    for (const sceneId of ['scene-1', 'scene-2']) {
      host.open.set(false);
      await settle();
      host.sceneId.set(sceneId);
      host.open.set(true);
      await settle();
    }
    expect(getSceneRequestOptions.mock.calls).toEqual([['scene-1'], ['scene-2']]);
  });

  it('ignores options that arrive after switching to another scene', async () => {
    const first = new Subject<SceneRequestOptions>();
    const second = new Subject<SceneRequestOptions>();
    getSceneRequestOptions.mockReturnValueOnce(first).mockReturnValueOnce(second);
    const { host, dialog, settle } = await render();
    expect(dialog()?.textContent).toContain('Loading request options...');

    host.sceneId.set('scene-2');
    await settle();
    first.next(buildOptions());
    first.complete();
    await settle();
    expect(dialog()?.textContent).toContain('Loading request options...');

    second.next(buildOptions({ rootFolders: [{ id: 3, path: '/second', accessible: true }] }));
    second.complete();
    await settle();
    expect(dialog()?.textContent).toContain('/second');
  });

  it('explains a missing scene id', async () => {
    const { dialog } = await render((host) => host.sceneId.set(null));
    expect(dialog()?.textContent).toContain('Scene id is required to request this scene.');
    expect(getSceneRequestOptions).not.toHaveBeenCalled();
  });
});
