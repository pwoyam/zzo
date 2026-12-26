// Pure study-session state machine and seat validation helpers.
// Used by the Room Durable Object so the logic can be unit-tested without workers.

export const elapsedMs = (u, now) => (u ? u.acc + (u.since ? now - u.since : 0) : 0);

export function deskSeatCount(desk) {
  return [2, 4, 6][((desk % 3) + 3) % 3];
}

export function parseSeat(seat) {
  if (typeof seat !== 'string') return null;
  if (seat === 'c:0') return { kind: 'chief', id: seat };
  const vm = /^v:([0-4])$/.exec(seat);
  if (vm) return { kind: 'vip', slot: +vm[1], id: seat };
  const dm = /^(\d{1,2}):([0-5])$/.exec(seat);
  if (!dm) return null;
  const desk = +dm[1],
    idx = +dm[2];
  if (desk > 99) return null;
  return { kind: 'desk', desk, idx, id: seat };
}

// Can this user take this seat right now?
export function seatAllowed(
  seat,
  { isAdmin = false, vip = 0, off = [], activeDesks = 100, maxCapacity = 300, seated = 0, taken = [] } = {},
) {
  const p = parseSeat(seat);
  if (!p) return false;
  if (taken.includes(seat)) return false;
  if (seated >= maxCapacity) return false;
  if (p.kind === 'chief') return !!isAdmin;
  if (p.kind === 'vip') return vip === p.slot + 1;
  if (p.desk >= activeDesks) return false;
  if (off.includes(p.desk)) return false;
  return p.idx < deskSeatCount(p.desk);
}

// Apply a start/pause/start command to a seated user's session.
// Returns { u, event } with the next state and the event to log, or null if ignored.
export function nextSession(u, t, now, sid = null) {
  if (!u) return null;
  if (t === 'start' && u.st === 'sitting' && sid) {
    return { u: { ...u, st: 'studying', since: now, start: now, sid }, event: 'SESSION_STARTED' };
  }
  if (t === 'pause' && u.st === 'studying') {
    return { u: { ...u, acc: elapsedMs(u, now), since: 0, st: 'paused' }, event: 'SESSION_PAUSED' };
  }
  if (t === 'start' && u.st === 'paused') {
    return { u: { ...u, st: 'studying', since: now }, event: 'SESSION_RESUMED' };
  }
  return null;
}

// The row to insert into study_sessions when a session ends, or null when nothing was studied.
export function sessionRecord(u, id, now) {
  if (!u || !u.sid) return null;
  const sec = Math.floor(elapsedMs(u, now) / 1000);
  if (sec <= 0) return null;
  return {
    id: u.sid,
    user_id: id,
    seat: u.seat,
    started_at: u.start,
    ended_at: u.lost || now,
    duration_seconds: sec,
  };
}
