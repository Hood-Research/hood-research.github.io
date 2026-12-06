// Sigils: AXIOM's turrets of the late chapter. Each one fires a bullet pattern.
// Drawn lines block bullets. A line through a sigil, a laser or a stomp from
// above destroys it (armoured ones only fall to lasers). Chalk circles are safe
// ground: bullets dissolve at their edge, and touching one makes it your respawn.
// The opening lessons (pod, door, post1, ink) and the epilogue have none.
//
// Patterns (speeds in px per frame at full time):
//   ring    n bullets evenly spaced, the ring turning by `spin` each volley
//   spiral  `arms` streams, one shot each every `every` frames, turning by `turn`
//   aim     a fan of n at the player, `spread` radians wide, `burst` volleys 7 frames apart
//   rain    drops falling from the sigil across ±w tiles
//   wall    a row of bullets `span` tiles long moving at `angle`, with a `gap` tiles wide
// purge: true keeps the exit sealed until every unarmoured sigil is gone.
const PI = Math.PI;
export const HELL = {
  carbon: { sigils: [
    { at: [30, 3], p: 'ring', n: 10, every: 96, speed: .85, spin: .21 },
    { at: [8, 3], p: 'aim', n: 3, spread: .32, every: 118, speed: 1.25 },
  ], safe: [] },
  counter: { purge: true, sigils: [
    { at: [14, 10], p: 'ring', n: 9, every: 100, speed: .9, spin: .3 },
    { at: [25, 10], p: 'aim', n: 3, spread: .4, every: 92, speed: 1.3 },
    { at: [20, 3], p: 'spiral', arms: 2, every: 8, speed: .85, turn: .21, armour: true },
  ], safe: [[24, 8]] },
  leap: { sigils: [
    { at: [18, 3], p: 'rain', every: 15, speed: 1.1, w: 9 },
    { at: [36, 4], p: 'aim', n: 1, burst: 3, every: 112, speed: 1.5 },
  ], safe: [[33, 9]] },
  optics1: { sigils: [
    { at: [8, 2], p: 'spiral', arms: 3, every: 10, speed: .8, turn: .17 },
    { at: [24, 9], p: 'ring', n: 10, every: 110, speed: .9, spin: .25 },
  ], safe: [[14, 10]] },
  optics2: { sigils: [
    { at: [33, 4], p: 'wall', angle: PI, span: 7, gap: 2, every: 130, speed: .8 },
    { at: [24, 10], p: 'aim', n: 3, spread: .3, every: 100, speed: 1.3 },
  ], safe: [[8, 11]] },
  prism: { sigils: [
    { at: [31, 3], p: 'ring', n: 12, every: 100, speed: .85, spin: .13 },
    { at: [13, 8], p: 'aim', n: 2, spread: .25, burst: 2, every: 112, speed: 1.3 },
  ], safe: [] },
  moving: { sigils: [
    { at: [27, 7], p: 'spiral', arms: 2, every: 8, speed: .85, turn: .19 },
    { at: [9, 5], p: 'aim', n: 3, spread: .35, every: 120, speed: 1.2 },
  ], safe: [[17, 3]] },
  parallax: { sigils: [
    { at: [41, 3], p: 'ring', n: 12, every: 95, speed: .85, spin: .2 },
    { at: [24, 6], p: 'spiral', arms: 2, every: 9, speed: .8, turn: -.2 },
  ], safe: [] },
  supply: { sigils: [
    { at: [30, 2], p: 'rain', every: 16, speed: 1, w: 8 },
    { at: [8, 3], p: 'ring', n: 9, every: 110, speed: .8, spin: .3 },
  ], safe: [] },
  freight: { sigils: [
    { at: [10, 3], p: 'aim', n: 3, spread: .3, every: 110, speed: 1.25 },
    { at: [26, 11], p: 'spiral', arms: 3, every: 10, speed: .75, turn: .15 },
  ], safe: [] },
  defense: { purge: true, sigils: [
    { at: [11, 4], p: 'ring', n: 10, every: 100, speed: .85, spin: .23 },
    { at: [26, 4], p: 'spiral', arms: 2, every: 9, speed: .8, turn: .2 },
  ], safe: [[38, 10]] },
  fifth: { sigils: [
    { at: [12, 3], p: 'ring', n: 10, every: 110, speed: .8, spin: .25 },
  ], safe: [] },
  extend: { sigils: [
    { at: [16, 3], p: 'rain', every: 14, speed: 1.15, w: 7 },
    { at: [34, 3], p: 'aim', n: 5, spread: .6, every: 120, speed: 1.2 },
    { at: [43, 5], p: 'spiral', arms: 2, every: 9, speed: .85, turn: .22 },
  ], safe: [[22, 10]] },
  collinear: { purge: true, sigils: [
    { at: [17, 10], p: 'ring', n: 8, every: 110, speed: .8, spin: .3 },
    { at: [27, 10], p: 'aim', n: 3, spread: .35, every: 100, speed: 1.25 },
    { at: [9, 2], p: 'aim', n: 1, burst: 3, every: 120, speed: 1.4, armour: true },
  ], safe: [[38, 10]] },
  longlight: { sigils: [
    { at: [20, 4], p: 'spiral', arms: 3, every: 10, speed: .8, turn: .16 },
    { at: [32, 6], p: 'ring', n: 12, every: 100, speed: .85, spin: .2 },
  ], safe: [[20, 11]] },
  appeal: { sigils: [
    { at: [45, 3], p: 'ring', n: 12, every: 95, speed: .85, spin: .2 },
    { at: [17, 4], p: 'aim', n: 3, spread: .35, every: 110, speed: 1.25 },
    { at: [33, 1], p: 'rain', every: 16, speed: 1, w: 4 },
  ], safe: [] },
  dispatch: { sigils: [
    { at: [12, 4], p: 'spiral', arms: 2, every: 9, speed: .8, turn: .2 },
    { at: [38, 12], p: 'ring', n: 12, every: 100, speed: .85, spin: .17 },
    { at: [52, 9], p: 'aim', n: 3, spread: .3, every: 100, speed: 1.3 },
  ], safe: [] },
  practical: { sigils: [
    { at: [10, 3], p: 'ring', n: 10, every: 110, speed: .8, spin: .25 },
    { at: [33, 5], p: 'spiral', arms: 3, every: 10, speed: .8, turn: .17 },
    { at: [53, 7], p: 'aim', n: 3, spread: .3, every: 105, speed: 1.3 },
  ], safe: [] },
  bluebook: { sigils: [
    { at: [12, 3], p: 'aim', n: 3, spread: .32, every: 110, speed: 1.25 },
    { at: [31, 1], p: 'rain', every: 15, speed: 1.05, w: 9 },
    { at: [51, 3], p: 'ring', n: 12, every: 95, speed: .85, spin: .2 },
  ], safe: [[40, 10]] },
  gauntlet: { sigils: [
    { at: [22, 2], p: 'spiral', arms: 4, every: 9, speed: .8, turn: .13 },
    { at: [36, 3], p: 'ring', n: 14, every: 85, speed: .9, spin: .2 },
    { at: [54, 9], p: 'aim', n: 1, burst: 4, every: 100, speed: 1.6 },
  ], safe: [[15, 10], [37, 10]] },
  chase1: { sigils: [
    { at: [30, 4], p: 'rain', every: 18, speed: 1, w: 6 },
    { at: [58, 3], p: 'aim', n: 3, spread: .3, every: 90, speed: 1.3 },
    { at: [72, 3], p: 'ring', n: 10, every: 90, speed: .9, spin: .25 },
  ], safe: [] },
  chase2: { sigils: [
    { at: [20, 7], p: 'aim', n: 3, spread: .3, every: 100, speed: 1.2 },
    { at: [12, 14], p: 'spiral', arms: 2, every: 10, speed: .75, turn: .2 },
  ], safe: [[5, 20]] },
  stacks: { sigils: [
    { at: [22, 3], p: 'ring', n: 10, every: 100, speed: .85, spin: .22 },
    { at: [33, 9], p: 'aim', n: 3, spread: .3, every: 110, speed: 1.25 },
  ], safe: [] },
  honours: { sigils: [
    { at: [12, 3], p: 'spiral', arms: 2, every: 9, speed: .8, turn: .2 },
    { at: [41, 3], p: 'ring', n: 12, every: 95, speed: .85, spin: .2 },
  ], safe: [] },
};

export const SAFE_R = 26;     // chalk circle radius (px)
export const WARMUP = 0;      // frames of quiet after you arrive or respawn (rooms arrive mid-volley instead)
export const SHOT_CAP = 900;


// Fire whatever the pattern owes this frame. `push(x, y, angle, speed, kind)`.
export function firePattern(s, dt, player, push) {
  const was = s.t; s.t += dt;
  const crossed = every => Math.floor(s.t / every) !== Math.floor(was / every);
  const aimAt = () => Math.atan2(player.y - 7 - s.y, player.x - s.x);
  switch (s.p) {
    case 'ring':
      if (crossed(s.every)) {
        s.rot = (s.rot || 0) + (s.spin || 0);
        for (let i = 0; i < s.n; i++) push(s.x, s.y, s.rot + i * 2 * PI / s.n, s.speed, 'ring');
        return true;
      } break;
    case 'spiral':
      if (crossed(s.every)) {
        s.rot = (s.rot || 0) + s.turn;
        for (let i = 0; i < s.arms; i++) push(s.x, s.y, s.rot + i * 2 * PI / s.arms, s.speed, 'spiral');
      } break;
    case 'aim': {
      const burst = s.burst || 1, cycle = s.t % s.every, prev = was % s.every;
      for (let k = 0; k < burst; k++) {
        const at = s.every - 30 + k * 7;
        if (prev < at && cycle >= at || (prev > cycle && at <= cycle)) {
          const a = aimAt(), n = s.n || 1;
          for (let i = 0; i < n; i++) push(s.x, s.y, a + (n > 1 ? (i / (n - 1) - .5) * s.spread : 0), s.speed, 'aim');
          if (k === 0) return true;
        }
      }
      break;
    }
    case 'rain':
      if (crossed(s.every)) push(s.x + (Math.random() * 2 - 1) * s.w * 16, s.y + 6, PI / 2, s.speed * (.85 + Math.random() * .3), 'rain');
      break;
    case 'wall':
      if (crossed(s.every)) {
        const nx = -Math.sin(s.angle), ny = Math.cos(s.angle), cells = s.span * 2;
        const gapAt = Math.floor(Math.random() * (cells - s.gap * 2 + 1));
        for (let i = 0; i < cells; i++) {
          if (i >= gapAt && i < gapAt + s.gap * 2) continue;
          const o = (i - cells / 2 + .5) * 8;
          push(s.x + nx * o, s.y + ny * o, s.angle, s.speed, 'wall');
        }
        return true;
      } break;
  }
  return false;
}
// A sigil's tell: the frames before a volley it glows.
export function charge(s) {
  if (s.p === 'spiral' || s.p === 'rain') return .35;
  const every = s.every, left = s.p === 'aim' ? (every - 30 - s.t % every + every) % every : every - s.t % every;
  return Math.max(0, 1 - left / 30);
}
