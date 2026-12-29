import { Component, computed, effect, inject } from '@angular/core';
import { Dialog } from 'primeng/dialog';
import { StudioPageComponent } from '../../pages/studio/studio-page.component';
import { StudioDialogService } from './studio-dialog.service';

@Component({
  selector: 'app-studio-dialog',
  imports: [Dialog, StudioPageComponent],
  templateUrl: './studio-dialog.component.html',
  styleUrl: './studio-dialog.component.scss',
})
export class StudioDialogComponent {
  protected readonly studioDialog = inject(StudioDialogService);
  // A one-item list, so that another studio gets a new view instead of reusing the old one.
  protected readonly openStudioIds = computed(() => {
    const studioId = this.studioDialog.studioId();
    return studioId ? [studioId] : [];
  });

  private previousFocus: HTMLElement | null = null;

  constructor() {
    effect(() => {
      if (!this.studioDialog.studioId()) {
        this.previousFocus?.focus({ preventScroll: true });
        this.previousFocus = null;
      } else if (!this.previousFocus && document.activeElement instanceof HTMLElement) {
        this.previousFocus = document.activeElement;
      }
    });
  }

  protected onVisibleChange(visible: boolean): void {
    if (!visible) {
      this.studioDialog.close();
    }
  }
}
