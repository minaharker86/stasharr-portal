import {
  integrationLabel,
  integrationReadinessState,
  isCatalogProviderType,
  type IntegrationType,
  type ReadinessState,
} from '../../core/api/integrations.types';
import type { SetupStatusResponse } from '../../core/api/setup.types';
import type { IntegrationsByType } from './use-integrations';

/** Where the text is shown: during the first setup, or in the settings to repair something. */
export type Place = 'setup' | 'settings';

export interface ChecklistItem {
  title: string;
  state: ReadinessState;
  ready: boolean;
  summary: string;
}

export function readinessChecklist(
  place: Place,
  status: SetupStatusResponse,
  integrations: IntegrationsByType,
): ChecklistItem[] {
  return [
    catalogItem(place, status, integrations),
    requiredItem(place, 'STASH', status.required.stash, integrations),
    requiredItem(place, 'WHISPARR', status.required.whisparr, integrations),
  ];
}

function catalogItem(
  place: Place,
  { catalogProvider, required }: SetupStatusResponse,
  integrations: IntegrationsByType,
): ChecklistItem {
  const title = 'Catalog provider';
  if (!catalogProvider) {
    const summary =
      place === 'setup'
        ? 'Choose StashDB or FansDB, then Save & Test the one you want to lock in.'
        : 'No catalog provider is locked right now. Return to setup to choose StashDB or FansDB.';
    return { title, state: 'NOT_SAVED', ready: false, summary };
  }

  const state = integrationReadinessState(integrations[catalogProvider]);
  const summary = {
    NOT_SAVED: 'stays locked, but its details need to be saved again.',
    SAVED: 'chosen and locked. Save & Test is still required.',
    TEST_FAILED: 'chosen, locked, and needs repair.',
    READY: 'chosen and ready.',
  }[state];
  return {
    title,
    state,
    ready: required.catalog,
    summary: `${integrationLabel(catalogProvider)} ${summary}`,
  };
}

function requiredItem(
  place: Place,
  type: 'STASH' | 'WHISPARR',
  ready: boolean,
  integrations: IntegrationsByType,
): ChecklistItem {
  const title = integrationLabel(type);
  const state = integrationReadinessState(integrations[type]);
  const summary = {
    NOT_SAVED: 'still needs connection details.',
    SAVED: integrations[type]?.enabled
      ? 'is saved, but it still needs a passing test.'
      : 'is saved but disabled. Enable it, then Save & Test.',
    TEST_FAILED: place === 'setup' ? 'needs repair before setup can finish.' : 'needs repair.',
    READY: 'is ready.',
  }[state];
  return { title, state, ready, summary: `${title} ${summary}` };
}

export interface PanelCopy {
  section: string;
  summary: string;
  help: string | null;
  hint: string;
}

/** `chosen` tells whether a catalog provider is the one that this instance uses. */
export function panelCopy(
  place: Place,
  type: IntegrationType,
  integrations: IntegrationsByType,
  chosen: boolean,
): PanelCopy {
  const state = integrationReadinessState(integrations[type]);
  const hint = {
    NOT_SAVED: 'Default path: save these details and immediately run a connection test.',
    SAVED: 'Current settings are saved, but this service is not ready until it passes a test.',
    TEST_FAILED: 'Keep the error visible, repair the details if needed, and run Save & Test again.',
    READY: 'This service is ready right now. Use Save & Test after any changes.',
  }[state];

  if (isCatalogProviderType(type)) {
    const label = integrationLabel(type);
    return {
      section: chosen ? 'Chosen catalog provider' : 'Catalog provider option',
      summary: catalogSummary(place, label, state, chosen),
      help: catalogHelp(label, state, chosen),
      hint,
    };
  }
  return {
    section: 'Required service',
    summary: requiredSummary(place, type, state, integrations),
    help: null,
    hint,
  };
}

function requiredSummary(
  place: Place,
  type: IntegrationType,
  state: ReadinessState,
  integrations: IntegrationsByType,
): string {
  const label = integrationLabel(type);
  const goal = place === 'setup' ? 'continue setup' : 'restore readiness';
  switch (state) {
    case 'NOT_SAVED':
      return `Enter ${label} connection details, then Save & Test to ${goal}.`;
    case 'SAVED':
      return integrations[type]?.enabled
        ? `${label} is saved but not ready yet. Save & Test to verify connectivity.`
        : `${label} is saved but disabled. Enable it, then Save & Test to ${goal}.`;
    case 'TEST_FAILED':
      return `Repair ${label} connection details if needed, then Save & Test again to ${goal}.`;
    case 'READY':
      return `${label} is connected and ready. Use Save & Test after any changes to keep it healthy.`;
  }
}

function catalogSummary(
  place: Place,
  label: string,
  state: ReadinessState,
  chosen: boolean,
): string {
  switch (state) {
    case 'NOT_SAVED':
      return chosen
        ? `${label} is still the chosen catalog provider for this instance, but its saved details are missing. Save & Test to repair it, or reset catalog setup to switch providers.`
        : `Choose ${label} if you want this instance to use it as the catalog provider. Save & Test will lock that choice.`;
    case 'SAVED':
      return place === 'setup'
        ? `${label} is chosen and locked for this instance, but it still needs a successful test before setup can continue.`
        : `${label} is still the chosen catalog provider, but it needs a successful test before this instance is ready again.`;
    case 'TEST_FAILED':
      return `${label} is still the chosen catalog provider. Repair the connection details and Save & Test again, or reset catalog setup to switch providers.`;
    case 'READY':
      return `${label} is chosen, locked, and ready for this instance.`;
  }
}

function catalogHelp(label: string, state: ReadinessState, chosen: boolean): string {
  if (!chosen) {
    return `Choose ${label} for this Stasharr instance. Save & Test will lock it in. Changing provider type later requires resetting catalog setup and running setup again.`;
  }
  switch (state) {
    case 'NOT_SAVED':
    case 'SAVED':
      return `${label} remains this instance's catalog provider while it is not ready. Save & Test it here. Reset catalog setup only if you need to switch providers.`;
    case 'TEST_FAILED':
      return `${label} remains this instance's catalog provider even while unhealthy. Repair it here and Save & Test again. Reset catalog setup only if you need to switch providers.`;
    case 'READY':
      return `${label} is the catalog provider configured for this Stasharr instance. Reset catalog setup before changing provider type.`;
  }
}
