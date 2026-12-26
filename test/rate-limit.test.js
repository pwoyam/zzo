import test from 'node:test';
import assert from 'node:assert';
import { createRateLimiter, clientIp, RATE_RULES } from '../src/rate-limit.js';

test('allows up to the limit then blocks with Retry-After', () => {
  let now = 1000;
  const rl = createRateLimiter({ now: () => now });
  for (let i = 0; i < 3; i++) {
    const r = rl.hit('k', 3, 10000);
    assert.equal(r.ok, true);
    assert.equal(r.remaining, 3 - i - 1);
  }
  const blocked = rl.hit('k', 3, 10000);
  assert.equal(blocked.ok, false);
  assert.equal(blocked.retryAfter, 10);
  now = 5000;
  const b2 = rl.hit('k', 3, 10000);
  assert.equal(b2.ok, false);
  assert.equal(b2.retryAfter, 6);
  now = 11000; // window elapsed → fresh bucket
  const fresh = rl.hit('k', 3, 10000);
  assert.equal(fresh.ok, true);
  assert.equal(fresh.retryAfter, 0);
});

test('buckets are isolated per key', () => {
  const rl = createRateLimiter({ now: () => 0 });
  assert.equal(rl.hit('a', 1, 1000).ok, true);
  assert.equal(rl.hit('a', 1, 1000).ok, false);
  assert.equal(rl.hit('b', 1, 1000).ok, true);
  assert.equal(rl.size, 2);
  rl.reset();
  assert.equal(rl.size, 0);
});

test('oldest keys are evicted past maxKeys', () => {
  const rl = createRateLimiter({ now: () => 0, maxKeys: 3 });
  rl.hit('a', 5, 1000);
  rl.hit('b', 5, 1000);
  rl.hit('c', 5, 1000);
  rl.hit('d', 5, 1000);
  assert.equal(rl.size, 3);
  // 'a' was evicted, so it starts a fresh bucket; existing keys keep counting
  assert.equal(rl.hit('a', 1, 1000).ok, true);
  assert.equal(rl.hit('d', 5, 1000).remaining, 3);
});

test('clock going backwards resets the window instead of blocking forever', () => {
  let now = 10000;
  const rl = createRateLimiter({ now: () => now });
  assert.equal(rl.hit('k', 1, 60000).ok, true);
  now = 5000;
  assert.equal(rl.hit('k', 1, 60000).ok, true);
});

test('clientIp prefers CF-Connecting-IP then X-Forwarded-For', () => {
  const req = (h) => ({ headers: new Headers(h) });
  assert.equal(clientIp(req({ 'CF-Connecting-IP': ' 1.2.3.4 ' })), '1.2.3.4');
  assert.equal(
    clientIp(req({ 'CF-Connecting-IP': '1.2.3.4', 'X-Forwarded-For': '9.9.9.9, 8.8.8.8' })),
    '1.2.3.4',
  );
  assert.equal(clientIp(req({ 'X-Forwarded-For': '9.9.9.9, 8.8.8.8' })), '9.9.9.9');
  assert.equal(clientIp(req({})), 'local');
});

test('rule table is sane', () => {
  for (const rule of Object.values(RATE_RULES)) {
    assert.ok(Number.isInteger(rule.limit) && rule.limit > 0);
    assert.ok(Number.isInteger(rule.windowMs) && rule.windowMs >= 1000);
  }
  assert.ok(RATE_RULES.auth.limit <= RATE_RULES.write.limit);
  assert.ok(RATE_RULES.write.limit <= RATE_RULES.admin.limit);
});
