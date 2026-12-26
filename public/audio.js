// public/audio.js — zero-dependency ambient study sounds using the Web Audio API.
// Three layers: rain (bright filtered noise), fireplace (brown noise + crackles),
// and soft library hum (pink room tone + faint mains hum).

let ctx = null;
let master = null;
const noiseCache = new Map();

function getContext() {
  if (ctx) {
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    return ctx;
  }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  try {
    ctx = new AC();
  } catch {
    return null;
  }
  master = ctx.createGain();
  master.gain.value = 0.9;
  master.connect(ctx.destination);
  return ctx;
}

function noise(c, kind) {
  if (noiseCache.has(kind)) return noiseCache.get(kind);
  const len = Math.floor(c.sampleRate * 3);
  const buf = c.createBuffer(1, len, c.sampleRate);
  const d = buf.getChannelData(0);
  if (kind === 'brown') {
    let last = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      last = (last + 0.02 * w) / 1.02;
      d[i] = last * 3.5;
    }
  } else if (kind === 'pink') {
    let b0 = 0,
      b1 = 0,
      b2 = 0,
      b3 = 0,
      b4 = 0,
      b5 = 0,
      b6 = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + w * 0.0555179;
      b1 = 0.99332 * b1 + w * 0.0750759;
      b2 = 0.969 * b2 + w * 0.153852;
      b3 = 0.8665 * b3 + w * 0.3104856;
      b4 = 0.55 * b4 + w * 0.5329522;
      b5 = -0.7616 * b5 - w * 0.016898;
      d[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11;
      b6 = w * 0.115926;
    }
  } else {
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  }
  noiseCache.set(kind, buf);
  return buf;
}

function buildRain(c, out) {
  const src = c.createBufferSource();
  src.buffer = noise(c, 'white');
  src.loop = true;
  const hp = c.createBiquadFilter();
  hp.type = 'highpass';
  hp.frequency.value = 700;
  const lp = c.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = 6500;
  const g = c.createGain();
  g.gain.value = 0.0001;
  const lfo = c.createOscillator();
  lfo.frequency.value = 0.09;
  const lfoG = c.createGain();
  lfoG.gain.value = 1400;
  lfo.connect(lfoG).connect(lp.frequency);
  src.connect(hp).connect(lp).connect(g).connect(out);

  const src2 = c.createBufferSource();
  src2.buffer = noise(c, 'brown');
  src2.loop = true;
  const lp2 = c.createBiquadFilter();
  lp2.type = 'lowpass';
  lp2.frequency.value = 700;
  const g2 = c.createGain();
  g2.gain.value = 0.0001;
  src2.connect(lp2).connect(g2).connect(out);

  src.start();
  src2.start();
  lfo.start();
  return {
    set(level) {
      const t = c.currentTime;
      g.gain.setTargetAtTime(level * 0.55, t, 0.25);
      g2.gain.setTargetAtTime(level * 0.9, t, 0.25);
    },
    stop() {
      try {
        src.stop();
        src2.stop();
        lfo.stop();
      } catch {}
      try {
        src.disconnect();
        src2.disconnect();
        lfo.disconnect();
        g.disconnect();
        g2.disconnect();
        hp.disconnect();
        lp.disconnect();
        lp2.disconnect();
      } catch {}
    },
  };
}

function buildFire(c, out) {
  const src = c.createBufferSource();
  src.buffer = noise(c, 'brown');
  src.loop = true;
  const lp = c.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = 520;
  lp.Q.value = 0.7;
  const g = c.createGain();
  g.gain.value = 0.0001;
  const lfo = c.createOscillator();
  lfo.frequency.value = 0.23;
  const lfoG = c.createGain();
  lfoG.gain.value = 180;
  lfo.connect(lfoG).connect(lp.frequency);
  const wag = c.createOscillator();
  wag.frequency.value = 0.6;
  const wagG = c.createGain();
  wagG.gain.value = 0.12;
  const amp = c.createGain();
  amp.gain.value = 1;
  wag.connect(wagG).connect(amp.gain);
  src.connect(lp).connect(amp).connect(g).connect(out);
  src.start();
  lfo.start();
  wag.start();

  let stopped = false,
    timer = null,
    level = 0;
  const crackle = () => {
    if (stopped) return;
    const at = c.currentTime + 0.01;
    const dur = 0.02 + Math.random() * 0.05;
    const n = c.createBufferSource();
    n.buffer = noise(c, 'white');
    const bp = c.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1200 + Math.random() * 2800;
    bp.Q.value = 0.8;
    const cg = c.createGain();
    cg.gain.setValueAtTime(0.0001, at);
    cg.gain.exponentialRampToValueAtTime(Math.max(0.0002, level * (0.12 + Math.random() * 0.2)), at + 0.004);
    cg.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    n.connect(bp).connect(cg).connect(out);
    try {
      n.start(at, Math.random() * 2, dur + 0.02);
    } catch {}
    n.onended = () => {
      try {
        n.disconnect();
        bp.disconnect();
        cg.disconnect();
      } catch {}
    };
    timer = setTimeout(crackle, 180 + Math.random() * 1200);
  };
  timer = setTimeout(crackle, 400);
  return {
    set(l) {
      level = l;
      g.gain.setTargetAtTime(l * 0.5, c.currentTime, 0.3);
    },
    stop() {
      stopped = true;
      clearTimeout(timer);
      try {
        src.stop();
        lfo.stop();
        wag.stop();
      } catch {}
      try {
        src.disconnect();
        lfo.disconnect();
        wag.disconnect();
        g.disconnect();
      } catch {}
    },
  };
}

function buildHum(c, out) {
  const src = c.createBufferSource();
  src.buffer = noise(c, 'pink');
  src.loop = true;
  const lp = c.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = 420;
  const g = c.createGain();
  g.gain.value = 0.0001;
  src.connect(lp).connect(g).connect(out);

  const o1 = c.createOscillator();
  o1.type = 'sine';
  o1.frequency.value = 60;
  const o2 = c.createOscillator();
  o2.type = 'sine';
  o2.frequency.value = 120;
  const og1 = c.createGain();
  og1.gain.value = 0.0001;
  const og2 = c.createGain();
  og2.gain.value = 0.0001;
  o1.connect(og1).connect(out);
  o2.connect(og2).connect(out);

  const air = c.createBufferSource();
  air.buffer = noise(c, 'white');
  air.loop = true;
  const alp = c.createBiquadFilter();
  alp.type = 'lowpass';
  alp.frequency.value = 1600;
  const ag = c.createGain();
  ag.gain.value = 0.0001;
  air.connect(alp).connect(ag).connect(out);

  src.start();
  o1.start();
  o2.start();
  air.start();
  return {
    set(l) {
      const t = c.currentTime;
      g.gain.setTargetAtTime(l * 3, t, 0.3);
      og1.gain.setTargetAtTime(l * 0.12, t, 0.3);
      og2.gain.setTargetAtTime(l * 0.05, t, 0.3);
      ag.gain.setTargetAtTime(l * 0.08, t, 0.3);
    },
    stop() {
      try {
        src.stop();
        o1.stop();
        o2.stop();
        air.stop();
      } catch {}
      try {
        src.disconnect();
        o1.disconnect();
        o2.disconnect();
        air.disconnect();
        g.disconnect();
        og1.disconnect();
        og2.disconnect();
        ag.disconnect();
      } catch {}
    },
  };
}

const SOUNDS = {
  rain: { build: buildRain, level: 0.16 },
  fire: { build: buildFire, level: 0.34 },
  hum: { build: buildHum, level: 0.2 },
};

// Wire the [data-sound] toolbar buttons. Returns a small control API.
export function initAudio() {
  const buttons = [...document.querySelectorAll('[data-sound]')];
  const active = new Map();
  const state = {};
  const set = (name, on) => {
    const spec = SOUNDS[name];
    if (!spec) return;
    if (on) {
      const c = getContext();
      if (!c) return;
      if (!active.has(name)) {
        const s = spec.build(c, master);
        active.set(name, s);
        s.set(spec.level);
      }
    } else {
      const s = active.get(name);
      if (s) {
        active.delete(name);
        s.stop();
      }
    }
    state[name] = !!on;
    for (const b of buttons)
      if (b.dataset.sound === name) {
        b.classList.toggle('on', !!on);
        b.setAttribute('aria-pressed', on ? 'true' : 'false');
      }
  };
  for (const b of buttons)
    b.addEventListener('click', () => set(b.dataset.sound, !state[b.dataset.sound]));
  return {
    toggle: (name) => set(name, !state[name]),
    set,
    isOn: (name) => !!state[name],
    stopAll: () => Object.keys(state).forEach((n) => set(n, false)),
  };
}

// Short two-tone bell for Pomodoro completion.
export function chime() {
  const c = getContext();
  if (!c) return;
  const t = c.currentTime + 0.02;
  [880, 1318.51].forEach((f, i) => {
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = 'sine';
    o.frequency.value = f;
    const at = t + i * 0.2;
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(0.16, at + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, at + 0.9);
    o.connect(g).connect(c.destination);
    o.start(at);
    o.stop(at + 1);
    o.onended = () => {
      try {
        o.disconnect();
        g.disconnect();
      } catch {}
    };
  });
}
