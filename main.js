(() => {
'use strict';
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const root = document.documentElement;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, k) => a + (b - a) * k;
const MONO = 'ui-monospace, Menlo, Consolas, monospace';
const COBALT = '#1c12c4';
const hash = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
const resizers = [];
const cssVar = n => getComputedStyle(root).getPropertyValue(n).trim();

function fit(canvas) {
  const r = canvas.getBoundingClientRect(), d = Math.min(devicePixelRatio || 1, 2);
  const w = canvas.offsetWidth || r.width, h = canvas.offsetHeight || r.height;
  canvas.width = Math.round(w * d); canvas.height = Math.round(h * d);
  const ctx = canvas.getContext('2d'); ctx.setTransform(d, 0, 0, d, 0, 0);
  return { ctx, w, h };
}
// Run fn at ~30fps, only while el is on screen.
function whileVisible(el, fn) {
  let on = false, last = 0, raf = 0;
  const tick = now => { if (!on) return; if (now - last > 30) { fn(now); last = now; } raf = requestAnimationFrame(tick); };
  new IntersectionObserver(([e]) => {
    if (still) { if (e.isIntersecting) fn(performance.now()); return; }
    cancelAnimationFrame(raf); on = e.isIntersecting; if (on) raf = requestAnimationFrame(tick);
  }).observe(el);
}
const pointer = { x: -999, y: -999 };
addEventListener('pointermove', e => { pointer.x = e.clientX; pointer.y = e.clientY; }, { passive: true });

/* ---------- The ASCII sun ---------- */
function drawSun(ctx, o) {
  const { cx, cy, R, cell, time, moon, look, near, scale = 1 } = o;
  if (scale < .05) return;
  const S = R * scale, reach = S * 1.62, n = Math.ceil(reach / cell);
  const name = 'SURYA', spark = ['*', '+', 'x', '*', '.'];
  ctx.font = `700 ${cell * 1.05}px ${MONO}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const blink = !moon && (time % 4300) < 140;
  for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) {
    const px = i * cell, py = j * cell, d = Math.hypot(px, py) / S;
    if (d > 1.62) continue;
    let block = null, ch = '', col = '';
    if (d <= 1) {
      const u = px / S, v = py / S;
      const shade = clamp(.5 + (u * .5 + v * .7) + Math.sin(time / 900 + i * .5 + j * .3) * .12, 0, 1);
      block = moon ? (shade > .8 ? '#cdb3ff' : '#fff3b8') : (shade > .82 ? '#ffad14' : '#ffd21f');
      col = moon ? '#b79cff' : '#ff7a2f';
      ch = name[((i + j * 2) % 5 + 5) % 5];
      const ex = Math.abs(u) - .33, ey = v + .16;
      if (moon || blink) { if (Math.abs(ex) < .13 && Math.abs(ey - .04 - (moon ? .05 - ex * ex * 5 : 0)) < .045) block = COBALT; }
      else {
        const lx = u - (u < 0 ? -.33 : .33) - look.x * .07, ly = v + .16 - look.y * .07;
        if ((lx * lx) / .0075 + (ly * ly) / .021 < 1) block = COBALT;
      }
      const sd = Math.hypot(u, v - .02), open = Math.max(.035, cell / S * .62) + near * .05;
      if (v > .2 && Math.abs(sd - .5) < open && Math.abs(u) < .42) block = COBALT;
      if (Math.hypot(Math.abs(u) - .6, v - .14) < .115) { block = '#ff7fb5'; col = '#ff4f9a'; }
      if (block === COBALT) ch = '';
    } else if (!moon) {
      const a = Math.atan2(py, px) + time / 9000, k = 14 / (Math.PI * 2);
      const f = a * k, idx = Math.round(f), off = Math.abs(f - idx);
      const len = 1.36 + .1 * Math.sin(time / 500 + idx * 1.9) + near * .12 + (idx % 2 ? .08 : 0);
      if (d > 1.1 && d < len && off < .27 * (1 - (d - 1.1) / .75)) {
        block = d < 1.24 ? '#ffd21f' : null; col = d < 1.24 ? '#ff7a2f' : '#fff';
        ch = spark[(Math.abs(idx) + Math.floor(d * 9)) % 5];
      }
    }
    if (!block && !ch) continue;
    let x = cx + px, y = cy + py;
    if (o.mouse) { // letters step aside for the cursor
      const dx = x - o.mouse.x, dy = y - o.mouse.y, m = Math.hypot(dx, dy);
      if (m < 72 && m > 0) { const p = (1 - m / 72) ** 2 * 26; x += dx / m * p; y += dy / m * p; }
    }
    if (block) { ctx.fillStyle = block; ctx.fillRect(x - cell / 2, y - cell / 2, cell + .6, cell + .6); }
    if (ch) { ctx.fillStyle = col; ctx.fillText(ch, x, y + cell * .06); }
  }
}

/* ---------- Hero: sky, sun, hill, flowers ---------- */
const hero = $('#home'), sky = $('#sky'), handle = $('#sun'), hint = $('#hint');
const TIMES = ['Morning', 'Noon', 'Golden hour', 'Night'];
const SKY = [[255, 159, 208], [111, 208, 255], [255, 138, 69], [28, 18, 150]];
let H = fit(sky), phase = still ? 0 : -.5, goal = 0, dragging = false, heroT = 0, nearK = 0, look = { x: 0, y: 0 };
const flowers = [];
const PETALS = ['#ff4f9a', '#ffffff', '#ff7a2f', '#cdb3ff', '#ffd83a'];
const cellSize = () => H.w < 700 ? 8 : 11;
const hillTop = x => {
  const base = H.w < 700 ? 88 : 116, k = H.w < 700 ? .6 : 1;
  return H.h - base - Math.sin(x / 210 + 1.2) * 20 * k - Math.sin(x / 90) * 6 * k;
};
const plant = (x, c, born) => { flowers.push({ x, c, born, tall: 3 + Math.floor(Math.random() * 3) }); if (flowers.length > 60) flowers.shift(); };
[.45, .51, .56, .61, .89, .93, .97].forEach((f, i) => plant(f, PETALS[i % 5], 0));

const mod4 = p => ((p % 4) + 4) % 4;
function sunState() {
  const p = mod4(phase), small = H.w < 700;
  const R = small ? 84 : clamp(Math.min(H.w * .135, H.h * .215), 110, 230);
  // height keyframes: morning, noon, golden, set, night, set, morning
  const below = H.h + R * 1.8;
  const keys = [[0, .47], [1, .39], [2, .5], [2.5, null], [3, .4], [3.5, null], [4, .47]];
  let y = 0, scale = 1;
  for (let i = 0; i < keys.length - 1; i++) if (p >= keys[i][0] && p <= keys[i + 1][0]) {
    const k = (p - keys[i][0]) / (keys[i + 1][0] - keys[i][0]), e = k * k * (3 - 2 * k);
    const val = v => v === null ? below : v * H.h;
    if (small) { y = 200; scale = lerp(keys[i][1] === null ? 0 : 1, keys[i + 1][1] === null ? 0 : 1, e); }
    else y = lerp(val(keys[i][1]), val(keys[i + 1][1]), e);
  }
  const sway = p > 3.5 ? p - 4 : Math.min(p, 2.5);
  return { R, y, scale, x: small ? H.w / 2 + (sway - 1) * 16 : H.w * .77 + (sway - 1) * H.w * .02, moon: p > 2.5 && p < 3.5 };
}
function skyColor() {
  const p = mod4(phase), a = Math.floor(p), k = p - a, A = SKY[a % 4], B = SKY[(a + 1) % 4];
  return `rgb(${A.map((v, i) => Math.round(lerp(v, B[i], k))).join()})`;
}
function drawHero(now) {
  const { ctx, w, h } = H, cell = cellSize(), box = hero.getBoundingClientRect();
  const dt = clamp((now - heroT) / 1000, 0, .2); heroT = now;
  if (!dragging) phase = still ? goal : Math.abs(goal - phase) < .002 ? goal : phase + clamp((goal - phase) * (1 - Math.exp(-dt * 3.4)), -dt * 1.4, dt * 1.4);
  if (!dragging && phase === goal && goal >= 4) { phase -= 4; goal -= 4; }
  const s = sunState(), mx = pointer.x - box.left, my = pointer.y - box.top;
  const dist = Math.hypot(mx - s.x, my - s.y);
  nearK = lerp(nearK, dragging || dist < s.R * 1.2 ? 1 : 0, .15);
  const L = pointer.x < 0 ? { x: -.6, y: .5 } : { x: clamp((mx - s.x) / 300, -1, 1), y: clamp((my - s.y) / 300, -1, 1) };
  look = { x: lerp(look.x, L.x, .2), y: lerp(look.y, L.y, .2) };

  ctx.fillStyle = skyColor(); ctx.fillRect(0, 0, w, h);
  const nightK = clamp(1 - Math.abs(mod4(phase) - 3) * 2, 0, 1);
  ctx.font = `700 ${cell * 1.3}px ${MONO}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  if (nightK > 0) for (let i = 0; i < 110; i++) {
    const sx = hash(i, 1) * w, sy = hash(i, 2) * h * .82;
    if (w < 700 ? sy > 316 : sx < w * .6 && sy > h * .16) continue; // keep the words clear
    ctx.globalAlpha = nightK * (.45 + .55 * Math.abs(Math.sin(now / 1300 + i)));
    ctx.fillStyle = i % 5 ? '#fff3b8' : '#ff9fd0';
    ctx.fillText('*+.'[i % 3], sx, sy);
  }
  ctx.globalAlpha = 1;
  drawSun(ctx, { cx: s.x, cy: s.y, R: s.R, cell, time: still ? 1000 : now, moon: s.moon, look, near: nearK, scale: s.scale, mouse: dragging ? null : { x: mx, y: my } });

  // flowers stand behind the front of the hill
  for (const f of flowers) {
    const fx = Math.round(f.x * w / cell) * cell, grow = still ? 1 : clamp((now - f.born) / 500, 0, 1);
    const tall = Math.max(1, Math.round((f.tall + 2) * grow)), y0 = hillTop(fx);
    const lean = still ? 0 : Math.round(Math.sin(now / 1100 + fx) * .8);
    ctx.fillStyle = nightK > .5 ? '#0c8f5a' : '#0f9f58';
    for (let k = 0; k < tall; k++) ctx.fillRect(fx + (k > tall / 2 ? lean * cell / 2 : 0), y0 - k * cell, cell, cell + .5);
    if (grow < .6) continue;
    const tx = fx + lean * cell / 2, ty = y0 - tall * cell;
    ctx.fillStyle = f.c;
    [[0, -1], [-1, 0], [1, 0], [0, 1]].forEach(([a, b]) => ctx.fillRect(tx + a * cell, ty + b * cell, cell + .5, cell + .5));
    ctx.fillStyle = f.c === '#ffd83a' ? '#ff7a2f' : '#ffd21f'; ctx.fillRect(tx, ty, cell, cell);
  }
  // the hill, with grass that leans away from the cursor
  const dark = nightK > .5, green = cssVar('--hill') || '#1fcb74';
  ctx.font = `700 ${cell * 1.1}px ${MONO}`;
  for (let i = 0; i * cell < w + cell; i++) {
    const x = i * cell, top = Math.floor(hillTop(x) / cell) * cell;
    ctx.fillStyle = green; ctx.fillRect(x, top, cell + .6, h - top);
    const push = Math.abs(x - mx) < 90 && my > top - 80 ? Math.sign(x - mx) : 0;
    const wind = push || Math.round(Math.sin(now / 1000 + x / 130) * 1.1);
    ctx.fillText(wind < 0 ? '\\' : wind > 0 ? '/' : '|', x + cell / 2, top - cell * .35);
    ctx.fillStyle = dark ? '#0a7a4c' : '#12b061';
    for (let y = top + cell, j = 0; y < h; y += cell, j++) {
      const r = hash(i, j); if (r > .45) continue;
      ctx.fillText(r < .15 ? 'v' : r < .3 ? '"' : ',', x + cell / 2, y + cell / 2);
    }
  }
  const D = s.R * 2;
  handle.style.width = handle.style.height = D + 'px';
  handle.style.transform = `translate(${s.x - s.R}px,${s.y - s.R}px)`;
  hint.style.transform = `translate(${s.x}px,${s.y + s.R * (H.w < 700 ? 1.3 : 1.62)}px) translateX(-50%)`;
}
function setGoal(g) {
  goal = g; const i = mod4(Math.round(g));
  root.dataset.time = ['morning', 'noon', 'golden', 'night'][i];
  handle.setAttribute('aria-valuenow', i); handle.setAttribute('aria-valuetext', TIMES[i]);
  hint.classList.add('gone');
  drawEdges();
  if (still) { drawHero(1000); drawSunset(1000); }
}
let grab = null;
handle.addEventListener('pointerdown', e => {
  grab = { x: e.clientX, phase, moved: false }; handle.setPointerCapture(e.pointerId);
});
handle.addEventListener('pointermove', e => {
  if (!grab) return;
  const dx = e.clientX - grab.x; if (Math.abs(dx) > 6) grab.moved = true;
  if (grab.moved) { dragging = true; phase = grab.phase + dx / (H.w < 700 ? 130 : 240); if (still) drawHero(1000); }
});
const drop = () => {
  if (!grab) return;
  if (grab.moved) setGoal(Math.round(phase)); else setGoal(Math.round(goal) + 1);
  dragging = false; grab = null;
};
handle.addEventListener('pointerup', drop);
handle.addEventListener('pointercancel', () => { if (grab && grab.moved) setGoal(Math.round(phase)); dragging = false; grab = null; });
handle.addEventListener('keydown', e => {
  const d = { ArrowRight: 1, ArrowUp: 1, Enter: 1, ' ': 1, ArrowLeft: -1, ArrowDown: -1 }[e.key];
  if (d) { e.preventDefault(); setGoal(Math.round(goal) + d); }
});
hero.addEventListener('click', e => {
  if (e.target !== sky) return;
  const b = hero.getBoundingClientRect(), x = e.clientX - b.left;
  if (e.clientY - b.top > hillTop(x) - 48) {
    plant(x / H.w, PETALS[Math.floor(Math.random() * 5)], performance.now()); if (still) drawHero(1000);
  }
});
whileVisible(hero, drawHero);

/* ---------- Contact: the sun sets ---------- */
const sunset = $('#sunset'); let Z = fit(sunset);
function drawSunset(now) {
  const { ctx, w, h } = Z, b = sunset.getBoundingClientRect(), R = Math.min(h * .5, w * .3, 190), cell = cellSize();
  const cx = w / 2, cy = h * .98 - R * .3, mx = pointer.x - b.left, my = pointer.y - b.top, near = Math.hypot(mx - cx, my - cy) < R * 1.2 ? 1 : 0;
  ctx.clearRect(0, 0, w, h);
  drawSun(ctx, { cx, cy, R, cell, time: still ? 1000 : now, moon: root.dataset.time === 'night', near,
    look: { x: clamp((mx - cx) / 400, -1, 1), y: clamp((my - cy) / 400, -1, 1) }, mouse: { x: mx, y: my } });
  ctx.fillStyle = cssVar('--hill');
  for (let i = 0; i * cell < w + cell; i++) {
    const x = i * cell, top = Math.floor((h - 36 - Math.sin(x / 170) * 14) / cell) * cell;
    ctx.fillRect(x, top, cell + .6, h - top);
    ctx.fillRect(x + cell * .35, top - (hash(i, 4) * 2 | 0) * cell * .5, cell * .3, cell);
  }
}
whileVisible(sunset, drawSunset);

/* ---------- Pixel edges between bands ---------- */
function drawEdges() {
  $$('.dither').forEach((c, n) => {
    const { ctx, w, h } = fit(c), s = 12, rows = Math.ceil(h / s);
    ctx.fillStyle = cssVar(c.dataset.from);
    for (let j = 0; j < rows; j++) for (let i = 0; i * s < w; i++)
      if (hash(i + n * 31, j) > (j + .4) / rows) ctx.fillRect(i * s, j * s, s + .5, s + .5);
  });
}
drawEdges();

/* ---------- Nav ---------- */
const links = $$('.nav a'), secs = links.map(a => $(a.getAttribute('href')));
function markNav() {
  let k = 0; secs.forEach((s, i) => { if (s.getBoundingClientRect().top < innerHeight * .4) k = i; });
  if (innerHeight + scrollY > document.body.scrollHeight - 4) k = secs.length - 1;
  links.forEach((a, i) => i === k ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current'));
}
addEventListener('scroll', markNav, { passive: true }); markNav();

/* ---------- Instruments. Sound only ever starts from a press. ---------- */
let AC, out; const cache = {};
function audio() {
  if (!AC) { AC = new (window.AudioContext || window.webkitAudioContext)(); out = AC.createGain(); out.gain.value = .5; out.connect(AC.destination); }
  if (AC.state === 'suspended') AC.resume();
}
function pluck(freq, soft) { // Karplus-Strong string
  audio();
  const key = freq + '|' + soft;
  if (!cache[key]) {
    const sr = AC.sampleRate, N = Math.round(sr / freq), len = sr * 2, buf = AC.createBuffer(1, len, sr), d = buf.getChannelData(0);
    let prev = 0;
    for (let i = 0; i < N; i++) { const r = Math.random() * 2 - 1; prev = lerp(r, prev, soft); d[i] = prev; }
    for (let i = N; i < len; i++) d[i] = (d[i - N] + d[i - N + (i > N ? -1 : 0)]) * .498;
    for (let i = len - 2000; i < len; i++) d[i] *= (len - i) / 2000;
    cache[key] = buf;
  }
  const s = AC.createBufferSource(); s.buffer = cache[key]; s.connect(out); s.start();
}
function chime(freq) {
  audio(); const t = AC.currentTime;
  [[1, .4], [2, .14], [3, .05]].forEach(([m, g]) => {
    const o = AC.createOscillator(), a = AC.createGain(); o.frequency.value = freq * m; o.type = m === 1 ? 'triangle' : 'sine';
    a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(g, t + .006); a.gain.exponentialRampToValueAtTime(.0001, t + 1.3 / m);
    o.connect(a).connect(out); o.start(t); o.stop(t + 1.4);
  });
}
function floatNote(el, x, y) {
  if (still) return;
  const n = document.createElement('span'); n.className = 'note'; n.textContent = '♪♫♩'[Math.floor(Math.random() * 3)];
  n.setAttribute('aria-hidden', 'true'); n.style.left = x - 8 + 'px'; n.style.top = y - 24 + 'px'; n.style.setProperty('--dx', (Math.random() * 64 - 32) + 'px');
  el.append(n); setTimeout(() => n.remove(), 1000);
}
const STR = {
  uke: { notes: [392, 261.63, 329.63, 440], body: '#ffd21f', edge: '#ffad14', neck: '#ff7a2f', size: .82, soft: .55 },
  guitar: { notes: [82.41, 110, 146.83, 196, 246.94, 329.63], body: '#ff7a2f', edge: '#f2571a', neck: '#ffd83a', size: 1, soft: .3 }
};
$$('[data-inst]').forEach(el => {
  const o = STR[el.dataset.inst], cv = $('canvas', el), n = o.notes.length, amp = o.notes.map(() => 0), hit = o.notes.map(() => 0);
  let C = fit(cv), lastY = null;
  const cell = 8;
  const geo = () => {
    const cy = C.h / 2, r = Math.min(C.h * .36, C.w * .25) * o.size, bx = r + 16, gap = n === 4 ? 12 : 10;
    return { cy, r, bx, wx: bx + r * 1.02, hole: bx + r * .72, nut: C.w - 56, gap, y: i => cy + (i - (n - 1) / 2) * gap };
  };
  function draw(now) {
    const { ctx, w, h } = C, g = geo(), nh = (n * g.gap) / 2 + 4; ctx.clearRect(0, 0, w, h);
    ctx.font = `700 9px ${MONO}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (let y = 0; y < h; y += cell) for (let x = 0; x < w; x += cell) {
      const px = x + cell / 2, py = y + cell / 2, dy = py - g.cy;
      const a = Math.hypot(px - g.bx, dy) / g.r, b = Math.hypot(px - g.wx, dy) / (g.r * .76), d = Math.min(a, b);
      let c = null, t = '', tc = '';
      if (d < 1) { c = d > .88 && Math.max(a, b) > .88 ? o.edge : o.body; if (hash(x, y) < .3) { t = '~'; tc = o.edge; } }
      if (Math.hypot(px - g.hole, dy) < g.r * .3) { c = COBALT; t = ''; }
      if (px > g.wx + g.r * .45 && px < g.nut && Math.abs(dy) < nh) { c = o.neck; t = Math.floor(px / 8) % 5 === 0 ? '|' : ''; tc = COBALT; }
      if (px >= g.nut && px < g.nut + 40 && Math.abs(dy) < nh + 10) { c = COBALT; t = ''; }
      if (Math.abs(px - (g.bx - g.r * .42)) < 5 && Math.abs(dy) < nh + 4) { c = COBALT; t = ''; }
      if (c) { ctx.fillStyle = c; ctx.fillRect(x, y, cell + .4, cell + .4); }
      if (t) { ctx.fillStyle = tc; ctx.fillText(t, px, py); }
    }
    const x0 = g.bx - g.r * .42, x1 = g.nut + 8;
    for (let i = 0; i < n; i++) {
      amp[i] *= .9; if (amp[i] < .1) amp[i] = 0;
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.beginPath();
      for (let k = 0; k <= 24; k++) { const f = k / 24; ctx.lineTo(lerp(x0, x1, f), g.y(i) + Math.sin(f * Math.PI) * amp[i] * Math.sin(now / 14 + i)); }
      ctx.stroke();
    }
  }
  function play(i, x, y) {
    const now = performance.now(); if (now - hit[i] < 90) return; hit[i] = now;
    amp[i] = 6; pluck(o.notes[i], o.soft); floatNote(el, x, y);
  }
  const strum = () => o.notes.forEach((_, i) => setTimeout(() => play(i, geo().hole, geo().y(i)), i * 55));
  const at = e => { const b = el.getBoundingClientRect(); return { x: e.clientX - b.left, y: e.clientY - b.top }; };
  let start = null;
  el.addEventListener('pointerdown', e => { const p = at(e); start = lastY = p.y; if (e.pointerType !== 'touch') el.setPointerCapture(e.pointerId); el._played = 0; });
  el.addEventListener('pointermove', e => {
    if (lastY === null) return; const p = at(e), g = geo();
    for (let i = 0; i < n; i++) if ((lastY - g.y(i)) * (p.y - g.y(i)) < 0) { play(i, p.x, p.y); el._played++; }
    lastY = p.y;
  });
  const end = e => { if (lastY !== null && e.type === 'pointerup' && !el._played) strum(); lastY = null; };
  el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
  el.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); strum(); } });
  whileVisible(el, draw);
  resizers.push(() => { C = fit(cv); if (still) draw(0); });
});
function buildPiano() {
  const box = document.createElement('div'); box.className = 'keys';
  const names = ['C', 'D', 'E', 'F', 'G', 'A', 'B', 'C', 'D', 'E'], semis = [0, 2, 4, 5, 7, 9, 11, 12, 14, 16];
  const make = (cls, semi, label) => {
    const b = document.createElement('button'); b.type = 'button'; b.className = cls; b.setAttribute('aria-label', label);
    const press = () => { chime(261.63 * 2 ** (semi / 12)); b.classList.add('on'); setTimeout(() => b.classList.remove('on'), 180);
      const p = $('#piano').getBoundingClientRect(), r = b.getBoundingClientRect(); floatNote($('#piano'), r.left - p.left + r.width / 2, 72); };
    b.addEventListener('pointerdown', press); b.addEventListener('click', e => { if (e.detail === 0) press(); });
    b.addEventListener('pointerenter', e => { if (e.buttons) press(); });
    return b;
  };
  names.forEach((n, i) => box.append(make('w', semis[i], n)));
  [[0, 1, 'C sharp'], [1, 3, 'D sharp'], [3, 6, 'F sharp'], [4, 8, 'G sharp'], [5, 10, 'A sharp'], [7, 13, 'C sharp'], [8, 15, 'D sharp']]
    .forEach(([i, s, l]) => { const b = make('b', s, l); b.style.left = `calc(${(i + 1) * 10}% - 3%)`; box.append(b); });
  $('#piano').append(box);
}
buildPiano();

/* ---------- Project pictures arrive as ASCII, then sharpen. Hover brings the ASCII back. ---------- */
$$('.shot').forEach(shot => {
  const img = $('img', shot), cv = document.createElement('canvas'); cv.setAttribute('aria-hidden', 'true');
  let art = null, C = null, state = 'wait', cols, rows, seen = false; const S = 8;
  function build() {
    if (!img.naturalWidth) return;
    shot.append(cv); C = fit(cv); if (!C.w) return;
    cols = Math.ceil(C.w / S); rows = Math.ceil(C.h / S);
    const tiny = document.createElement('canvas'); tiny.width = cols; tiny.height = rows;
    const t = tiny.getContext('2d', { willReadFrequently: true }); t.drawImage(img, 0, 0, C.w / S, C.h / S);
    let px; try { px = t.getImageData(0, 0, cols, rows).data; } catch { cv.remove(); return; }
    art = document.createElement('canvas'); art.width = cv.width; art.height = cv.height;
    const a = art.getContext('2d'), d = cv.width / C.w; a.scale(d, d);
    a.fillStyle = '#fff'; a.fillRect(0, 0, C.w, C.h); a.font = `700 ${S + 2}px ${MONO}`; a.textAlign = 'center'; a.textBaseline = 'middle';
    const ramp = '@#%*+=:.';
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
      const k = (j * cols + i) * 4, r = px[k], g = px[k + 1], b = px[k + 2], l = (r * .3 + g * .59 + b * .11) / 255;
      if (l > .97) continue;
      a.fillStyle = `rgba(${r},${g},${b},.35)`; a.fillRect(i * S, j * S, S, S);
      a.fillStyle = l > .6 ? `rgb(${r * .6 | 0},${g * .6 | 0},${b * .6 | 0})` : `rgb(${r},${g},${b})`;
      a.fillText(ramp[Math.min(7, l * 8 | 0)], i * S + S / 2, j * S + S / 2 + .5);
    }
  }
  const blit = () => { C.ctx.clearRect(0, 0, C.w, C.h); C.ctx.drawImage(art, 0, 0, C.w, C.h); };
  function reveal() {
    if (state !== 'wait' || !art) return; state = 'run'; const t0 = performance.now() + 350;
    const step = now => {
      const k = clamp((now - t0) / 1100, 0, 1); blit();
      for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++)
        if (k * 1.45 > (i / cols + j / rows) * .5 + hash(i, j) * .42) C.ctx.clearRect(i * S, j * S, S, S);
      if (k < 1) requestAnimationFrame(step); else { state = 'done'; C.ctx.clearRect(0, 0, C.w, C.h); }
    };
    requestAnimationFrame(step);
  }
  const go = () => { build(); if (!art) return; if (still) { state = 'done'; return; } blit(); if (seen) reveal(); };
  if (img.complete && img.naturalWidth) go(); else img.addEventListener('load', go, { once: true });
  new IntersectionObserver(([e], ob) => { if (e.isIntersecting) { seen = true; reveal(); ob.disconnect(); } }, { threshold: .35 }).observe(shot);
  const card = shot.closest('.ticket');
  card.addEventListener('pointermove', e => {
    if (state !== 'done' || !art || e.pointerType === 'touch') return;
    const b = shot.getBoundingClientRect(), mx = (e.clientX - b.left) * C.w / b.width, my = (e.clientY - b.top) * C.h / b.height, rad = 88, d = cv.width / C.w;
    C.ctx.clearRect(0, 0, C.w, C.h);
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
      const m = Math.hypot(i * S + 4 - mx, j * S + 4 - my);
      if (m < rad - hash(i, j) * 28) C.ctx.drawImage(art, i * S * d, j * S * d, S * d, S * d, i * S, j * S, S, S);
    }
  });
  card.addEventListener('pointerleave', () => { if (state === 'done' && C) C.ctx.clearRect(0, 0, C.w, C.h); });
  resizers.push(() => { if (art) { build(); if (state === 'wait') blit(); } });
});

/* ---------- Skills: a pile of stickers ---------- */
(function pile() {
  const box = $('#pile'), items = $$('li', box), colors = ['#ffffff', '#ffd83a', '#ff9fd0', '#5fe39b', '#ff9a56', '#cdb3ff'];
  box.classList.add('live');
  let W = 0, Ht = 0, bodies = [], awake = false, started = false, held = null, quiet = 0;
  const poly = f => 'polygon(' + Array.from({ length: 96 }, (_, i) => { const a = i / 96 * Math.PI * 2, r = f(a) * 50; return `${(50 + Math.cos(a) * r).toFixed(2)}% ${(50 + Math.sin(a) * r).toFixed(2)}%`; }).join() + ')';
  const shapes = ['circle(50%)', poly(a => .9 + .1 * Math.cos(a * 8)), poly(a => .92 + .08 * Math.cos(a * 14)), poly(a => .88 + .12 * Math.cos(a * 5)), poly(a => .93 + .07 * Math.sign(Math.cos(a * 10)))];
  items.forEach((li, i) => {
    const s = document.createElement('span'), sh = document.createElement('i'); s.innerHTML = li.textContent.split(' ').join('<br>');
    li.textContent = ''; sh.style.clipPath = shapes[i % 5]; li.style.setProperty('--c', colors[(i * 5 + (i / 6 | 0)) % 6]); li.append(sh, s);
  });
  function size() {
    W = box.clientWidth; Ht = box.clientHeight;
    const small = W < 700, fs = small ? 13 : 18, k = small ? 1 : clamp(W / 1280, .85, 1.25);
    items.forEach((li, i) => {
      const longest = Math.max(...li.innerText.split('\n').map(t => t.length));
      const r = Math.round(clamp(longest * fs * .33 + (small ? 11 : 20), small ? 28 : 46, 90) * k);
      const b = bodies[i] || (bodies[i] = { a: 0, x: 0, y: 0, px: 0, py: 0, li });
      const f = b.r ? b.x / b.W : .08 + hash(i, 7) * .84;
      b.r = r; b.W = W; b.x = b.px = clamp(f * W, r, W - r); if (!started) b.y = b.py = -r - (i / 4 | 0) * 110;
      li.style.width = li.style.height = r * 2 + 'px'; li.style.fontSize = Math.round(fs * k) + 'px';
    });
  }
  const put = () => bodies.forEach(b => { b.li.style.transform = `translate(${b.x - b.r}px,${b.y - b.r}px)`; b.li.firstChild.style.transform = `rotate(${b.a}rad)`; });
  function step() {
    let move = 0;
    for (const b of bodies) {
      if (b === held) { b.px = b.x; b.py = b.y; b.x += (b.tx - b.x) * .4; b.y += (b.ty - b.y) * .4; continue; }
      const vx = clamp((b.x - b.px) * .992, -34, 34), vy = clamp((b.y - b.py) * .992, -34, 34);
      b.px = b.x; b.py = b.y; b.x += vx; b.y += vy + .55; b.a += vx / b.r * .8;
    }
    for (let it = 0; it < 10; it++) {
      for (let i = 0; i < bodies.length; i++) for (let j = i + 1; j < bodies.length; j++) {
        const A = bodies[i], B = bodies[j], dx = B.x - A.x, dy = B.y - A.y, R = A.r + B.r, q = dx * dx + dy * dy;
        if (q >= R * R || !q) continue;
        const d = Math.sqrt(q), p = (R - d) / d / 2, ka = A === held ? 0 : B === held ? 2 : 1, kb = 2 - ka;
        A.x -= dx * p * ka; A.y -= dy * p * ka; B.x += dx * p * kb; B.y += dy * p * kb;
      }
      for (const b of bodies) {
        if (b.x < b.r) b.x = b.r; if (b.x > W - b.r) b.x = W - b.r;
        if (b.y > Ht - b.r) { b.y = Ht - b.r; b.px = lerp(b.px, b.x, .03); }
      }
    }
    for (const b of bodies) move = Math.max(move, Math.abs(b.x - b.px) + Math.abs(b.y - b.py));
    return move;
  }
  let lastT = 0, owed = 0;
  function loop(now) { // fixed 60 steps a second, whatever the screen refresh rate
    if (!awake) return;
    owed = Math.min(owed + (now - (lastT || now)) / (1000 / 60), 12); lastT = now;
    let m = 1, ran = false;
    while (owed >= 1) { m = step(); owed--; ran = true; }
    if (ran) { put(); quiet = m < .25 && !held ? quiet + 1 : 0; }
    if (quiet > 40) { awake = false; bodies.forEach(b => { b.px = b.x; b.py = b.y; }); return; }
    requestAnimationFrame(loop);
  }
  const wake = () => { quiet = 0; if (still) { for (let i = 0; i < 500; i++) step(); bodies.forEach(b => { b.px = b.x; b.py = b.y; }); put(); return; } if (!awake) { awake = true; lastT = 0; owed = 0; requestAnimationFrame(loop); } };
  size(); put();
  new IntersectionObserver(([e], ob) => { if (e.isIntersecting) { started = true; wake(); ob.disconnect(); } }, { threshold: .15 }).observe(box);
  bodies.forEach(b => {
    let from = null; const at = e => { const r = box.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    b.li.addEventListener('pointerdown', e => { const [x, y] = at(e); from = [x, y]; held = b; b.tx = b.x; b.ty = b.y; b.ox = b.x - x; b.oy = b.y - y; b.li.setPointerCapture(e.pointerId); b.li.classList.add('held'); wake(); });
    b.li.addEventListener('pointermove', e => { if (held !== b) return; const [x, y] = at(e); b.tx = clamp(x + b.ox, b.r, W - b.r); b.ty = clamp(y + b.oy, b.r, Ht - b.r); if (still) wake(); });
    const up = e => {
      if (held !== b) return; held = null; b.li.classList.remove('held');
      if (!still) { b.px = b.x - (b.tx - b.x) * .12; b.py = b.y - (b.ty - b.y) * .12; } // keep the speed of a quick flick
      const [x, y] = at(e); if (e.type === 'pointerup' && Math.hypot(x - from[0], y - from[1]) < 6 && !still) { b.py = b.y + 17; b.px = b.x + (Math.random() - .5) * 10; }
      wake();
    };
    b.li.addEventListener('pointerup', up); b.li.addEventListener('pointercancel', up);
  });
  resizers.push(() => { size(); if (started) wake(); else put(); });
})();

/* ---------- Experience: one square per month, Jan 2022 to Jun 2025 ---------- */
$$('.experience li').forEach(li => {
  const a = +li.dataset.from, b = +li.dataset.to, bar = document.createElement('div'); bar.className = 'months'; bar.setAttribute('aria-hidden', 'true');
  for (let m = 0; m < 42; m++) { const c = document.createElement('b'); if (m % 12 === 0) c.className = 'jan'; c.style.setProperty('--i', Math.max(0, m - a)); bar.append(c); }
  li.prepend(bar);
  const on = [...bar.children].slice(a, b + 1);
  new IntersectionObserver(([e], ob) => {
    if (!e.isIntersecting) return; ob.disconnect();
    on.forEach((c, i) => still ? c.classList.add('on') : setTimeout(() => c.classList.add('on'), i * 24));
  }, { threshold: .6 }).observe(bar);
});

/* ---------- Resize ---------- */
let rt; let lastW = innerWidth;
addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(() => {
  H = fit(sky); Z = fit(sunset);
  if (still) { drawHero(1000); drawSunset(1000); }
  if (innerWidth !== lastW) { lastW = innerWidth; drawEdges(); resizers.forEach(f => f()); }
}, 120); });
document.fonts && document.fonts.ready.then(() => { H = fit(sky); Z = fit(sunset); if (still) { drawHero(1000); drawSunset(1000); } });
})();
