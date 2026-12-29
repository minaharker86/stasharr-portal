export interface NavItem {
  label: string;
  route: string;
  icon: string;
  /** Path of the detail pages that also belong to this item, such as `/scene/`. */
  detailPrefix?: string;
  /** Points to the place where broken integrations are repaired. */
  showsAlert?: boolean;
}

const HOME: NavItem = { label: 'Home', route: '/home', icon: 'pi pi-home' };
const SCENES: NavItem = {
  label: 'Scenes',
  route: '/scenes',
  icon: 'pi pi-video',
  detailPrefix: '/scene/',
};
const ACQUISITION: NavItem = {
  label: 'Acquisition',
  route: '/acquisition',
  icon: 'pi pi-inbox',
};
const LIBRARY: NavItem = { label: 'Library', route: '/library', icon: 'pi pi-folder-open' };
const PERFORMERS: NavItem = {
  label: 'Performers',
  route: '/performers',
  icon: 'pi pi-users',
  detailPrefix: '/performer/',
};
const STUDIOS: NavItem = {
  label: 'Studios',
  route: '/studios',
  icon: 'pi pi-building',
  detailPrefix: '/studio/',
};
const SETTINGS: NavItem = {
  label: 'Settings',
  route: '/settings',
  icon: 'pi pi-cog',
  detailPrefix: '/settings/',
  showsAlert: true,
};

export const MOBILE_PRIMARY_NAV_ITEMS = [HOME, SCENES, ACQUISITION, LIBRARY];
export const MOBILE_SECONDARY_NAV_ITEMS = [PERFORMERS, STUDIOS, SETTINGS];
export const DESKTOP_NAV_ITEMS = [...MOBILE_PRIMARY_NAV_ITEMS, ...MOBILE_SECONDARY_NAV_ITEMS];

export function isNavItemActive(item: NavItem, path: string): boolean {
  return path === item.route || (!!item.detailPrefix && path.startsWith(item.detailPrefix));
}
