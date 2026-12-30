import { HttpException, HttpStatus, Injectable } from '@nestjs/common';

interface AttemptState {
  attempts: number;
  expiresAt: number;
}

@Injectable()
export class LoginAttemptService {
  private static readonly MAX_ATTEMPTS = 5;
  private static readonly COOLDOWN_MS = 60_000;
  private readonly states = new Map<string, AttemptState>();

  /**
   * Counts an attempt for every key, or refuses it when one key has none left. Call this before
   * the password is checked. Attempts at the same time could otherwise all pass the limit.
   */
  begin(keys: string[]): void {
    const now = Date.now();
    this.removeExpired(now);

    if (
      keys.some(
        (key) =>
          (this.states.get(key)?.attempts ?? 0) >=
          LoginAttemptService.MAX_ATTEMPTS,
      )
    ) {
      // A refused attempt does not extend the wait.
      throw new HttpException(
        'Too many login attempts. Wait a minute and try again.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    for (const key of keys) {
      this.states.set(key, {
        attempts: (this.states.get(key)?.attempts ?? 0) + 1,
        expiresAt: now + LoginAttemptService.COOLDOWN_MS,
      });
    }
  }

  clear(keys: string[]): void {
    for (const key of keys) {
      this.states.delete(key);
    }
  }

  /** Also keeps the map small when many addresses try to log in. */
  private removeExpired(now: number): void {
    for (const [key, { expiresAt }] of this.states) {
      if (expiresAt <= now) {
        this.states.delete(key);
      }
    }
  }
}
