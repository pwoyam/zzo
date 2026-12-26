// Library-wide general settings stored in D1 (`library_settings`, single row id=1).

export const DEFAULT_SETTINGS = Object.freeze({
  activeDesks: 100,
  maxCapacity: 300,
  announcement: '',
});

export const LIMITS = Object.freeze({
  activeDesks: Object.freeze({ min: 1, max: 100 }),
  maxCapacity: Object.freeze({ min: 1, max: 2000 }),
  announcement: 280,
});

export function validateSettings(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return { ok: false, error: 'body' };
  const { activeDesks, maxCapacity, announcement } = input;
  if (!Number.isInteger(activeDesks) || activeDesks < LIMITS.activeDesks.min || activeDesks > LIMITS.activeDesks.max)
    return { ok: false, error: 'activeDesks' };
  if (!Number.isInteger(maxCapacity) || maxCapacity < LIMITS.maxCapacity.min || maxCapacity > LIMITS.maxCapacity.max)
    return { ok: false, error: 'maxCapacity' };
  const text = announcement == null ? '' : String(announcement).trim();
  if (text.length > LIMITS.announcement) return { ok: false, error: 'announcement' };
  return { ok: true, value: { activeDesks, maxCapacity, announcement: text } };
}

export function normalizeSettings(row) {
  if (!row) return { ...DEFAULT_SETTINGS };
  const clamp = (v, min, max, fallback) =>
    Number.isFinite(v) ? Math.min(max, Math.max(min, Math.round(v))) : fallback;
  const text = row.announcement == null ? '' : String(row.announcement).trim();
  return {
    activeDesks: clamp(row.active_desks, LIMITS.activeDesks.min, LIMITS.activeDesks.max, DEFAULT_SETTINGS.activeDesks),
    maxCapacity: clamp(row.max_capacity, LIMITS.maxCapacity.min, LIMITS.maxCapacity.max, DEFAULT_SETTINGS.maxCapacity),
    announcement: text.slice(0, LIMITS.announcement),
  };
}

export async function getSettings(env) {
  try {
    const row = await env.DB.prepare(
      'SELECT active_desks,max_capacity,announcement FROM library_settings WHERE id=1',
    ).first();
    return normalizeSettings(row);
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export async function saveSettings(env, settings) {
  const v = validateSettings(settings);
  if (!v.ok) throw new Error('invalid settings: ' + v.error);
  await env.DB.prepare(
    'INSERT INTO library_settings(id,active_desks,max_capacity,announcement,updated_at) VALUES(1,?,?,?,?) ' +
      'ON CONFLICT(id) DO UPDATE SET active_desks=excluded.active_desks,max_capacity=excluded.max_capacity,' +
      'announcement=excluded.announcement,updated_at=excluded.updated_at',
  )
    .bind(v.value.activeDesks, v.value.maxCapacity, v.value.announcement, Date.now())
    .run();
  return v.value;
}
