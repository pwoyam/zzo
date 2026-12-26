const DAY = 864e5,
  TZ = 126e5; // Asia/Tehran, UTC+3:30
export const dayOf = (ms) => Math.floor((ms + TZ) / DAY);
export function monthStart(now = Date.now()) {
  const d = +new Intl.DateTimeFormat('en-US-u-ca-persian', {
    timeZone: 'Asia/Tehran',
    day: 'numeric',
  }).format(now);
  return (dayOf(now) - d + 1) * DAY - TZ;
}
export function longestRun(days) {
  let best = 0,
    run = 0,
    prev;
  for (const d of [...days].sort((a, b) => a - b)) {
    run = d === prev + 1 ? run + 1 : 1;
    prev = d;
    best = Math.max(best, run);
  }
  return best;
}
export async function ranking(env, from = monthStart()) {
  return (
    await env.DB.prepare(
      "SELECT s.user_id id,SUM(s.duration_seconds) total,MAX(s.ended_at) reached FROM study_sessions s JOIN users u ON u.id=s.user_id WHERE u.account_status='active' AND s.ended_at>=? GROUP BY s.user_id ORDER BY total DESC,reached ASC,s.user_id",
    )
      .bind(from)
      .all()
  ).results;
}
export async function assignVip(env) {
  const day = dayOf(Date.now()),
    top = (await ranking(env, monthStart(Date.now() - DAY))).slice(0, 5);
  await env.DB.batch([
    env.DB.prepare('DELETE FROM vip_seat_assignments WHERE day=?').bind(day),
    ...top.map((r, i) =>
      env.DB.prepare('INSERT INTO vip_seat_assignments VALUES(?,?,?)').bind(day, i + 1, r.id),
    ),
  ]);
  return top.map((r) => r.id);
}
export const vipOf = async (env, id) =>
  (
    await env.DB.prepare('SELECT seat_number n FROM vip_seat_assignments WHERE day=? AND user_id=?')
      .bind(dayOf(Date.now()), id)
      .first()
  )?.n || 0;
export async function stats(env, id) {
  const rows = (
    await env.DB.prepare(
      'SELECT CAST((ended_at+12600000)/86400000 AS INTEGER) d,SUM(duration_seconds) s FROM study_sessions WHERE user_id=? GROUP BY d',
    )
      .bind(id)
      .all()
  ).results;
  const m = new Map(rows.map((r) => [r.d, r.s])),
    today = dayOf(Date.now());
  let streak = 0;
  for (let d = m.has(today) ? today : today - 1; m.has(d); d--) streak++;
  const goal = await env.DB.prepare('SELECT daily_goal_seconds g FROM user_goals WHERE user_id=?')
    .bind(id)
    .first();
  const best = longestRun(m.keys());
  for (const n of [7, 30, 100])
    if (best >= n)
      await env.DB.prepare('INSERT OR IGNORE INTO user_achievements VALUES(?,?,?)')
        .bind(id, 'streak' + n, Date.now())
        .run();
  const badges = (
    await env.DB.prepare('SELECT type FROM user_achievements WHERE user_id=?').bind(id).all()
  ).results.map((r) => +r.type.slice(6));
  return {
    badges,
    week: [6, 5, 4, 3, 2, 1, 0].map((i) => m.get(today - i) || 0),
    streak,
    goal: goal?.g || 7200,
    rank: (await ranking(env)).findIndex((r) => r.id === id) + 1,
  };
}
let cache = { until: 0 };
export function boards(env) {
  if (Date.now() > cache.until) {
    cache = { until: Date.now() + 30000, data: loadBoards(env) };
    cache.data.catch(() => {
      cache.until = 0;
    });
  }
  return cache.data;
}
async function loadBoards(env) {
  const top = async (from) =>
    (
      await env.DB.prepare(
        "SELECT u.username name,SUM(s.duration_seconds) total FROM study_sessions s JOIN users u ON u.id=s.user_id WHERE u.account_status='active' AND s.ended_at>=? GROUP BY s.user_id ORDER BY total DESC,MAX(s.ended_at) LIMIT 10",
      )
        .bind(from)
        .all()
    ).results;
  const [day, month, all] = await Promise.all([
    top(dayOf(Date.now()) * DAY - TZ),
    top(monthStart()),
    top(0),
  ]);
  return { day, month, all };
}
