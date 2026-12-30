<script setup lang="ts">
import Button from 'primevue/button';
import Message from 'primevue/message';
import { computed, reactive, ref } from 'vue';
import { useRouter } from 'vue-router';
import { useAuthStore } from '../../core/api/auth.store';
import { ApiError } from '../../core/api/http';
import AuthCard from './AuthCard.vue';
import CredentialField from './CredentialField.vue';
import { passwordError, usernameError } from './credentials';

const auth = useAuthStore();
const router = useRouter();

const form = reactive({ username: '', password: '' });
const showErrors = ref(false);
const submitting = ref(false);
const errorMessage = ref<string | null>(null);

const errors = computed(() => ({
  username: usernameError(form.username),
  password: passwordError(form.password, 'Enter your password.'),
}));

async function submit(): Promise<void> {
  if (submitting.value) {
    return;
  }

  errorMessage.value = null;
  showErrors.value = true;
  if (errors.value.username || errors.value.password) {
    return;
  }

  submitting.value = true;
  try {
    await auth.login({ ...form });
    await router.push('/');
  } catch (error) {
    errorMessage.value = describeLoginError(error);
  } finally {
    submitting.value = false;
  }
}

function describeLoginError(error: unknown): string {
  if (!(error instanceof ApiError)) {
    return 'Failed to sign in.';
  }

  switch (error.status) {
    case 401:
      return 'Invalid username or password.';
    case 409:
      return 'No admin account exists yet. Complete first-run bootstrap instead.';
    case 429:
      return error.apiMessage ?? 'Too many login attempts. Wait a minute and try again.';
    default:
      return error.apiMessage ?? 'Failed to sign in.';
  }
}
</script>

<template>
  <AuthCard
    eyebrow="Protected local access"
    title="Sign in to Stasharr"
    lead="Local app pages and protected API routes now require the configured admin account."
  >
    <form novalidate @submit.prevent="submit">
      <CredentialField
        v-model="form.username"
        label="Username"
        autocomplete="username"
        :error="showErrors && errors.username"
      />
      <CredentialField
        v-model="form.password"
        label="Password"
        autocomplete="current-password"
        :error="showErrors && errors.password"
      />

      <Message v-if="errorMessage" severity="error">{{ errorMessage }}</Message>

      <Button
        type="submit"
        :disabled="submitting"
        :label="submitting ? 'Signing in...' : 'Sign in'"
      />
    </form>

    <p class="support-copy">
      Fresh install? <RouterLink to="/bootstrap">Create the first admin account</RouterLink>
    </p>
  </AuthCard>
</template>

<style scoped lang="scss">
.support-copy {
  margin: 0;
  color: var(--text-color-secondary);
}

.support-copy a {
  color: var(--p-primary-color);
  font-weight: 600;
}
</style>
