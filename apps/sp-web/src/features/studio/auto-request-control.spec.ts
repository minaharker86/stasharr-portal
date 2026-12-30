import { reply } from '../../testing/api';
import { buildAutoRequest, buildScenesFeed, buildStudioDetails } from '../../testing/fixtures';
import { openPage, settle } from '../../testing/open-page';

const GET = 'GET /api/studios/studio-1/auto-request';
const PUT = 'PUT /api/studios/studio-1/auto-request';

describe('automatic requests of a studio', () => {
  async function open(routes: Record<string, unknown> = {}) {
    const { api, wrapper } = await openPage('/studio/studio-1', {
      'GET /api/studios/studio-1': buildStudioDetails(),
      'GET /api/scenes': buildScenesFeed(),
      [GET]: buildAutoRequest(),
      [PUT]: ({ body }: { body: object }) => buildAutoRequest(body),
      ...routes,
    });
    const control = wrapper.get('.auto-request');
    return {
      api,
      control,
      toggle: () => control.get<HTMLInputElement>('input[type="checkbox"]'),
      max: () => control.get<HTMLInputElement>('input[type="number"]'),
      saved: () => api.callsTo(PUT).map(({ body }) => body),
      setMax: async (value: string) => {
        // Also reports the change, as when someone leaves the field.
        await control.get('input[type="number"]').setValue(value);
        await settle();
      },
    };
  }

  it('shows the limit only while it is on', async () => {
    const { control, toggle, max, saved } = await open();
    expect(control.find('input[type="number"]').exists()).toBe(false);
    await toggle().setValue(true);
    await settle();
    expect(saved()).toEqual([{ enabled: true, maxPerDay: 5 }]);
    expect(max().element.value).toBe('5');
    await toggle().setValue(false);
    await settle();
    expect(saved().at(-1)).toEqual({ enabled: false, maxPerDay: 5 });
    expect(control.find('input[type="number"]').exists()).toBe(false);
  });

  it('shows how many scenes were requested and wait', async () => {
    const { control } = await open({
      [GET]: buildAutoRequest({
        enabled: true,
        requestedToday: 2,
        waiting: 7,
        retrying: 1,
        failed: 3,
      }),
    });
    expect(control.get('[role="status"]').text()).toContain(
      '2 requested today, 7 waiting, 1 not accepted by Whisparr yet, 3 given up after two weeks.',
    );
  });

  it('explains a limit that is not valid, and can still be turned off', async () => {
    const { control, toggle, saved, setMax } = await open({
      [GET]: buildAutoRequest({ enabled: true }),
    });
    for (const value of ['0', '51', '1.5', '']) {
      await setMax(value);
      expect(control.text()).toContain('Enter a whole number from 1 to 50. The limit is still 5.');
    }
    expect(saved()).toEqual([]);
    await setMax('12');
    expect(control.text()).not.toContain('Enter a whole number');
    expect(saved()).toEqual([{ enabled: true, maxPerDay: 12 }]);
    await setMax('0');
    await toggle().setValue(false);
    await settle();
    expect(saved().at(-1)).toEqual({ enabled: false, maxPerDay: 12 });
  });

  it('goes back to what is saved when a change fails', async () => {
    const { control, toggle } = await open({ [PUT]: reply(409, { message: 'Not now.' }) });
    await toggle().setValue(true);
    await settle();
    expect(control.text()).toContain('Not now.');
    expect(toggle().element.checked).toBe(false);
  });

  it('saves the last of several quick changes', async () => {
    const finish: (() => void)[] = [];
    const { toggle, saved } = await open({
      [PUT]: ({ body }: { body: object }) =>
        new Promise((resolve) => finish.push(() => resolve(buildAutoRequest(body)))),
    });
    await toggle().setValue(true);
    await toggle().setValue(false);
    await settle();
    expect(saved()).toHaveLength(1);
    finish[0]();
    await settle();
    finish[1]();
    await settle();
    expect(saved().at(-1)).toMatchObject({ enabled: false });
    expect(toggle().element.checked).toBe(false);
  });

  it('points to the settings until the defaults are chosen', async () => {
    const { control, toggle } = await open({ [GET]: buildAutoRequest({ defaultsReady: false }) });
    expect(toggle().element.disabled).toBe(true);
    expect(control.get('a').attributes('href')).toBe('/settings/integrations');
  });

  it('can be loaded again after an error', async () => {
    const { api, control } = await open({ [GET]: reply(502) });
    expect(control.text()).toContain('Failed to load the automatic requests of this studio.');
    api.routes[GET] = buildAutoRequest();
    await control.get('button').trigger('click');
    await settle();
    expect(control.text()).toContain('Request new releases automatically');
  });
});
