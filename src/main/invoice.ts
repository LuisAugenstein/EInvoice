import { app } from 'electron';
import { spawn } from 'node:child_process';
import { constants } from 'node:fs';
import { access, copyFile, mkdir, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { CreateInvoiceRequest, Customer, Position } from '../shared/einvoice-api';
import { i18n } from '../shared/i18n';
import type { AppConfig } from './config';
import { parseJsonc } from './json';

const VAT_RATE = 19;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function ensureObject(parent: Record<string, unknown>, key: string): Record<string, unknown> {
  const value = parent[key];
  if (isRecord(value)) {
    return value;
  }
  const created: Record<string, unknown> = {};
  parent[key] = created;
  return created;
}

function round(value: number, decimals = 2): number {
  const factor = 10 ** decimals;
  return Math.round((value + Number.EPSILON) * factor) / factor;
}

export function validateCreateInvoiceRequest(request: unknown): asserts request is CreateInvoiceRequest {
  if (!isRecord(request)) {
    throw new Error(i18n.errors.invalidInvoiceRequest);
  }

  const invoiceNumber = request['invoiceNumber'];
  if (typeof invoiceNumber !== 'number' || !Number.isInteger(invoiceNumber) || invoiceNumber < 0) {
    throw new Error(i18n.errors.invalidInvoiceNumber);
  }

  const invoiceDate = request['invoiceDate'];
  if (typeof invoiceDate !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(invoiceDate)) {
    throw new Error(i18n.errors.invalidInvoiceDate);
  }

  const customerName = request['customerName'];
  if (typeof customerName !== 'string' || !customerName.trim()) {
    throw new Error(i18n.errors.noCustomerSelected);
  }

  const positions = request['positions'];
  if (!Array.isArray(positions)) {
    throw new Error(i18n.errors.invalidPositions);
  }

  for (const position of positions) {
    if (!isRecord(position) || typeof position['name'] !== 'string') {
      throw new Error(i18n.errors.invalidPosition);
    }
    const name = position['name'];
    const quantity = position['quantity'];
    if (typeof quantity !== 'number' || !Number.isInteger(quantity) || quantity <= 0) {
      throw new Error(i18n.errors.invalidQuantity(name));
    }
    const netUnitPrice = position['netUnitPrice'];
    if (typeof netUnitPrice !== 'number' || !Number.isFinite(netUnitPrice) || netUnitPrice < 0) {
      throw new Error(i18n.errors.invalidPrice(name));
    }
  }
}

export function buildPdf24InvoiceJson(
  templateText: string,
  invoiceNumber: number,
  invoiceDate: string,
  customer: Customer,
  positions: Position[],
): string {
  const parsed: unknown = parseJsonc(templateText);
  if (!isRecord(parsed)) {
    throw new Error(i18n.errors.invalidInvoiceTemplate);
  }

  const json = parsed;
  json['number'] = invoiceNumber;
  json['issueDate'] = invoiceDate;

  const buyer = ensureObject(json, 'buyer');
  buyer['name'] = customer.name;
  buyer['electronicAddress'] = customer.email;
  buyer['electronicAddressTypeCode'] = 'EM';

  const buyerAddress = ensureObject(buyer, 'address');
  buyerAddress['city'] = customer.address.city;
  buyerAddress['line1'] = customer.address.street;
  buyerAddress['postCode'] = customer.address.postCode;

  let itemsNetAmount = 0;
  const items = positions.map(({ name, quantity, netUnitPrice }) => {
    const grossUnitPrice = round(netUnitPrice * (1 + VAT_RATE / 100), 4);
    const netAmount = round(netUnitPrice * quantity);
    const grossAmount = round(netUnitPrice * (1 + VAT_RATE / 100) * quantity);
    const vatAmount = round(grossAmount - netAmount);
    itemsNetAmount += netAmount;

    return {
      sellerId: '',
      buyerId: '',
      name,
      description: '',
      orderPosition: '',
      basisQuantity: 1,
      quantity,
      quantityUnit: 'H87',
      quantityUnitSymbol: '',
      vatCode: 'S',
      vatRate: VAT_RATE,
      netUnitPrice,
      grossUnitPrice,
      netAmount,
      grossAmount,
      vatAmount,
      billingPeriodStart: '',
      billingPeriodEnd: '',
      objectReferences: [],
      allowances: [],
      charges: [],
      enteredUnitPrice: 'net',
    };
  });

  json['items'] = items;

  const netAmount = round(itemsNetAmount);
  const vatAmountTotal = round(netAmount * (VAT_RATE / 100));
  const grossAmountTotal = round(netAmount + vatAmountTotal);

  const totals = ensureObject(json, 'totals');
  totals['allowancesNetAmount'] = 0;
  totals['chargesNetAmount'] = 0;
  totals['dueAmount'] = grossAmountTotal;
  totals['grossAmount'] = grossAmountTotal;
  totals['itemsNetAmount'] = netAmount;
  totals['netAmount'] = netAmount;
  totals['paidAmount'] = 0;
  totals['roundingAmount'] = 0;
  totals['vatAmount'] = vatAmountTotal;

  const taxes = ensureObject(json, 'taxes');
  taxes['S-19'] = {
    code: 'S',
    rate: VAT_RATE,
    netAmount,
    vatAmount: vatAmountTotal,
    exemptionReason: '',
    exemptionReasonCode: '',
  };

  return JSON.stringify(json, null, 2);
}

async function runPdf24(executable: string, jsonPath: string, pdfPath: string): Promise<void> {
  await new Promise<void>((resolve, reject) => {
    const child = spawn(
      executable,
      ['-createInvoice', jsonPath, pdfPath, '-outputType', 'zugferd:xrechnung'],
      { windowsHide: true },
    );

    let stdout = '';
    let stderr = '';
    child.stdout?.on('data', (chunk: Buffer) => {
      stdout += chunk.toString();
    });
    child.stderr?.on('data', (chunk: Buffer) => {
      stderr += chunk.toString();
    });
    child.on('error', (error) => {
      reject(new Error(i18n.errors.pdf24StartFailed(error.message)));
    });
    child.on('close', (code) => {
      if (code === 0) {
        resolve();
      } else {
        reject(new Error(i18n.errors.pdf24Failed(code, stderr || stdout)));
      }
    });
  });
}

function isDebugPdf24Enabled(): boolean {
  const value = process.env['EINVOICE_DEBUG_PDF24'];
  return value === '1' || value?.toLowerCase() === 'true';
}

function delay(milliseconds: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

export async function generateEInvoice(
  config: AppConfig,
  request: CreateInvoiceRequest,
  customer: Customer,
): Promise<string> {
  const debugPdf24 = isDebugPdf24Enabled();

  if (!debugPdf24) {
    try {
      await access(config.pdf24ToolboxPath, constants.F_OK);
    } catch {
      throw new Error(i18n.errors.pdf24NotInstalled(config.pdf24ToolboxPath));
    }
  }

  const jsonText = buildPdf24InvoiceJson(
    config.invoiceTemplateText,
    request.invoiceNumber,
    request.invoiceDate,
    customer,
    request.positions,
  );

  const [year, month, day] = request.invoiceDate.split('-');
  const archiveDir = join(config.archivePath, year, customer.name);
  const pdfPath = join(archiveDir, `${request.invoiceNumber}-${day}.${month}.${year}.pdf`);

  await mkdir(archiveDir, { recursive: true });

  const jsonDir = join(tmpdir(), 'einvoice');
  await mkdir(jsonDir, { recursive: true });
  const jsonPath = join(jsonDir, 'pdf24Invoice.json');
  await writeFile(jsonPath, jsonText, 'utf8');

  if (debugPdf24) {
    await delay(2000);
    const examplePdfPath = join(app.getAppPath(), 'debug', 'example-invoice.pdf');
    try {
      await access(examplePdfPath, constants.F_OK);
      await copyFile(examplePdfPath, pdfPath);
    } catch {
      throw new Error(i18n.errors.debugPdfMissing(examplePdfPath));
    }
  } else {
    await runPdf24(config.pdf24ToolboxPath, jsonPath, pdfPath);
  }

  let pdfSize = 0;
  try {
    pdfSize = (await stat(pdfPath)).size;
  } catch {
    // Handled below.
  }
  if (pdfSize === 0) {
    throw new Error(i18n.errors.pdf24NoOutput(pdfPath));
  }

  return pdfPath;
}
