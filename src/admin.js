import { ranking, dayOf } from './stats.js';
export async function admin(req, env, user, url) {
  const json = (d, s = 200) => Response.json(d, { status: s }),
    q = (sql, ...a) => env.DB.prepare(sql).bind(...a);
  if (url.pathname === '/api/admin/users')
    return json(
      (
        await q(
          'SELECT id,username,email,account_status FROM users WHERE username LIKE ?1 OR email LIKE ?1 LIMIT 50',
          '%' + (url.searchParams.get('q') || '').slice(0, 40) + '%',
        ).all()
      ).results,
    );
  if (url.pathname === '/api/admin/sessions')
    return json(
      (
        await q(
          'SELECT started_at,ended_at,duration_seconds FROM study_sessions WHERE user_id=? ORDER BY ended_at DESC LIMIT 20',
          url.searchParams.get('id'),
        ).all()
      ).results,
    );
  if (url.pathname === '/api/admin/audit')
    return json(
      (await q('SELECT * FROM admin_audit_logs ORDER BY id DESC LIMIT 50').all()).results,
    );
  if (url.pathname === '/api/admin/status' && req.method === 'POST') {
    const { id, status } = await req.json();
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
  if (url.pathname === '/api/admin/health') return json(await room.health());
  if (url.pathname === '/api/admin/board')
    return json({
      ranking: (await ranking(env)).slice(0, 20),
      vip: (
        await q(
          'SELECT seat_number,user_id FROM vip_seat_assignments WHERE day=?',
          dayOf(Date.now()),
        ).all()
      ).results,
    });
  if (url.pathname === '/api/admin/desk' && req.method === 'POST') {
    const { desk, off } = await req.json();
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
