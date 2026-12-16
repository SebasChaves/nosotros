// 🏆 Liga del mes (1.19.0, pantalla s-liga en Más y tarjeta en Inicio). Puntos de cada día, todo calculado con lo
// que ya se guarda (no hay que anotar nada aparte):
//   Reto del día de Flechas y de Pura fruta (arrows/d-<día>, fruta/d-<día>): jugarlo 1, ganarle al otro +2
//   Momento sorpresa (sorpresa/<día>): a tiempo 2, tarde 1 · Diario de los dos (diary/<día>): 1
//   ¿Qué respondería? (guess/<día>, 1.47.0): adivinar lo que eligió el otro 1
// Solo cuentan los juegos que los dos ven (gateOn). Al empezar un mes, el primer teléfono que abre la app cierra el
// anterior: guarda liga/<AAAA-MM> = { closed, pts, winners, at } y le regala al ganador un cupón del otro
// (coupons/liga-<AAAA-MM>-<uid>, id fijo para que no salga dos veces). Si empatan, cupón para los dos.
import { setDoc } from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-firestore.js';
import { $, S, esc, icon, paint, on, onShow, expose, write, ref, todayKey, parseDate, nameOf, partnerUid, uid, plural, avatar, gateOn, openSheet, closeSheet } from './core.js';
import { backBar } from './lists.js';
import { spMoments } from './sorpresa.js';

const arrowsScore = r => r.ms + (r.errors ?? r.e ?? 0) * 5000 + (r.hints || 0) * 10000; // igual que arrows.js (menos es mejor)
const ym = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
const prevYm = () => { const d = new Date(); return ym(new Date(d.getFullYear(), d.getMonth() - 1, 1)); };
export const monthName = k => parseDate(k + '-01').toLocaleDateString('es', { month: 'long' });
const people = () => [uid(), partnerUid()].filter(Boolean);

// Puntos del mes: { pts: {uid: n}, rows: [{ day, who, why, n }] }
export function ligaScores(month = ym(), raw = false) {
  const ids = people(), pts = Object.fromEntries(ids.map(u => [u, 0])), rows = [];
  const give = (day, who, n, why) => { if (!(who in pts)) return; pts[who] += n; rows.push({ day, who, n, why }); };
  const days = (col, pre = '') => (S.data[col] || []).filter(d => d.id.startsWith(pre + month)).map(d => [d.id.slice(pre.length), d]);
  const duelDay = (day, d, val, better, name) => {
    const played = ids.filter(u => d[u] && val(d[u]) != null);
    for (const u of played) give(day, u, 1, `${name}: jugó el reto`);
    if (played.length === 2) { const [a, b] = played, va = val(d[a]), vb = val(d[b]); if (va !== vb) give(day, better(va, vb) ? a : b, 2, `${name}: ganó el reto`); }
  };
  if (gateOn('s-arrows')) for (const [day, d] of days('arrows', 'd-')) duelDay(day, d, r => r.ms != null ? arrowsScore(r) : null, (x, y) => x < y, '🏹 Flechas');
  if (gateOn('s-fruta')) for (const [day, d] of days('fruta', 'd-')) duelDay(day, d, r => r.score ?? null, (x, y) => x > y, '🍍 Pura fruta');
  for (const [day, doc] of days('sorpresa')) for (const [, d] of spMoments(doc)) for (const u of ids) if (d[u]) give(day, u, d[u].late ? 1 : 2, d[u].late ? '⚡ Momento sorpresa (tarde)' : '⚡ Momento sorpresa a tiempo');
  for (const [day, d] of days('diary')) for (const u of ids) if (d[u]) give(day, u, 1, '📖 Escribió en el diario');
  // 1.47.0: ¿Qué respondería? (guess/<día>): 1 punto a quien adivinó lo que eligió el otro (cuando ya jugaron los dos)
  if (ids.length === 2) for (const [day, d] of days('guess')) { const [a, b] = ids; if (!d[a] || !d[b]) continue;
    if (d[a].guess === d[b].me) give(day, a, 1, '🔮 Adivinó en ¿Qué respondería?');
    if (d[b].guess === d[a].me) give(day, b, 1, '🔮 Adivinó en ¿Qué respondería?'); }
  if (raw) return { pts, rows };
  // Ajuste escondido del dueño (Administración → Juegos, 1.31.0; historial creíble 1.61.1): liga/adj-<AAAA-MM> =
  // { <uid>: n neto, fake_<uid>: [{ day, n, why }] filas inventadas, hide_<uid>: [{ k, n }] filas reales escondidas
  // (k = día|motivo) }. Lo que esas filas no alcanzan a explicar solo cambia el total, como antes (y los ajustes viejos,
  // que no tienen filas). Cuenta para el cierre del mes.
  const adj = (S.data.liga || []).find(d => d.id === 'adj-' + month) || {};
  for (const u of ids) {
    const hide = {}; for (const h of arr(adj['hide_' + u])) hide[h.k] = (hide[h.k] || 0) + 1;
    for (let i = rows.length - 1; i >= 0; i--) { const r = rows[i], k = rowKey(r);
      if (r.who === u && hide[k]) { hide[k]--; pts[u] -= r.n; rows.splice(i, 1); } }
    for (const f of arr(adj['fake_' + u])) give(f.day, u, Number(f.n) || 0, f.why);
    pts[u] += (Number(adj[u]) || 0) - adjVis(adj, u); // el resto que no tiene fila
  }
  return { pts, rows: rows.sort((a, b) => b.day.localeCompare(a.day)) };
}
const arr = v => Array.isArray(v) ? v : [];
const rowKey = r => `${r.day}|${r.why}`;
const sumN = a => arr(a).reduce((s, x) => s + (Number(x.n) || 0), 0);
const adjVis = (adj, u) => sumN(adj['fake_' + u]) - sumN(adj['hide_' + u]); // lo que el ajuste ya muestra con filas
const leader = pts => { const v = Object.values(pts), mx = Math.max(0, ...v); return mx ? Object.keys(pts).filter(u => pts[u] === mx) : []; };
const hist = () => (S.data.liga || []).filter(d => /^\d{4}-\d{2}$/.test(d.id) && d.closed).sort((a, b) => b.id.localeCompare(a.id));

// Cierre del mes anterior (una vez, cualquiera de los dos teléfonos)
let closing = false;
function closePrev() {
  if (!S.me) return; // se llama 3 s después de un cambio: puede que ya se haya cerrado la sesión
  const p = partnerUid(); if (!p || closing) return;
  const m = prevYm();
  if ((S.data.liga || []).some(d => d.id === m && d.closed)) return;
  const { pts } = ligaScores(m), win = leader(pts);
  if (!win.length) return; // nadie jugó: no hay liga que cerrar
  closing = true;
  write(setDoc(ref('liga', m), { closed: true, pts, winners: win, at: Date.now() }, { merge: true }));
  for (const w of win) {
    if (S.data.coupons.some(c => c.id === `liga-${m}-${w}`)) continue;
    const from = people().find(u => u !== w);
    write(setDoc(ref('coupons', `liga-${m}-${w}`), { text: `Ganaste la liga de ${monthName(m)}: tú eliges el plan del fin de semana`, emoji: '🏆', fromUid: from,
      createdAt: Date.now(), seenAt: null, redeemedAt: null, doneAt: null, fromLiga: m }));
  }
  setTimeout(() => { closing = false; }, 5000);
}

export function ligaCard() {
  const p = partnerUid(); if (!p) return '';
  const { pts } = ligaScores(), me = pts[uid()] || 0, them = pts[p] || 0, last = hist()[0];
  const fresh = last && last.id === prevYm() && Date.now() - last.at < 4 * 864e5;
  const diff = me - them;
  return `<div class="glass stack" style="gap:8px" role="button" onclick="go('s-liga')"><div class="row"><span class="label">${icon('trophy')} Liga de ${monthName(ym())}</span><span class="pill">${new Date(new Date().getFullYear(), new Date().getMonth() + 1, 0).getDate() - new Date().getDate()} días</span></div>
    ${fresh ? `<p class="small" style="margin:0">🏆 ${last.winners.length > 1 ? '¡Empataron' : `¡${esc(nameOf(last.winners[0]))} ganó`} la liga de ${monthName(last.id)}! ${last.winners.length > 1 ? 'Cupón para los dos.' : 'Tiene un cupón para elegir el plan.'}</p>` : ''}
    <div class="liga-score"><span>${avatar(uid(), 26)}<b class="num">${me}</b></span><span class="muted small">vs</span><span><b class="num">${them}</b>${avatar(p, 26)}</span></div>
    <span class="tiny muted">${!me && !them ? 'Jueguen el reto del día, el momento sorpresa, el diario y ¿Qué respondería? para sumar puntos' : diff > 0 ? `Vas ganando por ${plural(diff, 'punto', 'puntos')}` : diff < 0 ? `${esc(nameOf(p))} va ganando por ${plural(-diff, 'punto', 'puntos')}` : 'Van empatados'}</span></div>`;
}

function render() {
  const p = partnerUid(), { pts, rows } = ligaScores(), me = pts[uid()] || 0, them = p ? pts[p] || 0 : 0, mx = Math.max(1, me, them);
  const bar = (u, n) => `<div class="adm-bar"><span class="small">${avatar(u, 22)} ${esc(u === uid() ? 'Tú' : nameOf(u))}</span><span class="adm-barline"><i style="width:${Math.round(n / mx * 100)}%;background:var(--grad)"></i></span><b class="num">${n}</b></div>`;
  const h = hist();
  const wins = u => h.filter(x => x.winners?.includes(u)).length;
  paint('s-liga', `${backBar('Liga del mes')}
    <div class="glass stack"><div class="row"><span class="label">${icon('trophy')} ${monthName(ym()).replace(/^./, c => c.toUpperCase())}</span><span class="tiny muted">El ganador elige el plan 🎟️</span></div>
      ${bar(uid(), me)}${p ? bar(p, them) : ''}</div>
    <div class="glass stack" style="gap:4px"><span class="label">Cómo se suman puntos</span>
      <span class="small">🏹 🍍 Jugar el reto del día de Flechas o Pura fruta: <b>1</b> · ganarle al otro: <b>+2</b></span>
      <span class="small">⚡ Momento sorpresa a tiempo: <b>2</b> · tarde: <b>1</b></span>
      <span class="small">📖 Escribir en el diario: <b>1</b></span>
      <span class="small">🔮 Adivinar lo que eligió el otro en ¿Qué respondería?: <b>1</b></span>
      <span class="tiny muted">El primer día del mes siguiente, a quien gane le llega un cupón del otro para elegir el plan del fin de semana. Si empatan, cupón para los dos.</span></div>
    ${h.length ? `<div class="glass stack" style="gap:4px"><span class="label">Ganadores</span>
      <span class="small">🏆 Tú ${wins(uid())} · ${esc(p ? nameOf(p) : '')} ${p ? wins(p) : 0}</span>
      ${h.slice(0, 12).map(x => `<div class="row"><span class="small">${monthName(x.id).replace(/^./, c => c.toUpperCase())} ${x.id.slice(0, 4)}</span><span class="small">${x.winners.length > 1 ? '🤝 Empate' : '🏆 ' + esc(nameOf(x.winners[0]))} <span class="tiny muted">${Object.values(x.pts || {}).join(' – ')}</span></span></div>`).join('')}</div>` : ''}
    <div class="glass stack"><span class="label">Puntos de este mes</span>
      ${rows.length ? `<ul class="list">${rows.slice(0, 60).map(r => `<li><div class="txt"><span class="small">${esc(r.why)}</span><span class="sub">${esc(r.who === uid() ? 'Tú' : nameOf(r.who))} · ${parseDate(r.day).toLocaleDateString('es', { weekday: 'short', day: 'numeric' })}</span></div><b class="num">+${r.n}</b></li>`).join('')}</ul>`
        : '<p class="small muted" style="margin:0">Todavía no hay puntos este mes.</p>'}</div>`);
}

let t = null;
on('arrows fruta sorpresa diary liga guess', () => { if ($('s-liga')?.classList.contains('active')) render(); clearTimeout(t); t = setTimeout(closePrev, 3000); });
onShow('s-liga', render);
export const ligaSub = () => { const p = partnerUid(); if (!p) return 'Puntos del mes'; const { pts } = ligaScores(); return `Tú ${pts[uid()] || 0} · ${esc(nameOf(p))} ${pts[p] || 0}`; };
/* ---------- Administración → Juegos: ajuste escondido del marcador de este mes ---------- */
export function ligaAdminCard() {
  const p = partnerUid(); if (!p) return '';
  const m = ym(), { pts } = ligaScores(m), adj = (S.data.liga || []).find(d => d.id === 'adj-' + m) || {};
  const row = u => { const a = Number(adj[u]) || 0; return `<div class="row" style="gap:6px;flex-wrap:wrap"><span class="small">${avatar(u, 22)} ${esc(u === uid() ? 'Tú' : nameOf(u))} <b class="num">${pts[u] || 0}</b>
      <span class="tiny muted">${a ? `(ajuste ${a > 0 ? '+' : ''}${a})` : ''}</span></span>
    <span class="row" style="gap:4px">${[-5, -1, 1, 5].map(n => `<button class="chip" onclick="ligaAdj('${u}',${n})">${n > 0 ? '+' : '−'}${Math.abs(n)}</button>`).join('')}</span></div>`; };
  return `<div class="glass stack"><span class="label">${icon('trophy')} Liga de ${monthName(m)}: ajuste escondido</span>
    <p class="small muted" style="margin:0">Suma o resta puntos y la lista de la liga cuadra: al sumar salen puntos con motivos normales (reto, diario, momento sorpresa…) en días de este mes; al restar se quitan o se esconden puntos. Lo que no cuadre exacto solo cambia el marcador. Cuenta para el cierre del mes.</p>
    ${row(uid())}${row(p)}
    ${people().some(x => Number(adj[x]) || arr(adj['fake_' + x]).length || arr(adj['hide_' + x]).length) ? `<button class="btn ghost small" onclick="ligaAdj(null,0)">Quitar el ajuste de este mes</button>` : ''}</div>`;
}
// Motivos que puede llevar una fila inventada: los mismos textos y puntos que da ligaScores (sin «ganó el reto», que
// necesita que el otro haya jugado ese día)
const fakeWhys = () => [
  ...(gateOn('s-arrows') ? [['🏹 Flechas: jugó el reto', 1]] : []),
  ...(gateOn('s-fruta') ? [['🍍 Pura fruta: jugó el reto', 1]] : []),
  ['⚡ Momento sorpresa a tiempo', 2], ['⚡ Momento sorpresa (tarde)', 1], ['📖 Escribió en el diario', 1], ['🔮 Adivinó en ¿Qué respondería?', 1]];
const pick = a => a[Math.floor(Math.random() * a.length)];
function ligaAdj(u, n) {
  const m = ym(), id = 'adj-' + m, cur = (S.data.liga || []).find(d => d.id === id) || {};
  if (!u) { // quitar el ajuste: vuelve todo a lo real
    write(setDoc(ref('liga', id), { ...Object.fromEntries(people().flatMap(x => [[x, 0], ['fake_' + x, []], ['hide_' + x, []]])), at: Date.now() }, { merge: true }));
    return;
  }
  const fake = [...arr(cur['fake_' + u])], hide = [...arr(cur['hide_' + u])], total = (Number(cur[u]) || 0) + n;
  // Se busca que las filas expliquen todo el ajuste (también el resto que quedó sin fila en un cambio anterior)
  const diff = total - adjVis(cur, u);
  let left = Math.abs(diff);
  const take = (list, fits) => { // saca de la lista (de atrás para adelante) un elemento que quepa en lo que falta
    for (let i = list.length - 1; i >= 0; i--) if (fits(list[i])) { const [x] = list.splice(i, 1); left -= Number(x.n) || 0; return true; }
    return false; };
  const shown = () => { const { rows } = ligaScores(m, true), h = {}; for (const x of hide) h[x.k] = (h[x.k] || 0) + 1;
    const real = rows.filter(r => r.who === u && !(h[rowKey(r)] > 0 && h[rowKey(r)]--)); return { real, all: [...real, ...fake.map(f => ({ ...f, who: u }))] }; };
  if (diff > 0) {
    // primero vuelven las filas reales escondidas, después se inventan filas en días de este mes (hasta hoy)
    while (left > 0 && take(hide, h => h.n <= left));
    const today = new Date().getDate(), whys = fakeWhys();
    for (let tries = 0; left > 0 && tries < 300; tries++) {
      const [why, pts] = pick(whys); if (pts > left) continue;
      const day = `${m}-${String(1 + Math.floor(Math.random() * today)).padStart(2, '0')}`;
      const taken = shown().all.some(r => r.day === day && (r.why === why || (why.startsWith('⚡') && r.why.startsWith('⚡'))));
      if (taken) continue;
      fake.push({ day, n: pts, why }); left -= pts;
    }
  } else if (diff < 0) {
    // primero se quitan filas inventadas, después se esconden filas reales al azar
    while (left > 0 && take(fake, f => f.n <= left));
    for (let tries = 0; left > 0 && tries < 100; tries++) {
      const opts = shown().real.filter(r => r.n <= left); if (!opts.length) break;
      const r = pick(opts); hide.push({ k: rowKey(r), n: r.n }); left -= r.n;
    }
  }
  write(setDoc(ref('liga', id), { [u]: total, ['fake_' + u]: fake, ['hide_' + u]: hide, at: Date.now() }, { merge: true }));
}
expose({ ligaAdj });
