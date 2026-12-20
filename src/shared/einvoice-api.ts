export interface EInvoiceApi {
  platform: string;
  versions: {
    electron: string;
    chrome: string;
    node: string;
  };
}
