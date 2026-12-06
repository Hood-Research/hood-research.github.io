// ============================================================
//  Q.E.D. — procedural pixel art
// ============================================================
import { TS, W, H, hash, clamp } from './engine.js?v=v0.7.11';
const hashXY = hash;

export const P = {
  ink: '#0b0a14', bg0: '#0b0d1c', bg1: '#121730', bg2: '#1a2042', bg3: '#222a52',
  wall: '#2a3260', wallHi: '#44528f', wallLo: '#1b2147', wallEdge: '#9fb4ff', wallIn: '#20275099',
  chalk: '#eef0ff', chalkD: '#9aa3d6',
  gold: '#ffd166', goldD: '#c9962a', goldL: '#fff1c2',
  red: '#ff3b5c', redD: '#9e1638', redL: '#ff9aae',
  cyan: '#5ce1e6', cyanD: '#2a8f9e', teal: '#2ec4b6', tealD: '#167a73', tealL: '#8df0e5',
  orange: '#f4845f', orangeD: '#b5502f', skin: '#f5caa8', skinD: '#d6987a', hair: '#2a1b2d', hairL: '#4a3150',
  pants: '#3a4277', pantsD: '#262b52', white: '#f7f5ff', green: '#7bd389', greenD: '#3f8f57', purple: '#a98bff', purpleD: '#5b45b5',
  steel: '#8a93b8', steelD: '#4b5278', metal: '#2b2f4c', metalD: '#1a1c30',
};

export const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); g.imageSmoothingEnabled = false; return [c, g]; };
const R = (g, x, y, w, h, c) => { g.fillStyle = c; g.fillRect(Math.round(x), Math.round(y), w, h); };

// cached glow sprites (additive lights)
const glowCache = new Map();
export function glow(color, r = 32) {
  const k = color + r; if (glowCache.has(k)) return glowCache.get(k);
  const [c, g] = mk(r * 2, r * 2); const gr = g.createRadialGradient(r, r, 0, r, r, r);
  gr.addColorStop(0, color); gr.addColorStop(.35, color + '66'); gr.addColorStop(1, color + '00');
  g.fillStyle = gr; g.fillRect(0, 0, r * 2, r * 2); glowCache.set(k, c); return c;
}
export function drawGlow(g, x, y, color, r = 32, a = 1) {
  const s = glow(color, r); const pa = g.globalAlpha, pc = g.globalCompositeOperation;
  g.globalAlpha = a; g.globalCompositeOperation = 'lighter'; g.drawImage(s, Math.round(x - r), Math.round(y - r)); g.globalAlpha = pa; g.globalCompositeOperation = pc;
}

// pixel line (Bresenham) – crisp low-res lines
export function pline(g, x0, y0, x1, y1, c, w = 1) {
  x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1);
  const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
  let err = dx + dy, n = 0; g.fillStyle = c; const o = Math.floor(w / 2);
  while (n++ < 4000) {
    g.fillRect(x0 - o, y0 - o, w, w);
    if (x0 === x1 && y0 === y1) break;
    const e2 = 2 * err; if (e2 >= dy) { err += dy; x0 += sx; } if (e2 <= dx) { err += dx; y0 += sy; }
  }
}
export function dashLine(g, x0, y0, x1, y1, c, on = 3, off = 3, phase = 0) {
  const len = Math.hypot(x1 - x0, y1 - y0), n = Math.max(1, Math.floor(len)); g.fillStyle = c;
  for (let i = 0; i <= n; i++) { if (((i + phase) % (on + off)) < on) { const t = i / n; g.fillRect(Math.round(x0 + (x1 - x0) * t), Math.round(y0 + (y1 - y0) * t), 1, 1); } }
}

// ============================================================
//  CHARACTERS
// ============================================================
export function drawStudent(g, s) {
  const X = Math.round(s.x), Y = Math.round(s.y), f = s.face || 1, t = s.t || 0;
  const r = (dx, dy, w, h, c) => { g.fillStyle = c; g.fillRect(f > 0 ? X + dx : X - dx - w, Y + dy, w, h); };
  let sq = s.squash || 0; // + = squashed, - = stretched
  const anim = s.anim;
  let legF = 0, legB = 0, liftF = 0, liftB = 0, bob = 0, arm = 0, armUp = 0;
  if (anim === 'run') {
    const ph = t * .32; legF = Math.round(Math.sin(ph) * 2.6); legB = -legF;
    liftF = Math.cos(ph) > .3 ? 1 : 0; liftB = Math.cos(ph) < -.3 ? 1 : 0; bob = Math.abs(Math.sin(ph)) > .7 ? -1 : 0; arm = -legF;
  } else if (anim === 'idle') { bob = (Math.floor(t / 28) % 2) ? 0 : 1; }
  else if (anim === 'jump') { legF = 2; legB = -1; liftF = 2; liftB = 0; armUp = 2; }
  else if (anim === 'fall') { legF = 1; legB = -2; liftF = 0; liftB = 1; armUp = 3; }
  else if (anim === 'wall') { legF = 1; legB = 0; liftF = 2; armUp = 4; }
  else if (anim === 'sit') { sq = 3; }
  const by = -sq + bob; // body offset
  // legs
  const legH = Math.max(2, 5 - Math.max(0, sq));
  r(-2 + legB, -legH + liftB - 0, 2, legH - liftB, P.pantsD); r(-2 + legB, -1 + 0, 2 + (liftB ? 0 : 1), 1, P.ink);
  r(0 + legF, -legH + liftF - 0, 2, legH - liftF, P.pants); r(0 + legF, -1 - liftF, 3, 1, P.ink);
  // backpack + homework sticking out
  r(-6, -11 + by, 3, 6, P.orangeD); r(-6, -11 + by, 2, 5, P.orange); r(-5, -13 + by, 2, 2, P.white); r(-4, -14 + by, 1, 1, P.white);
  // torso (hoodie)
  r(-3, -11 + by, 6, 7, P.teal); r(-3, -5 + by, 6, 1, P.tealD); r(-3, -11 + by, 1, 7, P.tealD); r(1, -8 + by, 2, 1, P.tealD);
  r(-1, -11 + by, 1, 2, P.white); // hoodie string
  // head
  const hy = -17 + by;
  r(-3, hy, 6, 6, P.skin); r(-3, hy + 5, 6, 1, P.skinD);
  r(-4, hy - 1, 7, 2, P.hair); r(-4, hy + 1, 2, 3, P.hair); r(2, hy, 1, 1, P.hair); r(0, hy - 2, 2, 1, P.hair); r(-2, hy - 2, 1, 1, P.hairL);
  r(1, hy + 2, 1, 2, P.ink); r(2, hy + 4, 1, 1, P.skinD); // eye, cheek
  if (s.blink) r(1, hy + 2, 1, 2, P.skin), r(1, hy + 3, 1, 1, P.ink);
  // arm
  if (s.drawing) { r(1, -9 + by, 5, 2, P.tealD); r(6, -9 + by, 2, 2, P.skin); }
  else if (armUp) { r(-1, -11 + by - armUp + 2, 2, 4, P.tealD); r(-1, -12 + by - armUp + 2, 2, 1, P.skin); }
  else { r(0 + arm, -9 + by, 2, 4, P.tealD); r(0 + arm, -5 + by, 2, 1, P.skin); }
}

// Euclid hologram: drawn to an offscreen, then scanlined
const [eC, eG] = mk(36, 40);
export function drawEuclid(g, x, y, t, face = 1, mood = 'calm', alpha = 1) {
  eG.clearRect(0, 0, 36, 40);
  const X = 18, Y = 36, f = face;
  const r = (dx, dy, w, h, c) => { eG.fillStyle = c; eG.fillRect(f > 0 ? X + dx : X - dx - w, Y + dy, w, h); };
  // robe (chiton) — tapered, floating
  for (let i = 0; i < 14; i++) { const w = 6 + Math.floor(i / 2.2); r(-Math.floor(w / 2) - 1, -14 + i, w, 1, i % 5 === 0 ? '#bff6ff' : '#e9fdff'); }
  r(-5, -14, 2, 14, '#9fe3ee'); r(1, -12, 1, 10, '#c7f3fb');
  // drape sash
  for (let i = 0; i < 8; i++) r(-3 + Math.floor(i * .7), -14 + i, 2, 1, P.gold);
  // arms holding a compass
  r(3, -12, 2, 5, '#d8f7fc'); r(5, -9, 1, 1, P.skin);
  if (mood !== 'shock') { r(6, -14, 1, 6, P.goldD); r(6, -14, 1, 1, P.gold); r(7, -11, 1, 3, P.goldD); }
  // head
  r(-3, -21, 7, 7, '#f3e9df'); r(-3, -21, 1, 7, '#d7c8bc');
  // hair + laurel
  r(-4, -23, 8, 2, '#c9cbd6'); r(-4, -21, 2, 3, '#c9cbd6');
  r(-4, -23, 1, 1, P.green); r(-2, -24, 1, 1, P.green); r(0, -24, 1, 1, P.green); r(2, -24, 1, 1, P.green); r(4, -23, 1, 1, P.green);
  // beard
  r(-2, -16, 7, 4, '#e2e4ee'); r(-1, -12, 5, 2, '#d0d3e2'); r(0, -10, 3, 1, '#c3c6d8');
  // face
  const ey = mood === 'shock' ? -20 : -19;
  r(2, ey, 1, mood === 'shock' ? 2 : 1, P.ink); r(1, -20 + (mood === 'stern' ? 1 : 0), 3, 1, mood === 'stern' ? '#8d8f9d' : '#c9cbd6');
  if (mood === 'shock') r(2, -16, 2, 2, P.ink);
  r(4, -18, 1, 1, '#e7cbb8'); // nose
  // scanlines + flicker
  eG.globalCompositeOperation = 'destination-out';
  const off = Math.floor(t / 3) % 3;
  for (let yy = off; yy < 40; yy += 3) { eG.fillStyle = 'rgba(0,0,0,.45)'; eG.fillRect(0, yy, 36, 1); }
  eG.globalCompositeOperation = 'source-atop';
  eG.fillStyle = 'rgba(92,225,230,.28)'; eG.fillRect(0, 0, 36, 40);
  eG.globalCompositeOperation = 'source-over';
  const flick = (Math.sin(t * .7) > .97 ? .4 : 1) * alpha;
  const pa = g.globalAlpha; g.globalAlpha = .88 * flick;
  const jx = Math.sin(t * 1.3) > .985 ? 2 : 0;
  g.drawImage(eC, Math.round(x - 18 + jx), Math.round(y - 36));
  g.globalAlpha = pa;
  drawGlow(g, x, y - 12, '#5ce1e6', 22, .18 * alpha);
  // projector base glow under feet
  const pa2 = g.globalAlpha; g.globalAlpha = .35 * alpha; R(g, x - 5, y + 2, 10, 1, P.cyan); R(g, x - 3, y + 3, 6, 1, P.cyan); g.globalAlpha = pa2;
}

// ---------------- enemies ----------------
export function drawWalker(g, e, t) {
  const X = Math.round(e.x), Y = Math.round(e.y), f = e.face;
  const r = (dx, dy, w, h, c) => { g.fillStyle = c; g.fillRect(f > 0 ? X + dx : X - dx - w, Y + dy, w, h); };
  const step = Math.floor(t / 6) % 2;
  // legs
  r(-4, -3 + (step ? 0 : 1), 2, 3 - (step ? 0 : 1), P.steelD); r(2, -3 + (step ? 1 : 0), 2, 3 - (step ? 1 : 0), P.steelD);
  // chassis
  r(-6, -13, 12, 10, P.metalD); r(-5, -12, 10, 8, P.metal); r(-5, -12, 10, 1, P.steel);
  // screen
  r(-3, -11, 7, 6, '#12030a');
  const c = e.alert ? '#ffffff' : P.red;
  // ✗ face
  r(-2, -10, 1, 1, c); r(2, -10, 1, 1, c); r(-1, -9, 1, 1, c); r(1, -9, 1, 1, c); r(0, -8, 1, 1, c); r(-1, -7, 1, 1, c); r(1, -7, 1, 1, c); r(-2, -6, 1, 1, c); r(2, -6, 1, 1, c);
  // antenna
  r(-4, -16, 1, 3, P.steel); r(-5, -17, 3, 1, (Math.floor(t / 20) % 2) ? P.red : P.redD);
  drawGlow(g, X, Y - 8, '#ff3b5c', 14, .25);
}
export function drawFlyer(g, e, t) {
  const X = Math.round(e.x), Y = Math.round(e.y);
  const r = (dx, dy, w, h, c) => R(g, X + dx, Y + dy, w, h, c);
  // octahedron-ish
  for (let i = 0; i < 6; i++) { r(-i, -6 + i, i * 2 + 1, 1, i < 3 ? P.steel : P.metal); r(-i, 6 - i, i * 2 + 1, 1, P.metalD); }
  r(-6, 0, 13, 1, P.metal);
  // eye
  const lx = Math.round(clamp(e.look || 0, -1, 1) * 2);
  r(-2, -1, 5, 3, '#12030a'); r(lx - 1 + 1, 0, 2, 1, P.red); r(lx + 1, -1, 1, 1, P.redL);
  // rotor flicker
  r(-7 + (Math.floor(t / 2) % 2) * 2, -8, 4, 1, P.steelD); r(4 - (Math.floor(t / 2) % 2) * 2, -8, 4, 1, P.steelD); r(0, -7, 1, 2, P.steel);
  drawGlow(g, X, Y, '#ff3b5c', 16, .3);
}
export function drawTurret(g, e, t) {
  const X = Math.round(e.x), Y = Math.round(e.y);
  R(g, X - 7, Y - 7, 14, 14, P.metalD); R(g, X - 6, Y - 6, 12, 12, P.metal); R(g, X - 6, Y - 6, 12, 1, P.steel);
  const a = e.aim || 0, cx = X + Math.cos(a) * 4, cy = Y + Math.sin(a) * 4;
  R(g, X - 3, Y - 3, 6, 6, '#12030a');
  const ch = e.charge || 0;
  R(g, cx - 1, cy - 1, 3, 3, ch > .6 ? '#ffffff' : P.red);
  drawGlow(g, cx, cy, '#ff3b5c', 12 + ch * 14, .3 + ch * .5);
}
export function drawOrb(g, o, t) {
  const X = Math.round(o.x), Y = Math.round(o.y);
  R(g, X - 2, Y - 2, 5, 5, P.redD); R(g, X - 1, Y - 2, 3, 5, P.red); R(g, X - 2, Y - 1, 5, 3, P.red); R(g, X - 1, Y - 1, 2, 2, P.redL);
  drawGlow(g, X, Y, '#ff3b5c', 14, .6);
}

// ============================================================
//  TILES (baked per room)
// ============================================================
export const SOLID = new Set(['#', 'R', 'L', 'Z']);
export function bakeRoom(room) {
  const { w, h, map, theme } = room; const [c, g] = mk(w * TS, h * TS); const [bc, bg] = mk(w * TS, h * TS);
  const at = (x, y) => (x < 0 || y < 0 || x >= w || y >= h) ? '#' : map[y][x];
  const solid = (x, y) => SOLID.has(at(x, y)) || at(x, y) === '|';
  const pal = THEMES[theme] || THEMES.lab;
  // every room gets its own arrangement of props
  let seed = 0; for (const ch of String(room.id || '')) seed = (seed * 31 + ch.charCodeAt(0)) % 997;
  const hash = (x, y) => hashXY(x + seed * 7, y + seed * 3);
  // ----- background panels -----
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const px = x * TS, py = y * TS, hv = hash(x, y);
    bg.fillStyle = (x + y) % 2 ? pal.bgA : pal.bgB; bg.fillRect(px, py, TS, TS);
    if (x % 4 === 0) R(bg, px, py, 1, TS, pal.seam);
    if (y % 3 === 0) R(bg, px, py, TS, 1, pal.seam);
    if (hv < .05) { R(bg, px + 6, py + 6, 2, 2, pal.rivet); }
  }
  // decor: pipes, chalkboards, server racks, windows
  for (let y = 1; y < h - 2; y++) for (let x = 1; x < w - 3; x++) {
    const hv = hash(x * 7 + 3, y * 13 + 1);
    const free = (x0, y0, ww, hh) => { for (let yy = y0; yy < y0 + hh; yy++) for (let xx = x0; xx < x0 + ww; xx++) if (at(xx, yy) !== '.') return false; return true; };
    if (hv < .018 && free(x, y, 4, 2)) chalkboard(bg, x * TS, y * TS, 4 * TS, 2 * TS, x * 31 + y, pal);
    else if (hv > .985 && free(x, y, 2, 3)) serverRack(bg, x * TS, y * TS, pal);
    else if (hv > .96 && hv < .97 && free(x, y, 1, 4)) pipe(bg, x * TS + 5, y * TS, 4 * TS, pal);
  }
  const live = [];
  // ----- solid tiles -----
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const ch = map[y][x], px = x * TS, py = y * TS, hv = hash(x, y);
    if (ch === '#') {
      const up = !solid(x, y - 1), dn = !solid(x, y + 1), lf = !solid(x - 1, y), rt = !solid(x + 1, y);
      const deep = !up && !dn && !lf && !rt && solid(x - 1, y - 1) && solid(x + 1, y + 1) && solid(x + 1, y - 1) && solid(x - 1, y + 1);
      g.fillStyle = deep ? pal.wallDeep : pal.wall; g.fillRect(px, py, TS, TS);
      if (deep) {
        if ((x + y * 3) % 5 === 0) R(g, px + 3, py + 3, 10, 10, pal.wallDeep2);
        if (hv < .2) R(g, px + 7, py + 7, 2, 2, pal.wall);
      } else {
        // panel texture
        R(g, px + 1, py + 1, TS - 2, TS - 2, pal.wallMid);
        if (hv < .5) R(g, px + 2, py + 2, 1, 1, pal.wallHi); else R(g, px + 13, py + 13, 1, 1, pal.wallLo);
        if (hv > .8) R(g, px + 4, py + 7, 8, 1, pal.wallLo);
        if (lf) { R(g, px, py, 2, TS, pal.wallHi); R(g, px, py, 1, TS, pal.edgeSide); }
        if (rt) { R(g, px + TS - 2, py, 2, TS, pal.wallLo); }
        if (dn) { R(g, px, py + TS - 3, TS, 3, pal.wallLo); R(g, px, py + TS - 1, TS, 1, '#0e1128'); }
        if (up) {
          R(g, px, py, TS, 4, pal.wallHi); R(g, px, py, TS, 1, pal.edge); R(g, px, py + 4, TS, 1, pal.wallLo);
          // chalk dust / hazard ticks
          if (hv < .25) { R(g, px + 3, py + 1, 3, 1, pal.edgeTick); }
          if (hv > .9) { R(g, px + 9, py - 1, 1, 1, pal.edge); }
        }
      }
    } else if (ch === '^' || ch === 'v') {
      const flip = ch === 'v';
      for (let i = 0; i < 4; i++) {
        for (let k = 0; k < 6; k++) {
          const yy = flip ? py + k : py + TS - 1 - k; const half = Math.floor((6 - k) / 2);
          R(g, px + i * 4 + 2 - half, yy, half * 2 || 1, 1, k > 3 ? P.redL : (k > 1 ? P.steel : P.steelD));
        }
      }
      R(g, px, flip ? py : py + TS - 2, TS, 2, P.metalD);
    } else if (ch === '=') {
      R(g, px, py, TS, 5, P.metalD); R(g, px, py, TS, 2, P.steel); R(g, px, py, TS, 1, pal.edge);
      for (let i = 1; i < TS; i += 4) R(g, px + i, py + 2, 2, 2, P.metal);
    }
  }
  return { tiles: c, back: bc, live };
}
function chalkboard(g, x, y, w, h, seed, pal) {
  R(g, x - 2, y - 2, w + 4, h + 4, '#5b3b28'); R(g, x - 1, y - 1, w + 2, h + 2, '#7a5236');
  R(g, x, y, w, h, '#1d3b30'); R(g, x, y + h, w, 2, '#4a3122');
  g.fillStyle = 'rgba(230,240,230,.65)';
  let s = seed; const rnd = () => (s = (s * 9301 + 49297) % 233280) / 233280;
  // scribbled "equations"
  for (let row = 0; row < 3; row++) {
    let cx = x + 3; const cy = y + 4 + row * 9;
    while (cx < x + w - 6) {
      const glyph = Math.floor(rnd() * 6);
      if (glyph === 0) { g.fillRect(cx, cy + 2, 3, 1); cx += 4; }
      else if (glyph === 1) { g.fillRect(cx, cy, 1, 5); g.fillRect(cx + 1, cy + 4, 2, 1); cx += 4; }
      else if (glyph === 2) { g.fillRect(cx, cy + 1, 3, 1); g.fillRect(cx, cy + 3, 3, 1); cx += 5; }
      else if (glyph === 3) { g.fillRect(cx + 1, cy, 1, 5); g.fillRect(cx, cy + 2, 3, 1); cx += 5; }
      else if (glyph === 4) { g.fillRect(cx, cy, 2, 1); g.fillRect(cx + 1, cy + 1, 1, 3); g.fillRect(cx, cy + 4, 2, 1); cx += 4; }
      else { cx += 3; }
    }
  }
  if (seed % 3 === 0) { // little triangle diagram
    g.strokeStyle = 'rgba(255,209,102,.6)'; g.beginPath(); g.moveTo(x + w - 18, y + h - 5); g.lineTo(x + w - 6, y + h - 5); g.lineTo(x + w - 12, y + 5); g.closePath(); g.stroke();
  }
}
function serverRack(g, x, y, pal) {
  R(g, x + 2, y, 28, 48, '#0f1226'); R(g, x + 3, y + 1, 26, 46, '#171c3a');
  for (let i = 0; i < 7; i++) { R(g, x + 5, y + 4 + i * 6, 22, 4, '#0c0f22'); R(g, x + 6 + (i * 7) % 15, y + 5 + i * 6, 2, 1, i % 3 ? '#5ce1e6' : '#7bd389'); }
}
function pipe(g, x, y, h, pal) {
  R(g, x, y, 6, h, '#1b2146'); R(g, x + 1, y, 2, h, '#2c3566'); for (let yy = y + 10; yy < y + h; yy += 22) R(g, x - 1, yy, 8, 3, '#2a315d');
}
export const THEMES = {
  lab: { bgA: '#121633', bgB: '#131837', seam: '#0d1029', rivet: '#1f2650', wall: '#283063', wallMid: '#2b346b', wallDeep: '#191e44', wallDeep2: '#1c2249', wallHi: '#3f4c8c', wallLo: '#1d2350', edge: '#cfdcff', edgeSide: '#5867a8', edgeTick: '#ffd166', sky0: '#090b1a', sky1: '#17153a' },
  core: { bgA: '#1b0f24', bgB: '#1d1027', seam: '#12091a', rivet: '#2e1838', wall: '#3a1c3f', wallMid: '#41204a', wallDeep: '#240f2a', wallDeep2: '#2a1230', wallHi: '#6a3270', wallLo: '#26102c', edge: '#ffc2d6', edgeSide: '#8a4a90', edgeTick: '#ff3b5c', sky0: '#12060f', sky1: '#2b0c22' },
};

Object.assign(THEMES, {
  press: { ...THEMES.lab, bgA:'#231b21', bgB:'#271e24', seam:'#19151b', wall:'#533a35', wallMid:'#63453b', wallDeep:'#33262a', wallDeep2:'#382b2e', wallHi:'#91674e', edge:'#f6d9a4', edgeSide:'#a27e5c', sky1:'#35252c' },
  glass: { ...THEMES.lab, bgA:'#152238', bgB:'#18253d', seam:'#102036', wall:'#34405e', wallMid:'#3b486c', wallDeep:'#232c47', wallDeep2:'#29334e', wallHi:'#687eab', edge:'#ddf5ff', edgeSide:'#819dbe', sky1:'#233956' },
  relay: { ...THEMES.lab, bgA:'#102725', bgB:'#122b29', seam:'#0c211f', wall:'#2a514a', wallMid:'#315c53', wallDeep:'#183832', wallDeep2:'#1d403a', wallHi:'#517e69', edge:'#c5e9bd', edgeSide:'#77a48c', sky1:'#18362f' }
});

// far parallax layer: faint geometric constructions (Elements I.1 etc.)
export function bakeParallax(theme = 'lab') {
  const [c, g] = mk(W * 2, H * 2); const pal = THEMES[theme];
  const gr = g.createLinearGradient(0, 0, 0, H * 2); gr.addColorStop(0, pal.sky0); gr.addColorStop(1, pal.sky1); g.fillStyle = gr; g.fillRect(0, 0, W * 2, H * 2);
  g.strokeStyle = theme === 'core' ? 'rgba(255,90,140,.09)' : 'rgba(140,170,255,.08)'; g.lineWidth = 1;
  let s = 7; const rnd = () => (s = (s * 9301 + 49297) % 233280) / 233280;
  for (let i = 0; i < 9; i++) {
    const x = rnd() * W * 2, y = rnd() * H * 2, r = 20 + rnd() * 60;
    // Prop. I.1: two circles + equilateral triangle
    g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.stroke(); g.beginPath(); g.arc(x + r, y, r, 0, Math.PI * 2); g.stroke();
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + r, y); g.lineTo(x + r / 2, y - r * .866); g.closePath(); g.stroke();
  }
  g.fillStyle = theme === 'core' ? 'rgba(255,120,160,.08)' : 'rgba(190,205,255,.07)';
  for (let i = 0; i < 260; i++) g.fillRect(Math.floor(rnd() * W * 2), Math.floor(rnd() * H * 2), 1, 1);
  return c;
}
export function bakeMid(theme = 'lab') {
  // silhouettes of machinery, lit windows
  const [c, g] = mk(W * 2, H); const pal = THEMES[theme];
  let s = 3; const rnd = () => (s = (s * 9301 + 49297) % 233280) / 233280;
  for (let x = 0; x < W * 2;) {
    const w = 20 + rnd() * 50, h = 40 + rnd() * 120;
    g.fillStyle = theme === 'core' ? '#170a1c' : '#0e1230'; g.fillRect(x, H - h, w, h);
    for (let i = 0; i < 6; i++) if (rnd() < .5) { g.fillStyle = rnd() < .3 ? 'rgba(255,209,102,.35)' : 'rgba(92,225,230,.22)'; g.fillRect(x + 4 + rnd() * (w - 8), H - h + 6 + rnd() * (h - 12), 2, 1); }
    x += w + rnd() * 10;
  }
  return c;
}

// ============================================================
//  PORTRAITS (48x48 virtual px)
// ============================================================
const portraitCache = new Map();
export function portrait(who, mood = 'n', t = 0) {
  const key = who + mood + (who === 'axiom' || who === 'euclid' ? Math.floor(t / 6) % 4 : '');
  if (portraitCache.has(key)) return portraitCache.get(key);
  const [c, g] = mk(48, 48); const r = (x, y, w, h, col) => R(g, x, y, w, h, col);
  const bgGrad = (a, b) => { const gr = g.createLinearGradient(0, 0, 0, 48); gr.addColorStop(0, a); gr.addColorStop(1, b); g.fillStyle = gr; g.fillRect(0, 0, 48, 48); };
  if (who === 'you') {
    bgGrad('#173a45', '#0c1a24');
    r(8, 36, 32, 12, P.teal); r(8, 36, 32, 2, P.tealL); r(20, 36, 2, 6, P.white); r(26, 36, 2, 5, P.white); r(4, 38, 6, 10, P.orange);
    r(14, 14, 20, 22, P.skin); r(14, 33, 20, 3, P.skinD);
    r(12, 8, 24, 8, P.hair); r(12, 12, 4, 14, P.hair); r(32, 12, 3, 8, P.hair); r(18, 6, 6, 3, P.hair); r(26, 7, 4, 2, P.hairL); r(16, 15, 10, 3, P.hair);
    const ey = mood === 'shock' ? 20 : 21;
    r(18, ey, 3, mood === 'shock' ? 4 : 3, P.ink); r(27, ey, 3, mood === 'shock' ? 4 : 3, P.ink);
    r(18, 25, 3, 1, '#d49a90'); r(27, 25, 3, 1, '#d49a90'); // eye bags (it's 3am)
    if (mood === 'annoyed') { r(17, 19, 5, 1, P.hair); r(26, 18, 5, 1, P.hair); r(21, 30, 6, 1, P.ink); }
    else if (mood === 'shock') { r(22, 29, 4, 4, P.ink); }
    else if (mood === 'smug') { r(21, 30, 6, 1, P.ink); r(26, 29, 2, 1, P.ink); }
    else r(22, 30, 4, 1, P.ink);
  } else if (who === 'euclid') {
    bgGrad('#0f3540', '#081a22');
    r(8, 38, 32, 10, '#e9fdff'); r(20, 38, 10, 10, P.gold); r(8, 38, 32, 1, '#ffffff');
    r(14, 12, 20, 20, '#f3e9df'); r(14, 12, 3, 20, '#ddd0c4');
    r(12, 8, 24, 6, '#c9cbd6'); r(12, 12, 4, 10, '#c9cbd6'); r(32, 12, 4, 8, '#c9cbd6');
    for (let i = 0; i < 7; i++) r(12 + i * 4, 7 + (i % 2), 3, 2, P.green);
    r(15, 24, 18, 10, '#e7e9f3'); r(17, 34, 14, 4, '#d6d9e8'); r(20, 38, 8, 3, '#c8cbdd'); r(21, 26, 6, 1, '#b9bccc');
    const brow = mood === 'stern' ? 1 : 0;
    r(17, 17 + brow, 5, 1, '#9fa1ae'); r(26, 17 + brow, 5, 1, '#9fa1ae');
    if (mood === 'shock') { r(18, 19, 3, 4, P.ink); r(27, 19, 3, 4, P.ink); r(22, 28, 4, 4, '#3a2a2a'); }
    else if (mood === 'proud') { r(18, 20, 3, 1, P.ink); r(27, 20, 3, 1, P.ink); r(21, 28, 6, 1, '#8d7c72'); }
    else { r(18, 20, 3, 2, P.ink); r(27, 20, 3, 2, P.ink); r(22, 28, 4, 1, '#8d7c72'); }
    r(23, 21, 2, 4, '#e2cdbd');
    // hologram tint + scanlines
    g.globalCompositeOperation = 'source-atop'; g.fillStyle = 'rgba(92,225,230,.22)'; g.fillRect(0, 0, 48, 48);
    g.fillStyle = 'rgba(0,0,0,.25)'; for (let y = (Math.floor(t / 6) % 4); y < 48; y += 4) g.fillRect(0, y, 48, 1);
    g.globalCompositeOperation = 'source-over';
  } else if (who === 'axiom') {
    bgGrad('#2a0716', '#0d0208');
    g.strokeStyle = '#5a1430'; for (let i = 0; i < 48; i += 6) { g.beginPath(); g.moveTo(i + .5, 0); g.lineTo(i + .5, 48); g.stroke(); }
    const ph = Math.floor(t / 6) % 4;
    g.fillStyle = '#ff3b5c'; g.beginPath(); g.arc(24, 24, 15, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#12020a'; g.beginPath(); g.arc(24, 24, 11, 0, Math.PI * 2); g.fill();
    const open = mood === 'annoyed' ? 3 : mood === 'smug' ? 5 : 8;
    g.fillStyle = '#ff9aae'; g.fillRect(14, 24 - open / 2, 20, open);
    g.fillStyle = '#ffffff'; g.fillRect(22 + (ph % 2), 24 - Math.min(2, open / 2), 4, Math.min(4, open));
    g.fillStyle = 'rgba(255,59,92,.25)'; g.fillRect(0, 22 + ph, 48, 1);
  } else if (who === 'okafor') {
    bgGrad('#2b2440', '#141022');
    r(8, 38, 32, 10, '#e8eaf2'); r(22, 38, 4, 10, '#7a8fd0');
    r(15, 14, 18, 22, '#7a4b33'); r(15, 33, 18, 3, '#5f3a28');
    r(12, 6, 24, 12, '#1a1012'); r(11, 10, 5, 12, '#1a1012'); r(32, 10, 5, 12, '#1a1012');
    r(17, 20, 6, 4, '#d0e6ff'); r(25, 20, 6, 4, '#d0e6ff'); r(23, 21, 2, 1, '#333'); r(18, 21, 3, 2, P.ink); r(26, 21, 3, 2, P.ink);
    r(21, 30, 6, 1, mood === 'shock' ? P.ink : '#3a1d14'); if (mood === 'shock') r(22, 29, 4, 3, P.ink);
    g.fillStyle = 'rgba(255,255,255,.06)'; for (let y = 0; y < 48; y += 2) g.fillRect(0, y, 48, 1);
  } else if (who === 'lazarus') {
    bgGrad('#071a10', '#020805');
    g.fillStyle = '#39ff88'; g.font = '10px monospace'; g.fillText('>_', 8, 20); g.fillStyle = '#1f8f4f'; g.fillText('LZR', 10, 34);
    r(6, 40, 36, 2, '#1f8f4f');
  } else if (who === 'newton' || who === 'leibniz') {
    bgGrad(who === 'newton' ? '#3a2a14' : '#1d2a3a', '#0e0a06');
    const wig = who === 'newton' ? '#e8e2d0' : '#2b2018';
    r(8, 38, 32, 10, who === 'newton' ? '#5a2a2a' : '#2a3a5a');
    r(6, 8, 36, 34, wig); r(16, 14, 16, 22, P.skin);
    for (let i = 0; i < 8; i++) r(6 + (i % 2) * 30, 14 + i * 4, 6, 3, who === 'newton' ? '#d4ccb8' : '#3a2c22');
    r(19, 21, 3, 2, P.ink); r(27, 21, 3, 2, P.ink); r(18, 18, 5, 1, '#6b5a4a'); r(26, 18 + (who === 'newton' ? -1 : 0), 5, 1, '#6b5a4a');
    r(21, 30, 6, 1, P.ink);
  } else if (who === 'fifth') {
    bgGrad('#3a0a1a', '#0a0206');
    r(4, 14, 40, 4, '#ff3b5c'); r(4, 30, 40, 4, '#ff3b5c'); r(20, 20, 8, 8, '#ffffff'); r(22, 22, 4, 4, '#ff3b5c');
  } else if (who === 'sys') {
    bgGrad('#1a1a2a', '#0a0a12'); r(18, 14, 12, 20, P.gold); r(20, 16, 8, 16, '#2a2412');
  }
  portraitCache.set(key, c); return c;
}
export const NAMES = { you: 'YOU', euclid: 'EUCLID', axiom: 'AXIOM', okafor: 'DR. OKAFOR', lazarus: 'LAZARUS ENGINE', newton: 'NEWTON', leibniz: 'LEIBNIZ', fifth: 'THE FIFTH', sys: '' };
export const VOICE = { you: 1.7, euclid: 1.05, axiom: 0, okafor: 1.4, lazarus: 2.4, newton: .9, leibniz: 1.2, fifth: 0, sys: 2 };
export const NAMECOL = { you: '#8df0e5', euclid: '#ffd166', axiom: '#ff5c7a', okafor: '#c3b5ff', lazarus: '#39ff88', newton: '#f0d9a0', leibniz: '#9cc6ff', fifth: '#ff3b5c', sys: '#ffd166' };
