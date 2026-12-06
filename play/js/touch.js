// Phone and tablet controls: an on-screen pad over the canvas, a rotate prompt,
// and touch wording for hints. The canvas itself still takes one finger for drawing.
import { input, Audio } from './engine.js?v=v0.7.11';

export const touch = { on: false };

const coarse = () => globalThis.matchMedia?.('(pointer: coarse)').matches || false;

function capture(el, e) { try { el.setPointerCapture(e.pointerId); } catch {} }
function hold(k) { if (!input.down.has(k)) input.pressed.add(k); input.down.add(k); }
function letGo(k) { if (input.down.has(k)) { input.down.delete(k); input.released.add(k); } }

const CSS = `
#tc{position:fixed;inset:0;pointer-events:none;z-index:5;display:none;font-family:VT323,ui-monospace,monospace;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none}
#tc.on{display:block}
#tc button{pointer-events:auto;touch-action:none;-webkit-tap-highlight-color:transparent;border:2px solid #e6b85c77;background:#0b142488;color:#f4e6c4;font:inherit;letter-spacing:.06em;display:grid;place-items:center;padding:0;margin:0;outline:none}
#tc button.hot{background:#e6b85ccc;color:#0b1424;border-color:#ffd98a}
#tc .move{position:absolute;left:max(14px,env(safe-area-inset-left));bottom:max(14px,env(safe-area-inset-bottom));display:flex;gap:0;pointer-events:auto;touch-action:none;border-radius:18px;overflow:hidden;border:2px solid #e6b85c77}
#tc .move span{width:clamp(58px,10vw,84px);height:clamp(58px,13vh,84px);display:grid;place-items:center;background:#0b142488;color:#f4e6c4;font-size:30px}
#tc .move span + span{border-left:1px solid #e6b85c55}
#tc .move span.hot{background:#e6b85ccc;color:#0b1424}
#tc .acts{position:absolute;right:max(14px,env(safe-area-inset-right));bottom:max(14px,env(safe-area-inset-bottom));display:flex;align-items:flex-end;gap:12px}
#tc .jump{width:clamp(72px,12vw,98px);height:clamp(72px,17vh,98px);border-radius:50%;font-size:22px}
#tc .down{width:52px;height:52px;border-radius:50%;font-size:22px;margin-bottom:6px}
#tc .top{position:absolute;right:max(10px,env(safe-area-inset-right));top:max(10px,env(safe-area-inset-top));display:flex;gap:8px}
#tc .top button{width:44px;height:40px;border-radius:12px;font-size:21px}
#tc .top .skip{width:auto;padding:0 14px;display:none}
#tc.film .top .skip{display:grid}
#tc.film .move,#tc.film .acts,#tc.film .top .play,#tc.menu .move,#tc.menu .acts,#tc.menu .top .play{display:none}
#tc.menu .top .pause{display:none}
#a2hs{position:fixed;right:max(12px,env(safe-area-inset-right));top:max(10px,env(safe-area-inset-top));z-index:6;display:none;align-items:center;gap:10px;max-width:min(330px,60vw);padding:7px 10px 7px 12px;border-radius:12px;border:1px solid #e6b85c66;background:#0b1424e6;color:#f4e6c4;font:17px/1.15 VT323,ui-monospace,monospace;letter-spacing:.04em;pointer-events:auto;touch-action:none}
#a2hs.on{display:flex}
#a2hs b{color:#e6b85c;font-weight:400}
#a2hs i{font-style:normal;color:#9eaeb5;font-size:20px;padding:0 2px}
#rot{position:fixed;inset:0;z-index:9;display:none;place-items:center;text-align:center;background:#07060d;color:#f4e6c4;font:24px/1.3 VT323,ui-monospace,monospace;letter-spacing:.06em;padding:30px}
#rot.on{display:grid}
#rot b{display:block;font-size:64px;color:#e6b85c;font-weight:400;animation:turn 2.4s ease-in-out infinite}
@keyframes turn{0%,30%{transform:rotate(0)}60%,100%{transform:rotate(90deg)}}
`;

export function initTouch(game) {
  if (typeof document === 'undefined' || !document.head || !document.body) return;
  const style = document.createElement('style'); style.textContent = CSS; document.head.append(style);
  const root = document.createElement('div'); root.id = 'tc';
  root.innerHTML = `
    <div class="move" aria-label="Move"><span data-k="left">◀</span><span data-k="right">▶</span></div>
    <div class="acts"><button class="down" data-k="down" aria-label="Down">▼</button><button class="jump" data-k="jump" aria-label="Jump">JUMP</button></div>
    <div class="top">
      <button class="skip" data-k="skip">HOLD TO SKIP ≫</button>
      <button class="play" data-k="clear" aria-label="Erase lines">⌫</button>
      <button class="play" data-k="hint" aria-label="Clue">?</button>
      <button class="pause" data-k="pause" aria-label="Pause">❚❚</button>
    </div>`;
  const rot = document.createElement('div'); rot.id = 'rot';
  rot.innerHTML = '<div><b>▯</b>Turn your phone sideways to play.</div>';
  document.body.append(root, rot);

  // No zooming the game: double taps and pinches belong to the controls.
  for (const t of ['gesturestart', 'gesturechange', 'gestureend']) document.addEventListener(t, e => e.preventDefault(), { passive: false });
  document.addEventListener('dblclick', e => e.preventDefault(), { passive: false });
  let lastTap = 0;
  document.addEventListener('touchend', e => { if (e.timeStamp - lastTap < 320) e.preventDefault(); lastTap = e.timeStamp; }, { passive: false });

  // iPhone Safari keeps its bars on any web page; a home screen app has none.
  // One quiet tip on the title screen, gone once tapped or once installed.
  const ios = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const installed = navigator.standalone || globalThis.matchMedia?.('(display-mode: fullscreen), (display-mode: standalone)').matches;
  let framed = false; try { framed = window.top !== window; } catch { framed = true; }
  let tipOff = !ios || installed || framed;
  try { tipOff ||= localStorage.getItem('qed-a2hs') === 'off'; } catch {}
  const tip = document.createElement('div'); tip.id = 'a2hs';
  tip.innerHTML = '<span><b>Full screen:</b> tap Share, then “Add to Home Screen”.</span><i>✕</i>';
  tip.addEventListener('pointerdown', e => {
    e.preventDefault(); e.stopPropagation(); tipOff = true; tip.classList.remove('on');
    try { localStorage.setItem('qed-a2hs', 'off'); } catch {}
  });
  document.body.append(tip);

  // Hold buttons: down while touched.
  for (const b of root.querySelectorAll('button[data-k]')) {
    const k = b.dataset.k;
    b.addEventListener('pointerdown', e => { e.preventDefault(); b.classList.add('hot'); hold(k); Audio.unlock(); capture(b, e); });
    const up = () => { b.classList.remove('hot'); letGo(k); };
    b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up); b.addEventListener('lostpointercapture', up);
  }

  // Movement pad: slide a thumb between left and right without lifting it.
  const pad = root.querySelector('.move'), [L, R] = pad.querySelectorAll('span');
  let padId = null;
  const steer = e => {
    const r = pad.getBoundingClientRect(), right = e.clientX > r.left + r.width / 2;
    if (right) { letGo('left'); hold('right'); } else { letGo('right'); hold('left'); }
    L.classList.toggle('hot', !right); R.classList.toggle('hot', right);
  };
  const stop = e => {
    if (e.pointerId !== padId) return; padId = null;
    letGo('left'); letGo('right'); L.classList.remove('hot'); R.classList.remove('hot');
  };
  pad.addEventListener('pointerdown', e => { e.preventDefault(); padId = e.pointerId; steer(e); Audio.unlock(); capture(pad, e); });
  pad.addEventListener('pointermove', e => { if (e.pointerId === padId) steer(e); });
  pad.addEventListener('pointerup', stop); pad.addEventListener('pointercancel', stop);

  const enable = () => {
    if (touch.on) return;
    touch.on = true; root.classList.add('on'); input.lastDevice = 'touch';
    // Android: go fullscreen and hold landscape. iOS ignores both, harmlessly.
    const el = document.documentElement;
    el.requestFullscreen?.({ navigationUI: 'hide' }).then(() => screen.orientation?.lock?.('landscape')).catch(() => {});
  };
  if (coarse()) { touch.on = true; root.classList.add('on'); }
  addEventListener('pointerdown', e => { if (e.pointerType === 'touch') enable(); }, { capture: true });
  addEventListener('keydown', () => { if (touch.on && !coarse()) { touch.on = false; root.classList.remove('on'); } });
  addEventListener('touchmove', e => e.preventDefault(), { passive: false });

  touch.update = () => {
    if (!touch.on) return;
    const portrait = innerHeight > innerWidth * 1.05;
    rot.classList.toggle('on', portrait);
    if (portrait && game.mode === 'play' && !game.menu && !game.film) game.openMenu('pause');
    root.classList.toggle('film', !!game.film || !!game.inIntro || !!game.handoff);
    root.classList.toggle('menu', !game.film && !game.handoff && (game.mode !== 'play' || !!game.menu));
    tip.classList.toggle('on', !tipOff && game.mode === 'title' && !portrait);
  };
}

// Touch wording for on-screen help that names keyboard keys.
const SWAPS = [
  [/A\/D or arrows to move\. Hold Space/g, '◀ ▶ to move. Hold JUMP'],
  [/Right-click it or hover and press E to extend it/g, 'Tap it to extend it'],
  [/Right-click or press E to extend it both ways/g, 'Tap a line to extend it both ways'],
  [/Right-click line {3}· {3}hover \+ E/g, 'Tap a line'],
  [/then right-click it/g, 'then tap it'],
  [/Press Q to drop from a ramp/g, 'Hold ▼ and tap JUMP to drop from a ramp'],
  [/Press Q/g, 'Tap ⌫'],
  [/Q (erases|undoes)/g, '⌫ $1'],
  [/Q · UNDO/g, '⌫ · UNDO'],
  [/H gives/g, '? gives'],
  [/^H · clue$/g, '? · clue'],
  [/↓ \/ S {3}/g, '▼  '],
  [/takes ↓/g, 'takes ▼'],
  [/^PRESS ANY KEY$/gi, 'TAP TO START'],
  [/ENTER ▸ NEXT LINE {3}· {3}HOLD X ▸ SKIP ALL/g, 'TAP ▸ NEXT LINE   ·   HOLD SKIP ▸ SKIP ALL'],
  [/Enter: next {3}Hold X: skip/g, 'Tap: next   Hold SKIP: skip'],
];
export function touchText(s) {
  if (!touch.on || typeof s !== 'string' || !/[A-Z↓]/.test(s)) return s;
  for (const [re, to] of SWAPS) s = s.replace(re, to);
  return s;
}
