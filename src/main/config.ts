import { app } from 'electron';
import { constants } from 'node:fs';
import { access, copyFile, mkdir, readFile } from 'node:fs/promises';
import { dirname, isAbsolute, join, resolve } from 'node:path';
import type { Customer, Theme, UiConfig } from '../shared/einvoice-api';
import { i18n } from '../shared/i18n';
import { parseJsonc } from './json';

export interface MailConfig {
  smtpServer: string;
  port: number;
  username: string;
  password: string;
  secure?: boolean;
  subject: string;
  body: string;
}

export interface AppConfig {
  configPath: string;
  theme: Theme;
  pdf24ToolboxPath: string;
  archivePath: string;
  invoiceTemplatePath: string;
  invoiceTemplateText: string;
  customers: Customer[];
  mail: MailConfig;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parseTheme(value: unknown): Theme {
  if (value === 'dark' || value === 'light') {
    return value;
  }
  throw new Error(i18n.config.invalidTheme);
}

async function fileExists(filePath: string): Promise<boolean> {
  try {
    await access(filePath, constants.F_OK);
    return true;
  } catch {
    return false;
  }
}

async function resolveConfigPath(): Promise<string> {
  const override = process.env['EINVOICE_CONFIG'];
  if (override?.trim()) {
    return resolve(override);
  }

  if (!app.isPackaged) {
    return join(app.getAppPath(), 'config', 'einvoice.config.template.jsonc');
  }

  const configDir = app.getPath('userData');
  const configPath = join(configDir, 'einvoice.config.jsonc');
  if (!(await fileExists(configPath))) {
    const templateDir = join(process.resourcesPath, 'config');
    await mkdir(configDir, { recursive: true });
    await copyFile(join(templateDir, 'einvoice.config.template.jsonc'), configPath);
    await copyFile(join(templateDir, 'invoice-template.jsonc'), join(configDir, 'invoice-template.jsonc'));
    throw new Error(i18n.config.created(configPath));
  }

  return configPath;
}

function parseCustomers(value: unknown): Customer[] {
  if (!Array.isArray(value)) {
    throw new Error(i18n.config.customersMustBeList);
  }

  return value.map((entry, index) => {
    if (!isRecord(entry)) {
      throw new Error(i18n.config.customerInvalid(index));
    }

    const address = entry['address'];
    if (!isRecord(address)) {
      throw new Error(i18n.config.customerMissingAddress(index));
    }

    const name = entry['name'];
    const email = entry['email'];
    const postCode = address['postCode'];
    if (typeof name !== 'string' || !name.trim()) {
      throw new Error(i18n.config.customerMissingName(index));
    }
    if (typeof email !== 'string' || !email.trim()) {
      throw new Error(i18n.config.customerMissingEmail(name));
    }

    return {
      name: name.trim(),
      email: email.trim(),
      positionPrefix: typeof entry['positionPrefix'] === 'string' ? entry['positionPrefix'] : '',
      address: {
        city: typeof address['city'] === 'string' ? address['city'] : '',
        street: typeof address['street'] === 'string' ? address['street'] : '',
        postCode: typeof postCode === 'string' || typeof postCode === 'number' ? String(postCode) : '',
      },
    };
  });
}

function parseMail(value: unknown): MailConfig {
  if (!isRecord(value)) {
    throw new Error(i18n.config.mailMissing);
  }

  const smtpServer = value['smtpServer'];
  if (typeof smtpServer !== 'string' || !smtpServer.trim()) {
    throw new Error(i18n.config.smtpServerMissing);
  }

  const port = typeof value['port'] === 'number' ? value['port'] : 587;
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(i18n.config.invalidPort);
  }

  const subject = value['subject'];
  if (typeof subject !== 'string' || !subject.trim()) {
    throw new Error(i18n.config.subjectMissing);
  }

  const body = value['body'];
  if (typeof body !== 'string' || !body.trim()) {
    throw new Error(i18n.config.bodyMissing);
  }

  return {
    smtpServer: smtpServer.trim(),
    port,
    username: typeof value['username'] === 'string' ? value['username'] : '',
    password: typeof value['password'] === 'string' ? value['password'] : '',
    secure: typeof value['secure'] === 'boolean' ? value['secure'] : undefined,
    subject,
    body,
  };
}

export async function loadConfig(): Promise<AppConfig> {
  const configPath = await resolveConfigPath();

  let rawText: string;
  try {
    rawText = await readFile(configPath, 'utf8');
  } catch {
    throw new Error(i18n.config.fileNotFound(configPath));
  }

  let raw: unknown;
  try {
    raw = parseJsonc(rawText);
  } catch {
    throw new Error(i18n.config.invalidJson(configPath));
  }

  if (!isRecord(raw)) {
    throw new Error(i18n.config.invalidFormat(configPath));
  }

  const configDir = dirname(configPath);
  const resolvePathValue = (value: unknown, field: string): string => {
    if (typeof value !== 'string' || !value.trim()) {
      throw new Error(i18n.config.fieldMissing(field));
    }
    return isAbsolute(value) ? value : resolve(configDir, value);
  };

  const pdf24ToolboxPath = resolvePathValue(raw['pdf24ToolboxPath'], 'pdf24ToolboxPath');
  const archivePath = resolvePathValue(raw['archivePath'] ?? 'invoices', 'archivePath');
  const invoiceTemplatePath = resolvePathValue(
    raw['invoiceTemplatePath'] ?? 'invoice-template.jsonc',
    'invoiceTemplatePath',
  );

  let invoiceTemplateText: string;
  try {
    invoiceTemplateText = await readFile(invoiceTemplatePath, 'utf8');
  } catch {
    throw new Error(i18n.config.invoiceTemplateNotFound(invoiceTemplatePath));
  }

  try {
    parseJsonc(invoiceTemplateText);
  } catch {
    throw new Error(i18n.config.invoiceTemplateInvalidJson(invoiceTemplatePath));
  }

  return {
    configPath,
    theme: parseTheme(raw['theme']),
    pdf24ToolboxPath,
    archivePath,
    invoiceTemplatePath,
    invoiceTemplateText,
    customers: parseCustomers(raw['customers']),
    mail: parseMail(raw['mail']),
  };
}

export function getUiConfig(config: AppConfig): UiConfig {
  return {
    theme: config.theme,
    customers: config.customers,
    mailSubject: config.mail.subject,
    mailBody: config.mail.body,
    configPath: config.configPath,
    invoiceTemplatePath: config.invoiceTemplatePath,
  };
}

export function findCustomer(config: AppConfig, customerName: string): Customer {
  const customer = config.customers.find((entry) => entry.name === customerName);
  if (!customer) {
    throw new Error(i18n.errors.unknownCustomer(customerName));
  }
  return customer;
}
