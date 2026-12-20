import { _electron as electron, expect, test } from '@playwright/test';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import type { AddressObject } from 'mailparser';
import { PDFParse } from 'pdf-parse';
import { startMockSmtp } from './mock-smtp';
import { parseJsonc } from '../src/main/json';
import { i18n } from '../src/shared/i18n';

const projectRoot = process.cwd();

interface E2eMailConfig {
  smtpServer: string;
  port: number;
  username: string;
  password: string;
  secure?: boolean;
  subject: string;
  body: string;
}

interface E2eConfigTemplate {
  archivePath: string;
  invoiceTemplatePath: string;
  customers: unknown[];
  mail: E2eMailConfig;
}

function addressText(address: AddressObject | AddressObject[] | undefined): string {
  if (!address) {
    return '';
  }
  return Array.isArray(address) ? address.map((entry) => entry.text).join(', ') : address.text;
}

test.skip(process.platform !== 'win32', 'PDF24 Toolbox is Windows-only; run this e2e test on Windows.');

test('creates a ZUGFeRD invoice with PDF24 and sends it through SMTP', async () => {
  const workDir = mkdtempSync(join(tmpdir(), 'einvoice-e2e-'));
  const smtp = await startMockSmtp();

  try {
    const configTemplate = parseJsonc(
      readFileSync(join(projectRoot, 'config', 'einvoice.config.template.jsonc'), 'utf8'),
    ) as E2eConfigTemplate;

    const customer = {
      name: 'E2E Kunde GmbH',
      email: 'e2e-kunde@example.com',
      positionPrefix: 'Projekt E2E',
      address: {
        city: 'Teststadt',
        street: 'Teststraße 1',
        postCode: '12345',
      },
    };

    const e2eConfig = {
      ...configTemplate,
      archivePath: join(workDir, 'invoices'),
      invoiceTemplatePath: join(projectRoot, 'config', 'invoice-template.jsonc'),
      customers: [customer],
      mail: {
        ...configTemplate.mail,
        smtpServer: '127.0.0.1',
        port: smtp.port,
        username: smtp.username,
        password: smtp.password,
      },
    };

    const configPath = join(workDir, 'einvoice.config.jsonc');
    writeFileSync(configPath, JSON.stringify(e2eConfig, null, 2));

    const invoiceNumberSuffix = '7';
    const today = new Date();
    const currentYearPrefix = String(today.getFullYear()).slice(-2);
    const day = String(today.getDate()).padStart(2, '0');
    const month = String(today.getMonth() + 1).padStart(2, '0');
    const expectedFileName = `${currentYearPrefix}007-${day}.${month}.${today.getFullYear()}.pdf`;

    const electronApp = await electron.launch({
      args: ['.'],
      cwd: projectRoot,
      env: {
        ...process.env,
        EINVOICE_CONFIG: configPath,
      },
    });

    try {
      const window = await electronApp.firstWindow();
      await expect(window.getByRole('heading', { name: i18n.app.title })).toBeVisible({ timeout: 15_000 });

      const numberInput = window.getByLabel(i18n.form.invoiceNumber);
      const customerTrigger = window.getByLabel(i18n.form.customer);

      await customerTrigger.click();
      await expect(window.getByRole('option', { name: customer.name })).toBeVisible();
      await window.getByRole('option', { name: customer.name }).click();
      await expect(customerTrigger).toContainText(customer.name);
      await numberInput.fill(invoiceNumberSuffix);

      const nameInputs = window.getByLabel(i18n.form.positionName, { exact: true });
      await expect(nameInputs).toHaveCount(1);
      await expect(nameInputs.first()).toHaveValue('');
      await expect(window.getByRole('button', { name: i18n.form.removePositionAria(1) })).toBeDisabled();

      await window.getByRole('button', { name: i18n.form.addPosition }).click();
      await expect(nameInputs).toHaveCount(2);
      await expect(nameInputs.last()).toHaveValue(customer.positionPrefix);
      await window.getByRole('button', { name: i18n.form.removePositionAria(2) }).click();
      await expect(nameInputs).toHaveCount(1);

      await nameInputs.first().fill('Beratungsleistung');
      await window.getByLabel(i18n.form.positionQuantity, { exact: true }).fill('2');
      await window.getByLabel(i18n.form.positionPrice, { exact: true }).fill('100.50');

      await window.getByRole('button', { name: i18n.form.create }).click();

      const dialog = window.getByRole('dialog');
      await expect(dialog).toBeVisible({ timeout: 120_000 });
      await expect(dialog.getByRole('heading', { name: i18n.success.title })).toBeVisible();
      await expect(dialog).toContainText(i18n.success.message);

      const pdfPathButton = dialog.getByRole('button', { name: /\.pdf$/i });
      const pdfPath = (await pdfPathButton.innerText()).trim();
      expect(existsSync(pdfPath)).toBe(true);
      expect(basename(pdfPath)).toBe(expectedFileName);

      const pdfBuffer = readFileSync(pdfPath);
      expect(pdfBuffer.subarray(0, 5).toString('ascii')).toBe('%PDF-');
      expect(pdfBuffer.length).toBeGreaterThan(5_000);

      const parser = new PDFParse({ data: new Uint8Array(pdfBuffer) });
      const pdfText = (await parser.getText()).text.replace(/\s+/g, ' ');
      await parser.destroy();

      expect(pdfText).toContain(customer.name);
      expect(pdfText).toContain('Beratungsleistung');
      expect(pdfText).toContain('Rechnung');
      expect(pdfText).toMatch(/239[.,]19/);

      await dialog.getByRole('button', { name: i18n.success.sendEmail }).click();

      await expect(window.getByRole('status')).toContainText(
        i18n.success.mailSent(customer.email),
      );

      const mail = await smtp.waitForMessage();
      expect(addressText(mail.to)).toContain(customer.email);
      expect(addressText(mail.from)).toContain(smtp.username);
      expect(mail.subject).toBe(e2eConfig.mail.subject);
      expect(mail.text).toContain(e2eConfig.mail.body.split('\n')[0]);
      expect(mail.attachments).toHaveLength(1);

      const attachment = mail.attachments[0];
      expect(attachment.filename).toBe(expectedFileName);
      expect(attachment.contentType).toBe('application/pdf');
      expect(attachment.content.subarray(0, 5).toString('ascii')).toBe('%PDF-');
      expect(attachment.content.equals(pdfBuffer)).toBe(true);

      await expect(customerTrigger).toContainText(i18n.form.customerPlaceholder);
      await expect(numberInput).toHaveValue('');
      await expect(nameInputs).toHaveCount(1);
      await expect(nameInputs.first()).toHaveValue('');
      await expect(window.getByRole('button', { name: i18n.form.removePositionAria(1) })).toBeDisabled();
    } finally {
      await electronApp.close();
    }
  } finally {
    await smtp.close();
    rmSync(workDir, { recursive: true, force: true });
  }
});
