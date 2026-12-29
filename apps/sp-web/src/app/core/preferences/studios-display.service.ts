import { Injectable, Signal, signal } from '@angular/core';

export type StudiosDisplayMode = 'infinite' | 'grid' | 'table';

@Injectable({
  providedIn: 'root',
})
export class StudiosDisplayService {
  private static readonly STORAGE_KEY = 'sp-studios-display';

  private readonly modeState = signal<StudiosDisplayMode>(this.readStoredMode());

  readonly mode: Signal<StudiosDisplayMode> = this.modeState.asReadonly();

  setMode(mode: StudiosDisplayMode): void {
    this.modeState.set(mode);

    if (typeof window !== 'undefined') {
      window.localStorage.setItem(StudiosDisplayService.STORAGE_KEY, mode);
    }
  }

  private readStoredMode(): StudiosDisplayMode {
    if (typeof window === 'undefined') {
      return 'infinite';
    }

    const value = window.localStorage.getItem(StudiosDisplayService.STORAGE_KEY);
    return value === 'grid' || value === 'table' ? value : 'infinite';
  }
}
