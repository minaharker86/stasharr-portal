<script setup lang="ts">
import Button from 'primevue/button';
import InputText from 'primevue/inputtext';
import Message from 'primevue/message';
import { computed, reactive, ref } from 'vue';
import { useRouter } from 'vue-router';
import { useAuthStore } from '../../core/api/auth.store';
import { ApiError } from '../../core/api/http';

const auth = useAuthStore();
const router = useRouter();

const form = reactive({ username: '', password: '' });
const showErrors = ref(false);
const submitting = ref(false);
const errorMessage = ref<string | null>(null);

// The limits match the API's LoginDto, which also trims the username.
const usernameError = computed(() => {
  const { length } = form.username.trim();
  return length < 3 || length > 64 ? 'Username must be 3 to 64 characters.' : null;
});
const passwordError = computed(() => {
  if (!form.password) {
    return 'Enter your password.';
  }
  return form.password.length > 128 ? 'Password must be at most 128 characters.' : null;
});

async function submit(): Promise<void> {
  if (submitting.value) {
    return;
  }

  errorMessage.value = null;
  showErrors.value = true;
  if (usernameError.value || passwordError.value) {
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
  <main class="auth-page">
    <section class="auth-card">
      <p class="eyebrow">Protected local access</p>
      <h1>Sign in to Stasharr</h1>
      <p class="lead">
        Local app pages and protected API routes now require the configured admin account.
      </p>

      <form novalidate @submit.prevent="submit">
        <label class="field">
          <span>Username</span>
          <InputText
            :model-value="form.username"
            @update:model-value="form.username = $event ?? ''"
            type="text"
            autocomplete="username"
            :invalid="showErrors && !!usernameError"
          />
        </label>
        <Message v-if="showErrors && usernameError" severity="error">{{ usernameError }}</Message>

        <label class="field">
          <span>Password</span>
          <InputText
            :model-value="form.password"
            @update:model-value="form.password = $event ?? ''"
            type="password"
            autocomplete="current-password"
            :invalid="showErrors && !!passwordError"
          />
        </label>
        <Message v-if="showErrors && passwordError" severity="error">{{ passwordError }}</Message>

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
    </section>
  </main>
</template>

<style scoped lang="scss">
.auth-page {
  min-height: 100vh;
  display: grid;
  place-items: center;
  padding: 2rem;
  background:
    radial-gradient(
      circle at top right,
      color-mix(in srgb, var(--p-primary-color) 14%, transparent) 0,
      transparent 42%
    ),
    linear-gradient(180deg, var(--surface-0) 0%, var(--surface-50) 100%);
}

.auth-card {
  width: min(100%, 30rem);
  display: grid;
  gap: 1.2rem;
  padding: 2rem;
  border-radius: 1.5rem;
  background: color-mix(in srgb, var(--surface-0) 95%, white 5%);
  border: 1px solid color-mix(in srgb, var(--surface-300) 70%, transparent);
  box-shadow: 0 1rem 2.5rem color-mix(in srgb, black 10%, transparent);
}

.eyebrow {
  margin: 0;
  font-size: 0.78rem;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--p-primary-color);
}

h1 {
  margin: 0;
  font-size: clamp(2rem, 4vw, 2.5rem);
  line-height: 1.05;
}

.lead,
.support-copy {
  margin: 0;
  color: var(--text-color-secondary);
}

form {
  display: grid;
  gap: 1rem;
}

.field {
  display: grid;
  gap: 0.45rem;
}

.field > span {
  font-weight: 600;
}

.field input {
  width: 100%;
}

.support-copy a {
  color: var(--p-primary-color);
  font-weight: 600;
}

@media (max-width: 640px) {
  .auth-page {
    padding: 1rem;
  }

  .auth-card {
    padding: 1.5rem;
  }
}
</style>
