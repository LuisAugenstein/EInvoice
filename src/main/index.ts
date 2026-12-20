import { app, BrowserWindow, clipboard, ipcMain, shell } from 'electron';
import { join } from 'node:path';
import type { SendMailRequest } from '../shared/einvoice-api';
import { i18n } from '../shared/i18n';
import { findCustomer, getUiConfig, loadConfig } from './config';
import { generateEInvoice, validateCreateInvoiceRequest } from './invoice';
import { sendInvoiceMail } from './mail';

app.commandLine.appendSwitch('lang', 'de-DE');

const DEV_SERVER_URL_FLAG = '--dev-server-url=';

function getDevServerUrl(): string | undefined {
  const arg = process.argv.find((value) => value.startsWith(DEV_SERVER_URL_FLAG));
  return arg?.slice(DEV_SERVER_URL_FLAG.length) || undefined;
}

function registerIpcHandlers(): void {
  ipcMain.handle('config:get', async () => {
    const config = await loadConfig();
    return getUiConfig(config);
  });

  ipcMain.handle('invoice:create', async (_event, request: unknown) => {
    const config = await loadConfig();
    validateCreateInvoiceRequest(request);
    const customer = findCustomer(config, request.customerName);
    const pdfPath = await generateEInvoice(config, request, customer);
    return { pdfPath };
  });

  ipcMain.handle('invoice:open', async (_event, filePath: unknown) => {
    if (typeof filePath !== 'string' || !filePath) {
      throw new Error(i18n.errors.invalidFilePath);
    }
    const error = await shell.openPath(filePath);
    if (error) {
      throw new Error(error);
    }
  });

  ipcMain.handle('mail:send', async (_event, request: unknown) => {
    if (
      typeof request !== 'object' ||
      request === null ||
      typeof (request as SendMailRequest).to !== 'string' ||
      typeof (request as SendMailRequest).subject !== 'string' ||
      typeof (request as SendMailRequest).body !== 'string' ||
      typeof (request as SendMailRequest).attachmentPath !== 'string'
    ) {
      throw new Error(i18n.errors.incompleteMailData);
    }
    const config = await loadConfig();
    await sendInvoiceMail(config.mail, request as SendMailRequest);
  });

  ipcMain.handle('clipboard:write', async (_event, text: unknown) => {
    if (typeof text !== 'string') {
      throw new Error(i18n.errors.invalidClipboardText);
    }
    clipboard.writeText(text);
  });
}

async function createWindow(): Promise<void> {
  const icon = app.isPackaged
    ? join(process.resourcesPath, 'icon.png')
    : join(__dirname, '../../build/icon.png');

  let backgroundColor = '#020617';
  try {
    const config = await loadConfig();
    backgroundColor = config.theme === 'light' ? '#f8fafc' : '#020617';
  } catch {
    // Configuration errors are shown in the renderer.
  }

  const mainWindow = new BrowserWindow({
    width: 1100,
    height: 760,
    minWidth: 880,
    minHeight: 600,
    show: false,
    autoHideMenuBar: true,
    backgroundColor,
    title: 'EInvoice',
    icon,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  mainWindow.once('ready-to-show', () => {
    mainWindow.show();
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    void shell.openExternal(url);
    return { action: 'deny' };
  });

  const devServerUrl = app.isPackaged ? undefined : getDevServerUrl();
  if (devServerUrl) {
    void mainWindow.loadURL(devServerUrl);
  } else {
    void mainWindow.loadFile(join(__dirname, '../../renderer/browser/index.html'));
  }
}

void app.whenReady().then(async () => {
  registerIpcHandlers();
  await createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      void createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
