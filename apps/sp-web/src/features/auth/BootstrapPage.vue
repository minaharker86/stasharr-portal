<script setup lang="ts">
import Button from 'primevue/button';
import Message from 'primevue/message';
import { computed, reactive, ref } from 'vue';
import { useRouter } from 'vue-router';
import { useAuthStore } from '../../core/api/auth.store';
import { ApiError, apiErrorMessage } from '../../core/api/http';
import AuthCard from './AuthCard.vue';
import CredentialField from './CredentialField.vue';
import { confirmationError, newPasswordError, usernameError } from './credentials';

const auth = useAuthStore();
const router = useRouter();

const form = reactive({ username: '', password: '', confirmation: '' });
const showErrors = ref(false);
const submitting = ref(false);
const errorMessage = ref<string | null>(null);

const errors = computed(() => ({
  username: usernameError(form.username),
  password: newPasswordError(form.password),
  confirmation: confirmationError(form.password, form.confirmation),
}));

async function submit(): Promise<void> {
  if (submitting.value) {
    return;
  }

  errorMessage.value = null;
  showErrors.value = true;
  if (Object.values(errors.value).some(Boolean)) {
    return;
  }

  submitting.value = true;
  try {
    await auth.bootstrap({ username: form.username, password: form.password });
    await router.push('/setup?from=bootstrap');
  } catch (error) {
    errorMessage.value =
      error instanceof ApiError && error.status === 409
        ? 'Bootstrap is already complete. Sign in with the existing admin account.'
        : apiErrorMessage(error, 'Failed to create the admin account.');
  } finally {
    submitting.value = false;
  }
}
</script>

<template>
  <AuthCard
    wide
    eyebrow="First-run protection"
    title="Create the Stasharr admin account"
    lead="Before anyone on your LAN can use Stasharr, create the single local admin account that protects this instance."
  >
    <div class="auth-note">
      <p>This account signs into the app, unlocks setup, and can change its password later.</p>
      <p>After this, Stasharr opens required integration setup for catalog, Stash, and Whisparr.</p>
      <p>Use a strong password now even if this is a private home network install.</p>
    </div>

    <form novalidate @submit.prevent="submit">
      <CredentialField
        v-model="form.username"
        label="Username"
        autocomplete="username"
        hint="3 to 64 characters."
        :error="showErrors && errors.username"
      />
      <CredentialField
        v-model="form.password"
        label="Password"
        autocomplete="new-password"
        hint="12 to 128 characters."
        :error="showErrors && errors.password"
      />
      <CredentialField
        v-model="form.confirmation"
        label="Confirm password"
        autocomplete="new-password"
        :error="showErrors && errors.confirmation"
      />

      <Message v-if="errorMessage" severity="error">{{ errorMessage }}</Message>

      <Button
        type="submit"
        :disabled="submitting"
        :label="submitting ? 'Creating admin and opening setup...' : 'Create admin account'"
      />
    </form>
  </AuthCard>
</template>

<style scoped lang="scss">
.auth-note {
  display: grid;
  gap: 0.5rem;
  padding: 1rem 1.1rem;
  border-radius: 1rem;
  background: color-mix(in srgb, var(--surface-100) 75%, transparent);
}

.auth-note p {
  margin: 0;
  color: var(--text-color-secondary);
}
</style>
