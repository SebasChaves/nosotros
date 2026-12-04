// Juegos cortos con la mascota: Atrapa la comida, Memoria, Salta obstáculos y Toca a tiempo; desde 1.32.0 también
// Globos, ¿Dónde está? (vasos), Repite conmigo (secuencia con sonido) y Torre de pastel.
// Para agregar uno: súmalo a GAMES (id, nombre, icono, descripción y cómo da monedas) y su función a RUN; pet.js y
// Administración → Mascota lo listan solos.
// Se juegan en una ventana a pantalla completa (el botón atrás de Android la cierra). Al terminar, pet.js decide las
// monedas y guarda el récord: playGame(id, petOpts, finish) donde finish(puntos) devuelve { coins, mine, theirs, record, capped }.
import { esc, syncBack } from './core.js';
import { petImage } from './pet-art.js';

export const GAMES = [
  { id: 'atrapa', name: 'Atrapa la comida', icon: '🍓', desc: 'Mueve a tu mascota con el dedo y atrapa la comida. ¡Ojo con el chile!', coins: s => Math.floor(s / 3) },
  { id: 'memoria', name: 'Memoria', icon: '🃏', desc: 'Encuentra las 6 parejas lo más rápido que puedas.', coins: s => Math.floor(s / 5) },
  { id: 'salta', name: 'Salta obstáculos', icon: '🌵', desc: 'Toca la pantalla para saltar. Aguanta lo más que puedas.', coins: s => Math.floor(s / 2) },
  { id: 'toca', name: 'Toca a tiempo', icon: '🍪', desc: 'Dale de comer justo cuando abra la boca. Tienes 3 vidas.', coins: s => Math.floor(s / 3) },
  // 1.32.0
  { id: 'globos', name: 'Globos', icon: '🎈', desc: 'Revienta los globos antes de que se escapen. ¡No toques la bomba! Tienes 3 vidas.', coins: s => Math.floor(s / 3) },
  { id: 'vasos', name: '¿Dónde está?', icon: '🥤', desc: 'Tu mascota se esconde bajo un vaso. Sigue el vaso cuando se revuelven y tócalo.', coins: s => s * 2 },
  { id: 'simon', name: 'Repite conmigo', icon: '🎵', desc: 'Mira el orden en que se encienden los botones y repítelo. Cada vez es uno más.', coins: s => s },
  { id: 'torre', name: 'Torre de pastel', icon: '🍰', desc: 'Toca para soltar cada piso encima del anterior. Lo que sobresale se corta.', coins: s => Math.floor(s / 2) },
];
const FOOD = ['🍓', '🍪', '🐟', '🍎', '🧁', '🍙'];

export function playGame(id, petOpts, finish) {
  const g = GAMES.find(x => x.id === id); if (!g) return;
  const el = document.createElement('div');
  el.className = 'dialog game';
  el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', g.name);
  el.innerHTML = `<div class="g-top"><b>${g.icon} ${esc(g.name)}</b><span class="g-score" aria-live="polite">0</span><span class="g-info"></span>
      <button class="g-x" data-v="0" aria-label="Salir del juego">✕</button></div>
    <div class="g-area"></div>`;
  document.body.appendChild(el); syncBack();
  const area = el.querySelector('.g-area'), scoreEl = el.querySelector('.g-score'), info = el.querySelector('.g-info');
  let stop = () => {}, closed = false;
  const close = () => { if (closed) return; closed = true; stop(); el.classList.add('out'); setTimeout(() => { el.remove(); syncBack(); }, 160); };
  el.querySelector('.g-x').onclick = close;
  const setScore = n => { scoreEl.textContent = n; };

  const end = score => {
    stop(); stop = () => {};
    const r = finish(score) || {};
    area.innerHTML = `<div class="g-end"><div class="g-big">${score}</div><p>puntos</p>
      ${r.record ? '<p class="g-rec">🏆 ¡Nuevo récord tuyo!</p>' : ''}
      <p class="g-small">Tu récord: <b>${r.mine ?? score}</b>${r.theirsName ? ` · ${esc(r.theirsName)}: <b>${r.theirs ?? 0}</b>` : ''}</p>
      <p class="g-coins">${r.note ? esc(r.note) : r.coins ? `+${r.coins} 🪙` : r.capped ? 'Hoy ya ganaste el máximo de monedas en juegos (30 🪙). ¡Igual cuenta el récord!' : 'Esta vez no alcanzó para monedas'}</p>
      <div class="g-btns"><button class="btn" data-again>Otra vez</button><button class="btn ghost" data-out>Salir</button></div></div>`;
    area.querySelector('[data-again]').onclick = () => start();
    area.querySelector('[data-out]').onclick = close;
  };
  // Cuenta regresiva y arranque
  const start = () => {
    setScore(0); info.textContent = '';
    area.innerHTML = `<div class="g-count"><p class="g-small">${esc(g.desc)}</p><div class="g-big" id="gCount">3</div></div>`;
    let n = 3;
    const t = setInterval(() => {
      if (closed) return clearInterval(t);
      n--; const c = area.querySelector('#gCount'); if (c) c.textContent = n || '¡Ya!';
      if (n < 0) { clearInterval(t); area.innerHTML = ''; stop = RUN[id](area, petOpts, setScore, info, end); }
    }, 600);
    stop = () => clearInterval(t);
  };
  start();
}

/* ---------- Utilidades de canvas ---------- */
function canvasIn(area) {
  const c = document.createElement('canvas'), dpr = Math.min(2, devicePixelRatio || 1);
  const W = area.clientWidth, H = area.clientHeight;
  c.width = W * dpr; c.height = H * dpr; c.style.width = W + 'px'; c.style.height = H + 'px';
  area.appendChild(c);
  const ctx = c.getContext('2d'); ctx.scale(dpr, dpr);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  return { c, ctx, W, H };
}
function loop(step) {
  let last = performance.now(), raf = 0, on = true;
  const f = now => { if (!on) return; const dt = Math.min(.05, (now - last) / 1000); last = now; if (step(dt) !== false) raf = requestAnimationFrame(f); };
  raf = requestAnimationFrame(f);
  return () => { on = false; cancelAnimationFrame(raf); };
}
const emoji = (ctx, e, x, y, size) => { ctx.font = `${size}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`; ctx.fillText(e, x, y); };

const RUN = {
  /* ---------- Atrapa la comida (30 s) ---------- */
  atrapa(area, petOpts, setScore, info, end) {
    const { c, ctx, W, H } = canvasIn(area), img = petImage({ ...petOpts, mood: 'feliz' }, 160);
    const P = 92; let px = W / 2, score = 0, t = 0, spawn = 0, items = [], flash = 0, popups = [];
    const move = e => { const r = c.getBoundingClientRect(); px = Math.max(P / 2, Math.min(W - P / 2, e.clientX - r.left)); };
    c.addEventListener('pointerdown', move); c.addEventListener('pointermove', move);
    c.style.touchAction = 'none';
    const stopLoop = loop(dt => {
      t += dt; spawn -= dt;
      const left = Math.max(0, 30 - t); info.textContent = `⏱ ${Math.ceil(left)}`;
      if (spawn <= 0) { spawn = Math.max(.32, .7 - t * .012); const bad = Math.random() < .15; items.push({ x: 20 + Math.random() * (W - 40), y: -20, v: 160 + t * 6 + Math.random() * 60, e: bad ? '🌶️' : FOOD[Math.floor(Math.random() * FOOD.length)], bad }); }
      ctx.clearRect(0, 0, W, H);
      if (flash > 0) { ctx.fillStyle = `rgba(255,80,80,${flash})`; ctx.fillRect(0, 0, W, H); flash -= dt * 2; }
      const py = H - P - 10;
      for (const it of items) {
        it.y += it.v * dt; emoji(ctx, it.e, it.x, it.y, 34);
        if (!it.hit && it.y > py + 10 && it.y < py + 50 && Math.abs(it.x - px) < P / 2) {
          it.hit = true;
          if (it.bad) { score = Math.max(0, score - 3); flash = .5; popups.push({ x: it.x, y: py, s: '-3', t: 0 }); navigator.vibrate?.(60); }
          else { score++; popups.push({ x: it.x, y: py, s: '+1', t: 0 }); }
          setScore(score);
        }
      }
      items = items.filter(it => !it.hit && it.y < H + 30);
      ctx.drawImage(img, px - P / 2, py, P, P);
      ctx.font = '700 18px Sora, sans-serif'; ctx.fillStyle = '#FFE07A';
      for (const p of popups) { p.t += dt; ctx.globalAlpha = Math.max(0, 1 - p.t * 1.5); ctx.fillText(p.s, p.x, p.y - p.t * 60); ctx.globalAlpha = 1; }
      popups = popups.filter(p => p.t < .7);
      if (t >= 30) { end(score); return false; }
    });
    return stopLoop;
  },

  /* ---------- Memoria (6 parejas, máx. 60 s) ---------- */
  memoria(area, petOpts, setScore, info, end) {
    const cards = [...FOOD, ...FOOD].map((e, i) => ({ e, i })).sort(() => Math.random() - .5);
    area.innerHTML = `<div class="g-mem">${cards.map((k, n) => `<button class="g-card" data-n="${n}" aria-label="Carta ${n + 1}"><span>${k.e}</span></button>`).join('')}</div>`;
    let open = [], found = 0, busy = false, t0 = performance.now(), done = false;
    const tick = setInterval(() => {
      const s = (performance.now() - t0) / 1000; info.textContent = `⏱ ${Math.floor(s)} s`;
      if (s >= 60 && !done) { done = true; clearInterval(tick); end(found * 5); }
    }, 250);
    area.querySelectorAll('.g-card').forEach(b => b.onclick = () => {
      if (busy || done || b.classList.contains('up')) return;
      b.classList.add('up'); open.push(b);
      if (open.length < 2) return;
      const [a, c] = open; open = [];
      if (cards[a.dataset.n].e === cards[c.dataset.n].e) {
        a.classList.add('ok'); c.classList.add('ok'); found++; navigator.vibrate?.(15);
        const s = (performance.now() - t0) / 1000;
        setScore(found * 5);
        if (found === 6) { done = true; clearInterval(tick); setTimeout(() => end(30 + Math.max(0, Math.round(45 - s))), 500); }
      } else { busy = true; setTimeout(() => { a.classList.remove('up'); c.classList.remove('up'); busy = false; }, 650); }
    });
    return () => clearInterval(tick);
  },

  /* ---------- Salta obstáculos (hasta chocar) ---------- */
  salta(area, petOpts, setScore, info, end) {
    const { c, ctx, W, H } = canvasIn(area), img = petImage({ ...petOpts, mood: 'feliz' }, 160);
    const G = H - 70, P = 70, X = 40; let y = G - P, vy = 0, t = 0, score = 0, next = 1, speed = 240, obs = [], dead = false;
    const jump = e => { e.preventDefault(); if (y >= G - P - 1) { vy = -Math.max(780, H * 1.25); navigator.vibrate?.(8); } };
    c.addEventListener('pointerdown', jump); c.style.touchAction = 'none';
    info.textContent = 'Toca para saltar';
    const stopLoop = loop(dt => {
      t += dt; speed = 240 + t * 12; next -= dt;
      vy += 2300 * dt; y = Math.min(G - P, y + vy * dt); if (y >= G - P) vy = 0;
      if (next <= 0) { next = .9 + Math.random() * 1.1 - Math.min(.4, t * .01); obs.push({ x: W + 30, e: ['🌵', '🪨', '🍄'][Math.floor(Math.random() * 3)], s: 36 + Math.random() * 10 }); }
      ctx.clearRect(0, 0, W, H);
      ctx.fillStyle = 'rgba(255,255,255,.15)'; ctx.fillRect(0, G, W, 3);
      for (const o of obs) {
        o.x -= speed * dt; emoji(ctx, o.e, o.x, G - o.s / 2 + 4, o.s);
        if (!o.passed && o.x < X) { o.passed = true; score++; setScore(score); }
        const hit = Math.abs(o.x - (X + P / 2)) < (o.s / 2 + P / 2 - 22) && y + P > G - o.s + 10;
        if (hit) dead = true;
      }
      obs = obs.filter(o => o.x > -40);
      ctx.drawImage(img, X, y, P, P);
      if (dead) { navigator.vibrate?.(80); end(score); return false; }
    });
    return stopLoop;
  },

  /* ---------- Toca a tiempo (3 vidas, máx. 45 s) ---------- */
  toca(area, petOpts, setScore, info, end) {
    const { c, ctx, W, H } = canvasIn(area);
    const shut = petImage({ ...petOpts, mood: 'feliz' }, 220), openImg = petImage({ ...petOpts, mood: 'hambre' }, 220);
    let state = 'closed', wait = 1 + Math.random(), win = 1.1, t = 0, lives = 3, score = 0, msg = '', msgT = 0, shake = 0;
    const lose = text => { lives--; msg = text; msgT = .8; shake = .3; navigator.vibrate?.(60); };
    c.addEventListener('pointerdown', e => {
      e.preventDefault();
      if (state === 'open') { score++; setScore(score); msg = '¡Ñam! 😋'; msgT = .6; state = 'closed'; wait = .5 + Math.random() * 1.1; win = Math.max(.42, win * .95); navigator.vibrate?.(15); }
      else lose('¡Aún no! 🙈');
    });
    c.style.touchAction = 'none';
    const stopLoop = loop(dt => {
      t += dt; msgT -= dt; shake = Math.max(0, shake - dt);
      if (state === 'closed') { wait -= dt; if (wait <= 0) { state = 'open'; wait = win; } }
      else { wait -= dt; if (wait <= 0) { state = 'closed'; wait = .6 + Math.random() * 1.1; lose('¡Se le fue! 😢'); } }
      info.textContent = '❤️'.repeat(Math.max(0, lives)) + '🤍'.repeat(Math.max(0, 3 - lives));
      ctx.clearRect(0, 0, W, H);
      const S = Math.min(W, H) * .62, dx = shake ? (Math.random() - .5) * 12 : 0;
      ctx.drawImage(state === 'open' ? openImg : shut, (W - S) / 2 + dx, (H - S) / 2, S, S);
      if (state === 'open') emoji(ctx, '🍪', W / 2, (H - S) / 2 - 10, 40);
      if (msgT > 0) { ctx.font = '700 22px Sora, sans-serif'; ctx.fillStyle = '#FFF'; ctx.globalAlpha = Math.min(1, msgT * 2); ctx.fillText(msg, W / 2, H - 50); ctx.globalAlpha = 1; }
      if (lives <= 0 || t >= 45) { end(score); return false; }
    });
    return stopLoop;
  },

  /* ---------- Globos (1.32.0; 3 vidas, máx. 60 s): +1 cada globo, +3 el dorado; la bomba o un globo que se escapa quitan una vida ---------- */
  globos(area, petOpts, setScore, info, end) {
    const { c, ctx, W, H } = canvasIn(area), img = petImage({ ...petOpts, mood: 'feliz' }, 160);
    const COLS = ['#FF6B8A', '#FFB13B', '#5FC3FF', '#8BE07A', '#B58CFF', '#FF8A5B'], R = Math.max(24, Math.min(32, W / 13));
    let t = 0, spawn = .4, items = [], lives = 3, score = 0, pops = [], flash = 0;
    const hurt = () => { lives--; flash = .5; navigator.vibrate?.(70); };
    c.addEventListener('pointerdown', e => {
      e.preventDefault();
      const r = c.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
      for (let i = items.length - 1; i >= 0; i--) {
        const b = items[i]; if (Math.hypot((b.dx ?? b.x) - x, b.y - y) > R * 1.45) continue;
        items.splice(i, 1);
        if (b.bomb) { hurt(); pops.push({ x: b.dx, y: b.y, s: '💥', t: 0, big: true }); }
        else { const n = b.gold ? 3 : 1; score += n; setScore(score); navigator.vibrate?.(10); pops.push({ x: b.dx, y: b.y, s: '+' + n, t: 0 }); }
        return;
      }
    });
    c.style.touchAction = 'none';
    const stopLoop = loop(dt => {
      t += dt; spawn -= dt; flash = Math.max(0, flash - dt * 2);
      if (spawn <= 0) {
        spawn = Math.max(.33, .95 - t * .012);
        const bomb = t > 4 && Math.random() < .14, gold = !bomb && Math.random() < .07;
        items.push({ x: R + Math.random() * (W - 2 * R), y: H + R * 1.3, v: 105 + t * 3.2 + Math.random() * 50, ph: Math.random() * 6, bomb, gold,
          col: gold ? '#FFD84A' : COLS[Math.floor(Math.random() * COLS.length)] });
      }
      ctx.clearRect(0, 0, W, H);
      if (flash) { ctx.fillStyle = `rgba(255,80,80,${flash})`; ctx.fillRect(0, 0, W, H); }
      const P = 72; ctx.drawImage(img, W - P - 6, H - P - 4, P, P);
      for (const b of items) {
        b.y -= b.v * dt; b.ph += dt * 2; const x = b.dx = b.x + Math.sin(b.ph) * 8;
        if (b.bomb) { emoji(ctx, '💣', x, b.y, R * 1.7); continue; }
        ctx.strokeStyle = 'rgba(255,255,255,.45)'; ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.moveTo(x, b.y + R * 1.15); ctx.quadraticCurveTo(x - 6, b.y + R * 1.7, x + 2, b.y + R * 2.3); ctx.stroke();
        ctx.fillStyle = b.col; ctx.beginPath(); ctx.ellipse(x, b.y, R * .88, R * 1.08, 0, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.moveTo(x - 5, b.y + R * 1.2); ctx.lineTo(x + 5, b.y + R * 1.2); ctx.lineTo(x, b.y + R * 1.02); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,.45)'; ctx.beginPath(); ctx.ellipse(x - R * .3, b.y - R * .4, R * .16, R * .28, -.5, 0, Math.PI * 2); ctx.fill();
        if (b.gold) emoji(ctx, '⭐', x, b.y, R * .8);
      }
      for (const b of items) if (b.y < -R * 1.3) { b.gone = true; if (!b.bomb) hurt(); }
      items = items.filter(b => !b.gone);
      ctx.font = '700 20px Sora, sans-serif'; ctx.fillStyle = '#FFE07A';
      for (const p of pops) { p.t += dt; ctx.globalAlpha = Math.max(0, 1 - p.t * 1.6); if (p.big) emoji(ctx, p.s, p.x, p.y, 44); else ctx.fillText(p.s, p.x, p.y - p.t * 50); ctx.globalAlpha = 1; }
      pops = pops.filter(p => p.t < .65);
      info.textContent = '❤️'.repeat(Math.max(0, lives)) + '🤍'.repeat(Math.max(0, 3 - lives));
      if (lives <= 0 || t >= 60) { end(score); return false; }
    });
    return stopLoop;
  },

  /* ---------- ¿Dónde está? (1.32.0): la mascota bajo uno de 3 vasos; cada ronda más cambios y más rápidos. 1 punto por ronda ---------- */
  vasos(area, petOpts, setScore, info, end) {
    const { c, ctx, W, H } = canvasIn(area), img = petImage({ ...petOpts, mood: 'feliz' }, 160);
    const CW = Math.min(96, W / 3.9), CH = CW * 1.15, BASE = H * .58, GAP = Math.min(CW * 1.3, (W - CW) / 2.2);
    const SX = [W / 2 - GAP, W / 2, W / 2 + GAP], P = CW * .85;
    const cups = [0, 1, 2].map(i => ({ slot: i, x: SX[i], off: 0, lift: 0 }));
    let pet = cups[1], score = 0, round = 0, state = 'show', st = 1.1, swaps = 0, sw = null, dur = .5, picked = null, ok = false;
    const shuffle = () => { state = 'shuffle'; swaps = 3 + round; dur = Math.max(.17, .5 - round * .035); sw = null; info.textContent = 'Síguelo…'; };
    c.addEventListener('pointerdown', e => {
      e.preventDefault(); if (state !== 'pick') return;
      const r = c.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
      if (y < BASE - CH * 1.6 || y > BASE + 30) return;
      const s = SX.reduce((k, sx, i) => Math.abs(sx - x) < Math.abs(SX[k] - x) ? i : k, 0);
      if (Math.abs(SX[s] - x) > CW * .75) return;
      picked = cups.find(k => k.slot === s); ok = picked === pet;
      state = 'reveal'; st = ok ? .9 : 1.3;
      if (ok) { score++; setScore(score); navigator.vibrate?.(15); info.textContent = '¡Sí! 🎉'; }
      else { navigator.vibrate?.(80); info.textContent = '¡No! 🙈'; }
    });
    c.style.touchAction = 'none';
    info.textContent = '¡Mira!';
    const drawCup = k => {
      const x = k.x, b = BASE + k.off - k.lift * CH * .85;
      ctx.fillStyle = '#E8638A'; ctx.beginPath();
      ctx.moveTo(x - CW / 2, b); ctx.lineTo(x + CW / 2, b); ctx.lineTo(x + CW * .36, b - CH); ctx.lineTo(x - CW * .36, b - CH); ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,.85)'; ctx.fillRect(x - CW * .43, b - CH * .42, CW * .86, CH * .12);
      ctx.fillStyle = '#C94470'; ctx.fillRect(x - CW / 2 - 3, b - 7, CW + 6, 7);
      ctx.fillStyle = 'rgba(255,255,255,.25)'; ctx.fillRect(x - CW * .26, b - CH * .9, CW * .1, CH * .75);
    };
    const stopLoop = loop(dt => {
      st -= dt;
      for (const k of cups) {
        const want = state === 'show' ? (k === pet ? 1 : 0) : state === 'reveal' ? (k === picked || (!ok && k === pet) ? 1 : 0) : 0;
        k.lift += (want - k.lift) * Math.min(1, dt * 12);
      }
      if (state === 'show' && st <= 0) { state = 'lower'; st = .35; }
      else if (state === 'lower' && st <= 0) shuffle();
      else if (state === 'shuffle') {
        if (!sw) {
          if (!swaps) { state = 'pick'; info.textContent = '¿Cuál es?'; }
          else { const a = Math.floor(Math.random() * 3), b = (a + 1 + Math.floor(Math.random() * 2)) % 3; sw = { a: cups.find(k => k.slot === a), b: cups.find(k => k.slot === b), t: 0 }; swaps--; }
        }
        if (sw) {
          sw.t += dt / dur; const p = Math.min(1, sw.t), e = p < .5 ? 2 * p * p : 1 - (-2 * p + 2) ** 2 / 2, arc = Math.sin(Math.PI * p) * CH * .28;
          sw.a.x = SX[sw.a.slot] + (SX[sw.b.slot] - SX[sw.a.slot]) * e; sw.a.off = -arc;
          sw.b.x = SX[sw.b.slot] + (SX[sw.a.slot] - SX[sw.b.slot]) * e; sw.b.off = arc * .5;
          if (p >= 1) { const s = sw.a.slot; sw.a.slot = sw.b.slot; sw.b.slot = s; for (const k of [sw.a, sw.b]) { k.x = SX[k.slot]; k.off = 0; } sw = null; }
        }
      } else if (state === 'reveal' && st <= 0) {
        if (!ok) { end(score); return false; }
        round++; state = 'show'; st = .7; info.textContent = `Ronda ${round + 1}`;
      }
      ctx.clearRect(0, 0, W, H);
      ctx.fillStyle = 'rgba(255,255,255,.08)'; ctx.fillRect(0, BASE, W, 4);
      ctx.drawImage(img, pet.x - P / 2, BASE - P + 2, P, P);
      [...cups].sort((a, b) => a.off - b.off).forEach(drawCup);
    });
    return stopLoop;
  },

  /* ---------- Repite conmigo (1.32.0): secuencia de 4 botones con sonido; puntos = largo de la secuencia que completaste ---------- */
  simon(area, petOpts, setScore, info, end) {
    const PADS = [['#FF6B8A', '🍓', 330], ['#5FA8FF', '🫐', 392], ['#FFC93B', '🍋', 440], ['#6FD38A', '🍏', 523]];
    area.innerHTML = `<div class="g-simon"><div class="g-sim-pet"></div><div class="g-sim-grid">${PADS.map(([col, e], i) =>
      `<button class="g-pad" data-i="${i}" style="--c:${col}" aria-label="Botón ${i + 1}">${e}</button>`).join('')}</div></div>`;
    const img = petImage({ ...petOpts, mood: 'feliz' }, 110); area.querySelector('.g-sim-pet').appendChild(img);
    const pads = [...area.querySelectorAll('.g-pad')];
    let ac = null, seq = [], pos = 0, busy = true, done = false;
    const timers = [], later = (f, ms) => timers.push(setTimeout(() => { if (!done || f === finish) f(); }, ms));
    const audio = () => { try { ac ||= new (window.AudioContext || window.webkitAudioContext)(); if (ac.state === 'suspended') ac.resume(); } catch { ac = null; } return ac; };
    const beep = (f, ms) => {
      const a = audio(); if (!a) return;
      const o = a.createOscillator(), g = a.createGain(), t0 = a.currentTime;
      o.type = 'triangle'; o.frequency.value = f;
      g.gain.setValueAtTime(.0001, t0); g.gain.exponentialRampToValueAtTime(.22, t0 + .02); g.gain.exponentialRampToValueAtTime(.0001, t0 + ms / 1000);
      o.connect(g).connect(a.destination); o.start(t0); o.stop(t0 + ms / 1000 + .05);
    };
    const flashPad = (i, ms) => { pads[i].classList.add('on'); beep(PADS[i][2], ms); setTimeout(() => pads[i].classList.remove('on'), ms); };
    const finish = () => end(Math.max(0, seq.length - 1));
    const next = () => {
      seq.push(Math.floor(Math.random() * 4)); pos = 0; busy = true; info.textContent = 'Mira…';
      const gap = Math.max(300, 620 - seq.length * 25);
      seq.forEach((i, k) => later(() => flashPad(i, gap * .7), 450 + k * gap));
      later(() => { busy = false; info.textContent = 'Tu turno'; }, 450 + seq.length * gap);
    };
    pads.forEach(b => b.onpointerdown = e => {
      e.preventDefault(); audio();
      if (busy || done) return;
      const i = Number(b.dataset.i); flashPad(i, 200);
      if (i !== seq[pos]) { done = true; navigator.vibrate?.(80); pads[seq[pos]].classList.add('hint'); info.textContent = '¡Ups! Era ese'; later(finish, 1000); return; }
      if (++pos === seq.length) { busy = true; setScore(seq.length); navigator.vibrate?.(12); info.textContent = '¡Bien! 🎉'; later(next, 750); }
    });
    next();
    return () => { done = true; timers.forEach(clearTimeout); try { ac?.close(); } catch {} };
  },

  /* ---------- Torre de pastel (1.32.0): 1 punto por piso, 2 si cae justo encima; se acaba al fallar ---------- */
  torre(area, petOpts, setScore, info, end) {
    const { c, ctx, W, H } = canvasIn(area), img = petImage({ ...petOpts, mood: 'feliz' }, 160), yum = petImage({ ...petOpts, mood: 'hambre' }, 200);
    const LH = 26, GROUND = H - 24, COLS = [['#F7C8D8', '#FF8FB1'], ['#FFE3B3', '#F5B85C'], ['#D9F0C8', '#8FD27A'], ['#E0D4FF', '#A98BFF'], ['#C8ECF7', '#6CC6E8']];
    const baseW = Math.min(W * .6, 230);
    let stack = [{ x: (W - baseW) / 2, w: baseW }], cur = null, speed = 0, score = 0, cam = 0, falling = [], over = 0, perfect = 0;
    const yOf = i => GROUND - (i + 1) * LH + cam;
    const newLayer = () => { const top = stack[stack.length - 1]; speed = Math.min(430, 150 + stack.length * 10) * (stack.length % 2 ? 1 : -1); cur = { x: speed > 0 ? 0 : W - top.w, w: top.w }; };
    newLayer();
    c.addEventListener('pointerdown', e => {
      e.preventDefault(); if (!cur || over) return;
      const top = stack[stack.length - 1], y = yOf(stack.length), l = Math.max(cur.x, top.x), r = Math.min(cur.x + cur.w, top.x + top.w);
      if (r - l <= 2) { falling.push({ ...cur, y, v: 0, i: stack.length }); cur = null; over = 1.3; navigator.vibrate?.(80); info.textContent = '¡Ñam! 😋'; return; }
      if (Math.abs(cur.x - top.x) < 5) { stack.push({ x: top.x, w: top.w }); score += 2; perfect = .8; navigator.vibrate?.([10, 30, 10]); }
      else {
        if (cur.x < l) falling.push({ x: cur.x, w: l - cur.x, y, v: 0, i: stack.length });
        if (cur.x + cur.w > r) falling.push({ x: r, w: cur.x + cur.w - r, y, v: 0, i: stack.length });
        stack.push({ x: l, w: r - l }); score++; navigator.vibrate?.(12);
      }
      setScore(score); newLayer();
    });
    c.style.touchAction = 'none';
    info.textContent = '👆 Toca';
    const layer = (x, y, w, i) => {
      const [body, top] = COLS[i % COLS.length];
      ctx.fillStyle = body; ctx.fillRect(x, y, w, LH - 2);
      ctx.fillStyle = top; ctx.fillRect(x, y, w, 7);
      ctx.fillStyle = 'rgba(255,255,255,.7)'; for (let d = x + 8; d < x + w - 4; d += 16) ctx.fillRect(d, y + 12, 3, 3);
    };
    const stopLoop = loop(dt => {
      if (cur) { cur.x += speed * dt; if (cur.x < 0) { cur.x = 0; speed = -speed; } if (cur.x + cur.w > W) { cur.x = W - cur.w; speed = -speed; } }
      const want = Math.max(0, (stack.length + 1) * LH - (GROUND - H * .38));
      cam += (want - cam) * Math.min(1, dt * 6); perfect = Math.max(0, perfect - dt);
      ctx.clearRect(0, 0, W, H);
      ctx.fillStyle = 'rgba(255,255,255,.1)'; ctx.fillRect(0, GROUND + cam, W, 3);
      stack.forEach((s, i) => { if (yOf(i) < H + LH) layer(s.x, yOf(i), s.w, i); });
      for (const f of falling) { f.v += 1500 * dt; f.y += f.v * dt; layer(f.x, f.y, f.w, f.i); }
      falling = falling.filter(f => f.y < H + 40);
      if (cur) layer(cur.x, yOf(stack.length), cur.w, stack.length);
      if (perfect) { ctx.font = '700 20px Sora, sans-serif'; ctx.fillStyle = '#FFE07A'; ctx.globalAlpha = Math.min(1, perfect * 2); ctx.fillText('¡Justo! +2', W / 2, yOf(stack.length) - 24); ctx.globalAlpha = 1; }
      const P = 62; ctx.drawImage(img, 6, GROUND + cam - P, P, P);
      if (over) {
        over -= dt;
        const S = Math.min(W, H) * .55; ctx.fillStyle = 'rgba(20,12,28,.55)'; ctx.fillRect(0, 0, W, H);
        ctx.drawImage(yum, (W - S) / 2, (H - S) / 2 - 20, S, S);
        ctx.font = '700 24px Sora, sans-serif'; ctx.fillStyle = '#FFF'; ctx.fillText(`¡Ñam! Se comió ${stack.length - 1} ${stack.length - 1 === 1 ? 'piso' : 'pisos'} 😋`, W / 2, (H + S) / 2 + 4);
        if (over <= 0) { end(score); return false; }
      }
    });
    return stopLoop;
  },
};
