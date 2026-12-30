<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import { useRoute, useRouter, type RouteLocationNormalizedLoaded } from 'vue-router';
import { useAuthStore } from '../core/api/auth.store';
import { useRuntimeHealthStore } from '../core/api/runtime-health.store';
import { summarizeRuntimeDegradedState } from '../core/api/runtime-health.types';
import { useSetupStore } from '../core/api/setup.store';
import { summarizeDegradedSetupState } from '../core/api/setup.types';
import { useNotifications } from '../core/notifications/use-notifications';
import PerformerDialog from '../shared/performer-dialog/PerformerDialog.vue';
import SceneDialog from '../shared/scene-dialog/SceneDialog.vue';
import StudioDialog from '../shared/studio-dialog/StudioDialog.vue';
import { useMediaQuery } from '../shared/use-media-query';
import {
  DESKTOP_NAV_ITEMS,
  MOBILE_PRIMARY_NAV_ITEMS,
  MOBILE_SECONDARY_NAV_ITEMS,
  isNavItemActive,
} from './nav-items';

const SETUP_STATUS_POLL_INTERVAL_MS = 30_000;

const route = useRoute();
const router = useRouter();
const auth = useAuthStore();
const setup = useSetupStore();
const runtimeHealth = useRuntimeHealthStore();
const notifications = useNotifications();

const isPhone = useMediaQuery('(max-width: 720px)');
const collapsed = ref(false);
const moreMenuOpen = ref(false);
const loggingOut = ref(false);

const username = computed(() => auth.status?.username ?? null);
const logoutLabel = computed(() => (loggingOut.value ? 'Signing out...' : 'Log out'));
const moreNavActive = computed(() =>
  MOBILE_SECONDARY_NAV_ITEMS.some((item) => isNavItemActive(item, route.path)),
);

const degradedState = computed(() => {
  const setupState = summarizeDegradedSetupState(setup.status);
  if (setupState) {
    return { eyebrow: 'Repair needed', message: setupState.message };
  }

  const runtimeState = summarizeRuntimeDegradedState(
    runtimeHealth.status,
    setup.status?.catalogProvider,
  );
  return runtimeState && { eyebrow: 'Runtime outage', message: runtimeState.message };
});

/**
 * Gives, for example, each studio a new page instead of reusing the old one. A page with pages
 * inside it, such as Settings, stays while someone moves between those.
 */
function pageKey({ matched, path }: RouteLocationNormalizedLoaded): string {
  return matched.length > 2 ? matched[1].path : path;
}

function refreshSetupStatus(): void {
  // A failure keeps the last known status. The next check tries again.
  setup.refresh().catch(() => {});
}

// The route guard has already loaded the status for the first page.
watch(
  () => route.fullPath,
  () => {
    moreMenuOpen.value = false;
    refreshSetupStatus();
  },
);
watch(isPhone, () => {
  moreMenuOpen.value = false;
});

runtimeHealth.ensureStarted();
const setupTimer = setInterval(refreshSetupStatus, SETUP_STATUS_POLL_INTERVAL_MS);
onBeforeUnmount(() => {
  clearInterval(setupTimer);
  runtimeHealth.stop();
});

async function logout(): Promise<void> {
  if (loggingOut.value) {
    return;
  }

  loggingOut.value = true;
  moreMenuOpen.value = false;
  try {
    await auth.logout();
    notifications.info('Signed out');
  } catch {
    auth.clear();
  }
  await router.push('/login');
  loggingOut.value = false;
}
</script>

<template>
  <div class="app-shell-layout">
    <div class="layout" :class="{ collapsed: !isPhone && collapsed, 'mobile-shell': isPhone }">
      <aside v-if="!isPhone" class="sidebar" data-testid="desktop-sidebar">
        <div class="sidebar-head">
          <p class="brand" :class="{ compact: collapsed }">{{ collapsed ? 'S' : 'Stasharr' }}</p>

          <button
            type="button"
            class="collapse-btn"
            :aria-label="collapsed ? 'Expand navigation' : 'Collapse navigation'"
            :aria-expanded="!collapsed"
            @click="collapsed = !collapsed"
          >
            <i
              :class="collapsed ? 'pi pi-angle-double-right' : 'pi pi-angle-double-left'"
              aria-hidden="true"
            ></i>
          </button>
        </div>

        <nav class="nav" aria-label="Primary navigation">
          <RouterLink
            v-for="item in DESKTOP_NAV_ITEMS"
            :key="item.route"
            :to="item.route"
            class="nav-item"
            :class="{
              active: isNavItemActive(item, route.path),
              'has-alert': item.showsAlert && degradedState,
            }"
            :aria-label="collapsed ? item.label : undefined"
          >
            <span class="icon" aria-hidden="true"><i :class="item.icon"></i></span>
            <template v-if="!collapsed">
              <span>{{ item.label }}</span>
              <span
                v-if="item.showsAlert && degradedState"
                class="nav-badge"
                data-testid="settings-nav-indicator"
                >Repair</span
              >
            </template>
          </RouterLink>
        </nav>

        <section class="sidebar-footer">
          <p v-if="username" class="session-user">{{ username }}</p>
          <button type="button" class="logout-btn" :disabled="loggingOut" @click="logout">
            {{ logoutLabel }}
          </button>
        </section>
      </aside>

      <div class="content">
        <div v-if="degradedState" class="content-status-strip">
          <section
            class="degraded-banner"
            data-testid="degraded-banner"
            role="status"
            aria-live="polite"
          >
            <div class="degraded-copy">
              <p class="degraded-eyebrow">{{ degradedState.eyebrow }}</p>
              <p class="degraded-message">{{ degradedState.message }}</p>
            </div>
            <RouterLink
              to="/settings/integrations"
              class="degraded-action"
              data-testid="repair-integrations-link"
            >
              Repair integrations
            </RouterLink>
          </section>
        </div>

        <!-- The wrapper fills the grid, so that pages can center themselves inside it. -->
        <div class="content-page">
          <RouterView v-slot="{ Component, route: pageRoute }">
            <component :is="Component" :key="pageKey(pageRoute)" />
          </RouterView>
        </div>
      </div>
    </div>

    <template v-if="isPhone">
      <template v-if="moreMenuOpen">
        <button
          type="button"
          class="mobile-more-backdrop"
          aria-label="Close more navigation"
          @click="moreMenuOpen = false"
        ></button>
        <section
          id="mobile-more-sheet"
          class="mobile-more-sheet"
          aria-label="More navigation"
          data-testid="mobile-more-sheet"
        >
          <div class="mobile-more-head">
            <p class="mobile-more-eyebrow">More</p>
            <p class="mobile-more-session">
              {{ username ?? 'Secondary destinations and account actions' }}
            </p>
          </div>

          <nav class="mobile-more-nav" aria-label="Secondary navigation">
            <RouterLink
              v-for="item in MOBILE_SECONDARY_NAV_ITEMS"
              :key="item.route"
              :to="item.route"
              class="mobile-more-item"
              :class="{
                active: isNavItemActive(item, route.path),
                'has-alert': item.showsAlert && degradedState,
              }"
              @click="moreMenuOpen = false"
            >
              <span class="icon" aria-hidden="true"><i :class="item.icon"></i></span>
              <span class="mobile-more-label">{{ item.label }}</span>
              <span
                v-if="item.showsAlert && degradedState"
                class="nav-badge"
                data-testid="mobile-settings-nav-indicator"
                >Repair</span
              >
            </RouterLink>
          </nav>

          <div class="mobile-more-footer">
            <button type="button" class="mobile-logout-btn" :disabled="loggingOut" @click="logout">
              {{ logoutLabel }}
            </button>
          </div>
        </section>
      </template>

      <nav class="mobile-bottom-nav" aria-label="Bottom navigation" data-testid="mobile-bottom-nav">
        <RouterLink
          v-for="item in MOBILE_PRIMARY_NAV_ITEMS"
          :key="item.route"
          :to="item.route"
          class="mobile-nav-item"
          :class="{ active: isNavItemActive(item, route.path) }"
          @click="moreMenuOpen = false"
        >
          <span class="icon" aria-hidden="true"><i :class="item.icon"></i></span>
          <span class="mobile-nav-label">{{ item.label }}</span>
        </RouterLink>

        <button
          type="button"
          class="mobile-nav-item"
          :class="{ active: moreMenuOpen || moreNavActive }"
          :aria-controls="moreMenuOpen ? 'mobile-more-sheet' : undefined"
          :aria-expanded="moreMenuOpen"
          data-testid="mobile-more-trigger"
          @click="moreMenuOpen = !moreMenuOpen"
        >
          <span class="icon" aria-hidden="true"><i class="pi pi-ellipsis-h"></i></span>
          <span class="mobile-nav-label">More</span>
          <span
            v-if="degradedState"
            class="mobile-nav-indicator"
            data-testid="mobile-more-indicator"
          ></span>
        </button>
      </nav>
    </template>

    <StudioDialog />
    <PerformerDialog />
    <SceneDialog />
  </div>
</template>

<style scoped lang="scss">
.app-shell-layout {
  min-height: 100dvh;
  --shell-mobile-nav-height: 5.35rem;
  --shell-mobile-nav-offset: calc(
    var(--shell-mobile-nav-height) + env(safe-area-inset-bottom, 0px)
  );
}

.layout {
  min-height: 100dvh;
  display: grid;
  grid-template-columns: 16rem minmax(0, 1fr);
  background: var(--app-bg);
  transition: grid-template-columns 180ms ease;
}

.layout.collapsed {
  grid-template-columns: 5rem minmax(0, 1fr);
}

.layout.mobile-shell {
  grid-template-columns: minmax(0, 1fr);
}

.sidebar {
  position: sticky;
  top: 0;
  height: 100dvh;
  border-right: 1px solid var(--border-subtle);
  background: var(--sidebar-background);
  padding: 1rem;
  display: grid;
  grid-template-rows: auto 1fr auto;
  gap: 0.9rem;
}

.sidebar-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
}

.brand {
  margin: 0;
  font-family: var(--app-font-family);
  font-size: 1.875rem;
  font-weight: 800;
  color: transparent;
  letter-spacing: -0.02em;
  line-height: 1.1;
  background: var(--title-gradient);
  background-clip: text;
}

.brand.compact {
  font-size: 1.875rem;
}

.collapse-btn {
  border: 1px solid var(--button-border);
  background: var(--button-bg);
  color: var(--button-text);
  border-radius: var(--radius-control);
  width: 30px;
  height: 30px;
  cursor: pointer;
  display: grid;
  place-items: center;
}

.collapse-btn i {
  font-size: 0.9rem;
}

.nav {
  display: grid;
  gap: 0.75rem;
  align-content: start;
}

.sidebar-footer {
  display: grid;
  gap: 0.55rem;
  padding: 0.7rem 0.25rem 0;
  border-top: 1px solid var(--border-subtle);
}

.session-user {
  margin: 0;
  font-size: 0.86rem;
  font-weight: 700;
  color: var(--text-muted);
  word-break: break-word;
}

.logout-btn,
.mobile-logout-btn {
  width: 100%;
  border: 1px solid var(--button-border);
  border-radius: var(--radius-control);
  padding: 0.5rem 1rem;
  background: var(--button-bg);
  color: var(--button-text);
  cursor: pointer;
  font-family: var(--app-font-family);
  font-size: 0.875rem;
  font-weight: 500;
  text-align: center;
}

.collapse-btn:hover,
.logout-btn:not(:disabled):hover,
.mobile-logout-btn:not(:disabled):hover {
  background: var(--button-hover-bg);
}

.logout-btn:disabled,
.mobile-logout-btn:disabled {
  cursor: progress;
  opacity: 0.7;
}

.nav-item,
.mobile-more-item {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  border-radius: var(--radius-control);
  color: var(--text-primary);
  text-decoration: none;
  padding: 0.5rem;
  font-family: var(--app-font-family);
  font-weight: 500;
  transition:
    background-color 140ms ease,
    border-color 140ms ease,
    color 140ms ease;
}

.nav-item {
  font-size: 1.125rem;
  line-height: 1.5rem;
}

.nav-item:hover,
.mobile-more-item:hover {
  background: var(--surface-raised);
}

.icon {
  width: 1.5rem;
  height: 1.5rem;
  flex: 0 0 1.5rem;
  display: inline-grid;
  place-items: center;
  color: inherit;
}

.nav-item.has-alert .icon,
.mobile-more-item.has-alert .icon {
  position: relative;
}

.nav-item.has-alert .icon::after,
.mobile-more-item.has-alert .icon::after {
  content: '';
  position: absolute;
  top: -0.1rem;
  right: -0.15rem;
  width: 0.52rem;
  height: 0.52rem;
  border-radius: 999px;
  background: var(--warning-color);
}

.nav-item.has-alert .icon::after {
  box-shadow: 0 0 0 2px var(--surface-1);
}

.mobile-more-item.has-alert .icon::after {
  box-shadow: 0 0 0 2px var(--app-bg);
}

.icon i {
  font-size: 1.25rem;
}

.nav-badge {
  margin-left: auto;
  display: inline-flex;
  align-items: center;
  border-radius: 999px;
  padding: 0 0.5rem;
  border: 1px solid var(--badge-import-pending-border);
  background: var(--badge-import-pending-bg);
  color: var(--badge-import-pending-text);
  font-size: 0.75rem;
  font-weight: 600;
  line-height: 1.25rem;
}

.nav-item.active,
.mobile-more-item.active {
  background: var(--nav-active-background);
  color: #ffffff;
}

.nav-item.active:hover,
.mobile-more-item.active:hover {
  background: var(--nav-active-hover-background);
}

.nav-item:focus-visible,
.mobile-more-item:focus-visible,
.mobile-nav-item:focus-visible,
.mobile-more-backdrop:focus-visible {
  outline: 2px solid var(--focus-ring);
  outline-offset: 2px;
}

.content {
  min-width: 0;
  display: grid;
  align-content: start;
}

.layout.mobile-shell .content {
  padding-bottom: calc(var(--shell-mobile-nav-offset) + 1rem);
}

.content-status-strip {
  // Leaves room for the theme and image buttons in the corner.
  padding: 0.85rem 6.2rem 0 1rem;
}

.degraded-banner {
  border: 1px solid var(--tone-warning-border);
  border-radius: var(--radius-control);
  padding: 0.8rem 0.95rem;
  background: var(--tone-warning-background);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
}

.degraded-copy {
  display: grid;
  gap: 0.25rem;
}

.degraded-eyebrow,
.degraded-message {
  margin: 0;
}

.degraded-eyebrow,
.mobile-more-eyebrow {
  text-transform: uppercase;
  letter-spacing: 0.08em;
  font-size: 0.72rem;
  color: var(--text-muted);
  font-weight: 700;
}

.degraded-message {
  color: var(--text-primary);
  font-size: 0.98rem;
  line-height: 1.4;
}

.degraded-action {
  flex: 0 0 auto;
  border-radius: var(--radius-control);
  padding: 0.5rem 1rem;
  border: 1px solid var(--button-border);
  background: var(--button-bg);
  color: var(--button-text);
  text-decoration: none;
  font-weight: 500;
  white-space: nowrap;
  font-size: 0.875rem;
}

.degraded-action:hover {
  background: var(--button-hover-bg);
}

.mobile-more-backdrop {
  position: fixed;
  inset: 0;
  border: 0;
  padding: 0;
  margin: 0;
  background: rgb(17 24 39 / 60%);
  backdrop-filter: blur(4px);
  z-index: 39;
}

.mobile-more-sheet {
  position: fixed;
  left: 0.8rem;
  right: 0.8rem;
  bottom: calc(var(--shell-mobile-nav-offset) + 0.7rem);
  display: grid;
  gap: 0.85rem;
  padding: 1rem;
  border-radius: var(--radius-panel);
  border: 1px solid var(--border-subtle);
  background: color-mix(in srgb, var(--app-bg) 94%, transparent);
  box-shadow: var(--shadow-lg);
  z-index: 40;
  backdrop-filter: blur(8px);
}

.mobile-more-head {
  display: grid;
  gap: 0.28rem;
}

.mobile-more-head p {
  margin: 0;
}

.mobile-more-session {
  color: var(--text-muted);
  font-size: 0.94rem;
  line-height: 1.35;
}

.mobile-more-nav {
  display: grid;
  gap: 0.5rem;
}

.mobile-more-item {
  padding: 0.78rem 0.8rem;
  border: 1px solid transparent;
}

.mobile-more-label {
  flex: 1 1 auto;
  font-size: 1rem;
}

.mobile-more-footer {
  padding-top: 0.15rem;
  border-top: 1px solid color-mix(in srgb, var(--border-subtle) 92%, transparent);
}

.mobile-bottom-nav {
  position: fixed;
  left: 0;
  right: 0;
  bottom: 0;
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 0.28rem;
  padding: 0.35rem 0.45rem calc(0.45rem + env(safe-area-inset-bottom, 0px));
  border-top: 1px solid var(--border-strong);
  background: color-mix(in srgb, var(--surface-1) 90%, transparent);
  backdrop-filter: blur(8px);
  z-index: 38;
}

.mobile-nav-item {
  position: relative;
  min-height: var(--shell-mobile-nav-height);
  border: 0;
  border-radius: var(--radius-control);
  background: transparent;
  color: var(--text-muted);
  cursor: pointer;
  display: grid;
  justify-items: center;
  align-content: center;
  gap: 0.35rem;
  padding: 0.5rem 0.15rem;
  font-family: var(--app-font-family);
  text-decoration: none;
  transition:
    background-color 140ms ease,
    color 140ms ease;
}

.mobile-nav-item .icon {
  width: 1.5rem;
  height: 1.5rem;
  flex-basis: 1.5rem;
}

.mobile-nav-item.active {
  color: var(--focus-ring);
}

.mobile-nav-label {
  font-size: 0.68rem;
  font-weight: 700;
  line-height: 1.05;
  text-align: center;
  text-wrap: balance;
  max-inline-size: 4.75rem;
}

.mobile-nav-indicator {
  position: absolute;
  top: 0.82rem;
  right: calc(50% - 1rem);
  width: 0.52rem;
  height: 0.52rem;
  border-radius: 999px;
  background: var(--warning-color);
  box-shadow: 0 0 0 2px color-mix(in srgb, var(--surface-elevated) 92%, transparent);
}

@media (max-width: 900px) {
  .layout:not(.mobile-shell) {
    grid-template-columns: 5rem minmax(0, 1fr);
  }

  .brand {
    display: none;
  }

  .layout:not(.mobile-shell) .nav-item {
    justify-content: center;
  }

  .layout:not(.mobile-shell) .nav-item span:not(.icon) {
    display: none;
  }

  .session-user {
    display: none;
  }

  .content-status-strip {
    padding: 0.75rem 0.75rem 0;
  }

  .degraded-banner {
    flex-direction: column;
    align-items: start;
  }
}

.content-page {
  min-width: 0;
}
</style>
