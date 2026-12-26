import { dayOf, monthStart } from './stats.js';
import { getSettings, saveSettings, validateSettings } from './settings.js';

export async function admin(req, env, user, url) {
  const json = (d, s = 200) => Response.json(d, { status: s }),
    q = (sql, ...a) => env.DB.prepare(sql).bind(...a),
    path = url.pathname;
  if (path === '/api/admin/users')
    return json(
      (
        await q(
          'SELECT id,username,email,account_status FROM users WHERE username LIKE ?1 OR email LIKE ?1 LIMIT 50',
          '%' + (url.searchParams.get('q') || '').slice(0, 40) + '%',
        ).all()
      ).results,
    );
  if (path === '/api/admin/sessions')
    return json(
      (
        await q(
          'SELECT started_at,ended_at,duration_seconds FROM study_sessions WHERE user_id=? ORDER BY ended_at DESC LIMIT 20',
          url.searchParams.get('id'),
        ).all()
      ).results,
    );
  if (path === '/api/admin/audit')
    return json(
      (await q('SELECT * FROM admin_audit_logs ORDER BY id DESC LIMIT 50').all()).results,
    );
  if (path === '/api/admin/logs') {
    const n = Math.min(200, Math.max(1, parseInt(url.searchParams.get('limit') || '60', 10) || 60));
    const [events, audits, users, sessions, allEvents] = await Promise.all([
      q(
        'SELECT e.id,e.session_id,e.user_id,u.username,e.event_type,e.server_timestamp FROM study_session_events e LEFT JOIN users u ON u.id=e.user_id ORDER BY e.id DESC LIMIT ?',
        n,
      ).all(),
      q(
        'SELECT a.id,a.admin_user_id,u.username AS admin_username,a.action,a.target_user_id,t.username AS target_username,a.created_at FROM admin_audit_logs a LEFT JOIN users u ON u.id=a.admin_user_id LEFT JOIN users t ON t.id=a.target_user_id ORDER BY a.id DESC LIMIT ?',
        n,
      ).all(),
      q('SELECT COUNT(*) AS c FROM users').first(),
      q('SELECT COUNT(*) AS c, COALESCE(SUM(duration_seconds),0) AS sec FROM study_sessions').first(),
      q('SELECT COUNT(*) AS c FROM study_session_events').first(),
    ]);
    return json({
      events: events.results,
      audits: audits.results,
      summary: {
        users: users?.c || 0,
        sessions: sessions?.c || 0,
        seconds: sessions?.sec || 0,
        events: allEvents?.c || 0,
      },
    });
  }
  if (path === '/api/admin/settings') {
    if (req.method === 'POST') {
      let body;
      try {
        body = await req.json();
      } catch {
        return json({ error: 'body' }, 400);
      }
      const v = validateSettings(body);
      if (!v.ok) return json({ error: v.error }, 400);
      await saveSettings(env, v.value);
      await env.ROOM.get(env.ROOM.idFromName('main')).setConfig(v.value);
      await q(
        'INSERT INTO admin_audit_logs(admin_user_id,action,created_at) VALUES(?,?,?)',
        user.id,
        `settings desks=${v.value.activeDesks} cap=${v.value.maxCapacity}`,
        Date.now(),
      ).run();
      return json({ ok: true, settings: v.value });
    }
    return json(await getSettings(env));
  }
  if (path === '/api/admin/status' && req.method === 'POST') {
    let body;
    try {
      body = await req.json();
    } catch {
      return json({ error: 'body' }, 400);
    }
    const { id, status } = body;
    if (!['active', 'suspended'].includes(status) || id === user.id)
      return json({ error: 'bad' }, 400);
    await env.DB.batch([
      q('UPDATE users SET account_status=? WHERE id=?', status, id),
      q(
        'INSERT INTO admin_audit_logs(admin_user_id,action,target_user_id,created_at) VALUES(?,?,?,?)',
        user.id,
        status,
        id,
        Date.now(),
      ),
      ...(status === 'active' ? [] : [q('DELETE FROM auth_sessions WHERE user_id=?', id)]),
    ]);
    if (status !== 'active') await env.ROOM.get(env.ROOM.idFromName('main')).kick(id);
    return json({ ok: true });
  }
  const room = env.ROOM.get(env.ROOM.idFromName('main'));
  if (path === '/api/admin/health') return json(await room.health());
  if (path === '/api/admin/board') {
    const [rank, vip] = await Promise.all([
      q(
        "SELECT s.user_id AS id,u.username,SUM(s.duration_seconds) AS total,MAX(s.ended_at) AS reached FROM study_sessions s JOIN users u ON u.id=s.user_id WHERE u.account_status='active' AND s.ended_at>=? GROUP BY s.user_id ORDER BY total DESC,reached ASC,s.user_id LIMIT 20",
        monthStart(),
      ).all(),
      q(
        'SELECT v.seat_number,v.user_id,u.username FROM vip_seat_assignments v LEFT JOIN users u ON u.id=v.user_id WHERE v.day=? ORDER BY v.seat_number',
        dayOf(Date.now()),
      ).all(),
    ]);
    return json({ ranking: rank.results, vip: vip.results });
  }
  if (path === '/api/admin/desk' && req.method === 'POST') {
    let body;
    try {
      body = await req.json();
    } catch {
      return json({ error: 'body' }, 400);
    }
    const { desk, off } = body;
    if (!Number.isInteger(desk) || desk < 0 || desk > 99) return json({ error: 'desk' }, 400);
    await room.setDesk(desk, !!off);
    await q(
      'INSERT INTO admin_audit_logs(admin_user_id,action,created_at) VALUES(?,?,?)',
      user.id,
      (off ? 'disable' : 'enable') + ' desk ' + desk,
      Date.now(),
    ).run();
    return json({ ok: true });
  }
  return json({ error: 'not found' }, 404);
}
