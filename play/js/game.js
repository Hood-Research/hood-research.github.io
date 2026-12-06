// Q.E.D. · simulation and story director. Positions are in virtual pixels.
// The student's origin is the centre of their feet. Simulation timers use ticks. Saved play time is in seconds.
import { W, H, TS, clamp, lerp, rnd, Audio, input, btn, distToSeg, readFrames } from './engine.js?v=v0.7.10';
import { P, mk, bakeRoom, bakeParallax, bakeMid, VOICE, drawWalker, drawFlyer, drawTurret } from './art.js?v=v0.7.10';
import { freightCar, moveCar } from './trams.js?v=v0.7.10';
import { Film } from './film.js?v=v0.7.10';
import { ROOMS, RULER, roomIndex } from './rooms.js?v=v0.7.10';
import { newSave, getSave, getProfile, readStore, writeStore } from './progress.js?v=v0.7.10';
import { SCRIPTS, LEMMAS, PAGE_NOTES, fieldHint } from './story.js?v=v0.7.10';
import { HELL, SAFE_R, WARMUP, SHOT_CAP, firePattern } from './hell.js?v=v0.7.10';

const HALF = 4, HEIGHT = 14, EPS = .0001, TAU = Math.PI * 2;
const GREEK = { A: 'Α', B: 'Β', C: 'Γ', E: 'Δ', F: 'Ε', G: 'Ζ', H: 'Η', I: 'Θ', J: 'Κ', K: 'Λ', M: 'Μ', N: 'Ν', O: 'Ξ' };
const LEMMA_TOTAL = ROOMS.reduce((n, room) => n + room.map.join('').split('$').length - 1, 0);
const ABORTED = Symbol('scene ended');
const terrainArt = new Map();
const key = name => input.pressed.has(name);
const approach = (a, b, d) => a < b ? Math.min(b, a + d) : Math.max(b, a - d);
const overlaps = (ax, ay, aw, ah, bx, by, bw, bh) => ax < bx + bw && ax + aw > bx && ay < by + bh && ay + ah > by;
const cellCentre = n => (n + .5) * TS;
const cellAt = (r, x, y) => r.map[y]?.[x];
const inside = (r, x, y) => x >= 0 && x < r.w && y >= 0 && y < r.h;
const hasScript = name => typeof SCRIPTS?.[name] === 'function';
const confirmKey = () => key('jump') || key('confirm') || input.pad.ap;
const confirmHeld = () => btn.jump() || input.down.has('confirm') || input.mouse.down;

export function doorOpen(r, tx) {
  const key = r.locks?.[tx];
  return key ? !!r.goalByKey.get(key)?.lit : r.solved;
}
function solid(r, x, y) {
  if (!inside(r, x, y)) return y < r.h; // leave the bottom open for fall deaths
  switch (r.map[y][x]) {
    case '#': case 'L': case 'R': return true;
    case '|': return !doorOpen(r, x);
    case '!': return r.autoByCell.get(y * r.w + x).open < .85;
    default: return false;
  }
}
function boxBlocked(r, x, feet, hw = HALF, h = HEIGHT) {
  const right = Math.floor((x + hw - EPS) / TS), bottom = Math.floor((feet - EPS) / TS);
  for (let ty = Math.floor((feet - h + EPS) / TS); ty <= bottom; ty++)
    for (let tx = Math.floor((x - hw + EPS) / TS); tx <= right; tx++)
      if (solid(r, tx, ty)) return true;
  return false;
}

// Grid DDA shared by mirrors, line validation, and extensions.
// Direction is normalised. The first closed cell or room edge wins the ray.
function gridRay(r, x, y, dx, dy, limit, out) {
  let tx = Math.floor(x / TS), ty = Math.floor(y / TS);
  const sx = Math.sign(dx), sy = Math.sign(dy);
  const stepX = sx ? TS / Math.abs(dx) : Infinity, stepY = sy ? TS / Math.abs(dy) : Infinity;
  let nextX = sx ? ((tx + (sx > 0 ? 1 : 0)) * TS - x) / dx : Infinity;
  let nextY = sy ? ((ty + (sy > 0 ? 1 : 0)) * TS - y) / dy : Infinity;
  let t = 0;
  while (t <= limit && inside(r, tx, ty) && !solid(r, tx, ty)) {
    t = Math.min(nextX, nextY);
    if (t > limit) break;
    const crossX = nextX <= t + EPS, crossY = nextY <= t + EPS;
    // At a shared vertex, two touching closed faces leave no diagonal opening.
    if (crossX && crossY && inside(r, tx + sx, ty) && inside(r, tx, ty + sy)
      && solid(r, tx + sx, ty) && solid(r, tx, ty + sy)) {
      tx += sx; break;
    }
    if (crossX) {
      tx += sx; nextX += stepX;
    }
    if (crossY) {
      ty += sy; nextY += stepY;
    }
  }
  out.t = Math.min(t, limit); out.x = x + dx * out.t; out.y = y + dy * out.t;
  out.cell = t <= limit ? cellAt(r, tx, ty) : null; out.tx = tx; out.ty = ty;
  return out;
}
function rayLine(x, y, dx, dy, l) {
  const sx = l.bx - l.ax, sy = l.by - l.ay, cross = dx * sy - dy * sx;
  if (Math.abs(cross) < EPS) return Infinity;
  const rx = l.ax - x, ry = l.ay - y;
  const t = (rx * sy - ry * sx) / cross, u = (rx * dy - ry * dx) / cross;
  return t >= EPS && u >= -EPS && u <= 1 + EPS ? t : Infinity;
}
// Slab intersection, including axis-aligned and zero-length segments.
function segmentBox(ax, ay, bx, by, x, y, w, h) {
  let enter = 0, exit = 1;
  const dx = bx - ax, dy = by - ay;
  if (Math.abs(dx) < EPS) { if (ax < x || ax > x + w) return Infinity; }
  else {
    const a = (x - ax) / dx, b = (x + w - ax) / dx;
    enter = Math.max(enter, Math.min(a, b)); exit = Math.min(exit, Math.max(a, b));
  }
  if (Math.abs(dy) < EPS) { if (ay < y || ay > y + h) return Infinity; }
  else {
    const a = (y - ay) / dy, b = (y + h - ay) / dy;
    enter = Math.max(enter, Math.min(a, b)); exit = Math.min(exit, Math.max(a, b));
  }
  return enter <= exit ? enter : Infinity;
}
// Minkowski sum of a finite mirror and the two-pixel orb: a strip and two
// circular end caps. Return travel distance so a shield wins before a body.
function orbMirror(o, step, l) {
  const lx = l.bx - l.ax, ly = l.by - l.ay, len = Math.hypot(lx, ly);
  if (len < EPS) return Infinity;
  const ux = lx / len, uy = ly / len, rx = o.x - l.ax, ry = o.y - l.ay;
  const along = rx * ux + ry * uy, across = ry * ux - rx * uy;
  const da = o.dx * ux + o.dy * uy, db = o.dy * ux - o.dx * uy;
  let hit = step * segmentBox(along, across, along + da * step, across + db * step, 0, -2, len, 4);
  for (let end = 0; end < 2; end++) {
    const x = (end ? l.bx : l.ax) - o.x, y = (end ? l.by : l.ay) - o.y;
    const forward = x * o.dx + y * o.dy, side = x * o.dy - y * o.dx;
    if (Math.abs(side) > 2) continue;
    const half = Math.sqrt(Math.max(0, 4 - side * side));
    if (forward + half >= 0) hit = Math.min(hit, Math.max(0, forward - half));
  }
  return hit <= step ? hit : Infinity;
}
function orbTerrain(r, o, nx, ny, step) {
  let hit = Infinity;
  const right = Math.floor((Math.max(o.x, nx) + 2) / TS), bottom = Math.floor((Math.max(o.y, ny) + 2) / TS);
  for (let y = Math.floor((Math.min(o.y, ny) - 2) / TS); y <= bottom; y++) {
    for (let x = Math.floor((Math.min(o.x, nx) - 2) / TS); x <= right; x++) {
      if (!inside(r, x, y) || solid(r, x, y))
        hit = Math.min(hit, step * segmentBox(o.x, o.y, nx, ny, x * TS - 2, y * TS - 2, TS + 4, TS + 4));
    }
  }
  return hit;
}
const GATED = new Set(['t_post1_grant', 't_fifth_talk', 't_epilogue']);
// Saved flags that describe one room's puzzle state (reverted on death).
const ROOM_FLAGS = ['solved:', 'sigil:', 'receiver:', 'mark:', 'trail:', 'dock:'];
function roomFlag(key, id) { return ROOM_FLAGS.some(p => key === p + id || key.startsWith(p + id + ':')); }
function makeEnemy(type, x, y) {
  // Walkers have a feet origin in the art; enemy hitboxes all use centres.
  return {
    type, x, y, homeX: x, homeY: y, face: -1, vy: 0, phase: 0, look: 0,
    charge: 0, aim: 0, reload: 36, alert: false, alive: true
  };
}
function point(id, x, y, path) {
  return { id, label: GREEK[id], x, y, ox: x, oy: y, prevX: x, prevY: y, path };
}
function parseRoom(index, flags, lemmas, baked, checkpoint) {
  const def = ROOMS[index], r = {
    ...def, w: def.map[0].length, h: def.map.length, triggers: def.triggers || [],
    points: [], enemies: [], exits: [], emitters: [], receivers: [], doors: [], autoDoors: [], checkpoints: [],
    items: [], cameras: [], goals: [], goalByKey: new Map(), seals: [], prisms: [], hatches: [], autoByCell: new Map(), receiverByCell: new Map(), geometry: 0,
    solved: !!flags['solved:' + def.id], triggerState: new Map(), spawn: { x: 24, y: 32 }
  };
  function goal(obj, key, type) {
    obj.key = key; obj.goalType = type;
    obj.lit = r.solved || !!flags['mark:' + r.id + ':' + key] || !!obj.lit;
    r.goals.push(obj); r.goalByKey.set(key, obj);
    return obj;
  }
  let lemma = ROOMS.slice(0, index).reduce((n, room) => n + room.map.join('').split('$').length - 1, 0);
  for (let ty = 0; ty < r.h; ty++) for (let tx = 0; tx < r.w; tx++) {
    const c = cellAt(r, tx, ty), x = cellCentre(tx), y = cellCentre(ty), at = { x, y, tx, ty };
    if (GREEK[c]) r.points.push(point(c, x, y, r.pts?.[c]));
    switch (c) {
      case '@': r.spawn = { x, y: (ty + 1) * TS }; break;
      case '%': r.exits.push(at); break;
      case '$': {
        const id = r.id + ':' + tx + ',' + ty;
        r.items.push({ ...at, id, index: lemma++, taken: lemmas.includes(id) });
        break;
      }
      case 'k': r.checkpoints.push(at); break;
      case 'h': r.hatches.push(at); break;
      case '*': r.prisms.push(at); break;
      case 't': r.seals.push(goal(at, 'wax' + tx + ',' + ty, 'wax')); break;
      case 'a': {
        const drone = goal(makeEnemy(c, x, y), 'viva' + tx + ',' + ty, 'air');
        drone.alive = !drone.lit; r.enemies.push(drone); break;
      }
      case 'e': case 'f': case 'g': case 'z':
        r.enemies.push(makeEnemy(c, x, c === 'e' ? (ty + 1) * TS - 6 : y)); break;
      case 'L': r.emitters.push(at); break;
      case 'R': at.lit = r.solved || !!flags['receiver:' + r.id + ':' + tx + ',' + ty];
        r.receivers.push(goal(at, 'light' + tx + ',' + ty, 'light'));
        r.receiverByCell.set(ty * r.w + tx, at);
        break;
      case '|': r.doors.push(at); break;
      case '!': at.open = 0; r.autoDoors.push(at); r.autoByCell.set(ty * r.w + tx, at); break;
    }
  }
  const hell = HELL[def.id];
  r.purge = !!hell?.purge;
  r.sigils = (hell?.sigils || []).map((spec, i) => ({
    ...spec, i, x: cellCentre(spec.at[0]), y: cellCentre(spec.at[1]), t: 0, rot: 0, pulse: 0,
    alive: !flags['sigil:' + def.id + ':' + i]
  }));
  r.safe = hell ? [r.spawn, ...(hell.safe || []).map(([tx, ty]) => ({ x: cellCentre(tx), y: (ty + 1) * TS, tx, ty })),
    ...r.checkpoints.map(k => ({ x: k.x, y: (k.ty + 1) * TS, tx: k.tx, ty: k.ty }))] : [];
  r.pin = Object.fromEntries(r.points.map(p => [p.id, p]));
  if (r.circuit) {
    for (const id of r.circuit.sources) r.pin[id].source = true;
    for (const id of r.circuit.sinks) {
      const p = goal(r.pin[id], id, 'socket'); p.charge = p.lit ? 18 : 0;
    }
    r.contacts = (r.circuit.contacts || []).map(([a,b]) => ({ a: r.pin[a], b: r.pin[b], closed: false }));
  }
  r.cars = (def.freight || []).map(spec =>
    goal(freightCar(spec, r, flags, checkpoint || r.spawn), spec.key, 'delivery'));
  r.plates = (def.plates || []).map(spec => {
    const origin = r.pin[spec.start], plate = goal({ ...spec, x: origin.x, y: origin.y, trail: [], tip: spec.start }, spec.key, 'plate');
    plate.saveKey = 'trail:' + r.id + ':' + spec.key;
    for (const edge of spec.edges) for (const id of edge) r.pin[id].plate = plate;
    const saved = flags[plate.saveKey];
    if (Array.isArray(saved)) for (const edge of saved) {
      if (!spec.edges.includes(edge) || !edge.includes(plate.tip) || plate.trail.includes(edge)) break;
      plate.trail.push(edge); plate.tip = edge.replace(plate.tip, '');
    }
    if (plate.trail.length === plate.edges.length) plate.lit = true;
    return plate;
  });
  const firstGoal = r.goals[0]?.goalType;
  const labels = { socket:'RELAYS', air:'SEALS', wax:'WAX', plate:'FORMS', light:'LIGHTS', delivery:'FREIGHT' };
  r.goalLabel = r.goals.every(g => g.goalType === firstGoal) ? labels[firstGoal] : 'FILED';
  r.filed = r.goals.filter(g => g.lit).length;
  // Old saves could be written between the last receiver and its shared door.
  if (r.goals.length && r.goals.every(g => g.lit)) {
    r.solved = true; flags['solved:' + r.id] = true;
  }
  for (const e of r.emitters) {
    // Edge mounts open inward even when two perpendicular neighbours are solid.
    if (e.tx === 0) {
      e.dx = 1; e.dy = 0;
    }
    else if (e.tx === r.w - 1) {
      e.dx = -1; e.dy = 0;
    }
    else if (e.ty === 0) {
      e.dx = 0; e.dy = 1;
    }
    else if (e.ty === r.h - 1) {
      e.dx = 0; e.dy = -1;
    }
    else {
      const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
      const dir = dirs.find(([dx, dy]) => solid(r, e.tx - dx, e.ty - dy) && !solid(r, e.tx + dx, e.ty + dy));
      [e.dx, e.dy] = dir || dirs.find(([dx, dy]) => !solid(r, e.tx + dx, e.ty + dy)) || dirs[0];
    }
  }
  for (let tx = 5; tx < r.w - 1; tx += 15) {
    for (let ty = 1; ty < r.h - 1; ty++) if (cellAt(r, tx, ty) === '.' && solid(r, tx, ty - 1)) {
      r.cameras.push({ x: cellCentre(tx), y: ty * TS + 3 }); break;
    }
  }
  r.pixelsW = r.w * TS; r.pixelsH = r.h * TS; r.art = baked || bakeRoom(r);
  for (const e of r.exits) e.bottom = !r.exits.some(next => next.tx === e.tx && next.ty === e.ty + 1);
  if (!terrainArt.has(r.theme)) terrainArt.set(r.theme, { far: bakeParallax(r.theme), mid: bakeMid(r.theme) });
  r.layers = terrainArt.get(r.theme);
  return r;
}

function readOnly(obj, cache = new WeakMap()) {
  if (!obj || typeof obj !== 'object') return obj;
  if (cache.has(obj)) return cache.get(obj);
  const view = new Proxy(obj, {
    get(target, key) { return readOnly(Reflect.get(target, key), cache); },
    set: () => false, deleteProperty: () => false, defineProperty: () => false,
    preventExtensions: () => false, setPrototypeOf: () => false
  });
  cache.set(obj, view); return view;
}

export class Game {
  constructor() {
    this.mode = 'title';
    this.menu = null;
    this.selected = 0;
    this.awake = false;
    this.debug = false;
    this.saved = getSave();
    this.profile = getProfile(this.saved);
    if (this.saved) writeStore('qed-transcript', this.profile);
    this.timerOn = readStore('qed-timer') !== false;
    this.chapterPage = 0;
    this.data = newSave();
    this.totalLemmas = LEMMA_TOTAL;
    this.seenIntro = !!readStore('qed-intro-seen');
    const vol = readStore('qed-vol');
    if (vol) for (const n of ['music', 'sfx', 'master']) if (Number.isFinite(vol[n])) Audio.vol[n] = clamp(vol[n], 0, 1);
    this.clock = 0; this.worldTime = 0; this.room = null; this.player = null; this.boss = null;
    this.lines = [];
    this.orbs = [];
    this.shots = [];
    this.beams = [];
    this.beamCount = 0;
    this.particles = [];
    this.echoes = [];
    this.pops = [];
    this.debris = [];
    this.camera = { x: 0, y: 0, look: 0, shake: 0, dx: 0, dy: 0 };
    this.euclid = { visible: true, mood: 'calm' };
    this.epoch = 0;
    this.waiters = [];
    this.modals = [];
    this.locks = new Set();
    this.running = new Set();
    this.pendingGrants = new Map();
    this.toasts = [];
    this.barks = [];
    this.stamps = [];
    this.scene = null;
    this.caption = '';
    this.hint = '';
    this.fade = 0;
    this.freeze = 0;
    this.flashTime = 0;
    this.glitchTime = 0;
    this.muffle = -1;
    this.navY = 0;
    this.navX = 0;
    this.ray = {}; this.glowPulse = 0; this.idle = 0; this.saveTicks = 0; this.inSession = false;
    Audio.play('title');
  }
  save() {
    if (!this.inSession || this.inIntro || this.practiceId) return;
    writeStore('qed-save', this.data); this.saved = this.data;
  }
  clearScripts() { this.film = null; this.handoff = null;
    this.epoch++;
    for (const w of this.waiters) w.reject(ABORTED);
    for (const m of this.modals) m.reject(ABORTED);
    this.waiters.length = this.modals.length = 0;
    this.locks.clear();
    this.running.clear();
    this.pendingGrants.clear();
    this.autoWalk = null;
    this.scene = null;
    this.caption = '';
    this.fader = null;
    this.fade = 0;
    this.transition = false;
    this.stamps.length = this.barks.length = this.toasts.length = 0;
    this.hint = '';
    this.drag = null;
  }
  start(fresh) {
    this.practiceId = null; this.clearScripts(); this.data = fresh ? newSave() : getSave() || newSave();
    this.mode = 'play';
    this.menu = null;
    this.ending = false;
    this.inSession = true;
    this.inIntro = fresh;
    this.checkpoint = null;
    if (!fresh && this.data.flags.chapterComplete) {
      this.mode = 'end'; this.selected = 0; this.music('calm'); return;
    }
    this.load(this.data.room, { intro: fresh, restore: !fresh });
    if (fresh) this.run('intro', () => this.finishIntro());
  }
  recordRoom() {
    const id = this.room.id, ticks = this.data.roomTicks;
    if (this.data.eligible && ticks > 0 && (!this.profile.best[id] || ticks < this.profile.best[id])) {
      this.profile.best[id] = ticks;
      writeStore('qed-transcript', this.profile);
    }
  }
  startPractice(id) {
    this.practiceId = id; this.data = newSave();
    this.mode = 'play'; this.inIntro = false; this.inSession = true;
    this.data.abilities.line = true;
    this.load(roomIndex(id));
  }
  returnToSelect(completed = false) {
    const id = this.practiceId, ticks = this.data.roomTicks;
    this.toTitle(); this.practiceId = null;
    this.chapterPage = Math.floor(roomIndex(id) / 6);
    this.openMenu('chapters', roomIndex(id) % 6);
    this.lastSplit = completed ? { id, ticks } : null;
  }
  finishIntro() {
    this.seenIntro = true; writeStore('qed-intro-seen', true); this.inIntro = false;
    this.load(0, { openPod: true });
  }
  toTitle() {
    this.save();
    this.clearScripts();
    this.inSession = false;
    this.inIntro = false;
    this.mode = 'title';
    this.menu = null;
    this.saved = getSave();
    this.selected = 0;
    this.shake(0);
    Audio.play('title');
    this.updateMuffle();
  }
  end() {
    if (this.mode === 'end') return;
    this.recordRoom();
    if (this.practiceId) { this.returnToSelect(true); return; }
    this.data.flags.chapterComplete = true;
    this.profile.cleared = true; writeStore('qed-transcript', this.profile);
    this.save();
    this.clearScripts();
    this.mode = 'end';
    this.menu = null;
    this.stamp('Q.E.D.', true); this.selected = 0; Audio.play('calm');
  }
  load(index, { respawn = false, intro = false, debug = false, advance = false, openPod = false, restore = false, retry = false, fromHatch = false } = {}) {
    const sameAttempt = respawn || restore || retry;
    const lost = respawn || retry ? this.forgetLemmas() : (this.bankLemmas(), 0);
    const snap = respawn || retry ? this.revertRoom(ROOMS[index].id) : null;
    const hp = sameAttempt ? this.data.bossHP : 3;
    if (!sameAttempt) this.data.snapCheck = null;
    if (!sameAttempt) {
      const previous = this.data.flags['annexTicks:' + ROOMS[index].id];
      this.data.roomTicks = ROOMS[index].annex && Number.isSafeInteger(previous) ? Math.max(0,previous) : 0;
      this.data.eligible = !this.data.flags['annexFiled:' + ROOMS[index].id];
      this.data.checkpoint = null; this.data.bossHP = 3;
      for (const k of Object.keys(this.data.flags)) if (k.startsWith('sigil:')) delete this.data.flags[k];
    }
    // A retry keeps what was being said. A new room starts its own lines straight away.
    const carryMessages = respawn;
    const barks = carryMessages ? this.barks.slice() : [], notices = carryMessages ? this.toasts.slice() : [];
    this.clearScripts();
    this.podFrames = openPod ? 24 : 0;
    this.ending = false;
    this.barks.push(...barks);
    this.toasts.push(...notices);
    if (!respawn) this.clueTime = 0;
    this.data.room = index; this.data.roomId = ROOMS[index].id;
    this.inIntro = intro;
    this.menu = null;
    this.checkpoint = this.data.checkpoint;
    const lessonIndex = ROOMS[index].annex ? roomIndex(ROOMS[index].annex) : index;
    if (lessonIndex > roomIndex('post1') || (debug && lessonIndex === roomIndex('post1'))) this.data.abilities.line = true;
    if (lessonIndex > roomIndex('fifth') || (debug && lessonIndex === roomIndex('fifth'))) this.data.abilities.extend = true;
    const baked = this.room?.id === ROOMS[index].id ? this.room.art : null;
    const r = this.room = parseRoom(index, this.data.flags, this.data.lemmas, baked, this.checkpoint);
    r.enemyCount = r.enemies.length;
    if (snap) for (const i of snap.dead) if (r.enemies[i]) r.enemies[i].alive = false;
    // A room's start snapshot belongs to this room: coming back from an annex or
    // continuing a save from before snapshots existed takes one now.
    if (this.data.snapCheck?.room !== r.id) this.data.snapCheck = null;
    if (!sameAttempt || this.data.snapStart?.room !== r.id) this.data.snapStart = this.snapshot();
    if (fromHatch && r.hatches.length) {
      const h = r.hatches[0]; this.data.checkpoint = this.checkpoint = { ...h, y: (h.ty + 1) * TS };
    }
    const spawn = this.checkpoint || r.spawn;
    this.atLockedExit = false; this.nearHatch = false; this.clueTime = 0; this.clue = '';
    this.player = {
      x: spawn.x, y: spawn.y, px: spawn.x, py: spawn.y, vx: 0, vy: 0, face: 1, grounded: false,
      ride: null, coyote: 0, buffer: 0, wallLock: 0, wall: 0, step: 0, t: 0, squash: 0, anim: 'idle', dead: 0, material: respawn ? 18 : 12, grace: sameAttempt ? 42 : 0
    };
    this.worldTime = 0;
    this.idle = 0;
    this.shots.length = 0; this.hellWait = WARMUP;
    this.lines.length = this.orbs.length = this.particles.length = this.debris.length = this.echoes.length = this.pops.length = 0;
    this.beamCount = 0;
    this.freeze = 0;
    this.flashTime = 0;
    this.glitchTime = 0;
    this.hoverPoint = null;
    this.hoverLine = null;
    Object.assign(this.euclid, { x: spawn.x - 14, y: spawn.y - 18, vx: 0, vy: 0, visible: !intro, mood: 'calm', target: null });
    Object.assign(this.camera, { look: 0, shake: 0, dx: 0, dy: 0 }); this.followCamera(1, true);
    this.chase = r.chase ? { ...r.chase, active: false, remaining: r.chase.delay, edge: r.chase.dir === 'up' ? r.pixelsH : 0 } : null;
    if (this.chase && this.checkpoint) this.chase.edge = this.chase.dir === 'up'
      ? Math.min(r.pixelsH, spawn.y + 108) : Math.max(0, spawn.x - 148);
    this.boss = r.boss ? { x: r.pixelsW / 2, y: 46, hp: hp ?? 3, phase: 4 - (hp ?? 3), state: 'intro', age: 0, duration: 0, rails: 42 } : null;
    this.cardTime = intro || respawn ? 0 : 154; this.hintTime = 0;
    this.prewarmHell();
    if (!intro) {
      if (!respawn || !r.boss || !hp) this.music(r.music);
      if (respawn) {
        Audio.sfx('respawn');
        this.burst(spawn.x, spawn.y - 7, P.tealL, 18, 1.8);
      }
      if (lost) this.pop(spawn.x, spawn.y - 24, lost > 1 ? lost + ' LEMMAS LOST' : 'LEMMA LOST', P.redL);
      this.save();
      if (openPod) {
        Audio.sfx('door'); this.burst(spawn.x - 15, spawn.y - 12, P.tealL, 16, 1.4, -.015);
      } else this.enterRoom();
      if (respawn) {
        this.event('ev_firstDeath');
        if (this.data.deaths >= 10) this.event('ev_deaths10');
      }
    }
    this.updateMuffle();
  }
  enterRoom() {
    const r = this.room;
    const enter = r.boss && !hasScript(r.enter) ? 'b_intro' : r.enter;
    this.run(enter, () => {
      if (r.sigils.length) this.event('ev_firstSigils');
      if (r.boss && this.boss.hp > 0) {
        this.music('boss'); this.bossState('purge', 32);
      } else if (r.boss) this.finishBoss();
      if (r.chase) this.chaseStart();
    });
  }
  // Speech still playing when the room ends finishes over the black transition.
  // Confirm fast-forwards one line; holding skip drops the rest.
  handOff(token) {
    if (!this.barks.length) return Promise.resolve();
    const h = this.handoff = { idle: 0, lines: 0, end: this.clock + 60 * 40 };
    this.clueTime = 0;
    return this.waitFor(token, () => {
      if (h.skip || this.clock > h.end || h.lines > 12) return true;
      if (this.barks.length) { h.idle = 0; return false; }
      return ++h.idle > 3;           // a talking script queues its next line within a frame
    }).finally(() => { if (this.handoff === h) this.handoff = null; this.barks.length = 0; });
  }
  stepHandoff() {
    const h = this.handoff, b = this.barks[0];
    if (input.down.has('skip') || input.pad.b) { h.skip = true; return; }
    if (!b) return;
    if (b !== h.current) { h.current = b; h.lines++; b.age = Math.min(b.age, 6); }
    if (b.age > 8 && (confirmKey() || input.mouse.pressed)) b.age = b.life;
  }
  changeRoom(index, travel = 'exit') {
    if (this.transition || this.inIntro || this.mode !== 'play') return;
    if (this.room.annex && travel !== 'enter') index = roomIndex(this.room.annex);
    if (!ROOMS[index]) {
      this.finishChapter(); return;
    }
    this.bankLemmas();
    if (travel === 'exit') this.recordRoom();
    if (this.room.annex && (travel === 'exit' || travel === 'return')) {
      this.data.flags['annexTicks:' + this.room.id] = this.data.roomTicks;
      if (travel === 'exit') this.data.flags['annexFiled:' + this.room.id] = true;
    }
    if (travel === 'exit' && this.practiceId === this.room.id) {
      Audio.sfx('roomClear'); this.returnToSelect(true); return;
    }
    if (travel === 'enter') this.data.detour = { host: this.room.id, roomTicks: this.data.roomTicks, eligible: this.data.eligible };
    const returning = travel === 'return' || (travel === 'exit' && this.room.annex);
    const parent = returning ? this.data.detour : null;
    if (returning) index = roomIndex(this.room.annex);
    this.transition = true; this.cancelDrag(); Audio.sfx(travel === 'exit' ? 'roomClear' : 'whoosh');
    const token = this.epoch;
    this.fadeTo(true, token).then(() => this.handOff(token)).then(() => {
      if (token !== this.epoch) return;
      if (parent) {
        this.data.roomTicks = parent.roomTicks; this.data.eligible = parent.eligible;
        this.data.checkpoint = null; this.data.detour = null;
      }
      this.load(index, { advance: true, restore: !!parent, fromHatch: returning }); this.fade = 1;
      // The entrance and story fades share a single opacity.
      if (!this.fader) this.fadeTo(false, this.epoch).catch(() => { });
    }).catch(err => { if (err !== ABORTED) console.error(err); });
  }
  finishChapter() {
    if (this.ending || this.mode !== 'play') return;
    this.ending = true; this.run('outro', () => this.end());
  }
  music(name) {
    if (name) Audio.play(name); else {
      Audio.pending = null; Audio.stop();
    }
  }
  updateMuffle() {
    const amount = this.menu && this.mode === 'play' ? 1 : this.drag ? .97 : 0;
    if (amount !== this.muffle) {
      this.muffle = amount; Audio.setMuffle(amount);
    }
  }

  // Every asynchronous operation belongs to one visit to a room. Invalidating
  // that visit rejects suspended scripts before they can change the next room.
  waitFor(token, test) {
    if (token !== this.epoch) return Promise.reject(ABORTED);
    return new Promise((resolve, reject) => this.waiters.push({ token, test, resolve, reject }));
  }
  modal(token, spec) {
    if (token !== this.epoch) return Promise.reject(ABORTED);
    this.cancelDrag();
    return new Promise((resolve, reject) => this.modals.push({ ...spec, age: 0, chars: 0, selected: 0, resolve, reject }));
  }
  run(name, after, onceKey) {
    if (onceKey && (this.data.flags[onceKey] || this.running.has(onceKey))) return;
    const epoch = this.epoch, owner = {}, api = this.scriptAPI(epoch, owner);
    if (onceKey) this.running.add(onceKey);
    // A scene counts as seen once it starts, so a death halfway never replays it.
    // The two that hand over an ability only count once they finish.
    if (onceKey && !GATED.has(name)) this.data.flags[onceKey] = true;
    const perform = async () => {
      try { if (hasScript(name)) await SCRIPTS[name](api); }
      catch (error) { if (error !== ABORTED) console.error('Q.E.D. script', name, error); }
      finally { this.locks.delete(owner); }
      if (epoch !== this.epoch) return;
      if (onceKey) {
        this.running.delete(onceKey); this.data.flags[onceKey] = true;
      }
      if (after) await after();
      if (epoch === this.epoch) this.save();
    };
    perform().catch(error => { if (error !== ABORTED) console.error('Q.E.D. sequence', name, error); });
  }
  event(name) {
    const id = 'event:' + name;
    if (this.data.flags[id]) return;
    this.data.flags[id] = true;
    this.run(name);
    this.save();
  }
  scriptAPI(token, owner) {
    const game = this;
    const guard = fn => (...args) => {
      if (token !== game.epoch) throw ABORTED;
      return fn(...args);
    };
    const cache = new WeakMap(), view = {};
    for (const k of ['player', 'room', 'lines', 'boss', 'abilities']) Object.defineProperty(view, k, {
      enumerable: true,
      get: guard(() => readOnly(k === 'abilities' ? game.data.abilities : game[k], cache))
    });
    const api = {
      say: guard((who, text, mood = 'n') => this.modal(token, { type: 'say', who, text: String(text), mood })),
      ask: guard((who, text, options) => this.modal(token, { type: 'ask', who, text: String(text), mood: 'n', options: [...options] })),
      wait: guard(seconds => {
        const end = this.clock + Math.max(0, seconds) * 60;
        return this.waitFor(token, () => this.clock >= end);
      }),
      bark: guard((who, text, seconds) => this.bark(who, text, seconds)),
      // Spoken while the student keeps moving: queued like a bark, but the script waits for it.
      talk: guard((who, text) => {
        const item = this.bark(who, text, 0, true);
        return item ? this.waitFor(token, () => !this.barks.includes(item)) : Promise.resolve();
      }), toast: guard(t => this.toast(t)),
      hint: guard(t => { this.hint = t || ''; this.hintTime = 0; }),
      music: guard(n => this.music(n)), sfx: guard(n => Audio.sfx(n)), shake: guard(n => this.shake(n)),
      flash: guard((color = '#fff', frames = 8) => this.flash(color, frames)), glitch: guard(n => this.glitch(n)),
      stamp: guard((text = 'Q.E.D.') => {
        const item = this.stamp(text);
        return this.waitFor(token, () => item.age >= item.life);
      }),
      grant: guard(id => this.grant(id, token)), lock: guard(v => {
        if (v) {
          this.locks.add(owner);
          this.cancelDrag();
        } else this.locks.delete(owner);
      }),
      until: guard(fn => this.waitFor(token, () => fn(view))),
      walk: guard(tx => {
        const task = { x: clamp(cellCentre(tx), HALF, this.room.pixelsW - HALF), done: false };
        if (this.autoWalk) this.autoWalk.done = true;
        this.autoWalk = task; return this.waitFor(token, () => task.done);
      }),
      euclid: {
        show: guard(v => { this.euclid.visible = !!v; }), to: guard((tx, ty) => { this.euclid.target = { x: cellCentre(tx), y: cellCentre(ty) }; }),
        follow: guard(() => { this.euclid.target = null; }), mood: guard(m => { this.euclid.mood = m; })
      },
      scene: guard(name => {
        this.scene = { name, since: this.clock };
        this.caption = '';
        this.cancelDrag();
        return this.waitFor(token, () => true);
      }),
      endScene: guard(() => {
        this.scene = null;
        this.caption = '';
      }), caption: guard(t => { this.caption = t || ''; }),
      film: guard(name => {
        this.film = new Film(name); this.cancelDrag(); this.hint = '';
        return this.waitFor(token, () => !this.film || this.film.done).then(() => { this.film = null; });
      }),
      fade: guard(out => this.fadeTo(out, token)), flags: this.data.flags, G: Object.freeze(view),
      chaseStart: guard(() => this.chaseStart()), end: guard(() => this.end())
    };
    return api;
  }
  fadeTo(out, token) {
    if (this.fader) this.fader.done = true;
    const f = this.fader = { target: out ? 1 : 0, done: false };
    return this.waitFor(token, () => f.done);
  }
  grant(id, token = this.epoch) {
    if (!['line', 'extend'].includes(id)) return Promise.resolve();
    if (this.pendingGrants.has(id)) return this.pendingGrants.get(id);
    if (this.data.abilities[id]) return Promise.resolve();
    this.data.abilities[id] = true; this.save(); Audio.sfx('qed'); this.flash(P.goldL, 8);
    const p = this.modal(token, { type: 'grant', ability: id }).finally(() => { if (token === this.epoch) this.pendingGrants.delete(id); });
    this.pendingGrants.set(id, p); return p;
  }
  chaseStart() {
    if (!this.chase || this.chase.active) return;
    this.chase.active = true; Audio.sfx('rumble'); this.glitch(16); this.shake(3);
  }
  stamp(text = 'Q.E.D.', big = false) {
    const s = { text, age: 0, life: big ? 95 : 65, big }; this.stamps.push(s);
    Audio.sfx('whoosh'); return s;
  }
  bark(who, text, seconds, talk = false) {
    if (!text) return null;
    const item = { who, text, talk, age: 0, life: Math.max(seconds ? seconds * 60 : 0, readFrames(text) + (talk ? 24 : 0)) };
    this.barks.push(item); return item;
  }
  dismissToast() {
    const t = this.toasts[0]; if (!t || t.out) return;
    t.out = true; t.age = Math.max(t.age, t.life - 12); Audio.sfx('select');
  }
  toast(text, kind = 'axiom') {
    if (!text) return;
    if (this.scene?.name === 'lab' && this.scene.dropAt == null && /seven|removed 7/i.test(text))
      this.scene.dropAt = this.clock;
    this.toasts.push({ text, kind, age: 0, life: Math.max(240, readFrames(text, 1.15) + 30) });
    if (this.toasts.length === 1) {
      Audio.sfx('toast');
      if (kind === 'axiom') this.glitch(7);
    }
  }
  shake(n = 3) { this.camera.shake = Math.max(this.camera.shake, n); }
  flash(color = '#fff', frames = 8) {
    this.flashColor = color;
    this.flashTime = this.flashMax = Math.max(1, frames);
  }
  glitch(frames = 12) {
    this.glitchTime = Math.max(this.glitchTime, frames);
    Audio.sfx('glitch');
  }
  burst(x, y, color, count = 8, speed = 1.5, gravity = .055) {
    for (let i = 0; i < count; i++) {
      const a = rnd(TAU), v = rnd(.25, speed), life = rnd(10, 28);
      this.particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - .35, color, life, max: life, g: gravity, size: i % 4 === 0 ? 2 : 1 });
    }
  }
  dust(x, y, n = 5) {
    for (let i = 0; i < n; i++) this.particles.push({
      x: x + rnd(-3, 3), y: y - 1, vx: rnd(-1, 1), vy: rnd(-.85, -.1),
      color: i % 2 ? P.chalkD : P.steelD, life: 14, max: 14, g: .026, size: 1
    });
  }
  pop(x, y, text, color = P.goldL) {
    this.pops.push({ x, y, text, color, life: 45 });
  }
  // Menus, fixed ticks and input ------------------------------------------------
  menuEntries() {
    if (this.menu === 'chapters') return [
      ...ROOMS.slice(this.chapterPage * 6, this.chapterPage * 6 + 6).map(r => r.name),
      'Previous page', 'Next page', 'Back'
    ];
    if (this.menu === 'pause') return ['Resume', 'Story so far', 'Restart room', 'Music volume', 'SFX volume', 'Speedrun timer', 'Controls',
      ...(this.data.detour ? ['Leave annex'] : []), this.practiceId ? 'Chapter select' : 'Quit to title'];
    if (this.menu === 'options') return ['Music volume', 'SFX volume', 'Speedrun timer', 'Controls', 'Back'];
    if (this.menu === 'controls' || this.menu === 'credits' || this.menu === 'story') return ['Back'];
    if (this.menu === 'overwrite') return ['Keep current save', 'Start new game'];
    if (this.mode === 'end') return ['Return to title', 'Chapter select'];
    return [...(this.saved ? ['Continue'] : []), 'New Game', ...(this.profile.cleared ? ['Chapter select'] : []), 'Options', 'Credits'];
  }
  menuRect() {
    if (this.menu === 'chapters') return { x: 20, y: 50, w: W - 40, h: 17 };
    if (!this.menu && this.mode === 'title') return { x: 23, y: 128, w: 148, h: 17 };
    if (this.mode === 'end' && !this.menu) return { x: 109, y: 178, w: 166, h: 17 };
    if (this.menu === 'story') return { x: 86, y: 174, w: 212, h: 15 };
    if (this.menu === 'controls' || this.menu === 'credits') return { x: 86, y: 169, w: 212, h: 17 };
    if (this.menu === 'overwrite') return { x: 86, y: 112, w: 212, h: 19 };
    return { x: 86, y: this.menu === 'pause' ? 72 : 83, w: 212, h: this.menu === 'pause' ? 13 : 17 };
  }
  openMenu(name, selection = 0) {
    this.menu = name;
    this.selected = selection;
    this.slider = null;
    this.cancelDrag();
    this.updateMuffle();
  }
  nav(axis) {
    const horizontal = axis === 'x', minus = horizontal ? 'left' : 'up', plus = horizontal ? 'right' : 'down';
    const v = horizontal ? input.pad.lx : input.pad.ly, dir = Math.abs(v) > .55 ? Math.sign(v) : 0;
    const old = horizontal ? this.navX : this.navY;
    if (horizontal) this.navX = dir; else this.navY = dir;
    return Number(key(plus)) - Number(key(minus)) || (dir !== old ? dir : 0);
  }
  activate(label) {
    Audio.sfx('confirm');
    if (this.menu === 'chapters') {
      const choice = ROOMS.slice(this.chapterPage * 6, this.chapterPage * 6 + 6).find(r => r.name === label);
      if (choice) { this.startPractice(choice.id); return; }
    }
    switch (label) {
      case 'Chapter select':
        if (this.mode === 'end') this.toTitle();
        if (this.practiceId) this.returnToSelect(); else { this.lastSplit = null; this.openMenu('chapters'); }
        break;
      case 'Previous page': case 'Next page': this.turnPage(label === 'Next page' ? 1 : -1); break;
      case 'Speedrun timer': this.timerOn = !this.timerOn; writeStore('qed-timer', this.timerOn); break;
      case 'Leave annex': this.openMenu(null); this.changeRoom(roomIndex(this.room.annex), 'return'); break;
      case 'Continue': this.start(false); break;
      case 'New Game': if (this.saved) this.openMenu('overwrite'); else this.start(true);
        break;
      case 'Start new game': this.start(true); break;
      case 'Keep current save': this.openMenu(null); break;
      case 'Options': this.openMenu('options'); break;
      case 'Credits': this.openMenu('credits'); break;
      case 'Controls': this.openMenu('controls'); break;
      case 'Story so far': this.openMenu('story'); break;
      case 'Resume': this.openMenu(null); break;
      case 'Restart room': this.restart(); break;
      case 'Return to title': case 'Quit to title': this.toTitle(); break;
      case 'Back': this.back(); break;
    }
  }
  turnPage(delta) {
    const pages = Math.ceil(ROOMS.length / 6);
    this.chapterPage = (this.chapterPage + delta + pages) % pages; this.selected = 0; this.lastSplit = null;
  }
  back() {
    if (this.menu === 'controls') this.openMenu(this.mode === 'play' ? 'pause' : 'options', this.mode === 'play' ? 6 : 3);
    else if (this.menu === 'story') this.openMenu('pause', 1);
    else this.openMenu(null);
  }
  setVolume(label, v, preview = false) {
    const channel = label === 'Music volume' ? 'music' : 'sfx';
    const value = Math.round(clamp(v, 0, 1) * 100) / 100;
    if (value === Audio.vol[channel]) return;
    Audio.vol[channel] = value; Audio.applyVol(); writeStore('qed-vol', Audio.vol);
    if (preview) Audio.sfx('select');
  }
  tickMenu() {
    const m = input.mouse;
    if (!this.awake) {
      if (input.any || input.pad.startp) {
        this.awake = true;
        Audio.unlock();
        Audio.sfx('pin');
      }
      return;
    }
    if (this.menu && (btn.pauseP() || input.pad.bp)) {
      Audio.sfx('select');
      this.back();
      return;
    }
    const entries = this.menuEntries(), rect = this.menuRect();
    const dir = this.nav('y'), side = this.nav('x');
    if (this.menu === 'chapters' && side) { this.turnPage(side); Audio.sfx('select'); return; }
    if (dir) {
      this.selected = (this.selected + dir + entries.length) % entries.length;
      Audio.sfx('select');
    }
    const row = Math.floor((m.y - rect.y) / rect.h);
    const over = m.x >= rect.x && m.x < rect.x + rect.w && row >= 0 && row < entries.length;
    if (over && (m.moved || m.pressed) && row !== this.selected) {
      this.selected = row;
      Audio.sfx('select');
    }
    const label = entries[this.selected], slider = label === 'Music volume' || label === 'SFX volume';
    if (slider && side) this.setVolume(label, Audio.vol[label === 'Music volume' ? 'music' : 'sfx'] + side * .05, true);
    if (slider && over && m.pressed) this.slider = label;
    if (this.slider) {
      this.setVolume(this.slider, (m.x - (rect.x + 122)) / 76, m.pressed);
      if (!m.down) this.slider = null;
    } else if (confirmKey() || (over && m.pressed)) this.activate(label);
  }
  restart(atCheckpoint = false) {
    if (this.inIntro) {
      this.start(true); return;
    }
    if (!atCheckpoint && this.practiceId && this.room.id === this.practiceId) {
      this.startPractice(this.practiceId); return;
    }
    if (!atCheckpoint) { this.data.checkpoint = null; this.data.snapCheck = null; }
    this.openMenu(null); this.load(this.data.room, { retry: true });
    Audio.sfx('respawn'); this.burst(this.player.x, this.player.y - 7, P.cyan, 14);
  }
  tickModal() {
    const m = this.modals[0]; if (!m) return;
    m.age++;
    const pointer = input.mouse.pressed, accept = confirmKey() || pointer;
    if (m.type === 'grant') {
      if (m.age > 10 && accept) {
        this.modals.shift(); Audio.sfx('confirm'); m.resolve();
      }
      return;
    }
    const prev = m.chars, finished = prev >= m.text.length;
    m.chars = Math.min(m.text.length, prev + (confirmHeld() ? 4.5 : 1.5));
    if (!finished && Math.floor(prev / 4) !== Math.floor(m.chars / 4) && /\S/.test(m.text[Math.max(0, Math.floor(m.chars) - 1)] || ' ')) {
      const synthetic = m.who === 'axiom' || m.who === 'fifth';
      Audio.sfx(synthetic ? 'axiomBlip' : 'blip', VOICE[m.who] || 1);
    }
    if (m.age <= 1) return;
    if (!finished) {
      if (accept) m.chars = m.text.length; return;
    }
    if (m.type === 'ask') {
      const change = this.nav('y') || this.nav('x'), n = m.options.length;
      if (change) {
        m.selected = (m.selected + change + n) % n; Audio.sfx('select');
      }
      const index = Math.floor((input.mouse.y - (H - 10 - n * 15)) / 15);
      const over = input.mouse.x >= 68 && input.mouse.x <= W - 13 && index >= 0 && index < n;
      if (over && (input.mouse.moved || pointer)) m.selected = index;
      if (!confirmKey() && !(pointer && over)) return;
    } else if (!accept) return;
    this.modals.shift();
    Audio.sfx('select');
    m.resolve(m.type === 'ask' ? m.selected : undefined);
  }
  step() {
    if (key('debug')) this.debug = !this.debug;
    if (key('mute')) {
      Audio.muted = !Audio.muted; Audio.applyVol();
    }
    if (this.mode === 'play' && this.debug && (key('dbgnext') || key('dbgprev'))) {
      this.inIntro = false; this.ending = false;
      this.load(clamp(this.data.room + (key('dbgnext') ? 1 : -1), 0, ROOMS.length - 1), { debug: true });
      return;
    }
    if (this.mode !== 'play' || this.menu) {
      if (this.mode !== 'play') {
        this.clock++; this.presentation();
      }
      this.tickMenu(); return;
    }
    if (btn.pauseP()) {
      this.openMenu('pause'); Audio.sfx('select'); return;
    }
    if (this.inIntro && this.seenIntro && key('skip')) {
      this.finishIntro(); return;
    }
    if (!this.inIntro && !this.scene && !this.transition && key('restart')) {
      this.restart(true);
      return;
    }
    if (key('hint') && !this.scene && !this.modals.length) {
      this.clue = fieldHint(this.room, this.player, this.boss); this.clueTime = this.clueTime ? 0 : 420;
      Audio.sfx('pin');
    }
    // Clicking AXIOM's notice dismisses it, and that click does nothing else.
    const tb = this.toastBox, mouse = input.mouse;
    if (tb && mouse.pressed && mouse.x >= tb.x && mouse.x <= tb.x + tb.w && mouse.y >= tb.y && mouse.y <= tb.y + tb.h) {
      this.dismissToast(); mouse.pressed = false; mouse.pressX = mouse.pressY = null;
    }
    if (this.handoff) this.stepHandoff();
    this.clock++; if (!this.film && !this.handoff) this.data.time += 1 / 60;
    if (!this.inIntro && !this.scene && !this.modals.length && !this.transition && !this.locks.size) this.data.roomTicks++;
    if (++this.saveTicks >= 120) {
      this.saveTicks = 0; this.save();
    }
    this.presentation();
    if (this.film && !this.film.done && !this.modals.length)
      this.film.step({ advance: confirmKey() || input.mouse.pressed, skip: input.down.has('skip') || input.pad.b });
    const blocked = this.modals.length > 0;
    if (blocked) this.tickModal();
    if (this.fader) {
      this.fade = approach(this.fade, this.fader.target, 1 / 18);
      if (this.fade === this.fader.target) {
        this.fader.done = true; this.fader = null;
      }
    }
    for (let i = this.waiters.length - 1; i >= 0; i--) {
      const w = this.waiters[i];
      try {
        if (!w.test()) continue; w.resolve();
      } catch (error) { w.reject(error); }
      this.waiters.splice(i, 1);
    }
    if (blocked || this.film || this.scene || this.inIntro || this.transition) return;
    if (this.podFrames > 0) {
      this.effects(1);
      if (--this.podFrames === 0) {
        this.player.squash = 2; this.dust(this.player.x, this.player.y, 8);
        this.shake(1.8); Audio.sfx('land'); this.enterRoom();
      }
      return;
    }
    if (this.freeze > 0) {
      if (!this.player.dead && (btn.jumpP() || key('up'))) this.player.buffer = 6;
      this.freeze--; return;
    }
    const p = this.player;
    if (p.dead > 0) {
      this.effects(1); if (--p.dead <= 0) this.load(this.data.room, { respawn: true }); return;
    }
    this.pointer(); this.ambient();
    if (this.freeze > 0 || this.modals.length) return;
    const dt = this.drag ? .2 : 1;
    this.worldTime += dt; this.updateDoors(dt); this.movePoints(dt);
    for (const car of this.room.cars) moveCar(car, this.player, dt, (c, index) => this.dockCar(c,index));
    this.movePlayer(dt); this.updatePaper(dt); this.updateEuclid(dt); this.updateEnemies(dt);
    this.beamCount = 0;
    this.castEmitters();
    this.updateBoss(dt);
    if (this.clock % 7 === 0) {
      for (let i = 0; i < this.beamCount; i++) {
        const beam = this.beams[i];
        this.burst(beam.bx, beam.by, beam.reflect ? P.goldL : P.redL, 1, .8);
      }
    }
    this.updateOrbs(dt); this.updateHell(dt);
    if (!p.dead) {
      this.updateChase(dt); this.touchRoom();
    }
    if (this.room.cameras.length && this.clock % 173 === 0) {
      const camera = this.room.cameras[Math.floor(this.clock / 173) % this.room.cameras.length];
      if (Math.abs(camera.x - p.x) < 130) {
        this.burst(camera.x, camera.y + 2, P.goldL, 3, .8, .09);
        if (Math.abs(camera.x - p.x) < 70) Audio.sfx('spark');
      }
    }
    this.effects(dt); this.followCamera(dt);
    const active = btn.left() || btn.right() || btn.jump() || input.pressed.size || input.mouse.down || input.mouse.moved;
    if (active || this.drag || Math.abs(p.x - p.px) > .1 || Math.abs(p.y - p.py) > .1 || this.locks.size) this.idle = 0;
    else if (++this.idle >= 1200) {
      this.event('ev_idle'); this.idle = 0;
    }
  }
  // AXIOM keeps poking at the building while you work: lights brown out and a
  // glitch sweeps the room. Cosmetic only.
  ambient() {
    const a = this.amb ??= { next: 900 + Math.random() * 900, kind: null, t: 0 };
    if (a.kind) { if (++a.t > 150) a.kind = null; return; }
    if (this.room.boss || this.chase?.active || this.modals.length) return;
    if (--a.next > 0) return;
    a.next = 1500 + Math.random() * 1500; a.t = 0;
    a.kind = Math.random() < .5 ? 'dim' : 'sweep';
    if (a.kind === 'dim') Audio.sfx('slowIn');
    if (a.kind === 'sweep') { Audio.sfx('rumble'); this.shake(1.5); this.glitch(10); }
  }
  presentation() {
    if (this.clueTime > 0) this.clueTime--;
    if (this.flashTime > 0) this.flashTime--; if (this.glitchTime > 0) this.glitchTime--;
    if (!this.modals.length && this.cardTime > 0 && !this.scene && !this.inIntro) this.cardTime--;
    if (this.hintTime > 0 && --this.hintTime === 0) this.hint = '';
    for (let i = this.stamps.length - 1; i >= 0; i--) {
      const stamp = this.stamps[i]; stamp.age++;
      if (stamp.age === 6) { Audio.sfx('stamp'); this.shake(stamp.big ? 7 : 3); }
      if (stamp.age >= stamp.life) this.stamps.splice(i, 1);
    }
    const toast = this.toasts[0], bark = this.barks[0];
    if (toast && (toast.out || !this.modals.length) && ++toast.age >= toast.life) {
      this.toasts.shift();
      if (this.toasts.length) {
        Audio.sfx('toast');
        if (this.toasts[0].kind === 'axiom') this.glitch(7);
      }
    }
    if (bark?.talk && !this.modals.length && bark.age > 10 && input.pressed.has('confirm')) bark.age = Math.max(bark.age, bark.life - 12);
    if (bark && !this.modals.length && !this.drag && !this.clueTime && ++bark.age >= bark.life) this.barks.shift();
    const c = this.camera; c.shake *= .87;
    c.dx = c.shake > .18 ? rnd(-c.shake, c.shake) : 0; c.dy = c.shake > .18 ? rnd(-c.shake, c.shake) : 0;
  }
  effects(dt) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i]; p.life -= dt;
      if (p.life <= 0) {
        this.particles.splice(i, 1); continue;
      }
      p.x += p.vx * dt; p.y += p.vy * dt; p.vy += p.g * dt;
    }
    for (let i = this.debris.length - 1; i >= 0; i--) {
      const d = this.debris[i];
      d.life -= dt;
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      d.vy += .095 * dt;
      d.angle += d.spin * dt;
      if (d.life <= 0) this.debris.splice(i, 1);
    }
    for (let i = this.echoes.length - 1; i >= 0; i--) if ((this.echoes[i].life -= dt) <= 0) this.echoes.splice(i, 1);
    for (let i = this.pops.length - 1; i >= 0; i--) {
      const p = this.pops[i];
      p.y -= dt * .22;
      if ((p.life -= dt) <= 0) this.pops.splice(i, 1);
    }
  }
  followCamera(dt, snap = false) {
    const c = this.camera, p = this.player, r = this.room;
    c.look = lerp(c.look, p.face * (Math.abs(p.vx) > 1 ? 36 : 12), snap ? 1 : 1 - Math.pow(.968, dt));
    const x = clamp(p.x - W * .46 + c.look, 0, Math.max(0, r.pixelsW - W));
    const y = clamp(p.y - H * .60 + clamp(p.vy * 3, -12, 14), 0, Math.max(0, r.pixelsH - H));
    c.x = lerp(c.x, x, snap ? 1 : 1 - Math.pow(.90, dt)); c.y = lerp(c.y, y, snap ? 1 : 1 - Math.pow(.87, dt));
  }
  updateEuclid(dt) {
    const e = this.euclid, p = this.player;
    const tx = e.target?.x ?? p.x - 19 * p.face, ty = (e.target?.y ?? p.y - 16) + Math.sin(this.worldTime * .055) * 2;
    e.vx = (e.vx + (tx - e.x) * .025 * dt) * Math.pow(.79, dt);
    e.vy = (e.vy + (ty - e.y) * .035 * dt) * Math.pow(.78, dt);
    e.x += e.vx * dt; e.y += e.vy * dt;
  }

  // Straightedge, moving constructions, ink and bisection ------------------------
  nearestPoint(x, y, reach, except = null) {
    let result = null, best = reach * reach;
    for (const p of this.room.points) {
      if (p === except) continue;
      const d = (p.x - x) ** 2 + (p.y - y) ** 2; if (d <= best) {
        result = p; best = d;
      }
    }
    return result;
  }
  nearestLine(x, y, reach = 8) {
    let result = null, best = reach;
    for (const l of this.lines) {
      const d = distToSeg(x, y, l.ax, l.ay, l.bx, l.by);
      if (d <= best) {
        result = l;
        best = d;
      }
    }
    return result;
  }
  invalidLine(a, x, y) {
    const dx = x - a.x, dy = y - a.y, length = Math.hypot(dx, dy);
    if (length > RULER + EPS) return 'OUT OF REACH';
    if (length < EPS) return 'CHOOSE TWO POINTS';
    for (const col of this.room.circuit?.seams || []) {
      const seam = cellCentre(col);
      if ((a.x - seam) * (x - seam) < 0) return 'INSULATING GLASS';
    }
    if (gridRay(this.room, a.x, a.y, dx / length, dy / length, length, this.ray).t < length - EPS) return 'OBSTRUCTED';
    return '';
  }
  plateError(a, b) {
    const plate = a.plate;
    if (!plate || plate.lit || plate !== b.plate) return '';
    const edge = plate.edges.find(e => e === a.id + b.id || e === b.id + a.id);
    if (!edge) return 'FOLLOW THE DOTS';
    if (plate.trail.includes(edge)) return 'ALREADY TRACED';
    if (!edge.includes(plate.tip)) return 'FROM ' + this.room.pin[plate.tip].label;
    return '';
  }
  traceEdge(a, b) {
    const plate = a.plate;
    if (!plate || plate.lit || plate !== b.plate) return;
    const edge = plate.edges.find(e => e === a.id + b.id || e === b.id + a.id);
    plate.trail.push(edge); plate.tip = edge.replace(plate.tip,'');
    this.data.flags[plate.saveKey] = plate.trail.slice();
    if (plate.trail.length === plate.edges.length) this.mark(plate);
    else {
      const tip = this.room.pin[plate.tip], stuck = !plate.edges.some(e => e.includes(plate.tip) && !plate.trail.includes(e));
      this.pop(tip.x,tip.y-12,stuck ? 'Q · UNDO' : plate.trail.length+'/'+plate.edges.length,stuck ? P.orange : P.tealL);
      Audio.sfx('contact'); this.save();
    }
  }
  undoTrace() {
    const plate = this.room.plates.find(p => !p.lit && p.trail.length);
    if (!plate) return false;
    plate.tip = plate.trail.pop().replace(plate.tip,'');
    this.data.flags[plate.saveKey] = plate.trail.slice(); this.save();
    const tip = this.room.pin[plate.tip]; this.pop(tip.x,tip.y-12,'UNDONE',P.cyan); return true;
  }
  cancelDrag() {
    if (this.drag) {
      this.drag = null; this.updateMuffle();
    }
  }
  pointer() {
    const m = input.mouse, c = this.camera, ox = Math.round(c.x + c.dx), oy = Math.round(c.y + c.dy);
    const x = m.x + ox, y = m.y + oy;
    const finger = m.touch ? 1.4 : 1;
    this.hoverPoint = this.nearestPoint(x, y, 14 * finger);
    this.hoverLine = this.data.abilities.extend ? this.nearestLine(x, y, 8 * finger) : null;
    if (this.locks.size || this.autoWalk || !this.data.abilities.line) {
      this.cancelDrag();
      return;
    }
    if (key('clear') && (this.undoTrace() || this.lines.length)) {
      this.clearLines(true);
      this.event('ev_firstClear');
    }
    const tapLine = m.touch && m.pressed && !this.hoverPoint;
    if (!this.drag && (m.rpressed || key('extend') || tapLine) && this.hoverLine) this.extendLine(this.hoverLine);
    if (!this.drag && m.pressed) {
      const a = this.nearestPoint((m.pressX ?? m.x) + ox, (m.pressY ?? m.y) + oy, 14 * finger);
      if (a) {
        this.drag = { a, x, y, snap: null, error: '' };
        Audio.sfx('drawStart');
        Audio.sfx('slowIn');
        this.burst(a.x, a.y, P.gold, 6, .8); this.updateMuffle();
      }
    }
    const d = this.drag; if (!d) return;
    const snap = this.nearestPoint(x, y, 16 * finger, d.a);
    if (snap && snap !== d.snap) Audio.sfx('pin');
    d.snap = snap;
    d.x = snap?.x ?? x;
    d.y = snap?.y ?? y;
    d.error = (d.x === d.a.x && d.y === d.a.y) ? '' : this.invalidLine(d.a, d.x, d.y);
    if (snap && !d.error) d.error = this.plateError(d.a, snap);
    // A rubbing can be signed in one drag. A deliberate pass through the centre
    // prints the edge and moves the nib; ordinary strokes still commit on release.
    const plate = d.a.plate;
    if (m.down && !m.released && snap && plate && !plate.lit && snap.plate === plate &&
        !d.error && Math.hypot(x-snap.x,y-snap.y) <= 6) {
      this.drawLine(d.a,snap); d.traced = true;
      if (plate.lit) this.cancelDrag();
      else { d.a = this.room.pin[plate.tip]; d.x = d.a.x; d.y = d.a.y; d.snap = null; }
      return;
    }
    if (m.released || !m.down) {
      this.cancelDrag(); Audio.sfx('slowOut');
      if (d.traced && !snap && Math.hypot(x-d.a.x,y-d.a.y) <= 16) return;
      if (snap && !d.error) this.drawLine(d.a, snap);
      else {
        Audio.sfx('drawFail');
        this.burst(d.x, d.y, P.red, 6);
        this.pop(d.x, d.y - 7, d.error || 'NO POINT', P.redL);
        if (!hasScript('ev_drawFail') && !this.data.flags['event:ev_drawFail']) this.bark('euclid', 'Two points. Within one ruler, please.');
        this.event('ev_drawFail');
      }
    }
  }
  geometry(l) {
    const a = l.a, b = l.b; l.ax = a.x; l.ay = a.y; l.bx = b.x; l.by = b.y;
    const dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy);
    if (l.extended && len > EPS) {
      const r = this.room;
      gridRay(r, a.x, a.y, -dx / len, -dy / len, Infinity, this.ray);
      l.ax = this.ray.x;
      l.ay = this.ray.y;
      gridRay(r, b.x, b.y, dx / len, dy / len, Infinity, this.ray);
      l.bx = this.ray.x;
      l.by = this.ray.y;
    }
    l.slope = Math.abs(dx) > EPS ? dy / dx : Infinity; l.geometry = this.room.geometry;
  }
  drawLine(a, b) {
    if (this.invalidLine(a, b.x, b.y) || this.plateError(a,b)) return false;
    let l = this.lines.find(l => (l.a === a && l.b === b) || (l.a === b && l.b === a));
    if (l) this.lines.splice(this.lines.indexOf(l), 1);
    else {
      if (this.lines.length >= this.room.ink) this.removeLine(this.lines[0]);
      l = { a, b };
    }
    l.extended = false; l.age = 0; l.fuse = null;
    this.geometry(l); this.lines.push(l); this.data.inkUsed++; this.traceEdge(a,b);
    Audio.sfx('draw', .8 + .6 * Math.hypot(b.x - a.x, b.y - a.y) / RULER);
    this.shake(1.3);
    this.burst(a.x, a.y, P.gold, 9);
    this.burst(b.x, b.y, P.gold, 9);
    for (let i = 1; i < 8; i++) this.burst(lerp(a.x,b.x,i/8), lerp(a.y,b.y,i/8), P.goldL, 1, .8, .02);
    this.slice(l);
    if (!this.data.flags['event:ev_firstDraw'] && !this.running.has('event:ev_firstDraw')) {
      this.stamp(); this.event('ev_firstDraw');
    }
    return true;
  }
  removeLine(l, shatter = false) {
    const i = this.lines.indexOf(l); if (i < 0) return;
    this.lines.splice(i, 1); if (this.player.ride === l) this.player.ride = null;
    if (this.player.dropRide === l) this.player.dropRide = null;
    this.echoes.push({ ax: l.ax, ay: l.ay, bx: l.bx, by: l.by, life: 18, shatter });
    const n = shatter ? 19 : 6;
    for (let j = 0; j < n; j++) {
      const u = j / (n - 1);
      this.burst(lerp(l.ax, l.bx, u), lerp(l.ay, l.by, u), shatter ? P.redL : P.gold, 1, shatter ? 2 : 1);
    }
  }
  clearLines(sound, shatter = false) {
    while (this.lines.length) this.removeLine(this.lines[0], shatter);
    if (sound) Audio.sfx('unline');
  }
  extendLine(l) {
    if (!this.data.abilities.extend) return;
    if (l.extended) {
      Audio.sfx('pin'); return;
    }
    l.extended = true;
    l.age = 0;
    this.geometry(l);
    Audio.sfx('extend');
    this.shake(3);
    this.flash(P.gold, 5);
    for (const [p, x, y] of [[l.a, l.ax, l.ay], [l.b, l.bx, l.by]]) {
      const dx = x - p.x, dy = y - p.y, len = Math.hypot(dx, dy);
      if (len < EPS) continue;
      for (let i = 0; i < 18; i++) {
        const speed = rnd(3.5, 10), u = i / 36, life = Math.min(45, len * (1 - u) / speed);
        this.particles.push({
          x: p.x + dx * u, y: p.y + dy * u, vx: dx * speed / len, vy: dy * speed / len,
          life, max: Math.max(1, life), g: 0, size: 2, color: i % 3 ? P.goldL : P.white
        });
      }
    }
    this.slice(l); this.event('ev_firstExtend');
  }
  movePoints(dt) {
    for (const p of this.room.points) {
      p.prevX = p.x; p.prevY = p.y;
      if (p.path) {
        const u = (1 - Math.cos(TAU * this.worldTime / p.path.period)) * .5;
        p.x = lerp(p.ox, cellCentre(p.path.to[0]), u);
        p.y = lerp(p.oy, cellCentre(p.path.to[1]), u);
      }
    }
    for (const l of this.lines) {
      l.age += dt; l.oldAx = l.ax; l.oldAy = l.ay; l.oldBx = l.bx; l.oldBy = l.by;
      if (l.a.path || l.b.path || l.geometry !== this.room.geometry) this.geometry(l);
    }
  }
  dockCar(car, index) {
    this.data.flags[car.memory] = car.furthest;
    const at = car.flags[index];
    const flag = at && this.room.checkpoints.find(k => k.tx === at[0] && k.ty === at[1]);
    if (flag) this.fileCheckpoint(flag);
    if (index === car.stops.length - 1) this.mark(car);
    else {
      Audio.sfx('contact');
    }
    this.save();
  }
  // Room state at the last safe point: the puzzle flags for this room, which
  // enemies are down and the boss's cores. Dying puts the room back to it.
  snapshot() {
    const r = this.room, flags = {};
    for (const [k, v] of Object.entries(this.data.flags)) if (roomFlag(k, r.id)) flags[k] = structuredClone(v);
    return { room: r.id, flags, bossHP: this.data.bossHP,
      dead: r.enemies.flatMap((e, i) => i < r.enemyCount && !e.alive ? [i] : []) };
  }
  revertRoom(id) {
    const snap = this.data.snapCheck?.room === id ? this.data.snapCheck : this.data.snapStart?.room === id ? this.data.snapStart : null;
    if (!snap) return null;
    for (const k of Object.keys(this.data.flags)) if (roomFlag(k, id)) delete this.data.flags[k];
    Object.assign(this.data.flags, structuredClone(snap.flags));
    this.data.bossHP = snap.bossHP;
    return snap;
  }
  // Lemmas are only yours once you reach a checkpoint or leave the room;
  // die before that and they go back where you found them.
  bankLemmas() {
    const ids = this.unbanked || []; this.unbanked = [];
    let wrote = false;
    for (const id of ids) if (!this.profile.lemmas.includes(id)) { this.profile.lemmas.push(id); wrote = true; }
    if (wrote) writeStore('qed-transcript', this.profile);
  }
  forgetLemmas() {
    const ids = this.unbanked || []; this.unbanked = [];
    if (!ids.length) return 0;
    this.data.lemmas = this.data.lemmas.filter(id => !ids.includes(id));
    return ids.length;
  }
  fileCheckpoint(k) {
    this.bankLemmas(); this.data.snapCheck = this.snapshot();
    if (this.checkpoint?.tx === k.tx && this.checkpoint?.ty === k.ty) return;
    this.data.checkpoint = this.checkpoint = { x: k.x, y: (k.ty+1)*TS, tx:k.tx, ty:k.ty };
    Audio.sfx('pin'); this.burst(k.x,k.y,P.cyan,18); this.pop(k.x,k.y-12,'FILED',P.cyan);
    this.save();
  }
  updatePaper(dt) {
    const r = this.room;
    if (r.wet) for (let i = this.lines.length - 1; i >= 0; i--) {
      const l = this.lines[i];
      if (l.fuse == null && this.player.ride === l) l.fuse = r.wet;
      if (l.fuse == null) continue;
      const before = l.fuse; l.fuse -= dt;
      if (before > 24 && l.fuse <= 24) Audio.sfx('fray');
      if (l.fuse <= 0) { this.removeLine(l); Audio.sfx('unline'); }
    }
    if (!r.circuit) return;
    const live = new Set(r.circuit.sources.map(id => r.pin[id]));
    const edges = this.lines.map(l => [l.a, l.b]);
    for (const contact of r.contacts) {
      const { a, b } = contact, closed = Math.hypot(a.x - b.x, a.y - b.y) < 10;
      if (closed) {
        edges.push([a,b]);
        if (!contact.closed) { this.burst(b.x,b.y,P.tealL,6,1); Audio.sfx('contact'); }
      }
      contact.closed = closed;
    }
    let previous;
    do {
      previous = live.size;
      for (const [a,b] of edges) {
        if (live.has(a)) live.add(b);
        if (live.has(b)) live.add(a);
      }
    } while (live.size !== previous);
    for (const p of r.points) p.powered = live.has(p);
    for (const l of this.lines) l.powered = live.has(l.a);
    for (const id of r.circuit.sinks) {
      const p = r.pin[id];
      if (p.lit) continue;
      p.charge = clamp(p.charge + (p.powered ? dt : -dt * 2), 0, 18);
      if (p.charge >= 18) this.mark(p);
    }
  }
  slice(l) {
    let kills = 0, lastX = 0, lastY = 0;
    for (const e of this.room.enemies) if (e.alive && segmentBox(l.ax, l.ay, l.bx, l.by, e.x - 6, e.y - 6, 12, 12) !== Infinity) {
      if (e.goalType === 'air' && this.player.grounded) {
        this.pop(e.x, e.y - 13, 'JUMP TO CUT', P.cyan); Audio.sfx('block'); continue;
      }
      this.killEnemy(e, 'slice', l); kills++; lastX = e.x; lastY = e.y;
    }
    if (kills) {
      Audio.sfx('slice'); this.freeze = Math.max(this.freeze, Math.min(9, 4 + kills)); this.shake(Math.min(7, 2.5 + kills));
      if (kills >= 3) this.pop(lastX, lastY - 19, 'COLLINEAR ×' + kills, P.gold);
      this.event('ev_firstSlice');
    }
    for (const sg of this.room.sigils) if (sg.alive && !sg.armour && distToSeg(sg.x, sg.y, l.ax, l.ay, l.bx, l.by) <= 10) this.killSigil(sg, 'BISECTED');
    for (const seal of this.room.seals) if (!seal.lit && distToSeg(seal.x, seal.y, l.ax, l.ay, l.bx, l.by) <= 5) this.mark(seal);
    const b = this.boss;
    if (b?.state === 'exposed' && distToSeg(b.x, b.y, l.ax, l.ay, l.bx, l.by) <= 9) this.hitBoss();
  }
  killEnemy(e, how, line) {
    if (!e.alive || (e.goalType === 'air' && how !== 'slice')) return;
    if (e.goalType) this.mark(e);
    e.alive = false; this.burst(e.x, e.y, P.redL, 12, 2.1);
    if (how === 'slice') {
      this.pop(e.x, e.y - 11, 'BISECTED'); this.splitSprite(e, line);
    } else if (how === 'laser') {
      this.burst(e.x, e.y, P.orange, 8); Audio.sfx('spark');
    }
  }
  splitSprite(e, l) {
    const [sprite, g] = mk(32, 32);
    g.translate(16 - e.x, 16 - e.y); this.drawEnemy(g, e);
    const len = Math.hypot(l.bx - l.ax, l.by - l.ay) || 1;
    const dx = (l.bx - l.ax) / len, dy = (l.by - l.ay) / len;
    const u = (e.x - l.ax) * dx + (e.y - l.ay) * dy;
    const x = 16 + l.ax + u * dx - e.x, y = 16 + l.ay + u * dy - e.y;
    for (const side of [-1, 1]) {
      const [half, c] = mk(32, 32), nx = -dy * side, ny = dx * side;
      c.beginPath(); c.moveTo(x - dx * 40, y - dy * 40); c.lineTo(x + dx * 40, y + dy * 40);
      c.lineTo(x + dx * 40 + nx * 50, y + dy * 40 + ny * 50);
      c.lineTo(x - dx * 40 + nx * 50, y - dy * 40 + ny * 50);
      c.closePath();
      c.clip();
      c.drawImage(sprite, 0, 0);
      this.debris.push({ sprite: half, x: e.x, y: e.y, vx: nx * 1.5 + side * .45, vy: ny * 1.5 - 1.3, angle: 0, spin: side * .065, life: 38 });
    }
  }
  drawEnemy(g, e) {
    if (e.type === 'e') {
      g.save(); g.translate(0, 6); drawWalker(g, e, this.worldTime); g.restore();
    } else if (e.type === 'z') drawTurret(g, e, this.worldTime);
    else drawFlyer(g, e, this.worldTime);
  }

  // Kinematic collisions. Horizontal and vertical sweeps preserve subpixel
  // positions; contact with a tile snaps exactly to its boundary.
  moveX(p, dx, canStep) {
    if (!dx) return;
    const r = this.room, nx = p.x + dx;
    if (!boxBlocked(r, nx, p.y)) {
      p.x = nx; return;
    }
    if (canStep) for (let step = 1; step <= 4; step++) {
      if (!boxBlocked(r, p.x, p.y - step) && !boxBlocked(r, nx, p.y - step)) {
        p.x = nx;
        p.y -= step;
        return;
      }
    }
    p.x = dx > 0 ? Math.floor((nx + HALF - EPS) / TS) * TS - HALF : (Math.floor((nx - HALF + EPS) / TS) + 1) * TS + HALF;
    p.vx = 0;
  }
  movePlayer(dt) {
    const p = this.player, r = this.room, ride = p.ride;
    let was = p.grounded;
    p.px = p.x;
    p.py = p.y;
    p.t += dt;
    p.squash *= Math.pow(.81, dt);
    p.material = Math.max(0, p.material - dt); p.grace = Math.max(0, p.grace - dt);
    if (ride && (ride.carrier || ride.a.path || ride.b.path)) {
      const a = ride.a, b = ride.b, prevDx = b.prevX - a.prevX;
      if (Math.abs(prevDx) > EPS) {
        const u = (p.x - a.prevX) / prevDx;
        const dx = lerp(a.x - a.prevX, b.x - b.prevX, u), dy = lerp(a.y - a.prevY, b.y - b.prevY, u);
        this.moveX(p, dx, false);
        if (!boxBlocked(r, p.x, p.y + dy)) p.y += dy;
        else p.ride = null;
      }
    }
    let dir = this.locks.size ? 0 : Number(btn.right()) - Number(btn.left());
    const walking = this.autoWalk;
    if (walking) {
      const diff = walking.x - p.x;
      if (Math.abs(diff) <= 2) {
        walking.done = true; this.autoWalk = null; dir = 0; p.vx = 0;
      }
      else dir = Math.sign(diff);
    }
    const control = !this.locks.size && !walking;
    const held = control && (btn.jump() || input.down.has('up'));
    const tapped = control && (btn.jumpP() || key('up'));
    p.dropTime = Math.max(0, (p.dropTime || 0) - dt);
    if (p.dropRide && !p.dropTime) {
      const line = p.dropRide, height = line.ay + (p.x-line.ax)*line.slope;
      if (p.y < height-1 || p.x < Math.min(line.ax,line.bx)-HALF || p.x > Math.max(line.ax,line.bx)+HALF) p.dropRide = null;
    }
    const under = Math.floor((p.y + EPS) / TS);
    const catwalk = cellAt(r,Math.floor(p.x / TS),under) === '=';
    const drop = tapped && btn.down() && was && (ride || catwalk);
    if (drop) {
      p.dropTime = 10; p.dropRide = ride; p.dropRow = ride ? -1 : under;
      p.ride = null; p.grounded = was = false; p.coyote = p.buffer = 0; p.vy = 1.2;
      this.dust(p.x,p.y,3);
    }
    if (was) p.coyote = 6;
    p.wallLock = Math.max(0, p.wallLock - dt);
    if (tapped && !drop) p.buffer = 6;
    const leftWall = boxBlocked(r, p.x - .65, p.y), rightWall = boxBlocked(r, p.x + .65, p.y);
    p.wall = rightWall ? 1 : leftWall ? -1 : 0;
    if (dir) {
      if (was && dir * p.vx < -.65) {
        this.dust(p.x, p.y, 5); Audio.sfx('step');
      }
      p.face = dir;
      p.vx = approach(p.vx, dir * 1.9, (was ? .32 : .2) * (p.wallLock ? .32 : 1) * dt);
    } else p.vx = approach(p.vx, 0, (was ? .35 : .05) * dt);
    let jumped = false;
    if (p.buffer > 0 && (was || p.coyote > 0 || p.wall)) {
      if (!was && p.coyote <= 0 && p.wall) {
        p.vx = -p.wall * 2.4; p.face = -p.wall; p.vy = -4.6; p.wallLock = 9;
        this.dust(p.x + p.wall * 4, p.y - 6, 7); Audio.sfx('walljump');
      } else {
        p.vy = -5; this.dust(p.x, p.y, 8); Audio.sfx('jump');
      }
      p.grounded = false; p.ride = null; p.coyote = p.buffer = 0; p.squash = -1.8; jumped = true;
    }
    this.moveX(p, p.vx * dt, p.grounded);
    let gravity = .26;
    if (p.vy < 0 && !held) gravity *= 2.2;
    else if (Math.abs(p.vy) < .6 && held && !p.grounded) gravity *= .6;
    p.vy = Math.min(5.2, p.vy + gravity * dt);
    const sliding = !was && dir && dir === p.wall && p.vy > 0;
    if (sliding) p.vy = Math.min(1.3, p.vy);
    const startY = p.y, targetY = p.y + p.vy * dt, impact = p.vy;
    p.grounded = false; p.ride = null;
    if (p.vy < 0) {
      if (boxBlocked(r, p.x, targetY)) {
        let corrected = false;
        for (let offset = 1; offset <= 4 && !corrected; offset++) for (const sign of [-1, 1]) {
          const nx = p.x + offset * sign;
          if (!boxBlocked(r, nx, p.y) && !boxBlocked(r, nx, targetY)) {
            p.x = nx;
            p.y = targetY;
            corrected = true;
            break;
          }
        }
        if (!corrected) {
          p.y = (Math.floor((targetY - HEIGHT + EPS) / TS) + 1) * TS + HEIGHT;
          p.vy = 0;
        }
      } else p.y = targetY;
    } else {
      let floor = Infinity, support = null;
      if (boxBlocked(r, p.x, targetY)) floor = Math.floor((targetY - EPS) / TS) * TS;
      const fromRow = Math.floor((startY - EPS) / TS), toRow = Math.floor((targetY + EPS) / TS);
      for (let ty = fromRow; ty <= toRow; ty++) for (let tx = Math.floor((p.x - HALF + EPS) / TS); tx <= Math.floor((p.x + HALF - EPS) / TS); tx++) {
        if (cellAt(r, tx, ty) === '=' && !(p.dropTime && p.dropRow === ty) && startY <= ty * TS + EPS) floor = Math.min(floor, ty * TS);
      }
      for (let i = 0; i < this.lines.length + r.cars.length; i++) {
        const l = i < this.lines.length ? this.lines[i] : r.cars[i - this.lines.length];
        if (p.dropRide === l) continue;
        if (Math.abs(l.slope) > 1.25 || p.x < Math.min(l.ax, l.bx) - EPS || p.x > Math.max(l.ax, l.bx) + EPS) continue;
        const y = l.ay + (p.x - l.ax) * l.slope;
        if (y > floor + EPS) continue;
        const oldDx = l.oldBx - l.oldAx;
        const previous = Math.abs(oldDx) > EPS ? l.oldAy + (p.px - l.oldAx) * (l.oldBy - l.oldAy) / oldDx : y;
        // Walking into the underside of a steep mirror is not a landing.
        // A grounded player needs a jump or the shallow step-up below.
        const cross = (!was || y >= startY - EPS) && p.py <= previous + EPS && targetY >= y - EPS;
        if (support === ride && support && Math.abs(floor - y) < EPS) continue;
        const follow = was && ride === l && Math.abs(startY - y) <= Math.abs(p.x - p.px) * 1.25 + 2;
        const step = was && !jumped && Math.abs(l.slope) < .6 && y <= startY && startY - y <= 9;
        if ((cross || follow || step) && !boxBlocked(r, p.x, y)) {
          floor = y; support = l;
        }
      }
      if (floor < Infinity) {
        p.y = floor; p.grounded = true; p.ride = support; p.vy = 0;
      }
      else p.y = targetY;
    }
    if (p.grounded && !was && impact > .65) {
      p.squash = Math.min(2.5, impact * .5);
      this.dust(p.x, p.y, Math.ceil(impact * 1.8));
      Audio.sfx('land');
      if (impact > 3.8) this.shake(impact * .45);
    }
    if (p.grounded && p.buffer > 0) {
      p.grounded = false; p.ride = null; p.vy = -5; p.squash = -1.8;
      p.buffer = p.coyote = 0; this.dust(p.x, p.y, 8); Audio.sfx('jump');
    }
    p.buffer = Math.max(0, p.buffer - dt);
    if (!was) p.coyote = Math.max(0, p.coyote - dt);
    if (p.grounded && Math.abs(p.vx) > .65) {
      p.step += Math.abs(p.x - p.px);
      if (p.step > 17) {
        p.step = 0;
        Audio.sfx('step');
        this.dust(p.x - 2 * p.face, p.y, 2);
      }
    }
    p.anim = p.grounded ? (Math.abs(p.vx) > .3 ? 'run' : 'idle') : p.vy < 0 ? 'jump' : sliding ? 'wall' : 'fall';
    p.drawing = !!this.drag; p.blink = p.t % 174 > 167;
  }
  updateDoors(dt) {
    const p = this.player, r = this.room;
    for (const d of r.autoDoors) {
      const near = Math.abs(p.x - d.x) <= TS * 2 && Math.abs(p.y - HEIGHT / 2 - d.y) <= TS * 2;
      if (near !== !!d.near) {
        if (!d.near && near && !r.autoDoors.some(other => other !== d && other.near)) Audio.sfx('door');
        d.near = near;
      }
      const before = d.open >= .85; d.open = approach(d.open, near ? 1 : 0, .12 * dt);
      if (before !== (d.open >= .85)) r.geometry++;
    }
  }
  touchRoom() {
    const p = this.player, r = this.room;
    if (p.dead || this.transition) return;
    if (p.y - HEIGHT > r.pixelsH) {
      this.die(); return;
    }
    const left = p.x - HALF, top = p.y - HEIGHT;
    for (let y = Math.floor(top / TS); y <= Math.floor((p.y - EPS) / TS); y++) {
      for (let x = Math.floor(left / TS); x <= Math.floor((p.x + HALF - EPS) / TS); x++) {
        const c = cellAt(r, x, y);
        if ((c === '^' || c === 'v') && overlaps(left, top, 8, HEIGHT, x * TS + 1, y * TS + (c === '^' ? 8 : 0), 14, 8)) {
          this.die();
          return;
        }
      }
    }
    for (const k of r.checkpoints)
      if (overlaps(left,top,8,HEIGHT,k.tx*TS,k.ty*TS,TS,TS)) this.fileCheckpoint(k);
    for (const item of r.items) if (!item.taken && overlaps(left, top, 8, HEIGHT, item.x - 7, item.y - 8, 14, 16)) {
      item.taken = true;
      this.data.lemmas.push(item.id); (this.unbanked ||= []).push(item.id);
      this.burst(item.x, item.y, P.gold, 21, 2.4);
      this.pop(item.x, item.y - 11, 'LEMMA'); Audio.sfx('lemma'); this.shake(1.8);
      const texts = LEMMAS || [];
      this.toast(PAGE_NOTES[item.id] || texts[item.index % texts.length] || 'A small result, duly collected.', 'lemma');
      this.event('ev_firstLemma'); this.save();
    }
    for (const t of r.triggers) {
      const id = 'trigger:' + r.id + ':' + t.s, active = overlaps(left, top, 8, HEIGHT, t.x * TS, t.y * TS, t.w * TS, t.h * TS);
      const entered = active && !r.triggerState.get(t); r.triggerState.set(t, active);
      if (!entered) continue;
      if (t.once && this.data.flags[id]) {
        if (t.s === 't_epilogue') {
          if (this.data.flags.chapterComplete) this.end();
          else this.finishChapter();
        }
        continue;
      }
      this.run(t.s, async () => {
        if (t.s === 't_post1_grant') {
          await this.grant('line');
          if (!hasScript(t.s) && this.room.id === 'post1' && !this.lines.length) this.hint = 'Draw Α to Γ, then Γ to Β.';
        }
        if (t.s === 't_fifth_talk') await this.grant('extend');
        if (t.s === 't_epilogue' && this.mode === 'play') this.finishChapter();
      }, t.once ? id : null);
    }
    this.atLockedExit = ((!r.solved && r.goals.length) || this.sigilsLeft()) && r.exits.some(e => Math.abs(e.x-p.x)<25 && Math.abs(e.y-p.y+7)<24);
    this.nearHatch = r.hatches.find(h => Math.abs(p.x - h.x) < 20 && Math.abs(p.y - 7 - h.y) < 18);
    const padDown = input.pad.ly > .65;
    if (this.nearHatch && !btn.jump() && (key('down') || (padDown && !this.hatchPadHeld))) {
      this.changeRoom(roomIndex(r.annexDoor), 'enter'); return;
    }
    this.hatchPadHeld = padDown;
    if (!r.boss && (!r.goals.length || r.solved) && !this.sigilsLeft() && !this.modals.length && !this.locks.size) {
      for (const e of r.exits) if (overlaps(left, top, 8, HEIGHT, e.tx * TS, e.ty * TS, TS, TS)) {
        this.changeRoom(this.data.room + 1);
        break;
      }
    }
  }
  die() {
    const p = this.player;
    if (p.dead || this.transition || this.mode !== 'play' || this.boss?.hp === 0) return;
    p.dead = 7;
    this.cancelDrag();
    this.freeze = 2;
    this.shake(5);
    this.flash(P.tealL, 7);
    Audio.sfx('die');
    this.burst(p.x, p.y - 7, P.teal, 28, 3);
    this.burst(p.x, p.y - 9, P.tealL, 12, 2.1);
    this.burst(p.x, p.y - 8, P.orange, 8, 2);
    this.data.deaths++;
    this.save();
  }

  // Counterexamples, turrets, and swept projectile collision ---------------------
  updateEnemies(dt) {
    const p = this.player, r = this.room;
    for (const e of r.enemies) {
      if (!e.alive) continue;
      const oldY = e.y;
      if (e.type === 'e') {
        const feet = e.y + 6, onGround = boxBlocked(r, e.x, feet + .2, 6, 12) || cellAt(r, Math.floor(e.x / TS), Math.floor((feet + .2) / TS)) === '=';
        if (!onGround) {
          e.vy = Math.min(5.2, e.vy + .26 * dt); const y = feet + e.vy * dt, ty = Math.floor(y / TS);
          if (boxBlocked(r, e.x, y, 6, 12) || (feet <= ty * TS && cellAt(r, Math.floor(e.x / TS), ty) === '=')) {
            e.y = ty * TS - 6;
            e.vy = 0;
          }
          else e.y = y - 6;
        } else {
          e.vy = 0;
          const x = e.x + e.face * .5 * dt, tx = Math.floor((x + e.face * 6) / TS), ty = Math.floor((feet + 1) / TS);
          if (Math.abs(x - e.homeX) > 3.5 * TS || boxBlocked(r, x, feet, 6, 12) || (!solid(r, tx, ty) && cellAt(r, tx, ty) !== '=')) e.face *= -1;
          else e.x = x;
        }
        e.alert = Math.abs(p.x - e.x) < 45;
      } else if (e.type === 'z') {
        const dx = p.x - e.x, dy = p.y - 7 - e.y; e.aim = Math.atan2(dy, dx);
        if (dx * dx + dy * dy <= 220 * 220 && !p.dead) {
          const prev = e.reload; e.reload -= dt;
          if (prev >= 36 && e.reload < 36) Audio.sfx('charge');
          // Quantised light radii keep the procedural glow atlas bounded.
          e.charge = Math.round(14 * clamp(1 - e.reload / 36, 0, 1)) / 14;
          if (e.reload <= 0) {
            this.fireOrb(e.x, e.y, e.aim); e.reload = 102; e.charge = 0;
          }
        } else {
          e.reload = Math.max(36, e.reload); e.charge = 0;
        }
      } else {
        e.phase += dt; if (e.type === 'f' || e.type === 'a') e.y = e.homeY + Math.sin(e.phase * .045) * 18;
        else e.x = e.homeX + Math.sin(e.phase * .028) * 40;
        e.look = clamp((p.x - e.x) / 32, -1, 1);
      }
      if (!p.dead && !p.grace && overlaps(p.x - HALF, p.y - HEIGHT, 8, HEIGHT, e.x - 6, e.y - 6, 12, 12)) {
        if (e.type !== 'z' && e.type !== 'a' && p.vy >= 0 && p.py <= oldY - 6 + 2) {
          this.killEnemy(e, 'stomp');
          p.y = e.y - 6;
          p.vy = -4.2;
          p.ride = null;
          p.grounded = false;
          p.coyote = 0;
          Audio.sfx('stomp');
          this.shake(2);
          this.freeze = Math.max(2, this.freeze);
          this.event('ev_firstStomp');
        } else this.die();
      }
    }
  }
  // Sigils, bullets and chalk circles (see hell.js) ------------------------------
  sigilsLeft() { return this.room.purge && !this.hellOff ? this.room.sigils.filter(s => s.alive && !s.armour).length : 0; }
  inSafe(x, y, pad = 0) {
    for (const c of this.room.safe) if (Math.hypot(x - c.x, y - c.y + 10) < SAFE_R + pad) return c;
    return null;
  }
  shoot(x, y, angle, speed, kind) {
    if (this.shots.length >= SHOT_CAP || this.inSafe(x, y)) return;
    this.shots.push({ x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, kind, age: 0 });
  }
  killSigil(s, word) {
    if (!s.alive) return;
    s.alive = false; this.data.flags['sigil:' + this.room.id + ':' + s.i] = true;
    this.burst(s.x, s.y, P.redL, 22, 2.6); this.burst(s.x, s.y, P.goldL, 12, 1.8);
    this.pop(s.x, s.y - 12, word, P.goldL); Audio.sfx('slice'); this.shake(4);
    this.freeze = Math.max(this.freeze, 5);
    const left = this.sigilsLeft();
    if (this.room.purge && !s.armour) {
      if (left) this.pop(s.x, s.y - 22, left + ' LEFT', P.redL);
      else { this.pop(s.x, s.y - 22, 'EXIT OPEN', P.tealL); Audio.sfx('door'); this.save(); }
    }
  }
  // A room is already mid-volley when you arrive: run every sigil for a few
  // seconds before the first frame, each from its own point in the cycle.
  prewarmHell(frames = 300) {
    const r = this.room;
    if (this.hellOff || !r.sigils.length) return;
    for (const s of r.sigils) s.t = Math.random() * (s.every || 60);
    for (let i = 0; i < frames; i++) this.updateHell(1, true);
  }
  updateHell(dt, warm = false) {
    const r = this.room, p = this.player;
    if (!r.sigils.length && !this.shots.length) return;
    if (!warm) for (const c of r.safe) if (c !== r.spawn && !p.dead && Math.hypot(p.x - c.x, p.y - c.y) < SAFE_R - 6 && c.tx != null)
      this.fileCheckpoint(c);
    if (this.hellWait > 0) this.hellWait -= dt;
    const live = warm || (!this.hellOff && this.hellWait <= 0 && !p.dead && !this.locks.size);
    for (const s of r.sigils) {
      if (!s.alive) continue;
      s.pulse += dt;
      // Every sigil fires all the time, on screen or not.
      if (live) {
        const before = this.shots.length;
        if (firePattern(s, dt, p, (x, y, a, v, kind) => this.shoot(x, y, a, v, kind)) && !warm && Math.abs(p.x - s.x) < 220) Audio.sfx('shoot');
        for (let i = before; i < this.shots.length; i++) this.shots[i].from = s;
      }
      // Touching one kills you, unless you come down on top of it.
      if (!warm && !this.hellOff && !p.dead && !p.grace && overlaps(p.x - HALF, p.y - HEIGHT, 8, HEIGHT, s.x - 6, s.y - 6, 12, 12)) {
        if (!s.armour && p.vy > 0 && p.py <= s.y - 4) {
          this.killSigil(s, 'STOMPED'); p.vy = -4.6; p.grounded = false; p.ride = null; Audio.sfx('stomp');
        } else this.die();
      }
    }
    // Bullets: walls, lines and chalk circles stop them; the hitbox is the
    // player's chest, smaller than the sprite, as is customary.
    for (let i = this.shots.length - 1; i >= 0; i--) {
      const b = this.shots[i];
      if (b.dead) { this.shots.splice(i, 1); continue; }
      const nx = b.x + b.vx * dt, ny = b.y + b.vy * dt; b.age += dt;
      let gone = b.age > 900 || solid(r, Math.floor(nx / TS), Math.floor(ny / TS)) || ny > r.pixelsH + 8 || ny < -8;
      if (!gone && this.inSafe(nx, ny)) { gone = true; if (!warm && Math.random() < .3) this.burst(nx, ny, P.goldL, 1, .6); }
      if (!gone) for (const l of this.lines) if (distToSeg(nx, ny, l.ax, l.ay, l.bx, l.by) < 2.5) {
        gone = true; this.burst(nx, ny, P.goldL, 2, .9); if (Math.random() < .25) Audio.sfx('block'); break;
      }
      if (!warm && !gone && !p.dead && !p.grace && segmentBox(b.x, b.y, nx, ny, p.x - 3, p.y - 12, 6, 10) < Infinity) {
        this.shots.length = 0; this.die(); return;
      }
      if (gone) { this.shots.splice(i, 1); continue; }
      b.x = nx; b.y = ny;
    }
  }
  fireOrb(x, y, angle) {
    const dx = Math.cos(angle), dy = Math.sin(angle);
    this.orbs.push({ x: x + dx * 7, y: y + dy * 7, dx, dy, age: 0 });
    this.burst(x + dx * 7, y + dy * 7, P.redL, 4, .7);
    Audio.sfx('shoot');
  }
  updateOrbs(dt) {
    const p = this.player, r = this.room, step = 1.5 * dt;
    for (let i = this.orbs.length - 1; i >= 0; i--) {
      const o = this.orbs[i], nx = o.x + o.dx * step, ny = o.y + o.dy * step; o.age += dt;
      let distance = orbTerrain(r, o, nx, ny, step), shield = false;
      for (const l of this.lines) {
        const t = orbMirror(o, step, l);
        if (t < Infinity && t <= distance) {
          distance = t; shield = true;
        }
      }
      const playerHit = segmentBox(o.x, o.y, nx, ny, p.x - HALF - 2, p.y - HEIGHT - 2, 12, HEIGHT + 4) * step;
      if (!p.dead && !p.grace && playerHit < Infinity && playerHit < distance) {
        this.die();
        this.orbs.splice(i, 1);
        continue;
      }
      if (this.inSafe(nx, ny)) { this.burst(nx, ny, P.goldL, 3, .8); this.orbs.splice(i, 1); continue; }
      if (distance < Infinity || o.age > 720) {
        if (distance < Infinity) {
          this.burst(o.x + o.dx * distance, o.y + o.dy * distance, shield ? P.goldL : P.redL, shield ? 9 : 4, 1.6);
          if (shield) Audio.sfx('block');
        }
        this.orbs.splice(i, 1); continue;
      }
      o.x = nx; o.y = ny;
    }
  }

  // Optics. Resolve the nearest grid boundary or finite mirror at each bounce.
  // The epsilon restart and last-surface exclusion handle grazing and retracing.
  beam(x, y, dx, dy, boss = false, split = new Set()) {
    const r = this.room, p = this.player;
    let previous = null;
    for (let bounce = 0; bounce <= 16; bounce++) {
      const hit = gridRay(r, x, y, dx, dy, Infinity, this.ray);
      let length = hit.t, mirror = null;
      for (const l of this.lines) {
        if (l === previous) continue;
        const t = rayLine(x, y, dx, dy, l); if (t < length - EPS) {
          length = t; mirror = l;
        }
      }
      let prism = null;
      if (!boss && Math.abs(dy) < EPS) for (const lens of r.prisms) {
        const distance = (lens.x - x) * dx;
        if (!split.has(lens) && Math.abs(lens.y - y) < 4 && distance > EPS && distance < length) {
          prism = lens; length = distance; mirror = null;
        }
      }
      const bx = x + dx * length, by = y + dy * length;
      const seg = this.beams[this.beamCount] || (this.beams[this.beamCount] = {});
      this.beamCount++;
      seg.x = x;
      seg.y = y;
      seg.bx = bx;
      seg.by = by;
      seg.boss = boss;
      seg.reflect = !!mirror;
      if (!p.dead && !p.grace && segmentBox(x, y, bx, by, p.x - HALF, p.y - HEIGHT, 8, HEIGHT) < Infinity) this.die();
      for (const e of r.enemies) if (e.alive && segmentBox(x, y, bx, by, e.x - 6, e.y - 6, 12, 12) < Infinity) this.killEnemy(e, 'laser');
      if (!boss) for (const sg of r.sigils) if (sg.alive && segmentBox(x, y, bx, by, sg.x - 7, sg.y - 7, 14, 14) < Infinity) this.killSigil(sg, 'MELTED');
      if (prism) {
        split.add(prism);
        this.beam(bx, by - .015, 0, -1, false, split);
        x = bx + dx * .015; y = by; previous = null; continue;
      }
      if (!mirror) {
        if (hit.cell === 'R') this.mark(r.receiverByCell.get(hit.ty * r.w + hit.tx));
        break;
      }
      this.event('ev_firstReflect');
      const lx = mirror.bx - mirror.ax, ly = mirror.by - mirror.ay, len = Math.hypot(lx, ly);
      if (len < EPS) break;
      const nx = -ly / len, ny = lx / len, dot = dx * nx + dy * ny;
      dx -= 2 * dot * nx; dy -= 2 * dot * ny; x = bx + dx * .015; y = by + dy * .015; previous = mirror;
    }
  }
  castEmitters() {
    for (const e of this.room.emitters) this.beam(e.x + e.dx * (TS / 2 + .015), e.y + e.dy * (TS / 2 + .015), e.dx, e.dy);
    if (this.room.emitters.length && this.clock % 92 === 0) Audio.sfx('laserHum');
  }
  mark(goal) {
    if (!goal || goal.lit) return;
    const r = this.room, wasOpen = r.doors.map(d => doorOpen(r, d.tx));
    goal.lit = true;
    this.data.flags['mark:' + r.id + ':' + goal.key] = true;
    this.burst(goal.x, goal.y, P.cyan, 16); Audio.sfx(goal.goalType === 'wax' ? 'slice' : 'receiver');
    const left = r.goals.length - ++r.filed;
    if (left === 0) {
      r.solved = true; this.data.flags['solved:' + r.id] = true;
      this.hint = '';
      Audio.sfx('qed'); this.stamp(); this.shake(3); this.run(r.solve, null, r.solve ? 'seen:' + r.solve : null);
    } else this.pop(goal.x, goal.y - 12, (r.goals.length - left) + '/' + r.goals.length + ' FILED', P.tealL);
    r.geometry++;
    let opened = false;
    r.doors.forEach((d,i) => {
      if (!wasOpen[i] && doorOpen(r,d.tx)) { this.burst(d.x,d.y,P.cyan,8,1.6); opened = true; }
    });
    if (opened) Audio.sfx('door');
    this.save();
  }
  updateChase(dt) {
    const c = this.chase;
    if (!c?.active || this.player.dead) return;
    if (c.remaining > 0) {
      c.remaining -= dt; return;
    }
    c.edge += (c.dir === 'up' ? -1 : 1) * c.speed * dt;
    const p = this.player, near = c.dir === 'up' ? c.edge - p.y : p.x - HALF - c.edge;
    if (near <= 0) this.die();
    else if (near < 85 && this.clock % 37 === 0) {
      this.shake(1.6);
      this.glitchTime = Math.max(this.glitchTime, 3);
    }
  }

  // THE FIFTH. Phase number is derived from surviving cores, including respawns.
  bossState(state, duration) {
    const b = this.boss;
    if (!b) return;
    b.state = state;
    b.age = 0;
    b.duration = duration;
    b.fromX = b.x;
    b.fromY = b.y;
    b.phase = 4 - b.hp;
    if (state === 'purge') {
      this.clearLines(true, true); this.glitch(15); this.shake(3); b.rails = 42;
    } else if (state === 'guide') Audio.sfx('charge');
    else if (state === 'sweep') {
      Audio.sfx('laserHum'); this.shake(2);
    }
    else if (state === 'summon') {
      const r = this.room;
      r.enemies = r.enemies.filter(e => e.alive);
      if (r.enemies.length) return;
      for (const x of [W * .27, W * .73]) {
        this.burst(x, 71, P.red, 14);
        r.enemies.push(makeEnemy('e', x, 71));
      }
      if (b.phase === 3) r.enemies.push(makeEnemy('f', W / 2, 108));
      Audio.sfx('glitch');
    } else if (state === 'barrage') b.shots = 0;
    else if (state === 'aim') {
      b.target = clamp(this.player.x, 42, this.room.pixelsW - 42);
      Audio.sfx('charge');
    }
    else if (state === 'exposed') {
      this.shake(6);
      Audio.sfx('boom');
      this.burst(b.x, this.room.pixelsH - 17, P.chalkD, 32, 3.2);
      this.pop(b.x, 132, 'CORE EXPOSED', P.goldL);
    }
  }
  updateBoss(dt) {
    const b = this.boss, p = this.player;
    if (!b || b.state === 'intro' || b.state === 'won' || p.dead) return;
    b.age += dt;
    if (b.state === 'guide' || b.state === 'sweep' || b.state === 'barrage' || b.state === 'summon')
      b.y = 43 + Math.sin(this.worldTime * .041) * 1.8;
    const u = clamp(b.age / b.duration, 0, 1), cx = this.room.pixelsW / 2;
    switch (b.state) {
      case 'purge':
        b.x = lerp(b.fromX, cx, u); b.y = lerp(b.fromY, 43, u);
        if (u >= 1) this.bossState('guide', 60); break;
      case 'guide':
        b.rails = lerp(42, cx - 20, 1 - (1 - u) ** 3);
        if (u >= 1) this.bossState('sweep', [0, 166, 138, 116][b.phase]); break;
      case 'sweep': {
        const meet = 1 - Math.abs(2 * u - 1); b.rails = lerp(cx - 20, 0, meet);
        this.beam(cx - b.rails, b.y + 11, 0, 1, true); this.beam(cx + b.rails, b.y + 11, 0, 1, true);
        if (b.phase === 3) {
          this.beam(cx - b.rails, b.y + 11, .4472135955, .894427191, true);
          this.beam(cx + b.rails, b.y + 11, -.4472135955, .894427191, true);
        }
        if (b.age - dt < b.duration / 2 && b.age >= b.duration / 2) {
          this.shake(3);
          this.pop(cx, 68, 'PARALLEL LINES MEET', P.redL);
        }
        if (u >= 1) this.bossState(b.phase >= 2 ? 'summon' : 'aim', b.phase >= 2 ? 46 : 55); break;
      }
      case 'summon':
        b.rails = lerp(cx - 20, 42, u);
        if (u >= 1) this.bossState('barrage', 85); break;
      case 'barrage':
        if (b.shots < 5 && b.age >= 10 + b.shots * 14) {
          this.fireOrb(b.x, b.y + 13, Math.atan2(p.y - 7 - b.y - 13, p.x - b.x));
          b.shots++;
        }
        if (u >= 1) this.bossState('aim', 48); break;
      case 'aim':
        b.rails = approach(b.rails, 36, 4 * dt);
        b.x = lerp(b.fromX, b.target, 1 - (1 - u) ** 3);
        b.y = 43 - Math.sin(u * Math.PI) * 8;
        if (u >= 1) {
          this.bossState('slam', 14); Audio.sfx('whoosh');
        } break;
      case 'slam':
        b.y = lerp(b.fromY, 185, u * u);
        if (u >= 1) this.bossState('exposed', [0, 176, 140, 112][b.phase]); break;
      case 'exposed':
        b.y = lerp(185, 151, Math.min(1, b.age / 12)) + Math.sin(b.age * .075) * 2;
        if (u >= 1) this.bossState('rise', 42); break;
      case 'rise':
        b.x = lerp(b.fromX, cx, u); b.y = lerp(b.fromY, 43, 1 - (1 - u) ** 3);
        if (u >= 1) this.bossState('purge', 28); break;
      case 'defeat': {
        b.y = Math.min(188, b.fromY + .006 * b.age * b.age); b.x = b.fromX + Math.sin(b.age * .75) * 2;
        if (Math.floor(b.age / 9) !== Math.floor((b.age - dt) / 9)) {
          const x = b.x + rnd(-24, 24), y = b.y + rnd(-13, 13);
          this.burst(x, y, P.orange, 21, 3.2);
          this.burst(x, y, P.goldL, 12, 2);
          this.shake(3); Audio.sfx('hurt');
        }
        if (u >= 1) this.finishBoss();
        return;
      }
    }
    if (b.hp > 0) this.bossHell(dt);
    if (b.hp > 0 && !p.grace && overlaps(p.x - HALF, p.y - HEIGHT, 8, HEIGHT, b.x - 19, b.y - 11, 38, 22)) this.die();
  }
  // THE FIFTH's bullet patterns. Each phase adds a layer; drawing a line slows it all.
  bossHell(dt) {
    const b = this.boss, p = this.player, ph = b.phase, r = this.room, cx = r.pixelsW / 2;
    if (this.hellOff || p.grace > 30) return;
    const tick = every => Math.floor(b.age / every) !== Math.floor((b.age - dt) / every);
    const at = (x, y) => Math.atan2(p.y - 7 - y, p.x - x);
    const ring = (x, y, n, v, off = 0) => { for (let i = 0; i < n; i++) this.shoot(x, y, off + i * TAU / n, v, 'ring'); };
    const fan = (x, y, n, spread, v) => { const a = at(x, y); for (let i = 0; i < n; i++) this.shoot(x, y, a + (n > 1 ? (i / (n - 1) - .5) * spread : 0), v, 'aim'); };
    b.spin = (b.spin || 0) + dt * (.035 + ph * .012);
    switch (b.state) {
      case 'purge': if (b.age <= dt) ring(b.x, b.y, 12 + ph * 4, .8 + ph * .1, b.spin); break;
      case 'guide': if (tick(10 - ph)) for (let i = 0; i <= ph; i++) this.shoot(b.x, b.y + 6, b.spin + i * TAU / (ph + 1), .8, 'spiral'); break;
      case 'sweep':
        if (tick(56 - ph * 8)) fan(b.x, b.y + 10, 3 + ph, .5 + ph * .1, 1.15 + ph * .1);
        if (ph >= 2 && tick(12 - ph * 2)) this.shoot(24 + Math.random() * (r.pixelsW - 48), 20, Math.PI / 2, .95 + Math.random() * .3, 'rain');
        break;
      case 'summon': if (tick(18)) ring(b.x, b.y, 8 + ph * 2, .85, b.spin); break;
      case 'barrage': if (tick(30 - ph * 4)) ring(b.x, b.y + 8, 10 + ph * 2, .8 + ph * .08, -b.spin); break;
      case 'aim': if (ph >= 2 && tick(16)) fan(b.x, b.y, 2, .4, 1.4); break;
      case 'exposed':
        // The core is open, so the room defends it.
        if (tick(78 - ph * 10)) for (const x of [24, r.pixelsW - 24]) fan(x, 24, ph, .35, 1.2);
        if (ph >= 2 && tick(11)) this.shoot(cx, 20, b.spin * 1.7, .75, 'spiral');
        if (ph >= 3 && tick(11)) this.shoot(cx, 20, b.spin * 1.7 + Math.PI, .75, 'spiral');
        break;
      case 'rise': if (ph >= 3 && tick(14)) ring(b.x, b.y, 6, .9, b.spin); break;
    }
  }
  hitBoss() {
    const b = this.boss; if (b.state !== 'exposed') return;
    b.hp--; this.data.bossHP = b.hp; this.data.snapCheck = this.snapshot(); this.save();
    this.freeze = 12;
    this.flash('#ffffff', 18);
    this.shake(9);
    Audio.sfx('bossHit');
    this.burst(b.x, b.y, P.gold, 35, 4); this.burst(b.x, b.y, P.redL, 30, 3); this.stamp();
    this.run('b_hit'); this.orbs.length = 0; this.shots.length = 0; this.room.enemies.length = 0;
    this.player.grace = 28;
    if (b.hp === 0) {
      this.music(null); Audio.sfx('boom'); this.bossState('defeat', 85);
    }
    else {
      Audio.sfx('phase', 4 - b.hp); this.bossState('rise', 50); this.run(b.hp === 2 ? 'b_phase2' : 'b_phase3');
    }
  }
  finishBoss() {
    const b = this.boss; if (!b || b.state === 'won') return;
    b.state = 'won'; this.room.enemies.forEach(e => { e.alive = false; }); this.orbs.length = 0;
    this.flash(P.goldL, 18); this.stamp('Q.E.D.', true); Audio.sfx('qed');
    const token = this.epoch, end = this.clock + 82;
    this.waitFor(token, () => this.clock >= end).then(() => this.run('s_boss_win', () => this.changeRoom(this.data.room + 1))).catch(err => { if (err !== ABORTED) console.error(err); });
  }
}

export function formatTime(seconds) {
  const secs = Math.floor(seconds + 1e-7), minutes = Math.floor(secs / 60);
  return minutes + ':' + String(secs % 60).padStart(2, '0');
}

export function splitTime(ticks) {
  return formatTime(ticks / 60) + '.' + String(Math.floor((ticks % 60) * 100 / 60)).padStart(2, '0');
}
