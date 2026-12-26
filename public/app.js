import * as THREE from 'three';
import { initMenus } from './menus.js';
import {
  scene,
  cam,
  gl,
  sun,
  mat,
  cube,
  box,
  seats,
  details,
  side,
  legs,
  chairParts,
  groundY,
  free,
} from './scene.js';
const T = {
  fa: {
    enter: 'ورود به کتابخانه',
    sit: 'نشستن',
    start: 'شروع مطالعه',
    pause: 'توقف موقت',
    stop: 'پایان مطالعه',
    stand: 'بلند شدن',
    total: 'مجموع مطالعه',
    off: 'در حال اتصال دوباره…',
    wave: '👋',
    clap: '👏',
    cheer: '💪',
    stats: 'آمار من',
    rank: 'رتبه‌ی ماه',
    streak: 'روزهای پیاپی',
    goal: 'هدف روزانه (ساعت)',
    today: 'امروز',
    close: 'بستن',
    male: 'آواتار مرد',
    female: 'آواتار زن',
    country: 'کشور',
    off2: 'غیرفعال‌سازی حساب',
    sure: 'برای تأیید دوباره بزنید',
    admin: 'مدیریت',
  },
  en: {
    enter: 'Enter the Library',
    sit: 'Sit',
    start: 'Start studying',
    pause: 'Pause',
    stop: 'Stop',
    stand: 'Stand up',
    total: 'Total study',
    off: 'Reconnecting…',
    wave: '👋',
    clap: '👏',
    cheer: '💪',
    stats: 'My stats',
    rank: 'Monthly rank',
    streak: 'Day streak',
    goal: 'Daily goal (hours)',
    today: 'Today',
    close: 'Close',
    male: 'Male avatar',
    female: 'Female avatar',
    country: 'Country',
    off2: 'Deactivate account',
    sure: 'Tap again to confirm',
    admin: 'Admin',
  },
};
let lang = localStorage.lang || 'fa',
  me,
  state = { users: [], taken: [] },
  at = 0,
  ws,
  total = 0,
  near,
  shown = '';
const $ = (id) => document.getElementById(id),
  t = (k) => T[lang][k];
const fmt = (ms) => new Date(Math.max(0, ms)).toISOString().slice(11, 19);
function setLang() {
  document.documentElement.lang = lang;
  document.documentElement.dir = lang === 'fa' ? 'rtl' : 'ltr';
  $('lang').textContent = lang === 'fa' ? 'English' : 'فارسی';
  $('cta').textContent = t('enter');
  shown = '';
}
$('lang').onclick = () => {
  lang = lang === 'fa' ? 'en' : 'fa';
  localStorage.lang = lang;
  setLang();
};
setLang();

const people = new Map();
let gltf = null;
(async () => {
  const man = await fetch('/models/manifest.json')
    .then((r) => r.json())
    .catch(() => ({}));
  if (!man.chair && !man.person) return;
  const base = 'https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/',
    { GLTFLoader } = await import(base + 'loaders/GLTFLoader.js'),
    loader = new GLTFLoader();
  if (man.chair) {
    const g = await loader.loadAsync('/models/' + man.chair),
      list = seats.filter((s) => !s.y),
      at_ = new THREE.Matrix4(),
      q = new THREE.Quaternion(),
      one = new THREE.Vector3(1, 1, 1),
      up = new THREE.Vector3(0, 1, 0);
    g.scene.updateMatrixWorld();
    g.scene.traverse((o) => {
      if (!o.isMesh) return;
      const im = new THREE.InstancedMesh(o.geometry, o.material, list.length);
      list.forEach((s, i) =>
        im.setMatrixAt(
          i,
          at_
            .compose(new THREE.Vector3(s.x, 0, s.z), q.setFromAxisAngle(up, s.r), one)
            .multiply(o.matrixWorld),
        ),
      );
      scene.add(im);
    });
    chairParts.forEach((m) => (m.visible = false));
    gl.shadowMap.needsUpdate = true;
  }
  if (man.person) {
    const { clone } = await import(base + 'utils/SkeletonUtils.js'),
      g = await loader.loadAsync('/models/' + man.person);
    gltf = { scene: g.scene, animations: g.animations, clone };
    for (const p of people.values()) drop(p);
    people.clear();
    refresh();
  }
})().catch((e) => console.warn('models', e));
const bc = document.createElement('canvas');
bc.width = 1024;
bc.height = 576;
const bt = new THREE.CanvasTexture(bc);
bt.colorSpace = THREE.SRGBColorSpace;
let boards = { day: [], month: [], all: [] };
{
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(8, 4.5),
    new THREE.MeshBasicMaterial({ map: bt }),
  );
  m.position.set(-8.5, 3.9, -24.8);
  scene.add(m);
  const rear = m.clone();
  rear.position.z = -24.92;
  rear.rotation.y = Math.PI;
  scene.add(rear);
  for (const a of [-3.8, 3.8]) box(-8.5 + a, 1.7, -24.85, 0.12, 1.4, 0.12, '#c29a4b');
}
const titles = () =>
  lang === 'fa'
    ? { day: 'امروز', month: 'این ماه', all: 'کل' }
    : { day: 'Today', month: 'This month', all: 'All time' };
function drawBoard() {
  const x = bc.getContext('2d'),
    T_ = titles();
  x.fillStyle = '#14261f';
  x.fillRect(0, 0, 1024, 576);
  x.strokeStyle = '#c29a4b';
  x.lineWidth = 12;
  x.strokeRect(6, 6, 1012, 564);
  x.textAlign = 'center';
  ['day', 'month', 'all'].forEach((k, c) => {
    const cx = (lang === 'fa' ? 2 - c : c) * 336 + 176;
    x.fillStyle = '#e8c374';
    x.font = 'bold 40px Vazirmatn,Tahoma';
    x.fillText(T_[k], cx, 66);
    x.fillStyle = '#f6f1e6';
    x.font = '24px Vazirmatn,Tahoma';
    boards[k].forEach((r, i) => {
      x.fillText(`${i + 1}. ${r.name.slice(0, 12)}`, cx - 50, 124 + i * 45, 190);
      x.fillText(dur(r.total), cx + 100, 124 + i * 45);
    });
  });
  bt.needsUpdate = true;
}
const dur = (s) => `${Math.floor(s / 3600)}:${String(Math.floor(s / 60) % 60).padStart(2, '0')}`;
async function loadBoards() {
  const r = await fetch('/api/leaderboard');
  if (r.ok) {
    boards = await r.json();
    drawBoard();
  }
}
setInterval(() => {
  if (!document.hidden) loadBoards();
}, 60000);
const G = {
  torso: new THREE.CapsuleGeometry(0.2, 0.35, 4, 12),
  skirt: new THREE.CylinderGeometry(0.18, 0.32, 0.4, 14),
  limb: new THREE.CapsuleGeometry(0.07, 0.3, 3, 8),
  ball: new THREE.SphereGeometry(0.19, 20, 16),
  hair: new THREE.SphereGeometry(0.205, 20, 16, 0, 7, 0, 1.7),
};
const M = {};
for (const [k, c] of Object.entries({
  skin: '#e0ac88',
  hair: '#3b2a20',
  male: '#355c7d',
  female: '#8e4a63',
  leg: '#2f3440',
  page: '#f7f1e1',
}))
  M[k] = mat(c);
function part(parent, geo, m, x, y, z) {
  const o = new THREE.Mesh(geo, M[m]);
  o.position.set(x, y, z);
  parent.add(o);
  return o;
}
function joint(parent, x, y, z) {
  const j = new THREE.Group();
  j.position.set(x, y, z);
  parent.add(j);
  return j;
}
function person(av) {
  const g = new THREE.Group(),
    hips = joint(g, 0, 0.85, 0),
    f = av === 'female';
  part(hips, G.torso, f ? 'female' : 'male', 0, 0.32, 0);
  if (f) part(hips, G.skirt, 'female', 0, 0.04, 0);
  const head = joint(hips, 0, 0.82, 0);
  part(head, G.ball, 'skin', 0, 0, 0);
  part(head, G.hair, 'hair', 0, 0.02, 0.02).rotation.x = 0.35;
  if (f) part(head, G.ball, 'hair', 0, -0.08, 0.13).scale.set(0.9, 1.2, 0.6);
  const limb = (x, y, m1, m2) => {
    const a = joint(hips, x, y, 0);
    part(a, G.limb, m1, 0, -0.19, 0);
    const b = joint(a, 0, -0.38, 0);
    part(b, G.limb, m2, 0, -0.19, 0);
    return [a, b];
  };
  const arms = [
      limb(-0.28, 0.55, f ? 'female' : 'male', 'skin'),
      limb(0.28, 0.55, f ? 'female' : 'male', 'skin'),
    ],
    legs = [limb(-0.11, 0, 'leg', 'leg'), limb(0.11, 0, 'leg', 'leg')];
  const book = part(hips, cube, 'page', 0, 0.27, -0.5);
  book.scale.set(0.42, 0.02, 0.3);
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 96;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c) }));
  s.position.y = 2.2;
  s.scale.set(1.6, 0.6, 1);
  g.add(s);
  scene.add(g);
  const p = { g, c, s, hips, head, arms, legs, book, w: 0, seed: Math.random() * 9 };
  if (gltf) {
    const m = gltf.clone(gltf.scene);
    m.rotation.y = Math.PI;
    g.add(m);
    hips.visible = false;
    p.mixer = new THREE.AnimationMixer(m);
    p.acts = {};
    for (const n of ['idle', 'walk', 'sit']) {
      const cl = gltf.animations.find((a) => a.name.toLowerCase().includes(n));
      if (cl) p.acts[n] = p.mixer.clipAction(cl);
    }
  }
  return p;
}
function animate(p, u, dt, now) {
  const sit = !!u.seat,
    dx = p.tx - p.g.position.x,
    dz = p.tz - p.g.position.z,
    k = 1 - Math.exp(-10 * dt);
  if (p.mixer) {
    const a = p.acts[sit ? 'sit' : Math.hypot(dx, dz) > 0.05 ? 'walk' : 'idle'];
    if (a && a !== p.cur) {
      p.cur?.fadeOut(0.25);
      a.reset().fadeIn(0.25).play();
      p.cur = a;
    }
    p.mixer.update(dt);
  }
  p.g.position.x += dx * k;
  p.g.position.z += dz * k;
  if (!sit) p.g.position.y = groundY(p.g.position.x, p.g.position.z);
  const walk = !sit && Math.hypot(dx, dz) > 0.05;
  p.amp = (p.amp || 0) + ((walk ? 1 : 0) - (p.amp || 0)) * k;
  p.w += dt * 8 * p.amp;
  const sw = Math.sin(p.w) * 0.6 * p.amp;
  p.hips.position.y += ((sit ? 0.55 : 0.85 + Math.abs(sw) * 0.05) - p.hips.position.y) * k;
  p.book.visible = u.st === 'studying';
  p.head.rotation.x = u.st === 'studying' ? -0.3 + Math.sin(now / 1500) * 0.05 : 0;
  p.head.rotation.y = Math.sin(now / 2600 + p.seed) * (u.st === 'studying' ? 0.08 : 0.3);
  p.hips.scale.y = 1 + Math.sin(now / 650 + p.seed) * 0.01;
  p.legs.forEach(([a, b], i) => {
    a.rotation.x += ((sit ? 1.55 : i ? -sw : sw) - a.rotation.x) * k;
    b.rotation.x += ((sit ? -1.55 : -Math.abs(sw) * 0.5) - b.rotation.x) * k;
  });
  const e = u.until > Date.now() ? u.emoji : '',
    osc = Math.sin(now / 90);
  p.arms.forEach(([a, b], i) => {
    const side = i ? 1 : -1;
    let x = sit ? 0.5 : i ? sw : -sw,
      z = side * 0.08,
      bx = sit ? 1 : 0.1;
    if (u.st === 'studying' && i && !e && Math.sin(now / 2000 + p.seed) > 0)
      x += Math.sin(now / 130) * 0.07;
    if (e === '👏') {
      x = 1.1;
      z = side * (0.05 - 0.25 * Math.abs(osc));
      bx = 0.8;
    }
    if (e === '💪') {
      x = 0;
      z = side * 2.7;
      bx = 0.3 + osc * 0.3;
    }
    if (e === '👋' && i) {
      x = 0;
      z = 2.5 + osc * 0.35;
      bx = 0.2;
    }
    a.rotation.x += (x - a.rotation.x) * k;
    a.rotation.z += (z - a.rotation.z) * k;
    b.rotation.x += (bx - b.rotation.x) * k;
  });
}
function label(p, u) {
  const x = p.c.getContext('2d'),
    timed = u.st === 'studying' || u.st === 'paused';
  const key = [u.name, u.st, u.vip, u.admin, u.until > Date.now() && u.emoji, timed && fmt(u.ms + (u.st === 'studying' ? Date.now() - at : 0))].join();
  if (p.key === key) return;
  p.key = key;
  x.clearRect(0, 0, 256, 96);
  x.textAlign = 'center';
  x.fillStyle = '#ffffffee';
  x.beginPath();
  x.roundRect(8, 4, 240, timed ? 88 : 48, 20);
  x.fill();
  x.font = '600 26px Vazirmatn,Tahoma';
  x.fillStyle = '#1d1d1f';
  x.fillText(
    (u.admin ? '👑 ' : u.vip ? '🏅' + u.vip + ' ' : '') +
      u.name +
      (u.until > Date.now() ? ' ' + u.emoji : ''),
    128,
    37,
    224,
  );
  if (timed) {
    x.fillStyle = u.st === 'paused' ? '#a1a1a6' : '#6e6e73';
    x.fillText(
      (u.st === 'paused' ? '⏸ ' : '') + fmt(u.ms + (u.st === 'studying' ? Date.now() - at : 0)),
      128,
      76,
    );
  }
  p.s.material.map.needsUpdate = true;
}
function drop(p) {
  scene.remove(p.g);
  p.s.material.map.dispose();
  p.s.material.dispose();
}
const mine = () => state.users.find((u) => u.id === me);
function refresh() {
  const ids = new Set();
  for (const u of state.users) {
    if (u.id === me) continue;
    ids.add(u.id);
    let p = people.get(u.id);
    if (!p) people.set(u.id, (p = person(u.av)));
    const s = seats.find((s) => s.id === u.seat);
    p.tx = s ? s.x : u.x;
    p.tz = s ? s.z : u.z;
    p.g.position.y = s ? (s.y ? s.y + 0.3 : 0) : groundY(u.x, u.z);
    if (s || !p.init) {
      p.init = 1;
      p.g.position.x = p.tx;
      p.g.position.z = p.tz;
    }
    p.g.rotation.y = s ? s.r : u.r;
    label(p, u);
  }
  for (const [id, p] of people)
    if (!ids.has(id)) {
      drop(p);
      people.delete(id);
    }
}
const api = (p, o) => fetch('/api/' + p, o);
async function loadMe() {
  const r = await api('me');
  if (!r.ok) return false;
  total = (await r.json()).total;
  return true;
}
let lastPos = '',
  replaced = false;
function takeover() {
  const b = document.createElement('button');
  b.style.cssText =
    'position:fixed;top:40%;left:50%;transform:translateX(-50%);z-index:10;width:max-content';
  b.textContent = lang === 'fa' ? 'استفاده در همین تب' : 'Use in this tab';
  b.onclick = () => {
    b.remove();
    replaced = false;
    connect();
  };
  document.body.append(b);
}
function connect() {
  lastPos = '';
  ws = new WebSocket(location.origin.replace('http', 'ws') + '/api/ws');
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data);
    if (m.t === 'react') {
      const u = state.users.find((u) => u.id === m.id);
      if (u) {
        u.emoji = ['👋', '👏', '💪'][m.e];
        u.until = Date.now() + 2500;
        const p = people.get(u.id);
        if (p) {
          label(p, u);
          setTimeout(() => label(p, u), 2600);
        }
      }
      return;
    }
    if (m.t === 'pos') {
      const u = state.users.find((u) => u.id === m.id),
        p = people.get(m.id);
      if (u && !u.seat && p) {
        u.x = m.x;
        u.z = m.z;
        p.tx = m.x;
        p.tz = m.z;
        p.g.rotation.y = m.r;
      }
      return;
    }
    const was = mine()?.st,
      prev = seats.find((s) => s.id === mine()?.seat);
    state = m;
    me = m.me;
    at = Date.now();
    const s = seats.find((s) => s.id === mine()?.seat);
    if (s && !was) {
      yaw = s.r;
    }
    if (prev && !s) {
      cam.position.set(prev.x + Math.sin(prev.r) * 0.7, 0, prev.z + Math.cos(prev.r) * 0.7);
      cam.position.y = groundY(cam.position.x, cam.position.z) + 1.65;
    }
    refresh();
    if (was === 'studying' || was === 'paused') loadMe();
  };
  ws.onclose = (e) => {
    if (e.code !== 4000) setTimeout(connect, 2000);
    else if (e.reason === 'replaced') {
      replaced = true;
      takeover();
    } else location.reload();
  };
}
async function enter() {
  if (!(await loadMe())) return false;
  $('login').hidden = true;
  connect();
  setTimeout(loadBoards, 500);
  return true;
}
if (!(await enter())) {
  const { clientId, guest } = await (await api('config')).json();
  if (guest) {
    const b = document.createElement('button');
    b.textContent = lang === 'fa' ? 'ورود مهمان' : 'Continue as guest';
    b.onclick = async () => {
      const r = await api('guest', { method: 'POST' });
      if (r.ok) enter();
    };
    $('login').append(b);
  }
  const go = () => {
    if (!window.google) return setTimeout(go, 100);
    google.accounts.id.initialize({
      client_id: clientId,
      callback: async (r) => {
        const res = await api('login', { method: 'POST', body: JSON.stringify(r) });
        if (!res.ok || !(await enter()))
          $('cta').textContent =
            res.status === 403
              ? lang === 'fa'
                ? 'حساب شما غیرفعال است'
                : 'Your account is inactive'
              : lang === 'fa'
                ? 'ورود ناموفق بود، دوباره تلاش کنید'
                : 'Sign-in failed, try again';
      },
    });
    google.accounts.id.renderButton($('g'), { size: 'large' });
  };
  if (!clientId.startsWith('PUT_')) go();
}


initMenus({ api, t, mine, loadBoards, getBoards: () => boards });
const goal = new THREE.Vector3();
let step = 0,
  low = localStorage.low ? localStorage.low === '1' : matchMedia('(pointer: coarse)').matches;
const qb = $('qb');
function quality() {
  gl.setPixelRatio(low ? 1 : Math.min(devicePixelRatio, 1.75));
  gl.setSize(innerWidth, innerHeight);
  gl.shadowMap.enabled = !low;
  sun.castShadow = !low;
  scene.traverse((o) => {
    if (o.material) o.material.needsUpdate = true;
  });
  gl.shadowMap.needsUpdate = true;
  qb.style.opacity = low ? 0.4 : 1;
  qb.title = low ? 'Low graphics' : 'High graphics';
}
qb.onclick = () => {
  low = !low;
  localStorage.low = low ? '1' : '0';
  quality();
};
quality();
if (!localStorage.helped) {
  const h = document.createElement('button');
  h.style.cssText =
    'position:fixed;bottom:100px;left:50%;transform:translateX(-50%);z-index:2;width:max-content;max-width:90vw';
  h.textContent =
    lang === 'fa'
      ? 'برای قفل‌شدن موس کلیک کن. WASD: حرکت، F: نشستن، S: شروع/توقف، Esc: بلند شدن، R: ری‌اکشن'
      : 'Click to lock the mouse. WASD: move. F: sit. S: start/stop. Esc: stand. R: reactions.';
  h.onclick = () => {
    localStorage.helped = 1;
    h.remove();
  };
  document.body.append(h);
}
let peek = false,
  day = null,
  was_ = '',
  drawn = 0;
$('peek').onclick = () => (peek = true);
$('back').onclick = () => (peek = false);
async function focusUI() {
  const u = mine(),
    st = u?.st === 'studying' || u?.st === 'paused' ? u.st : '';
  if (st !== was_) {
    if (!was_ && st) peek = false;
    if (st !== was_) {
      was_ = st;
      const r = await api('stats');
      if (r.ok) day = await r.json();
    }
  }
  const on = !!st && !peek;
  $('focus').hidden = !on;
  $('back').hidden = !(st && peek);
  document.body.classList.toggle('focus', on);
  if (!st) return;
  const fa = lang === 'fa',
    ms = u.ms + (st === 'studying' ? Date.now() - at : 0),
    today = (day?.week[6] || 0) + ms / 1000,
    pc = day ? Math.min(100, (today / day.goal) * 100) : 0;
  $('big').textContent = fmt(ms);
  $('ring').style.setProperty('--p', pc);
  $('state').textContent =
    st === 'paused' ? (fa ? 'توقف موقت' : 'Paused') : fa ? 'در حال تمرکز' : 'Focusing';
  $('sub').textContent = `${fa ? 'هدف روزانه' : 'Daily goal'} ${Math.round(pc)}%`;
  $('peek').textContent = fa ? 'دیدن کتابخانه' : 'View library';
  $('back').textContent = fa ? 'بازگشت به تمرکز' : 'Back to focus';
}
setInterval(focusUI, 500);
let yaw = 0,
  pitch = 0,
  keys = {},
  jx = 0,
  jy = 0,
  drag,
  sent = 0,
  prev = performance.now(),
  tick = 0;
cam.position.set(0, 1.65, 30);
onkeydown = (e) => {
  if (e.target.tagName !== 'INPUT') keys[e.code] = 1;
};
onblur = () => (keys = {});
onkeyup = (e) => (keys[e.code] = 0);
const cv = gl.domElement;
cv.onpointerdown = (e) => {
  if (document.pointerLockElement) return;
  drag = e.pointerId;
  cv.setPointerCapture(drag);
};
cv.onpointerup = () => (drag = null);
cv.onpointermove = (e) => {
  if (document.pointerLockElement !== cv && e.pointerId !== drag) return;
  yaw -= e.movementX * 0.004;
  pitch = Math.max(-1.2, Math.min(1.2, pitch - e.movementY * 0.004));
};
const joy = $('joy');
let reactTimer;
function reacts(open = $('reacts').hidden) {
  clearTimeout(reactTimer);
  $('reacts').hidden = !open;
  if (open) reactTimer = setTimeout(() => reacts(false), 4000);
}
const send = (m) => ws?.readyState === 1 && ws.send(JSON.stringify(m));
const react = (e) => (send({ t: 'react', e }), reacts(false));
$('rb').onclick = () => reacts();
[...$('reacts').children].forEach((b, i) => (b.onclick = () => react(i)));
addEventListener('keydown', (e) => {
  if (e.repeat || e.target.tagName === 'INPUT' || e.ctrlKey || e.metaKey || !$('panel').hidden) return;
  const u = mine();
  if (e.code === 'KeyR') reacts();
  const n = ['Digit1', 'Digit2', 'Digit3'].indexOf(e.code);
  if (n >= 0) react(n);
  if (e.code === 'KeyF' && !u?.seat && near) send({ t: 'sit', seat: near.id });
  if (e.code === 'KeyS' && u?.seat) send({ t: u.st === 'studying' ? 'stop' : 'start' });
  if (e.code === 'Escape' && u?.seat) {
    if (u.st !== 'studying') send({ t: 'stand' });
    else {
      send({ t: 'stop' });
      setTimeout(() => send({ t: 'stand' }), 400);
    }
  }
}, true);
cv.onclick = (e) => {
  if (e.pointerType === 'mouse' && !mine()?.seat) cv.requestPointerLock()?.catch?.(() => {});
};
joy.onpointerdown = (e) => joy.setPointerCapture(e.pointerId);
joy.onpointermove = (e) => {
  if (!joy.hasPointerCapture(e.pointerId)) return;
  const r = joy.getBoundingClientRect();
  jx = Math.max(-1, Math.min(1, (e.clientX - r.x - 50) / 50));
  jy = Math.max(-1, Math.min(1, (e.clientY - r.y - 50) / 50));
};
joy.onpointerup = joy.onpointercancel = () => (jx = jy = 0);
function hud() {
  const u = mine();
  let acts = [];
  if (ws?.readyState !== 1) acts = [];
  else if (!u?.seat) {
    if (near) acts = ['sit'];
  } else
    acts = {
      sitting: ['start', 'stand'],
      studying: ['pause', 'stop'],
      paused: ['start', 'stop', 'stand'],
    }[u.st];
  const key = lang + acts + (near?.id || '');
  if (key === shown) return;
  shown = key;
  $('hud').replaceChildren(
    ...acts.map((a) => {
      const b = document.createElement('button');
      b.textContent = t(a);
      b.dataset.a = a;
      b.onclick = () => {
        const e = ['wave', 'clap', 'cheer'].indexOf(a);
        ws.send(JSON.stringify(e < 0 ? { t: a, seat: near?.id } : { t: 'react', e }));
      };
      return b;
    }),
  );
}
let wasSeated = false,
  vf = 0,
  vr = 0;
gl.setAnimationLoop((now) => {
  const dt = Math.min(0.05, (now - prev) / 1000);
  prev = now;
  const u = mine(),
    seated = wasSeated;
  wasSeated = !!u?.seat;
  if (!u?.seat) {
    const f = (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0) - jy,
      r = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0) + jx,
      v = 4 * dt,
      ease = 1 - Math.exp(-14 * dt);
    vf += (f - vf) * ease;
    vr += (r - vr) * ease;
    const n = v / Math.max(1, Math.hypot(vf, vr)),
      nx = cam.position.x + (-Math.sin(yaw) * vf + Math.cos(yaw) * vr) * n,
      nz = cam.position.z + (-Math.cos(yaw) * vf - Math.sin(yaw) * vr) * n;
    if (free(nx, cam.position.z)) cam.position.x = nx;
    if (free(cam.position.x, nz)) cam.position.z = nz;
    if (f || r) step += dt * 9;
    cam.position.y = groundY(cam.position.x, cam.position.z) + 1.65 + Math.sin(step) * 0.03;
    near = seats.find(
      (s) =>
        !state.taken.includes(s.id) &&
        !state.off?.includes(+s.id.split(':')[0]) &&
        (!s.y || (s.id === 'c:0' ? mine()?.admin : mine()?.vip === +s.id[2] + 1)) &&
        Math.hypot(s.x - cam.position.x, s.z - cam.position.z) < 1.2,
    );
    if (now - sent > 150 && ws?.readyState === 1) {
      sent = now;
      const msg = JSON.stringify({
        t: 'pos',
        x: +cam.position.x.toFixed(2),
        z: +cam.position.z.toFixed(2),
        r: +yaw.toFixed(2),
      });
      if (msg !== lastPos) {
        ws.send(msg);
        lastPos = msg;
      }
    }
  } else {
    const s = seats.find((s) => s.id === u.seat);
    if (s) cam.position.lerp(goal.set(s.x, (s.y || -0.3) + 1.5, s.z), 1 - Math.exp(-7 * dt));
    if (!seated) document.exitPointerLock();
  }
  for (const x of state.users) {
    const p = people.get(x.id);
    if (p) {
      const far = Math.hypot(p.g.position.x - cam.position.x, p.g.position.z - cam.position.z);
      p.g.visible = far < 45;
      if (far < 25) animate(p, x, dt, now);
      else {
        p.g.position.x = p.tx;
        p.g.position.z = p.tz;
      }
    }
  }
  cam.rotation.set(pitch, yaw, 0);
  hud();
  if (now - tick > 1000) {
    tick = now;
    for (const [m, z, far] of details)
      m.visible = !low
        ? Math.abs(cam.position.z - z) < far
        : Math.abs(cam.position.z - z) < far * 0.5;
    for (const x of state.users) {
      const p = people.get(x.id);
      if (p) label(p, x);
    }
    $('info').textContent =
      ws && ws.readyState !== 1
        ? replaced
          ? lang === 'fa'
            ? 'در تب دیگری باز است'
            : 'Open in another tab'
          : t('off')
        : `${t('total')}: ${fmt(total * 1000)}` +
          (u?.st && u.st !== 'sitting'
            ? ` | ${fmt(u.ms + (u.st === 'studying' ? Date.now() - at : 0))}`
            : '');
  }
  if ($('focus').hidden || now - drawn > 200) {
    drawn = now;
    gl.render(scene, cam);
  }
});
