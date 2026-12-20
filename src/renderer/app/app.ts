import { Component, computed, signal, viewChild } from '@angular/core';
import type { CreateInvoiceRequest, UiConfig } from '../../shared/einvoice-api';
import { i18n } from '../../shared/i18n';
import { InvoiceFormComponent } from './invoice-form/invoice-form';
import type { Notice, SuccessState } from './models';
import { SuccessDialogComponent } from './success-dialog/success-dialog';

function formatError(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);
  return message.replace(/^Error invoking remote method '[^']+': (?:Error: )?/, '');
}

interface MessagePart {
  text: string;
  href?: string;
}

function splitLinks(message: string): MessagePart[] {
  const parts: MessagePart[] = [];
  const urlPattern = /https?:\/\/[^\s]+/g;
  let lastIndex = 0;

  for (const match of message.matchAll(urlPattern)) {
    const start = match.index;
    let url = match[0];
    let trailing = '';
    while (/[.,;:!?)]$/.test(url)) {
      trailing = url.slice(-1) + trailing;
      url = url.slice(0, -1);
    }

    if (start > lastIndex) {
      parts.push({ text: message.slice(lastIndex, start) });
    }
    parts.push({ text: url, href: url });
    if (trailing) {
      parts.push({ text: trailing });
    }
    lastIndex = start + match[0].length;
  }

  if (lastIndex < message.length) {
    parts.push({ text: message.slice(lastIndex) });
  }
  return parts;
}

@Component({
  imports: [InvoiceFormComponent, SuccessDialogComponent],
  selector: 'app-root',
  styleUrl: './app.css',
  templateUrl: './app.html',
})
export class App {
  protected readonly i18n = i18n;

  protected readonly config = signal<UiConfig | null>(null);
  protected readonly loading = signal(true);
  protected readonly loadError = signal<string | null>(null);

  protected readonly creating = signal(false);
  protected readonly actionError = signal<string | null>(null);
  protected readonly notice = signal<Notice | null>(null);

  protected readonly success = signal<SuccessState | null>(null);
  protected readonly sendingMail = signal(false);
  protected readonly dialogError = signal<string | null>(null);
  protected readonly copiedField = signal<'config' | 'invoiceTemplate' | null>(null);

  private readonly invoiceForm = viewChild(InvoiceFormComponent);
  private copyResetTimer: ReturnType<typeof setTimeout> | undefined;

  protected readonly customers = computed(() => this.config()?.customers ?? []);
  protected readonly actionErrorParts = computed(() => splitLinks(this.actionError() ?? ''));

  constructor() {
    void this.loadConfig();
  }

  private async loadConfig(): Promise<void> {
    this.loading.set(true);
    this.loadError.set(null);
    try {
      const config = await window.einvoice.getConfig();
      document.documentElement.dataset['theme'] = config.theme;
      this.config.set(config);
    } catch (error) {
      this.loadError.set(formatError(error));
    } finally {
      this.loading.set(false);
    }
  }

  protected async createInvoice(request: CreateInvoiceRequest): Promise<void> {
    if (this.creating()) {
      return;
    }

    this.creating.set(true);
    this.actionError.set(null);
    this.notice.set(null);

    try {
      const result = await window.einvoice.createInvoice(request);
      const customer = this.customers().find((entry) => entry.name === request.customerName);
      const config = this.config();
      this.dialogError.set(null);
      this.success.set({
        pdfPath: result.pdfPath,
        customerEmail: customer?.email ?? '',
        mailSubject: config?.mailSubject ?? '',
        mailBody: config?.mailBody ?? '',
      });
    } catch (error) {
      this.actionError.set(i18n.errors.createInvoiceFailed(formatError(error)));
    } finally {
      this.creating.set(false);
    }
  }

  protected async openPdf(): Promise<void> {
    const currentSuccess = this.success();
    if (!currentSuccess) {
      return;
    }
    try {
      await window.einvoice.openFile(currentSuccess.pdfPath);
    } catch (error) {
      this.dialogError.set(i18n.success.openPdfFailed(formatError(error)));
    }
  }

  protected async sendMail(): Promise<void> {
    const currentSuccess = this.success();
    if (!currentSuccess || this.sendingMail()) {
      return;
    }

    this.sendingMail.set(true);
    this.dialogError.set(null);

    try {
      await window.einvoice.sendMail({
        to: currentSuccess.customerEmail,
        subject: currentSuccess.mailSubject,
        body: currentSuccess.mailBody,
        attachmentPath: currentSuccess.pdfPath,
      });
      const email = currentSuccess.customerEmail;
      this.success.set(null);
      this.dialogError.set(null);
      this.invoiceForm()?.reset();
      this.notice.set({
        kind: 'success',
        message: i18n.success.mailSent(email),
      });
    } catch (error) {
      this.dialogError.set(i18n.success.sendMailFailed(formatError(error)));
    } finally {
      this.sendingMail.set(false);
    }
  }

  protected closeSuccess(): void {
    if (this.sendingMail()) {
      return;
    }
    this.success.set(null);
    this.dialogError.set(null);
    this.actionError.set(null);
    this.invoiceForm()?.reset();
  }

  protected dismissNotice(): void {
    this.notice.set(null);
  }

  protected async copyPath(field: 'config' | 'invoiceTemplate', text: string): Promise<void> {
    try {
      await window.einvoice.copyToClipboard(text);
      this.copiedField.set(field);
      if (this.copyResetTimer !== undefined) {
        clearTimeout(this.copyResetTimer);
      }
      this.copyResetTimer = setTimeout(() => {
        this.copiedField.set(null);
      }, 2000);
    } catch {
      this.copiedField.set(null);
    }
  }
}
