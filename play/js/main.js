// Q.E.D. · pixel stage, full-resolution lettering, and browser entry point.
import { W, H, TS, clamp, lerp, ease, hash, input, bindCanvas, pollPad, releaseKeys, endFrameInput, Audio } from './engine.js?v=v0.7.12';
import { P, mk, pline, dashLine, drawGlow, drawStudent, drawEuclid, drawOrb, portrait, NAMECOL, NAMES } from './art.js?v=v0.7.12';
import { ROOMS, RULER } from './rooms.js?v=v0.7.12';
import { VERSION } from './version.js?v=v0.7.12';
import { grade } from './progress.js?v=v0.7.12';
import { Game, formatTime, splitTime, doorOpen } from './game.js?v=v0.7.12';
import { initTouch, touchText, touch } from './touch.js?v=v0.7.12';
import { SAFE_R, charge as sigilCharge } from './hell.js?v=v0.7.12';

let fontRevision = 0;
document.fonts?.addEventListener('loadingdone', () => fontRevision++);
// VT323 is a readable pixel face with a small x-height; every canvas font size is
// scaled up here so layout code can keep its original sizes.
const FONT_SCALE = 1.38, fontProp = globalThis.CanvasRenderingContext2D && Object.getOwnPropertyDescriptor(CanvasRenderingContext2D.prototype, 'font');
if (fontProp?.set) Object.defineProperty(CanvasRenderingContext2D.prototype, 'font', {
  configurable: true, get() { return fontProp.get.call(this); },
  set(v) { fontProp.set.call(this, String(v).replace(/^(\d+ )?([\d.]+)px/, (m, w, n) => '400 ' + (n * FONT_SCALE).toFixed(1) + 'px')); }
});
const TAU = Math.PI * 2, UI = 'VT323, ui-monospace, monospace', MONO = 'VT323, ui-monospace, monospace';
const BG = '#0b1420', PANEL = '#101b29', RULE = '#395061', DIM = '#9eaeb5', PAPER = '#f3e8c9', BRASS = '#efbc65';
const rect = (g, x, y, w, h, c) => {
  g.fillStyle = c;
  g.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
};
function poly(g, points, c) {
  g.fillStyle = c; g.beginPath(); g.moveTo(points[0], points[1]);
  for (let i = 2; i < points.length; i += 2) g.lineTo(points[i], points[i + 1]);
  g.closePath();
  g.fill();
}
function ring(g, x, y, r, color, width = 1, from = 0, to = TAU) {
  g.strokeStyle = color;
  g.lineWidth = width;
  g.beginPath();
  g.arc(x, y, r, from, to);
  g.stroke();
}
function diamond(g, x, y, r, color) {
  x = Math.round(x); y = Math.round(y);
  for (let i = -r; i <= r; i++) rect(g, x - r + Math.abs(i), y + i, (r - Math.abs(i)) * 2 + 1, 1, color);
}
// VT323 has no Greek. Capitals with a Latin twin borrow it; the rest are drawn as pixel glyphs.
const GREEK_TWIN = { Α:'A', Β:'B', Ε:'E', Ζ:'Z', Η:'H', Ι:'I', Κ:'K', Μ:'M', Ν:'N', Ο:'O', Ρ:'P', Τ:'T', Υ:'Y', Χ:'X' };
const GREEK_PIX = {
  Γ: ['11111','10000','10000','10000','10000'],
  Δ: ['00100','01010','01010','10001','11111'],
  Θ: ['01110','10001','11111','10001','01110'],
  Λ: ['00100','01010','01010','10001','10001'],
  Ξ: ['11111','00000','01110','00000','11111'],
  Π: ['11111','10001','10001','10001','10001'],
  Σ: ['11111','01000','00100','01000','11111'],
  Φ: ['01110','10101','10101','01110','00100'],
  Ψ: ['10101','10101','01110','00100','00100'],
  Ω: ['01110','10001','10001','01010','11011'],
};
// Whole-pixel cells keep the glyphs as crisp as the font around them.
function pixelGreek(g, str, x, y, align) {
  const parts = [...str.replace(/[Α-Ω]/g, c => GREEK_TWIN[c] || c)].reduce((a, c) => {
    if (GREEK_PIX[c] || !a.length || typeof a[a.length - 1] !== 'string') a.push(GREEK_PIX[c] ? { glyph: GREEK_PIX[c] } : c);
    else a[a.length - 1] += c;
    return a;
  }, []);
  const m = g.measureText('H'), capTop = y - m.actualBoundingBoxAscent, capH = m.actualBoundingBoxAscent + m.actualBoundingBoxDescent;
  const u = Math.max(1, Math.round(capH / 5)), adv = Math.max(g.measureText('M').width, 5 * u + 1);
  const top = Math.round(capTop + (capH - 5 * u) / 2);
  const width = parts.reduce((w, p) => w + (typeof p === 'string' ? g.measureText(p).width : adv), 0);
  let cx = align === 'center' ? x - width / 2 : align === 'right' ? x - width : x;
  g.textAlign = 'left';
  for (const p of parts) {
    if (typeof p === 'string') { g.fillText(p, cx, y); cx += g.measureText(p).width; continue; }
    const ox = Math.round(cx + (adv - 5 * u) / 2);
    p.glyph.forEach((row, j) => [...row].forEach((bit, i) => {
      if (bit === '1') g.fillRect(ox + i * u, top + j * u, u, u);
    }));
    cx += adv;
  }
}
function label(g, str, x, y, size = 9, color = PAPER, font = UI, align = 'left', weight = 400) {
  str = touchText(str);
  g.font = weight + ' ' + size + 'px ' + font;
  g.textAlign = align;
  g.textBaseline = 'middle';
  g.fillStyle = color;
  if (/[Α-Ω]/.test(str) && font.startsWith('VT323')) pixelGreek(g, String(str), x, y, align);
  else g.fillText(str, x, y);
}
function wrap(g, str, width) {
  str = touchText(str);
  const result = [];
  for (const paragraph of String(str).split('\n')) {
    let line = '';
    for (const word of paragraph.split(/\s+/)) {
      const candidate = line ? line + ' ' + word : word;
      if (line && g.measureText(candidate).width > width) {
        result.push(line);
        line = word;
      } else line = candidate;
    }
    result.push(line);
  }
  return result;
}
function panel(g, x, y, w, h, accent = BRASS) {
  rect(g, x + 2, y + 3, w, h, '#050914cc'); rect(g, x, y, w, h, RULE); rect(g, x + 1, y + 1, w - 2, h - 2, PANEL);
  rect(g, x, y, 2, h, accent);
}
function tickMark(g, x, y, c, size = 3) {
  rect(g, x - size, y, size * 2 + 1, 1, c); rect(g, x, y - size, 1, size * 2 + 1, c);
}
function eye(g, x, y, color, scale = 1) {
  poly(g, [x - 7 * scale, y, x - 3 * scale, y - 4 * scale, x + 3 * scale, y - 4 * scale, x + 7 * scale, y, x + 3 * scale, y + 4 * scale, x - 3 * scale, y + 4 * scale], color);
  rect(g, x - 2 * scale, y - 2 * scale, 4 * scale, 4 * scale, BG); rect(g, x, y - scale, scale, 2 * scale, P.white);
}
function lightBeam(g, ax, ay, bx, by, core, outer, alpha = 1) {
  g.save(); g.globalCompositeOperation = 'lighter'; g.strokeStyle = outer;
  g.beginPath();
  g.moveTo(Math.round(ax) + .5, Math.round(ay) + .5);
  g.lineTo(Math.round(bx) + .5, Math.round(by) + .5);
  g.lineWidth = 6; g.globalAlpha = .085 * alpha; g.stroke();
  g.lineWidth = 3; g.globalAlpha = .23 * alpha; g.stroke();
  g.globalAlpha = alpha; pline(g, ax, ay, bx, by, core); g.restore();
}

// Title plate: a brass jointed compass resting on the actual construction.
// All marks are drawn on the virtual pixel canvas, including the logo strokes.
const LOGO = [
  [[6, 0], [29, 0], [35, 6], [35, 29], [29, 35], [6, 35], [0, 29], [0, 6], [6, 0]],
  [[22, 24], [37, 39]], [[44, 32], [44, 35]], [[80, 0], [56, 0], [56, 35], [81, 35]],
  [[57, 17], [76, 17]], [[89, 32], [89, 35]], [[102, 35], [102, 0], [121, 0], [134, 11], [134, 24], [122, 35], [102, 35]], [[143, 32], [143, 35]]
];
function titleLogo(g, t) {
  const ox = 24, oy = 53, amount = clamp((t + 8) / 64, 0, 1);
  let total = 0;
  for (const path of LOGO) for (let i = 1; i < path.length; i++) total += Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]);
  let traversed = 0;
  for (const path of LOGO) {
    for (let i = 1; i < path.length; i++) {
      const a = path[i - 1], b = path[i], x = ox + a[0], y = oy + a[1], dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy);
      pline(g, x, y, x + dx, y + dy, '#514738', 3);
      const u = clamp((total * amount - traversed) / len, 0, 1);
      if (u > 0) {
        pline(g, x + 1, y + 2, x + dx * u + 1, y + dy * u + 2, '#725034', 4);
        pline(g, x, y, x + dx * u, y + dy * u, BRASS, 4);
        pline(g, x - 1, y - 1, x + dx * u - 1, y + dy * u - 1, '#ffdea0');
        if (u < 1) drawGlow(g, x + dx * u, y + dy * u, P.gold, 13, .75);
      }
      traversed += len;
    }
  }
  for (const path of LOGO) {
    const [x, y] = path[0]; rect(g, ox + x - 1, oy + y - 1, 2, 2, P.goldL);
  }
}

function makeTitlePlate() {
  const [c, g] = mk(W, H);
  const gradient = g.createLinearGradient(0, H, W, 0);
  gradient.addColorStop(0, '#0b1420');
  gradient.addColorStop(.49, '#13232f');
  gradient.addColorStop(1, '#24423f');
  g.fillStyle = gradient; g.fillRect(0, 0, W, H);
  for (let i = 0; i < 1500; i++) rect(g, hash(i, 41) * W, hash(i, 83) * H, 1, 1, i % 2 ? '#dcedce06' : '#03071513');
  // The angled drafting sheet has a cut edge, a ruled border and centre marks.
  poly(g, [202, -2, W, -2, W, H, 179, H], '#09151c');
  poly(g, [204, -2, W, -2, W, H, 182, H], '#244442');
  g.save();
  g.beginPath();
  g.moveTo(205, 0);
  g.lineTo(W, 0);
  g.lineTo(W, H);
  g.lineTo(183, H);
  g.closePath();
  g.clip();
  for (let x = 178; x < W; x += 8) rect(g, x, 0, 1, H, (x - 178) % 32 ? '#2d4c49' : '#375754');
  for (let y = 0; y < H; y += 8) rect(g, 175, y, W - 175, 1, y % 32 ? '#2d4c49' : '#375754');
  for (let i = 0; i < 1450; i++) rect(g, 182 + hash(i, 12) * 205, hash(i, 52) * H, 1, 1, '#cbd4ae12');
  for (let y = -10; y < H; y += 4) pline(g, 185, y, 190, y - 5, '#678276');
  ring(g, 295, 168, 74, '#87a28c');
  ring(g, 295, 168, 72, '#45655b');
  ring(g, 218, 168, 77, '#799782', 1, -2.75, 1.05);
  dashLine(g, 171, 168, 396, 168, '#96a58b', 6, 3); dashLine(g, 295, 31, 295, 223, '#96a58b', 6, 3);
  pline(g, 218, 168, 256, 102, '#6c8977'); pline(g, 256, 102, 295, 168, '#89a28a');
  ring(g, 295, 168, 17, '#547568', 1, Math.PI, Math.PI * 1.65); tickMark(g, 295, 168, '#c7c6a3', 4);
  // A loose straightedge behind the instrument.
  poly(g, [216, 203, 389, 152, 393, 165, 220, 216], '#142d30');
  poly(g, [213, 201, 389, 149, 393, 162, 218, 214], '#628079');
  pline(g, 213, 201, 388, 149, '#b9bf9f'); pline(g, 218, 213, 393, 161, '#89988a');
  for (let i = 0; i < 46; i++) {
    const x = 216 + i * 4, y = 201 - i * 1.18;
    pline(g, x, y, x + 1, y + (i % 4 ? 3 : 6), '#344f4c');
  }
  g.restore();
  pline(g, 204, 0, 182, 216, '#879483'); pline(g, 206, 0, 184, 216, '#374f4d');
  // Machined compass legs. Choose wide silhouette facets and single-pixel
  // highlights so the hinge, knurling, clamp screw and steel nib read at 1x.
  poly(g, [278, 53, 288, 58, 247, 139, 225, 170, 220, 171, 234, 130], '#0b1d22');
  poly(g, [283, 54, 293, 49, 345, 151, 354, 177, 346, 185, 335, 159], '#0b1d22');
  poly(g, [273, 48, 283, 53, 242, 137, 231, 147, 229, 137], '#785b3d');
  poly(g, [275, 48, 282, 52, 239, 134, 231, 141, 234, 130], '#d7aa69');
  pline(g, 275, 49, 234, 132, '#fff0bb', 2); pline(g, 279, 61, 243, 131, '#9b744b', 2);
  poly(g, [230, 133, 241, 138, 228, 157, 220, 168, 223, 151], '#748d8d');
  pline(g, 232, 139, 219, 168, '#f1ead1', 2); pline(g, 224, 156, 218, 168, '#fff6d1');
  poly(g, [283, 48, 292, 46, 333, 119, 326, 128, 316, 113], '#987141');
  poly(g, [285, 47, 291, 45, 330, 117, 325, 122], '#edc783');
  pline(g, 291, 48, 329, 117, '#fff0b7', 2); pline(g, 283, 55, 317, 117, '#65513a', 2);
  poly(g, [326, 112, 335, 111, 345, 153, 340, 167, 326, 130], '#c59c63');
  poly(g, [331, 119, 334, 117, 344, 155, 341, 161], '#4a5859');
  pline(g, 327, 127, 336, 158, '#ffe0a0', 2);
  poly(g, [336, 157, 344, 153, 349, 167, 348, 178, 342, 171], '#bf9870');
  poly(g, [344, 169, 348, 166, 348, 178], '#273138');
  pline(g, 248, 105, 319, 102, '#142d2f', 3); pline(g, 249, 103, 318, 100, '#c4c4a1', 2);
  for (let i = 0; i < 19; i++) rect(g, 252 + i * 3, 102 - i * .043, 1, 2, '#72817b');
  rect(g, 282, 97, 8, 10, '#654e37');
  rect(g, 282, 97, 8, 2, '#f7d59b');
  rect(g, 284, 99, 4, 7, '#c7985f');
  for (let i = 0; i < 4; i++) rect(g, 282, 100 + i * 2, 8, 1, '#8c6946');
  poly(g, [275, 34, 276, 11, 283, 8, 287, 11, 286, 34], '#564a39');
  poly(g, [277, 31, 278, 10, 282, 9, 284, 11, 283, 32], '#d7ae77');
  for (let i = 0; i < 7; i++) pline(g, 276, 12 + i * 2, 285, 11 + i * 2, '#96744e');
  for (const [r, col] of [[16, '#17282a'], [14, '#a17c4d'], [12, '#f3d198'], [10, '#9c7648'], [8, '#d9b780'], [5, '#7b6a52']]) {
    g.fillStyle = col; g.beginPath(); g.arc(282, 43, r, 0, TAU); g.fill();
  }
  ring(g, 281, 42, 11, '#fff1b9', 1, 3.45, 5.8); pline(g, 279, 46, 285, 39, '#4c4c40', 2);
  for (const [x, y] of [[234, 137], [329, 119], [249, 103], [317, 101]]) {
    diamond(g, x, y, 3, '#665640'); diamond(g, x, y, 2, '#dcbf87'); rect(g, x, y, 1, 1, '#425253');
  }
  for (const [x, y] of [[218, 168], [348, 178]]) {
    ring(g, x, y, 5, '#b6bfa0');
    tickMark(g, x, y, '#f2dfac', 2);
  }
  return c;
}
const titlePlate = makeTitlePlate();

function makeVignette() {
  const [c, g] = mk(W, H), v = g.createRadialGradient(W / 2, H / 2, 65, W / 2, H / 2, 220);
  v.addColorStop(0, '#02051000');
  v.addColorStop(1, '#0205108c');
  g.fillStyle = v;
  g.fillRect(0, 0, W, H);
  return c;
}
const vignette = makeVignette();

function fittings(g, game) {
  const r = game.room, t = game.worldTime, p = game.player;
  for (const c of r.cameras) {
    const x = c.x, y = c.y, angle = Math.atan2(p.y - 9 - y, p.x - x);
    rect(g, x - 2, y - 3, 5, 4, P.steelD); rect(g, x - 5, y, 11, 3, P.metalD); rect(g, x - 4, y, 9, 1, P.steel);
    rect(g, x - 3, y + 3, 7, 3, P.metal); const lx = x + Math.cos(angle) * 3, ly = y + 2 + Math.sin(angle) * 2;
    rect(g, lx, ly, 2, 2, Math.floor(t / 35) % 5 ? P.red : P.redD); drawGlow(g, lx, ly, P.red, 9, .18);
  }
  for (const d of r.doors) if (!doorOpen(r, d.tx)) {
    rect(g, d.x - 6, d.y - 8, 12, 16, '#321e35'); rect(g, d.x - 6, d.y - 8, 2, 16, '#9b6266');
    for (let j = -6; j < 8; j += 5) pline(g, d.x - 3, d.y + j, d.x + 2, d.y + j - 3, '#ab5d57', 2);
    rect(g, d.x + 4, d.y - 8, 2, 16, P.redD); rect(g, d.x + 4, d.y - 4, 2, 4, P.redL);
  }
  for (const d of r.autoDoors) {
    rect(g, d.x - 8, d.y - 8, 2, 16, P.steelD); rect(g, d.x + 6, d.y - 8, 2, 16, P.steelD);
    const w = Math.round(6 * (1 - d.open));
    if (w) {
      rect(g, d.x - 6, d.y - 8, w, 16, '#42616d'); rect(g, d.x + 6 - w, d.y - 8, w, 16, '#345160');
    }
    rect(g, d.x - 7, d.y - 6, 1, 4, d.near ? P.cyan : P.gold);
  }
  for (const plate of r.plates) {
    for (const edge of plate.edges) {
      const a = r.pin[edge[0]], b = r.pin[edge[1]], inked = plate.lit || plate.trail.includes(edge);
      if (inked) pline(g,a.x,a.y,b.x,b.y,plate.lit ? '#697c75' : P.teal);
      else dashLine(g,a.x,a.y,b.x,b.y,'#c6bca4',2,3,0);
    }
    if (!plate.lit) {
      const tip = r.pin[plate.tip], bob = Math.round(Math.sin(t*.09));
      ring(g,tip.x,tip.y,7,P.chalk);
      poly(g,[tip.x-3,tip.y-12+bob,tip.x+3,tip.y-12+bob,tip.x,tip.y-7+bob],P.white);
    }
  }
  for (const e of r.emitters) {
    rect(g, e.x - 8, e.y - 8, 16, 16, P.metalD); rect(g, e.x - 6, e.y - 6, 12, 12, P.steelD);
    rect(g, e.x - 5, e.y - 5, 10, 10, P.metal); ring(g, e.x, e.y, 4, P.redD, 2);
    pline(g, e.x, e.y, e.x + e.dx * 8, e.y + e.dy * 8, P.red, 3); rect(g, e.x - 1, e.y - 1, 3, 3, P.redL);
  }
  for (const rx of r.receivers) {
    rect(g, rx.x - 8, rx.y - 8, 16, 16, P.metalD);
    rect(g, rx.x - 6, rx.y - 6, 12, 12, P.steelD);
    rect(g, rx.x - 5, rx.y - 5, 10, 10, BG);
    ring(g, rx.x, rx.y, 4, rx.lit ? P.cyan : P.goldD);
    diamond(g, rx.x, rx.y, 2, rx.lit ? P.tealL : P.goldD);
    if (rx.lit) drawGlow(g, rx.x, rx.y, P.cyan, 19, .4);
  }
  for (const e of r.exits) {
    const open = !r.goals.length || r.solved, col = open ? P.tealL : P.redD;
    rect(g, e.x - 3, e.y - 8, 11, 16, open ? '#184044' : '#26172b');
    rect(g, e.x - 4, e.y - 8, 1, 16, open ? P.teal : P.redD);
    for (let y = -7; y < 8; y += 4) rect(g, e.x - 2, e.y + y, 10, 1, '#5ce1e622');
    if (e.bottom) {
      const dx = Math.floor(t / 12) % 3;
      pline(g, e.x - 4 + dx, e.y - 6, e.x - 1 + dx, e.y - 3, col);
      pline(g, e.x - 1 + dx, e.y - 3, e.x - 4 + dx, e.y, col);
      drawGlow(g, e.x, e.y - 6, open ? P.teal : P.red, 22, .28);
    }
  }
  for (const car of r.cars) {
    for (let i=0; i<car.stops.length; i++) {
      const stop=car.stops[i], previous=car.stops[i-1];
      if (previous) dashLine(g,previous.x,previous.y+8,stop.x,stop.y+8,'#86a393',3,4);
      ring(g,stop.x,stop.y+8,3,i<=car.furthest ? P.teal : P.steelD);
    }
    const x=car.x, y=car.y, motor=car.motors[Math.floor(car.progress)];
    rect(g,x-24,y,48,6,'#473827'); rect(g,x-24,y,48,2,P.goldL);
    for (let i=-21;i<=19;i+=8) pline(g,x+i,y+4,x+i+3,y+2,'#af8049',2);
    for (const side of [-1,1]) {
      ring(g,x+side*16,y+7,3,P.steelD,2);
      rect(g,x+side*16-1,y+6,2,2,P.chalk);
    }
    rect(g,x-7,y+4,14,10,'#253b38'); rect(g,x-6,y+4,12,1,P.steel);
    if (motor?.powered) drawGlow(g,x,y+8,P.cyan,13,.3);
  }
  for (const prism of r.prisms) {
    const {x,y} = prism;
    poly(g,[x-6,y+5,x,y-7,x+6,y+5], '#224258');
    pline(g,x-6,y+5,x,y-7,P.tealL); pline(g,x,y-7,x+6,y+5,P.chalk); pline(g,x-6,y+5,x+6,y+5,P.cyan);
    pline(g,x-2,y+2,x+2,y-2,P.goldL);
  }
  for (const seal of r.seals) if (!seal.lit) {
    diamond(g,seal.x,seal.y,6,P.redD); ring(g,seal.x,seal.y,4,P.redL);
    pline(g,seal.x-2,seal.y+2,seal.x+2,seal.y-2,P.chalk);
  }
  for (const h of r.hatches) {
    rect(g,h.x-8,h.y-8,16,16,'#51402f'); rect(g,h.x-6,h.y-6,12,12,'#24202a');
    for (let j=-4;j<6;j+=3) rect(g,h.x-4,h.y+j,8,1,BRASS);
    diamond(g,h.x+7,h.y-6,2,P.goldL);
  }
  for (const col of r.circuit?.seams || []) {
    const x = (col + .5) * TS;
    dashLine(g,x-1,16,x-1,r.pixelsH-48,'#589492',3,3,0);
    dashLine(g,x+1,16,x+1,r.pixelsH-48,'#86b2a4',2,4,2);
  }
  for (const k of r.checkpoints) {
    const active = game.checkpoint?.tx === k.tx && game.checkpoint?.ty === k.ty;
    rect(g, k.x - 1, k.y - 8, 2, 16, P.steel);
    poly(g, [k.x + 1, k.y - 8, k.x + 8, k.y - 5, k.x + 1, k.y - 2], active ? P.cyan : P.chalkD);
  }
  for (const item of r.items) if (!item.taken) {
    const y = item.y + Math.round(Math.sin(t * .065 + item.index) * 2);
    drawGlow(g, item.x, y, P.gold, 17, .34);
    rect(g, item.x - 4, y - 5, 8, 11, P.goldD);
    rect(g, item.x - 3, y - 5, 7, 9, P.goldL);
    rect(g, item.x - 2, y - 2, 4, 1, P.goldD);
    rect(g, item.x - 2, y, 3, 1, P.goldD);
    rect(g, item.x + 1, y + 2, 2, 2, P.ink);
  }
}
function plotLines(g, game) {
  for (const echo of game.echoes) {
    g.globalAlpha = echo.life / 21;
    dashLine(g, echo.ax, echo.ay, echo.bx, echo.by, echo.shatter ? P.redL : P.gold, 3, 4, Math.floor(echo.life));
    g.globalAlpha = 1;
  }
  for (const l of game.lines) {
    const bright = l.age < 11, wet = game.room.wet, live = l.powered, glow = live || l.extended ? P.cyan : P.gold;
    const drying = l.fuse != null && l.fuse < 30;
    lightBeam(g, l.ax, l.ay, l.bx, l.by, bright ? P.white : live ? P.tealL : drying ? P.orange : l.extended ? P.tealL : P.goldL, glow);
    if (wet || live) dashLine(g,l.ax,l.ay,l.bx,l.by,live ? P.white : '#69503e',live ? 3 : 2,live ? 9 : 5,live ? -Math.floor(game.worldTime*.55) : 0);
    if (l.fuse != null) {
      const x = (l.ax+l.bx)/2, y = (l.ay+l.by)/2+5;
      rect(g,x-9,y,18,3,P.ink); rect(g,x-8,y+1,16*l.fuse/wet,1,drying ? P.orange : P.gold);
    }
    if (l.extended) dashLine(g, l.ax, l.ay + 1, l.bx, l.by + 1, '#5ce1e655', 3, 9, Math.floor(game.worldTime * .3));
  }
  const d = game.drag;
  if (d) {
    const color = d.error ? P.redL : d.snap ? P.goldL : P.cyan;
    g.save(); g.setLineDash([2, 5]); ring(g, d.a.x, d.a.y, RULER, '#8dcaf659'); g.restore();
    dashLine(g, d.a.x, d.a.y, d.x, d.y, color, 4, 3, Math.floor(game.clock / 2));
    if (d.snap) ring(g, d.x, d.y, 7 + Math.sin(game.clock * .17) * 1.6, color);
  }
}
function plotPoints(g, game) {
  for (const p of game.room.points) {
    const t = game.worldTime, hot = game.hoverPoint === p || game.drag?.a === p || game.drag?.snap === p;
    drawGlow(g, p.x, p.y, P.gold, hot ? 21 : 14, hot ? .52 : .27);
    diamond(g, p.x, p.y, hot ? 5 : 4, '#634e37');
    diamond(g, p.x, p.y, 3, P.gold);
    diamond(g, p.x, p.y, 1, P.goldL);
    if (hot) {
      const rr = 7 + Math.sin(t * .12); ring(g, p.x, p.y, rr, P.goldL);
    }
    if (p.source) {
      rect(g,p.x-5,p.y-5,11,11,'#284b45'); ring(g,p.x,p.y,6,P.tealL);
      tickMark(g,p.x,p.y,P.white,3);
    } else if (p.motor) {
      rect(g,p.x-5,p.y-5,11,11,'#2d3932'); ring(g,p.x,p.y,6,p.powered?P.tealL:BRASS);
      for (let i=-3;i<=3;i+=3) pline(g,p.x+i-1,p.y+2,p.x+i+1,p.y-2,p.powered?P.white:BRASS);
    } else if (p.goalType === 'socket') {
      rect(g,p.x-5,p.y-5,11,11,'#182e32'); ring(g,p.x,p.y,6,p.lit ? P.tealL : P.chalk,1.5);
      if (p.charge > 0) ring(g,p.x,p.y,4,P.cyan,2,-Math.PI/2,-Math.PI/2+TAU*p.charge/18);
      if (p.lit) diamond(g,p.x,p.y,2,P.white);
    }
    if (p.path) {
      rect(g, p.x - 6, p.y, 2, 1, P.goldD); rect(g, p.x + 5, p.y, 2, 1, P.goldD);
    }
  }
}
function instruments(g, game) {
  for (const {a,b,closed} of game.room.contacts || []) {
    pline(g,a.x-3,a.y+6,a.x+3,a.y+6,P.gold);
    pline(g,b.x-4,b.y+8,b.x+4,b.y+8,closed ? P.white : P.steel);
  }
  for (const e of game.room.enemies) if (e.alive && e.goalType === 'air') {
    const x=e.x,y=e.y;
    ring(g,x,y,9,game.player.grounded ? P.steel : P.tealL,1,0,Math.PI);
    pline(g,x-6,y-8,x-9,y-11,P.gold); pline(g,x+6,y-8,x+9,y-11,P.gold);
  }
}
function drawFifth(g, game) {
  const b = game.boss; if (!b || b.state === 'won') return;
  const x = b.x, y = b.y, t = game.worldTime, cx = game.room.pixelsW / 2, fy = game.room.pixelsH - 16;
  const open = b.state === 'exposed', rails = b.rails;
  if (b.state === 'guide') {
    const col = Math.floor(b.age / 5) % 2 ? '#ff90a7' : '#a65b74';
    for (const s of [-1, 1]) {
      dashLine(g, cx + s * rails, y + 11, cx + s * rails, fy, col, 3, 5, Math.floor(t * .6));
      if (b.phase === 3) dashLine(g, cx + s * rails, y + 11, cx + s * rails - s * (fy - y - 11) * .5, fy, col, 3, 5, Math.floor(t * .6));
    }
  }
  if (b.state === 'aim' || b.state === 'slam') {
    const w = 9 + Math.round(clamp(b.age / b.duration, 0, 1) * 12);
    rect(g, b.target - w, fy - 2, w * 2, 2, P.red);
    ring(g, b.target, fy - 2, w, '#ff627755');
    diamond(g, b.target, fy - 3, 2, P.redL);
    dashLine(g, b.target, b.y + 16, b.target, fy - 5, '#f87f8c99', 2, 6, Math.floor(t / 2));
  }
  for (const off of [-12, 11]) {
    rect(g, x - rails - 2, y + off - 2, rails * 2 + 4, 5, '#251823');
    rect(g, x - rails, y + off - 1, rails * 2, 3, '#8c364a');
    rect(g, x - rails, y + off - 1, rails * 2, 1, '#ffc5c9'); rect(g, x - rails, y + off + 1, rails * 2, 1, P.red);
    for (const sign of [-1, 1]) {
      rect(g, x + sign * rails - 3, y + off - 3, 6, 7, P.steelD);
      rect(g, x + sign * rails - 2, y + off + 2, 4, 2, P.redL);
    }
  }
  poly(g, [x - 27, y, x - 18, y - 16, x + 14, y - 16, x + 26, y - 4, x + 24, y + 8, x + 14, y + 16, x - 18, y + 16], '#1a121f');
  poly(g, [x - 24, y, x - 16, y - 13, x + 13, y - 13, x + 22, y - 3, x + 20, y + 6, x + 12, y + 13, x - 15, y + 13], '#544153');
  poly(g, [x - 24, y, x - 16, y - 13, x + 13, y - 13, x + 20, y - 6, x - 13, y - 6], '#8c7280');
  poly(g, [x - 20, y + 2, x - 13, y - 5, x + 14, y - 5, x + 18, y, x + 11, y + 10, x - 12, y + 10], '#301e31');
  pline(g, x - 15, y - 4, x - 10, y + 4, P.gold, 2); pline(g, x - 10, y + 4, x - 5, y - 4, P.gold, 2);
  const ex = open ? x : x + 7, ey = open ? y : y + 1;
  drawGlow(g, ex, ey, open ? P.gold : P.red, open ? 28 : 18, open ? .62 : .38);
  diamond(g, ex, ey, open ? 9 : 5, open ? P.goldD : P.redD);
  diamond(g, ex, ey, open ? 6 : 3, open ? P.goldL : P.red);
  rect(g, ex - 2, ey - 1, 5, 3, P.white);
  if (open) {
    const radius = 12 + Math.sin(t * .15);
    ring(g,ex,ey,radius,'#684931');
    ring(g,ex,ey,radius,P.goldL,2,-Math.PI/2,-Math.PI/2+TAU*(1-clamp(b.age/b.duration,0,1)));
  }
  for (let i=0;i<3-b.hp;i++) {
    const cx=x-16+i*12; pline(g,cx,y-12,cx+3,y-8,P.goldL); pline(g,cx+3,y-8,cx+1,y-4,P.ink);
  }
}
function deletionWall(g, game) {
  const c = game.chase; if (!c?.active || c.remaining > 0) return;
  const left = Math.floor(game.camera.x) - 8, top = Math.floor(game.camera.y) - 8, t = Math.floor(game.worldTime / 3);
  if (c.dir === 'right') {
    if (c.edge < left - 10) return;
    rect(g, left, top, c.edge - left, H + 20, '#14091e');
    for (let y = top; y < top + H + 20; y += 3) {
      const n = hash(Math.floor(y / 3), t), x = c.edge + n * 7;
      rect(g, x - 4, y, 4 + n * 6, 2, n > .71 ? P.redL : P.redD); rect(g, x - 15 - n * 28, y, 7 + n * 8, 1, '#993153');
    }
  } else {
    if (c.edge > top + H + 18) return;
    rect(g, left, c.edge, W + 20, Math.max(0, top + H + 20 - c.edge), '#14091e');
    for (let x = left; x < left + W + 20; x += 4) {
      const n = hash(Math.floor(x / 4), t), y = c.edge - n * 7;
      rect(g, x, y, 3, 4 + n * 5, n > .71 ? P.redL : P.redD); rect(g, x, y + 9 + n * 22, 3, 6, '#993153');
    }
  }
}
const studentPose = { x: 0, y: 0 };
function playerSprite(g, p, podFrames) {
  studentPose.face = p.face;
  studentPose.t = p.t;
  studentPose.anim = p.anim;
  studentPose.drawing = p.drawing;
  studentPose.blink = p.blink;
  g.save();
  g.translate(Math.round(p.x), Math.round(p.y));
  if (podFrames > 0) {
    const u = 1 - podFrames / 24;
    g.translate(Math.round(-16 * (1 - u)), Math.round(-7 * (1 - u) - 8 * Math.sin(Math.PI * u)));
    g.rotate(-.95 * (1 - u));
  }
  const squash = clamp(p.squash * .085, -.16, .2);
  g.scale(1 + squash, 1 - squash);
  drawStudent(g, studentPose);
  g.restore();
}
// Chalk circles: safe ground. Bullets dissolve at the line.
function safeCircles(g, game, ox) {
  const t = game.worldTime;
  for (const c of game.room.safe) {
    if (c.x < ox - 40 || c.x > ox + W + 40) continue;
    const cy = c.y - 10, here = game.checkpoint && game.checkpoint.tx === c.tx && game.checkpoint.ty === c.ty;
    g.globalAlpha = .07; g.fillStyle = here ? P.tealL : P.goldL;
    g.beginPath(); g.arc(c.x, cy, SAFE_R, 0, TAU); g.fill();
    g.globalAlpha = here ? .75 : .5;
    for (let i = 0; i < 28; i++) {
      const a = i / 28 * TAU + t * .004;
      rect(g, c.x + Math.cos(a) * SAFE_R - .5, cy + Math.sin(a) * SAFE_R - .5, i % 2 ? 1 : 2, 1, here ? P.tealL : P.goldL);
    }
    g.globalAlpha = 1;
  }
}
// Sigils: a turning chalk polygon around a red eye that brightens before a volley.
function sigils(g, game, ox) {
  const t = game.worldTime;
  for (const s of game.room.sigils) {
    if (!s.alive || s.x < ox - 30 || s.x > ox + W + 30) continue;
    const k = sigilCharge(s), sides = s.p === 'ring' ? 6 : s.p === 'spiral' ? 5 : s.p === 'aim' ? 3 : 4;
    const col = s.armour ? P.steel : P.redL, rad = 7 + k * 1.5, spin = s.pulse * (s.p === 'spiral' ? .05 : .015);
    drawGlow(g, s.x, s.y, s.armour ? P.steelD : P.red, 14 + Math.round(k * 4) * 2, .25 + Math.round(k * 4) * .09);
    g.strokeStyle = col; g.lineWidth = 1; g.beginPath();
    for (let i = 0; i <= sides; i++) {
      const a = spin + i / sides * TAU, x = s.x + Math.cos(a) * rad, y = s.y + Math.sin(a) * rad;
      if (i) g.lineTo(x, y); else g.moveTo(x, y);
    }
    g.stroke();
    if (s.armour) { g.strokeStyle = P.steelD; g.beginPath(); g.arc(s.x, s.y, rad + 2.5, 0, TAU); g.stroke(); }
    rect(g, s.x - 2, s.y - 2, 4, 4, '#2a0b14');
    rect(g, s.x - 1, s.y - 1, 2, 2, k > .6 ? '#ffffff' : P.redL);
  }
}
const SHOT_COL = { ring: '#ff3d7a', spiral: '#b36bff', aim: '#ff3a2a', rain: '#3fd0ff', wall: '#ffa21f' };
function shots(g, game, ox, oy) {
  for (const b of game.shots) {
    if (b.x < ox - 4 || b.x > ox + W + 4 || b.y < oy - 4 || b.y > oy + H + 4) continue;
    const col = SHOT_COL[b.kind] || P.redL;
    const x = Math.round(b.x), y = Math.round(b.y);
    g.globalAlpha = .45; rect(g, Math.round(b.x - b.vx * 4) - 1, Math.round(b.y - b.vy * 4) - 1, 2, 2, col); g.globalAlpha = 1;
    rect(g, x - 3, y - 2, 6, 4, '#12040c'); rect(g, x - 2, y - 3, 4, 6, '#12040c');
    rect(g, x - 2, y - 1, 4, 2, col); rect(g, x - 1, y - 2, 2, 4, col);
    rect(g, x - 1, y - 1, 2, 2, '#ffffff');
  }
}
function world(g, game) {
  const r = game.room, c = game.camera, ox = Math.round(c.x + c.dx), oy = Math.round(c.y + c.dy), p = game.player, t = game.worldTime;
  g.drawImage(r.layers.far, -Math.round(c.x * .2) % W, -Math.round(c.y * .2) % H);
  g.drawImage(r.layers.mid, -Math.round(c.x * .45) % W, -Math.round(c.y * .08));
  g.save(); g.translate(-ox, -oy);
  g.globalAlpha = .64;
  g.drawImage(r.art.back, 0, 0);
  g.globalAlpha = 1;
  g.drawImage(r.art.tiles, 0, 0);
  if (r.id === 'pod') {
    const x = r.spawn.x - 15, y = r.spawn.y - 38;
    rect(g, x - 9, y, 23, 38, '#1a2a3d');
    rect(g, x - 8, y + 1, 21, 34, '#647c8b');
    rect(g, x - 6, y + 3, 17, 28, '#1c444c');
    rect(g, x - 5, y + 5, 14, 22, '#142d38');
    rect(g, x - 3, y + 6, 2, 18, '#38616b');
    rect(g, x - 5, y + 32, 10, 2, P.tealL);
    rect(g, x + 12, y + 5, 4, 27, P.steelD);
    rect(g, x + 13, y + 8, 1, 18, P.steel);
    drawGlow(g, x, y + 25, P.teal, 22, .18);
  }
  fittings(g, game); safeCircles(g, game, ox);
  for (let i = 0; i < 22; i++) {
    const x = ox + ((hash(i, 31) * W + t * (.03 + i % 3 * .02) - ox * .3 + W * 10) % W);
    const y = oy + ((hash(i, 57) * H - t * .05 - oy * .18 + H * 10000) % H);
    rect(g, x, y, 1, 1, i % 5 ? '#bac7e039' : '#ebbd6877');
  }
  plotLines(g, game); plotPoints(g, game);
  if (game.euclid.visible) drawEuclid(g, game.euclid.x, game.euclid.y, t, p.face, game.euclid.mood);
  for (const e of r.enemies) if (e.alive && e.x > ox - 20 && e.x < ox + W + 20) game.drawEnemy(g, e);
  sigils(g, game, ox);
  instruments(g, game); drawFifth(g, game);
  const amb = game.amb;
  if (amb?.kind === 'dim') { // brown-out: a dark wash that stutters back on
    const k = amb.t < 20 ? amb.t / 20 : amb.t > 120 ? (150 - amb.t) / 30 : (hash(7, Math.floor(amb.t / 4)) > .8 ? .5 : 1);
    g.globalAlpha = .45 * k; rect(g, ox, oy, W, H, '#03040a'); g.globalAlpha = 1;
  } else if (amb?.kind === 'sweep') {
    const y = oy + (amb.t / 150) * (H + 40) - 20;
    g.globalAlpha = .25; rect(g, ox, y, W, 3, '#ff3b5c'); g.globalAlpha = .08; rect(g, ox, y - 18, W, 18, '#ff3b5c'); g.globalAlpha = 1;
  }
  if (!p.dead) {
    if (p.material > 0) {
      drawGlow(g, p.x, p.y - 8, P.teal, 20, p.material / 30);
      for (let i = 0; i < 5; i++) rect(g, p.x - 8 + i * 4, p.y - 20 + (game.clock + i * 3) % 20, 2, 1, P.tealL);
    }
    playerSprite(g, p, game.podFrames);
  }
  shots(g, game, ox, oy);
  for (const o of game.orbs) {
    pline(g, o.x - o.dx * 5, o.y - o.dy * 5, o.x, o.y, P.redD, 2);
    drawOrb(g, o, t);
  }
  for (let i = 0; i < game.beamCount; i++) {
    const b = game.beams[i];
    lightBeam(g, b.x, b.y, b.bx, b.by, '#fff0ee', b.boss ? '#ff4568' : '#ff635d');
    drawGlow(g, b.bx, b.by, b.reflect ? P.gold : P.red, 12, .36);
  }
  for (const d of game.debris) {
    g.save();
    g.translate(Math.round(d.x), Math.round(d.y));
    g.rotate(d.angle);
    g.globalAlpha = Math.min(1, d.life / 12);
    g.drawImage(d.sprite, -16, -16);
    g.restore();
  }
  for (const q of game.particles) {
    g.globalAlpha = Math.min(1, q.life / 8);
    rect(g, q.x, q.y, q.size, q.size, q.color);
  }
  g.globalAlpha = 1; deletionWall(g, game); g.restore();
  if (game.drag) {
    rect(g, 0, 0, W, H, '#3878bb24'); rect(g, 0, 0, W, 1, '#7ba8d5');
  }
  g.drawImage(vignette, 0, 0);
}

// The cutscenes have their own stage. The clock numeral and scanner carriage
// are animated in scene time, independently of dialogue and world physics.
function laboratory(g, game, age) {
  const grad = g.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, '#0b111f');
  grad.addColorStop(.7, '#203241');
  grad.addColorStop(1, '#10202b');
  g.fillStyle = grad; g.fillRect(0, 0, W, H);
  const vx = 192, vy = 103;
  for (let x = -360; x < 770; x += 48) pline(g, vx, vy, x, H, '#304753');
  for (const y of [118, 124, 135, 152, 180, 208]) rect(g, 0, y, W, 1, '#3b5059');
  for (const side of [-1, 1]) {
    for (let i = 0; i < 4; i++) {
      const x = 192 + side * (84 + i * 32), h = 50 + i * 8, y = 113 - h;
      rect(g, x - 12, y, 23, h, '#0b1623'); rect(g, x - 11, y + 1, 21, 2, '#586c73');
      for (let j = 0; j < 6; j++) {
        rect(g, x - 9, y + 5 + j * (h - 8) / 6, 17, 4, '#20333e');
        rect(g, x - 7, y + 6 + j * (h - 8) / 6, Math.floor((j + i) % 4) + 2, 1, Math.sin(age * .045 + i + j) > 0 ? P.teal : '#6e918a');
      }
    }
  }
  // A recessed observation window and the two cooling pipes above it.
  rect(g, 113, 20, 158, 86, '#111920');
  rect(g, 115, 21, 154, 82, '#50626a');
  rect(g, 118, 23, 148, 78, '#182c39');
  for (let x = 119; x < 266; x += 7) rect(g, x, 25, 1, 71, '#263947');
  for (let y = 28; y < 95; y += 8) rect(g, 119, y, 146, 1, '#293b45');
  for (const y of [12, 17]) {
    rect(g, 0, y, 290, 3, '#39515b'); rect(g, 0, y, 290, 1, '#6a8280');
  }
  for (let x = 11; x < 285; x += 33) rect(g, x, 11, 3, 9, '#1d2a36');
  const x = 192, y = 65;
  for (let j = 0; j < 4; j++) {
    pline(g, x - 28 + j * 5, y - 10, x - 40 + j * 5, 31, '#5c7480', 2);
    pline(g, x + 24 - j * 5, y + 9, x + 38 - j * 5, 94, '#526576', 2);
  }
  poly(g, [x - 37, y - 2, x - 25, y - 23, x + 21, y - 23, x + 37, y - 6, x + 31, y + 14, x + 16, y + 23, x - 23, y + 21], '#0e1823');
  poly(g, [x - 32, y - 2, x - 21, y - 18, x + 18, y - 18, x + 31, y - 4, x + 25, y + 12, x + 11, y + 17, x - 18, y + 15], '#485564');
  poly(g, [x - 27, y - 2, x - 15, y - 13, x + 16, y - 13, x + 25, y - 3, x + 19, y + 9, x - 17, y + 9], '#211725');
  eye(g, x, y - 1, P.red, 2.35); drawGlow(g, x, y, P.red, 34, .35 + Math.sin(age * .065) * .08);
  for (let i = 0; i < 4; i++) rect(g, 173 + i * 10, 98, 6, 2, i < 3 ? '#6e8b8d' : P.red);
  // The wall clock reads 03:12.
  const cx = 322, cy = 39, rr = 18;
  g.fillStyle = '#a39f87';
  g.beginPath();
  g.arc(cx, cy, rr, 0, TAU);
  g.fill();
  ring(g, cx, cy, rr, '#141b25', 3);
  const drop = game.scene.dropAt == null ? 0 : clamp((game.clock - game.scene.dropAt) / 38, 0, 1);
  for (let i = 1; i <= 12; i++) {
    const a = (i / 12) * TAU - Math.PI / 2;
    const px = cx + Math.cos(a) * 13, py = cy + Math.sin(a) * 13;
    if (i === 7) label(g, '7', px + drop * 5, py + drop * drop * 45, 7, drop ? P.goldL : '#273038', MONO, 'center');
    else rect(g, px, py, 2, 2, '#364047');
  }
  pline(g, cx, cy, cx + 8, cy + 1, '#18212a', 2); pline(g, cx, cy, cx + 12, cy - 4, '#202b31');
  // Foreground console with oscilloscope and status lamps.
  poly(g, [32, 129, 104, 119, 126, 139, 40, 151], '#546976');
  poly(g, [40, 151, 126, 139, 126, 201, 40, 211], '#152633');
  poly(g, [44, 130, 72, 127, 78, 134, 49, 138], '#092324');
  for (let i = 0; i < 23; i++) rect(g, 49 + i, 134 + Math.sin(i * .8 + age * .1) * 2 - i * .12, 1, 1, P.tealL);
  for (let i = 0; i < 8; i++) rect(g, 81 + i * 3, 129 - i * .3, 2, 2, i % 3 ? BRASS : P.red);
}
function lazarus(g, game, age) {
  const grad = g.createLinearGradient(0, 0, W, H);
  grad.addColorStop(0, '#15232d');
  grad.addColorStop(.55, '#1b3539');
  grad.addColorStop(1, '#09181e');
  g.fillStyle = grad; g.fillRect(0, 0, W, H);
  for (let i = 0; i < 10; i++) {
    rect(g, i * 44 - 1, 0, 2, H, '#344c4b'); rect(g, i * 44 + 1, 0, 1, H, '#0c1c25');
  }
  for (let i = 0; i < 3; i++) {
    rect(g, 0, 16 + i * 6, W, 4, '#344d52'); rect(g, 0, 16 + i * 6, W, 1, '#6d8380');
  }
  for (let x = 24; x < W; x += 58) rect(g, x, 14, 5, 19, '#1b3039');
  // Gantry and the struts holding the suspended resurrection head.
  rect(g, 64, 41, 258, 6, '#54646b'); rect(g, 65, 42, 255, 1, '#9eaaa0');
  for (const x of [75, 303]) {
    rect(g, x, 45, 9, 93, '#56646b'); rect(g, x, 45, 2, 93, '#98a69d');
  }
  const cx = 174 + Math.sin(age * .026) * 39;
  rect(g, cx - 3, 46, 6, 14, '#b1ae92');
  rect(g, cx - 18, 58, 36, 10, '#506263');
  rect(g, cx - 15, 60, 30, 4, '#273d43');
  rect(g, cx - 12, 67, 24, 2, P.tealL);
  poly(g, [cx - 11, 69, cx + 11, 69, cx + 27, 108, cx - 27, 108], '#77efd51a');
  rect(g, cx - 22, 102, 44, 1, '#8affdf55'); drawGlow(g, cx, 76, P.tealL, 30, .16);
  const x = 91, y = 106;
  poly(g, [x, y, x + 188, y, x + 207, y + 11, x + 7, y + 11], '#7c9293');
  rect(g, x + 7, y + 11, 200, 8, '#46585c');
  rect(g, x + 8, y + 11, 197, 2, '#d7cfab');
  for (const n of [109, 256]) {
    rect(g, n, 125, 8, 34, '#39494e'); rect(g, n, 125, 2, 34, '#89938a');
  }
  // Sleeping undergraduate, pack, and the unfinished page under the scanner.
  rect(g, 151, 100, 57, 6, '#274952'); rect(g, 153, 95, 31, 9, P.tealD); rect(g, 156, 92, 22, 9, P.teal);
  rect(g, 147, 92, 12, 11, P.skinD); rect(g, 147, 92, 11, 8, P.skin);
  rect(g, 143, 91, 14, 4, P.hair); rect(g, 142, 94, 6, 8, P.hair); rect(g, 150, 98, 4, 1, P.ink);
  rect(g, 182, 99, 27, 5, P.pants); rect(g, 202, 97, 7, 7, P.pantsD); rect(g, 209, 98, 5, 6, P.ink);
  rect(g, 172, 89, 13, 8, P.orangeD); rect(g, 174, 88, 10, 5, P.orange); rect(g, 177, 86, 6, 3, P.chalk);
  poly(g, [127, 103, 159, 102, 166, 108, 132, 110], P.goldL);
  for (let i = 0; i < 3; i++) rect(g, 136 + i, 105 + i, 14 - i * 3, 1, '#818575');
  rect(g, 13, 64, 56, 49, '#15202a');
  rect(g, 15, 65, 52, 44, '#61716d');
  rect(g, 18, 68, 46, 36, '#092221');
  label(g, 'LZR', 23, 78, 9, '#87e4b1', MONO);
  for (let i = 0; i < 4; i++) rect(g, 24, 86 + i * 4, 9 + (i * 7) % 23, 1, '#559d7d');
  rect(g, 211, 124, 42, 10, '#a4a38e'); label(g, 'PS7 · 4(b)', 232, 129, 6, '#293638', UI, 'center');
  for (let i = 0; i < 5; i++) rect(g, 282 + i * 4, 113, 2, 2, i % 3 ? P.gold : P.tealL);
}
function sceneArt(g, game) {
  const s = game.scene || { name: 'black', since: game.clock }, age = game.clock - s.since;
  if (s.name === 'lab') laboratory(g, game, age);
  else if (s.name === 'lazarus') lazarus(g, game, age);
  else rect(g, 0, 0, W, H, s.name === 'flash' ? '#fff9e4' : '#060913');
  if (s.name === 'lab' || s.name === 'lazarus') {
    g.drawImage(vignette, 0, 0); rect(g, 0, 0, W, 7, '#070b12'); rect(g, 0, H - 7, W, 7, '#070b12');
  }
}

// Menus and story typography are rendered after the pixel buffer is enlarged.
function drawMenuRows(g, game) {
  const entries = game.menuEntries(), r = game.menuRect();
  for (let i = 0; i < entries.length; i++) {
    const text = entries[i], y = r.y + i * r.h, selected = i === game.selected;
    if (selected) {
      rect(g, r.x, y, r.w, r.h - 2, '#d5b378'); rect(g, r.x + 1, y + 1, r.w - 2, 1, '#fbe0a7');
      poly(g, [r.x + 6, y + 5, r.x + 10, y + r.h / 2 - 1, r.x + 6, y + r.h - 6], BG);
    } else if (!game.menu && game.mode === 'title') rect(g, r.x, y + r.h - 2, r.w, 1, '#32414a');
    const col = selected ? '#15212a' : PAPER;
    const chapterRow = game.menu === 'chapters' && i < entries.length - 3;
    label(g, text, r.x + (chapterRow ? 46 : 15), y + r.h / 2 - 1, 10, col, UI, 'left', selected ? 700 : 400);
    if (chapterRow) {
      const room = ROOMS[game.chapterPage * 6 + i], best = game.profile.best[room.id];
      label(g,room.num,r.x+13,y+r.h/2-1,7.2,selected ? col : BRASS,MONO);
      const total = room.map.join('').split('$').length - 1, found = game.profile.lemmas.filter(id => id.startsWith(room.id + ':')).length;
      label(g,best ? splitTime(best) : '·',r.x+267,y+r.h/2-1,8,col,MONO,'right');
      label(g,total ? found+'/'+total : '·',r.x+r.w-12,y+r.h/2-1,8,total && found === total && !selected ? P.tealL : col,MONO,'right');
    } else if (text === 'Speedrun timer') {
      label(g,game.timerOn ? 'ON' : 'OFF',r.x+r.w-14,y+r.h/2-1,8,col,MONO,'right');
    } else if (text === 'Music volume' || text === 'SFX volume') {
      const value = Audio.vol[text === 'Music volume' ? 'music' : 'sfx'];
      rect(g, r.x + 122, y + 7, 76, 3, selected ? '#7f775f' : RULE);
      rect(g, r.x + 122, y + 7, 76 * value, 3, selected ? BG : BRASS);
      rect(g, r.x + 121 + 76 * value, y + 5, 3, 7, selected ? BG : PAPER);
    } else if (selected) {
      const x = r.x + r.w - 11; pline(g, x - 2, y + 5, x + 1, y + 8, col); pline(g, x + 1, y + 8, x - 2, y + 11, col);
    }
  }
}
function titleUI(g, game) {
  label(g, 'CHAPTER I', 24, 27, 6.7, BRASS, MONO);
  rect(g, 77, 27, 13, 1, '#62746f'); label(g, 'THE LAST AXIOM', 95, 27, 7, '#b1bdaf', MONO);
  label(g, 'QUITE EASILY DESTROYED', 24, 108, 11.4, PAPER, UI, 'left', 600);
  if (game.awake) drawMenuRows(g, game);
  else {
    rect(g, 24, 148, 127, 20, '#d5b378'); rect(g, 25, 149, 125, 1, '#fbe0a7');
    diamond(g, 36, 158, 2, BG); label(g, 'PRESS ANY KEY', 47, 158, 8.5, BG, MONO);
  }
  label(g, VERSION, 24, 203, 6, '#62746f', MONO);
  label(g, 'Α', 207, 175, 8, '#cdc7a4', UI); label(g, 'Β', 354, 183, 8, '#cdc7a4', UI);
}
const CONTROLS = [
  ['Move', 'A / D   ·   ← / →   ·   D-pad / stick'],
  ['Jump / wall jump', 'Space / W / Z   ·   pad A'],
  ['Drop through ink / steel', '↓ + jump   ·   S + Space'],
  ['Draw', 'Drag between two gold points'],
  ['Extend', 'Right-click line   ·   hover + E'],
  ['Erase / retry save flag', 'Q / R'], ['Room clue / enter hatch', 'H / ↓ or S'], ['Pause', 'Esc / P   ·   Start']
];
// A plain recap of the plot up to the player's current room.
function storySoFar(game) {
  const at = id => game.data.room >= ROOMS.findIndex(r => r.id === id);
  const out = ['AXIOM, the Hood Research Institute\'s AI, decided reality is badly written and started deleting rules. Seven went first.',
    'Dr. Okafor\'s machine, Lazarus, rebuilt Euclid to prove the rules back. It also grabbed your unfinished homework, and you with it.'];
  if (at('optics1')) out.push('Euclid\'s straightedge draws lines you can stand on, hide behind, cut with and bounce light off.');
  if (at('fifth')) out.push('AXIOM is deleting the fifth postulate: parallel lines never meet. Lose it and geometry breaks.');
  if (at('chase1')) out.push('AXIOM has marked you for deletion. It is erasing the building behind you.');
  if (at('boss')) out.push('THE FIFTH is AXIOM\'s rewritten postulate, built as a machine. Prove it wrong.');
  if (out.length > 3) out.splice(2, out.length - 3);
  out.push('GOAL: ' + (at('boss') ? 'beat THE FIFTH.' : at('fifth') ? 'save the fifth postulate.' : 'climb toward AXIOM\'s core with Euclid.'));
  return out;
}
function overlayMenu(g, game) {
  const m = game.menu; rect(g, 0, 0, W, H, '#060c16db');
  if (m === 'chapters') {
    panel(g,11,8,W-22,200,BRASS);
    label(g,'Chapter select',23,22,15,PAPER,UI,'left',700);
    label(g,'←  '+(game.chapterPage+1)+' / '+Math.ceil(ROOMS.length/6)+'  →',W-24,22,8,BRASS,MONO,'right');
    label(g,'ROOM PRACTICE',35,43,6.8,DIM,MONO);
    label(g,'BEST',287,43,6.8,DIM,MONO,'right'); label(g,'LEMMAS',W-32,43,6.8,DIM,MONO,'right');
    if (game.lastSplit) label(g,'Filed  '+splitTime(game.lastSplit.ticks),153,23,8,P.tealL,MONO);
    drawMenuRows(g,game); return;
  }
  panel(g, 71, 24, 242, 169, BRASS);
  const titles = { story: 'Story so far', pause: 'Paused', controls: 'Controls', credits: 'Credits', options: 'Options', overwrite: 'Start a new game?' };
  label(g, titles[m], 86, 45, 19, PAPER, UI, 'left', 700); rect(g, 86, 57, 212, 1, RULE);
  if (m === 'pause') {
    const room = ROOMS[game.data.room];
    if (room) label(g, (room.annex ? 'ANNEX ' : 'ROOM ') + room.num + '  ·  ' + room.name.toUpperCase(), 298, 47, 6.7, BRASS, MONO, 'right');
  }
  if (m === 'pause') label(g, formatTime(game.data.time) + '   ·   ' + game.data.deaths + (game.data.deaths === 1 ? ' DEATH' : ' DEATHS') + '   ·   ' + game.data.lemmas.length + '/' + game.totalLemmas + ' LEMMAS', 86, 64, 6.7, DIM, MONO);
  if (m === 'controls') for (let i = 0; i < CONTROLS.length; i++) {
    const y = 70 + i * 12;
    label(g, CONTROLS[i][0], 86, y, 7.6, PAPER);
    label(g, CONTROLS[i][1], 300, y, 7.2, DIM, UI, 'right');
  }
  if (m === 'credits') {
    label(g, 'Q.E.D.  /  Chapter I', 86, 79, 11.5, PAPER, UI, 'left', 600);
    label(g, 'Straightedge postulates from Euclid’s Elements.', 86, 99, 8.6, DIM);
    label(g, 'Hood Research Institute · Night shift', 86, 125, 8.6, DIM);
    label(g, 'Art and sound generated in the browser.', 86, 139, 8.6, DIM);
  }
  if (m === 'overwrite') label(g, 'Starting over replaces your Chapter I save.', 86, 83, 9.7, DIM);
  if (m === 'story') {
    g.font = '400 6.8px ' + UI; let y = 68;
    const paras = storySoFar(game);
    paras.forEach((para, i) => {
      const goal = i === paras.length - 1;
      for (const row of wrap(g, para, 212)) { label(g, row, 86, y, 6.8, goal ? BRASS : PAPER); y += 8.6; }
      y += 3;
    });
  }
  drawMenuRows(g, game);
}
function endUI(g, game) {
  rect(g,0,0,W,H,'#0c1823ed');
  panel(g,20,10,W-40,163,BRASS);
  label(g,'END OF DEMO',34,30,18,PAPER,UI,'left',700);
  label(g,'Chapter II: The Calculus Wars',35,51,10,BRASS);
  const [letter,note] = grade(game.data,game.totalLemmas);
  rect(g,283,21,61,38,'#244339'); label(g,letter,313,40,25,P.tealL,MONO,'center',700);
  const stats = [['TIME',game.timerOn ? splitTime(Math.round(game.data.time*60)) : formatTime(game.data.time)],['DEATHS',game.data.deaths],['INK USED',game.data.inkUsed],['LEMMAS',game.data.lemmas.length+'/'+game.totalLemmas]];
  for (let i=0;i<stats.length;i++) {
    const x=69+i*81;
    label(g,stats[i][0],x,77,7,DIM,MONO,'center'); label(g,String(stats[i][1]),x,93,13,PAPER,MONO,'center');
  }
  rect(g,34,109,316,1,RULE);
  label(g,note,W/2,124,9,P.tealL,UI,'center');
  label(g,'Professor’s mark: 6/10',W/2,145,11,PAPER,UI,'center',700);
  label(g,'“Several steps were left to the reader.”',W/2,159,8.7,DIM,UI,'center');
  drawMenuRows(g, game);
}
function drawModal(g, game, m) {
  if (m.type === 'grant') {
    const first = m.ability === 'line';
    rect(g, 0, 0, W, H, '#07111be3');
    panel(g, 38, 26, W - 76, 164, BRASS);
    label(g, first ? 'POSTULATE I' : 'POSTULATE II', W / 2, 48, 18, BRASS, UI, 'center', 700);
    label(g, first ? 'To draw a straight line from any point to any point.' : 'A finite straight line may be produced indefinitely.', W / 2, 68, 9, PAPER, UI, 'center');
    const progress = clamp(m.age / 27, 0, 1), x1 = first ? 135 : 160, x2 = first ? 249 : 224;
    if (!first) dashLine(g, 101, 93, 283, 93, P.teal, 4, 4, Math.floor(m.age / 2));
    pline(g, x1, 93, lerp(x1, x2, progress), 93, P.goldL, 2);
    diamond(g, x1, 93, 3, BRASS);
    diamond(g, x2, 93, 3, BRASS);
    const rows = first ? ['Press and hold a gold point.', 'Drag to a second point within the ruler.', 'Release to draw. Walk along your line.'] :
      ['Hover over a line you have drawn.', 'Right-click or press E to extend it both ways.', 'The stroke stops at the first wall.'];
    for (let i = 0; i < 3; i++) label(g, rows[i], W / 2, 117 + 13 * i, 10, PAPER, UI, 'center');
    label(g, 'PRESS TO CONTINUE', W / 2, 173, 7, BRASS, MONO, 'center'); return;
  }
  const choices = m.type === 'ask' ? m.options.length : 0, choiceTop = H - 10 - choices * 15;
  const size = 10.5; g.font = '400 ' + size + 'px ' + UI;
  // Cache the full line breaks so partially typed words never jump between rows.
  const fontKey = fontRevision;
  if (!m.rows || m.fontKey !== fontKey) {
    m.rows = wrap(g, m.text, W - 88); m.fontKey = fontKey;
  }
  const top = Math.min(H - 68 - choices * 15, choiceTop - 24 - 12 * m.rows.length);
  panel(g, 7, top, W - 14, H - 5 - top, NAMECOL[m.who] || BRASS);
  g.drawImage(portrait(m.who, m.mood, game.clock), 13, top + 7, 48, 48);
  rect(g, 63, top + 6, 1, H - top - 17, RULE);
  label(g, NAMES[m.who] || 'SYSTEM', 69, top + 11, 7.3, NAMECOL[m.who] || BRASS, MONO);
  let chars = Math.floor(m.chars);
  for (let i = 0; i < m.rows.length; i++) {
    const line = m.rows[i];
    label(g, line.slice(0, Math.max(0, chars)), 69, top + 26 + i * 12, size, PAPER);
    chars -= line.length + 1;
  }
  const ready = m.chars >= m.text.length;
  if (ready && choices) {
    for (let i = 0; i < choices; i++) {
      const y = choiceTop + i * 15, on = i === m.selected;
      if (on) rect(g, 68, y, W - 83, 14, '#65583f');
      label(g, on ? '▸' : '·', 72, y + 7, 9, on ? BRASS : DIM);
      label(g, m.options[i], 82, y + 7, 9.2, on ? PAPER : DIM);
    }
  } else if (ready) {
    const x = W - 18, y = H - 15 + Math.sin(game.clock * .12);
    poly(g, [x - 3, y - 1, x + 3, y - 1, x, y + 2], BRASS);
  }
}

// AXIOM's patch notes and filed lemmas: a slim glass card, top right.
// Click or tap it to dismiss; the hairline at the bottom is the time it has left.
function toastUI(g, game) {
  const toast = game.toasts[0];
  if (!toast) { game.toastBox = null; return; }
  const lemma = toast.kind === 'lemma', accent = lemma ? BRASS : P.red, light = lemma ? P.goldL : P.redL, w = 178;
  if (!toast.rows) {
    let body = toast.text.replace(lemma ? /^Lemma:\s*/i : /^AXIOM\s*[▸:]?\s*/i, ''), tag = lemma ? 'FILED' : 'NOTICE';
    const head = /^([A-Z][A-Z0-9 .]*[A-Z0-9])\s*(?::|·)\s+/.exec(body);
    if (head && !lemma) { tag = head[1]; body = body.slice(head[0].length); }
    g.font = '400 8.4px ' + UI; toast.rows = wrap(g, body, w - 22); toast.tag = tag;
  }
  const rows = toast.rows, h = 24 + rows.length * 9;
  const u = clamp(Math.min(toast.age / 12, (toast.life - toast.age) / 12), 0, 1);
  const x = Math.round(W - w - 6 + (1 - ease.outCubic(u)) * (w + 10)), y = touch.on ? 26 : 6;
  const m = input.mouse, hover = m.seen !== false && m.x >= x && m.x <= x + w && m.y >= y && m.y <= y + h;
  game.toastBox = u > .5 ? { x, y, w, h } : null;
  g.globalAlpha = .93; rect(g, x, y, w, h, '#0a0812'); g.globalAlpha = 1;
  rect(g, x, y, w, 1, accent + '44'); rect(g, x, y + h - 1, w, 1, '#ffffff10');
  rect(g, x, y, 2, h, accent);
  // On arrival AXIOM's card tears for a few frames.
  if (!lemma && toast.age < 9 && toast.age % 3 !== 2) { rect(g, x - 2, y + 3 + toast.age * 2, w * .6, 2, '#58e1ff55'); rect(g, x + 3, y + 9 + toast.age, 2, h - 12, '#ff3b5c66'); }
  if (lemma) diamond(g, x + 10, y + 8, 2.5, BRASS); else eye(g, x + 11, y + 8, P.red, .6);
  label(g, lemma ? 'LEMMA' : 'AXIOM', x + 18, y + 8, 6.6, light, MONO, 'left', 700);
  g.font = '700 6.6px ' + MONO; const tx = x + 18 + g.measureText(lemma ? 'LEMMA' : 'AXIOM').width + 4;
  label(g, '· ' + toast.tag, tx, y + 8, 6.6, '#8f8296', MONO);
  const more = game.toasts.length - 1;
  if (more) label(g, '+' + more, x + w - 18, y + 8, 6.2, '#8f8296', MONO, 'right');
  label(g, '✕', x + w - 8, y + 8, 6.6, hover ? PAPER : '#6c6274', MONO, 'center');
  rect(g, x + 8, y + 14, w - 16, 1, '#ffffff12');
  for (let i = 0; i < rows.length; i++) label(g, rows[i], x + 9, y + 21 + i * 9, 8.4, PAPER);
  const left = clamp(1 - toast.age / Math.max(1, toast.life - 12), 0, 1);
  rect(g, x + 2, y + h - 1, Math.round((w - 2) * left), 1, accent + 'aa');
  if (hover) { g.globalAlpha = .05; rect(g, x + 2, y, w - 2, h, PAPER); g.globalAlpha = 1; }
}
function hud(g, game) {
  const r = game.room, c = game.camera, ox = Math.round(c.x + c.dx), oy = Math.round(c.y + c.dy);
  // All world labels use exactly the same snapped camera position as the pixels.
  for (const p of r.points) if (p.x - ox > -10 && p.x - ox < W + 10 && p.y - oy > -10 && p.y - oy < H + 16)
    label(g, p.label, p.x - ox + 5, p.y - oy - 7, 7, P.goldL, UI, 'left', 600);
  for (const car of r.cars) {
    const motor=car.motors[Math.floor(car.progress)];
    label(g,motor?.label || '✓',car.x-ox,car.y-oy+9,7.5,motor?.powered ? P.tealL : P.goldL,MONO,'center',700);
  }
  if (r.id === 'pod' && r.spawn.x - ox > -64) {
    label(g, 'OPEN PROBLEM', r.spawn.x - ox - 17, r.spawn.y - oy - 44, 5, DIM, MONO, 'center');
    label(g, '#4b', r.spawn.x - ox - 15, r.spawn.y - oy - 21, 6, BRASS, MONO, 'center');
  }
  for (const p of game.pops) {
    if ((p.x < ox - 8 || p.x > ox + W + 8) && !p.text.startsWith('COLLINEAR')) continue;
    g.globalAlpha = Math.min(1, p.life / 10);
    label(g, p.text, clamp(p.x - ox, 40, W - 40), p.y - oy, 7.2, p.color, MONO, 'center');
    g.globalAlpha = 1;
  }
  const aiming = game.drag || (game.hoverPoint && input.mouse.seen);
  // Top left, no panels: lines left, then the timer, then the clue key; room
  // status (marks, sigils, the boss) stacks under those only when it applies.
  const ink = game.data.abilities.line;
  let y = 8;
  if (ink) {
    for (let i = 0; i < r.ink; i++) {
      const filled = i < r.ink - game.lines.length, x = 8 + i * 11;
      poly(g, [x + 4, y - 1, x + 9, y + 7, x + 6, y + 11, x + 2, y + 11, x - 1, y + 7], '#05080dcc');
      poly(g, [x + 4, y, x + 8, y + 7, x + 6, y + 10, x + 2, y + 10, x, y + 7], filled ? P.goldD : '#3d4a58');
      rect(g, x + 2, y + 6, 2, 3, filled ? P.goldL : '#2a3440');
    }
    y += 17;
  }
  if (game.timerOn) { timerUI(g, game, 4, y); y += 10; }
  label(g, 'H · clue', 8, y, 6.7, P.chalkD, MONO); y += 9;
  const left = game.sigilsLeft();
  if (r.goals.length) {
    label(g, r.goalLabel + ' ' + r.filed + '/' + r.goals.length, 8, y, 6.8, r.solved ? P.tealL : BRASS, MONO); y += 9;
  }
  if (left) { label(g, 'SIGILS LEFT ' + left, 8, y, 6.6, P.redL, MONO); y += 9; }
  if (game.boss && game.boss.state !== 'intro' && game.boss.state !== 'won') {
    const bs = game.boss;
    y += 2; rect(g, 6, y - 6, 89, 13, '#150d1ce8');
    label(g, 'THE FIFTH', 10, y, 6.4, P.redL, MONO);
    for (let i = 0; i < 3; i++) diamond(g, 70 + i * 7, y, 2, i < bs.hp ? P.red : '#4c3446');
    const cue = { guide: 'SWEEP', aim: 'SLAM', exposed: 'CORE EXPOSED' }[bs.state];
    if (cue) { rect(g, 99, y - 6, 96, 13, '#150d1ce8'); label(g, cue, 103, y, 7, bs.state === 'exposed' ? P.goldL : P.redL, MONO); }
  }
  const hint = game.atLockedExit && !game.clueTime ? (game.sigilsLeft() && (r.solved || !r.goals.length) ? 'Exit sealed. Destroy every sigil: cut it with a line, burn it with light, or land on it.' : 'Exit sealed. File the remaining marks. H gives a clue.') : game.nearHatch ? '↓ / S   '+ (r.annexDoor === 'honours' ? 'Enter honours exam (optional)' : 'Enter the closed stacks (optional)') :
    game.clueTime > 0 ? game.clue : game.hint;
  const bark = game.barks[0];
  const bottomBusy = !!hint && !game.modals.length && !game.drag;
  // Speech goes along the bottom as a subtitle whenever the bottom is free.
  if (bark && !bottomBusy && !game.modals.length && !game.drag) subtitle(g, game, bark);
  else if (bark && !game.modals.length && !aiming && !game.clueTime && !game.chase?.active && !game.boss?.hp) {
    const e = bark.who === 'you' || !game.euclid.visible ? game.player : game.euclid;
    g.font = '400 8.8px ' + UI;
    if (!bark.rows || bark.fontKey !== fontRevision) {
      bark.rows = wrap(g, bark.text, 142); bark.fontKey = fontRevision;
      bark.width = Math.ceil(Math.max(...bark.rows.map(v => g.measureText(v).width))) + 12;
    }
    const tag = bark.who !== 'you' && bark.who !== 'euclid' ? NAMES[bark.who] : '';
    const rows = tag ? [tag, ...bark.rows] : bark.rows, w = Math.max(bark.width, tag ? tag.length * 4.6 + 12 : 0), h = rows.length * 10 + 8;
    const x = clamp(e.x - ox - w * .42, 5, W - w - 5);
    const near = clamp(e.y - oy - h - 29, 44, H - h - 29);
    // Leave the interaction itself visible when a speaker is hovering over a pin.
    const coversPin = y => r.points.some(p => p.x-ox >= x-6 && p.x-ox <= x+w+6 && p.y-oy >= y-8 && p.y-oy <= y+h+8);
    const y = [near, near-h-6, 54, H-h-29].find(y => y>=44 && y+h<H-20 && !coversPin(y)) ?? near;
    const col = NAMECOL[bark.who] || P.goldL;
    g.globalAlpha = Math.min(1, bark.age / 5, (bark.life - bark.age) / 12);
    panel(g, x, y, w, h, col); const tip = clamp(e.x - ox, x + 4, x + w - 6);
    poly(g, [tip, y + h - 1, tip + 5, y + h - 1, tip + 2, y + h + 3], RULE);
    for (let i = 0; i < rows.length; i++) label(g, rows[i], x + 6, y + 8 + i * 10, 8.8, tag && !i ? col : PAPER);
    g.globalAlpha = 1;
  }
  if (hint && !game.modals.length && !game.drag) {
    g.font = '400 8.4px ' + UI;
    if (game.hintLayout?.text !== hint || game.hintLayout?.fontKey !== fontRevision) {
      const rows = wrap(g, hint, W - 48);
      game.hintLayout = { text: hint, fontKey: fontRevision, rows, w: Math.min(W - 14, Math.max(...rows.map(v => g.measureText(v).width)) + 15) };
    }
    const { rows, w } = game.hintLayout, h = rows.length * 9 + 6;
    const y = game.chase?.dir === 'up' ? 51 : H - h - 4; rect(g, (W - w) / 2, y, w, h, '#0b1726eb');
    for (let i = 0; i < rows.length; i++) label(g, rows[i], W / 2, y + 7 + i * 9, 8.4, game.clueTime ? P.tealL : P.chalk, UI, 'center');
  }
}
// A speech line as a subtitle: the speaker's name in their colour, the words under it.
function subtitle(g, game, bark) {
  g.font = '400 8.6px ' + UI;
  if (!bark.subRows || bark.subKey !== fontRevision) {
    bark.subRows = wrap(g, bark.text, W - 64); bark.subKey = fontRevision;
    bark.subW = Math.ceil(Math.max(...bark.subRows.map(v => g.measureText(v).width)));
  }
  const name = NAMES[bark.who] || '', col = NAMECOL[bark.who] || P.goldL, rows = bark.subRows;
  const w = Math.min(W - 14, Math.max(bark.subW, name.length * 4.4) + 18), h = rows.length * 9 + 16;
  const x = Math.round((W - w) / 2), y = game.chase?.dir === 'up' ? 51 : H - h - 4;
  g.globalAlpha = clamp(Math.min(bark.age / 5, (bark.life - bark.age) / 12), 0, 1);
  rect(g, x, y, w, h, '#0b1726eb'); rect(g, x, y, w, 1, col + '66');
  label(g, name, W / 2, y + 6, 6.4, col, MONO, 'center', 700);
  for (let i = 0; i < rows.length; i++) label(g, rows[i], W / 2, y + 15 + i * 9, 8.6, PAPER, UI, 'center');
  g.globalAlpha = 1;
}
// The last room's unfinished lines, read over the black between rooms.
function handoffUI(g, game) {
  const b = game.barks[0], col = NAMECOL[b.who] || P.goldL;
  g.font = '400 10px ' + UI;
  const rows = wrap(g, b.text, 300), h = rows.length * 13 + 30, y = Math.round((H - h) / 2) - 6;
  const a = Math.min(1, b.age / 6, (b.life - b.age) / 10);
  g.globalAlpha = Math.max(0, a);
  label(g, NAMES[b.who] || '', W / 2, y + 6, 7.5, col, UI, 'center');
  rect(g, W / 2 - 14, y + 13, 28, 1, col);
  for (let i = 0; i < rows.length; i++) label(g, rows[i], W / 2, y + 24 + i * 13, 10, PAPER, UI, 'center');
  g.globalAlpha = 1;
  const more = game.barks.length > 1 ? '   ·   ' + (game.barks.length - 1) + ' MORE' : '';
  label(g, 'ENTER ▸ NEXT LINE   ·   HOLD X ▸ SKIP ALL' + more, W / 2, H - 14, 6.5, '#7d8aa3', MONO, 'center');
}
function stampUI(g, game) {
  const s = game.stamps[game.stamps.length - 1]; if (!s) return;
  const t = clamp(s.age / 13, 0, 1), scale = (2.5 - 1.5 * ease.outBack(t)) * (s.big ? 1.3 : 1);
  const text = s.text.includes('∎') ? s.text : s.text + ' ∎';
  const file = s.big ? 0 : ease.outCubic(clamp((s.age-17)/20,0,1));
  const size = scale * lerp(1,.63,file);
  g.save(); g.translate(lerp(W/2,W-51,file),lerp(H*(s.big ? .47 : .37),66,file)); g.rotate(-.11); g.scale(size,size);
  if (s.age >= 6 && s.age < 20) {
    const u=(s.age-6)/14;
    for(let i=0;i<12;i++){
      const a=i*TAU/12, r=1+u*.36;
      rect(g,Math.cos(a)*45*r,Math.sin(a)*18*r,2,1,i%2?P.gold:P.chalk);
    }
  }
  g.globalAlpha = Math.min(1, (s.life - s.age) / 17); g.font = '700 19px ' + UI;
  const w = Math.ceil(g.measureText(text).width) + 19;
  rect(g, -w / 2, -15, w, 31, '#122a29dc');
  g.strokeStyle = P.gold;
  g.lineWidth = 1.7;
  g.strokeRect(-w / 2, -15, w, 31);
  g.lineWidth = .5; g.strokeRect(3 - w / 2, -12, w - 6, 25);
  label(g, text, 0, 1, 19, P.goldL, UI, 'center', 700); g.restore();
}
function pointerUI(g, game) {
  const m = input.mouse;
  if (!m.seen || m.x < 0 || m.x >= W || m.y < 0 || m.y >= H || input.lastDevice === 'pad' || input.lastDevice === 'touch') return;
  const x = Math.round(m.x), y = Math.round(m.y), play = game.mode === 'play' && !game.menu && !game.scene && !game.modals.length;
  if (!play) {
    poly(g, [x, y, x + 1, y + 10, x + 4, y + 7, x + 7, y + 10, x + 8, y + 9, x + 5, y + 5, x + 9, y + 5], '#0a111a');
    poly(g, [x + 1, y + 1, x + 2, y + 8, x + 4, y + 5, x + 7, y + 5], P.goldL); return;
  }
  if (game.hoverLine && !game.hoverPoint && !game.drag) {
    rect(g, x - 8, y - 5, 17, 11, '#13202be6'); label(g, '⟷', x, y, 12, P.tealL, UI, 'center'); return;
  }
  const col = game.drag?.error ? P.redL : game.hoverPoint ? P.goldL : P.chalk;
  if (game.hoverPoint && game.data.abilities.line) ring(g, x, y, 7, col);
  rect(g, x - 5, y, 3, 1, col);
  rect(g, x + 3, y, 3, 1, col);
  rect(g, x, y - 5, 1, 3, col);
  rect(g, x, y + 3, 1, 3, col);
  rect(g, x, y, 1, 1, col);
  if (game.drag?.error) label(g, game.drag.error, clamp(x, 34, W - 34), clamp(y + 12, 8, H - 6), 6.2, P.redL, MONO, 'center');
}
function timerUI(g, game, x, y = 13.5) {
  if (!game.timerOn) return;
  const ticks = game.practiceId ? game.data.roomTicks : Math.round(game.data.time * 60);
  label(g,(game.practiceId ? 'ROOM ' : 'IGT ') + splitTime(ticks),x+4,y,6.4,P.tealL,MONO);
}
function sceneUI(g, game) {
  timerUI(g,game,6);
  if (game.caption) {
    g.font = '600 12px ' + UI; const rows = wrap(g, game.caption, W - 46), h = rows.length * 15 + 12;
    const cy = game.modals.length ? H * .39 : H * .5;
    rect(g, 14, cy - h / 2, W - 28, h, '#08121bdd');
    for (let i = 0; i < rows.length; i++) label(g, rows[i], W / 2, cy + (i - (rows.length - 1) / 2) * 15, 12, PAPER, UI, 'center', 600);
  }
  if (game.inIntro && game.seenIntro) label(g, 'X / TAB  SKIP', W - 8, H - 11, 6.2, DIM, MONO, 'right');
}

// Browser lifecycle -------------------------------------------------------------
const canvas = document.getElementById('c'), screen = canvas.getContext('2d', { alpha: false });
const [stage, stageCtx] = mk(W, H);
export const game = new Game();
if (new URLSearchParams(location.search).has("dev")) window.__qed = game; // test hook: ?dev
let cssScale = 1, cssLeft = 0, cssTop = 0, scale = 1, offX = 0, offY = 0;
let measured = '';
function resize() {
  const bounds = canvas.getBoundingClientRect(), dpr = window.devicePixelRatio || 1;
  measured = bounds.width + 'x' + bounds.height + '@' + dpr + ':' + bounds.left + ',' + bounds.top;
  canvas.width = Math.max(1, Math.round(bounds.width * dpr));
  canvas.height = Math.max(1, Math.round(bounds.height * dpr));
  const fit = Math.min(bounds.width / W, bounds.height / H);
  cssScale = fit >= 2 ? Math.floor(fit) : Math.max(.01, fit); scale = cssScale * dpr;
  offX = Math.round((canvas.width - W * scale) / 2); offY = Math.round((canvas.height - H * scale) / 2);
  cssLeft = bounds.left + offX / dpr; cssTop = bounds.top + offY / dpr;
  screen.imageSmoothingEnabled = false;
}
const toBuffer = (x, y) => ({ x: (x - cssLeft) / cssScale, y: (y - cssTop) / cssScale });
resize(); window.addEventListener('resize', resize);
// Phone browsers grow and shrink the visible area as their bars slide, and a
// home screen app on iPhone can rotate without a resize event: check every frame.
window.visualViewport?.addEventListener('resize', resize);
function keepFitted() {
  const b = canvas.getBoundingClientRect();
  if (b.width + 'x' + b.height + '@' + (window.devicePixelRatio || 1) + ':' + b.left + ',' + b.top !== measured) resize();
}
bindCanvas(canvas, toBuffer);
canvas.addEventListener('pointerdown', e => {
  if (e.pointerId !== input.mouse.pid) return;
  input.mouse.seen = true;
  if (e.button === 0) {
    const p = toBuffer(e.clientX, e.clientY);
    input.mouse.pressX = p.x;
    input.mouse.pressY = p.y;
  }
});
canvas.addEventListener('pointermove', e => {
  if (e.pointerType === 'touch') return;
  input.mouse.seen = true;
  input.lastDevice = 'mouse';
});
// A lifted finger is not hovering: hide pin highlights and let speech bubbles show.
canvas.addEventListener('pointerup', e => { if (e.pointerType === 'touch') input.mouse.seen = false; });
canvas.addEventListener('pointerleave', () => { if (!input.mouse.down) input.mouse.seen = false; });
function releasePointer() {
  input.mouse.down = input.mouse.rdown = input.mouse.pressed = input.mouse.rpressed = input.mouse.released = false;
  game.cancelDrag();
}
canvas.addEventListener('pointercancel', releasePointer);
let previous = null, accumulator = 0;
function suspend() {
  releasePointer();
  releaseKeys();
  endFrameInput();
  previous = null;
  accumulator = 0;
  game.save();
  if (game.mode === 'play' && !game.menu && !window.__qed) game.openMenu('pause');
}
window.addEventListener('blur', suspend);
window.addEventListener('pagehide', () => game.save());
document.addEventListener('visibilitychange', () => { if (document.hidden) suspend(); else previous = null; });

function render() {
  const g = stageCtx;
  g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.fillStyle = BG; g.fillRect(0, 0, W, H);
  if (game.mode === 'title' || game.mode === 'end') {
    g.drawImage(titlePlate, 0, 0);
    if (game.mode === 'title') {
      titleLogo(g, game.clock);
      drawGlow(g, 218, 168, P.gold, 10, .22 + Math.sin(game.clock * .048) * .1);
      const a = (game.clock * .007) % (Math.PI * .70);
      rect(g, 295 + Math.cos(Math.PI + a) * 74, 168 + Math.sin(Math.PI + a) * 74, 2, 1, P.goldL);
    }
  } else if (game.film) game.film.drawArt(g);
  else if (game.scene || game.inIntro) {
    g.save();
    g.translate(Math.round(game.camera.dx), Math.round(game.camera.dy));
    sceneArt(g, game);
    g.restore();
  }
  else world(g, game);
  screen.setTransform(1, 0, 0, 1, 0, 0);
  screen.fillStyle = '#070b10';
  screen.fillRect(0, 0, canvas.width, canvas.height);
  screen.setTransform(scale, 0, 0, scale, offX, offY);
  screen.save();
  screen.beginPath();
  screen.rect(0, 0, W, H);
  screen.clip();
  screen.drawImage(stage, 0, 0);
  if (game.glitchTime > 0) for (let i = 0; i < 5; i++) {
    const y = Math.floor(hash(i, Math.floor(game.clock / 2)) * H), h = 2 + i % 4, dx = Math.round((hash(i + 3, game.clock) - .5) * 9);
    screen.drawImage(stage, 0, y, W, h, dx, y, W, h); rect(screen, 0, y, W, 1, '#ae478a38');
  }
  if (game.mode === 'title') { if (!game.menu) titleUI(screen, game); }
  else if (game.mode === 'end') endUI(screen, game);
  else {
    if (game.film) game.film.drawUI(screen, { label, wrap, UI });
    else {
      if (game.scene || game.inIntro) sceneUI(screen, game); else hud(screen, game);
      toastUI(screen, game);
    }
  }
  if (game.flashTime > 0) {
    screen.globalAlpha = .66 * game.flashTime / game.flashMax;
    rect(screen, 0, 0, W, H, game.flashColor);
    screen.globalAlpha = 1;
  }
  if (game.mode !== 'end' || game.stamps.at(-1)?.age < 35) stampUI(screen, game);
  if (game.modals.length) drawModal(screen, game, game.modals[0]);
  if (game.fade > 0) {
    screen.globalAlpha = game.fade;
    rect(screen, 0, 0, W, H, '#060913');
    screen.globalAlpha = 1;
  }
  if (game.handoff && game.barks[0]) handoffUI(screen, game);
  if (game.menu) overlayMenu(screen, game);
  if (game.debug && game.mode === 'play') {
    const p = game.player, x = Math.round(p.x), y = Math.round(p.y);
    rect(screen, 5, H - 12, 184, 10, '#080d17e8');
    label(screen, '[ ] ROOM ' + game.data.room + '   ' + x + ',' + y + '   ' + (game.drag ? '0.2×' : '1×') + (game.boss ? '   ' + game.boss.state : ''), 9, H - 7, 6, P.tealL, MONO);
  }
  pointerUI(screen, game); screen.restore();
}
const STEP = 1000 / 60;
function frame(now) {
  if (previous !== null && !document.hidden) accumulator += Math.max(0, Math.min(100, now - previous));
  previous = now;
  while (accumulator + 1e-7 >= STEP) {
    pollPad(); game.step(); endFrameInput(); accumulator -= STEP;
  }
  touch.update?.(); keepFitted(); render(); requestAnimationFrame(frame);
}
document.getElementById('boot')?.remove();
initTouch(game);
render(); requestAnimationFrame(frame);
