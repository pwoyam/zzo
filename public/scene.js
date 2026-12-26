import * as THREE from 'three';
const scene = new THREE.Scene();
scene.background = new THREE.Color('#d9c7a5');
const viewport = () => {
  // visualViewport tracks iOS Safari's collapsing toolbars; innerWidth/Height is the fallback.
  const vv = window.visualViewport;
  const w = Math.max(1, Math.round((vv && vv.width) || innerWidth));
  const h = Math.max(1, Math.round((vv && vv.height) || innerHeight));
  return { w, h };
};
const cam = new THREE.PerspectiveCamera(70, viewport().w / viewport().h, 0.1, 200);
cam.rotation.order = 'YXZ';
const gl = new THREE.WebGLRenderer({ antialias: true });
gl.toneMapping = THREE.ACESFilmicToneMapping;
gl.toneMappingExposure = 1.15;
gl.shadowMap.enabled = true;
gl.shadowMap.type = THREE.PCFSoftShadowMap;
gl.shadowMap.autoUpdate = false;
gl.shadowMap.needsUpdate = true;
gl.setPixelRatio(Math.min(devicePixelRatio, 1.5));
document.body.prepend(gl.domElement);
// Resize the drawing buffer, camera aspect and CSS viewport variables together, so the canvas
// never stretches or leaves dead space when the mobile browser chrome shows/hides or rotates.
let resizeRaf = 0;
function resizeViewport() {
  resizeRaf = 0;
  const { w, h } = viewport();
  const root = document.documentElement;
  root.style.setProperty('--app-w', w + 'px');
  root.style.setProperty('--app-h', h + 'px');
  cam.aspect = w / h;
  cam.updateProjectionMatrix();
  gl.setSize(w, h, false);
}
function queueResize() {
  if (!resizeRaf) resizeRaf = requestAnimationFrame(resizeViewport);
}
resizeViewport();
addEventListener('resize', queueResize, { passive: true });
addEventListener('orientationchange', () => {
  queueResize();
  setTimeout(resizeViewport, 350);
});
if (window.visualViewport) {
  visualViewport.addEventListener('resize', queueResize, { passive: true });
  visualViewport.addEventListener('scroll', queueResize, { passive: true });
}
scene.add(new THREE.HemisphereLight('#ffedcc', '#5e4a38', 2.1));
const sun = new THREE.DirectionalLight('#ffe2b8', 1.2);
sun.position.set(20, 30, 10);
scene.add(sun);
sun.castShadow = true;
sun.shadow.mapSize.setScalar(matchMedia('(pointer: coarse)').matches ? 1024 : 2048);
Object.assign(sun.shadow.camera, { left: -40, right: 40, top: 45, bottom: -45, far: 100 });
sun.shadow.bias = -0.001;
scene.fog = new THREE.Fog('#d9c7a5', 40, 105);
const mat = (c) => new THREE.MeshLambertMaterial({ color: c }),
  cube = new THREE.BoxGeometry();
const boxes = [],
  shared = {};
const box = (x, y, z, w, h, d, c) => {
  const m = new THREE.Mesh(cube, (shared[c] ??= mat(c)));
  boxes.push(m);
  m.position.set(x, y, z);
  m.scale.set(w, h, d);
  m.castShadow = h < 3;
  m.receiveShadow = true;
  scene.add(m);
  return m;
};
box(0, -0.1, 0, 60, 0.2, 70, '#4a2c1d');
for (const x of [-30, 30]) {
  box(x, 4, 0, 0.4, 8, 70, '#e8dfd0');
  for (let z = -28; z <= 28; z += 8) box(x * 0.98, 2.4, z, 0.4, 4.8, 6, '#3f2a1c');
}

box(0, 0.6, -29.9, 30, 1.2, 9.8, '#3f2517');
const seats = [],
  tables = [];
for (let d = 0; d < 100; d++) {
  const n = [2, 4, 6][d % 3],
    x = ((d % 10) - 4.5) * 5 + (d % 10 < 5 ? -1 : 1),
    z = Math.floor(d / 10) * 5 - 20,
    w = (n / 2) * 0.9;
  tables.push([x, 0.75, z, w, 0.1, 1.2]);
  tables.push([x, 0.37, z, 0.15, 0.75, 0.6]);
  for (let s = 0; s < n; s++) {
    const side = s % 2 ? 1 : -1;
    seats.push({
      id: d + ':' + s,
      x: x - w / 2 + 0.45 + Math.floor(s / 2) * 0.9,
      z: z + side,
      r: side > 0 ? 0 : Math.PI,
    });
  }
}
const details = [];
function inst(list, c, far) {
  const m_ = mat(c),
    o = new THREE.Object3D(),
    zones = {};
  for (const b of list) (zones[Math.floor(b[2] / 14)] ??= []).push(b);
  for (const k in zones) {
    const m = new THREE.InstancedMesh(cube, m_, zones[k].length);
    zones[k].forEach((b, i) => {
      o.position.set(b[0], b[1], b[2]);
      o.scale.set(b[3], b[4], b[5]);
      o.updateMatrix();
      m.setMatrixAt(i, o.matrix);
    });
    m.computeBoundingSphere();
    m.castShadow = m.receiveShadow = true;
    scene.add(m);
    if (far) details.push([m, (+k + 0.5) * 14, far]);
  }
}
const side = (s) => (s.r ? -1 : 1),
  legs = [],
  lamps = [],
  stems = [];
for (const [x, y, z, w, h] of tables)
  if (h < 0.2) {
    for (const a of [-1, 1])
      for (const b of [-1, 1])
        legs.push([x + a * (w / 2 - 0.08), 0.36, z + b * 0.52, 0.07, 0.72, 0.07]);
    stems.push([x, 0.98, z, 0.04, 0.36, 0.04]);
    lamps.push([x, 1.17, z, 0.46, 0.03, 0.15]);
  }
inst(
  tables.filter((t) => t[4] < 0.2),
  '#ffffff',
);
{
  const top = scene.children.at(-1).material,
    c = document.createElement('canvas');
  c.width = c.height = 256;
  const x = c.getContext('2d');
  x.fillStyle = '#e6d6b8';
  x.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 70; i++) {
    x.strokeStyle = i % 2 ? '#d2bc96' : '#f2e6cd';
    x.beginPath();
    const y = (i * 37) % 256;
    x.moveTo(0, y);
    x.bezierCurveTo(80, y + 8, 170, y - 8, 256, y);
    x.stroke();
  }
  top.map = new THREE.CanvasTexture(c);
  top.map.colorSpace = THREE.SRGBColorSpace;
  top.color.set('#b59a76');
}
inst(legs, '#331d12');
{
  const P = [],
    Q = [],
    L = [];
  for (const [x, y, z, w, h] of tables)
    if (h < 0.2) {
      P.push([x, 1.14, z, w, 0.68, 0.05]);
      for (let k = 0; k <= w / 0.9 + 0.01; k++)
        P.push([x - w / 2 + k * 0.9, 1.07, z, 0.045, 0.55, 1.2]);
      for (const d of [-1, 1]) {
        Q.push([x, 1.36, z + d * 0.13, w, 0.035, 0.22]);
        L.push([x, 1.335, z + d * 0.15, w - 0.12, 0.012, 0.05]);
      }
    }
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#e2d0af';
  g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 90; i++) {
    g.fillStyle = i % 2 ? '#cbb28855' : '#f5ead255';
    g.fillRect((i * 71) % 256, 0, 1 + (i % 4), 256);
  }
  const wood = new THREE.CanvasTexture(c);
  wood.colorSpace = THREE.SRGBColorSpace;
  inst(P, '#ffffff');
  scene.children.at(-1).material.map = wood;
  scene.children.at(-1).material.color.set('#b59a76');
  inst(Q, '#9c7d58', 45);
  inst(L, '#fff0c4', 35);
  scene.children.at(-1).material.emissive.set('#ffd98a');
}
const om = new THREE.Object3D();
const c0 = scene.children.length;
inst(
  seats.map((s) => [s.x, 0.45, s.z, 0.52, 0.08, 0.5]),
  '#3f5a50',
);
inst(
  seats.map((s) => [s.x, 0.87, s.z + side(s) * 0.25, 0.46, 0.3, 0.06]),
  '#355e50',
);
inst(
  seats.map((s) => [s.x, 1.05, s.z + side(s) * 0.25, 0.54, 0.07, 0.08]),
  '#3d2316',
);
inst(
  seats.flatMap((s) =>
    [-0.24, 0.24].map((a) => [s.x + a, 0.76, s.z + side(s) * 0.25, 0.05, 0.62, 0.06]),
  ),
  '#3d2316',
);
inst(
  seats.flatMap((s) =>
    [-0.22, 0.22].flatMap((a) =>
      [-0.2, 0.2].map((b) => [s.x + a, 0.21, s.z + b, 0.05, 0.42, 0.05]),
    ),
  ),
  '#3d2316',
);
const chairParts = scene.children.slice(c0);
const books = [];
for (const x of [-29, 29])
  for (let z = -28; z <= 28; z += 8)
    for (let y = 0.4; y < 4; y += 0.9)
      for (let i = -2.7; i < 2.8; i += 0.28)
        books.push([x, y + 0.3, z + i, 0.35, 0.45 + Math.random() * 0.2, 0.2]);
setTimeout(() => {
  const bm = new THREE.InstancedMesh(cube, mat('#ffffff'), books.length),
    tint = ['#7a2e2e', '#2e4a6b', '#40603f', '#a9844a', '#5b4a6e'];
  books.forEach((l, i) => {
    om.position.set(...l.slice(0, 3));
    om.scale.set(...l.slice(3));
    om.updateMatrix();
    bm.setMatrixAt(i, om.matrix);
    bm.setColorAt(i, new THREE.Color(tint[i % 5]));
  });
  scene.add(bm);
  gl.shadowMap.needsUpdate = true;
}, 300);
const fc = document.createElement('canvas');
fc.width = fc.height = 256;
const fx = fc.getContext('2d');
for (let i = 0; i < 8; i++) {
  fx.fillStyle = ['#4a2c1d', '#432718', '#503020', '#462a1b'][i % 4];
  fx.fillRect(i * 32, 0, 31, 256);
  fx.fillStyle = '#2a170e';
  fx.fillRect(i * 32, (i * 89) % 256, 31, 2);
}
const ft = new THREE.CanvasTexture(fc);
ft.wrapS = ft.wrapT = THREE.RepeatWrapping;
ft.repeat.set(10, 12);
ft.colorSpace = THREE.SRGBColorSpace;
const floor = new THREE.Mesh(
  new THREE.PlaneGeometry(60, 70),
  new THREE.MeshLambertMaterial({ map: ft }),
);
floor.rotation.x = -Math.PI / 2;
floor.position.y = 0.01;
floor.receiveShadow = true;
scene.add(floor);
for (let z = -24; z <= 28; z += 13) box(0, 8, z, 60, 0.35, 0.5, '#3b2216');
for (const x of [-26, -13, 13, 26])
  for (const z of [31, -23]) {
    box(x, 0.35, z, 0.8, 0.7, 0.8, '#9a5b3f');
    const l = new THREE.Mesh(new THREE.IcosahedronGeometry(0.75, 1), mat('#4f7a4a'));
    l.position.set(x, 1.3, z);
    l.castShadow = true;
    scene.add(l);
  }
box(0, 0.02, 4, 3, 0.02, 52, '#6e2430');
const tex = (w, h, draw, rx = 1, ry = 1) => {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'));
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(rx, ry);
  return t;
};
const plane = (w, h, x, y, z, map, ry = 0, rx = 0) => {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map }));
  m.position.set(x, y, z);
  m.rotation.set(rx, ry, 0);
  scene.add(m);
  return m;
};
plane(
  60,
  70,
  0,
  8.2,
  0,
  tex(
    128,
    128,
    (c) => {
      c.fillStyle = '#3b2216';
      c.fillRect(0, 0, 128, 128);
      c.fillStyle = '#c4ad87';
      c.fillRect(10, 10, 108, 108);
      c.fillStyle = '#d6c29e';
      c.fillRect(24, 24, 80, 80);
    },
    12,
    14,
  ),
  0,
  Math.PI / 2,
);
for (const z of [-35, 35]) box(0, 4, z, 60, 8.4, 0.4, '#d8cab0');
const view = tex(256, 384, (c) => {
  const g = c.createLinearGradient(0, 0, 0, 384);
  g.addColorStop(0, '#8fc1e8');
  g.addColorStop(0.7, '#fdf0d5');
  c.fillStyle = g;
  c.fillRect(0, 0, 256, 384);
  for (let i = 0; i < 60; i++) {
    c.fillStyle = ['#4f7048', '#66865a', '#3f5d3c'][i % 3];
    c.beginPath();
    c.arc((i * 47) % 256, 320 + ((i * 23) % 60), 18 + ((i * 7) % 20), 0, 7);
    c.fill();
  }
  c.strokeStyle = '#4a3020';
  c.lineWidth = 14;
  c.strokeRect(0, 0, 256, 384);
  c.lineWidth = 6;
  c.beginPath();
  for (const x of [85, 171]) {
    c.moveTo(x, 0);
    c.lineTo(x, 384);
  }
  for (const y of [96, 192, 288]) {
    c.moveTo(0, y);
    c.lineTo(256, y);
  }
  c.stroke();
});
for (let x = -24; x <= 24; x += 8) {
  plane(4.6, 4.6, x, 3.8, -34.75, view);
  box(x, 1.3, -34.6, 5, 0.2, 0.5, '#3b2216');
  for (const a of [-2.6, 2.6]) box(x + a, 3.75, -34.6, 0.45, 4.9, 0.25, '#7c2c38');
}
for (const x of [-18, -6, 6, 18]) plane(4.6, 5, x, 4, 34.75, view, Math.PI);
box(0, 2, 34.7, 3.4, 4, 0.2, '#4a3020');
for (const x of [-29.3, 29.3]) {
  box(x, 7.8, 0, 0.8, 0.4, 70, '#3b2216');
  for (let z = -28; z <= 28; z += 8) {
    for (let y = 0.65; y < 4.7; y += 0.9) box(x * 0.985, y, z, 0.6, 0.07, 6, '#3d2316');
    for (const a of [-3, 3]) box(x * 0.985, 2.4, z + a, 0.7, 4.8, 0.18, '#3d2316');
  }
}
const warm = new THREE.MeshBasicMaterial({ color: '#ffe0a3' }),
  orb = new THREE.SphereGeometry(0.32, 16, 12);
for (const x of [-15, 15])
  for (let z = -18; z <= 26; z += 11) {
    const o = new THREE.Mesh(orb, warm);
    o.position.set(x, 5.6, z);
    scene.add(o);
    box(x, 6.9, z, 0.04, 2.4, 0.04, '#8c7a4a');
    box(x, 5.95, z, 0.75, 0.1, 0.75, '#c29a4b');
  }
for (const x of [-1.6, 1.6]) box(x, 0.035, 4, 0.12, 0.02, 52, '#c29a4b');

const open_ = seats.filter((s, i) => i % 3 === 1);
inst(
  open_.map((s) => [s.x, 0.81, s.z - side(s) * 0.55, 0.42, 0.015, 0.28]),
  '#6e2430',
);
inst(
  open_.flatMap((s) =>
    [-0.1, 0.1].map((a) => [s.x + a, 0.828, s.z - side(s) * 0.55, 0.19, 0.02, 0.25]),
  ),
  '#f7f1e1',
  30,
);
const banner = tex(128, 384, (c) => {
  c.fillStyle = '#6e1f2c';
  c.fillRect(0, 0, 128, 384);
  c.strokeStyle = '#d4ad5c';
  c.lineWidth = 8;
  c.strokeRect(10, 10, 108, 364);
  c.fillStyle = '#d4ad5c';
  c.font = 'bold 44px serif';
  c.textAlign = 'center';
  c.fillText('Zzo', 64, 190);
});
for (const x of [-20, -12, -4, 4, 12, 20]) plane(1.3, 3.9, x, 4.4, -34.7, banner);
for (const x of [-9, 9]) box(x, 1.08, -24.95, 12, 0.12, 0.08, '#c29a4b');
const stone = mat('#e3d3b4'),
  brass = mat('#c29a4b');
function arc(x, y, z, r, t, m, ry = 0) {
  const o = new THREE.Mesh(new THREE.TorusGeometry(r, t, 8, 32, Math.PI), m);
  o.position.set(x, y, z);
  o.rotation.y = ry;
  scene.add(o);
}
for (let x = -24; x <= 24; x += 8) {
  const a = new THREE.Mesh(new THREE.TorusGeometry(2.3, 0.18, 8, 32, Math.PI), stone);
  a.position.set(x, 6.1, -34.6);
  a.scale.y = 0.75;
  scene.add(a);
  const h = new THREE.Mesh(
    new THREE.CircleGeometry(2.3, 32, 0, Math.PI),
    new THREE.MeshBasicMaterial({ color: '#bcd9ee' }),
  );
  h.position.set(x, 6.1, -34.72);
  h.scale.y = 0.75;
  scene.add(h);
}

for (const x of [-27, 27])
  for (let z = -32; z <= 32; z += 16) {
    box(x, 0.3, z, 1.4, 0.6, 1.4, '#cbb892');
    for (const [y, r, h, c] of [
      [7.7, 0.68, 0.3, '#e3d3b4'],
      [7.95, 0.82, 0.18, '#c29a4b'],
    ]) {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 0.8, h, 24), mat(c));
      m.position.set(x, y, z);
      scene.add(m);
    }
  }
for (const z of [-14, 6, 24]) {
  const y = 6.3,
    ring = new THREE.Mesh(new THREE.TorusGeometry(1.5, 0.07, 8, 48), brass);
  ring.position.set(0, y, z);
  ring.rotation.x = Math.PI / 2;
  scene.add(ring);
  box(0, 7.25, z, 0.06, 1.9, 0.06, '#8c7a4a');
  for (let i = 0; i < 10; i++) {
    const a = (i * Math.PI) / 5,
      o = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), warm);
    o.position.set(Math.cos(a) * 1.5, y + 0.18, z + Math.sin(a) * 1.5);
    scene.add(o);
  }
}
const col = new THREE.CylinderGeometry(0.45, 0.55, 8, 20);
for (const x of [-27, 27])
  for (let z = -32; z <= 32; z += 16) {
    const c = new THREE.Mesh(col, mat('#e8dfd0'));
    c.position.set(x, 4, z);
    scene.add(c);
  }

const TZ = -29,
  solid = [],
  rounds = [[0, TZ, 1.95]];
for (const t of tables) if (t[4] < 0.2) solid.push([t[0], t[2], t[3] / 2, 0.6]);
for (const s of seats) solid.push([s.x, s.z, 0.26, 0.26]);
for (const x of [-27, 27]) for (let z = -32; z <= 32; z += 16) rounds.push([x, z, 0.55]);
const groundY = (x, z) =>
  Math.abs(x) < 15 && z < -25
    ? 1.2
    : Math.abs(x) < 3 && z < -22.5 && z >= -25
      ? (1.2 * (-22.5 - z)) / 2.5
      : 0;
const blocked = (x, z) =>
  x < -28.2 ||
  x > 28.2 ||
  z < -32.7 ||
  z > 33 ||
  solid.some((b) => Math.abs(x - b[0]) < b[2] + 0.25 && Math.abs(z - b[1]) < b[3] + 0.25) ||
  rounds.some((c) => Math.hypot(x - c[0], z - c[1]) < c[2] + 0.25);
const free = (x, z) =>
  !blocked(x, z) && Math.abs(groundY(x, z) - groundY(cam.position.x, cam.position.z)) < 0.35;
function cyl(x, y, z, r, h, c, n = 40) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, n), mat(c));
  m.position.set(x, y, z);
  m.receiveShadow = m.castShadow = true;
  scene.add(m);
  return m;
}
for (let i = 0; i < 8; i++)
  box(0, (i + 1) * 0.075, -22.66 - i * 0.31, 6, (i + 1) * 0.15, 0.31, '#4a2b1b');
for (const x of [-9, 9]) {
  box(x, 2.15, -25.1, 12, 0.1, 0.12, '#c29a4b');
  for (let i = -6; i <= 6; i += 1.5) box(x + i, 1.65, -25.1, 0.08, 0.95, 0.08, '#c29a4b');
}
{
  const gold = '#c29a4b', wood = '#3d2316';
  const post = (x, y, z) => {
    box(x, y + 0.55, z, 0.18, 1.1, 0.18, wood);
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 10), mat(gold));
    ball.position.set(x, y + 1.22, z);
    scene.add(ball);
  };
  for (const x of [-15, 15]) {
    box(x, 2.15, -29.95, 0.14, 0.1, 9.7, gold);
    for (let z = -25.1; z >= -34.7; z -= 1.3) box(x, 1.65, z, 0.08, 0.95, 0.08, gold);
    post(x, 1.2, -25.1);
  }
  for (const x of [-3, 3]) {
    post(x, 1.2, -25.1);
    post(x, 0, -22.45);
    for (let i = 0; i < 8; i++) box(x, (i + 1) * 0.15 + 0.45, -22.66 - i * 0.31, 0.06, 0.9, 0.06, gold);
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.1, 2.9), mat(wood));
    rail.position.set(x, 1.6, -23.75);
    rail.rotation.x = Math.atan2(1.2, 2.5);
    scene.add(rail);
    solid.push([x, -23.75, 0.07, 1.3]);
  }
  for (const x of [-9, 9]) box(x, 1.24, -25.25, 12, 0.08, 0.3, gold);
  for (let i = 0; i < 8; i++) box(0, (i + 1) * 0.15 + 0.01, -22.66 - i * 0.31, 2.6, 0.02, 0.31, '#6e2430');
}
{
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const g = c.getContext('2d');
  for (let row = 0; row < 16; row++)
    for (let i = -1; i < 4; i++) {
      g.fillStyle = ['#4a2a18', '#432718', '#503020'][(row * 2 + i + 3) % 3];
      g.fillRect(i * 170 + ((row * 67) % 170), row * 32, 168, 30);
    }
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(5, 2);
  const deck = new THREE.Mesh(
    new THREE.PlaneGeometry(30, 9.8),
    new THREE.MeshLambertMaterial({ map }),
  );
  deck.rotation.x = -Math.PI / 2;
  deck.position.set(0, 1.202, -29.9);
  deck.receiveShadow = true;
  scene.add(deck);
  // runners along both wings of the platform
  for (const x of [-9.5, 9.5]) {
    box(x, 1.205, -29.6, 9, 0.012, 4.4, '#c29a4b');
    box(x, 1.212, -29.6, 8.7, 0.012, 4.1, '#6e2430');
  }
}
cyl(0, 1.22, TZ, 4, 0.04, '#6e2430');
cyl(0, 1.55, TZ, 0.5, 0.7, '#4a3020');
cyl(0, 1.93, TZ, 1.9, 0.12, '#3d2316');
cyl(0, 2, TZ, 0.35, 0.04, '#c29a4b');
['c:0', 'v:0', 'v:1', 'v:2', 'v:3', 'v:4'].forEach((id, i) => {
  const boss = !i,
    a = Math.PI + (i * Math.PI) / 3,
    x = Math.sin(a) * 2.5,
    z = TZ + Math.cos(a) * 2.5,
    r = Math.atan2(x, z - TZ),
    y = boss ? 1.25 : 0.9,
    top = y + 0.75;
  seats.push({ id, x, z, r, y });
  solid.push([x, z, 0.3, 0.3]);
  if (boss) cyl(x, 1.37, z, 0.8, 0.34, '#c29a4b');
  const g = new THREE.Group();
  g.position.set(x, top, z);
  g.rotation.y = r;
  scene.add(g);
  const v = boss ? '#7a1f2b' : '#294b40',
    w = '#4a2a18',
    H = boss ? 1.35 : 0.95;
  for (const [px, py, pz, a, b, d, c] of [
    [0, 0, 0, 0.66, 0.08, 0.62, w],
    [0, 0.07, -0.02, 0.56, 0.09, 0.52, v],
    [0, H / 2 + 0.08, 0.29, 0.46, H - 0.2, 0.09, v],
    [-0.29, H / 2, 0.3, 0.08, H, 0.08, w],
    [0.29, H / 2, 0.3, 0.08, H, 0.08, w],
    [0, H, 0.3, 0.7, 0.1, 0.12, '#c29a4b'],
    [-0.32, 0.3, 0, 0.08, 0.07, 0.56, w],
    [0.32, 0.3, 0, 0.08, 0.07, 0.56, w],
    [-0.32, 0.15, -0.24, 0.07, 0.3, 0.07, w],
    [0.32, 0.15, -0.24, 0.07, 0.3, 0.07, w],
    [-0.27, -0.24, -0.25, 0.07, 0.46, 0.07, w],
    [0.27, -0.24, -0.25, 0.07, 0.46, 0.07, w],
    [-0.27, -0.24, 0.27, 0.07, 0.46, 0.07, w],
    [0.27, -0.24, 0.27, 0.07, 0.46, 0.07, w],
  ])
    g.add(box(px, py, pz, a, b, d, c));
});
for (let i = 0; i < 6; i++) {
  const a = Math.PI + (i * Math.PI) / 3,
    x = Math.sin(a) * 1.35,
    z = TZ + Math.cos(a) * 1.35;
  box(x, 2.01, z, 0.34, 0.04, 0.26, '#f7f1e1').rotation.y = a;
}
for (const x of [-0.55, 0, 0.55]) {
  cyl(x, 2.17, TZ, 0.035, 0.36, '#f7f1e1', 8);
  const fl = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), warm);
  fl.position.set(x, 2.4, TZ);
  fl.scale.y = 1.6;
  scene.add(fl);
}
for (const x of [-9, 9]) {
  rounds.push([x, -30, 0.8]);
  cyl(x, 1.65, -30, 0.08, 0.9, '#3d2316');
  cyl(x, 1.24, -30, 0.45, 0.08, '#3d2316');
  const gl_ = new THREE.Mesh(new THREE.SphereGeometry(0.62, 24, 18), mat('#3f6f8f'));
  gl_.position.set(x, 2.65, -30);
  scene.add(gl_);
  const rg = new THREE.Mesh(new THREE.TorusGeometry(0.72, 0.03, 8, 40), mat('#c29a4b'));
  rg.position.copy(gl_.position);
  rg.rotation.z = 0.4;
  scene.add(rg);
}
{
  scene.updateMatrixWorld();
  const groups = new Map();
  for (const m of boxes) {
    const k = m.material.color.getHexString() + m.castShadow;
    (groups.get(k) ?? groups.set(k, []).get(k)).push(m);
  }
  for (const list of groups.values()) {
    const im = new THREE.InstancedMesh(cube, list[0].material, list.length);
    list.forEach((m, i) => {
      im.setMatrixAt(i, m.matrixWorld);
      m.removeFromParent();
    });
    im.castShadow = list[0].castShadow;
    im.receiveShadow = true;
    scene.add(im);
  }
}

export {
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
};
