import type { RouteLocationRaw } from 'vue-router';

/** A scene for the dialog, a page in this app, or an address outside of it for a new tab. */
export type CardLinkTarget = { sceneId: string } | { to: RouteLocationRaw } | { href: string };
