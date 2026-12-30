import { onScopeDispose, reactive, readonly, ref, shallowRef } from 'vue';
import { apiErrorMessage } from '../../core/api/http';
import {
  getIntegrations,
  resetAllIntegrations,
  resetIntegration,
  testIntegration,
  updateIntegration,
} from '../../core/api/integrations.api';
import {
  integrationLabel,
  integrationReadinessState,
  isCatalogProviderType,
  type IntegrationResponse,
  type IntegrationType,
  type UpdateIntegrationPayload,
} from '../../core/api/integrations.types';
import { useSetupStore } from '../../core/api/setup.store';
import type { SetupStatusResponse } from '../../core/api/setup.types';
import { useNotifications } from '../../core/notifications/use-notifications';

const TYPES: IntegrationType[] = ['STASH', 'WHISPARR', 'STASHDB', 'FANSDB'];

export type IntegrationsByType = Partial<Record<IntegrationType, IntegrationResponse>>;
export type IntegrationAction = 'save' | 'saveAndTest' | 'reset';

export interface IntegrationForm {
  name: string;
  baseUrl: string;
  apiKey: string;
  enabled: boolean;
}

export interface ActionMessage {
  severity: 'success' | 'error';
  text: string;
}

/** The integrations with their forms and actions. Only one action runs at a time. */
export function useIntegrations({ onChanged }: { onChanged?: () => void } = {}) {
  const setup = useSetupStore();
  const notifications = useNotifications();

  /** Always loaded together with `integrations`, so that the two agree. */
  const status = shallowRef<SetupStatusResponse | null>(null);
  const integrations = shallowRef<IntegrationsByType>({});
  const forms = reactive(
    Object.fromEntries(TYPES.map((type) => [type, toForm(type)])) as Record<
      IntegrationType,
      IntegrationForm
    >,
  );
  const running = ref<{ type: IntegrationType | 'ALL'; action: IntegrationAction } | null>(null);
  const messages = ref<Partial<Record<IntegrationType, ActionMessage>>>({});
  const scope = new AbortController();
  onScopeDispose(() => scope.abort());

  /** Loads the current state. Only the given forms are filled in again. */
  async function refresh(formTypes: IntegrationType[] = []): Promise<void> {
    const [nextStatus, list] = await Promise.all([setup.refresh(), getIntegrations(scope.signal)]);
    status.value = nextStatus;
    integrations.value = Object.fromEntries(list.map((item) => [item.type, item]));
    for (const type of formTypes) {
      Object.assign(forms[type], toForm(type, integrations.value[type]));
    }
  }

  /** Tells whether the API has done the work. */
  async function run(
    type: IntegrationType,
    action: IntegrationAction,
    failure: string,
    task: () => Promise<ActionMessage>,
  ): Promise<boolean> {
    if (running.value) {
      return false;
    }
    running.value = { type, action };
    delete messages.value[type];
    try {
      const message = await task();
      messages.value[type] = message;
      notifications[message.severity](message.text);
      onChanged?.();
      return true;
    } catch (error) {
      if (!scope.signal.aborted) {
        const text = apiErrorMessage(error, failure);
        messages.value[type] = { severity: 'error', text };
        notifications.error(text);
      }
      return false;
    } finally {
      running.value = null;
    }
  }

  function save(type: IntegrationType): Promise<boolean> {
    const label = integrationLabel(type);
    return run(type, 'save', `Failed to save ${label}.`, async () => {
      const saved = await updateIntegration(type, toPayload(type, forms[type]));
      await refresh(affectedForms(type));
      const hint = {
        READY: '',
        SAVED: ' Run Save & Test to verify readiness.',
        TEST_FAILED: ' Repair the connection details and run Save & Test again.',
        NOT_SAVED: '',
      }[integrationReadinessState(saved)];
      return { severity: 'success', text: `${label} settings saved.${hint}` };
    });
  }

  function saveAndTest(type: IntegrationType): Promise<boolean> {
    const label = integrationLabel(type);
    return run(type, 'saveAndTest', `Failed to save and test ${label}.`, async () => {
      const tested = await testIntegration(type, toPayload(type, forms[type]));
      if (tested.status === 'CONFIGURED') {
        await refresh(affectedForms(type));
        return { severity: 'success', text: `${label} is ready.` };
      }

      await refresh();
      if (integrations.value[type]?.status === 'CONFIGURED') {
        // What was typed stays in the form, so that it can be corrected.
        const reason = tested.lastErrorMessage ? ` ${tested.lastErrorMessage}` : '';
        return {
          severity: 'error',
          text: `The test failed, so ${label} keeps its previous settings.${reason}`,
        };
      }
      Object.assign(forms[type], toForm(type, integrations.value[type]));
      return { severity: 'error', text: `${label} settings were saved, but the test failed.` };
    });
  }

  function reset(type: IntegrationType): Promise<boolean> {
    const subject = isCatalogProviderType(type) ? 'catalog setup' : integrationLabel(type);
    return run(type, 'reset', `Failed to reset ${subject}.`, async () => {
      await resetIntegration(type);
      await refresh(affectedForms(type));
      const text = isCatalogProviderType(type)
        ? 'Catalog setup was reset.'
        : `${integrationLabel(type)} was reset.`;
      return { severity: 'success', text };
    });
  }

  /** Tells whether the API has done the work. */
  async function resetAll(): Promise<boolean> {
    if (running.value) {
      return false;
    }
    running.value = { type: 'ALL', action: 'reset' };
    try {
      await resetAllIntegrations();
      await refresh(TYPES);
      messages.value = {};
      notifications.info('All integrations were reset to not configured');
      onChanged?.();
      return true;
    } catch (error) {
      notifications.error(apiErrorMessage(error, 'Failed to reset all integrations.'));
      return false;
    } finally {
      running.value = null;
    }
  }

  return {
    status,
    integrations,
    forms,
    running: readonly(running),
    messages: readonly(messages),
    load: () => refresh(TYPES),
    refresh: () => refresh(),
    save,
    saveAndTest,
    reset,
    resetAll,
  };
}

/** A catalog provider replaces the other one, so both forms can change. */
function affectedForms(type: IntegrationType): IntegrationType[] {
  return isCatalogProviderType(type) ? ['STASHDB', 'FANSDB'] : [type];
}

function toForm(type: IntegrationType, integration?: IntegrationResponse): IntegrationForm {
  return {
    name: integration?.name ?? '',
    baseUrl: integration?.baseUrl ?? '',
    apiKey: '',
    enabled: integration?.enabled ?? !isCatalogProviderType(type),
  };
}

function toPayload(type: IntegrationType, form: IntegrationForm): UpdateIntegrationPayload {
  return {
    enabled: isCatalogProviderType(type) || form.enabled,
    name: form.name.trim() || undefined,
    baseUrl: form.baseUrl.trim() || undefined,
    apiKey: form.apiKey.trim() || undefined,
  };
}
