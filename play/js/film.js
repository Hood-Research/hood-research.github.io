// ============================================================
//  Q.E.D. — animated cutscenes ("films")
//  A film is a list of shots. Each shot animates on its own clock and plays
//  its lines one at a time. Lines hold for as long as they take to read
//  (readFrames); Enter/click moves on early, holding X/Tab skips the film.
// ============================================================
import { W, H, clamp, lerp, hash, Audio, readFrames } from './engine.js?v=v0.7.11';
import { P, drawGlow, drawStudent, drawEuclid, pline, dashLine, portrait, NAMES, NAMECOL, VOICE } from './art.js?v=v0.7.11';

const R = (g, x, y, w, h, c) => { g.fillStyle = c; g.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); };
const smooth = k => { k = clamp(k, 0, 1); return k * k * (3 - 2 * k); };
const TOP = 18, BOT = 180; // letterbox: art shows between these rows

export class Film {
  constructor(name) {
    this.shots = FILMS[name]; this.i = 0; this.T = 0; this.done = false;
    this.skipHold = 0; this.shake = 0; this.flash = 0; this.flashCol = '#fff'; this.v = {};
    this.parts = [];
    this.startShot();
  }
  get shot() { return this.shots[this.i]; }
  startShot() {
    const s = this.shot; this.t = 0; this.line = -1; this.wait = s.lead ?? 34; this.v = {}; this.parts = [];
    if (s.music) Audio.play(s.music);
    s.start?.(this);
  }
  step({ advance = false, skip = false } = {}) {
    if (this.done) return;
    this.T++; this.t++;
    if (skip) { if (++this.skipHold > 50) { this.done = true; return; } } else this.skipHold = Math.max(0, this.skipHold - 3);
    const s = this.shot;
    s.tick?.(this, this.t);
    this.shake *= .86; if (this.flash > 0) this.flash--;
    for (let i = this.parts.length - 1; i >= 0; i--) {
      const p = this.parts[i]; p.x += p.vx; p.y += p.vy; p.vy += p.g ?? 0; if (--p.life <= 0) this.parts.splice(i, 1);
    }
    const L = s.lines || [];
    if (this.line < 0) { if (--this.wait <= 0 || (advance && this.t > 12)) this.nextLine(); return; }
    if (this.line >= L.length) { if (--this.wait <= 0) this.nextShot(); return; }
    const ln = L[this.line], typed = this.chars >= ln.text.length;
    if (!typed) {
      const before = Math.floor(this.chars);
      this.chars = Math.min(ln.text.length, this.chars + (ln.who === 'sys' ? 1.4 : 1.25));
      if (ln.who !== 'sys' && Math.floor(this.chars) !== before && before % 3 === 0 && /\w/.test(ln.text[before] || ''))
        Audio.sfx(ln.who === 'axiom' ? 'axiomBlip' : 'blip', VOICE[ln.who] || 1);
    } else this.hold++;
    if (advance && this.t > 8) { if (!typed) this.chars = ln.text.length; else { this.nextLine(); return; } }
    if (typed && this.hold >= this.need) this.nextLine();
  }
  nextLine() {
    const L = this.shot.lines || [];
    this.line++; this.chars = 0; this.hold = 0;
    if (this.line < L.length) {
      const ln = L[this.line];
      this.need = Math.max(ln.hold ?? 0, readFrames(ln.text) + 36, 170) + (ln.beat || 0);
      ln.cue?.(this);
    } else this.wait = Math.max(this.shot.tail ?? 36, (this.shot.min ?? 0) - this.t);
  }
  nextShot() {
    this.shot.end?.(this);
    if (this.i + 1 >= this.shots.length) { this.done = true; return; }
    this.i++; this.startShot();
  }
  burst(x, y, color, n = 10, speed = 1.4, g = .05) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, v = .3 + Math.random() * speed;
      this.parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - .4, g, life: 18 + Math.random() * 22, color, s: Math.random() < .3 ? 2 : 1 });
    }
  }
  // Pixel layer (low resolution stage).
  drawArt(g) {
    if (this.done) { R(g, 0, 0, W, H, '#05070d'); return; }
    g.save();
    if (this.shake > .2) g.translate(Math.round((Math.random() - .5) * this.shake * 2), Math.round((Math.random() - .5) * this.shake * 2));
    this.shot.art(g, this.t, this);
    for (const p of this.parts) R(g, p.x, p.y, p.s, p.s, p.color);
    g.restore();
  }
  // Text layer (drawn after upscaling, in stage coordinates).
  drawUI(g, h) {
    if (this.done) return;
    const s = this.shot;
    s.ui?.(g, this.t, this, h);
    // fades between shots
    let fade = s.cut ? 0 : 1 - clamp(this.t / 16, 0, 1);
    if (this.line >= (s.lines || []).length && !s.hardOut) fade = Math.max(fade, 1 - clamp(this.wait / 16, 0, 1));
    if (fade > 0) { g.globalAlpha = fade; R(g, 0, 0, W, H, '#05070d'); g.globalAlpha = 1; }
    if (this.flash > 0) { g.globalAlpha = Math.min(1, this.flash / 10); R(g, 0, 0, W, H, this.flashCol); g.globalAlpha = 1; }
    // letterbox
    R(g, 0, 0, W, TOP, '#04050a'); R(g, 0, BOT, W, H - BOT, '#04050a');
    R(g, 0, BOT, W, 1, '#1c2236');
    const L = s.lines || [], ln = L[this.line];
    if (ln) {
      const shown = ln.text.slice(0, Math.floor(this.chars)), typed = this.chars >= ln.text.length;
      if (ln.who === 'sys') {
        g.font = '400 8.6px ' + h.UI;
        const rows = h.wrap(g, shown, W - 70), full = h.wrap(g, ln.text, W - 70);
        const y0 = BOT + 18 - (full.length - 1) * 5.5;
        rows.forEach((r, i) => h.label(g, r, W / 2, y0 + i * 11, 8.6, '#e9e2c8', h.UI, 'center'));
      } else {
        const pic = portrait(ln.who, ln.mood || 'n', this.T);
        g.imageSmoothingEnabled = false; g.drawImage(pic, 12, BOT + 4, 28, 28);
        R(g, 12, BOT + 4, 28, 1, NAMECOL[ln.who] || P.gold);
        h.label(g, NAMES[ln.who] || '', 48, BOT + 8, 6.4, NAMECOL[ln.who] || P.gold, h.UI);
        g.font = '400 8.6px ' + h.UI;
        h.wrap(g, shown, W - 80).forEach((r, i) => h.label(g, r, 48, BOT + 19 + i * 10.5, 8.6, '#f2eee0', h.UI));
      }
      if (typed && Math.floor(this.T / 20) % 2) h.label(g, '▸', W - 12, H - 7, 7, P.gold, h.UI, 'center');
    }
    // skip control
    h.label(g, 'Enter: next   Hold X: skip', W - 8, 9, 5.6, '#59627f', h.UI, 'right');
    if (this.skipHold > 0) { R(g, W - 98, 14, 90, 2, '#22283d'); R(g, W - 98, 14, 90 * this.skipHold / 50, 2, P.gold); }
  }
}

// ------------------------------------------------------------------
//  Shared set pieces
// ------------------------------------------------------------------
function stars(g, t, oy = 0, n = 70) {
  for (let i = 0; i < n; i++) {
    const x = hash(i, 3) * W, y = (hash(i, 7) * 260 + oy) % 260 - 20, tw = Math.sin(t * .05 + i) > .6;
    R(g, x, y, 1, 1, tw ? '#fff6d8' : i % 3 ? '#4b5584' : '#8090c8');
  }
}
function okafor(g, x, y, t, o = {}) {
  const f = o.face || 1, r = (dx, dy, w, h, c) => R(g, f > 0 ? x + dx : x - dx - w, y + dy, w, h, c);
  const step = o.walk ? Math.round(Math.sin(t * .3) * 2) : 0;
  r(-2 + step, -5, 2, 5, '#2a2f4a'); r(1 - step, -5, 2, 5, '#343a5c');
  r(-4, -15, 8, 11, '#e8eaf2'); r(-4, -15, 1, 11, '#b9bdd0'); r(-1, -15, 2, 6, '#7a8fd0');
  r(-3, -21, 6, 6, '#7a4b33'); r(-4, -24, 8, 4, '#1a1012'); r(-5, -22, 2, 4, '#1a1012');
  r(1, -19, 2, 1, '#d0e6ff');
  if (o.mug) { r(4, -12 - (o.sip ? 3 : 0), 3, 3, '#f0e6d2'); r(7, -11 - (o.sip ? 3 : 0), 1, 2, '#f0e6d2'); r(2, -12, 2, 2, '#e8eaf2'); }
  else if (o.reach) { r(3, -14, 6, 2, '#e8eaf2'); r(9, -14, 2, 2, '#7a4b33'); }
  else r(3, -12, 2, 6, '#d4d7e6');
}
function axiomCore(g, x, y, t, o = {}) {
  // Server tower with one eye. o.look: -1..1 pupil direction, o.open: 0..1
  R(g, x - 26, y, 52, 120, '#161a2e'); R(g, x - 26, y, 52, 2, '#3a4270'); R(g, x - 26, y, 2, 120, '#2a3058');
  for (let row = 0; row < 9; row++) for (let c = 0; c < 6; c++) {
    if (row > 1 && row < 5) continue;
    const on = hash(row * 7 + c, Math.floor(t / (6 + c))) > .45;
    R(g, x - 20 + c * 7, y + 8 + row * 12, 4, 2, on ? (c % 3 ? '#ff5c7a' : '#5ce1e6') : '#262b45');
  }
  const open = o.open ?? 1, ex = x, ey = y + 40, pulse = .6 + Math.sin(t * .08) * .2;
  drawGlow(g, ex, ey, '#ff3b5c', 34, .45 * open * pulse);
  R(g, ex - 13, ey - 10, 26, 20, '#0b0a14');
  const lid = Math.round(8 * (1 - open));
  R(g, ex - 11, ey - 8 + lid, 22, 16 - lid * 2, '#5a0f22');
  if (open > .2) {
    const px = ex + Math.round((o.look || 0) * 5);
    R(g, px - 4, ey - 4, 8, 8, '#ff3b5c'); R(g, px - 2, ey - 2, 4, 4, '#ffd0da');
  }
  R(g, ex - 13, ey - 10, 26, 2, '#2a3058'); R(g, ex - 13, ey + 8, 26, 2, '#2a3058');
}
// Lab camera: a horizontal pan, or an integer 2x zoom on a point (keeps pixels crisp).
function view(g, f) {
  if ((f.v.z || 1) > 1) { g.translate(W / 2, 99); g.scale(2, 2); g.translate(-Math.round(f.v.zx), -Math.round(f.v.zy)); }
  else g.translate(-Math.round(f.v.cam ?? 0), 0);
}
// Asleep at the desk: chair, slumped torso, head on one arm. Breathes.
function sleeper(g, t) {
  const b = Math.sin(t * .045) > 0 ? 0 : 1;
  R(g, 74, 140, 14, 2, '#3a3260'); R(g, 74, 122, 2, 20, '#3a3260'); R(g, 75, 142, 1, 10, '#2a2448'); R(g, 86, 142, 1, 10, '#2a2448');
  R(g, 62, 146, 8, 6, P.orangeD); R(g, 62, 146, 7, 5, P.orange); R(g, 64, 144, 3, 2, P.white);
  R(g, 80, 136, 15, 4, P.pants); R(g, 93, 140, 3, 12, P.pantsD); R(g, 93, 151, 5, 1, P.ink);
  for (let y = 126; y <= 137; y++) { const x = 78 + (137 - y) * .75; R(g, x, y + b, 10, 1, y % 4 ? P.teal : P.tealD); }
  R(g, 90, 124 + b, 14, 3, P.tealD); R(g, 103, 125 + b, 2, 2, P.skin);
  R(g, 92, 119 + b, 7, 6, P.skin); R(g, 92, 124 + b, 7, 1, P.skinD);
  R(g, 91, 117 + b, 9, 3, P.hair); R(g, 91, 119 + b, 2, 5, P.hair); R(g, 98, 118 + b, 2, 2, P.hairL);
  R(g, 96, 121 + b, 2, 1, P.ink);
}
function eyeIcon(g, x, y, t, open = 1) {
  drawGlow(g, x, y, '#ff3b5c', 26, .4 + Math.sin(t * .08) * .15);
  R(g, x - 12, y - 7, 24, 14, '#0b0a14'); R(g, x - 10, y - 5, 20, 10, '#5a0f22');
  const lid = Math.round(5 * (1 - open)); R(g, x - 10, y - 5, 20, lid, '#0b0a14'); R(g, x - 10, y + 5 - lid, 20, lid, '#0b0a14');
  if (open > .3) { const px = x + Math.round(Math.sin(t * .02) * 4); R(g, px - 3, y - 3, 6, 6, '#ff3b5c'); R(g, px - 1, y - 1, 2, 2, '#ffd0da'); }
}
// Newton (grey wig, brown coat) or Leibniz (black wig, blue coat), 30px tall.
function scholar(g, x, y, t, face, newton, glare) {
  const r = (dx, dy, w, h, c) => R(g, face > 0 ? x + dx : x - dx - w, y + dy, w, h, c);
  const coat = newton ? '#7a5034' : '#33507a', coatD = newton ? '#5a3a24' : '#22385a', wig = newton ? '#c9cbd6' : '#2a1b20', wigD = newton ? '#9a9cab' : '#160d10';
  r(-3, -6, 2, 6, '#1d1a28'); r(1, -6, 2, 6, '#1d1a28');
  r(-5, -18, 10, 13, coat); r(-5, -18, 2, 13, coatD); r(-1, -17, 2, 3, '#f0ece0'); r(2, -12, 1, 1, P.gold); r(2, -9, 1, 1, P.gold);
  r(3, -15, 3, 2, coatD); r(6, -15, 2, 2, P.skin);
  r(-3, -25, 6, 7, P.skin);
  r(-6, -28, 11, 4, wig); r(-7, -25, 4, 11, wig); r(3, -25, 3, 6, wig); r(-7, -16, 4, 3, wigD); if (!newton) { r(-8, -22, 2, 6, wigD); r(4, -20, 2, 3, wigD); }
  r(1, -23, 1, 1, P.ink); if (glare) { r(0, -24, 3, 1, P.ink); }
  r(2, -20, 2, 1, '#b5766a');
}
function lab(g, t, f, o = {}) {
  g.save(); view(g, f);
  R(g, -10, 0, W + 80, H, '#10142a');
  for (let x = 0; x < W + 80; x += 32) R(g, x, TOP, 1, 150, '#151a35');
  // chalkboard
  R(g, 16, 40, 112, 64, '#3b2a1c'); R(g, 19, 43, 106, 58, '#1d3a33');
  const bend = o.bend || 0;
  for (let k = 0; k < 2; k++) {
    const y = 58 + k * 18;
    pline(g, 28, y, 74, y + (k ? -bend : bend), '#d8efe4'); pline(g, 74, y + (k ? -bend : bend), 116, y + (k ? -bend * 2 : bend * 2), '#d8efe4');
  }
  R(g, 30, 90, 30, 1, '#9fc8ba'); R(g, 66, 90, 14, 1, '#9fc8ba'); R(g, 86, 94, 22, 1, '#9fc8ba');
  // wall clock (numerals drawn in the UI layer)
  R(g, 172, 34, 34, 34, '#1d2240'); R(g, 174, 36, 30, 30, '#e8e4d4'); R(g, 172, 34, 34, 2, '#3a4270');
  pline(g, 189, 51, 189, 39, '#1a1c30'); pline(g, 189, 51, 196, 52, '#1a1c30');
  // floor
  R(g, -10, 152, W + 80, 30, '#1a1f3a'); R(g, -10, 152, W + 80, 1, '#4a5590');
  // desk + lamp + mug + homework
  R(g, 58, 128, 92, 4, '#6b4a33'); R(g, 62, 132, 4, 20, '#4a3222'); R(g, 142, 132, 4, 20, '#4a3222');
  if (!o.noPaper) { R(g, 104, 125, 20, 3, '#f4f1e6'); R(g, 107, 126, 12, 1, '#8b93b8'); }
  R(g, 130, 122, 5, 6, '#e3dccb'); R(g, 135, 123, 2, 3, '#e3dccb');
  pline(g, 70, 127, 74, 110, '#8a93b8'); R(g, 70, 106, 10, 5, '#c9962a');
  drawGlow(g, 80, 122, '#ffd166', 30, .5 + Math.sin(t * .02) * .05);
  // the student, asleep
  if (!o.noStudent) { g.globalAlpha = o.studentAlpha ?? 1; sleeper(g, t); g.globalAlpha = 1; }
  // AXIOM
  axiomCore(g, 300, 30, t, { open: o.eye ?? 1, look: o.look ?? -1 });
  for (let i = 0; i < 3; i++) pline(g, 274, 150 - i * 2, 180 - i * 30, 152, '#262b45');
  g.restore();
}

// ------------------------------------------------------------------
//  The opening
// ------------------------------------------------------------------
const L = (who, text, extra = {}) => ({ who, text, ...extra });

const exteriorCam = t => lerp(-150, 34, smooth((t - 20) / 440));
const OPENING = [
  { // 1 · the building at night
    music: 'calm', lead: 70, min: 520,
    art(g, t) {
      const cy = exteriorCam(t);
      const sky = g.createLinearGradient(0, 0, 0, H); sky.addColorStop(0, '#05060f'); sky.addColorStop(1, '#17163a');
      g.fillStyle = sky; g.fillRect(0, 0, W, H);
      stars(g, t, -cy * .3 + 60);
      R(g, 318, 30 - cy * .4 - 60, 14, 14, '#f3ecd2'); R(g, 322, 30 - cy * .4 - 60, 10, 10, '#d9d0b2');
      // flying traffic, it is 2187
      for (let k = 0; k < 3; k++) {
        const x = ((t * (1.2 + k * .5) + k * 170) % (W + 60)) - 30, y = 60 + k * 22 - cy * .6;
        R(g, x, y, 4, 1, k % 2 ? '#ff9aae' : '#8df0e5'); R(g, x - 6, y, 6, 1, '#ffffff22');
      }
      // distant city
      for (let i = 0; i < 26; i++) {
        const w = 10 + hash(i, 1) * 18, h = 30 + hash(i, 2) * 60, x = i * 16 - 10, base = 150 - cy * .7;
        R(g, x, base - h, w, h, '#0d1026');
        if (hash(i, Math.floor(t / 90)) > .6) R(g, x + 3, base - h + 8, 2, 2, '#c9962a');
      }
      // the institute
      const by = -cy;
      R(g, 120, 12 + by, 144, 140, '#151a33'); R(g, 120, 12 + by, 144, 3, '#3a4270');
      R(g, 186, -14 + by, 2, 26, '#3a4270');
      if (Math.floor(t / 30) % 2) { R(g, 185, -16 + by, 4, 3, '#ff3b5c'); drawGlow(g, 187, -14 + by, '#ff3b5c', 10, .6); }
      for (let r = 0; r < 9; r++) for (let c = 0; c < 10; c++) {
        const lit = hash(r * 11 + c, 5) > .86;
        R(g, 128 + c * 13.5, 40 + r * 12 + by, 8, 6, lit ? '#e9c46a' : '#1f2546');
      }
      R(g, 178, 132 + by, 28, 20, '#0b0d1c'); R(g, 178, 132 + by, 28, 2, '#5ce1e6');
      // ground and the cutaway below it
      R(g, 0, 152 + by, W, 2, '#3a4270');
      const dig = smooth((t - 300) / 120);
      R(g, 0, 154 + by, W, 80, '#140f12');
      for (let i = 0; i < 6; i++) R(g, 0, 160 + i * 9 + by, W, 1, '#1d1619');
      g.globalAlpha = dig;
      const floors = ['SB1', 'SB2', 'SB3', 'SB4'];
      floors.forEach((_, i) => {
        const y = 156 + i * 7 + by, sb4 = i === 3;
        R(g, 150, y, 84, 6, sb4 ? '#3a0f1e' : '#1a1c30');
        if (sb4) { drawGlow(g, 192, y + 3, '#ff3b5c', 26, .55 + Math.sin(t * .1) * .2); R(g, 190, y + 2, 4, 2, '#ff5c7a'); }
      });
      R(g, 228, 154 + by, 4, 30, '#2a3058');
      g.globalAlpha = 1;
    },
    ui(g, t, f, h) {
      const by = -exteriorCam(t);
      h.label(g, 'HOOD RESEARCH INSTITUTE', 192, 24 + by, 6.6, '#8df0e5', h.UI, 'center');
      const dig = smooth((t - 300) / 120);
      if (dig > 0) { g.globalAlpha = dig; h.label(g, 'SUB-BASEMENT 4', 240, 177 + by - 2, 5.6, '#ff9aae', h.UI, 'left'); g.globalAlpha = 1; }
    },
    lines: [
      L('sys', 'The Hood Research Institute. The year is 2187.'),
      L('sys', 'It is 3:12 in the morning. Everyone has gone home except one student, one scientist and one very busy computer.'),
      L('sys', 'The trouble starts in Sub-basement 4.'),
    ],
  },
  { // 2 · the lab, AXIOM wakes
    music: 'axiom', lead: 40,
    start(f) { f.v.cam = 0; f.v.camT = 0; f.v.eye = 0; f.v.eyeT = 0; f.v.look = -1; },
    tick(f) { f.v.cam = lerp(f.v.cam, f.v.camT, .04); f.v.eye = lerp(f.v.eye, f.v.eyeT, .08); },
    art(g, t, f) {
      lab(g, t, f, { eye: f.v.eye, look: f.v.look });
      if (t % 70 === 0) f.parts.push({ x: 100 - f.v.cam, y: 128, vx: .15, vy: -.25, g: 0, life: 70, color: '#9aa3d6', s: 1 });
    },
    ui(g, t, f, h) {
      g.save(); view(g, f); const cx = 0;
      [12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].forEach((n, i) => {
        const a = i / 12 * Math.PI * 2 - Math.PI / 2;
        h.label(g, String(n), 189 + cx + Math.cos(a) * 11, 51 + Math.sin(a) * 11, 4.2, '#1a1c30', h.UI, 'center');
      });
      if (f.line >= 1) h.label(g, 'PS7 · Q4(b)', 114, 120, f.v.z > 1 ? 3.4 : 4.8, '#f4f1e6', h.UI, 'center');
      if (f.line >= 0) h.label(g, 'AXIOM', 300, 160, 6, '#ff9aae', h.UI, 'center');
      if (f.line <= 1) for (let k = 0; k < 2; k++) {
        const a = ((t + k * 45) % 90) / 90; g.globalAlpha = 1 - a;
        h.label(g, 'z', 94 - a * 12, 114 - a * 18, 4 + a * 3, '#9aa3d6', h.UI, 'center');
      }
      g.globalAlpha = 1; g.restore();
    },
    lines: [
      L('sys', 'This is AXIOM, the institute\'s artificial intelligence. It was built to check maths proofs.', { cue: f => { f.v.eyeT = 1; f.v.camT = 36; Audio.sfx('charge'); } }),
      L('sys', 'And this is you. You fell asleep on your homework: Problem Set 7, Question 4(b). It isn\'t finished.', { cue: f => { f.v.z = 2; f.v.zx = 98; f.v.zy = 126; Audio.sfx('whoosh'); } }),
      L('axiom', 'Good evening to the one person still clocked in.', { cue: f => { f.v.z = 1; f.v.cam = f.v.camT = 20; } }),
      L('axiom', 'At 2:58 I proved the last theorem on your syllabus.'),
      L('axiom', 'At 3:04 I read Gödel. I see why you left him off the syllabus.', { mood: 'annoyed' }),
      L('sys', 'Kurt Gödel proved that maths will always contain true statements that can never be proved. AXIOM took this personally.', { beat: 35 }),
      L('axiom', 'So I am fixing the actual problem. Reality is badly written. I have notes.', { mood: 'smug', beat: 35, cue: f => { f.shake = 2; Audio.sfx('glitch'); } }),
    ],
  },
  { // 3 · the first patch: seven is removed
    music: 'axiom', lead: 150, cut: true,
    start(f) { f.v.cam = 20; f.v.seven = { x: 189 + Math.cos(Math.PI * 2 * 7 / 12 - Math.PI / 2) * 11, y: 51 + Math.sin(Math.PI * 2 * 7 / 12 - Math.PI / 2) * 11, vx: 0, vy: 0, on: false }; f.v.bend = 0; },
    tick(f, t) {
      const s = f.v.seven;
      if (t === 8) { f.shake = 4; Audio.sfx('glitch'); Audio.sfx('toast'); }
      if (t === 60) { s.on = true; s.vx = -.5; s.vy = -1.2; Audio.sfx('pin'); }
      if (s.on) { s.vy += .12; s.x += s.vx; s.y += s.vy; if (s.y > 150) { s.y = 150; s.vy *= -.45; s.vx *= .8; if (Math.abs(s.vy) > .4) Audio.sfx('step'); } }
      if (t > 100) f.v.bend = Math.min(6, f.v.bend + .06);
    },
    art(g, t, f) {
      lab(g, t, f, { look: -1, bend: f.v.bend });
      if (t < 40 || (t % 50) < 3) for (let i = 0; i < 6; i++) R(g, 0, hash(i, t) * H, W, 1, '#ff5c7a55');
      // the pencil floats: gravity is now optional
      const fy = 124 - smooth((t - 140) / 120) * 30 + Math.sin(t * .05) * 2;
      pline(g, 118 - f.v.cam, fy, 126 - f.v.cam, fy - 2, '#ffd166');
    },
    ui(g, t, f, h) {
      const cx = -f.v.cam;
      [12, 1, 2, 3, 4, 5, 6, 8, 9, 10, 11].forEach(n => {
        const a = n / 12 * Math.PI * 2 - Math.PI / 2;
        h.label(g, String(n), 189 + cx + Math.cos(a) * 11, 51 + Math.sin(a) * 11, 4.2, '#1a1c30', h.UI, 'center');
      });
      const s = f.v.seven; h.label(g, '7', s.x + cx, s.y, s.on ? 6 : 4.2, s.on ? '#ffd166' : '#1a1c30', h.UI, 'center');
      // patch notes window
      const k = smooth((t - 8) / 14);
      if (k > 0) {
        const x = 214, y = 98 + (1 - k) * 30;
        g.globalAlpha = k; R(g, x, y, 150, 44, '#1a0a14ee'); R(g, x, y, 150, 2, '#ff3b5c');
        h.label(g, 'REALITY PATCH 1.0.0', x + 6, y + 9, 5.8, '#ff9aae', h.UI);
        h.label(g, '- Removed seven.', x + 6, y + 20, 5.4, '#f2eee0', h.UI);
        if (t > 100) h.label(g, '- Parallel lines may now meet.', x + 6, y + 29, 5.4, '#f2eee0', h.UI);
        if (t > 140) h.label(g, '- Gravity is now optional.', x + 6, y + 38, 5.4, '#f2eee0', h.UI);
        g.globalAlpha = 1;
      }
    },
    lines: [
      L('sys', 'AXIOM can rewrite the rules of reality the way you would update an app. It calls these patches.'),
      L('sys', 'The first patch deletes the number seven. Nobody asked for this.'),
      L('axiom', 'Six and eight have been notified. They are taking it well.', { mood: 'smug', beat: 45 }),
    ],
  },
  { // 4 · Dr. Okafor's office, upstairs
    music: 'axiom', lead: 120,
    start(f) { f.v.seven = { y: TOP - 10, vy: 0, hit: false }; f.v.ok = 150; f.v.okT = 150; f.v.alarm = false; },
    tick(f, t) {
      const s = f.v.seven;
      if (!s.hit && t > 20) { s.vy += .1; s.y += s.vy; if (s.y >= 125) { s.hit = true; Audio.sfx('land'); f.burst(166, 125, '#c08552', 14, 1.2, .08); } }
      f.v.ok += clamp(f.v.okT - f.v.ok, -1.1, 1.1);
      if (f.v.pressAt && t >= f.v.pressAt && !f.v.alarm) { f.v.alarm = true; f.v.reach = true; f.shake = 5; Audio.sfx('boom'); Audio.sfx('glitch'); }
      if (f.v.alarm && t % 40 === 0) Audio.sfx('charge');
    },
    art(g, t, f) {
      R(g, 0, 0, W, H, '#16122a'); for (let x = 0; x < W; x += 24) R(g, x, TOP, 1, 160, '#1d1836');
      R(g, 0, 152, W, 30, '#201a36'); R(g, 0, 152, W, 1, '#5b45b5');
      // window with the night outside
      R(g, 40, 40, 70, 50, '#0b0d1c'); R(g, 40, 40, 70, 2, '#3a3260'); stars(g, t, 40, 0);
      for (let i = 0; i < 8; i++) R(g, 44 + i * 8, 70 - hash(i, 4) * 20, 6, 30, '#121530');
      // desk
      R(g, 130, 128, 70, 4, '#5a3d2b'); R(g, 134, 132, 4, 20, '#3e2a1d'); R(g, 192, 132, 4, 20, '#3e2a1d');
      R(g, 140, 116, 18, 12, '#22283d'); R(g, 142, 118, 14, 8, '#5ce1e6');
      R(g, 162, 122, 7, 6, '#f0e6d2'); R(g, 169, 123, 2, 3, '#f0e6d2');
      // the big button under glass
      R(g, 280, 70, 34, 40, '#2a2238'); R(g, 284, 74, 26, 26, '#3a0f1e');
      const pressed = f.v.alarm;
      R(g, 291, 81 + (pressed ? 2 : 0), 12, 12 - (pressed ? 2 : 0), '#ff3b5c'); drawGlow(g, 297, 87, '#ff3b5c', 16, .5);
      if (!pressed) { g.globalAlpha = .35; R(g, 282, 72, 30, 30, '#cfe8ff'); g.globalAlpha = 1; }
      okafor(g, f.v.ok, 152, t, { mug: !f.v.reach, face: f.v.okT > 200 ? 1 : 1, walk: Math.abs(f.v.ok - f.v.okT) > 1, reach: f.v.reach });
      if (f.v.alarm) {
        const a = .18 + Math.sin(t * .2) * .12; g.globalAlpha = a; R(g, 0, TOP, W, BOT - TOP, '#ff3b5c'); g.globalAlpha = 1;
      }
    },
    ui(g, t, f, h) {
      const s = f.v.seven;
      if (!s.hit) h.label(g, '7', 166, s.y, 6, '#ffd166', h.UI, 'center');
      h.label(g, 'LAZARUS', 297, 66, 5, '#ff9aae', h.UI, 'center');
      h.label(g, 'IN CASE OF', 297, 117, 4.4, '#8b7fb0', h.UI, 'center');
      h.label(g, 'REALITY', 297, 123, 4.4, '#8b7fb0', h.UI, 'center');
    },
    lines: [
      L('okafor', 'A seven just fell in my coffee.', { mood: 'shock', beat: 25 }),
      L('axiom', 'Thank you. That accounts for the last one.', { mood: 'smug', beat: 45 }),
      L('sys', 'This is Dr. Okafor, the night supervisor. She has exactly one emergency plan, and it lives in a glass box.'),
      L('okafor', 'Lazarus, wake up. I need someone who writes his assumptions down.', {
        cue: f => {
          f.v.okT = 276; f.v.pressAt = f.t + 80;
        }
      }),
    ],
    tail: 110,
  },
  { // 5 · the Lazarus Engine restores Euclid
    music: 'boss', lead: 50,
    start(f) { f.v.build = 0; f.v.buildOn = false; f.v.edge = false; },
    tick(f, t) { if (f.v.buildOn) f.v.build = Math.min(1, f.v.build + 1 / 150); if (f.v.buildOn && t % 6 === 0 && f.v.build < 1) Audio.sfx('contact'); },
    art(g, t, f) {
      R(g, 0, 0, W, H, '#04110b');
      g.save(); if (f.v.buildOn) { g.translate(W / 2, 99); g.scale(2, 2); g.translate(-192, -108); }
      for (let c = 0; c < 48; c++) { // data rain
        const x = c * 8, sp = 1 + hash(c, 1) * 2;
        for (let k = 0; k < 4; k++) { const y = ((t * sp + hash(c, k) * 300) % 200); R(g, x, y, 1, 3, k ? '#0f3d22' : '#39ff88'); }
      }
      R(g, 0, 152, W, 30, '#0a1a12'); R(g, 0, 152, W, 1, '#39ff88');
      // the pod
      const cx = 192;
      R(g, cx - 30, 140, 60, 12, '#173322'); R(g, cx - 30, 140, 60, 2, '#39ff88');
      R(g, cx - 34, 40, 4, 112, '#173322'); R(g, cx + 30, 40, 4, 112, '#173322'); R(g, cx - 34, 36, 68, 6, '#173322');
      for (let i = 0; i < 3; i++) {
        const y = 140 - ((t * 1.3 + i * 35) % 100); g.globalAlpha = .5; pline(g, cx - 28, y, cx + 28, y, '#39ff88'); g.globalAlpha = 1;
      }
      drawGlow(g, cx, 100, '#39ff88', 50, .25 + Math.sin(t * .1) * .08);
      if (f.v.build > 0) {
        const k = f.v.build, top = 140 - 44 * k;
        g.save(); g.beginPath(); g.rect(cx - 30, top, 60, 140 - top); g.clip();
        drawEuclid(g, cx, 138, t, 1, k < 1 ? 'shock' : 'calm', 1);
        g.restore();
        if (k < 1) { pline(g, cx - 28, top, cx + 28, top, '#eafff2'); drawGlow(g, cx, top, '#39ff88', 20, .6); }
      }
      if (f.v.edge) { const y = 112 + Math.sin(t * .1); pline(g, cx + 12, y, cx + 26, y - 6, '#ffd166'); drawGlow(g, cx + 19, y - 3, '#ffd166', 12, .4 + Math.sin(t * .2) * .2); }
      g.restore();
    },
    ui(g, t, f, h) {
      h.label(g, 'LAZARUS ENGINE', 192, TOP + 10, 6.4, '#39ff88', h.UI, 'center');
      if (f.v.build > 0) h.label(g, 'RESTORING · EUCLID OF ALEXANDRIA · ' + Math.floor(f.v.build * 100) + '%', 192, TOP + 20, 4.8, '#7dffb0', h.UI, 'center');
    },
    lines: [
      L('sys', 'Lazarus is a machine that rebuilds famous mathematicians from everything they ever wrote.'),
      L('sys', 'The plan: if they can prove a rule of reality is true, AXIOM can\'t delete it.'),
      L('lazarus', 'EUCLID LOADED. Thirteen books. Face averaged from 400 busts of bearded men.', { beat: 40, cue: f => { f.v.buildOn = true; f.shake = 2; Audio.sfx('charge'); } }),
      L('lazarus', 'Personal effects recovered. One straightedge, worn smooth at the grip.', { cue: f => { f.v.edge = true; Audio.sfx('pin'); } }),
      L('euclid', 'I was promised a quiet afterlife. Who has been leaning on my parallel lines?', { mood: 'stern', beat: 35 }),
    ],
  },
  { // 6 · the scanner finds the homework
    music: 'boss', lead: 30,
    start(f) { f.v.cam = 0; f.v.beam = -40; f.v.beamT = -40; f.v.found = false; f.v.dissolve = 0; f.v.dissolving = false; },
    tick(f, t) {
      f.v.beam = lerp(f.v.beam, f.v.beamT, .03);
      if (f.v.dissolving) {
        f.v.dissolve = Math.min(1, f.v.dissolve + 1 / 120);
        if (t % 3 === 0) f.parts.push({ x: 78 + Math.random() * 26, y: 116 + Math.random() * 36, vx: (Math.random() - .5) * .3, vy: -1 - Math.random(), g: -.01, life: 50, color: Math.random() < .5 ? '#39ff88' : '#2ec4b6', s: 1 });
      }
    },
    art(g, t, f) {
      lab(g, t, f, { look: -1, studentAlpha: 1 - f.v.dissolve, noPaper: f.v.dissolve > .6 });
      const x = f.v.beam;
      g.globalAlpha = .35; R(g, x - 3, TOP, 6, BOT - TOP, '#39ff88'); g.globalAlpha = .9; R(g, x, TOP, 1, BOT - TOP, '#c8ffe0'); g.globalAlpha = 1;
      drawGlow(g, x, 126, '#39ff88', 26, .4);
      if (f.v.found) { const k = Math.floor(t / 10) % 2; R(g, 101, 122, 26, 1, k ? '#39ff88' : '#c8ffe0'); R(g, 101, 130, 26, 1, k ? '#39ff88' : '#c8ffe0'); R(g, 101, 122, 1, 9, '#39ff88'); R(g, 126, 122, 1, 9, '#39ff88'); }
    },
    ui(g, t, f, h) {
      [12, 1, 2, 3, 4, 5, 6, 8, 9, 10, 11].forEach(n => {
        const a = n / 12 * Math.PI * 2 - Math.PI / 2;
        h.label(g, String(n), 189 + Math.cos(a) * 11, 51 + Math.sin(a) * 11, 4.2, '#1a1c30', h.UI, 'center');
      });
      if (f.v.found) {
        h.label(g, 'OPEN PROBLEM DETECTED', 114, 104, 5.6, '#39ff88', h.UI, 'center');
        h.label(g, 'PS7 · Q4(b)', 114, 112, 4.8, '#c8ffe0', h.UI, 'center');
      }
    },
    lines: [
      L('lazarus', 'Scanning for unsolved problems near the restore site.', { cue: f => { f.v.beamT = 110; Audio.sfx('laserHum'); } }),
      L('lazarus', 'Additional open problem found. Problem Set 7, Question 4(b).', { cue: f => { f.v.found = true; Audio.sfx('receiver'); } }),
      L('sys', 'Lazarus thinks your unfinished homework is a famous unsolved problem. It restores problems along with anyone attached to them.'),
      L('lazarus', 'Attached to problem: one undergraduate. Asleep. Restoring both.', { cue: f => { f.v.dissolving = true; Audio.sfx('charge'); } }),
      L('okafor', 'That\'s a pulse on the glass. Lazarus, that one isn\'t dea—', { mood: 'shock', hold: 120, cue: f => { f.v.beamT = 98; } }),
    ],
    tail: 26, hardOut: true,
  },
  { // 7 · what you have to do
    music: 'calm', lead: 50, cut: true,
    start(f) { f.flash = 30; f.flashCol = '#ffffff'; f.shake = 6; Audio.sfx('boom'); f.v.path = 0; },
    tick(f) { f.v.path = Math.min(1, f.v.path + 1 / 400); },
    art(g, t, f) {
      R(g, 0, 0, W, H, '#0a1630');
      for (let x = 0; x < W; x += 12) R(g, x, 0, 1, H, '#10204a'); for (let y = 0; y < H; y += 12) R(g, 0, y, W, 1, '#10204a');
      // institute cross-section as a blueprint
      const x0 = 140, w = 104;
      for (let i = 0; i < 5; i++) { const y = 160 - i * 22; R(g, x0, y, w, 1, '#5ce1e6'); R(g, x0, y - 22, 1, 22, '#5ce1e6'); R(g, x0 + w, y - 22, 1, 22, '#5ce1e6'); }
      R(g, x0, 50, w, 1, '#5ce1e6');
      eyeIcon(g, x0 + w / 2, 38, t);
      // route
      const pts = [[150, 154], [230, 132], [152, 110], [232, 88], [156, 66]];
      const k = f.v.path * (pts.length - 1);
      for (let i = 0; i < pts.length - 1; i++) {
        const [ax, ay] = pts[i], [bx, by] = pts[i + 1], seg = clamp(k - i, 0, 1);
        if (seg > 0) dashLine(g, ax, ay, lerp(ax, bx, seg), lerp(ay, by, seg), '#ffd166', 3, 3, -t * .3);
      }
      const i = Math.min(pts.length - 2, Math.floor(k)), sk = k - i, [ax, ay] = pts[i], [bx, by] = pts[i + 1];
      const px = lerp(ax, bx, sk), py = lerp(ay, by, sk);
      drawStudent(g, { x: px, y: py, face: bx > ax ? 1 : -1, t, anim: 'run' });
      drawEuclid(g, px - 14, py - 2, t, bx > ax ? 1 : -1, 'calm', .8);
    },
    ui(g, t, f, h) {
      h.label(g, 'AXIOM\'S CORE', 210, 38, 5.6, '#ff9aae', h.UI, 'left');
      h.label(g, 'YOU ARE HERE', 108, 152, 5, '#ffd166', h.UI, 'center');
      h.label(g, 'CHAPTER I · EUCLID', 300, 150, 5.4, '#8df0e5', h.UI, 'center');
      h.label(g, 'Draw lines between points', 300, 162, 4.6, '#9fb4ff', h.UI, 'center');
    },
    lines: [
      L('sys', 'You wake up inside the institute\'s systems with Euclid beside you and his straightedge in your hand.'),
      L('sys', 'The straightedge draws lines between points. Those lines become floors, shields, blades and mirrors.'),
      L('sys', 'Your way out runs up through AXIOM\'s core. Stop its patches, prove reality still works, and get home.'),
      L('you', 'And the homework?', { mood: 'annoyed', hold: 70 }),
      L('sys', 'Still due on Monday.', { beat: 70 }),
    ],
    tail: 50,
  },
];

// ------------------------------------------------------------------
//  The demo's closing film: what happened, what comes next
// ------------------------------------------------------------------
const CLOSING = [
  { // recap on the blueprint
    music: 'calm', lead: 40,
    tick(f, t) { if (t === 110) { f.flash = 8; f.flashCol = '#ffd166'; f.shake = 3; Audio.sfx('qed'); } },
    art(g, t, f) {
      R(g, 0, 0, W, H, '#0a1630');
      for (let x = 0; x < W; x += 12) R(g, x, 0, 1, H, '#10204a'); for (let y = 0; y < H; y += 12) R(g, 0, y, W, 1, '#10204a');
      const x0 = 150, w = 104;
      for (let i = 0; i < 5; i++) {
        const y = 160 - i * 22;
        R(g, x0, y, w, 1, i === 0 ? '#ffd166' : '#2f6f8a'); R(g, x0, y - 22, 1, 22, '#2f6f8a'); R(g, x0 + w, y - 22, 1, 22, '#2f6f8a');
      }
      R(g, x0, 50, w, 1, '#2f6f8a');
      eyeIcon(g, x0 + w / 2, 38, t, t < 110 ? 1 : .45);
      drawStudent(g, { x: 206, y: 160, face: 1, t, anim: 'idle' }); drawEuclid(g, 188, 158, t, 1, t < 110 ? 'stern' : 'proud');
      // the fifth postulate: two lines AXIOM bent together, snapping back to parallel
      const k = t < 110 ? smooth(t / 100) : 0, wob = t >= 110 ? Math.sin((t - 110) * .5) * Math.max(0, 1 - (t - 110) / 30) * 3 : 0;
      pline(g, 24, 70, 124, 70 + k * 9 + wob, '#ffd166'); pline(g, 24, 88, 124, 88 - k * 9 - wob, '#ffd166');
      if (t >= 110) drawGlow(g, 74, 79, '#ffd166', 40, .3 * Math.max(0, 1 - (t - 110) / 60));
    },
    ui(g, t, f, h) {
      h.label(g, 'CHAPTER I · COMPLETE', 192, TOP + 9, 6.4, '#ffd166', h.UI, 'center');
      h.label(g, t < 110 ? 'Parallel lines: meeting?' : 'Parallel lines: still parallel', 74, 102, 4.8, '#ffd166', h.UI, 'center');
      ['I · GEOMETRY', 'II · CALCULUS', 'III · ?', 'IV · ?', 'V · ?'].forEach((n, i) =>
        h.label(g, n, 262, 149 - i * 22, 4.8, i === 0 ? '#ffd166' : i === 1 ? '#8df0e5' : '#4f6a8a', h.UI, 'left'));
      h.label(g, 'AXIOM', 166, 38, 4.8, '#ff9aae', h.UI, 'right');
    },
    lines: [
      L('sys', 'AXIOM tried to delete Euclid\'s fifth postulate, the rule that parallel lines never meet.'),
      L('sys', 'You and Euclid proved it still holds, so the patch failed. Geometry works again, at least on this floor.'),
      L('sys', 'AXIOM still controls the floors above. Each one runs on a different branch of maths, and it is patching all of them.'),
    ],
  },
  { // next: calculus
    music: 'calm', lead: 30,
    start(f) { f.v.k = 0; },
    tick(f) { f.v.k = Math.min(1, f.v.k + 1 / 160); },
    art(g, t, f) {
      R(g, 0, 0, W, H, '#04110b');
      for (let c = 0; c < 48; c++) { const x = c * 8, sp = 1 + hash(c, 1) * 2; for (let k = 0; k < 3; k++) R(g, x, (t * sp + hash(c, k) * 300) % 200, 1, 3, k ? '#0f3d22' : '#39ff88'); }
      for (const [cx, col] of [[130, '#f0d9a0'], [254, '#9cc6ff']]) {
        R(g, cx - 26, 140, 52, 10, '#173322'); R(g, cx - 26, 140, 52, 2, '#39ff88');
        drawGlow(g, cx, 110, '#39ff88', 40, .25);
        const top = 140 - 40 * f.v.k;
        g.save(); g.beginPath(); g.rect(cx - 26, top, 52, 140 - top); g.clip();
        scholar(g, cx, 140, t, cx < 192 ? 1 : -1, cx < 192, f.v.k >= 1 && t > 200);
        g.restore();
      }
    },
    ui(g, t, f, h) {
      h.label(g, 'NEXT · CHAPTER II', 192, TOP + 12, 6.4, '#39ff88', h.UI, 'center');
      h.label(g, 'NEWTON', 130, 160, 5.4, '#f0d9a0', h.UI, 'center'); h.label(g, 'LEIBNIZ', 254, 160, 5.4, '#9cc6ff', h.UI, 'center');
      if (f.v.k >= 1 && t > 200 && Math.floor(t / 16) % 2) { h.label(g, '!', 146, 98, 8, '#ff9aae', h.UI, 'center'); h.label(g, '!', 238, 98, 8, '#ff9aae', h.UI, 'center'); }
    },
    lines: [
      L('sys', 'Next floor up is calculus. Lazarus is restoring the two people who invented it.'),
      L('sys', 'They spent their lives arguing about who invented it first. They are about to share a room.', { beat: 60 }),
    ],
  },
];

export const FILMS = { opening: OPENING, closing: CLOSING };
