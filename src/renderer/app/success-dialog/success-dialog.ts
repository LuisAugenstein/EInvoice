import { Component, input, output } from '@angular/core';
import { i18n } from '../../../shared/i18n';
import type { SuccessState } from '../models';

@Component({
  selector: 'app-success-dialog',
  imports: [],
  styles: [':host { display: contents; }'],
  templateUrl: './success-dialog.html',
})
export class SuccessDialogComponent {
  protected readonly i18n = i18n;

  readonly state = input.required<SuccessState>();
  readonly sending = input(false);
  readonly error = input<string | null>(null);

  readonly openPdf = output<void>();
  readonly sendMail = output<void>();
  readonly close = output<void>();
}
