import { contextBridge, ipcRenderer } from 'electron';
import type { EInvoiceApi } from '../shared/einvoice-api';

const api: EInvoiceApi = {
  getConfig: () => ipcRenderer.invoke('config:get'),
  createInvoice: (request) => ipcRenderer.invoke('invoice:create', request),
  openFile: (filePath) => ipcRenderer.invoke('invoice:open', filePath),
  sendMail: (request) => ipcRenderer.invoke('mail:send', request),
  copyToClipboard: (text) => ipcRenderer.invoke('clipboard:write', text),
};

contextBridge.exposeInMainWorld('einvoice', api);
