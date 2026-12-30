import { LoginAttemptService } from './login-attempt.service';

describe('LoginAttemptService', () => {
  let service: LoginAttemptService;

  beforeEach(() => {
    jest.useFakeTimers();
    service = new LoginAttemptService();
  });

  afterEach(() => jest.useRealTimers());

  function useAllAttempts(): void {
    for (let i = 0; i < 5; i += 1) {
      service.begin(['a']);
    }
  }

  it('refuses the sixth attempt until a minute after the fifth', () => {
    useAllAttempts();
    jest.advanceTimersByTime(59_000);
    expect(() => service.begin(['a'])).toThrow('Too many login attempts');
    expect(() => service.begin(['b'])).not.toThrow();

    // The refused attempt did not extend the wait.
    jest.advanceTimersByTime(1_000);
    expect(() => service.begin(['a'])).not.toThrow();
  });

  it('starts again after a successful login', () => {
    useAllAttempts();
    service.clear(['a']);
    expect(() => service.begin(['a'])).not.toThrow();
  });
});
