import { Injectable, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router } from '@angular/router';
import { Subject, filter, map } from 'rxjs';

export interface StudioFavoriteChange {
  studioId: string;
  isFavorite: boolean;
}

/**
 * Opens a studio over the current page. The open studio is the `studio` query parameter, so
 * the browser's Back button closes the dialog and a refresh or shared link reopens it.
 */
@Injectable({
  providedIn: 'root',
})
export class StudioDialogService {
  private static readonly QUERY_PARAM = 'studio';

  private readonly router = inject(Router);
  private readonly favoriteChangesSubject = new Subject<StudioFavoriteChange>();
  private readonly url = toSignal(
    this.router.events.pipe(
      filter((event) => event instanceof NavigationEnd),
      map(() => this.router.url),
    ),
    { initialValue: this.router.url },
  );

  readonly studioId = computed<string | null>(() => {
    const value: unknown = this.router.parseUrl(this.url()).queryParams[
      StudioDialogService.QUERY_PARAM
    ];
    return typeof value === 'string' && value.trim() ? value.trim() : null;
  });

  /** Lets the page under the dialog update its own copy of a studio. */
  readonly favoriteChanges = this.favoriteChangesSubject.asObservable();

  open(studioId: string): void {
    this.navigate(studioId, false);
  }

  close(): void {
    if (this.studioId()) {
      this.navigate(null, true);
    }
  }

  notifyFavoriteChanged(change: StudioFavoriteChange): void {
    this.favoriteChangesSubject.next(change);
  }

  private navigate(studioId: string | null, replaceUrl: boolean): void {
    const tree = this.router.parseUrl(this.router.url);
    const { [StudioDialogService.QUERY_PARAM]: _current, ...queryParams } = tree.queryParams;
    tree.queryParams = studioId
      ? { ...queryParams, [StudioDialogService.QUERY_PARAM]: studioId }
      : queryParams;

    // The page under the dialog must keep its scroll position.
    void this.router.navigateByUrl(tree, { replaceUrl, scroll: 'manual' });
  }
}
