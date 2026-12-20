import { contextBridge } from 'electron';
import type { EInvoiceApi } from '../shared/einvoice-api';

const api: EInvoiceApi = {
  platform: process.platform,
  versions: {
    electron: process.versions.electron,
    chrome: process.versions.chrome,
    node: process.versions.node,
  },
};

contextBridge.exposeInMainWorld('einvoice', api);
