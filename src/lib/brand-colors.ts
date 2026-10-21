/**
 * Brand colour helpers — used by server-side injection and client-side preview.
 * All functions are pure JS, no runtime dependencies.
 */

export function isValidHex(color: string | null | undefined): boolean {
  if (!color) return false;
  return /^#([0-9A-Fa-f]{3}|[0-9A-Fa-f]{6})$/.test(color.trim());
}

export function normalizeHex(color: string): string {
  const c = color.trim();
  if (/^#[0-9A-Fa-f]{6}$/.test(c)) return c.toUpperCase();
  // Expand 3-char to 6-char
  const short = c.slice(1);
  return ("#" + short.split("").map((h) => h + h).join("")).toUpperCase();
}

function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const h = normalizeHex(hex).slice(1);
  return {
    r: parseInt(h.slice(0, 2), 16),
    g: parseInt(h.slice(2, 4), 16),
    b: parseInt(h.slice(4, 6), 16),
  };
}

function rgbToHex(r: number, g: number, b: number): string {
  const toHex = (n: number) =>
    Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, "0");
  return ("#" + toHex(r) + toHex(g) + toHex(b)).toUpperCase();
}

/**
 * Returns a darker shade of the given hex for hover states (~15% darker).
 */
export function getHoverColor(hex: string): string {
  const { r, g, b } = hexToRgb(hex);
  const factor = 0.85;
  return rgbToHex(r * factor, g * factor, b * factor);
}

/**
 * Returns a text colour (white or dark) that has good contrast on the
 * given background. Uses simplified relative luminance.
 */
export function getContrastColor(hex: string): string {
  const { r, g, b } = hexToRgb(hex);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.55 ? "#101828" : "#FFFFFF";
}

/**
 * Builds a CSS override string for the given business settings.
 * Returns "" when no custom colours are set (falls back to defaults).
 */
export function buildBrandCss(settings: {
  brandColor?: string | null;
  topbarColor?: string | null;
}): string {
  const vars: string[] = [];

  if (settings.brandColor && isValidHex(settings.brandColor)) {
    const primary = normalizeHex(settings.brandColor);
    const hover = getHoverColor(primary);
    const text = getContrastColor(primary);
    vars.push(`--color-primary: ${primary};`);
    vars.push(`--color-primary-hover: ${hover};`);
    vars.push(`--color-primary-text: ${text};`);
  }

  if (settings.topbarColor && isValidHex(settings.topbarColor)) {
    const bg = normalizeHex(settings.topbarColor);
    const text = getContrastColor(bg);
    vars.push(`--topbar-bg: ${bg};`);
    vars.push(`--topbar-text: ${text};`);
  }

  if (vars.length === 0) return "";
  return `:root { ${vars.join(" ")} }`;
}
