// The limits match the DTOs of the API, which also trims the username.

export function usernameError(username: string): string | null {
  const { length } = username.trim();
  return length < 3 || length > 64 ? 'Username must be 3 to 64 characters.' : null;
}

/** Checks a password that already exists. */
export function passwordError(password: string, emptyMessage: string): string | null {
  if (!password) {
    return emptyMessage;
  }
  return password.length > 128 ? 'Password must be at most 128 characters.' : null;
}

export function newPasswordError({ length }: string): string | null {
  return length < 12 || length > 128 ? 'Password must be 12 to 128 characters.' : null;
}

export function confirmationError(password: string, confirmation: string): string | null {
  if (!confirmation) {
    return 'Confirm your password.';
  }
  return password === confirmation ? null : 'New password and confirmation must match.';
}
