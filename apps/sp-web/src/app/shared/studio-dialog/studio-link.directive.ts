import { Directive, Input, inject } from '@angular/core';
import { StudioDialogService } from './studio-dialog.service';

/**
 * Opens a studio in the dialog on a plain click. The link still points to the full studio page,
 * so opening it in a new tab works.
 */
@Directive({
  selector: 'a[appStudioLink]',
  host: {
    '[attr.href]': 'href',
    'aria-haspopup': 'dialog',
    '(click)': 'onClick($event)',
  },
})
export class StudioLinkDirective {
  private readonly studioDialog = inject(StudioDialogService);

  @Input({ alias: 'appStudioLink', required: true }) studioId!: string;

  protected get href(): string {
    return `/studio/${encodeURIComponent(this.studioId)}`;
  }

  protected onClick(event: MouseEvent): void {
    if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) {
      return;
    }

    event.preventDefault();
    this.studioDialog.open(this.studioId);
  }
}
