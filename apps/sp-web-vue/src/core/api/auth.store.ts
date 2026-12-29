import { defineStore } from 'pinia';
import { readonly, ref } from 'vue';
import type {
  AuthStatusResponse,
  BootstrapAdminPayload,
  ChangePasswordPayload,
  LoginPayload,
} from './auth.types';
import { http } from './http';

export const useAuthStore = defineStore('auth', () => {
  const status = ref<AuthStatusResponse | null>(null);

  async function sync(request: Promise<AuthStatusResponse>): Promise<AuthStatusResponse> {
    const next = await request;
    status.value = next;
    return next;
  }

  return {
    status: readonly(status),
    refresh: () => sync(http.get('/api/auth/status')),
    bootstrap: (payload: BootstrapAdminPayload) => sync(http.post('/api/auth/bootstrap', payload)),
    login: (payload: LoginPayload) => sync(http.post('/api/auth/login', payload)),
    logout: () => sync(http.post('/api/auth/logout')),
    changePassword: (payload: ChangePasswordPayload) =>
      http.post<void>('/api/auth/change-password', payload),
    clear: () => {
      status.value = null;
    },
  };
});
