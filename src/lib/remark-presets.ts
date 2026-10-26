/**
 * Reads remark presets from a business's settings JSON.
 * Falls back to ["China", "PNT"] if not configured.
 *
 * To customise, set Business.settings.remarkPresets to a string array:
 *   { "remarkPresets": ["China", "PNT", "Spain"] }
 *
 * No schema migration needed — settings is already a JSON column.
 */

const DEFAULT_PRESETS = ["China", "PNT"];

export function getRemarkPresets(settings: unknown): string[] {
  if (!settings || typeof settings !== "object") return DEFAULT_PRESETS;

  const presets = (settings as Record<string, unknown>).remarkPresets;
  if (!Array.isArray(presets)) return DEFAULT_PRESETS;

  const clean = presets
    .filter((p): p is string => typeof p === "string")
    .map((p) => p.trim())
    .filter((p) => p.length > 0 && p.length <= 50);

  return clean.length > 0 ? Array.from(new Set(clean)) : DEFAULT_PRESETS;
}
