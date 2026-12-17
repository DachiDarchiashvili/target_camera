/** A positive number as typed, accepting a decimal comma; null for anything else. */
export function parsePositive(text: string): number | null {
  const normalized = text.trim().replace(',', '.');
  if (!/^(\d+\.?\d*|\.\d+)$/.test(normalized)) return null;
  const value = Number(normalized);
  return value > 0 ? value : null;
}
