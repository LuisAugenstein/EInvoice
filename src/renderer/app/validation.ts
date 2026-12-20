export function isValidPositionName(value: string): boolean {
  return value.trim().length > 0;
}

export function parseQuantity(value: string): number | null {
  const trimmed = value.trim();
  if (!/^\d+$/.test(trimmed)) {
    return null;
  }
  const parsed = Number(trimmed);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
}

export function isValidQuantity(value: string): boolean {
  return parseQuantity(value) !== null;
}

export function parsePrice(value: string): number | null {
  const normalized = value.trim().replace(',', '.');
  if (!/^\d+(\.\d{0,2})?$/.test(normalized)) {
    return null;
  }
  const parsed = Number(normalized);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

export function isValidPrice(value: string): boolean {
  return parsePrice(value) !== null;
}
