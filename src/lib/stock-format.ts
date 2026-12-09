/**
 * Format stock for display. Internal stock is INTEGER PIECES for
 * piece-tracked variants (piecesPerCarton set), and base units for legacy.
 *
 * Examples (ppc=7, qty=690):  "98 cartons + 4 pieces"
 * Examples (ppc=7, qty=700):  "100 cartons"
 * Examples (ppc=7, qty=6):    "6 pieces"
 * Examples (ppc=7, qty=0):    "0"
 * Legacy (ppc=null, qty=12):  "12 pieces"
 */

function pluralize(word: string, n: number): string {
  if (n === 1) return word;
  if (/(s|x|ch|sh)$/i.test(word)) return word + "es";
  return word + "s";
}

export function formatStock(
  qty: number,
  piecesPerCarton: number | null,
  baseUnit: string = "carton"
): string {
  if (piecesPerCarton == null) {
    const n = Number(qty);
    return `${n} ${pluralize(baseUnit, n)}`;
  }
  const total = Math.floor(qty);
  if (total <= 0) return "0";
  const cartons = Math.floor(total / piecesPerCarton);
  const pieces = total % piecesPerCarton;
  const parts: string[] = [];
  if (cartons > 0) parts.push(`${cartons} ${pluralize(baseUnit, cartons)}`);
  if (pieces > 0) parts.push(`${pieces} ${pluralize("piece", pieces)}`);
  return parts.join(" + ");
}

export function formatStockDelta(
  delta: number,
  piecesPerCarton: number | null,
  baseUnit: string = "carton"
): string {
  if (Math.abs(delta) < 0.001) return "0";
  const sign = delta > 0 ? "+" : "−";
  if (piecesPerCarton == null) {
    const n = Math.round(delta * 1000) / 1000;
    return `${n > 0 ? "+" : "−"}${Math.abs(n)} ${pluralize(baseUnit, Math.abs(n))}`;
  }
  const total = Math.abs(Math.floor(delta));
  const cartons = Math.floor(total / piecesPerCarton);
  const pieces = total % piecesPerCarton;
  const parts: string[] = [];
  if (cartons > 0) parts.push(`${sign}${cartons} ${pluralize(baseUnit, cartons)}`);
  if (pieces > 0) parts.push(`${sign}${pieces} ${pluralize("piece", pieces)}`);
  return parts.join(" ");
}
