import test from 'node:test';
import assert from 'node:assert';
import { dayOf, monthStart, longestRun, stats, vipOf } from '../src/stats.js';

test('Tehran day rolls over at 20:30 UTC', () =>
  assert.equal(dayOf(Date.UTC(2026, 11, 26, 20, 30)) - dayOf(Date.UTC(2026, 11, 26, 20, 29)), 1));
test('Jalali month start (1 Dey 1405)', () =>
  assert.equal(monthStart(Date.UTC(2026, 11, 26, 12)), Date.UTC(2026, 11, 21, 20, 30)));
test('longest streak', () => assert.equal(longestRun([1, 2, 3, 7, 8]), 3));

test('VIP on the 1st of a Jalali month uses the previous month', () =>
  assert.equal(monthStart(Date.UTC(2026, 11, 21, 20, 30) - 864e5), Date.UTC(2026, 10, 21, 20, 30)));

// Minimal D1-ish stub that answers the queries stats() and vipOf() issue.
function mockDb({ days = [], goal = null, achievements = [], rankRows = [], vipSeat = 0 } = {}) {
  const writes = [];
  const db = {
    writes,
    prepare(sql) {
      const q = {
        params: [],
        bind(...a) {
          q.params = a;
          return q;
        },
        async all() {
          if (sql.includes('GROUP BY d')) return { results: days };
          if (sql.includes('FROM user_achievements')) return { results: achievements.map((type) => ({ type })) };
          if (sql.includes('GROUP BY s.user_id')) return { results: rankRows };
          return { results: [] };
        },
        async first() {
          if (sql.includes('FROM user_goals')) return goal == null ? null : { g: goal };
          if (sql.includes('vip_seat_assignments')) return vipSeat ? { n: vipSeat } : null;
          return null;
        },
        async run() {
          writes.push({ sql, params: q.params });
          return { success: true };
        },
      };
      return q;
    },
  };
  return db;
}

test('stats() computes today, week bars, streak, goal default and rank', async () => {
  const now = Date.now();
  const today = dayOf(now);
  const days = [
    { d: today, s: 1200 },
    { d: today - 1, s: 600 },
    { d: today - 3, s: 900 },
  ];
  const db = mockDb({
    days,
    goal: null,
    achievements: ['streak7'],
    rankRows: [{ id: 'other', total: 9999, reached: 1 }, { id: 'u1', total: 100, reached: 2 }],
  });
  const s = await stats({ DB: db }, 'u1');
  assert.equal(s.goal, 7200); // default 2h when no goal row exists
  assert.equal(s.streak, 2); // today + yesterday
  assert.equal(s.week.length, 7);
  assert.equal(s.week[6], 1200);
  assert.equal(s.week[5], 600);
  assert.equal(s.week[4], 0);
  assert.equal(s.week[3], 900);
  assert.equal(s.rank, 2);
  assert.deepEqual(s.badges, [7]);
  assert.equal(db.writes.length, 0); // best run is 2, so no new streak badges
});

test('stats() keeps a streak alive from yesterday when today has no session yet', async () => {
  const today = dayOf(Date.now());
  const db = mockDb({ days: [{ d: today - 1, s: 300 }, { d: today - 2, s: 300 }] });
  const s = await stats({ DB: db }, 'u1');
  assert.equal(s.streak, 2);
  assert.equal(s.week[6], 0);
  assert.equal(s.rank, 0); // not present in the ranking → 0 (unranked)
});

test('stats() awards streak achievements when a threshold is reached', async () => {
  const today = dayOf(Date.now());
  const days = [];
  for (let i = 0; i < 7; i++) days.push({ d: today - i, s: 60 });
  const db = mockDb({ days, goal: 3600, achievements: [], rankRows: [{ id: 'u1', total: 420, reached: 1 }] });
  const s = await stats({ DB: db }, 'u1');
  assert.equal(s.goal, 3600);
  assert.equal(s.streak, 7);
  assert.equal(s.rank, 1);
  const awarded = db.writes.map((w) => w.params[1]);
  assert.deepEqual(awarded, ['streak7']);
  assert.deepEqual(s.badges, []);
});

test('vipOf returns the VIP seat number for today or 0', async () => {
  assert.equal(await vipOf({ DB: mockDb({ vipSeat: 3 }) }, 'u1'), 3);
  assert.equal(await vipOf({ DB: mockDb({ vipSeat: 0 }) }, 'u1'), 0);
});
