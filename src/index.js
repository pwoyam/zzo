import { DurableObject } from 'cloudflare:workers';
import { boards, stats, assignVip, vipOf } from './stats.js';
import { admin } from './admin.js';
import { createRateLimiter, clientIp, RATE_RULES } from './rate-limit.js';
import { getSettings } from './settings.js';
import { elapsedMs, seatAllowed, nextSession, sessionRecord } from './session.js';

const json = (d, status = 200, h = {}) => Response.json(d, { status, headers: h });
const cookie = (r) => (r.headers.get('Cookie') || '').match(/(?:^|; )zzo=([\w-]+)/)?.[1];
// Only mark the auth cookie Secure when served over HTTPS so http://localhost:8787 works.
const secureAttr = (protocol) => (protocol === 'https:' ? '; Secure' : '');
const limiter = createRateLimiter();
const limited = (key, rule) => {
  const r = limiter.hit(key, rule.limit, rule.windowMs);
  return r.ok
    ? null
    : json({ error: 'rate_limited', retryAfter: r.retryAfter }, 429, {
        'Retry-After': String(r.retryAfter),
        'Cache-Control': 'no-store',
      });
};
const WRITE_PATHS = new Set(['/api/profile', '/api/goal', '/api/deactivate']);

const userOf = (r, env) =>
  env.DB.prepare(
    "SELECT u.id,u.username,u.email,p.avatar,p.country FROM auth_sessions s JOIN users u ON u.id=s.user_id LEFT JOIN profiles p ON p.user_id=u.id WHERE s.token=? AND s.expires_at>? AND u.account_status='active'",
  )
    .bind(cookie(r) || '', Date.now())
    .first();

export default {
  async scheduled(e, env) {
    const top = await assignVip(env);
    await env.ROOM.get(env.ROOM.idFromName('main')).setVip(top);
  },
  async fetch(req, env) {
    const url = new URL(req.url);
    if (
      (req.method === 'POST' || url.pathname === '/api/ws') &&
      req.headers.get('Origin') !== url.origin
    )
      return json({ error: 'origin' }, 403);
    const guestOk = env.ALLOW_GUEST === 'true' || ['localhost', '127.0.0.1'].includes(url.hostname);
    if (url.pathname === '/api/config') {
      const s = await getSettings(env);
      return json({
        clientId: env.GOOGLE_CLIENT_ID,
        guest: guestOk,
        activeDesks: s.activeDesks,
        maxCapacity: s.maxCapacity,
        announcement: s.announcement,
      });
    }
    if (url.pathname === '/api/guest' && req.method === 'POST') {
      const rl = limited('auth:' + clientIp(req), RATE_RULES.auth);
      if (rl) return rl;
      if (!guestOk) return json({ error: 'forbidden' }, 403);
      const id = crypto.randomUUID(),
        t = crypto.randomUUID(),
        now = Date.now();
      await env.DB.batch([
        env.DB.prepare('INSERT INTO users(id,google_sub,username,created_at) VALUES(?,?,?,?)').bind(
          id,
          'guest:' + id,
          'Guest-' + id.slice(0, 4),
          now,
        ),
        env.DB.prepare('INSERT INTO auth_sessions VALUES(?,?,?)').bind(t, id, now + 864e5),
      ]);
      return json({ ok: true }, 200, {
        'Set-Cookie': `zzo=${t}; Path=/; HttpOnly${secureAttr(url.protocol)}; SameSite=Lax; Max-Age=86400`,
      });
    }
    if (url.pathname === '/api/login' && req.method === 'POST') {
      const rl = limited('auth:' + clientIp(req), RATE_RULES.auth);
      if (rl) return rl;
      let credential;
      try {
        credential = (await req.json()).credential;
      } catch {
        return json({ error: 'body' }, 400);
      }
      if (!credential) return json({ error: 'token' }, 401);
      const r = await fetch(
        'https://oauth2.googleapis.com/tokeninfo?id_token=' + encodeURIComponent(credential),
      );
      const p = r.ok && (await r.json());
      if (
        !p ||
        String(p.email_verified) !== 'true' ||
        p.aud !== env.GOOGLE_CLIENT_ID ||
        !['accounts.google.com', 'https://accounts.google.com'].includes(p.iss)
      )
        return json({ error: 'token' }, 401);
      await env.DB.prepare(
        'INSERT OR IGNORE INTO users(id,google_sub,email,username,created_at) VALUES(?,?,?,?,?)',
      )
        .bind(
          crypto.randomUUID(),
          p.sub,
          p.email,
          (p.given_name || 'Student').slice(0, 24),
          Date.now(),
        )
        .run();
      const u = await env.DB.prepare('SELECT id,account_status FROM users WHERE google_sub=?')
        .bind(p.sub)
        .first();
      if (u.account_status !== 'active') return json({ error: 'inactive' }, 403);
      if (p.picture)
        await env.DB.prepare('INSERT OR REPLACE INTO user_pictures VALUES(?,?)')
          .bind(u.id, p.picture)
          .run();
      const t = crypto.randomUUID();
      await env.DB.prepare('INSERT INTO auth_sessions VALUES(?,?,?)')
        .bind(t, u.id, Date.now() + 7 * 864e5)
        .run();
      return json({ ok: true }, 200, {
        'Set-Cookie': `zzo=${t}; Path=/; HttpOnly${secureAttr(url.protocol)}; SameSite=Lax; Max-Age=604800`,
      });
    }
    const user = await userOf(req, env);
    if (!user) return json({ error: 'auth' }, 401);
    const isAdmin = user.email === env.ADMIN_EMAIL;
    if (url.pathname.startsWith('/api/admin/')) {
      if (!isAdmin) return json({ error: 'forbidden' }, 403);
      const rl = limited('admin:' + user.id, RATE_RULES.admin);
      if (rl) return rl;
      return admin(req, env, user, url);
    }
    if (WRITE_PATHS.has(url.pathname) && req.method === 'POST') {
      const rl = limited('write:' + user.id, RATE_RULES.write);
      if (rl) return rl;
    }
    if (url.pathname === '/api/profile' && req.method === 'POST') {
      let body;
      try {
        body = await req.json();
      } catch {
        return json({ error: 'body' }, 400);
      }
      const { avatar, country } = body;
      if (!['male', 'female'].includes(avatar)) return json({ error: 'avatar' }, 400);
      await env.DB.prepare('INSERT OR REPLACE INTO profiles VALUES(?,?,?)')
        .bind(user.id, avatar, String(country || '').slice(0, 56))
        .run();
      return json({ ok: true });
    }
    if (url.pathname === '/api/deactivate' && req.method === 'POST') {
      await env.DB.batch([
        env.DB.prepare("UPDATE users SET account_status='deactivated' WHERE id=?").bind(user.id),
        env.DB.prepare('DELETE FROM auth_sessions WHERE user_id=?').bind(user.id),
      ]);
      await env.ROOM.get(env.ROOM.idFromName('main')).kick(user.id);
      return json({ ok: true });
    }
    if (url.pathname === '/api/me') {
      const s = await env.DB.prepare(
        'SELECT COALESCE(SUM(duration_seconds),0) total FROM study_sessions WHERE user_id=?',
      )
        .bind(user.id)
        .first();
      const pic = await env.DB.prepare('SELECT url FROM user_pictures WHERE user_id=?')
        .bind(user.id)
        .first();
      return json({ ...user, total: s.total, picture: pic?.url });
    }
    if (url.pathname === '/api/leaderboard') return json(await boards(env));
    if (url.pathname === '/api/stats') return json(await stats(env, user.id));
    if (url.pathname === '/api/goal' && req.method === 'POST') {
      let hours;
      try {
        hours = (await req.json()).hours;
      } catch {
        return json({ error: 'body' }, 400);
      }
      if (!(hours > 0 && hours <= 24)) return json({ error: 'goal' }, 400);
      await env.DB.prepare('INSERT OR REPLACE INTO user_goals VALUES(?,?)')
        .bind(user.id, Math.round(hours * 3600))
        .run();
      return json({ ok: true });
    }
    if (url.pathname === '/api/ws' && req.headers.get('Upgrade') === 'websocket') {
      const h = new Headers(req.headers);
      h.set('x-uid', user.id);
      h.set('x-av', user.avatar || 'male');
      h.set('x-admin', isAdmin ? '1' : '');
      h.set('x-vip', await vipOf(env, user.id));
      h.set('x-name', encodeURIComponent(user.username));
      return env.ROOM.get(env.ROOM.idFromName('main')).fetch(new Request(req, { headers: h }));
    }
    return json({ error: 'not found' }, 404);
  },
};

export class Room extends DurableObject {
  // Pull library_settings from D1 into DO storage when they changed.
  async syncConfig() {
    const s = await getSettings(this.env);
    const prev = await this.ctx.storage.get('cfg');
    if (
      !prev ||
      prev.activeDesks !== s.activeDesks ||
      prev.maxCapacity !== s.maxCapacity ||
      (prev.announcement || '') !== s.announcement
    ) {
      await this.ctx.storage.put('cfg', {
        activeDesks: s.activeDesks,
        maxCapacity: s.maxCapacity,
        announcement: s.announcement,
      });
    }
    return s;
  }
  async fetch(req) {
    const id = req.headers.get('x-uid'),
      name = decodeURIComponent(req.headers.get('x-name'));
    const [client, server] = Object.values(new WebSocketPair());
    for (const old of this.ctx.getWebSockets(id)) old.close(4000, 'replaced');
    this.ctx.acceptWebSocket(server, [id]);
    server.serializeAttachment({
      id,
      name,
      av: req.headers.get('x-av'),
      admin: !!req.headers.get('x-admin'),
      vip: +req.headers.get('x-vip'),
      x: 0,
      z: 12,
      r: 0,
    });
    await this.ctx.blockConcurrencyWhile(async () => {
      await this.syncConfig().catch(() => {});
      const u = await this.ctx.storage.get('u:' + id);
      if (u?.lost) {
        if (Date.now() - u.lost > 12e4) await this.finish(id, u);
        else {
          await this.log(id, u, 'USER_RECONNECTED');
          delete u.lost;
          if (u.st === 'studying') u.since = Date.now();
          await this.ctx.storage.put('u:' + id, u);
        }
      }
      await this.broadcast();
    });
    return new Response(null, { status: 101, webSocket: client });
  }
  async webSocketMessage(ws, raw) {
    if (raw.length > 200) return;
    let m;
    try {
      m = JSON.parse(raw);
    } catch {
      return;
    }
    const a = ws.deserializeAttachment(),
      now = Date.now();
    if (m.t === 'pos') {
      if (![m.x, m.z, m.r].every(Number.isFinite) || now - (a.last || 0) < 100) return;
      Object.assign(a, { x: m.x, z: m.z, r: m.r, last: now });
      ws.serializeAttachment(a);
      for (const o of this.ctx.getWebSockets())
        if (o !== ws) this.send(o, { t: 'pos', id: a.id, x: a.x, z: a.z, r: a.r });
      return;
    }
    if (m.t !== 'react') {
      if (now - (a.cmd || 0) < 200) return;
      a.cmd = now;
      ws.serializeAttachment(a);
    }
    if (m.t === 'react') {
      if (![0, 1, 2].includes(m.e) || now - (a.react || 0) < 3000) return;
      a.react = now;
      ws.serializeAttachment(a);
      for (const o of this.ctx.getWebSockets()) this.send(o, { t: 'react', id: a.id, e: m.e });
      return;
    }
    await this.ctx.blockConcurrencyWhile(async () => {
      const key = 'u:' + a.id;
      let u = await this.ctx.storage.get(key);
      if (m.t === 'sit' && !u) {
        const all = await this.ctx.storage.list({ prefix: 'u:' });
        const cfg = (await this.ctx.storage.get('cfg')) || {
          activeDesks: 100,
          maxCapacity: 300,
          announcement: '',
        };
        const allowed = seatAllowed(m.seat, {
          isAdmin: a.admin,
          vip: a.vip,
          off: (await this.ctx.storage.get('off')) || [],
          activeDesks: cfg.activeDesks ?? 100,
          maxCapacity: cfg.maxCapacity ?? 300,
          seated: all.size,
          taken: [...all.values()].map((x) => x.seat),
        });
        if (!allowed) return;
        u = { seat: m.seat, st: 'sitting', acc: 0, since: 0 };
      } else if (!u) return;
      else if (m.t === 'stop' && u.sid) {
        await this.save(a.id, u, now);
        u = { seat: u.seat, st: 'sitting', acc: 0, since: 0 };
      } else if (m.t === 'stand') {
        // "stand" ends any session cleanly (studying, paused, or just sitting).
        await this.finish(a.id, u);
        await this.broadcast();
        return;
      } else {
        const nx = nextSession(u, m.t, now, crypto.randomUUID());
        if (!nx) return;
        u = nx.u;
        if (nx.event) await this.log(a.id, u, nx.event);
      }
      await this.ctx.storage.put(key, u);
      await this.broadcast();
    });
  }
  async webSocketClose(ws) {
    const { id } = ws.deserializeAttachment();
    if (this.ctx.getWebSockets(id).some((o) => o !== ws && o.readyState === 1)) return;
    await this.ctx.blockConcurrencyWhile(async () => {
      const u = await this.ctx.storage.get('u:' + id),
        now = Date.now();
      if (u && !u.lost) {
        u.acc = elapsedMs(u, now);
        u.since = 0;
        u.lost = now;
        await this.ctx.storage.put('u:' + id, u);
        await this.log(id, u, 'USER_DISCONNECTED');
        if (!(await this.ctx.storage.getAlarm())) await this.ctx.storage.setAlarm(now + 12e4);
      }
      await this.broadcast(ws);
    });
  }
  webSocketError(ws) {
    return this.webSocketClose(ws);
  }
  async alarm() {
    let next = 0;
    for (const [k, u] of await this.ctx.storage.list({ prefix: 'u:' })) {
      if (!u.lost) continue;
      if (Date.now() - u.lost >= 12e4) await this.finish(k.slice(2), u);
      else next = Math.min(next || Infinity, u.lost + 12e4);
    }
    if (next) await this.ctx.storage.setAlarm(next);
    await this.broadcast();
  }
  async log(id, u, type) {
    if (u.sid)
      await this.env.DB.prepare(
        'INSERT INTO study_session_events(session_id,user_id,event_type,server_timestamp) VALUES(?,?,?,?)',
      )
        .bind(u.sid, id, type, Date.now())
        .run();
  }
  async save(id, u, now) {
    await this.log(id, u, u.lost ? 'SESSION_AUTO_STOPPED' : 'SESSION_STOPPED');
    const r = sessionRecord(u, id, now);
    if (r)
      await this.env.DB.prepare('INSERT OR IGNORE INTO study_sessions VALUES(?,?,?,?,?,?)')
        .bind(r.id, r.user_id, r.seat, r.started_at, r.ended_at, r.duration_seconds)
        .run();
    this._progress = null; // saved seconds changed → refresh the desk progress cache
  }
  // Study seconds per user (today + all-time), cached briefly for desk lamp/book visuals.
  async progress(now = Date.now()) {
    if (this._progress && now - this._progress.at < 30000) return this._progress.map;
    const map = new Map();
    try {
      const from = Math.floor((now + 12600000) / 86400000) * 86400000 - 12600000;
      const rows =
        (
          await this.env.DB.prepare(
            'SELECT user_id id,SUM(CASE WHEN ended_at>=? THEN duration_seconds ELSE 0 END) today,SUM(duration_seconds) total FROM study_sessions GROUP BY user_id',
          )
            .bind(from)
            .all()
        ).results || [];
      for (const r of rows) map.set(r.id, { today: r.today || 0, total: r.total || 0 });
    } catch {}
    this._progress = { at: now, map };
    return map;
  }
  async finish(id, u) {
    await this.save(id, u, Date.now());
    await this.ctx.storage.delete('u:' + id);
  }
  async kick(id) {
    await this.ctx.blockConcurrencyWhile(async () => {
      const u = await this.ctx.storage.get('u:' + id);
      if (u) await this.finish(id, u);
    });
    for (const w of this.ctx.getWebSockets(id)) w.close(4000, 'removed');
    await this.broadcast();
  }
  async setDesk(d, off) {
    const s = new Set((await this.ctx.storage.get('off')) || []);
    off ? s.add(d) : s.delete(d);
    await this.ctx.storage.put('off', [...s]);
    await this.broadcast();
  }
  async setConfig(cfg) {
    await this.ctx.storage.put('cfg', {
      activeDesks: cfg.activeDesks,
      maxCapacity: cfg.maxCapacity,
      announcement: cfg.announcement || '',
    });
    await this.broadcast();
  }
  async health() {
    const cfg = (await this.ctx.storage.get('cfg')) || {
      activeDesks: 100,
      maxCapacity: 300,
      announcement: '',
    };
    return {
      connections: this.ctx.getWebSockets().length,
      seated: (await this.ctx.storage.list({ prefix: 'u:' })).size,
      disabledDesks: (await this.ctx.storage.get('off')) || [],
      activeDesks: cfg.activeDesks ?? 100,
      maxCapacity: cfg.maxCapacity ?? 300,
      announcement: cfg.announcement || '',
    };
  }
  async setVip(top) {
    for (const w of this.ctx.getWebSockets()) {
      const a = w.deserializeAttachment();
      a.vip = top.indexOf(a.id) + 1;
      w.serializeAttachment(a);
    }
    await this.broadcast();
  }
  send(ws, d) {
    try {
      ws.send(JSON.stringify(d));
    } catch {}
  }
  async broadcast(skip) {
    const all = await this.ctx.storage.list({ prefix: 'u:' }),
      now = Date.now(),
      progress = await this.progress(now);
    const socks = this.ctx.getWebSockets().filter((w) => w !== skip && w.readyState === 1);
    const users = socks.map((w) => {
      const a = w.deserializeAttachment(),
        u = all.get('u:' + a.id),
        p = progress.get(a.id);
      return {
        id: a.id,
        name: a.name,
        vip: a.vip,
        av: a.av,
        admin: a.admin,
        x: a.x,
        z: a.z,
        r: a.r,
        seat: u?.seat,
        st: u?.st,
        ms: u ? elapsedMs(u, now) : 0,
        today: p?.today || 0,
        total: p?.total || 0,
      };
    });
    const taken = [...all.values()].map((u) => u.seat),
      off = (await this.ctx.storage.get('off')) || [],
      cfg = (await this.ctx.storage.get('cfg')) || {
        activeDesks: 100,
        maxCapacity: 300,
        announcement: '',
      };
    for (const w of socks)
      this.send(w, {
        t: 'state',
        me: w.deserializeAttachment().id,
        users,
        taken,
        off,
        activeDesks: cfg.activeDesks ?? 100,
        maxCapacity: cfg.maxCapacity ?? 300,
        announcement: cfg.announcement || '',
      });
  }
}
