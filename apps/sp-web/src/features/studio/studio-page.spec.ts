import Select from 'primevue/select';
import type { StudioDetailsChild } from '../../core/api/discover.types';
import { reply } from '../../testing/api';
import {
  buildAutoRequest,
  buildScene,
  buildScenesFeed,
  buildStudioDetails,
} from '../../testing/fixtures';
import { field, openPage, pressEscape, settle, useRealTransitions } from '../../testing/open-page';

const SCENES = 'GET /api/scenes';
const DEFAULT_PARAMS = {
  page: '1',
  perPage: '24',
  sort: 'DATE',
  direction: 'DESC',
  tagMode: 'OR',
  studioIds: 'studio-1',
};
const child: StudioDetailsChild = {
  id: 'child-1',
  name: 'Child',
  aliases: [],
  deleted: true,
  isFavorite: false,
  createdAt: null,
  updatedAt: null,
  imageUrl: null,
};
const dialog = () => document.querySelector<HTMLElement>('.studio-dialog');
const pageIsLocked = () => document.body.classList.contains('p-overflow-hidden');
const inDialog = (selector: string) => dialog()!.querySelector<HTMLElement>(selector)!;

async function open(path: string, routes: Record<string, unknown> = {}) {
  const page = await openPage(path, {
    'GET /api/studios/studio-1': buildStudioDetails({ childStudios: [child] }),
    'GET /api/studios/child-1': buildStudioDetails({ id: 'child-1', name: 'Child' }),
    'GET /api/studios/studio-1/auto-request': buildAutoRequest(),
    'GET /api/studios/child-1/auto-request': buildAutoRequest(),
    [SCENES]: buildScenesFeed(),
    ...routes,
  });
  return {
    ...page,
    /** The parameters of the requests for scenes of a studio. */
    requests: () =>
      page.api
        .callsTo(SCENES)
        .map((call) => call.params)
        .filter((params) => params.studioIds),
  };
}

describe('studio page', () => {
  it('shows the studio, its relatives and its scenes', async () => {
    const { wrapper, requests } = await open('/studio/studio-1', {
      'GET /api/studios/studio-1': buildStudioDetails({
        childStudios: [child],
        parentStudio: {
          id: 'parent-1',
          name: 'Parent',
          aliases: ['P'],
          isFavorite: false,
          urls: [],
        },
        urls: [
          {
            url: 'https://example.com/studio',
            type: 'HOME',
            siteName: null,
            siteUrl: null,
            siteIcon: null,
          },
        ],
      }),
    });
    expect(wrapper.get('h1').text()).toBe('Studio One');
    expect(wrapper.get('.app-back-link').text()).toBe('Back to Studios');
    expect(wrapper.get('.hierarchy-card').text()).toContain('Aliases: P');
    expect(wrapper.get('.child-card').text()).toContain('Deleted');
    expect(wrapper.get('.source-link').attributes()).toMatchObject({
      href: 'https://example.com/studio',
      rel: 'noopener noreferrer',
      'aria-label': 'Open HOME in a new tab',
    });
    expect(requests()).toEqual([DEFAULT_PARAMS]);
  });

  it('keeps the filters in the address', async () => {
    const { wrapper, requests, url } = await open('/studio/studio-1?fav=ALL&title=beach');
    expect(requests()).toEqual([{ ...DEFAULT_PARAMS, favorites: 'ALL', title: 'beach' }]);
    await wrapper.get('.sort-direction-toggle').trigger('click');
    await settle();
    field(wrapper, Select, 'studio-favorites-label').vm.$emit('update:modelValue', 'NONE');
    await settle();
    expect(url()).toBe('/studio/studio-1?title=beach&dir=ASC');
    vi.useFakeTimers();
    await wrapper.get('.title-input').setValue('sea');
    await vi.advanceTimersByTimeAsync(300);
    expect(url()).toBe('/studio/studio-1?title=sea&dir=ASC');
    expect(requests().at(-1)).toEqual({ ...DEFAULT_PARAMS, direction: 'ASC', title: 'sea' });
  });

  it('starts again for another studio', async () => {
    const { wrapper, router, requests } = await open('/studio/studio-1?title=beach');
    await router.push('/studio/child-1');
    await settle();
    expect(wrapper.get('h1').text()).toBe('Child');
    expect(requests().slice(1)).toEqual([{ ...DEFAULT_PARAMS, studioIds: 'child-1' }]);
    expect(wrapper.get<HTMLInputElement>('.title-input').element.value).toBe('');
  });
});

describe('studio dialog', () => {
  it('opens over a page and ignores the filters of that page', async () => {
    const { wrapper, requests, url } = await open('/studio/studio-1?sort=TITLE');
    expect(dialog()).toBeNull();
    await wrapper.get('.child-card a').trigger('click');
    await settle();
    expect(url()).toBe('/studio/studio-1?sort=TITLE&studio=child-1');
    expect(inDialog('h1').textContent).toBe('Child');
    expect(inDialog('.app-back-link')).toBeNull();
    expect(inDialog('main')).toBeNull();
    expect(requests().at(-1)).toEqual({ ...DEFAULT_PARAMS, studioIds: 'child-1' });
  });

  it('keeps its own filters out of the address', async () => {
    const { requests, url } = await open('/library?studio=studio-1', {
      'GET /api/library/scenes': { ...buildScenesFeed([]), latestSyncAt: null },
    });
    inDialog('.sort-direction-toggle').click();
    await settle();
    expect(requests().at(-1)).toEqual({ ...DEFAULT_PARAMS, direction: 'ASC' });

    vi.useFakeTimers();
    const input = inDialog('.title-input') as HTMLInputElement;
    input.value = 'beach';
    input.dispatchEvent(new Event('input'));
    await vi.advanceTimersByTimeAsync(300);
    expect(requests().at(-1)).toEqual({ ...DEFAULT_PARAMS, direction: 'ASC', title: 'beach' });
    expect(url()).toBe('/library?studio=studio-1');
  });

  it('shows a child studio in the same dialog, and closes without other changes', async () => {
    const { url } = await open('/scenes?sort=TITLE&studio=studio-1');
    inDialog('.child-card a').click();
    await settle();
    expect(url()).toBe('/scenes?sort=TITLE&studio=child-1');
    expect(document.querySelectorAll('.studio-dialog h1')).toHaveLength(1);
    expect(inDialog('h1').textContent).toBe('Child');
    inDialog('[aria-label="Close studio"]').click();
    await settle();
    expect(url()).toBe('/scenes?sort=TITLE');
  });

  it('leaves modified clicks to the browser', async () => {
    const { wrapper, url } = await open('/studio/studio-1');
    const link = wrapper.get('.child-card a');
    expect(link.attributes('href')).toBe('/studio/child-1');
    const event = new MouseEvent('click', { bubbles: true, cancelable: true, ctrlKey: true });
    let prevented = true;
    // Runs after the link, and stops jsdom from following it.
    document.addEventListener(
      'click',
      (e) => {
        prevented = e.defaultPrevented;
        e.preventDefault();
      },
      { once: true },
    );
    link.element.dispatchEvent(event);
    await settle();
    expect(prevented).toBe(false);
    expect(url()).toBe('/studio/studio-1');
  });

  it('closes only the request dialog on Escape', async () => {
    useRealTransitions();
    const { url } = await open('/scenes?studio=studio-1', {
      'GET /api/requests/scene-1/options': reply(502),
    });
    const requestDialog = () => document.querySelector('.request-dialog');
    inDialog('.request-cta').click();
    await settle();
    expect(requestDialog()).not.toBeNull();

    pressEscape();
    await vi.waitFor(() => expect(requestDialog()).toBeNull());
    expect(url()).toBe('/scenes?studio=studio-1');
    expect(pageIsLocked()).toBe(true);

    pressEscape();
    await vi.waitFor(() => expect(dialog()).toBeNull());
    expect(url()).toBe('/scenes');
    expect(pageIsLocked()).toBe(false);
  });

  it('requests selected scenes, and only the request dialog closes on Escape', async () => {
    useRealTransitions();
    await open('/scenes?studio=studio-1', {
      [SCENES]: buildScenesFeed([buildScene(), buildScene({ id: 'scene-2' })]),
      'GET /api/requests/scene-1/options': reply(502),
    });
    dialog()!
      .querySelectorAll<HTMLInputElement>('.scene-select input')
      .forEach((box) => box.click());
    await settle();
    expect(inDialog('.selection-count').textContent).toContain('2 scenes selected');
    inDialog('.selection-request').click();
    await settle();
    const requestDialog = () => document.querySelector('.request-dialog');
    expect(requestDialog()?.textContent).toContain('2 scenes');

    pressEscape();
    await vi.waitFor(() => expect(requestDialog()).toBeNull());
    expect(dialog()).not.toBeNull();
    expect(inDialog('.selection-count').textContent).toContain('2 scenes selected');
  });

  it('keeps the page behind it still when another studio opens', async () => {
    useRealTransitions();
    await open('/scenes?studio=studio-1');
    await vi.waitFor(() => expect(pageIsLocked()).toBe(true));
    inDialog('.child-card a').click();
    await settle();
    expect(inDialog('h1').textContent).toBe('Child');
    expect(pageIsLocked()).toBe(true);
  });
});
