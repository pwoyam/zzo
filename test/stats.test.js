import test from 'node:test';
import assert from 'node:assert';
import { dayOf, monthStart, longestRun } from '../src/stats.js';
test('Tehran day rolls over at 20:30 UTC', () =>
  assert.equal(dayOf(Date.UTC(2026, 11, 26, 20, 30)) - dayOf(Date.UTC(2026, 11, 26, 20, 29)), 1));
test('Jalali month start (1 Dey 1405)', () =>
  assert.equal(monthStart(Date.UTC(2026, 11, 26, 12)), Date.UTC(2026, 11, 21, 20, 30)));
test('longest streak', () => assert.equal(longestRun([1, 2, 3, 7, 8]), 3));

test('VIP on the 1st of a Jalali month uses the previous month', () =>
  assert.equal(monthStart(Date.UTC(2026, 11, 21, 20, 30) - 864e5), Date.UTC(2026, 10, 21, 20, 30)));
