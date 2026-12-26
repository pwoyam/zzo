import test from 'node:test';
import assert from 'node:assert';
import {
  elapsedMs,
  deskSeatCount,
  parseSeat,
  seatAllowed,
  nextSession,
  sessionRecord,
} from '../src/session.js';

test('elapsedMs handles acc, since and both', () => {
  assert.equal(elapsedMs({ acc: 5000, since: 0 }, 99999), 5000);
  assert.equal(elapsedMs({ acc: 0, since: 1000 }, 4500), 3500);
  assert.equal(elapsedMs({ acc: 2000, since: 1000 }, 4500), 5500);
  assert.equal(elapsedMs(null, 4500), 0);
});

test('deskSeatCount cycles 2/4/6 by desk index', () => {
  assert.deepEqual([0, 1, 2, 3, 4, 5].map(deskSeatCount), [2, 4, 6, 2, 4, 6]);
});

test('parseSeat understands desk, VIP and chief seats', () => {
  assert.deepEqual(parseSeat('12:3'), { kind: 'desk', desk: 12, idx: 3, id: '12:3' });
  assert.deepEqual(parseSeat('0:0'), { kind: 'desk', desk: 0, idx: 0, id: '0:0' });
  assert.deepEqual(parseSeat('v:0'), { kind: 'vip', slot: 0, id: 'v:0' });
  assert.equal(parseSeat('v:5'), null);
  assert.deepEqual(parseSeat('c:0'), { kind: 'chief', id: 'c:0' });
  assert.equal(parseSeat('c:1'), null);
  assert.equal(parseSeat('100:0'), null);
  assert.equal(parseSeat('12:6'), null);
  assert.equal(parseSeat(null), null);
  assert.equal(parseSeat('abc'), null);
});

test('seatAllowed enforces desk index bounds, activeDesks, disabled desks and occupancy', () => {
  // desk 0 has 2 seats, desk 1 has 4 seats, desk 2 has 6 seats
  assert.equal(seatAllowed('0:1'), true);
  assert.equal(seatAllowed('0:2'), false);
  assert.equal(seatAllowed('1:3'), true);
  assert.equal(seatAllowed('1:4'), false);
  assert.equal(seatAllowed('2:5'), true);
  assert.equal(seatAllowed('2:6'), false);
  // activeDesks: desks >= activeDesks are inactive
  assert.equal(seatAllowed('49:0', { activeDesks: 50 }), true);
  assert.equal(seatAllowed('50:0', { activeDesks: 50 }), false);
  assert.equal(seatAllowed('0:0', { activeDesks: 1 }), true);
  assert.equal(seatAllowed('1:0', { activeDesks: 1 }), false);
  // disabled desk from admin
  assert.equal(seatAllowed('3:0', { off: [3] }), false);
  assert.equal(seatAllowed('3:0', { off: [2] }), true);
  // already taken / invalid seat
  assert.equal(seatAllowed('4:0', { taken: ['4:0'] }), false);
  assert.equal(seatAllowed('nope'), false);
});

test('seatAllowed enforces maxCapacity and special seats', () => {
  assert.equal(seatAllowed('0:0', { seated: 9, maxCapacity: 10 }), true);
  assert.equal(seatAllowed('0:0', { seated: 10, maxCapacity: 10 }), false);
  // chief seat only for admin, VIP seats only for the matching VIP rank
  assert.equal(seatAllowed('c:0', { isAdmin: false }), false);
  assert.equal(seatAllowed('c:0', { isAdmin: true }), true);
  assert.equal(seatAllowed('v:0', { vip: 1 }), true);
  assert.equal(seatAllowed('v:0', { vip: 2 }), false);
  assert.equal(seatAllowed('v:4', { vip: 5 }), true);
  assert.equal(seatAllowed('v:4', { vip: 0 }), false);
  // capacity still applies to VIP seats
  assert.equal(seatAllowed('v:0', { vip: 1, seated: 5, maxCapacity: 5 }), false);
});

test('nextSession walks sitting → studying → paused → studying', () => {
  const sitting = { seat: '1:0', st: 'sitting', acc: 0, since: 0 };
  const started = nextSession(sitting, 'start', 1000, 'sid-1');
  assert.equal(started.event, 'SESSION_STARTED');
  assert.equal(started.u.st, 'studying');
  assert.equal(started.u.since, 1000);
  assert.equal(started.u.start, 1000);
  assert.equal(started.u.sid, 'sid-1');

  const paused = nextSession(started.u, 'pause', 6000);
  assert.equal(paused.event, 'SESSION_PAUSED');
  assert.equal(paused.u.st, 'paused');
  assert.equal(paused.u.acc, 5000);
  assert.equal(paused.u.since, 0);

  // time spent paused is not counted
  const resumed = nextSession(paused.u, 'start', 20000);
  assert.equal(resumed.event, 'SESSION_RESUMED');
  assert.equal(resumed.u.st, 'studying');
  assert.equal(resumed.u.since, 20000);
  assert.equal(resumed.u.acc, 5000);
  assert.equal(elapsedMs(resumed.u, 23000), 8000);
});

test('nextSession ignores invalid transitions', () => {
  const sitting = { seat: '1:0', st: 'sitting', acc: 0, since: 0 };
  assert.equal(nextSession(sitting, 'start', 1000), null); // needs a session id
  assert.equal(nextSession(sitting, 'pause', 1000), null);
  assert.equal(nextSession(sitting, 'stop', 1000), null);
  assert.equal(nextSession(null, 'start', 1000, 'x'), null);
  const studying = { seat: '1:0', st: 'studying', acc: 0, since: 1000, start: 1000, sid: 's' };
  assert.equal(nextSession(studying, 'start', 2000, 'x'), null);
  assert.equal(nextSession(studying, 'stop', 2000), null);
  const paused = { ...studying, st: 'paused', acc: 1000, since: 0 };
  assert.equal(nextSession(paused, 'pause', 2000), null);
});

test('sessionRecord builds the study_sessions row and skips empty sessions', () => {
  const studying = { seat: '2:1', st: 'studying', acc: 0, since: 10000, start: 10000, sid: 'sess-1' };
  assert.deepEqual(sessionRecord(studying, 'u1', 16500), {
    id: 'sess-1',
    user_id: 'u1',
    seat: '2:1',
    started_at: 10000,
    ended_at: 16500,
    duration_seconds: 6,
  });
  // paused sessions use accumulated time and end at "now"
  const paused = { seat: '2:1', st: 'paused', acc: 4000, since: 0, start: 1000, sid: 'sess-2' };
  assert.deepEqual(sessionRecord(paused, 'u1', 99999), {
    id: 'sess-2',
    user_id: 'u1',
    seat: '2:1',
    started_at: 1000,
    ended_at: 99999,
    duration_seconds: 4,
  });
  // lost connections keep the disconnect timestamp as ended_at
  const lost = { ...studying, lost: 12000 };
  assert.equal(sessionRecord(lost, 'u1', 99999).ended_at, 12000);
  // nothing to save
  assert.equal(sessionRecord({ seat: '1:0', st: 'sitting', acc: 0, since: 0 }, 'u1', 5000), null);
  assert.equal(sessionRecord({ ...studying, st: 'studying', since: 10000 }, 'u1', 10400), null); // 0 whole seconds
  assert.equal(sessionRecord(null, 'u1', 5000), null);
});
