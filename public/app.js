import * as THREE from 'three';
import { initMenus } from './menus.js';
import { initAudio, chime } from './audio.js';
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
  blocked,
  resizeViewport,
} from './scene.js';

const T = {
  fa: {
    enter: 'ورود به کتابخانه',
    loginSub: 'کتابخانهٔ سه‌بعدی مطالعه — وارد شو، روی صندلی‌ات بنشین و تمرکز کن.',
    guest: 'ورود مهمان',
    sit: 'نشستن',
    start: 'شروع مطالعه',
    pause: 'توقف موقت',
    stop: 'پایان مطالعه',
    stand: 'بلند شدن',
    total: 'مجموع مطالعه',
    online: 'آنلاین',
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
    findSeat: 'پیدا کردن صندلی خالی',
    modeFree: 'آزاد',
    mode25: '۲۵ دقیقه',
    mode50: '۵۰ دقیقه',
    go: 'بریم',
    cancel: 'لغو',
    guideTitle: 'نزدیک‌ترین صندلی آزاد',
    guideHere: 'رسیدی! دکمهٔ «نشستن» را بزن',
    done: 'تمام شد! استراحت کن',
    remaining: 'باقی‌مانده',
    freeStudy: 'مطالعهٔ آزاد',
    desk: 'میز',
    seat: 'صندلی',
    announcement: 'اطلاعیه',
    soundRain: 'صدای باران',
    soundFire: 'صدای شومینه',
    soundHum: 'همهمهٔ کتابخانه',
    noSeat: 'صندلی آزادی پیدا نشد؛ کمی بعد دوباره امتحان کن.',
    standFirst: 'برای پیدا کردن صندلی جدید اول از جایت بلند شو',
    focusing: 'در حال تمرکز',
    paused: 'توقف موقت',
    dayGoal: 'هدف روزانه',
    session: 'جلسه',
    rate: 'تلاش زیاد بود؛ کمی بعد دوباره امتحان کن',
    install: 'نصب اپلیکیشن',
    installed: '✓ روی صفحهٔ اصلی نصب شده‌ای',
    iosInstall: 'برای نصب: در سافاری دکمهٔ اشتراک‌گذاری ← «افزودن به صفحهٔ اصلی»',
    touchHelp:
      'جوی‌استیک سمت چپ: حرکت · کشیدن روی صفحه: چرخش دوربین · دکمه‌های پایین: نشستن، شروع و بلند شدن',
  },
  en: {
    enter: 'Enter the Library',
    loginSub: 'A 3D study library — step in, take a seat, and focus.',
    guest: 'Continue as guest',
    sit: 'Sit',
    start: 'Start studying',
    pause: 'Pause',
    stop: 'Stop',
    stand: 'Stand up',
    total: 'Total study',
    online: 'Online',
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
    findSeat: 'Find an empty seat',
    modeFree: 'Free',
    mode25: '25 min',
    mode50: '50 min',
    go: 'Go',
    cancel: 'Cancel',
    guideTitle: 'Nearest empty seat',
    guideHere: 'You made it! Press “Sit”.',
    done: 'Done! Take a break',
    remaining: 'Remaining',
    freeStudy: 'Free study',
    desk: 'Desk',
    seat: 'Seat',
    announcement: 'Announcement',
    soundRain: 'Rain sound',
    soundFire: 'Fireplace sound',
    soundHum: 'Library hum',
    noSeat: 'No empty seat found; try again shortly.',
    standFirst: 'Stand up first to find a new seat',
    focusing: 'Focusing',
    paused: 'Paused',
    dayGoal: 'Daily goal',
    session: 'Session',
    rate: 'Too many attempts; try again shortly',
    install: 'Install App',
    installed: '✓ Installed on your home screen',
    iosInstall: 'To install: in Safari tap Share → “Add to Home Screen”',
    touchHelp: 'Joystick on the left: move · drag the screen: look around · bottom buttons: sit, start, stand',
  },
};

let lang = localStorage.lang || 'fa',
  me,
  state = { users: [], taken: [], off: [], activeDesks: 100 },
  at = 0,
  ws,
  total = 0,
  near,
  shown = '',
  orbiting = true,
  yaw = 0,
  pitch = 0,
  cfg = { activeDesks: 100, maxCapacity: 300, announcement: '', clientId: '', guest: false },
  lastAnnounce = null,
  announceDismissed = '',
  was_ = '',
  guide = null,
  gliding = null,
  beacon = null,
  focusMode = localStorage.focusMode || 'free',
  chimeFired = false,
  day = null,
  dayAt = 0;
if (!['free', '25', '50'].includes(focusMode)) focusMode = 'free';

// Touch detection: phones/tablets always get the joystick and touch hints.
const coarse = matchMedia('(pointer: coarse)').matches || matchMedia('(any-pointer: coarse)').matches;
let low = localStorage.low ? localStorage.low === '1' : coarse;
if (coarse) document.body.classList.add('touch');
addEventListener(
  'pointerdown',
  (e) => {
    if (e.pointerType === 'touch') document.body.classList.add('touch');
  },
  { passive: true },
);

const $ = (id) => document.getElementById(id),
  t = (k) => T[lang][k] || T.en[k] || k;
const fmt = (ms) => new Date(Math.max(0, ms)).toISOString().slice(11, 19);
const soundKeys = { rain: 'soundRain', fire: 'soundFire', hum: 'soundHum' };

// ---- Chrome layout on phones: keep the bottom stack (toast / guide / reactions / back) clear
// of the HUD and the joystick. Their CSS uses --hud-clear and --bottom-ui-bottom, measured from
// the real element boxes so wrapped HUD buttons or hidden chrome never cause overlaps. ----
const rootStyle = document.documentElement.style;
let chromeQueued = 0;
function setCssVar(name, val) {
  if (rootStyle.getPropertyValue(name) !== val) {
    if (val) rootStyle.setProperty(name, val);
    else rootStyle.removeProperty(name);
  }
}
function layoutChrome() {
  chromeQueued = 0;
  const vv = window.visualViewport;
  const h = Math.max(1, (vv && vv.height) || innerHeight);
  const hud = $('hud'),
    joy = $('joy'),
    topUi = $('top-ui'),
    bottomUi = $('bottom-ui');
  let hudClear = 0;
  if (hud.childElementCount) {
    const r = hud.getBoundingClientRect();
    if (r.height) hudClear = Math.max(0, h - r.top + 8);
  }
  setCssVar('--hud-clear', hudClear ? hudClear.toFixed(1) + 'px' : '');
  // Top of the band the bottom stack may use (below the stacked top chrome).
  let topBottom = 0;
  if (topUi) {
    const tr = topUi.getBoundingClientRect();
    if (tr.height) topBottom = Math.max(0, tr.bottom);
  }
  setCssVar('--top-ui-bottom', topBottom ? topBottom.toFixed(1) + 'px' : '');
  let bottom = hudClear;
  if (getComputedStyle(joy).display !== 'none') {
    const jr = joy.getBoundingClientRect();
    const br = bottomUi ? bottomUi.getBoundingClientRect() : null;
    // In short landscape the stack starts to the right of the joystick, so it need not clear it.
    const beside = br && br.width > 0 && (jr.right + 6 <= br.left || jr.left >= br.right + 6);
    if (jr.height && !beside) bottom = Math.max(bottom, h - jr.top + 10);
  }
  setCssVar('--bottom-ui-bottom', bottom ? bottom.toFixed(1) + 'px' : '');
  if (bottomUi) {
    const scrolls =
      bottomUi.childElementCount > 0 && bottomUi.scrollHeight > bottomUi.clientHeight + 1;
    bottomUi.classList.toggle('can-scroll', scrolls);
    // Keep the interactive controls nearest the HUD visible when the stack has to scroll.
    if (scrolls) bottomUi.scrollTop = bottomUi.scrollHeight;
  }
}
function queueChrome() {
  if (!chromeQueued) chromeQueued = requestAnimationFrame(layoutChrome);
}
addEventListener('resize', queueChrome, { passive: true });
addEventListener('orientationchange', () => {
  queueChrome();
  setTimeout(layoutChrome, 350);
});
window.visualViewport?.addEventListener('resize', queueChrome, { passive: true });
if (window.ResizeObserver) {
  const ro = new ResizeObserver(queueChrome);
  for (const el of [$('hud'), $('joy'), $('top-ui'), $('bottom-ui')]) if (el) ro.observe(el);
}
layoutChrome();

function updateModeButtons() {
  const labels = { free: 'modeFree', 25: 'mode25', 50: 'mode50' };
  for (const b of document.querySelectorAll('#modes button')) {
    b.textContent = t(labels[b.dataset.mode]);
    const on = b.dataset.mode === focusMode;
    b.classList.toggle('on', on);
    b.setAttribute('aria-pressed', on ? 'true' : 'false');
  }
}

function setLang() {
  document.documentElement.lang = lang;
  document.documentElement.dir = lang === 'fa' ? 'rtl' : 'ltr';
  $('lang').textContent = lang === 'fa' ? 'English' : 'فارسی';
  $('cta').textContent = t('enter');
  $('login-sub').textContent = t('loginSub');
  const gb = $('guest');
  if (gb) gb.textContent = t('guest');
  $('fsb').title = t('findSeat');
  $('fsb').setAttribute('aria-label', t('findSeat'));
  for (const b of document.querySelectorAll('[data-sound]')) {
    const label = t(soundKeys[b.dataset.sound]);
    b.title = label;
    b.setAttribute('aria-label', label);
  }
  $('guide-go').textContent = t('go');
  $('guide-x').textContent = t('cancel');
  updateModeButtons();
  shown = '';
  queueChrome();
}
$('lang').onclick = () => {
  lang = lang === 'fa' ? 'en' : 'fa';
  localStorage.lang = lang;
  setLang();
  if (guide) updateGuide();
  focusUI();
  updateDeskBadge();
};
setLang();
initAudio();

// ---- PWA: service worker (app shell offline, /api never cached) ----
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('/sw.js').catch((e) => console.warn('sw', e));
}

// ---- PWA install: Android/Chrome prompt or a short iOS hint in the Account sheet ----
const standalone =
  matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const isIOS =
  /iphone|ipad|ipod/i.test(navigator.userAgent) ||
  (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
let installPrompt = null;
addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  installPrompt = e;
});
addEventListener('appinstalled', () => (installPrompt = null));
const install = {
  info: () => ({ installed: standalone, canPrompt: !!installPrompt, ios: isIOS && !standalone }),
  prompt: async () => {
    if (!installPrompt) return false;
    const e = installPrompt;
    installPrompt = null;
    e.prompt();
    const r = await e.userChoice.catch(() => null);
    return r?.outcome === 'accepted';
  },
};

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
drawBoard();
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
  syncDesks();
}

// ============================================================================
// ---- Desk progress: warming desk lamp + growing book stack ----
// Every seated user gets a small desk lamp on their side of the table; it warms
// from a cool dim light to golden amber (#ffcf70 → #ff9e3d) as today's study
// minutes and lifetime hours grow. Each 30 minutes studied today stacks another
// hardcover book beside it (max 12). Other people see it on your desk too.
// ============================================================================
const DESK = {
  MAX_BOOKS: 12,
  selfSeat: null,
  selfBooks: 0,
  newBookUntil: 0,
};
const bookCountFor = (sec) => Math.min(12, Math.max(0, Math.floor((sec || 0) / 1800)));
const lampWarmth = (todaySec, totalSec) =>
  Math.min(
    1,
    0.08 +
      0.72 * Math.min(1, (todaySec || 0) / 7200) +
      0.3 * Math.min(1, (totalSec || 0) / 216000),
  );
function lampColorAt(w) {
  const wc = Math.max(0, Math.min(1, w || 0));
  const a = [0xb9, 0xc9, 0xd8],
    b = [0xff, 0xcf, 0x70],
    c = [0xff, 0x9e, 0x3d];
  const [p, q, k] = wc < 0.5 ? [a, b, wc * 2] : [b, c, (wc - 0.5) * 2];
  const h = (i) => Math.round(p[i] + (q[i] - p[i]) * k).toString(16).padStart(2, '0');
  return '#' + h(0) + h(1) + h(2);
}
// World position of a local point on a seat's desk (local -z points at the table).
function deskPoint(seat, lx, ly, lz) {
  const c = Math.cos(seat.r), s = Math.sin(seat.r);
  return [
    seat.x + lx * c + lz * s,
    (seat.y ? 2.005 : 0.805) + ly,
    seat.z - lx * s + lz * c,
  ];
}
const deskGeo = {
  book: cube,
  base: new THREE.CylinderGeometry(0.07, 0.085, 0.02, 14),
  pole: new THREE.CylinderGeometry(0.011, 0.014, 0.24, 8),
  arm: new THREE.CylinderGeometry(0.009, 0.011, 0.14, 6),
  shade: new THREE.CylinderGeometry(0.05, 0.12, 0.125, 16, 1, true),
  bulb: new THREE.SphereGeometry(0.042, 10, 8),
  glow: new THREE.SphereGeometry(0.085, 12, 10),
};
const deskMat = {
  book: ['#7a2e2e', '#2e4a6b', '#40603f', '#a9844a', '#5b4a6e', '#8c3f52', '#3a6b73', '#5a4632'].map(
    (c) => new THREE.MeshLambertMaterial({ color: c }),
  ),
  page: new THREE.MeshLambertMaterial({ color: '#f7f1e1' }),
  brass: new THREE.MeshLambertMaterial({ color: '#b08a44' }),
};
const desks = new Map();
const selfLamp = { light: new THREE.PointLight('#b9c9d8', 0, 2.4, 2), base: 0, studying: false };
scene.add(selfLamp.light);

function makeBook(desk, i) {
  const g = new THREE.Group();
  const cover = new THREE.Mesh(deskGeo.book, deskMat.book[i % deskMat.book.length]);
  cover.scale.set(0.21, 0.03, 0.148);
  const pages = new THREE.Mesh(deskGeo.book, deskMat.page);
  pages.scale.set(0.19, 0.024, 0.154);
  pages.position.set(0.007, 0, 0);
  g.add(cover, pages);
  const y = 0.016 + i * 0.034,
    ox = Math.sin(i * 1.7 + 0.4) * 0.014,
    oz = Math.cos(i * 2.1 + 0.2) * 0.012,
    yaw = Math.sin(i * 2.7 + 1.3) * (i % 3 === 2 ? 0.24 : 0.09);
  g.userData = { y, yaw };
  g.position.set(ox, y, oz);
  g.rotation.y = yaw;
  g.visible = false;
  desk.stack.add(g);
  return g;
}

function makeDesk(seat) {
  const g = new THREE.Group();
  g.position.set(seat.x, seat.y ? 2.005 : 0.805, seat.z);
  g.rotation.y = seat.r;
  g.visible = false;

  // Small articulated desk lamp in the left corner of the seat's desk bay.
  const lamp = new THREE.Group();
  lamp.position.set(-0.3, 0, -0.78);
  const base = new THREE.Mesh(deskGeo.base, deskMat.brass);
  base.position.y = 0.01;
  const pole = new THREE.Mesh(deskGeo.pole, deskMat.brass);
  pole.position.y = 0.14;
  const arm = new THREE.Mesh(deskGeo.arm, deskMat.brass);
  arm.position.set(0.055, 0.285, 0);
  arm.rotation.z = -1.05;
  const shadeMat = new THREE.MeshLambertMaterial({
    color: '#3b2a1c',
    emissive: '#b9c9d8',
    emissiveIntensity: 0.5,
    side: THREE.DoubleSide,
  });
  const shade = new THREE.Mesh(deskGeo.shade, shadeMat);
  shade.position.set(0.13, 0.24, 0);
  shade.rotation.z = 0.28;
  const bulbMat = new THREE.MeshBasicMaterial({ color: '#cfdae4' });
  const bulb = new THREE.Mesh(deskGeo.bulb, bulbMat);
  bulb.position.set(0.145, 0.205, 0);
  const glowMat = new THREE.MeshBasicMaterial({
    color: '#ffcf70',
    transparent: true,
    opacity: 0.1,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const glow = new THREE.Mesh(deskGeo.glow, glowMat);
  glow.position.copy(bulb.position);
  lamp.add(base, pole, arm, shade, bulb, glow);
  g.add(lamp);

  // Book stack on the right side of the bay, close to the center divider.
  const stack = new THREE.Group();
  stack.position.set(0.27, 0, -0.8);
  g.add(stack);

  scene.add(g);
  return {
    g,
    stack,
    shadeMat,
    bulbMat,
    glowMat,
    books: [],
    born: [],
    shown: 0,
    count: 0,
    warmth: 0,
    emiBase: 0.5,
    glowBase: 0.1,
    phase: 0,
    studying: false,
    animUntil: 0,
    center: new THREE.Vector3(seat.x, 0, seat.z),
  };
}

function disposeDesk(d) {
  d.shadeMat.dispose();
  d.bulbMat.dispose();
  d.glowMat.dispose();
  scene.remove(d.g);
}

function setDeskBooks(desk, n, now, animate) {
  for (let i = 0; i < DESK.MAX_BOOKS; i++) {
    if (i >= n) {
      if (desk.books[i]) desk.books[i].visible = false;
      continue;
    }
    let b = desk.books[i];
    if (!b) {
      b = desk.books[i] = makeBook(desk, i);
      desk.born[i] = animate ? now : -1e9;
      if (animate) {
        b.scale.setScalar(0.2);
        b.position.y = b.userData.y + 0.1;
      }
    }
    b.visible = true;
  }
  desk.shown = n;
}

// Seconds studied today/total for a user, including the live session in progress.
function progressOf(u, now) {
  const studying = u.st === 'studying',
    paused = u.st === 'paused',
    sess = ((u.ms || 0) + (studying ? Math.max(0, now - at) : 0)) / 1000;
  const live = studying || paused ? sess : 0;
  if (u.id === me)
    return {
      today: (day ? day.week[6] || 0 : u.today || 0) + live,
      total: (total || 0) + live,
      studying,
    };
  return { today: (u.today || 0) + live, total: (u.total || 0) + live, studying };
}

function deskBooksText(n, fresh) {
  if (lang === 'fa') {
    const fa = n.toLocaleString('fa-IR');
    return fresh ? `📚 کتاب جدید روی میزت چیده شد! (${fa})` : `📚 ${fa} کتاب روی میزت چیده شد`;
  }
  return fresh
    ? `📚 A new book landed on your desk! (${n})`
    : `📚 ${n} ${n === 1 ? 'book' : 'books'} on your desk`;
}
function updateDeskBadge() {
  const el = $('deskbooks');
  if (!el) return;
  const n = DESK.selfSeat ? desks.get(DESK.selfSeat)?.count || 0 : 0;
  const fresh = n > 0 && performance.now() < DESK.newBookUntil;
  const text = n ? deskBooksText(n, fresh) : '';
  el.hidden = !n;
  if (el.textContent !== text) el.textContent = text;
}

function syncDesks(now = performance.now()) {
  const want = new Map();
  for (const u of state.users) {
    if (!u.seat) continue;
    const seat = seats.find((s) => s.id === u.seat);
    if (seat) want.set(seat.id, { u, seat, p: progressOf(u, Date.now()) });
  }
  for (const [id, d] of desks)
    if (!want.has(id)) {
      disposeDesk(d);
      desks.delete(id);
    }
  let self = null;
  for (const [id, { u, seat, p }] of want) {
    let d = desks.get(id);
    const fresh = !d;
    if (!d) {
      d = makeDesk(seat);
      desks.set(id, d);
    }
    const w = lampWarmth(p.today, p.total),
      hex = lampColorAt(w);
    d.seat = seat;
    d.studying = p.studying;
    d.phase = u.id ? u.id.length % 7 : 0;
    d.warmth = w;
    d.emiBase = 0.5 + 0.6 * w;
    d.glowBase = 0.05 + 0.18 * w;
    d.shadeMat.emissive.set(hex);
    d.shadeMat.emissiveIntensity = d.emiBase;
    d.bulbMat.color.set(hex);
    d.glowMat.color.set(hex);
    d.glowMat.opacity = d.glowBase;
    const n = bookCountFor(p.today);
    if (n !== d.count) {
      setDeskBooks(d, n, now, !fresh && n > d.count);
      if (!fresh && n > d.count) d.animUntil = now + 480;
      d.count = n;
    } else if (fresh) setDeskBooks(d, n, now, false);
    if (u.id === me) self = { d, p };
  }
  if (self) {
    const { d, p } = self;
    if (DESK.selfSeat !== d.seat.id) {
      DESK.selfSeat = d.seat.id;
      DESK.selfBooks = d.count; // books already earned today do not trigger a toast
    } else if (d.count > DESK.selfBooks) {
      DESK.selfBooks = d.count;
      DESK.newBookUntil = now + 6000;
      toast(deskBooksText(d.count, true));
    } else if (d.count < DESK.selfBooks) DESK.selfBooks = d.count;
    const [lx, ly, lz] = deskPoint(d.seat, -0.155, 0.205, -0.78);
    selfLamp.light.position.set(lx, ly, lz);
    selfLamp.light.color.set(lampColorAt(d.warmth));
    selfLamp.base = 0.25 + 1.1 * d.warmth;
    selfLamp.studying = p.studying;
  } else {
    if (DESK.selfSeat !== null) {
      DESK.selfSeat = null;
      DESK.selfBooks = 0;
      DESK.newBookUntil = 0;
    }
    selfLamp.base = 0;
    selfLamp.light.intensity = 0;
  }
  updateDeskBadge();
}

function animateDesks(now) {
  const cp = cam.position;
  for (const d of desks.values()) {
    const dx = d.center.x - cp.x,
      dz = d.center.z - cp.z;
    d.g.visible = dx * dx + dz * dz < 36 * 36;
    if (!d.g.visible) continue;
    if (d.animUntil) {
      if (now < d.animUntil) {
        for (let i = 0; i < d.shown; i++) {
          const b = d.books[i],
            born = d.born[i];
          if (!b || born < -1e8) continue;
          const t = Math.max(0, Math.min(1, (now - born) / 420)),
            e = 1 - Math.pow(1 - t, 3);
          b.scale.setScalar(0.2 + 0.8 * e);
          b.position.y = b.userData.y + 0.1 * (1 - e);
        }
      } else {
        d.animUntil = 0;
        for (let i = 0; i < d.shown; i++) {
          const b = d.books[i];
          if (!b) continue;
          b.scale.setScalar(1);
          b.position.y = b.userData.y;
        }
      }
    }
    if (d.studying) {
      const breath = Math.sin(now / 820 + d.phase);
      d.shadeMat.emissiveIntensity = d.emiBase * (1 + breath * 0.07);
      d.glowMat.opacity = d.glowBase * (1 + breath * 0.18);
    }
  }
}

const api = (p, o) => fetch('/api/' + p, o);
async function loadMe() {
  const r = await api('me');
  if (!r.ok) return false;
  total = (await r.json()).total;
  return true;
}
async function loadDay() {
  dayAt = Date.now();
  try {
    const r = await api('stats');
    if (r.ok) day = await r.json();
  } catch {}
  return day;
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
      prevSeat = seats.find((s) => s.id === mine()?.seat);
    state = m;
    me = m.me;
    at = Date.now();
    if (Number.isInteger(m.activeDesks)) cfg.activeDesks = m.activeDesks;
    if (Number.isInteger(m.maxCapacity)) cfg.maxCapacity = m.maxCapacity;
    if (typeof m.announcement === 'string') setAnnounce(m.announcement);
    const s = seats.find((s) => s.id === mine()?.seat);
    if (s && !was) {
      yaw = s.r;
      loadDay();
    }
    if (prevSeat && !s) {
      cam.position.set(prevSeat.x + Math.sin(prevSeat.r) * 0.7, 0, prevSeat.z + Math.cos(prevSeat.r) * 0.7);
      cam.position.y = groundY(cam.position.x, cam.position.z) + 1.65;
    }
    if (was === 'studying' || was === 'paused') {
      loadMe();
      focusUI();
    }
    if (s) setGuide(null);
    else if (guide && !seatOpen(guide.seat)) setGuide(null);
    refresh();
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
  loadDay();
  $('login').hidden = true;
  document.body.classList.add('entered');
  queueChrome();
  orbiting = false;
  yaw = 0;
  pitch = 0;
  cam.position.set(0, 1.65, 30);
  connect();
  setTimeout(loadBoards, 500);
  return true;
}

// Public config: available before sign-in (also drives the login screen).
try {
  const r = await api('config');
  if (r.ok) {
    const c = await r.json();
    cfg = {
      ...cfg,
      ...c,
      activeDesks: Number.isInteger(c.activeDesks) ? c.activeDesks : cfg.activeDesks,
      maxCapacity: Number.isInteger(c.maxCapacity) ? c.maxCapacity : cfg.maxCapacity,
      announcement: typeof c.announcement === 'string' ? c.announcement : '',
    };
  }
} catch {}
state.activeDesks = cfg.activeDesks;

if (!(await enter())) {
  if (cfg.guest) {
    const b = document.createElement('button');
    b.id = 'guest';
    b.className = 'ghost';
    b.type = 'button';
    b.textContent = t('guest');
    b.onclick = async () => {
      const r = await api('guest', { method: 'POST' });
      if (r.ok) enter();
      else if (r.status === 429) $('cta').textContent = t('rate');
    };
    $('login-extra').append(b);
  }
  const go = () => {
    if (!window.google) return setTimeout(go, 100);
    google.accounts.id.initialize({
      client_id: cfg.clientId,
      callback: async (r) => {
        const res = await api('login', { method: 'POST', body: JSON.stringify(r) });
        if (!res.ok || !(await enter()))
          $('cta').textContent =
            res.status === 403
              ? lang === 'fa'
                ? 'حساب شما غیرفعال است'
                : 'Your account is inactive'
              : res.status === 429
                ? t('rate')
                : lang === 'fa'
                  ? 'ورود ناموفق بود، دوباره تلاش کنید'
                  : 'Sign-in failed, try again';
      },
    });
    google.accounts.id.renderButton($('g'), { size: 'large' });
  };
  if (cfg.clientId && !cfg.clientId.startsWith('PUT_')) go();
}
setAnnounce(cfg.announcement);

initMenus({ api, t, mine, loadBoards, getBoards: () => boards, install });

const goal = new THREE.Vector3();
let step = 0;
const qb = $('qb');
function quality() {
  gl.setPixelRatio(low ? 1 : Math.min(devicePixelRatio, 1.75));
  resizeViewport();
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
  h.id = 'help';
  h.type = 'button';
  const touchHelp = coarse || 'ontouchstart' in window;
  h.textContent = touchHelp
    ? t('touchHelp')
    : lang === 'fa'
      ? 'برای قفل‌شدن موس کلیک کن. WASD: حرکت، F: نشستن، S: شروع/توقف، Esc: بلند شدن، G: صندلی خالی، R: ری‌اکشن'
      : 'Click to lock the mouse. WASD: move. F: sit. S: start/stop. Esc: stand. G: find a seat. R: reactions.';
  h.onclick = () => {
    localStorage.helped = 1;
    h.remove();
    queueChrome();
  };
  // Lives in the bottom stack on phones (style.css); fixed above the HUD on desktop.
  ($('bottom-ui') || document.body).prepend(h);
  queueChrome();
}

// ---- Announcement, toast, find-seat guide ----
function setAnnounce(text) {
  const clean = (text || '').trim();
  if (clean === lastAnnounce) return;
  lastAnnounce = clean;
  const box = $('announce');
  if (!clean || clean === announceDismissed) {
    box.hidden = true;
    queueChrome();
    return;
  }
  $('announce-text').textContent = clean;
  box.hidden = false;
  queueChrome();
}
$('announce-x').onclick = () => {
  announceDismissed = lastAnnounce || '';
  $('announce').hidden = true;
  queueChrome();
};

let toastTimer;
function toast(msg, ms = 2800) {
  const el = $('toast');
  el.textContent = msg;
  el.hidden = false;
  queueChrome();
  requestAnimationFrame(() => {
    el.classList.add('show');
    queueChrome();
  });
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    el.classList.remove('show');
    setTimeout(() => {
      el.hidden = true;
      queueChrome();
    }, 250);
  }, ms);
}

const STAGE_Z = -29;
function seatOpen(s) {
  if (!s || state.taken.includes(s.id)) return false;
  if (s.y) return s.id === 'c:0' ? !!mine()?.admin : mine()?.vip === +s.id.slice(2) + 1;
  const d = +s.id.split(':')[0];
  return d < (state.activeDesks ?? cfg.activeDesks) && !(state.off || []).includes(d);
}
function approachSpot(s) {
  const cands = [];
  if (s.y) {
    const dx = s.x,
      dz = s.z - STAGE_Z,
      L = Math.hypot(dx, dz) || 1;
    for (const r of [3.3, 3.5, 3.1, 3.7]) cands.push([(dx / L) * r, STAGE_Z + (dz / L) * r]);
  } else {
    const sd = s.r ? -1 : 1;
    cands.push(
      [s.x, s.z + sd * 0.85],
      [s.x + 0.45, s.z + sd * 0.85],
      [s.x - 0.45, s.z + sd * 0.85],
      [s.x, s.z + sd * 1.1],
    );
  }
  return cands.find(([x, z]) => !blocked(x, z)) || null;
}
function findFreeSeat() {
  let best = null,
    bd = Infinity;
  for (const s of seats) {
    if (!seatOpen(s)) continue;
    const spot = approachSpot(s);
    if (!spot) continue;
    const d = Math.hypot(s.x - cam.position.x, s.z - cam.position.z);
    if (d < bd) {
      bd = d;
      best = { seat: s, spot };
    }
  }
  return best;
}
function showBeacon(s) {
  if (!beacon) {
    beacon = new THREE.Group();
    const gold = '#ffd166';
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.55, 0.05, 10, 40),
      new THREE.MeshBasicMaterial({ color: gold, transparent: true, opacity: 0.9, side: THREE.DoubleSide }),
    );
    ring.rotation.x = Math.PI / 2;
    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.12, 0.32, 3.2, 18, 1, true),
      new THREE.MeshBasicMaterial({ color: gold, transparent: true, opacity: 0.28, depthWrite: false }),
    );
    beam.position.y = 1.6;
    beacon.add(ring, beam);
    beacon.renderOrder = 5;
    scene.add(beacon);
  }
  beacon.visible = true;
  beacon.position.set(s.x, (s.y || 0) + 1.05, s.z);
}
function setGuide(g) {
  guide = g;
  gliding = null;
  if (!g) {
    if (beacon) beacon.visible = false;
    $('guide').hidden = true;
    $('fsb').classList.remove('on');
    $('fsb').setAttribute('aria-pressed', 'false');
    queueChrome();
    return;
  }
  showBeacon(g.seat);
  $('guide').hidden = false;
  queueChrome();
  $('fsb').classList.add('on');
  $('fsb').setAttribute('aria-pressed', 'true');
  updateGuide();
}
function updateGuide() {
  if (!guide) return;
  const dx = guide.seat.x - cam.position.x,
    dz = guide.seat.z - cam.position.z,
    dist = Math.hypot(dx, dz),
    here = dist < 1.45;
  const d = +String(guide.seat.id).split(':')[0];
  $('guide-text').textContent = here
    ? t('guideHere')
    : `${t('guideTitle')} · ${guide.seat.y ? t('seat') + ' ' + guide.seat.id : t('desk') + ' ' + d} · ${dist.toFixed(1)}m`;
  const right = dx * Math.cos(yaw) - dz * Math.sin(yaw),
    fwd = -dx * Math.sin(yaw) - dz * Math.cos(yaw);
  $('guide-arrow').style.transform = `rotate(${Math.atan2(right, fwd)}rad)`;
  $('guide-arrow').style.opacity = here || gliding ? '0' : '1';
  $('guide-go').hidden = here || !!gliding;
  if (beacon) {
    const now = performance.now();
    beacon.rotation.y = now / 900;
    const sc = 1 + Math.sin(now / 280) * 0.12;
    beacon.scale.set(sc, 1, sc);
  }
}
$('guide-go').onclick = () => {
  if (!guide || gliding) return;
  const to = guide.spot;
  const dx = guide.seat.x - to[0],
    dz = guide.seat.z - to[1],
    want = Math.atan2(-dx, -dz);
  let dy = want - yaw;
  dy = Math.atan2(Math.sin(dy), Math.cos(dy));
  gliding = {
    x0: cam.position.x,
    z0: cam.position.z,
    x1: to[0],
    z1: to[1],
    t0: performance.now(),
    dur: 1100,
    yaw0: yaw,
    yaw1: yaw + dy,
    pitch1: -0.12,
  };
  updateGuide();
};
$('guide-x').onclick = () => setGuide(null);
$('fsb').onclick = () => {
  if (guide) return setGuide(null);
  if (!mine()) return;
  if (mine()?.seat) return toast(t('standFirst'));
  const g = findFreeSeat();
  if (!g) return toast(t('noSeat'));
  setGuide(g);
};

// ---- Focus mode (Free / Pomodoro 25 / 50) ----
let peek = false;
let drawn = 0,
  guiTick = 0,
  tick = 0,
  prev = performance.now();
$('peek').onclick = () => (peek = true);
$('back').onclick = () => (peek = false);
for (const b of document.querySelectorAll('#modes button')) {
  b.onclick = () => {
    focusMode = b.dataset.mode;
    localStorage.focusMode = focusMode;
    chimeFired = false;
    updateModeButtons();
    focusUI();
  };
}
async function focusUI() {
  const u = mine(),
    st = u?.st === 'studying' || u?.st === 'paused' ? u.st : '';
  if (st !== was_) {
    if (!was_ && st) {
      peek = false;
      chimeFired = false;
    }
    was_ = st;
    dayAt = Date.now();
    await loadDay();
  } else if (u?.seat && Date.now() - dayAt > 60000) {
    // Keep today's desk progress fresh across devices and the Tehran midnight rollover.
    dayAt = Date.now();
    loadDay();
  }
  const on = !!st && !peek;
  $('focus').hidden = !on;
  $('back').hidden = !(st && peek);
  document.body.classList.toggle('focus', on);
  queueChrome();
  updateDeskBadge();
  if (!st) return;
  const fa = lang === 'fa',
    ms = u.ms + (st === 'studying' ? Date.now() - at : 0),
    today = (day?.week[6] || 0) + ms / 1000,
    pc = day ? Math.min(100, (today / day.goal) * 100) : 0;
  $('big').textContent = fmt(ms);
  $('ring').style.setProperty('--p', pc);
  const target = focusMode === 'free' ? 0 : +focusMode * 60000,
    doneP = !!target && ms >= target;
  $('state').textContent = doneP ? t('done') : st === 'paused' ? t('paused') : t('focusing');
  $('sub').textContent = `${t('dayGoal')} ${Math.round(pc)}%`;
  const prog = $('sprog');
  if (target) {
    const spc = Math.min(100, (ms / target) * 100);
    prog.hidden = false;
    prog.firstElementChild.style.width = spc + '%';
    prog.classList.toggle('done', doneP);
    $('sleft').textContent = `${t('remaining')} ${fmt(Math.max(0, target - ms))}`;
    $('sinfo').textContent = doneP ? t('done') : `${t('session')} ${Math.round(spc)}%`;
    if (doneP && !chimeFired) {
      chimeFired = true;
      try {
        chime();
      } catch {}
    }
  } else {
    prog.hidden = true;
    $('sleft').textContent = '';
    $('sinfo').textContent = t('freeStudy');
  }
  $('peek').textContent = fa ? 'دیدن کتابخانه' : 'View library';
  $('back').textContent = fa ? 'بازگشت به تمرکز' : 'Back to focus';
}
setInterval(() => {
  if (!document.hidden) focusUI();
}, 500);

// ---- Input ----
// Pure helpers (kept side-effect free so they can be unit-checked in a JS sandbox).
function lookStep(yaw, pitch, dx, dy, sens) {
  return [yaw - dx * sens, Math.max(-1.2, Math.min(1.2, pitch - dy * sens))];
}
function stickKnob(dx, dy, r) {
  const l = Math.hypot(dx, dy);
  return l > r && l ? [(dx * r) / l, (dy * r) / l] : [dx, dy];
}
function stickAxis(dx, dy, r) {
  if (!r) return [0, 0];
  const [kx, ky] = stickKnob(dx, dy, r);
  const x = kx / r,
    y = ky / r,
    l = Math.hypot(x, y),
    dead = 0.14;
  if (l <= dead) return [0, 0];
  const m = (l - dead) / (1 - dead) / l;
  return [x * m, y * m];
}

let keys = {},
  jx = 0,
  jy = 0,
  drag = null,
  dragX = 0,
  dragY = 0,
  sent = 0;
cam.position.set(0, 1.65, 30);
onkeydown = (e) => {
  if (e.target.tagName !== 'INPUT') keys[e.code] = 1;
};
onblur = () => (keys = {});
onkeyup = (e) => (keys[e.code] = 0);
const cv = gl.domElement;
const LOOK_MOUSE = 0.004,
  LOOK_TOUCH = 0.0052;
const endLook = (e) => {
  if (e.pointerId !== drag) return;
  drag = null;
  try {
    cv.releasePointerCapture(e.pointerId);
  } catch {}
};
cv.onpointerdown = (e) => {
  if (document.pointerLockElement || drag !== null) return;
  drag = e.pointerId;
  dragX = e.clientX;
  dragY = e.clientY;
  try {
    cv.setPointerCapture(drag);
  } catch {}
};
cv.onpointerup = endLook;
cv.onpointercancel = endLook;
cv.onlostpointercapture = endLook;
cv.onpointermove = (e) => {
  if (document.pointerLockElement === cv) {
    // Desktop mouse while pointer-locked: movementX/Y are reliable here.
    [yaw, pitch] = lookStep(yaw, pitch, e.movementX || 0, e.movementY || 0, LOOK_MOUSE);
    return;
  }
  if (e.pointerId !== drag) return;
  // Touch pointermove often reports movementX/Y as 0 (or missing), so derive the
  // delta from this pointer's previous client position instead.
  const dx = e.clientX - dragX,
    dy = e.clientY - dragY;
  dragX = e.clientX;
  dragY = e.clientY;
  [yaw, pitch] = lookStep(yaw, pitch, dx, dy, e.pointerType === 'touch' ? LOOK_TOUCH : LOOK_MOUSE);
};
const joy = $('joy'),
  joyKnob = $('joy-knob');
let joyPtr = null;
function joyApply(e) {
  const r = joy.getBoundingClientRect(),
    cx = r.left + r.width / 2,
    cy = r.top + r.height / 2,
    radius = Math.max(24, r.width * 0.28),
    dx = e.clientX - cx,
    dy = e.clientY - cy;
  const [kx, ky] = stickKnob(dx, dy, radius);
  if (joyKnob) joyKnob.style.transform = `translate(${kx}px, ${ky}px)`;
  [jx, jy] = stickAxis(dx, dy, radius);
}
function joyReset() {
  joyPtr = null;
  jx = jy = 0;
  joy.classList.remove('on');
  if (joyKnob) joyKnob.style.transform = 'translate(0px, 0px)';
}
joy.onpointerdown = (e) => {
  if (joyPtr !== null) return;
  joyPtr = e.pointerId;
  joy.classList.add('on');
  try {
    joy.setPointerCapture(e.pointerId);
  } catch {}
  joyApply(e);
  e.preventDefault();
};
joy.onpointermove = (e) => {
  if (e.pointerId !== joyPtr) return;
  joyApply(e);
};
joy.onpointerup = joy.onpointercancel = joy.onlostpointercapture = (e) => {
  if (e.pointerId === joyPtr) joyReset();
};
let reactTimer;
function reacts(open = $('reacts').hidden) {
  clearTimeout(reactTimer);
  $('reacts').hidden = !open;
  queueChrome();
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
  if (e.code === 'KeyG') $('fsb').click();
  if (
    guide &&
    !gliding &&
    ['KeyW', 'KeyA', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)
  )
    setGuide(null);
  if (e.code === 'KeyF' && !u?.seat && near) send({ t: 'sit', seat: near.id });
  if (e.code === 'KeyS' && u?.seat) send({ t: u.st === 'studying' ? 'stop' : 'start' });
  if (e.code === 'Escape' && u?.seat) send({ t: 'stand' });
}, true);
cv.onclick = (e) => {
  if (e.pointerType === 'mouse' && !mine()?.seat && !orbiting) cv.requestPointerLock()?.catch?.(() => {});
};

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
      b.type = 'button';
      b.onclick = () => {
        const e = ['wave', 'clap', 'cheer'].indexOf(a);
        ws.send(JSON.stringify(e < 0 ? { t: a, seat: near?.id } : { t: 'react', e }));
      };
      return b;
    }),
  );
  queueChrome();
}

let wasSeated = false,
  vf = 0,
  vr = 0;
function frame(now) {
  const dt = Math.min(0.05, (now - prev) / 1000);
  prev = now;
  if (orbiting) {
    const tt = now / 1000;
    cam.position.set(
      Math.sin(tt * 0.07) * 5.5,
      4.2 + Math.sin(tt * 0.11) * 0.5,
      16 + Math.cos(tt * 0.07) * 4,
    );
    cam.lookAt(0, 2.3, -10);
    if (now - drawn > 33) {
      drawn = now;
      gl.render(scene, cam);
    }
    return;
  }
  const u = mine(),
    seated = wasSeated;
  wasSeated = !!u?.seat;
  if (gliding) {
    const p = Math.min(1, (now - gliding.t0) / gliding.dur),
      e = p * p * (3 - 2 * p);
    cam.position.x = gliding.x0 + (gliding.x1 - gliding.x0) * e;
    cam.position.z = gliding.z0 + (gliding.z1 - gliding.z0) * e;
    cam.position.y = groundY(cam.position.x, cam.position.z) + 1.65;
    yaw = gliding.yaw0 + (gliding.yaw1 - gliding.yaw0) * e;
    pitch += (gliding.pitch1 - pitch) * e;
    if (p >= 1) {
      gliding = null;
      updateGuide();
    }
  } else if (!u?.seat) {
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
      (s) => seatOpen(s) && Math.hypot(s.x - cam.position.x, s.z - cam.position.z) < 1.2,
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
  // Warm desk lamp: subtle breathing while studying (brighter/flatter otherwise).
  if (selfLamp.base)
    selfLamp.light.intensity =
      selfLamp.base * (1 + (selfLamp.studying ? 0.07 : 0.02) * Math.sin(now / 780));
  animateDesks(now);
  hud();
  if (guide && now - guiTick > 150) {
    guiTick = now;
    updateGuide();
  }
  if (now - tick > 1000) {
    tick = now;
    syncDesks(now);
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
        : `${t('total')}: ${fmt(total * 1000)} · ${t('online')}: ${state.users.length}` +
          (u?.st && u.st !== 'sitting'
            ? ` · ${fmt(u.ms + (u.st === 'studying' ? Date.now() - at : 0))}`
            : '');
  }
  if ($('focus').hidden || now - drawn > 200) {
    drawn = now;
    gl.render(scene, cam);
  }
}
gl.setAnimationLoop(frame);
addEventListener('visibilitychange', () => {
  if (document.hidden) gl.setAnimationLoop(null);
  else {
    prev = performance.now();
    gl.setAnimationLoop(frame);
  }
});
