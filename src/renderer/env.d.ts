import type { EInvoiceApi } from '../shared/einvoice-api';

declare global {
  interface Window {
    einvoice: EInvoiceApi;
  }
}

export {};
