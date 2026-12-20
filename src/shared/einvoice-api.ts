export type Theme = 'dark' | 'light';

export interface Address {
  city: string;
  street: string;
  postCode: string;
}

export interface Customer {
  name: string;
  email: string;
  positionPrefix?: string;
  address: Address;
}

export interface Position {
  name: string;
  quantity: number;
  netUnitPrice: number;
}

export interface CreateInvoiceRequest {
  invoiceNumber: number;
  invoiceDate: string;
  customerName: string;
  positions: Position[];
}

export interface CreateInvoiceResult {
  pdfPath: string;
}

export interface SendMailRequest {
  to: string;
  subject: string;
  body: string;
  attachmentPath: string;
}

export interface UiConfig {
  theme: Theme;
  customers: Customer[];
  mailSubject: string;
  mailBody: string;
  configPath: string;
  invoiceTemplatePath: string;
}

export interface EInvoiceApi {
  getConfig(): Promise<UiConfig>;
  createInvoice(request: CreateInvoiceRequest): Promise<CreateInvoiceResult>;
  openFile(filePath: string): Promise<void>;
  sendMail(request: SendMailRequest): Promise<void>;
  copyToClipboard(text: string): Promise<void>;
}
