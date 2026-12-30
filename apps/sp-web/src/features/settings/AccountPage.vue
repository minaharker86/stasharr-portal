<script setup lang="ts">
import Button from 'primevue/button';
import Message from 'primevue/message';
import { computed, reactive, ref } from 'vue';
import { useAuthStore } from '../../core/api/auth.store';
import { ApiError, apiErrorMessage } from '../../core/api/http';
import { useNotifications } from '../../core/notifications/use-notifications';
import CredentialField from '../auth/CredentialField.vue';
import { confirmationError, newPasswordError, passwordError } from '../auth/credentials';

const auth = useAuthStore();
const notifications = useNotifications();

const form = reactive({ current: '', next: '', confirmation: '' });
const showErrors = ref(false);
const submitting = ref(false);
const result = ref<{ severity: 'success' | 'error'; text: string } | null>(null);

const errors = computed(() => ({
  current: passwordError(form.current, 'Enter your current password.'),
  next: newPasswordError(form.next),
  confirmation: confirmationError(form.next, form.confirmation),
}));

function showResult(severity: 'success' | 'error', text: string): void {
  result.value = { severity, text };
  notifications[severity](text);
}

async function submit(): Promise<void> {
  if (submitting.value) {
    return;
  }

  result.value = null;
  showErrors.value = true;
  if (Object.values(errors.value).some(Boolean)) {
    return;
  }

  submitting.value = true;
  try {
    await auth.changePassword({ currentPassword: form.current, newPassword: form.next });
    Object.assign(form, { current: '', next: '', confirmation: '' });
    showErrors.value = false;
    showResult('success', 'Password updated. Other sessions were signed out.');
  } catch (error) {
    const incorrect = error instanceof ApiError && error.status === 401;
    showResult(
      'error',
      apiErrorMessage(
        error,
        incorrect ? 'Current password is incorrect.' : 'Failed to update the password.',
      ),
    );
  } finally {
    submitting.value = false;
  }
}
</script>

<template>
  <section class="account-page">
    <header class="section-head">
      <div>
        <p class="eyebrow">Account</p>
        <h2>Account security</h2>
      </div>
      <p class="lede">Manage the single local admin credential used to access Stasharr.</p>
    </header>

    <section class="account-card">
      <div class="card-head">
        <div>
          <p class="eyebrow">Account security</p>
          <h2>Change admin password</h2>
        </div>
        <div class="identity-pill">{{ auth.status?.username ?? 'Admin' }}</div>
      </div>

      <p class="summary">
        Update the single local admin password used to protect Stasharr on your LAN.
      </p>

      <form novalidate @submit.prevent="submit">
        <CredentialField
          v-model="form.current"
          label="Current password"
          autocomplete="current-password"
          :error="showErrors && errors.current"
        />
        <CredentialField
          v-model="form.next"
          label="New password"
          autocomplete="new-password"
          hint="12 to 128 characters."
          :error="showErrors && errors.next"
        />
        <CredentialField
          v-model="form.confirmation"
          label="Confirm new password"
          autocomplete="new-password"
          :error="showErrors && errors.confirmation"
        />

        <Message v-if="result" :severity="result.severity">{{ result.text }}</Message>

        <Button
          type="submit"
          :disabled="submitting"
          :label="submitting ? 'Updating password...' : 'Change password'"
        />
      </form>
    </section>
  </section>
</template>

<style scoped lang="scss">
.account-page {
  display: grid;
  gap: 1rem;
}

h2,
p {
  margin: 0;
}

.section-head {
  display: grid;
  gap: 0.35rem;
}

.eyebrow {
  font-size: 0.76rem;
  font-weight: 700;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: var(--text-muted);
}

.lede {
  color: var(--text-muted);
  max-width: 42rem;
}

.account-card {
  display: grid;
  gap: 1rem;
  padding: 1.5rem;
  border-radius: 1.25rem;
  background: color-mix(in srgb, var(--surface-0) 95%, white 5%);
  border: 1px solid color-mix(in srgb, var(--surface-300) 70%, transparent);
}

.card-head {
  display: flex;
  align-items: start;
  justify-content: space-between;
  gap: 1rem;
}

.account-card .eyebrow {
  margin: 0 0 0.35rem;
  font-size: 0.76rem;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--p-primary-color);
}

.summary {
  color: var(--text-color-secondary);
}

.identity-pill {
  padding: 0.55rem 0.8rem;
  border-radius: 999px;
  background: color-mix(in srgb, var(--surface-100) 75%, transparent);
  font-weight: 700;
}

form {
  display: grid;
  gap: 1rem;
}

@media (max-width: 640px) {
  .card-head {
    flex-direction: column;
  }
}
</style>
