/* =========================================================
   HRI FX ENGINE — everything moves, everything reacts.
   ========================================================= */
(() => {
const touch = matchMedia('(hover:none)').matches;
const reduce = matchMedia('(prefers-reduced-motion:reduce)').matches;
const GLYPHS = '∑∫∂∇πψλΩ∞≈≡∀∃ℵζφθΔ√∮⊗⊕ℏ∈⊂';
const SCR = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789∑∂∇πψλΩζφ#%&*+=<>/';
const COLS = ['124,196,255','199,155,255','255,207,122','141,255,180'];
const $ = (s, r=document) => r.querySelector(s), $$ = (s, r=document) => [...r.querySelectorAll(s)];
const lerp = (a,b,t) => a+(b-a)*t;
window.HRI = window.HRI || {};

/* ---------- WebGL fullscreen-shader helper (used by pages) ---------- */
HRI.shader = (canvas, frag, opts={}) => {
  const gl = canvas.getContext('webgl', {premultipliedAlpha:false, antialias:false});
  if (!gl) return null;
  const vs = 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}';
  const fs = 'precision highp float;uniform float t;uniform vec2 res;uniform vec2 mouse;uniform float scroll;uniform float boost;\n' + frag;
  const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) console.warn(gl.getShaderInfoLog(s)); return s; };
  const pr = gl.createProgram(); gl.attachShader(pr, sh(gl.VERTEX_SHADER, vs)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(pr); gl.useProgram(pr);
  const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1,1,-1,-1,1,1,1]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(pr, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  const U = n => gl.getUniformLocation(pr, n), ut = U('t'), ur = U('res'), um = U('mouse'), us = U('scroll'), ub = U('boost'); let bo = 0;
  const scale = opts.scale || 1; let vis = false, m = [.5,.5], tm = [.5,.5];
  new IntersectionObserver(e => vis = e[0].isIntersecting).observe(canvas);
  canvas.addEventListener('pointermove', e => { const r = canvas.getBoundingClientRect(); tm = [(e.clientX-r.left)/r.width, 1-(e.clientY-r.top)/r.height]; });
  if (opts.globalMouse) addEventListener('pointermove', e => { tm = [e.clientX/innerWidth, 1-e.clientY/innerHeight]; });
  const fit = () => { const r = canvas.getBoundingClientRect(), d = Math.min(devicePixelRatio,2)*scale; canvas.width = r.width*d|0; canvas.height = r.height*d|0; gl.viewport(0,0,canvas.width,canvas.height); };
  fit(); addEventListener('resize', fit);
  const t0 = performance.now();
  (function loop(now){ requestAnimationFrame(loop); if (!vis) return;
    m = [lerp(m[0],tm[0],.06), lerp(m[1],tm[1],.06)];
    gl.uniform1f(ut, (now-t0)/1000); gl.uniform2f(ur, canvas.width, canvas.height); gl.uniform2f(um, m[0], m[1]); gl.uniform1f(us, scrollY); bo = lerp(bo, opts.boost ? opts.boost() : 0, .05); gl.uniform1f(ub, bo);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); })(t0);
  return gl;
};

/* ---------- PRELOADER ---------- */
const first = !sessionStorage.getItem('hri-seen');
if (!reduce) {
  const pre = document.createElement('div'); pre.id = 'pre';
  pre.innerHTML = `<div class="pre-grid"></div><div class="pre-eq"></div><div class="pre-core"><svg viewBox="0 0 120 120"><circle cx="60" cy="60" r="56"/><ellipse cx="60" cy="60" rx="56" ry="21" transform="rotate(60 60 60)"/><ellipse cx="60" cy="60" rx="56" ry="21" transform="rotate(-60 60 60)"/><ellipse cx="60" cy="60" rx="56" ry="21"/><circle class="nuc" cx="60" cy="60" r="6"/></svg><div class="pre-n">000</div><div class="pre-l">INITIALIZING FIELD EQUATIONS</div></div><div class="pre-bar"><i></i></div>`;
  document.body.prepend(pre); document.documentElement.classList.add('loading');
  const eq = $('.pre-eq', pre), n = $('.pre-n', pre), bar = $('.pre-bar i', pre), lab = $('.pre-l', pre);
  const lines = ['∇·E = ρ/ε₀','∇×B = μ₀J + μ₀ε₀∂E/∂t','iℏ∂ψ/∂t = Ĥψ','ζ(s) = Σ n⁻ˢ','eⁱπ + 1 = 0','F = q(E + v×B)','S = −k Σ p ln p','∮ ω = ∫ dω','Γ(n) = (n−1)!','xₙ₊₁ = r xₙ(1 − xₙ)','Rμν − ½R gμν = 8πTμν','dx/dt = σ(y − x)'];
  const labels = ['INITIALIZING FIELD EQUATIONS','SOLVING ENDGAMES','ACCELERATING PARTICLES','CHECKING PROOFS','COLLAPSING WAVEFUNCTIONS','READY'];
  let k = 0, dur = first ? 2300 : 700, st = performance.now();
  const iv = setInterval(() => { const s = document.createElement('div'); s.textContent = lines[k++ % lines.length];
    s.style.cssText = `left:${Math.random()*80+5}%;top:${Math.random()*85+5}%;font-size:${12+Math.random()*22}px`; eq.appendChild(s); setTimeout(()=>s.remove(), 1600); }, 90);
  (function tick(){ const p = Math.min(1, (performance.now()-st)/dur), e = 1-Math.pow(1-p,3);
    n.textContent = String(Math.round(e*100)).padStart(3,'0'); bar.style.transform = `scaleX(${e})`; lab.textContent = labels[Math.min(labels.length-1, e*labels.length|0)];
    if (p < 1) setTimeout(tick, 16);
    else { clearInterval(iv); pre.classList.add('done'); document.documentElement.classList.remove('loading'); sessionStorage.setItem('hri-seen','1');
      setTimeout(() => { pre.remove(); document.dispatchEvent(new Event('hri:ready')); }, 1100); } })();
} else setTimeout(() => document.dispatchEvent(new Event('hri:ready')), 0);

/* ---------- FX CANVAS (trail, bursts, shockwaves) ---------- */
const fx = document.createElement('canvas'); fx.id = 'fx'; document.body.appendChild(fx);
const fc = fx.getContext('2d'); let FW, FH;
const fitfx = () => { const d = Math.min(devicePixelRatio,2); FW = innerWidth; FH = innerHeight; fx.width = FW*d; fx.height = FH*d; fc.setTransform(d,0,0,d,0,0); };
fitfx(); addEventListener('resize', fitfx);
const parts = [], waves = [], trail = [];
HRI.burst = (x, y, n=26, power=1) => {
  for (let i=0;i<n;i++){ const a = Math.random()*Math.PI*2, s = (2+Math.random()*6)*power;
    parts.push({x,y,vx:Math.cos(a)*s,vy:Math.sin(a)*s-2*power,g:GLYPHS[Math.random()*GLYPHS.length|0],c:COLS[Math.random()*4|0],life:1,rot:Math.random()*6,vr:(Math.random()-.5)*.3,sz:10+Math.random()*16}); }
  waves.push({x,y,r:0,life:1,c:COLS[Math.random()*4|0]});
};
let mx = innerWidth/2, my = innerHeight/2, cx = mx, cy = my, lastMove = 0;
addEventListener('pointermove', e => { mx = e.clientX; my = e.clientY; lastMove = performance.now(); if(!touch) trail.push({x:mx,y:my,life:1}); });
addEventListener('pointerdown', e => { if (e.button === 0) HRI.burst(e.clientX, e.clientY, e.target.closest('a,button,.btn') ? 40 : 18, e.target.closest('a,button,.btn') ? 1.3 : .8); });
(function fxloop(){ requestAnimationFrame(fxloop); fc.clearRect(0,0,FW,FH);
  // trail ribbon
  for (let i=trail.length-1;i>=0;i--){ trail[i].life -= .045; if (trail[i].life<=0) trail.splice(i,1); }
  if (trail.length > 2) { fc.lineCap='round';
    for (let i=1;i<trail.length;i++){ const a = trail[i-1], b = trail[i]; fc.strokeStyle = `rgba(${COLS[(i>>3)%3]},${b.life*.55})`; fc.lineWidth = b.life*5;
      fc.beginPath(); fc.moveTo(a.x,a.y); fc.lineTo(b.x,b.y); fc.stroke(); } }
  for (let i=waves.length-1;i>=0;i--){ const w = waves[i]; w.r += 9*w.life+2; w.life -= .025;
    fc.strokeStyle = `rgba(${w.c},${w.life})`; fc.lineWidth = 2*w.life; fc.beginPath(); fc.arc(w.x,w.y,w.r,0,7); fc.stroke();
    fc.strokeStyle = `rgba(255,255,255,${w.life*.4})`; fc.beginPath(); fc.arc(w.x,w.y,w.r*.6,0,7); fc.stroke();
    if (w.life<=0) waves.splice(i,1); }
  fc.textAlign='center'; fc.textBaseline='middle';
  for (let i=parts.length-1;i>=0;i--){ const p = parts[i]; p.vy += .18; p.vx *= .985; p.x += p.vx; p.y += p.vy; p.rot += p.vr; p.life -= .014;
    if (p.life<=0){ parts.splice(i,1); continue; }
    fc.save(); fc.translate(p.x,p.y); fc.rotate(p.rot); fc.font = `${p.sz}px "Instrument Serif",serif`; fc.fillStyle = `rgba(${p.c},${p.life})`;
    fc.shadowColor = `rgba(${p.c},1)`; fc.shadowBlur = 12; fc.fillText(p.g,0,0); fc.restore(); }
})();

/* ---------- CUSTOM CURSOR ---------- */
if (!touch) {
  document.documentElement.classList.add('has-cursor');
  const ring = document.createElement('div'); ring.className = 'cur-ring'; ring.innerHTML = '<span></span>';
  const dot = document.createElement('div'); dot.className = 'cur-dot';
  const coord = document.createElement('div'); coord.className = 'cur-coord';
  document.body.append(ring, dot, coord);
  const lab = ring.firstChild; let rs = 1, trs = 1, rx = mx, ry = my;
  (function cl(){ requestAnimationFrame(cl); rx = lerp(rx,mx,.16); ry = lerp(ry,my,.16); rs = lerp(rs,trs,.15);
    const v = Math.min(1, Math.hypot(mx-rx,my-ry)/80), ang = Math.atan2(my-ry,mx-rx);
    ring.style.transform = `translate(${rx}px,${ry}px) rotate(${ang}rad) scale(${rs*(1+v*.5)},${rs*(1-v*.25)})`;
    lab.style.transform = `rotate(${-ang}rad)`;
    dot.style.transform = `translate(${mx}px,${my}px)`;
    coord.style.transform = `translate(${mx+18}px,${my+18}px)`;
    coord.textContent = `x ${String(mx|0).padStart(4,'0')} · y ${String(my|0).padStart(4,'0')}`; })();
  document.addEventListener('pointerover', e => { const t = e.target.closest('a,button,[data-cursor],.tilt');
    if (t) { trs = t.matches('.tilt,[data-cursor]') ? 2.6 : 1.9; lab.textContent = t.dataset.cursor || (t.matches('a,button') ? '' : 'LOOK'); ring.classList.add('hot'); }
    else { trs = 1; lab.textContent = ''; ring.classList.remove('hot'); } });
  addEventListener('pointerdown', () => ring.classList.add('down')); addEventListener('pointerup', () => ring.classList.remove('down'));
  document.addEventListener('mouseleave', () => { ring.style.opacity = dot.style.opacity = coord.style.opacity = 0; });
  document.addEventListener('mouseenter', () => { ring.style.opacity = dot.style.opacity = coord.style.opacity = ''; });
}

/* ---------- MAGNETIC BUTTONS ---------- */
if (!touch) $$('.btn,.pill,.links a,.mark,[data-magnetic]').forEach(el => {
  if (!el.querySelector('.mag')) el.innerHTML = `<span class="mag">${el.innerHTML}</span>`;
  const inner = el.firstElementChild;
  el.addEventListener('pointermove', e => { const r = el.getBoundingClientRect(), x = e.clientX-r.left-r.width/2, y = e.clientY-r.top-r.height/2;
    el.style.transform = `translate(${x*.3}px,${y*.4}px)`; inner.style.transform = `translate(${x*.15}px,${y*.2}px)`;
    el.style.setProperty('--mx', (e.clientX-r.left)+'px'); el.style.setProperty('--my', (e.clientY-r.top)+'px'); });
  el.addEventListener('pointerleave', () => { el.style.transform = ''; inner.style.transform = ''; });
});

/* ---------- TEXT SCRAMBLE ---------- */
HRI.scramble = (el, final) => {
  final = final ?? el.dataset.text ?? el.textContent; el.dataset.text = final;
  let f = 0; cancelAnimationFrame(el._sr);
  const step = () => { let out = ''; for (let i=0;i<final.length;i++){ const ch = final[i];
      out += (ch === ' ' || i < f/2) ? ch : SCR[Math.random()*SCR.length|0]; }
    el.textContent = out; if (f++/2 < final.length) el._sr = requestAnimationFrame(step); else el.textContent = final; };
  step();
};
const scrSel = '.label,.eyebrow,.chip,.num,.cap,.links a .mag,.t,footer h5,.toc a,.coords,.hint,.person .role,.life li span,.field .i,.stat .k';
$$(scrSel).forEach(el => { if (el.children.length) return;
  el.addEventListener('pointerenter', () => HRI.scramble(el)); });
const sio = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting){ HRI.scramble(e.target); sio.unobserve(e.target); } }), {threshold:.6});
$$('.chip,.num,.cap,.t,.field .i,.coords').forEach(el => { if (!el.children.length) sio.observe(el); });

/* ---------- SPLIT HEADINGS (letters fly in, wave on hover) ---------- */
const split = el => { let i = 0;
  const walk = node => { [...node.childNodes].forEach(c => {
    if (c.nodeType === 3) { const frag = document.createDocumentFragment();
      c.textContent.split(/(\s+)/).forEach(w => { if (!w) return; if (/^\s+$/.test(w)) { frag.appendChild(document.createTextNode(' ')); return; }
        const ws = document.createElement('span'); ws.className = 'wd';
        [...w].forEach(ch => { const s = document.createElement('span'); s.className = 'ch'; s.textContent = ch; s.style.setProperty('--i', i++); ws.appendChild(s); });
        frag.appendChild(ws); });
      c.replaceWith(frag); }
    else if (c.nodeType === 1 && c.tagName === 'EM') { c.classList.add('ch','emch'); c.style.setProperty('--i', i++); i += 4; }
    else if (c.nodeType === 1 && c.tagName !== 'BR') walk(c); }); };
  walk(el); el.classList.add('split');
  el.addEventListener('pointerenter', () => { el.classList.remove('wave'); void el.offsetWidth; el.classList.add('wave'); });
};
$$('h1,h2,.chapter h3,.field h4,.person h3,.article h3').forEach(split);
const hio = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting){ e.target.classList.add('lit'); hio.unobserve(e.target); } }), {threshold:.2});
const armHeads = () => $$('.split').forEach(el => hio.observe(el));
document.addEventListener('hri:ready', armHeads); if (reduce) armHeads();

/* ---------- TILT + GLARE ---------- */
$$('.tilt').forEach(el => { const g = document.createElement('i'); g.className = 'glare'; el.appendChild(g);
  el.addEventListener('pointermove', e => { const r = el.getBoundingClientRect(), x = (e.clientX-r.left)/r.width, y = (e.clientY-r.top)/r.height;
    el.style.transform = `perspective(1000px) rotateX(${(.5-y)*14}deg) rotateY(${(x-.5)*18}deg) scale(1.02)`;
    el.style.setProperty('--gx', x*100+'%'); el.style.setProperty('--gy', y*100+'%'); });
  el.addEventListener('pointerleave', () => el.style.transform = ''); });

/* ---------- SCROLL: progress, velocity skew, parallax ---------- */
const prog = document.createElement('div'); prog.id = 'prog'; prog.innerHTML = '<i></i><b>∫₀ 0%</b>'; document.body.appendChild(prog);
const pbar = prog.firstChild, ptxt = prog.lastChild;
let lastY = scrollY, vel = 0;
const par = $$('[data-speed]'), skew = $$('.marquee .track,.skew');
(function sl(){ requestAnimationFrame(sl);
  const y = scrollY, max = document.documentElement.scrollHeight - innerHeight, p = max > 0 ? y/max : 0;
  vel = lerp(vel, y - lastY, .12); lastY = y;
  pbar.style.transform = `scaleY(${p})`; ptxt.textContent = `∫₀ ${Math.round(p*100)}%`;
  skew.forEach(s => s.style.setProperty('--skew', Math.max(-12, Math.min(12, vel*.4)) + 'deg'));
  document.documentElement.style.setProperty('--vel', Math.min(1, Math.abs(vel)/40));
  par.forEach(el => { const r = el.getBoundingClientRect(); el.style.translate = `0 ${(r.top + r.height/2 - innerHeight/2) * +el.dataset.speed}px`; });
})();

/* ---------- FLOATING EQUATION FIELD (fixed background) ---------- */
const bg = document.createElement('div'); bg.id = 'eqbg';
const EQS = ['∫ e⁻ˣ² dx = √π','ζ(2) = π²/6','∇²φ = 0','det(A − λI) = 0','ψ(x, t)','∮ f(z) dz = 2πi Σ Res','H = p²/2m + V','a² + b² = c²','χ = V − E + F','∂μ Fμν = Jν','(1 + 1/n)ⁿ → e','P(A | B)','ℵ₀ < 2^ℵ₀','φ = (1 + √5)/2','π₁(S¹) ≅ ℤ','⟨ψ | Ĥ | ψ⟩','Γ(½) = √π','SO(3)','eⁱᶿ = cos θ + i sin θ','∇ × E = −∂B/∂t'];
for (let i=0;i<18;i++){ const s = document.createElement('span'); s.textContent = EQS[i % EQS.length];
  s.style.cssText = `left:${Math.random()*96}%;top:${Math.random()*100}%;font-size:${13+Math.random()*20}px;--d:${.05+Math.random()*.35};animation-delay:${-Math.random()*30}s;animation-duration:${20+Math.random()*30}s`; bg.appendChild(s); }
document.body.prepend(bg);
addEventListener('scroll', () => bg.style.setProperty('--sy', scrollY), {passive:true});

/* ---------- PAGE WIPE TRANSITIONS ---------- */
const wipe = document.createElement('div'); wipe.id = 'wipe'; wipe.innerHTML = '<i></i><i></i><i></i><i></i><i></i>'; document.body.appendChild(wipe);
document.addEventListener('click', e => { const a = e.target.closest('a'); if (!a) return; const u = new URL(a.href, location.href);
  if (u.origin !== location.origin || u.pathname === location.pathname || a.target === '_blank' || e.metaKey || e.ctrlKey) return;
  e.preventDefault(); wipe.classList.add('in'); setTimeout(() => location.href = a.href, 750); });
addEventListener('pageshow', () => wipe.classList.remove('in'));

/* ---------- KONAMI: PROOF MODE ---------- */
const kon = 'ArrowUp,ArrowUp,ArrowDown,ArrowDown,ArrowLeft,ArrowRight,ArrowLeft,ArrowRight,b,a'.split(','); let ki = 0;
addEventListener('keydown', e => { ki = e.key === kon[ki] ? ki+1 : 0; if (ki === kon.length){ ki = 0;
  document.documentElement.classList.add('proof'); const q = document.createElement('div'); q.id = 'qed'; q.textContent = '∎ Q.E.D.'; document.body.appendChild(q);
  for (let i=0;i<12;i++) setTimeout(() => HRI.burst(Math.random()*innerWidth, Math.random()*innerHeight, 40, 1.6), i*120);
  setTimeout(() => { document.documentElement.classList.remove('proof'); q.remove(); }, 5000); } });

/* ---------- NAV ---------- */
const nav = $('#nav'); if (nav) addEventListener('scroll', () => nav.classList.toggle('solid', scrollY > 60), {passive:true});
/* reveal */
const rio = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting){ e.target.classList.add('in'); rio.unobserve(e.target); } }), {threshold:.12});
const armRv = () => $$('.rv').forEach(el => rio.observe(el));
document.addEventListener('hri:ready', armRv); if (reduce) armRv();
/* clock in nav corner */
const clk = document.createElement('div'); clk.id = 'clock'; document.body.appendChild(clk);
setInterval(() => { const d = new Date(); clk.textContent = `TORONTO ${d.toLocaleTimeString('en-CA',{hour12:false,timeZone:'America/Toronto'})} · t = ${(performance.now()/1000).toFixed(2)}s`; }, 50);
})();
