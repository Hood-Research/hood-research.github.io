// Campaign progress and the permanent transcript have different lifetimes.
import { ROOMS, LEGACY_IDS, MOVED, roomIndex } from './rooms.js?v=v0.7.10';
import { HELL } from './hell.js?v=v0.7.10';

export const SAVE_VERSION = 2;
export function readStore(key) {
  try { return JSON.parse(localStorage.getItem(key)); } catch { return null; }
}
export function writeStore(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* Storage is optional. */ }
}
const validLemmas = new Set(ROOMS.flatMap(r => r.map.flatMap((row, y) =>
  [...row].flatMap((c, x) => c === '$' ? [r.id + ':' + x + ',' + y] : []))));
const count = n => Number.isFinite(n) ? Math.max(0, Math.floor(n)) : 0;
const lemmaList = a => Array.isArray(a) ? [...new Set(a.filter(id => validLemmas.has(id)))] : [];

export function newSave() {
  return { version: SAVE_VERSION, room: 0, roomId: 'pod', time: 0, deaths: 0, inkUsed: 0,
    lemmas: [], flags: {}, abilities: { line: false, extend: false }, roomTicks: 0, eligible: true,
    checkpoint: null, bossHP: 3, detour: null };
}
function validCheckpoint(id, cp) {
  const def = ROOMS[roomIndex(id)];
  const circle = cp && (HELL[id]?.safe || []).some(([x, y]) => x === cp.tx && y === cp.ty);
  return cp && Number.isInteger(cp.tx) && Number.isInteger(cp.ty) && (circle || ['k','h'].includes(def?.map[cp.ty]?.[cp.tx]))
    ? { tx: cp.tx, ty: cp.ty, x: (cp.tx + .5) * 16, y: (cp.ty + 1) * 16 } : null;
}
export function getSave() {
  const v = readStore('qed-save');
  if (!v || ![undefined, 1, SAVE_VERSION].includes(v.version)) return null;
  const legacy = v.version !== SAVE_VERSION;
  const saved = legacy ? LEGACY_IDS[v.room] : v.roomId, id = MOVED[saved] || saved, room = roomIndex(id);
  if (room < 0) return null;
  const s = newSave();
  Object.assign(s, { room, roomId: id, time: Number.isFinite(v.time) ? Math.max(0, v.time) : 0,
    deaths: count(v.deaths), inkUsed: count(v.inkUsed), lemmas: lemmaList(v.lemmas),
    roomTicks: count(v.roomTicks), eligible: !legacy && v.eligible !== false,
    checkpoint: id === saved ? validCheckpoint(id, v.checkpoint) : null, bossHP: Number.isInteger(v.bossHP) && v.bossHP >= 0 && v.bossHP <= 3 ? v.bossHP : 3 });
  if (v.flags && typeof v.flags === 'object') s.flags = { ...v.flags };
  // Room snapshots for reverting to the last checkpoint on death.
  const snap = x => x && x.room === id && x.flags && typeof x.flags === 'object' && Array.isArray(x.dead)
    ? { room: id, flags: { ...x.flags }, dead: x.dead.filter(Number.isInteger), bossHP: Number.isInteger(x.bossHP) ? x.bossHP : 3 } : null;
  s.snapStart = snap(v.snapStart); s.snapCheck = snap(v.snapCheck);
  for (const ability of ['line','extend']) s.abilities[ability] =
    Array.isArray(v.abilities) ? v.abilities.includes(ability) : !!v.abilities?.[ability];
  if (ROOMS[room].annex && v.detour?.host === ROOMS[room].annex) {
    s.detour = { host: v.detour.host, roomTicks: count(v.detour.roomTicks), eligible: !!v.detour.eligible };
  }
  return s;
}
export function getProfile(save) {
  const v = readStore('qed-transcript') || {}, best = {};
  for (const {id} of ROOMS) if (Number.isInteger(v.best?.[id]) && v.best[id] > 0) best[id] = v.best[id];
  return { cleared: !!(v.cleared || save?.flags.chapterComplete), best,
    lemmas: lemmaList([...(Array.isArray(v.lemmas) ? v.lemmas : []), ...(save?.lemmas || [])]) };
}
export function grade(data, total) {
  const score = 2 * data.lemmas.length / total + (data.deaths === 0 ? 2 : data.deaths <= 25 ? 1.5 : data.deaths <= 60 ? 1 : .5);
  if (score >= 3.5) return ['A+', 'The department would like its answer key back.'];
  if (score >= 2.5) return ['A', 'Suitable for framing. Bring your own frame.'];
  if (score >= 1.5) return ['B', 'Accepted. Pencil dents count as working.'];
  return ['C', 'Attendance has done a lot of work here.'];
}
