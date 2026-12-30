import { RouterLinkStub, mount } from '@vue/test-utils';
import { h } from 'vue';
import { createMemoryHistory, createRouter } from 'vue-router';
import type { SceneStatusState } from '../../core/api/discover.types';
import { buildScene } from '../../testing/fixtures';
import SceneCard from './SceneCard.vue';
import SceneCardShell from './SceneCardShell.vue';

const router = createRouter({
  history: createMemoryHistory(),
  routes: [{ path: '/:page(.*)', component: RouterLinkStub }],
});
const global = { plugins: [router] };
const link = { to: { path: '/scene/scene-1', query: { returnTo: '/scenes' } } };

describe('SceneCard', () => {
  it('links to the scene and to its studio, and asks to request it', async () => {
    const wrapper = mount(SceneCard, {
      global,
      props: { item: buildScene(), requestable: true, link, studioFilterPage: 'scenes' },
    });
    const sceneLink = wrapper.get('.media-link-stretch');
    expect(sceneLink.attributes('href')).toBe('/scene/scene-1?returnTo=/scenes');
    expect(sceneLink.attributes('aria-label')).toBe('Scene Title');
    const studioLink = wrapper.get('.studio-badge-link');
    expect(studioLink.attributes('href')).toBe('/scenes?studios=studio-1&studioNames=Studio+One');
    expect(studioLink.attributes('aria-label')).toBe('Filter scenes by studio Studio One');
    expect(wrapper.find('.status-icon').exists()).toBe(false);

    await wrapper.get('.request-cta').trigger('click');
    expect(wrapper.emitted('request')).toEqual([
      [{ id: 'scene-1', title: 'Scene Title', imageUrl: 'http://cdn.local/image.jpg' }],
    ]);
  });

  it('has a checkbox only when it can be selected', async () => {
    const wrapper = mount(SceneCard, { global, props: { item: buildScene(), link } });
    expect(wrapper.find('.scene-select').exists()).toBe(false);

    await wrapper.setProps({ selectable: true });
    const checkbox = wrapper.get('.media-top > :first-child input');
    expect(checkbox.attributes('aria-label')).toBe('Select Scene Title');
    await checkbox.setValue(true);
    expect(wrapper.emitted('update:selected')).toEqual([[true]]);
  });

  it.each<[SceneStatusState, string, boolean]>([
    ['NOT_REQUESTED', 'Not Requested', false],
    ['REQUESTED', 'Requested', true],
    ['DOWNLOADING', 'Downloading', true],
    ['IMPORT_PENDING', 'Awaiting Import', true],
    ['AVAILABLE', 'In Library', true],
    ['FAILED', 'Failed', true],
  ])('shows the status %s', (state, label, hasIcon) => {
    const wrapper = mount(SceneCard, {
      global,
      props: { item: buildScene({ status: { state } }), link },
    });
    expect(wrapper.find('.request-cta').exists()).toBe(false);
    expect(wrapper.get('.footer-status-badge').text()).toBe(label);
    expect(wrapper.find(`.status-icon[aria-label="${label}"]`).exists()).toBe(hasIcon);
  });

  it('opens an external scene in a new tab', () => {
    const wrapper = mount(SceneCard, {
      global,
      props: { item: buildScene(), variant: 'rail', link: { href: 'http://stash.local/scenes/1' } },
    });
    const sceneLink = wrapper.get('.media-link-stretch');
    expect(sceneLink.attributes()).toMatchObject({
      href: 'http://stash.local/scenes/1',
      target: '_blank',
      rel: 'noopener noreferrer',
    });
    expect(wrapper.classes()).toContain('scene-card-variant-rail');
    expect(wrapper.find('.studio-badge-link').exists()).toBe(false);
  });

  it('shows library badges and a footer link or label', async () => {
    const target = { href: 'http://stash.local/scenes/411' };
    const wrapper = mount(SceneCard, {
      global,
      props: {
        item: { ...buildScene({ releaseDate: null }), status: null },
        link,
        topBadges: ['Local'],
        footerLink: { label: 'View in Stash', target },
      },
    });
    expect(wrapper.get('.top-badge').text()).toBe('Local');
    expect(wrapper.get('.media-date').text()).toBe('No date');
    expect(wrapper.get('.footer-link').text()).toBe('View in Stash');
    expect(wrapper.get('.footer-link').attributes('href')).toBe(target.href);

    await wrapper.setProps({ footerLink: null, footerBadge: 'Local only' });
    expect(wrapper.get('.footer-pill').text()).toBe('Local only');
    expect(wrapper.find('.footer-status-badge').exists()).toBe(false);
  });
});

describe('SceneCardShell', () => {
  const item = buildScene({ imageUrl: null, cardImageUrl: null, studioImageUrl: null });

  it('shows its slots, and the studio name without a logo', () => {
    const wrapper = mount(SceneCardShell, {
      global,
      props: { item, link },
      slots: {
        placeholder: 'Missing artwork',
        topRight: 'Top flag',
        mediaFooter: 'Footer copy',
        body: () => h('p', { class: 'body' }, 'Body copy'),
      },
    });
    expect(wrapper.get('.thumbnail.placeholder').text()).toBe('Missing artwork');
    expect(wrapper.get('.text-badge').text()).toBe('Studio One');
    expect(wrapper.get('.media-top-right').text()).toBe('Top flag');
    expect(wrapper.get('.media-bottom').text()).toBe('Footer copy');
    expect(wrapper.get('.card > .body').text()).toBe('Body copy');
  });

  it('leaves out empty areas', () => {
    const wrapper = mount(SceneCardShell, {
      global,
      props: { item: { ...item, studio: null }, link },
    });
    expect(wrapper.find('.media-top').exists()).toBe(false);
    expect(wrapper.find('.media-bottom').exists()).toBe(false);
  });
});
