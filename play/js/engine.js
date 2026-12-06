// ============================================================
//  Q.E.D. — engine: math utils, input, audio (sfx + music)
// ============================================================
export const W = 384, H = 216, TS = 16;

export const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
export const lerp = (a, b, t) => a + (b - a) * t;
export const rnd = (a = 1, b) => b === undefined ? Math.random() * a : a + Math.random() * (b - a);
export const irnd = (a, b) => Math.floor(rnd(a, b + 1));
export const pick = arr => arr[Math.floor(Math.random() * arr.length)];
export const hash = (x, y) => { let h = (x * 374761393 + y * 668265263) | 0; h = (h ^ (h >>> 13)) * 1274126177; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
export const ease = {
  outCubic: t => 1 - Math.pow(1 - t, 3),
  inCubic: t => t * t * t,
  outBack: t => { const c = 1.70158; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); },
  inOut: t => t < .5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2,
  outElastic: t => t === 0 ? 0 : t === 1 ? 1 : Math.pow(2, -10 * t) * Math.sin((t * 10 - .75) * (2 * Math.PI / 3)) + 1,
};

// segment / ray helpers ------------------------------------------------
export function segInter(ax, ay, bx, by, cx, cy, dx, dy) {
  const rx = bx - ax, ry = by - ay, sx = dx - cx, sy = dy - cy;
  const den = rx * sy - ry * sx;
  if (Math.abs(den) < 1e-9) return null;
  const t = ((cx - ax) * sy - (cy - ay) * sx) / den;
  const u = ((cx - ax) * ry - (cy - ay) * rx) / den;
  if (t < 0 || t > 1 || u < 0 || u > 1) return null;
  return { t, u, x: ax + rx * t, y: ay + ry * t };
}
export function segRect(ax, ay, bx, by, x, y, w, h) {
  // does segment touch rect?
  const inside = (px, py) => px >= x && px <= x + w && py >= y && py <= y + h;
  if (inside(ax, ay) || inside(bx, by)) return true;
  return !!(segInter(ax, ay, bx, by, x, y, x + w, y) || segInter(ax, ay, bx, by, x + w, y, x + w, y + h) ||
    segInter(ax, ay, bx, by, x, y + h, x + w, y + h) || segInter(ax, ay, bx, by, x, y, x, y + h));
}
export function distToSeg(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy;
  let t = l2 ? ((px - ax) * dx + (py - ay) * dy) / l2 : 0; t = clamp(t, 0, 1);
  return Math.hypot(px - (ax + dx * t), py - (ay + dy * t));
}

// ============================================================
//  INPUT
// ============================================================
export const input = {
  down: new Set(), pressed: new Set(), released: new Set(),
  mouse: { x: 0, y: 0, sx: 0, sy: 0, down: false, pressed: false, released: false, rdown: false, rpressed: false, moved: 0 },
  pad: { lx: 0, ly: 0, a: false, ap: false, start: false, startp: false, b: false, bp: false },
  lastDevice: 'kb',
  any: false,
};
const KEYMAP = {
  ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down',
  Space: 'jump', KeyZ: 'jump', KeyK: 'jump', KeyC: 'jump',
  KeyH: 'hint', KeyQ: 'clear', KeyR: 'restart', Escape: 'pause', KeyP: 'pause', Enter: 'confirm', KeyE: 'extend', KeyX: 'skip', Tab: 'skip',
  ShiftLeft: 'focus', ShiftRight: 'focus', KeyF: 'focus', KeyM: 'mute',
  Backquote: 'debug', BracketRight: 'dbgnext', BracketLeft: 'dbgprev',
};
const heldCodes = new Set();
addEventListener('keydown', e => {
  const k = KEYMAP[e.code];
  if (k) { heldCodes.add(e.code); if (!input.down.has(k)) input.pressed.add(k); input.down.add(k); e.preventDefault(); }
  input.any = true; input.lastDevice = 'kb'; Audio.unlock();
});
addEventListener('keyup', e => {
  const k = KEYMAP[e.code]; heldCodes.delete(e.code);
  if (k && ![...heldCodes].some(code => KEYMAP[code] === k)) { input.down.delete(k); input.released.add(k); }
});
export function releaseKeys() { heldCodes.clear(); input.down.clear(); }
addEventListener('blur', releaseKeys);
export function bindCanvas(cv, toBuffer) {
  // One finger draws. A second finger on the canvas is ignored until the first lifts.
  let active = null;
  const mv = e => { const p = toBuffer(e.clientX, e.clientY); const m = input.mouse; m.moved += Math.abs(p.x - m.x) + Math.abs(p.y - m.y); m.x = p.x; m.y = p.y; m.sx = e.clientX; m.sy = e.clientY; };
  cv.addEventListener('pointermove', e => { if (active === null || e.pointerId === active) mv(e); });
  cv.addEventListener('pointerdown', e => {
    if (active !== null && e.pointerId !== active) return;
    active = e.pointerId; input.mouse.pid = e.pointerId;
    mv(e); Audio.unlock(); input.any = true;
    input.mouse.touch = e.pointerType === 'touch';
    input.lastDevice = input.mouse.touch ? 'touch' : 'mouse';
    if (e.button === 2) { input.mouse.rdown = true; input.mouse.rpressed = true; }
    else { input.mouse.down = true; input.mouse.pressed = true; }
    try { cv.setPointerCapture(e.pointerId); } catch {}
  });
  const up = e => {
    if (e.pointerId !== active) return; active = null;
    mv(e); if (e.button === 2) input.mouse.rdown = false; else { input.mouse.down = false; input.mouse.released = true; }
  };
  cv.addEventListener('pointerup', up);
  cv.addEventListener('pointercancel', e => { if (e.pointerId === active) active = null; });
  cv.addEventListener('contextmenu', e => e.preventDefault());
}
export function pollPad() {
  let pads;
  try { pads = navigator.getGamepads?.() || []; } catch { pads = []; }
  const p = [...pads].find(Boolean); const pd = input.pad;
  if (!p) { pd.lx = pd.ly = 0; pd.ap = pd.startp = pd.bp = false; pd.a = pd.start = pd.b = false; return; }
  const dz = v => Math.abs(v) < .25 ? 0 : v;
  pd.lx = dz(p.axes[0] || 0) || ((p.buttons[15]?.pressed ? 1 : 0) - (p.buttons[14]?.pressed ? 1 : 0));
  pd.ly = dz(p.axes[1] || 0) || ((p.buttons[13]?.pressed ? 1 : 0) - (p.buttons[12]?.pressed ? 1 : 0));
  const a = !!p.buttons[0]?.pressed, st = !!p.buttons[9]?.pressed, b = !!p.buttons[1]?.pressed;
  pd.ap = a && !pd.a; pd.startp = st && !pd.start; pd.bp = b && !pd.b; pd.a = a; pd.start = st; pd.b = b;
  if (pd.lx || pd.ly || a) { input.lastDevice = 'pad'; input.any = true; }
}
export const btn = {
  left: () => input.down.has('left') || input.pad.lx < -.3,
  right: () => input.down.has('right') || input.pad.lx > .3,
  up: () => input.down.has('up') || input.pad.ly < -.5,
  down: () => input.down.has('down') || input.pad.ly > .5,
  jump: () => input.down.has('jump') || input.pad.a,
  jumpP: () => input.pressed.has('jump') || input.pad.ap,
  confirmP: () => input.pressed.has('confirm') || input.pressed.has('jump') || input.pad.ap || input.mouse.pressed,
  pauseP: () => input.pressed.has('pause') || input.pad.startp,
};
export function endFrameInput() {
  input.pressed.clear(); input.released.clear();
  input.mouse.pressed = input.mouse.released = input.mouse.rpressed = false; input.mouse.moved = 0;
}

// ============================================================
//  AUDIO — tiny chip synth
// ============================================================
const NOTE = { C: 0, 'C#': 1, Db: 1, D: 2, 'D#': 3, Eb: 3, E: 4, F: 5, 'F#': 6, Gb: 6, G: 7, 'G#': 8, Ab: 8, A: 9, 'A#': 10, Bb: 10, B: 11 };
export const midi = s => { const m = /^([A-G][#b]?)(-?\d)$/.exec(s); return m ? NOTE[m[1]] + (+m[2] + 1) * 12 : null; };
const freq = m => 440 * Math.pow(2, (m - 69) / 12);

export const Audio = {
  ctx: null, master: null, mus: null, sfxG: null, musFilter: null, noiseBuf: null,
  vol: { master: .8, music: .55, sfx: .8 }, muted: false,
  track: null, nextTime: 0, step: 0, timer: null, slow: 1,
  unlock() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const C = window.AudioContext || window.webkitAudioContext; if (!C) return;
    const ctx = this.ctx = new C();
    this.master = ctx.createGain(); this.master.connect(ctx.destination);
    const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4; comp.connect(this.master);
    this.musFilter = ctx.createBiquadFilter(); this.musFilter.type = 'lowpass'; this.musFilter.frequency.value = 20000; this.musFilter.connect(comp);
    this.mus = ctx.createGain(); this.mus.connect(this.musFilter);
    this.sfxG = ctx.createGain(); this.sfxG.connect(comp);
    // echo send for music
    const dl = ctx.createDelay(); dl.delayTime.value = .27; const fb = ctx.createGain(); fb.gain.value = .28; const wet = ctx.createGain(); wet.gain.value = .22;
    this.mus.connect(dl); dl.connect(fb); fb.connect(dl); dl.connect(wet); wet.connect(this.musFilter);
    const n = ctx.sampleRate * 1.5; this.noiseBuf = ctx.createBuffer(1, n, ctx.sampleRate);
    const d = this.noiseBuf.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    this.applyVol();
    if (this.pending) { const p = this.pending; this.pending = null; this.play(p); }
  },
  applyVol() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.master.gain.setTargetAtTime(this.muted ? 0 : this.vol.master, t, .05);
    this.mus.gain.setTargetAtTime(this.vol.music * .5, t, .05);
    this.sfxG.gain.setTargetAtTime(this.vol.sfx * .55, t, .05);
    try { localStorage.setItem('qed-vol', JSON.stringify(this.vol)); } catch (e) { }
  },
  setMuffle(amt) { // 0 = clear, 1 = very muffled (pause / slow-mo)
    if (!this.ctx) return; this.musFilter.frequency.setTargetAtTime(lerp(20000, 700, amt), this.ctx.currentTime, .08);
  },
  // ---------- voices ----------
  tone(type, f, t, dur, vol, dest, opt = {}) {
    const ctx = this.ctx, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t);
    if (opt.slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, opt.slide), t + (opt.slideT || dur));
    if (opt.vib) { const l = ctx.createOscillator(), lg = ctx.createGain(); l.frequency.value = opt.vib; lg.gain.value = f * .012; l.connect(lg); lg.connect(o.frequency); l.start(t + .08); l.stop(t + dur + .1); }
    if (opt.detune) o.detune.value = opt.detune;
    const a = opt.a ?? .005, r = opt.r ?? .08;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + a);
    g.gain.setValueAtTime(vol * (opt.sus ?? .7), t + Math.max(a, dur - r));
    g.gain.exponentialRampToValueAtTime(.0001, t + dur + r);
    let node = o;
    if (opt.lp) { const f2 = ctx.createBiquadFilter(); f2.type = 'lowpass'; f2.frequency.value = opt.lp; f2.Q.value = opt.q || 1; o.connect(f2); node = f2; }
    node.connect(g); g.connect(dest);
    o.start(t); o.stop(t + dur + r + .05);
  },
  noise(t, dur, vol, dest, opt = {}) {
    const ctx = this.ctx, s = ctx.createBufferSource(), g = ctx.createGain(), f = ctx.createBiquadFilter();
    s.buffer = this.noiseBuf; f.type = opt.type || 'highpass'; f.frequency.value = opt.f || 6000; f.Q.value = opt.q || .7;
    if (opt.sweep) f.frequency.exponentialRampToValueAtTime(opt.sweep, t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(dest); s.start(t, Math.random()); s.stop(t + dur + .05);
  },
  kick(t, vol, dest) { this.tone('sine', 150, t, .12, vol, dest, { slide: 40, slideT: .12, r: .05, sus: 1 }); },
  // ---------- SFX ----------
  sfx(name, p = 1) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime, d = this.sfxG, T = (...a) => this.tone(...a), N = (...a) => this.noise(...a);
    switch (name) {
      case 'jump': T('square', 300 * p, t, .09, .18, d, { slide: 620 * p, r: .03, lp: 3000 }); break;
      case 'walljump': T('square', 380, t, .08, .16, d, { slide: 760, r: .03, lp: 3000 }); N(t, .06, .12, d, { f: 3000 }); break;
      case 'land': N(t, .07, .18, d, { type: 'lowpass', f: 900 }); break;
      case 'step': N(t, .03, .05, d, { type: 'bandpass', f: 1800 + rnd(600) }); break;
      case 'pin': T('triangle', 880, t, .05, .2, d, { r: .05 }); T('sine', 1320, t + .03, .06, .12, d); break;
      case 'drawStart': T('sine', 520, t, .25, .1, d, { slide: 1040, r: .1 }); break;
      case 'draw': T('square', 620 * p, t, .035, .12, d, { lp: 3600 }); T('triangle', 930 * p, t + .022, .085, .20, d, { r: .08 }); N(t, .065, .13, d, { f: 3200, sweep: 9000 }); break;
      case 'drawFail': T('square', 200, t, .12, .15, d, { slide: 120, lp: 1500 }); T('square', 190, t + .12, .14, .15, d, { slide: 100, lp: 1500 }); break;
      case 'unline': T('triangle', 700, t, .12, .1, d, { slide: 300 }); break;
      case 'extend': T('sawtooth', 220, t, .5, .12, d, { slide: 1760, lp: 3000, r: .3 }); N(t, .5, .12, d, { f: 2000, sweep: 14000 }); break;
      case 'slice': N(t, .22, .35, d, { f: 2500, sweep: 9000 }); T('sawtooth', 1200, t, .15, .15, d, { slide: 200, lp: 5000 }); this.kick(t, .4, d); break;
      case 'stomp': this.kick(t, .5, d); T('square', 500, t, .08, .14, d, { slide: 900 }); break;
      case 'die': N(t, .09, .32, d, { type: 'lowpass', f: 2600, sweep: 250 }); [392, 196].forEach((f,i) => T('square', f, t + i * .055, .06, .15, d, { slide: f * .75, lp: 1500, r: .025 })); break;
      case 'respawn': T('triangle', 440, t, .08, .15, d); T('triangle', 660, t + .06, .08, .15, d); T('triangle', 880, t + .12, .14, .15, d); break;
      case 'laserHum': T('sawtooth', 110, t, .3, .03, d, { lp: 600 }); break;
      case 'receiver': T('square', 523, t, .1, .14, d, { lp: 3000 }); T('square', 784, t + .08, .1, .14, d, { lp: 3000 }); T('square', 1047, t + .16, .22, .14, d, { lp: 3000, r: .3 }); break;
      case 'door': N(t, .5, .2, d, { type: 'lowpass', f: 400 }); T('sawtooth', 80, t, .5, .14, d, { slide: 50, lp: 300 }); break;
      case 'qed': [523, 659, 784, 1047].forEach((f, i) => T('square', f, t + i * .07, .14, .12, d, { lp: 4000, r: .25 })); T('triangle', 262, t, .6, .2, d, { r: .4 }); N(t + .28, .4, .2, d, { f: 7000 }); break;
      case 'fray': T('triangle', 360, t, .055, .13, d, { slide: 190 }); break;
      case 'contact': T('triangle', 1180, t, .035, .11, d, { slide: 790 }); break;
      case 'roomClear': [392, 494, 587].forEach((f,i) => T('triangle', f, t+i*.052, .09, .16, d, { r: .12 })); break;
      case 'phase': [130.8, 138.6, 196 * (p === 3 ? 1.5 : 1)].forEach((f,i) => T('sawtooth', f, t+i*.12, .15, .15, d, {lp: 1700, r:.08})); break;
      case 'lemma': [784, 988, 1175, 1568].forEach((f, i) => T('triangle', f, t + i * .06, .1, .18, d, { r: .15 })); break;
      case 'shoot': T('square', 900, t, .1, .1, d, { slide: 300, lp: 3000 }); break;
      case 'block': T('triangle', 1400, t, .06, .15, d, { slide: 2200 }); N(t, .05, .1, d, { f: 8000 }); break;
      case 'hurt': N(t, .3, .4, d, { type: 'lowpass', f: 2000, sweep: 100 }); this.kick(t, .6, d); break;
      case 'bossHit': this.kick(t, .8, d); N(t, .6, .45, d, { type: 'lowpass', f: 6000, sweep: 100 }); T('sawtooth', 300, t, .5, .2, d, { slide: 50, lp: 2000 }); break;
      case 'charge': T('sawtooth', 100, t, 1.0, .1, d, { slide: 800, lp: 1500, a: .3 }); break;
      case 'boom': this.kick(t, 1, d); N(t, 1.2, .5, d, { type: 'lowpass', f: 1500, sweep: 60 }); break;
      case 'blip': T(p > 1.5 ? 'square' : 'triangle', 200 * p + rnd(20), t, .03, .07, d, { lp: 2500, r: .02 }); break;
      case 'axiomBlip': T('sawtooth', 110 + rnd(30), t, .04, .06, d, { lp: 900, r: .02 }); T('square', 55, t, .04, .05, d, { lp: 500 }); break;
      case 'toast': T('square', 1568, t, .04, .06, d, { lp: 5000 }); T('square', 1175, t + .05, .06, .06, d, { lp: 5000 }); break;
      case 'select': T('square', 660, t, .04, .08, d, { lp: 4000 }); break;
      case 'confirm': T('square', 880, t, .05, .1, d, { lp: 4000 }); T('square', 1320, t + .05, .08, .1, d, { lp: 4000 }); break;
      case 'glitch': for (let i = 0; i < 5; i++) T('square', 100 + rnd(1500), t + i * .025, .025, .06, d, { lp: 3000 }); break;
      case 'whoosh': N(t, .35, .2, d, { type: 'bandpass', f: 600, sweep: 3000, q: 2 }); break;
      case 'rumble': N(t, 1.6, .3, d, { type: 'lowpass', f: 160 }); break;
      case 'stamp': this.kick(t, .7, d); N(t, .15, .35, d, { type: 'lowpass', f: 1200 }); break;
      case 'slowIn': T('sine', 400, t, .3, .1, d, { slide: 160, r: .2 }); break;
      case 'slowOut': T('sine', 160, t, .2, .08, d, { slide: 420, r: .15 }); break;
      case 'spark': T('square', 2000 + rnd(2000), t, .02, .03, d, { lp: 8000 }); break;
    }
  },
  // ---------- MUSIC ----------
  play(name) {
    if (!this.ctx) { this.pending = name; return; }
    if (this.track && this.track.name === name) return;
    const tr = TRACKS[name]; if (!tr) { this.stop(); return; }
    this.stop();
    const t = this.ctx.currentTime, bus = this.ctx.createGain();
    bus.connect(this.mus); bus.gain.setValueAtTime(.0001, t); bus.gain.linearRampToValueAtTime(1, t + .13);
    this.track = { name, ...tr, compiled: compile(tr), bus }; this.step = 0; this.nextTime = t + .025;
    this.timer = setInterval(() => this.tick(), 25);
  },
  stop() {
    if (this.timer) { clearInterval(this.timer); this.timer = null; }
    if (this.track) {
      const bus = this.track.bus, t = this.ctx.currentTime;
      bus.gain.cancelScheduledValues(t); bus.gain.setTargetAtTime(.0001, t, .036);
      setTimeout(() => bus.disconnect(), 240);
    }
    this.track = null; this.pending = null;
  },
  tick() {
    if (!this.ctx || !this.track) return;
    const tr = this.track, sp = 60 / tr.bpm / 4;
    // A throttled background tab can miss minutes of notes. Resume on the beat.
    if (this.nextTime < this.ctx.currentTime - sp) {
      const skipped = Math.ceil((this.ctx.currentTime - this.nextTime) / sp);
      this.step += skipped; this.nextTime += skipped * sp;
    }
    while (this.nextTime < this.ctx.currentTime + .12) {
      const s = this.step % tr.compiled.len;
      for (const ev of tr.compiled.steps[s] || []) this.playEv(ev, this.nextTime, sp);
      this.nextTime += sp; this.step++;
    }
  },
  playEv(ev, t, sp) {
    const d = this.track.bus, dur = ev.len * sp;
    switch (ev.inst) {
      case 'lead': this.tone('square', freq(ev.n), t, dur * .92, .09 * ev.v, d, { vib: 5.5, lp: 3800, a: .01, r: .06, detune: 4 }); break;
      case 'lead2': this.tone('sawtooth', freq(ev.n), t, dur * .92, .06 * ev.v, d, { vib: 5, lp: 2400, a: .02, r: .08 }); break;
      case 'arp': this.tone('square', freq(ev.n), t, sp * .8, .045 * ev.v, d, { lp: 2600, r: .04, sus: .4 }); break;
      case 'bell': this.tone('triangle', freq(ev.n), t, sp * 1.5, .1 * ev.v, d, { r: .4, sus: .3 }); this.tone('sine', freq(ev.n) * 2, t, sp, .03 * ev.v, d, { r: .3 }); break;
      case 'bass': this.tone('triangle', freq(ev.n), t, dur * .9, .22 * ev.v, d, { r: .04 }); this.tone('square', freq(ev.n), t, dur * .6, .04 * ev.v, d, { lp: 500, r: .03 }); break;
      case 'pad': [0, 7, 12].forEach((o, i) => this.tone('sawtooth', freq(ev.n + (ev.ch ? ev.ch[i] ?? o : o)), t, dur, .022 * ev.v, d, { lp: 900, a: dur * .3, r: dur * .3, detune: (i - 1) * 7, sus: .9 })); break;
      case 'kick': this.kick(t, .45 * ev.v, d); break;
      case 'snare': this.noise(t, .14, .22 * ev.v, d, { type: 'bandpass', f: 1800, q: .6 }); this.tone('triangle', 190, t, .06, .12 * ev.v, d, { slide: 120 }); break;
      case 'hat': this.noise(t, ev.open ? .12 : .035, .08 * ev.v, d, { f: 8000 }); break;
      case 'drone': this.tone('sawtooth', freq(ev.n), t, dur, .05 * ev.v, d, { lp: 400, a: dur * .4, r: dur * .4, detune: 6, sus: 1 }); this.tone('sine', freq(ev.n - 12), t, dur, .08 * ev.v, d, { a: dur * .4, r: dur * .4, sus: 1 }); break;
    }
  },
};

// --------- track compiler: tracker strings -> step events ----------
// pattern strings: tokens separated by spaces. Note e.g. A4 ; "-" = hold ; "." = rest ; drums: k s h o(open hat) kh(kick + hat)
function compile(tr) {
  const len = tr.bars * 16, steps = Array.from({length: len}, () => []);
  const push = (i, ev) => steps[i].push(ev);
  for (const ch of tr.ch) {
    const toks = ch.p.trim().split(/\s+/);
    for (let at = 0; at < len; at++) {
      const i = at % toks.length, tok = toks[i];
      if (tok === '-' || tok === '.') continue;
      if (ch.inst === 'drums') {
        for (const c of tok) {
          if (c === 'k') push(at, { inst: 'kick', v: ch.v || 1 });
          if (c === 's') push(at, { inst: 'snare', v: ch.v || 1 });
          if (c === 'h') push(at, { inst: 'hat', v: ch.v || 1 });
          if (c === 'o') push(at, { inst: 'hat', open: 1, v: ch.v || 1 });
        }
        continue;
      }
      let l = 1; while (toks[i + l] === '-') l++;
      const n = midi(tok); if (n == null) continue;
      push(at, { inst: ch.inst, n: n + (ch.tr || 0), len: Math.min(l, len - at), v: ch.v || 1, ch: ch.chord });
    }
  }
  return { steps, len };
}
// helper: build an arpeggio pattern string from chords
function arp(chords, shape, stepsPer = 16) {
  const out = [];
  for (const c of chords) { const ns = c.split(','); for (let i = 0; i < stepsPer; i++) out.push(ns[shape[i % shape.length] % ns.length]); }
  return out.join(' ');
}
function hold(notes, stepsPer = 16) { return notes.map(n => [n, ...Array(stepsPer - 1).fill('-')].join(' ')).join(' '); }
function bassPulse(notes) { return notes.map(n => Array(32).fill(n).join(' ')).join(' '); }

export const TRACKS = {
  press: {
    bpm: 112, bars: 4, ch: [
      { inst: 'bass', p: hold(['D2', 'F2', 'C2', 'A1']) },
      { inst: 'arp', p: arp(['D4,F4,A4','F4,A4,C5','C4,E4,G4','A3,C#4,E4'], [0,2,1,2]), v: .65 },
      { inst: 'drums', p: 'k . . h . . s . k . h . s . . h', v: .75 },
      { inst: 'bell', p: 'A4 - . . . . . . F5 - . . E5 - . . D5 - . . . . . . A4 - . . . . . .', v: .52 }
    ]
  },
  glass: {
    bpm: 88, bars: 4, ch: [
      { inst: 'pad', p: hold(['G2','D3','E3','C3']), v: .8 },
      { inst: 'bell', p: arp(['G4,B4,D5,A5','D4,F#4,A4,E5','E4,G4,B4,F#5','C4,E4,G4,D5'], [0,2,1,3], 8)
        .split(' ').map(n => n + ' .').join(' '), v: .68 },
      { inst: 'bass', p: hold(['G1','D2','E2','C2']), v: .66 }
    ]
  },
  relay: {
    bpm: 104, bars: 4, ch: [
      { inst: 'bass', p: hold(['E2','C2','G1','D2']) },
      { inst: 'arp', p: arp(['E4,G4,B4','C4,E4,G4','G3,B3,D4','D4,F#4,A4'], [0,1,2,1]), v: .67 },
      { inst: 'drums', p: 'k . h . . . h . k . . h s . h .', v: .65 },
      { inst: 'lead', p: '. . . . B4 - - - . . G4 - E4 - . .', v: .42 }
    ]
  },
  title: {
    bpm: 84, bars: 8, ch: [
      { inst: 'pad', p: hold(['A2', 'F2', 'C3', 'G2'], 32), v: 1 },
      { inst: 'bell', p: arp(['A4,C5,E5,B5', 'F4,A4,C5,E5', 'C5,E5,G5,B5', 'G4,B4,D5,F#5'], [0, 1, 2, 3, 2, 1, 0, 3], 32), v: .7 },
      { inst: 'bass', p: hold(['A1', 'A1', 'F1', 'F1', 'C2', 'C2', 'G1', 'G1'], 16) },
      { inst: 'lead', p: 'E5 - - - - - D5 - C5 - - - B4 - - - A4 - - - - - - - - - - - - - - - ' + 'C5 - - - - - B4 - A4 - - - G4 - - - A4 - - - - - - - - - - - - - - - ' + 'E5 - - - G5 - - - F#5 - - - E5 - D5 - E5 - - - - - - - . . . . . . . . ' + 'B4 - - - C5 - D5 - B4 - - - - - - - . . . . . . . . . . . . . . . . ', v: .55 },
    ]
  },
  lab: {
    bpm: 96, bars: 8, ch: [
      { inst: 'arp', p: arp(['A3,C4,E4,G4,B4', 'F3,A3,C4,E4,G4', 'C4,E4,G4,B4,D5', 'E3,G3,B3,D4,F#4'], [0, 2, 1, 3, 2, 4, 3, 1]) },
      { inst: 'bass', p: 'A1 - - - . . A1 . . . A2 - G1 - - - F1 - - - . . F1 . . . F2 - E1 - - - C2 - - - . . C2 . . . G2 - B1 - - - E1 - - - . . E1 . . . B1 - D2 - E2 - ' },
      { inst: 'drums', p: 'k . h . . . h . k . h . . . h h k . h . . . h . k . h . . . o . ', v: .7 },
      { inst: 'lead', p: '. . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . ' + 'E5 - - - - - D5 - C5 - - - D5 - E5 - C5 - - - - - - - . . . . . . . . G5 - - - - - E5 - D5 - - - C5 - D5 - B4 - - - - - - - - - - - . . . . ', v: .6 },
    ]
  },
  action: {
    bpm: 132, bars: 8, ch: [
      { inst: 'bass', p: bassPulse(['D2', 'A#1', 'C2', 'A1']).split(' ').map((n, i) => i % 2 ? (i % 4 === 3 ? n.replace(/\d/, d => +d + 1) : n) : n).join(' ') },
      { inst: 'drums', p: 'k . h . s . h k k . h . s . h h ' },
      { inst: 'arp', p: arp(['D4,F4,A4,D5', 'A#3,D4,F4,A#4', 'C4,E4,G4,C5', 'A3,C#4,E4,A4'], [0, 1, 2, 3, 2, 1], 32), v: .8 },
      { inst: 'lead', p: 'D5 - - - F5 - - - A5 - - - G5 - F5 - E5 - - - - - D5 - E5 - F5 - - - - - D5 - - - C5 - - - A#4 - - - - - - - . . . . . . . . . . . . . . . . ' + 'F5 - - - E5 - - - D5 - - - E5 - F5 - G5 - - - - - A5 - - - - - - - - - E5 - - - C#5 - - - A4 - - - - - - - - - - - - - - - . . . . . . . . ', v: .8 },
    ]
  },
  chase: {
    bpm: 168, bars: 8, ch: [
      { inst: 'bass', p: bassPulse(['E2', 'C2', 'D2', 'B1']) },
      { inst: 'drums', p: 'k h s h k k s h k h s h k k s o ' },
      { inst: 'arp', p: arp(['E4,G4,B4,E5', 'C4,E4,G4,C5', 'D4,F#4,A4,D5', 'B3,D#4,F#4,B4'], [0, 1, 2, 3, 3, 2, 1, 0], 32), v: .9 },
      { inst: 'lead2', p: 'B5 - - - - - - - G5 - - - E5 - - - C6 - - - - - - - B5 - - - G5 - - - A5 - - - - - - - F#5 - - - D5 - - - B5 - - - A5 - G5 - F#5 - - - D#5 - - - ', v: .8 },
    ]
  },
  boss: {
    bpm: 150, bars: 4, ch: [
      { inst: 'bass', p: 'E1 E1 E2 E1 E1 E2 E1 E2 E1 E1 E2 E1 G1 G2 A1 A2 C2 C2 C3 C2 C2 C3 C2 C3 C2 C2 C3 C2 B1 B2 A1 A2 D2 D2 D3 D2 D2 D3 D2 D3 D2 D2 D3 D2 D2 D3 C2 C3 B1 B1 B2 B1 B1 B2 B1 B2 D#2 D#2 D#3 D#2 F#2 F#3 B1 B2 ' },
      { inst: 'drums', p: 'k . h k s . h . k k h . s . h s ' },
      { inst: 'pad', p: hold(['E3', 'C3', 'D3', 'B2'], 16), v: .8, chord: [0, 3, 7] },
      { inst: 'lead', p: 'E5 - - - B4 - E5 - G5 - - - F#5 - E5 - C5 - - - - - - - G5 - - - A5 - - - D5 - - - F#5 - A5 - D6 - - - C6 - B5 - B5 - - - - - - - D#5 - - - F#5 - - - ', v: .85 },
      { inst: 'arp', p: arp(['E4,G4,B4', 'C4,E4,G4', 'D4,F#4,A4', 'B3,D#4,F#4'], [0, 1, 2, 1], 16), v: .7, tr: 12 },
    ]
  },
  axiom: {
    bpm: 60, bars: 4, ch: [
      { inst: 'drone', p: hold(['A2', 'A#2', 'A2', 'G#2'], 16), v: 1 },
      { inst: 'bell', p: '. . . . . . . . E6 . . . . . . . . . . . . . . . . . . . F6 . . . . . . . . . . . E6 . . . . . . . . . . . . . . . . . . . D#6 . . . ', v: .5 },
    ]
  },
  calm: {
    bpm: 76, bars: 8, ch: [
      { inst: 'pad', p: hold(['C3', 'A2', 'F2', 'G2'], 32), v: .9, chord: [0, 4, 7] },
      { inst: 'bell', p: arp(['C5,E5,G5,B5', 'A4,C5,E5,G5', 'F4,A4,C5,E5', 'G4,B4,D5,F5'], [0, 2, 1, 3], 32), v: .5 },
      { inst: 'bass', p: hold(['C2', 'A1', 'F1', 'G1'], 32), v: .8 },
    ]
  },
};

// How long a line stays up, in frames. Short quips stay snappy; long lines and
// punchlines (the last sentence of a multi-sentence line) get extra time.
export function readFrames(text, weight = 1) {
  const t = String(text), words = t.split(/\s+/).filter(Boolean).length;
  const sentences = (t.match(/[.!?…](\s|$)/g) || []).length;
  const secs = 1.3 + words * .3 + Math.max(0, sentences - 1) * .55 + (/[?!]\s*$/.test(t) ? .3 : 0);
  return Math.round(Math.max(2.2, secs) * weight * 60);
}
