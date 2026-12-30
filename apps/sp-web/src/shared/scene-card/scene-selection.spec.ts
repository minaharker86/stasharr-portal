import { flushPromises } from '@vue/test-utils';
import { reply } from '../../testing/api';
import { buildScene, buildScenesFeed } from '../../testing/fixtures';
import { setNearEnd } from '../../testing/intersection-observer';
import { openPage, settle, toasts } from '../../testing/open-page';

const FEED = 'GET /api/scenes';
const submitRoute = (id: string) => `POST /api/requests/${id}`;
const options = {
  scene: { stashId: 'a', title: 'Scene a', studio: null },
  defaults: { monitored: true, searchForMovie: true },
  rootFolders: [{ id: 1, path: '/data', accessible: true }],
  qualityProfiles: [{ id: 4, name: 'HD' }],
  tags: [],
};
const scene = (id: string) => buildScene({ id, title: `Scene ${id}` });

async function open(routes: Record<string, unknown> = {}) {
  const sent: string[] = [];
  const accept = (id: string) => () => {
    sent.push(id);
    return { accepted: true };
  };
  const page = await openPage('/scenes', {
    [FEED]: buildScenesFeed([
      scene('a'),
      scene('b'),
      scene('c'),
      buildScene({ id: 'd', title: 'Scene d', status: { state: 'AVAILABLE' } }),
    ]),
    'GET /api/requests/a/options': options,
    [submitRoute('a')]: accept('a'),
    [submitRoute('b')]: accept('b'),
    [submitRoute('c')]: accept('c'),
    ...routes,
  });
  const { wrapper } = page;
  const box = (id: string) => wrapper.get<HTMLInputElement>(`[aria-label="Select Scene ${id}"]`);
  const dialog = () => wrapper.find('.request-dialog');
  return {
    ...page,
    sent,
    accept,
    box,
    dialog,
    count: () => wrapper.get('.selection-count').text(),
    async openDialog(...ids: string[]) {
      for (const id of ids) {
        await box(id).setValue(true);
      }
      await wrapper.get('.selection-request').trigger('click');
      await flushPromises();
    },
    async submit() {
      await dialog().get('form').trigger('submit');
      await flushPromises();
    },
    submitLabel: () => dialog().get('button[type="submit"]').text(),
  };
}

describe('scene selection', () => {
  it('counts the selected scenes, and clears them', async () => {
    const { wrapper, box, count } = await open();
    expect(wrapper.findAll('.scene-select')).toHaveLength(3);
    expect(count()).toBe('');
    expect(wrapper.find('.selection-request').exists()).toBe(false);

    await box('a').setValue(true);
    expect(count()).toBe('1 scene selected');
    await box('b').setValue(true);
    expect(count()).toBe('2 scenes selected');
    await box('a').setValue(false);
    expect(count()).toBe('1 scene selected');

    await wrapper.get('.selection-clear').trigger('click');
    expect(count()).toBe('');
    expect(box('b').element.checked).toBe(false);
  });

  it('stays while more scenes load, and ends when the filters change', async () => {
    const { box, count, router } = await open({
      [FEED]: ({ params }: { params: Record<string, string> }) =>
        buildScenesFeed([scene(params.page === '1' ? 'a' : 'b')], {
          page: Number(params.page),
          hasMore: params.page === '1',
        }),
    });
    await box('a').setValue(true);
    setNearEnd(true);
    await flushPromises();
    await box('b').setValue(true);
    expect(count()).toBe('2 scenes selected');

    await router.push('/scenes?sort=TITLE');
    await settle();
    expect(box('a').element.checked).toBe(false);
    expect(count()).toBe('');
  });
});

describe('request for several scenes', () => {
  it('sends them one after the other with the same options', async () => {
    let answer: (value: unknown) => void = () => {};
    const { api, wrapper, sent, dialog, count, openDialog, submit, submitLabel } = await open({
      [submitRoute('a')]: () => new Promise((resolve) => (answer = resolve)),
    });
    await openDialog('c', 'a');
    expect(dialog().text()).toContain('2 scenes');
    expect(submitLabel()).toBe('Request 2 Scenes');

    await dialog().get('#request-monitored').setValue(false);
    await submit();
    expect(dialog().text()).toContain('Requesting 1 of 2');
    expect(sent).toEqual([]);
    answer({ accepted: true });
    await flushPromises();

    expect(sent).toEqual(['c']);
    const body = {
      monitored: false,
      searchForMovie: true,
      rootFolderPath: '/data',
      qualityProfileId: 4,
      tags: [],
    };
    expect(api.callsTo(submitRoute('a'))[0]?.body).toEqual(body);
    expect(api.callsTo(submitRoute('c'))[0]?.body).toEqual(body);
    expect(dialog().exists()).toBe(false);
    expect(toasts()).toEqual(['2 scene requests submitted to Whisparr']);
    expect(count()).toBe('');
    expect(wrapper.findAll('.request-cta')).toHaveLength(1);
  });

  it('continues after a failure, and sends only that scene again', async () => {
    const { api, sent, accept, dialog, count, openDialog, submit, submitLabel } = await open({
      [submitRoute('b')]: reply(502, { message: 'Studio is excluded.' }),
    });
    await openDialog('a', 'b', 'c');
    await submit();
    expect(sent).toEqual(['a', 'c']);
    expect(dialog().text()).toContain('2 of 3 scenes requested');
    expect(dialog().get('.request-failures').text()).toBe('Scene b: Studio is excluded.');
    expect(count()).toBe('1 scene selected');
    expect(submitLabel()).toBe('Retry Failed (1)');

    api.routes[submitRoute('b')] = accept('b');
    await submit();
    expect(sent).toEqual(['a', 'c', 'b']);
    expect(dialog().exists()).toBe(false);
    expect(toasts()).toEqual(['3 scene requests submitted to Whisparr']);
  });

  it('stops after the current scene, and keeps a failed one apart from the rest', async () => {
    let answer: (value: unknown) => void = () => {};
    const { sent, dialog, openDialog, submit, submitLabel } = await open({
      [submitRoute('a')]: () => new Promise((resolve) => (answer = resolve)),
    });
    await openDialog('a', 'b', 'c');
    await submit();
    const stop = dialog()
      .findAll('button')
      .find((button) => button.text() === 'Stop');
    await stop!.trigger('click');
    answer(reply(502, { message: 'Refused.' }));
    await flushPromises();
    expect(sent).toEqual([]);
    expect(submitLabel()).toBe('Request Remaining (2)');

    await submit();
    expect(sent).toEqual(['b', 'c']);
    expect(submitLabel()).toBe('Retry Failed (1)');
  });

  it('stops when the page is left, and says what is missing', async () => {
    let answer: (value: unknown) => void = () => {};
    const { sent, router, openDialog, submit } = await open({
      [submitRoute('a')]: () => new Promise((resolve) => (answer = resolve)),
    });
    await openDialog('a', 'b');
    await submit();
    await router.push('/settings/about');
    await settle();
    answer({ accepted: true });
    await flushPromises();
    expect(sent).toEqual([]);
    expect(toasts()).toEqual(['1 of 2 scene requests submitted']);
  });
});
