import test from 'node:test';
import assert from 'node:assert';
import {
  DEFAULT_SETTINGS,
  LIMITS,
  validateSettings,
  normalizeSettings,
  getSettings,
  saveSettings,
} from '../src/settings.js';

test('validateSettings accepts valid input and trims announcement', () => {
  const v = validateSettings({ activeDesks: 60, maxCapacity: 150, announcement: '  سلام عزیزان  ' });
  assert.equal(v.ok, true);
  assert.deepEqual(v.value, { activeDesks: 60, maxCapacity: 150, announcement: 'سلام عزیزان' });
});

test('validateSettings accepts boundary values', () => {
  assert.equal(validateSettings({ activeDesks: 1, maxCapacity: 1, announcement: '' }).ok, true);
  assert.equal(
    validateSettings({ activeDesks: 100, maxCapacity: 2000, announcement: 'x'.repeat(280) }).ok,
    true,
  );
  assert.equal(validateSettings({ activeDesks: 100, maxCapacity: 300 }).ok, true); // announcement optional
});

test('validateSettings rejects out-of-range and malformed fields', () => {
  const bad = [
    null,
    undefined,
    'nope',
    [],
    { activeDesks: 0, maxCapacity: 300 },
    { activeDesks: 101, maxCapacity: 300 },
    { activeDesks: 1.5, maxCapacity: 300 },
    { activeDesks: '50', maxCapacity: 300 },
    { activeDesks: 50, maxCapacity: 0 },
    { activeDesks: 50, maxCapacity: 2001 },
    { activeDesks: 50, maxCapacity: 33.3 },
    { activeDesks: 50, maxCapacity: 300, announcement: 'x'.repeat(281) },
  ];
  for (const b of bad) {
    const v = validateSettings(b);
    assert.equal(v.ok, false, JSON.stringify(b));
    assert.ok(typeof v.error === 'string' && v.error.length > 0);
  }
  assert.equal(validateSettings({ activeDesks: 101, maxCapacity: 300 }).error, 'activeDesks');
  assert.equal(validateSettings({ activeDesks: 50, maxCapacity: 5000 }).error, 'maxCapacity');
  assert.equal(
    validateSettings({ activeDesks: 50, maxCapacity: 300, announcement: 'x'.repeat(281) }).error,
    'announcement',
  );
});

test('normalizeSettings maps DB row, clamps and falls back to defaults', () => {
  assert.deepEqual(normalizeSettings(null), { ...DEFAULT_SETTINGS });
  assert.deepEqual(
    normalizeSettings({ active_desks: 42, max_capacity: 120, announcement: ' hi ' }),
    { activeDesks: 42, maxCapacity: 120, announcement: 'hi' },
  );
  assert.deepEqual(
    normalizeSettings({ active_desks: 999, max_capacity: 0, announcement: null }),
    { activeDesks: 100, maxCapacity: 1, announcement: '' },
  );
  assert.deepEqual(normalizeSettings({ active_desks: 'x' }), { ...DEFAULT_SETTINGS });
  assert.equal(
    normalizeSettings({ active_desks: 10, max_capacity: 10, announcement: 'y'.repeat(400) }).announcement
      .length,
    LIMITS.announcement,
  );
});

function fakeDB({ row = null, fail = false } = {}) {
  const calls = [];
  return {
    calls,
    prepare(sql) {
      const q = {
        params: [],
        bind(...a) {
          q.params = a;
          return q;
        },
        async first() {
          if (fail) throw new Error('boom');
          return row;
        },
        async run() {
          calls.push({ sql, params: q.params });
          return { success: true };
        },
      };
      return q;
    },
  };
}

test('getSettings returns defaults when row is missing or DB fails', async () => {
  assert.deepEqual(await getSettings({ DB: fakeDB({ row: null }) }), { ...DEFAULT_SETTINGS });
  assert.deepEqual(await getSettings({ DB: fakeDB({ fail: true }) }), { ...DEFAULT_SETTINGS });
  assert.deepEqual(
    await getSettings({
      DB: fakeDB({ row: { active_desks: 25, max_capacity: 80, announcement: 'توجه' } }),
    }),
    { activeDesks: 25, maxCapacity: 80, announcement: 'توجه' },
  );
});

test('saveSettings validates and upserts the single settings row', async () => {
  const db = fakeDB();
  await assert.rejects(() => saveSettings({ DB: db }, { activeDesks: 0, maxCapacity: 300 }));
  assert.equal(db.calls.length, 0);
  const saved = await saveSettings(
    { DB: db },
    { activeDesks: 30, maxCapacity: 200, announcement: '  به‌روزرسانی  ' },
  );
  assert.deepEqual(saved, { activeDesks: 30, maxCapacity: 200, announcement: 'به‌روزرسانی' });
  assert.equal(db.calls.length, 1);
  assert.match(db.calls[0].sql, /INSERT INTO library_settings/);
  assert.match(db.calls[0].sql, /ON CONFLICT\(id\) DO UPDATE/);
  assert.equal(db.calls[0].params[0], 30);
  assert.equal(db.calls[0].params[1], 200);
  assert.equal(db.calls[0].params[2], 'به‌روزرسانی');
  assert.ok(Number.isFinite(db.calls[0].params[3]));
});
