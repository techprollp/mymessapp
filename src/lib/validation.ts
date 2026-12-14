/**
 * Blueprint-synchronized payload validation & truncation bounds.
 * Matches firebase-blueprint.json & firestore.rules constraints verbatim.
 */
export const FIELD_LIMITS = {
  ID_MAX: 128,
  NAME_MAX: 100,
  ROOM_BED_MAX: 40,
  NOTES_MAX: 500,
  PHONE_MAX: 40,
  EMAIL_MAX: 200,
  PIN_MAX: 12,
  TITLE_MAX: 140,
  CATEGORY_MAX: 60,
  MENU_NAME_MAX: 120,
  MENU_DESC_MAX: 400,
  NOTICE_BODY_MAX: 2000,
  SVG_MAX: 60000,
  TARGET_MEMBERS_MAX: 50,
  PANELS_MAX: 15,
  UNIT_MAX: 30,
  TX_REF_MAX: 80,
} as const;

export const ID_REGEX = /^[a-zA-Z0-9_\-]+$/;
export const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
export const CYCLE_KEY_REGEX = /^\d{4}-\d{2}$/;

export function clampStr(val: string, maxLen: number): string {
  return String(val ?? '').trim().slice(0, maxLen);
}

export function sanitizeId(val: string): string {
  const cleaned = String(val ?? '')
    .trim()
    .replace(/[^a-zA-Z0-9_\-]/g, '_')
    .slice(0, FIELD_LIMITS.ID_MAX);
  return cleaned || `id_${Date.now()}`;
}

export function clampNum(val: number, min = 0): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return min;
  return Math.max(min, Number(n.toFixed(2)));
}
