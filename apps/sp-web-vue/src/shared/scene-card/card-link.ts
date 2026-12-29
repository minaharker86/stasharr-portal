import type { RouteLocationRaw } from 'vue-router';

/** A page in this app, or an address outside of it that opens in a new tab. */
export type CardLinkTarget = { to: RouteLocationRaw } | { href: string };
