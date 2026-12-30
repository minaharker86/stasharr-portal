<script setup lang="ts">
import InputText from 'primevue/inputtext';
import Message from 'primevue/message';

defineProps<{
  label: string;
  autocomplete: 'username' | 'current-password' | 'new-password';
  hint?: string;
  error?: string | null | false;
}>();
const value = defineModel<string>({ required: true });
</script>

<template>
  <label class="field">
    <span>{{ label }}</span>
    <InputText
      :model-value="value"
      :type="autocomplete === 'username' ? 'text' : 'password'"
      :autocomplete="autocomplete"
      :invalid="!!error"
      @update:model-value="value = $event ?? ''"
    />
    <small v-if="hint" class="field-hint">{{ hint }}</small>
  </label>
  <Message v-if="error" severity="error">{{ error }}</Message>
</template>

<style scoped lang="scss">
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

.field-hint {
  color: var(--text-color-secondary);
}
</style>
