// Gastos compartidos: quién pagó qué y quién le debe a quién, y todo para gastar menos en comida, salidas y fiestas:
// - Anotar rápido (quickSpend): teclado de números y un toque en la categoría guarda (sin «Guardar» ni confirmar; se
//   puede deshacer). Pagué yo · a medias · hoy por defecto. Gastos frecuentes, repetir el último y montos rápidos.
//   Atajo del ícono «Anotar gasto» (./?gasto) y desde el aviso del banco (#banco=<texto>, ver bankTutorial).
// - Salida en curso (money/out): lo que se anote mientras está activa se suma a esa salida; al final queda agrupado.
// - Presupuesto semanal para gustos (money/cfg.week, categorías weekCats) con termómetro en Inicio y en Gastos.
// - Alcancías (money/g-<ts>): metas de ahorro; lo que sobra del presupuesto de la semana pasa solo a la elegida (cfg.goal).
// - Resumen del domingo: tarjeta aquí y aviso del Worker (notificaciones/worker.js, tipo «money»).
// - De viaje (1.78.0): «Anotar» abre en la moneda del destino, botón flotante con lo de hoy y «Anotar después» (solo el
//   monto; queda pending: true y se completa luego en pendSheet). Un pendiente ya cuenta en totales y balance.
// Datos: expenses { desc, amount, paidBy, split: half|full|none, cat, date, tripId, outing, createdAt, by, orig?, pending? } ·
//   money/cfg { week, weekCats[], goal, lastRoll } · money/out { active, oid, name, limit, startAt, by, warned } ·
//   money/g-<ts> { kind:'goal', name, emoji, target, saved, at, by, log[{ by, amount, at, auto }] }.
import { setDoc, deleteDoc, updateDoc, increment, arrayUnion, runTransaction, deleteField } from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-firestore.js';
import { $, S, db, esc, icon, paint, on, expose, toast, openSheet, closeSheet, write, ref, newRef, go, IOS, ANDROID,
         parseDate, fmtShort, todayKey, dayKey, fmtMoney, nameOf, partnerUid, partnerName, uid, ask, celebrate, markActive, undoBar, softDelete, warn } from './core.js';
import { EXPENSE_CATS, CURRENCIES } from './data.js';
import { backBar } from './lists.js';
import { notify, meForPartner } from './push.js';

const owedPart = e => e.type === 'settle' ? e.amount : e.split === 'none' ? 0 : (e.split === 'full' ? e.amount : e.amount / 2);
// Positivo: tu pareja te debe. Negativo: tú le debes.
export function balance() {
  let net = 0;
  for (const e of S.data.expenses) net += e.paidBy === uid() ? owedPart(e) : -owedPart(e);
  return Math.round(net * 100) / 100;
}
export const catOf = c => EXPENSE_CATS.find(([e]) => e === c) || EXPENSE_CATS[EXPENSE_CATS.length - 1];
const monthName = k => { const [y, m] = k.split('-'); return new Date(+y, +m - 1, 1).toLocaleDateString('es', { month: 'long', year: 'numeric' }); };
const QUICK_CATS = ['🍽️', '🎬', '🎉', '🛒', '📦'];
const GUSTOS = ['🍽️', '🎬', '🎉'];
const SPLITS = { half: 'A medias: el otro debe la mitad', full: 'El otro debe todo', none: 'Nadie debe: cada quien lo suyo' };
// Cómo quedan las cuentas de un gasto, dicho claro: quién le debe cuánto a quién (desde mi lado si me toca)
export function debtTxt(split, paidBy, amount) {
  const other = paidBy === uid() ? partnerUid() : uid();
  if (split === 'none' || !other) return 'Nadie debe nada';
  const owes = split === 'full' ? amount : amount / 2;
  const m = amount ? ' ' + fmtMoney(owes) : (split === 'full' ? ' todo' : ' la mitad');
  return other === uid() ? `Le debes${m} a ${nameOf(paidBy)}` : `${nameOf(other)} te debe${m}`;
}
// La última forma de dividir que eligieron en este teléfono queda como la de siempre
export const lastSplit = () => { try { return localStorage.getItem('futari-split') || 'half'; } catch { return 'half'; } };
const keepSplit = s => { try { localStorage.setItem('futari-split', s); } catch {} };

/* ---------- Datos de apoyo ---------- */
const cfg = () => S.data.money.find(d => d.id === 'cfg') || {};
const outing = () => { const o = S.data.money.find(d => d.id === 'out'); return o?.active ? o : null; };
const goals = () => S.data.money.filter(d => d.kind === 'goal').sort((a, b) => (a.done ? 1 : 0) - (b.done ? 1 : 0) || a.at - b.at);
const spends = () => S.data.expenses.filter(e => e.type !== 'settle');
const shiftKey = (k, n) => { const d = parseDate(k); d.setDate(d.getDate() + n); return dayKey(d); };
// Semana de lunes a domingo
export const weekStart = (k = todayKey()) => { const d = parseDate(k); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return dayKey(d); };
const weekCats = () => cfg().weekCats?.length ? cfg().weekCats : GUSTOS;
const spentIn = (from, to, cats) => spends().filter(e => e.date >= from && e.date <= to && (!cats || cats.includes(e.cat))).reduce((s, e) => s + e.amount, 0);
function weekState(k = todayKey()) {
  const from = weekStart(k), to = shiftKey(from, 6), budget = Number(cfg().week) || 0, spent = spentIn(from, to, weekCats());
  const daysLeft = Math.max(0, Math.round((parseDate(to) - parseDate(k)) / 864e5) + 1);
  return { from, to, budget, spent, left: budget - spent, pct: budget ? spent / budget : 0, daysLeft };
}
const tone = pct => pct >= 1 ? 'over' : pct >= 0.8 ? 'warn' : 'ok';
const catsTxt = cats => cats.map(c => catOf(c)[0]).join('');

/* ---------- Tarjeta de Inicio y termómetro ---------- */
// Filas para la tarjeta «Hoy» de Inicio: presupuesto de la semana en amarillo/rojo y salida en curso
export function moneyTodayRows() {
  const out = [], w = weekState(), o = outing();
  if (o) { const t = spends().filter(e => e.outing === o.oid).reduce((s, e) => s + e.amount, 0); out.push(['🎉', `<b>${esc(o.name)}</b> en curso: ${fmtMoney(t)}${o.limit ? ` de ${fmtMoney(o.limit)}` : ''}`, 'quickSpend()']); }
  // De viaje: cuánto llevan gastado en el viaje (y hoy), toca para ir a 💸 Dinero del viaje
  const tn = tripNow();
  if (tn) { const ex = S.data.expenses.filter(e => e.tripId === tn.id && e.type !== 'settle'), t = ex.reduce((s, e) => s + e.amount, 0), hoy = ex.filter(e => e.date === todayKey()).reduce((s, e) => s + e.amount, 0);
    out.push(['✈️', `<b>${esc(tn.name)}</b>: ${fmtMoney(t)}${tn.budget ? ` de ${fmtMoney(tn.budget)}` : ''}${hoy ? ` · hoy ${fmtMoney(hoy)}` : ''}`, `openTrip('${tn.id}');tripTab('money')`]); }
  const np = pendings().length;
  if (np) out.push(['🕓', `${np} ${np === 1 ? 'gasto' : 'gastos'} por completar`, 'openPend()']);
  if (w.budget && w.pct >= 0.8) out.push([w.pct >= 1 ? '🔴' : '🟡', w.pct >= 1 ? `Se pasaron ${fmtMoney(-w.left)} del presupuesto de la semana` : `Quedan ${fmtMoney(w.left)} del presupuesto de la semana (${w.daysLeft === 1 ? 'último día' : `${w.daysLeft} días`})`, "go('s-money')"]);
  return out;
}
function thermo(w) {
  return `<div class="thermo ${tone(w.pct)}"><i style="width:${Math.min(100, Math.round(w.pct * 100))}%"></i></div>
    <div class="row small"><span><b class="num">${fmtMoney(w.spent)}</b> <span class="muted">de ${fmtMoney(w.budget)}</span></span>
    <span class="${w.left < 0 ? 'bad' : 'muted'}">${w.left >= 0 ? `quedan <b class="num">${fmtMoney(w.left)}</b>` : `se pasaron <b class="num">${fmtMoney(-w.left)}</b>`} · ${w.daysLeft === 1 ? 'último día' : `faltan ${w.daysLeft} días`}</span></div>`;
}
function outingBanner(o) {
  const items = spends().filter(e => e.outing === o.oid), total = items.reduce((s, e) => s + e.amount, 0);
  return `<div class="outing ${o.limit && total > o.limit ? 'over' : ''}"><div class="row"><b>🎉 ${esc(o.name)}</b><span class="num"><b>${fmtMoney(total)}</b>${o.limit ? ` <span class="muted">de ${fmtMoney(o.limit)}</span>` : ''}</span></div>
    <div class="row"><span class="tiny muted">${items.length} ${items.length === 1 ? 'gasto' : 'gastos'} · lo que anoten se suma aquí</span><button class="link" onclick="endOuting()">Terminar</button></div></div>`;
}
export function moneyCard() {
  const w = weekState(), o = outing();
  const mk = todayKey().slice(0, 7), month = spends().filter(e => e.date?.startsWith(mk) && weekCats().includes(e.cat)).reduce((s, e) => s + e.amount, 0);
  return `<div class="glass stack money-card" style="gap:8px"><div class="row"><span class="label">💸 Gustos de la semana ${catsTxt(weekCats())}</span><button class="link" onclick="go('s-money')">Gastos</button></div>
    ${w.budget ? thermo(w) : `<p class="small muted" style="margin:0">Pongan un presupuesto semanal para comida, salidas y fiestas y aquí verán cuánto les queda.</p><button class="btn ghost small" onclick="budgetSheet()">Poner presupuesto</button>`}
    ${o ? outingBanner(o) : ''}
    <div class="grid2"><button class="btn" onclick="quickSpend()">${icon('plus')} Anotar gasto</button><button class="btn ghost" onclick="${o ? 'quickSpend()' : 'startOuting()'}">${o ? '➕ A la salida' : '🎉 Salimos'}</button></div>
    <p class="tiny muted center" style="margin:0">Este mes en gustos: <b class="num">${fmtMoney(month)}</b> · <button class="link tiny" onclick="moneyCharts()">📈 Gráficos</button> · <button class="link tiny" onclick="moneyTour()">📖 Cómo funciona</button></p></div>`;
}

/* ---------- Pantalla Gastos ---------- */
function render() {
  const bal = balance(), pn = esc(partnerName());
  const ym = todayKey().slice(0, 7);
  const thisMonth = spends().filter(e => e.date?.startsWith(ym));
  const total = thisMonth.reduce((s, e) => s + e.amount, 0);
  const byCat = EXPENSE_CATS.map(([e, l]) => [e, l, thisMonth.filter(x => x.cat === e).reduce((s, x) => s + x.amount, 0)]).filter(c => c[2] > 0).sort((a, b) => b[2] - a[2]);
  const w = weekState(), o = outing();
  // Lista: los gastos de una misma salida van juntos en una fila que se abre
  const fq = norm(mvF.q), items = [...S.data.expenses].filter(e => (!mvF.cat || e.cat === mvF.cat) && (!mvF.who || e.paidBy === mvF.who) && (!fq || norm(e.desc).includes(fq) || norm(catOf(e.cat)[1]).includes(fq))).sort((a, b) => (b.date || '').localeCompare(a.date || '') || b.createdAt - a.createdAt).slice(0, 120);
  const seenOut = new Set();
  let lastMonth = null, list = '';
  const row = e => {
    const [ce, cl] = e.type === 'settle' ? ['🤝', 'Pago'] : e.pending ? ['🕓', 'Por completar'] : catOf(e.cat);
    const trip = e.tripId && S.data.trips.find(t => t.id === e.tripId);
    return `<li ${e.type === 'settle' ? '' : `data-swr="editExpense|${e.id}"`} data-swl="delExpense|${e.id}"><span style="font-size:22px">${ce}</span><div class="txt" role="button" tabindex="0" style="cursor:pointer" ${e.type === 'settle' ? '' : `onclick="openExpense({id:'${e.id}'})"`}>${esc(e.type === 'settle' ? `${nameOf(e.paidBy)} saldó cuentas` : e.desc || cl)}
      <span class="sub">${fmtShort(parseDate(e.date))} · ${e.type === 'settle' ? '' : `pagó ${esc(nameOf(e.paidBy))} · ${esc(debtTxt(e.split || 'half', e.paidBy, e.amount))}`}${trip ? ` · ${esc(trip.name)}` : ''}${e.items?.length ? ` · 🧾 ${e.items.length}` : ''}</span></div>
      <b class="num">${fmtMoney(e.amount)}${e.orig ? `<small class="muted" style="display:block;font-weight:500;font-size:11px">${esc(e.orig.amount)} ${esc(e.orig.cur)}</small>` : ''}</b><button class="del" aria-label="Borrar" onclick="delExpense('${e.id}')">${icon('trash')}</button></li>`;
  };
  for (const e of items) {
    const mk = (e.date || '').slice(0, 7);
    if (mk !== lastMonth) { list += `<li class="label" style="border:0;padding:14px 0 4px">${monthName(mk)}</li>`; lastMonth = mk; }
    if (e.outing) {
      if (seenOut.has(e.outing)) continue; seenOut.add(e.outing);
      const grp = S.data.expenses.filter(x => x.outing === e.outing).sort((a, b) => a.createdAt - b.createdAt), sum = grp.reduce((s, x) => s + x.amount, 0);
      list += `<li class="outing-row"><details><summary><span style="font-size:22px">🎉</span><div class="txt">${esc(e.outName || 'Salida')}<span class="sub">${fmtShort(parseDate(e.date))} · ${grp.length} ${grp.length === 1 ? 'gasto' : 'gastos'}${o?.oid === e.outing ? ' · en curso' : ''}</span></div><b class="num">${fmtMoney(sum)}</b></summary>
        <ul class="list">${grp.map(row).join('')}</ul></details></li>`;
      continue;
    }
    list += row(e);
  }
  // Resumen de la semana pasada y esta
  const lastFrom = shiftKey(weekStart(), -7), lastTo = shiftKey(lastFrom, 6);
  const wk = (from, to) => Object.fromEntries(GUSTOS.map(c => [c, spentIn(from, to, [c])]));
  const now = wk(w.from, w.to), prev = wk(lastFrom, lastTo), nowT = spentIn(w.from, w.to), prevT = spentIn(lastFrom, lastTo);
  const diff = (a, b) => !b ? '' : a > b ? `<span class="bad">▲ ${Math.round((a / b - 1) * 100)}%</span>` : a < b ? `<span class="good">▼ ${Math.round((1 - a / b) * 100)}%</span>` : '';
  paint('s-money', `${backBar('Gastos', 's-more', `<button class="icon-btn" onclick="moneyTour()" aria-label="Cómo funciona Gastos">📖</button><button class="icon-btn" onclick="moneyCharts()" aria-label="Gráficos de gastos">📈</button><button class="btn small" onclick="quickSpend()">${icon('plus')} Gasto</button>`)}
    <div class="glass stack money-card" style="gap:8px"><div class="row"><span class="label">💸 Gustos de la semana ${catsTxt(weekCats())}</span><button class="link" onclick="budgetSheet()">${w.budget ? 'Cambiar' : 'Poner presupuesto'}</button></div>
      ${w.budget ? thermo(w) : '<p class="small muted" style="margin:0">Sin presupuesto semanal todavía. Pónganlo y lo que les sobre cada semana pasa solo a su alcancía 🐷.</p>'}
      ${o ? outingBanner(o) : `<button class="btn ghost" onclick="startOuting()">🎉 Salimos: sumar lo de esta salida</button>`}
      <div class="row" style="justify-content:center;gap:18px;flex-wrap:wrap"><button class="link" onclick="bankTutorial()">⚡ Que se anote desde el aviso del banco</button><button class="link" onclick="moneyTour()">📖 Cómo funciona</button></div></div>
    ${pendBanner()}
    ${goalsCard()}
    <div class="glass stack" style="gap:6px"><div class="row"><span class="label">📊 Esta semana vs. la pasada</span></div>
      ${GUSTOS.map(c => `<div class="row small"><span>${catOf(c).join(' ')}</span><span><b class="num">${fmtMoney(now[c])}</b> <span class="muted">· antes ${fmtMoney(prev[c])}</span> ${diff(now[c], prev[c])}</span></div>`).join('')}
      <div class="row small" style="border-top:1px solid var(--line);padding-top:6px"><span>Todo</span><span><b class="num">${fmtMoney(nowT)}</b> <span class="muted">· antes ${fmtMoney(prevT)}</span> ${diff(nowT, prevT)}</span></div></div>
    <div class="glass stack center">
      <span class="label" style="justify-content:center">Balance</span>
      <div class="money ${bal ? 'grad-text' : ''}">${bal === 0 ? 'Están a mano' : fmtMoney(Math.abs(bal))}</div>
      <p class="muted" style="margin:0">${bal > 0 ? `${pn} te debe` : bal < 0 ? `Le debes a ${pn}` : 'Nadie le debe nada a nadie'}</p>
      ${(() => { const last = S.data.expenses.filter(e => e.type === 'settle').sort((a, b) => b.createdAt - a.createdAt)[0]; if (!last) return ''; const since = S.data.expenses.filter(e => e.type !== 'settle' && e.createdAt > last.createdAt && e.split !== 'none'); return `<p class="tiny muted" style="margin:0">Desde que saldaron el ${fmtShort(parseDate(last.date))}: ${since.length} ${since.length === 1 ? 'gasto compartido' : 'gastos compartidos'} por ${fmtMoney(since.reduce((s, e) => s + e.amount, 0))}</p>`; })()}
      ${bal ? `<button class="btn ghost" onclick="settleUp()">Saldar cuentas</button>` : ''}</div>
    <div class="glass stack"><div class="row"><span class="label">Este mes</span><b class="num">${fmtMoney(total)}</b></div>
      ${byCat.length ? `<div class="bars">${byCat.map(([e, l, v]) => `<div class="bar"><span>${e} ${l}</span><div class="progress"><i style="width:${Math.round(v / total * 100)}%"></i></div><span class="num">${fmtMoney(v)}</span></div>`).join('')}</div>`
        : '<p class="small muted" style="margin:0">Sin gastos este mes</p>'}</div>
    <div class="glass"><div class="row"><span class="label">Movimientos</span><button class="link" onclick="openExpense()">Con más detalle</button></div>
      <input id="mvQ" placeholder="Buscar: pizza, Uber…" aria-label="Buscar movimientos" value="${esc(mvF.q)}" oninput="mvFilter('q', this.value)" style="margin-top:8px">
      <div class="chips scroll" style="margin-top:8px"><button class="chip ${!mvF.cat && !mvF.who ? 'on' : ''}" onclick="mvFilter('all')">Todos</button>
        ${[uid(), partnerUid()].filter(Boolean).map(u => `<button class="chip ${mvF.who === u ? 'on' : ''}" onclick="mvFilter('who','${u}')">Pagó ${u === uid() ? 'yo' : esc(nameOf(u))}</button>`).join('')}
        ${[...new Set(S.data.expenses.map(e => e.cat).filter(Boolean))].map(c => `<button class="chip ${mvF.cat === c ? 'on' : ''}" onclick="mvFilter('cat','${c}')">${catOf(c).join(' ')}</button>`).join('')}</div>
      ${mvF.cat || mvF.who || mvF.q ? `<p class="small" style="margin:8px 0 0">Total de lo filtrado: <b class="num">${fmtMoney(items.filter(e => e.type !== 'settle').reduce((s, e) => s + e.amount, 0))}</b> · ${items.length} ${items.length === 1 ? 'movimiento' : 'movimientos'}</p>` : ''}
      <ul class="list">${list || `<li class="empty">${mvF.cat || mvF.who || mvF.q ? 'Nada con ese filtro' : 'Anoten el primer gasto con el botón de arriba'}</li>`}</ul>
      <p class="tiny muted center" style="margin:6px 0 0">Toca un gasto para editarlo</p></div>`);
}

// Filtros de Movimientos (en memoria, por teléfono)
const mvF = { q: '', cat: '', who: '' };
const norm = t => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
let mvTimer = null;
function mvFilter(k, v) {
  if (k === 'all') { mvF.cat = ''; mvF.who = ''; mvF.q = ''; }
  else if (k === 'q') { mvF.q = v; clearTimeout(mvTimer); mvTimer = setTimeout(() => { render(); const i = $('mvQ'); if (i) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); } }, 300); return; }
  else mvF[k] = mvF[k] === v ? '' : v;
  render();
}

/* ---------- Anotar rápido ---------- */
let Q = null; // { amt: 'texto' (en cur), cur, rate, rateDay, rateErr, desc, paidBy, split, date, tripId, trip0 }
const shown = () => fmtCur(Number(Q.amt || 0), Q.cur);
const BIG_CUR = ['CRC', 'COP', 'CLP']; // monedas sin decimales: tecla 000 y botones de miles
export const fmtCur = (n, c) => { try { return new Intl.NumberFormat('es', { style: 'currency', currency: c, currencyDisplay: 'narrowSymbol', minimumFractionDigits: 0, maximumFractionDigits: 2 }).format(n || 0); } catch { return `${n} ${c}`; } };
const fmtOrig = e => e.orig ? fmtCur(e.orig.amount, e.orig.cur) : fmtMoney(e.amount);
// Lo que más anotan (últimos 120 días): misma descripción, categoría y monto, al menos 2 veces
function frequent() {
  const since = shiftKey(todayKey(), -120), cnt = new Map();
  for (const e of spends()) {
    if (!e.desc || e.pending || e.date < since || e.outing && !e.desc) continue;
    const k = `${e.cat}|${e.desc.trim().toLowerCase()}|${e.orig ? e.orig.amount + e.orig.cur : e.amount}`;
    const c = cnt.get(k) || { n: 0, e }; c.n++; if (e.createdAt > c.e.createdAt) c.e = e; cnt.set(k, c);
  }
  return [...cnt.values()].filter(c => c.n >= 2).sort((a, b) => b.n - a.n).slice(0, 6).map(c => c.e);
}
const lastMine = () => [...spends()].filter(e => e.by === uid() && !e.pending).sort((a, b) => b.createdAt - a.createdAt)[0];
export function quickSpend(pre = {}) {
  const t = pre.tripId !== undefined ? S.data.trips.find(x => x.id === pre.tripId) : tripNow();
  // Un monto que ya viene puesto (cancha, enlace, banco) está en la moneda de Ajustes, salvo que digan otra
  Q = { amt: pre.amount ? String(Math.round(pre.amount * 100) / 100) : '', desc: pre.desc || '', paidBy: uid(), split: lastSplit(), date: todayKey(), note: pre.note || '', items: pre.items || [],
    tripId: t?.id || null, trip0: pre.tripId || null, setTrip: !!pre.tripId, cur: pre.cur || (pre.amount ? home() : t?.currency || home()) };
  qsRate(); paintQuick();
}
/* Moneda del viaje en «Anotar rápido»: se escribe en la del destino y se guarda convertido (orig = lo que se escribió).
   Sin internet usa el último tipo de cambio que conozca el teléfono; si no hay ninguno, se escribe a mano. */
function knownRate(cur) {
  try { const c = JSON.parse(localStorage.getItem(`futari-rate-${home()}-${cur}`)); if (c?.r > 0) return { r: c.r, today: c.day === todayKey() }; } catch {}
  const e = spends().filter(x => x.orig?.cur === cur && x.orig.rate > 0).sort((a, b) => b.createdAt - a.createdAt)[0];
  return e ? { r: e.orig.rate, today: e.date === todayKey() } : { r: 0, today: false };
}
async function qsRate() {
  const q = Q, cur = q.cur, k = cur === home() ? null : knownRate(cur);
  q.rate = k?.r || 0; q.rateToday = !!k?.today; q.rateErr = false;
  if (!k) return;
  let r = 0;
  try { r = await Promise.race([rateFor(cur), new Promise((_, no) => setTimeout(no, 7000))]); } catch {}
  if (Q !== q || q.cur !== cur) return;
  if (r > 0) { q.rate = r; q.rateToday = true; } else if (!q.rate) q.rateErr = true;
  qsConv();
}
function convHTML() {
  if (Q.cur === home()) return '';
  if (!Q.rate) return Q.rateErr ? `Sin internet para el tipo de cambio: 1 ${esc(Q.cur)} = <input id="qsRateIn" inputmode="decimal" aria-label="Tipo de cambio" style="width:90px;padding:4px 8px" oninput="qsRateTyped(this.value)"> ${esc(home())}` : 'Buscando el tipo de cambio…';
  const a = Number(Q.amt || 0);
  return `${a ? `≈ <b>${fmtMoney(a * Q.rate)}</b> · ` : ''}1 ${esc(Q.cur)} = ${fmtMoney(Q.rate)}${Q.rateToday ? '' : ' (último guardado)'}`;
}
function qsConv() { const el = $('qsConv'); if (el) { el.innerHTML = convHTML(); el.hidden = !el.innerHTML; } }
function qsRateTyped(v) {
  const r = Number(String(v).replace(',', '.')); if (!Q || !(r > 0)) { if (Q) Q.rate = 0; return; }
  Q.rate = r;
  try { localStorage.setItem(`futari-rate-${home()}-${Q.cur}`, JSON.stringify({ day: '', r })); } catch {}
}
const qsCurs = () => [...new Set([S.data.trips.find(t => t.id === Q.tripId)?.currency, Q.cur, home(), 'USD'].filter(Boolean))];
// Al cambiar de viaje o de día, la moneda lo sigue solo si todavía no han escrito nada
function qsFollowCur() { if (Q.setCur || Q.amt) return; Q.cur = S.data.trips.find(t => t.id === Q.tripId)?.currency || home(); qsRate(); }
// De viaje (o a una semana de salir) deja guardado el tipo de cambio, para poder anotar sin internet
let ratePre = 0;
function preRate() {
  const k = todayKey(), t = tripNow() || S.data.trips.find(x => x.start && x.start > k && x.start <= shiftKey(k, 7));
  if (!t?.currency || t.currency === home() || Date.now() - ratePre < 30 * 60000) return;
  ratePre = Date.now(); rateFor(t.currency).catch(() => {});
}
// Viaje en curso (Viajes): lo que se anota rápido se suma a ese viaje, salvo que lo quiten con el chip ✈️
const tripNow = (k = todayKey()) => (S.data.trips || []).find(t => t.start && t.start <= k && (t.end || t.start) >= k);
function paintQuick() {
  const p = partnerUid(), o = outing(), fr = frequent(), last = lastMine(), crc = BIG_CUR.includes(Q.cur), foreign = Q.cur !== home() || (S.data.trips.find(t => t.id === Q.tripId)?.currency || home()) !== home();
  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', crc ? '000' : '.', '0', '⌫'];
  openSheet(`<div class="stack qs" style="gap:10px">
    <div class="qs-amt" id="qsAmt" aria-live="polite">${shown()}</div>
    <p class="tiny muted center" id="qsConv" style="margin:-8px 0 0" ${convHTML() ? '' : 'hidden'}>${convHTML()}</p>
    ${Q.note ? `<p class="tiny muted center" style="margin:-6px 0 0">${esc(Q.note)}</p>` : ''}
    <input id="qsDesc" maxlength="60" placeholder="¿En qué? (opcional)" aria-label="Descripción" value="${esc(Q.desc)}" oninput="qsDescIn(this.value)">
    ${o ? `<div class="qs-out">🎉 Se suma a <b>${esc(o.name)}</b></div>` : ''}
    ${fr.length || last ? `<div class="qs-chips">${last ? `<button class="chip" onclick="qsRepeat()">↺ Repetir: ${esc(last.desc || catOf(last.cat)[1])} ${esc(fmtOrig(last))}</button>` : ''}${fr.map((e, i) => `<button class="chip" onclick="qsFreq(${i})">${catOf(e.cat)[0]} ${esc(e.desc)} ${esc(fmtOrig(e))}</button>`).join('')}</div>` : ''}
    <div class="qs-plus">${(crc ? [1000, 5000, 10000] : [1, 5, 10]).map(n => `<button class="chip" onclick="qsAdd(${n})">+${esc(fmtCur(n, Q.cur))}</button>`).join('')}</div>
    <div class="qs-keys">${keys.map(k => `<button onclick="qsKey('${k}')" aria-label="${k === '⌫' ? 'Borrar' : k}">${k}</button>`).join('')}</div>
    <p class="tiny muted center" style="margin:0">Toca la categoría y queda anotado</p>
    <div class="qs-cats">${QUICK_CATS.map(c => `<button class="btn ${GUSTOS.includes(c) ? '' : 'ghost'}" onclick="qsSave('${c}')">${catOf(c)[0]}<small>${catOf(c)[1]}</small></button>`).join('')}
      <button class="btn ghost" onclick="qsMore()">⋯<small>Más</small></button></div>
    ${Q.tripId ? '<button class="btn ghost small" onclick="qsLater()">🕓 Anotar después (solo el monto)</button>' : ''}
    <div class="qs-opts">
      ${foreign ? `<button class="chip on" onclick="qsToggle('cur')" aria-label="Moneda: ${esc(Q.cur)}. Tocar para cambiarla">💱 ${esc(Q.cur)}</button>` : ''}
      <button class="chip" onclick="qsToggle('paid')">💳 Pagó ${Q.paidBy === uid() ? 'yo' : esc(nameOf(p))}</button>
      <button class="chip" onclick="qsToggle('split')">➗ ${esc(debtTxt(Q.split, Q.paidBy, 0))}</button>
      <button class="chip" onclick="qsToggle('date')">📅 ${Q.date === todayKey() ? 'Hoy' : Q.date === shiftKey(todayKey(), -1) ? 'Ayer' : fmtShort(parseDate(Q.date))}</button>
      ${(tn => tn ? `<button class="chip ${Q.tripId ? 'on' : ''}" onclick="qsToggle('trip')">✈️ ${Q.tripId ? esc(tn.name) : 'Sin viaje'}</button>` : '')(S.data.trips.find(t => t.id === (Q.tripId || Q.trip0)) || tripNow(Q.date))}
    </div></div>`);
}
const qsDescIn = v => { if (Q) Q.desc = v; };
function qsKey(k) {
  if (!Q) return;
  if (k === '⌫') Q.amt = Q.amt.slice(0, -1);
  else if (k === '.') { if (!Q.amt.includes('.')) Q.amt = (Q.amt || '0') + '.'; }
  else if ((Q.amt + k).replace('.', '').length <= 10) Q.amt = (Q.amt === '0' ? '' : Q.amt) + k;
  navigator.vibrate?.(5);
  $('qsAmt').textContent = shown(); qsConv();
}
function qsAdd(n) { if (!Q) return; Q.amt = String(Math.round((Number(Q.amt || 0) + n) * 100) / 100); $('qsAmt').textContent = shown(); qsConv(); navigator.vibrate?.(5); }
function qsToggle(what) {
  const p = partnerUid();
  if (what === 'paid' && p) { Q.paidBy = Q.paidBy === uid() ? p : uid(); Q.setPaid = true; }
  if (what === 'split') { Q.split = { half: 'full', full: 'none', none: 'half' }[Q.split]; keepSplit(Q.split); Q.setSplit = true; }
  if (what === 'date') { Q.date = Q.date === todayKey() ? shiftKey(todayKey(), -1) : Q.date === shiftKey(todayKey(), -1) ? shiftKey(todayKey(), -2) : todayKey(); if (!Q.setTrip) { Q.tripId = tripNow(Q.date)?.id || null; qsFollowCur(); } }
  if (what === 'trip') { Q.tripId = Q.tripId ? null : Q.trip0 || tripNow(Q.date)?.id || null; Q.setTrip = true; qsFollowCur(); }
  if (what === 'cur') { const l = qsCurs(); Q.cur = l[(l.indexOf(Q.cur) + 1) % l.length]; Q.setCur = true; qsRate(); }
  paintQuick();
}
function qsMore() {
  openSheet(`<div class="stack"><h2>Categoría</h2><div class="qs-cats">${EXPENSE_CATS.map(([e, l]) => `<button class="btn ghost" onclick="qsSave('${e}')">${e}<small>${l}</small></button>`).join('')}</div>
    <button class="link" onclick="qsBack()">← Volver</button></div>`);
}
const qsBack = () => paintQuick();
function qsFreq(i) { const e = frequent()[i]; if (!e) return; qsLike(e); Q.desc = e.desc; qsSave(e.cat); }
// Repetir un gasto: mismo monto en la moneda en que se anotó (con el tipo de cambio de ahora)
function qsLike(e) { Q.amt = String(e.orig?.amount ?? e.amount); Q.cur = e.orig?.cur || home(); qsRate(); }
function qsRepeat() { const e = lastMine(); if (!e) return; qsLike(e); Q.desc = e.desc || ''; Q.paidBy = e.paidBy; Q.split = e.split || 'half'; qsSave(e.cat); }
const qsLater = () => qsSave('📦', true);
function qsSave(cat, later) {
  if (!Q) return warn('qsSave sin hoja abierta', 'gastos');
  let amount = Math.round(Number(Q.amt || 0) * 100) / 100, orig = null;
  if (!(amount > 0)) { toast('Escribe el monto primero'); $('qsAmt')?.animate([{ transform: 'translateX(-6px)' }, { transform: 'translateX(6px)' }, { transform: 'none' }], { duration: 220 }); return; }
  if (Q.cur !== home()) {
    if (!(Q.rate > 0)) { warn('Anotar sin tipo de cambio', 'gastos', { cur: Q.cur }); return toast(Q.rateErr ? 'Escribe el tipo de cambio (arriba, bajo el monto)' : 'Buscando el tipo de cambio, un segundo…'); }
    orig = { cur: Q.cur, amount, rate: Q.rate }; amount = Math.round(amount * Q.rate * 100) / 100;
  }
  const o = outing(), r = newRef('expenses'), before = weekState();
  // ⛽ con el carro configurado (car.js): por defecto lo paga el dueño del carro y no se divide, salvo que lo cambiaran aquí
  const car = cat === '⛽' && S.data.car?.find(d => d.id === 'cfg');
  if (car) { if (!Q.setPaid) Q.paidBy = car.owner || car.by || Q.paidBy; if (!Q.setSplit) Q.split = 'none'; }
  const data = { desc: (Q.desc || '').trim() || (later ? PEND : catOf(cat)[1]), amount, paidBy: Q.paidBy, split: Q.split, cat, date: Q.date, tripId: Q.tripId || null, createdAt: Date.now(), by: uid(), quick: true, ...(Q.items?.length ? { items: Q.items } : {}), ...(orig ? { orig } : {}), ...(later ? { pending: true } : {}),
    ...(o ? { outing: o.oid, outName: o.name } : {}), ...(car ? { car: { k: 'gas' } } : {}) };
  write(setDoc(r, data)); markActive();
  closeSheet(); Q = null; navigator.vibrate?.(12);
  const amtTxt = orig ? `${fmtCur(orig.amount, orig.cur)} (${fmtMoney(amount)})` : fmtMoney(amount);
  undoBar(later ? `🕓 ${amtTxt} guardado: lo completas después` : `Anotado ${amtTxt} en ${catOf(cat)[1]}${o ? ' · ' + o.name : ''}${car ? ` · pagó ${data.paidBy === uid() ? 'tú' : nameOf(data.paidBy)}` : ''} · ${debtTxt(data.split, data.paidBy, amount)}`, () => write(deleteDoc(r)), { undoneMsg: 'Listo, no se anotó' });
  setTimeout(() => afterSpend(data, before), 600);
}
/* ---------- «Anotar después»: gastos de los que solo se guardó el monto (pending: true) ----------
   Se completan uno tras otro: en qué, quién pagó, cómo se divide y un toque en la categoría. Cualquiera de los dos puede. */
const PEND = 'Por completar';
const pendings = () => spends().filter(e => e.pending).sort((a, b) => a.createdAt - b.createdAt);
export function pendBanner() {
  const l = pendings(); if (!l.length) return '';
  return `<button class="btn ghost" onclick="openPend()">🕓 ${l.length} ${l.length === 1 ? 'gasto' : 'gastos'} por completar · ${fmtMoney(l.reduce((s, e) => s + e.amount, 0))}</button>`;
}
let P = null; // { id, desc, paidBy, split, seen: los ya vistos en esta pasada }
function openPend() { P = { seen: new Set() }; nextPend(); }
function nextPend() {
  const e = pendings().find(x => !P.seen.has(x.id));
  if (!e) { const n = pendings().filter(x => !P.done?.has(x.id)).length; P = null; closeSheet(); return toast(n ? `${n === 1 ? 'Queda' : 'Quedan'} ${n} por completar` : '✓ Todo completo'); }
  P.id = e.id; P.desc = e.desc === PEND ? '' : e.desc; P.paidBy = e.paidBy; P.split = e.split || 'half'; paintPend();
}
function paintPend() {
  const e = pendings().find(x => x.id === P.id), left = pendings().filter(x => !P.seen.has(x.id)).length, d = new Date(e.createdAt);
  const t = S.data.trips.find(x => x.id === e.tripId), day = dayKey(d) === e.date ? ` a las ${d.toLocaleTimeString('es', { hour: 'numeric', minute: '2-digit' })}` : '';
  openSheet(`<div class="stack qs" style="gap:10px"><div class="row"><span class="label">🕓 Por completar</span>${left > 1 ? `<span class="tiny muted">quedan ${left}</span>` : ''}</div>
    <div class="qs-amt">${esc(fmtOrig(e))}</div>
    <p class="tiny muted center" style="margin:-6px 0 0">${e.orig ? `≈ ${fmtMoney(e.amount)} · ` : ''}${e.date === todayKey() ? 'Hoy' : fmtShort(parseDate(e.date))}${day} · lo anotó ${esc(nameOf(e.by))}${t ? ` · ${esc(t.name)}` : ''}</p>
    <input id="pdDesc" maxlength="60" placeholder="¿En qué fue? (opcional)" aria-label="Descripción" value="${esc(P.desc)}" oninput="pendDesc(this.value)">
    <div class="qs-opts"><button class="chip" onclick="pendToggle('paid')">💳 Pagó ${P.paidBy === uid() ? 'yo' : esc(nameOf(P.paidBy))}</button>
      <button class="chip" onclick="pendToggle('split')">➗ ${esc(debtTxt(P.split, P.paidBy, 0))}</button></div>
    <p class="tiny muted center" style="margin:0">Toca la categoría y queda completo</p>
    <div class="qs-cats">${EXPENSE_CATS.map(([c, l]) => `<button class="btn ghost" onclick="pendSave('${c}')">${c}<small>${l}</small></button>`).join('')}</div>
    <div class="row"><button class="link danger" onclick="pendDel()">Borrar</button><button class="link" onclick="pendSkip()">Dejar para después</button></div></div>`);
}
const pendDesc = v => { if (P) P.desc = v; };
function pendToggle(what) {
  const p = partnerUid(); if (!P) return;
  if (!pendings().some(x => x.id === P.id)) return pendSkip();
  if (what === 'paid' && p) P.paidBy = P.paidBy === uid() ? p : uid();
  if (what === 'split') P.split = { half: 'full', full: 'none', none: 'half' }[P.split];
  paintPend();
}
function pendSkip() { if (!P) return; P.seen.add(P.id); nextPend(); }
function pendSave(cat) {
  if (!P) return;
  const e = pendings().find(x => x.id === P.id), before = weekState();
  if (e) {
    const nu = { desc: P.desc.trim() || catOf(cat)[1], cat, paidBy: P.paidBy, split: P.split };
    write(updateDoc(ref('expenses', e.id), { ...nu, pending: deleteField() })); markActive(); navigator.vibrate?.(12);
    setTimeout(() => afterSpend({ ...e, ...nu }, before), 600);
  } else toast('Ese ya estaba completo');
  (P.done ||= new Set()).add(P.id); pendSkip();
}
function pendDel() { if (!P) return; const id = P.id; (P.done ||= new Set()).add(id); softDelete('expenses', id, 'el gasto'); pendSkip(); }
// Un gasto anotado desde Mi plata (plata.js, 1.77.0): lo pagó uno mismo. Se suma al lote «b» para que quede en los dos lados
// o en ninguno. Igual que «Anotar rápido»: se suma al viaje o la salida en curso y revisa el presupuesto de la semana.
export function spendFromPlata(b, { desc, amount, split, cat, date }) {
  const o = date === todayKey() ? outing() : null, r = newRef('expenses'), before = weekState(), car = cat === '⛽' && S.data.car?.find(d => d.id === 'cfg');
  const data = { desc: (desc || '').trim().slice(0, 60) || catOf(cat)[1], amount, paidBy: uid(), split, cat, date, tripId: tripNow(date)?.id || null, createdAt: Date.now(), by: uid(), quick: true,
    ...(o ? { outing: o.oid, outName: o.name } : {}), ...(car ? { car: { k: 'gas' } } : {}) };
  b.set(r, data); keepSplit(split); markActive();
  setTimeout(() => afterSpend(data, before), 600);
  return r;
}
// Avisos suaves: salida que pasó su límite y presupuesto de la semana al 80 % o pasado
function afterSpend(e, before) {
  const o = outing();
  if (o && e.outing === o.oid && o.limit && !o.warned) {
    const total = spends().filter(x => x.outing === o.oid).reduce((s, x) => s + x.amount, 0);
    if (total > o.limit) {
      write(updateDoc(ref('money', 'out'), { warned: true }));
      toast(`🙈 Ya van ${fmtMoney(total)} en ${o.name} (límite ${fmtMoney(o.limit)})`);
      notify('money', { title: `🙈 Ya van ${fmtMoney(total)} en ${o.name}`, body: `El límite era ${fmtMoney(o.limit)}. ¿La seguimos en casa? 😅`, url: './?open=money', tag: 'outing' });
    }
  }
  if (!GUSTOS.concat(weekCats()).includes(e.cat)) return;
  const w = weekState();
  if (!w.budget) return;
  const cross = lim => before.pct < lim && w.pct >= lim;
  if (cross(1)) notify('money', { title: '🔴 Se pasaron del presupuesto de la semana', body: `Van ${fmtMoney(w.spent)} de ${fmtMoney(w.budget)} en gustos. Quedan ${w.daysLeft} días.`, url: './?open=money', tag: 'budget' });
  else if (cross(0.8)) notify('money', { title: '🟡 Van por el 80 % del presupuesto de la semana', body: `Quedan ${fmtMoney(w.left)} para ${w.daysLeft === 1 ? 'hoy' : `${w.daysLeft} días`}.`, url: './?open=money', tag: 'budget' });
  if (cross(1)) toast('🔴 Se pasaron del presupuesto de la semana');
  else if (cross(0.8)) toast(`🟡 Ya van por el 80 %: quedan ${fmtMoney(w.left)}`);
}
/* ---------- Formulario completo (viajes y detalles) ---------- */
let editingEx = null;
export function openExpense(preset = {}) {
  const p = partnerUid();
  const today = todayKey(), ex = preset.id ? S.data.expenses.find(e => e.id === preset.id) : null;
  editingEx = ex ? ex.id : null;
  if (ex) preset = { ...preset, cat: ex.cat, tripId: ex.tripId };
  const trips = S.data.trips.filter(t => !t.end || t.end >= today || t.id === preset.tripId);
  openSheet(`<div class="stack"><h2>${ex ? 'Editar gasto' : 'Nuevo gasto'}</h2>
    <input id="exDesc" placeholder="¿En qué?" maxlength="60" aria-label="Descripción" value="${esc(ex?.desc || '')}">
    <div class="add-row"><input id="exAmount" inputmode="decimal" placeholder="Monto" aria-label="Monto" value="${ex ? (ex.orig?.amount ?? ex.amount) : ''}" oninput="exConv()">
      <select id="exCur" style="flex:0 0 96px" aria-label="Moneda" onchange="exCurChange()">${curOpts(ex, preset)}</select></div>
    <p class="tiny muted" id="exConvTxt" style="margin:-6px 0 0" hidden></p>
    <div class="grid2">
      <div><label class="f" for="exPaid">Pagó</label><select id="exPaid"><option value="${uid()}">Yo</option>${p ? `<option value="${p}">${esc(nameOf(p))}</option>` : ''}</select></div>
      <div><label class="f" for="exSplit">Se divide</label><select id="exSplit">${Object.entries(SPLITS).map(([k, l]) => `<option value="${k}">${l}</option>`).join('')}</select></div>
      <div><label class="f" for="exCat">Categoría</label><select id="exCat">${EXPENSE_CATS.map(([e, l]) => `<option value="${e}" ${preset.cat === e ? 'selected' : ''}>${e} ${l}</option>`).join('')}</select></div>
      <div><label class="f" for="exDate">Fecha</label><input type="date" id="exDate" value="${ex?.date || today}"></div>
    </div>
    <div><label class="f" for="exItems">🧾 Lo que se compró (opcional, una cosa por línea; con precio si quieren: «Leche 1200»)</label>
      <textarea id="exItems" rows="3" maxlength="1500" placeholder="Leche 1200&#10;Pan&#10;Café 3500">${esc((ex?.items || preset.items || []).map(itemTxt).join('\n'))}</textarea></div>
    ${trips.length ? `<div><label class="f" for="exTrip">Viaje (opcional)</label><select id="exTrip"><option value="">Ninguno</option>${trips.map(t => `<option value="${t.id}" ${preset.tripId === t.id ? 'selected' : ''}>${esc(t.name)}</option>`).join('')}</select></div>` : ''}
    <button class="btn" onclick="saveExpense()">${ex ? 'Guardar cambios' : 'Guardar gasto'}</button>
    ${ex ? `<button class="btn ghost danger" onclick="delExpense('${ex.id}')">${icon('trash')} Borrar gasto</button>` : ''}</div>`);
  $('exSplit').value = ex ? ex.split || 'half' : lastSplit();
  $('exTrip')?.addEventListener('change', () => { const t = S.data.trips.find(x => x.id === $('exTrip').value); if (t?.currency && !ex) { $('exCur').value = t.currency; exCurChange(); } });
  exRate = ex?.orig?.rate || 0; exCurChange(true);
  if (ex) $('exPaid').value = ex.paidBy;
}
/* ---------- Gastos en otra moneda (viajes) ----------
   El monto se guarda convertido a la moneda de Ajustes (para saldos y presupuestos) y el original en orig { cur, amount, rate }.
   Tipo de cambio del día: open.er-api.com (gratis, sin clave), guardado en el teléfono un día; si no hay internet se escribe a mano. */
const home = () => S.settings.currency || 'USD';
let exRate = 0;
function curOpts(ex, preset) {
  const trip = S.data.trips.find(t => t.id === (ex?.tripId || preset.tripId));
  const sel = ex?.orig?.cur || (ex ? home() : trip?.currency || home());
  const list = [...new Set([home(), trip?.currency, 'USD', 'EUR', ...CURRENCIES.map(c => c[0])].filter(Boolean))];
  return list.map(c => `<option value="${c}" ${c === sel ? 'selected' : ''}>${c}</option>`).join('');
}
export async function rateFor(cur) {
  const k = `futari-rate-${home()}-${cur}`;
  try { const c = JSON.parse(localStorage.getItem(k)); if (c && c.day === todayKey()) return c.r; } catch {}
  const j = await (await fetch(`https://open.er-api.com/v6/latest/${home()}`)).json();
  const r = j?.rates?.[cur]; if (!r) throw 0;
  const v = 1 / r; // cuánto vale 1 de esa moneda en la de Ajustes
  try { localStorage.setItem(k, JSON.stringify({ day: todayKey(), r: v })); } catch {}
  return v;
}
async function exCurChange(keep) {
  const cur = $('exCur')?.value; if (!cur) return;
  const txt = $('exConvTxt');
  if (cur === home()) { exRate = 0; if (txt) txt.hidden = true; return; }
  if (!keep || !exRate) { exRate = 0; if (txt) { txt.hidden = false; txt.textContent = 'Buscando el tipo de cambio…'; } try { exRate = await rateFor(cur); } catch { exRate = 0; } }
  exConv();
}
function exConv() {
  const cur = $('exCur')?.value, txt = $('exConvTxt'); if (!txt || !cur || cur === home()) return;
  txt.hidden = false;
  if (!exRate) { txt.innerHTML = `Sin internet para el tipo de cambio: 1 ${esc(cur)} = <input id="exRateIn" inputmode="decimal" style="width:90px;padding:4px 8px" oninput="exRateTyped(this.value)"> ${esc(home())}`; return; }
  const a = parseAmount($('exAmount').value);
  txt.textContent = `${a > 0 ? `≈ ${fmtMoney(a * exRate)} · ` : ''}1 ${cur} = ${fmtMoney(exRate)} (tipo de cambio de hoy)`;
}
function exRateTyped(v) { exRate = parseAmount(v) || 0; }

// Lista de lo que se compró: «Leche 1200» → { t: 'Leche', a: 1200 }; sin precio → { t: 'Pan' }
const itemTxt = it => typeof it === 'string' ? it : `${it.t}${it.a ? ' ' + it.a : ''}`;
function parseItems(txt) {
  return String(txt || '').split('\n').map(l => l.trim()).filter(Boolean).slice(0, 60).map(l => {
    const m = l.match(/^(.*?)[\s:=-]+[₡$€]?\s*(\d[\d.,]*)\s*$/);
    const a = m ? parseAmount(m[2]) : 0;
    return m && a > 0 && m[1].trim() ? { t: m[1].trim().slice(0, 50), a } : { t: l.slice(0, 50) };
  });
}
// Acepta "5000", "5.000", "5,000", "12,50", "1.234,56" o "1,234.56".
export function parseAmount(s) {
  s = String(s).replace(/[^\d.,]/g, '');
  if (/^\d{1,3}([.,]\d{3})+$/.test(s)) return Number(s.replace(/[.,]/g, ''));
  const lastSep = Math.max(s.lastIndexOf('.'), s.lastIndexOf(','));
  if (lastSep < 0) return Number(s);
  return Number(s.slice(0, lastSep).replace(/[.,]/g, '') + '.' + s.slice(lastSep + 1));
}
function saveExpense() {
  const desc = $('exDesc').value.trim(), its = parseItems($('exItems').value);
  let amount = parseAmount($('exAmount').value);
  if (!(amount > 0) && its.length && its.every(i => i.a)) amount = its.reduce((s, i) => s + i.a, 0); // sin total: la suma de la lista
  const cur = $('exCur')?.value || home(); let orig = null;
  if (cur !== home() && amount > 0) {
    if (!exRate) return toast('Falta el tipo de cambio');
    orig = { cur, amount: Math.round(amount * 100) / 100, rate: exRate }; amount = amount * exRate;
  }
  if (!desc || !(amount > 0)) return toast('Pon en qué y un monto válido');
  const o = outing(), cat = $('exCat').value;
  if (!editingEx) keepSplit($('exSplit').value);
  if (editingEx && S.data.expenses.some(e => e.id === editingEx)) {
    write(updateDoc(ref('expenses', editingEx), { orig: orig || deleteField(), pending: deleteField(), items: its, desc, amount: Math.round(amount * 100) / 100, paidBy: $('exPaid').value, split: $('exSplit').value, cat, date: $('exDate').value || todayKey(), tripId: $('exTrip')?.value || null }));
    editingEx = null; closeSheet(); return toast('Cambios guardados');
  }
  write(setDoc(newRef('expenses'), {
    desc, amount: Math.round(amount * 100) / 100, paidBy: $('exPaid').value, split: $('exSplit').value,
    cat, date: $('exDate').value || todayKey(), tripId: $('exTrip')?.value || null, createdAt: Date.now(), by: uid(),
    ...(its.length ? { items: its } : {}), ...(orig ? { orig } : {}),
    ...(o && !$('exTrip')?.value ? { outing: o.oid, outName: o.name } : {}),
  }));
  closeSheet(); toast('Gasto guardado');
}
async function settleUp() {
  const bal = balance(), p = partnerUid();
  if (!bal || !p) return;
  const debtor = bal < 0 ? uid() : p;
  if (!await ask(`¿Registrar que ${nameOf(debtor)} pagó ${fmtMoney(Math.abs(bal))} y quedan a mano?`)) return;
  write(setDoc(newRef('expenses'), { type: 'settle', amount: Math.abs(bal), paidBy: debtor, date: todayKey(), createdAt: Date.now(), by: uid() }));
  toast('¡Quedaron a mano!'); celebrate();
}
const editExpense = id => openExpense({ id });
function delExpense(id) { softDelete('expenses', id, 'el movimiento', { after: () => { if (editingEx === id) { editingEx = null; closeSheet(); } } }); }

/* ---------- Salida en curso ---------- */
function startOuting() {
  const d = new Date(), dia = d.toLocaleDateString('es', { weekday: 'long' });
  openSheet(`<div class="stack"><h2>🎉 Salimos</h2>
    <p class="small muted" style="margin:0">Todo lo que anoten (los dos) mientras esté activa se suma a esta salida. Al final queda como una sola fila con el detalle adentro.</p>
    <input id="outName" maxlength="40" value="Salida del ${dia}" aria-label="Nombre de la salida">
    <input id="outLimit" inputmode="numeric" placeholder="Límite para hoy (opcional)" aria-label="Límite">
    <p class="tiny muted" style="margin:-4px 0 0">Si pasan el límite, les llega un aviso suave a los dos.</p>
    <button class="btn" onclick="saveOuting()">Empezar</button></div>`);
}
function saveOuting() {
  const name = $('outName').value.trim() || 'Salida', limit = parseAmount($('outLimit').value) || 0;
  write(setDoc(ref('money', 'out'), { active: true, oid: 'o' + Date.now(), name, limit, startAt: Date.now(), by: uid(), warned: false }));
  closeSheet(); toast('🎉 ¡Que se diviertan! Anoten lo que gasten');
  notify('money', { title: `🎉 ${meForPartner()} empezó «${name}»`, body: `${limit ? `Límite: ${fmtMoney(limit)}. ` : ''}Toca aquí para anotar cada gasto de la salida`, url: './?open=gasto', tag: 'outing-live' });
}
async function endOuting() {
  const o = outing(); if (!o) return;
  const total = spends().filter(e => e.outing === o.oid).reduce((s, e) => s + e.amount, 0);
  if (!(await ask(`¿Terminar «${o.name}»? Total: ${fmtMoney(total)}`, { ok: 'Terminar' }))) return;
  write(updateDoc(ref('money', 'out'), { active: false, endAt: Date.now(), total }));
  toast(`Salida terminada: ${fmtMoney(total)}`);
  // Quita la notificación fija también en el teléfono de la pareja (aunque tenga Futari cerrada)
  notify('money', { title: `✅ Terminó «${o.name}»`, body: `Total: ${fmtMoney(total)}${o.limit ? ` (límite ${fmtMoney(o.limit)})` : ''}`, url: './?open=money', tag: 'outing-done' });
}

/* ---------- Presupuesto semanal ---------- */
function budgetSheet() {
  const c = cfg(), cats = weekCats();
  openSheet(`<div class="stack"><h2>💸 Presupuesto de la semana</h2>
    <p class="small muted" style="margin:0">Cuánto quieren gastar a la semana (de lunes a domingo) en gustos. Lo que les sobre pasa solo a su alcancía el lunes.</p>
    <input id="bgWeek" inputmode="numeric" placeholder="Monto por semana" value="${c.week || ''}" aria-label="Monto por semana">
    <span class="label">Qué cuenta</span>
    <div class="qs-chips">${EXPENSE_CATS.map(([e, l]) => `<label class="chip ${cats.includes(e) ? 'on' : ''}"><input type="checkbox" class="bgCat" value="${e}" ${cats.includes(e) ? 'checked' : ''} hidden onchange="this.parentNode.classList.toggle('on', this.checked)">${e} ${l}</label>`).join('')}</div>
    <button class="btn" onclick="saveBudget()">Guardar</button>
    ${c.week ? '<button class="link" onclick="saveBudget(true)">Quitar el presupuesto</button>' : ''}</div>`);
}
function saveBudget(clear) {
  if (clear === true) { write(setDoc(ref('money', 'cfg'), { week: 0 }, { merge: true })); closeSheet(); return; }
  const week = parseAmount($('bgWeek').value), cats = [...document.querySelectorAll('.bgCat:checked')].map(x => x.value);
  if (!(week > 0)) return toast('Escribe el monto por semana');
  if (!cats.length) return toast('Elige al menos una categoría');
  write(setDoc(ref('money', 'cfg'), { week, weekCats: cats, ...(cfg().lastRoll ? {} : { lastRoll: weekStart() }) }, { merge: true }));
  closeSheet(); toast('Presupuesto guardado 💪');
}
// Lunes: lo que sobró de la semana pasada pasa a la alcancía elegida (una sola vez, aunque abran los dos a la vez)
let rolling = false;
async function rollWeek() {
  const c = cfg(), now = weekStart();
  if (rolling || !S.me || !c.week || !c.lastRoll || c.lastRoll >= now) return;
  rolling = true;
  try {
    const prevFrom = shiftKey(now, -7), left = Math.round((Number(c.week) - spentIn(prevFrom, shiftKey(prevFrom, 6), weekCats())) * 100) / 100;
    const g = c.goal && goals().find(x => x.id === c.goal && !x.done);
    const moved = await runTransaction(db, async tx => {
      const cr = ref('money', 'cfg'), snap = await tx.get(cr);
      if ((snap.data()?.lastRoll || '') >= now) return 0;
      tx.set(cr, { lastRoll: now }, { merge: true });
      if (g && left > 0) tx.update(ref('money', g.id), { saved: increment(left), log: arrayUnion({ by: 'auto', amount: left, at: Date.now(), auto: true, week: prevFrom }) });
      return g && left > 0 ? left : 0;
    });
    if (moved) { toast(`🐷 Les sobraron ${fmtMoney(moved)} la semana pasada: ya están en «${g.name}»`); celebrate(); }
  } catch (e) { console.warn('rollWeek', e); } finally { rolling = false; }
}

/* ---------- Alcancías ---------- */
const GOAL_EMOJI = ['🐷', '✈️', '🏖️', '🏠', '🚗', '💍', '🎁', '🎓', '🛋️', '💻'];
function goalsCard() {
  const gs = goals(), c = cfg();
  return `<div class="glass stack" style="gap:8px"><div class="row"><span class="label">🐷 Alcancías</span><button class="link" onclick="goalSheet()">+ Nueva</button></div>
    ${gs.length ? gs.map(g => {
      const pct = g.target ? Math.min(100, Math.round(g.saved / g.target * 100)) : 0, star = c.goal === g.id;
      return `<div class="goal ${g.done ? 'done' : ''}"><div class="row"><span><span style="font-size:20px">${g.emoji || '🐷'}</span> <b>${esc(g.name)}</b>${star ? ' <span class="pill tiny">aquí va lo que sobra</span>' : ''}</span><span class="small num"><b>${fmtMoney(g.saved || 0)}</b> <span class="muted">/ ${fmtMoney(g.target)}</span></span></div>
        <div class="progress"><i style="width:${pct}%"></i></div>
        <div class="row tiny"><span class="muted">${g.done ? '🎉 ¡Lo lograron!' : `${pct}% · faltan ${fmtMoney(Math.max(0, g.target - (g.saved || 0)))}`}</span>
          <span class="row" style="gap:10px">${g.done ? '' : `${star ? '' : `<button class="link" onclick="goalStar('${g.id}')">Que caiga lo que sobra</button>`}<button class="link" onclick="goalAdd('${g.id}')">+ Aportar</button>`}<button class="del" aria-label="Borrar alcancía" onclick="goalDel('${g.id}')">${icon('trash')}</button></span></div></div>`;
    }).join('') : '<p class="small muted" style="margin:0">Creen una meta (un viaje, algo para la casa…) y aparten para ella. Lo que les sobre del presupuesto de la semana cae aquí solo.</p>'}</div>`;
}
function goalSheet() {
  openSheet(`<div class="stack"><h2>🐷 Nueva alcancía</h2>
    <input id="glName" maxlength="40" placeholder="¿Para qué? (ej. Viaje a la playa)" aria-label="Nombre">
    <input id="glTarget" inputmode="numeric" placeholder="Meta (monto)" aria-label="Meta">
    <div class="qs-chips" id="glEmo">${GOAL_EMOJI.map((e, i) => `<button class="chip ${i ? '' : 'on'}" onclick="this.parentNode.querySelectorAll('.chip').forEach(c=>c.classList.remove('on'));this.classList.add('on')">${e}</button>`).join('')}</div>
    <button class="btn" onclick="saveGoal()">Crear</button></div>`);
}
function saveGoal() {
  const name = $('glName').value.trim(), target = parseAmount($('glTarget').value), emoji = $('glEmo').querySelector('.on')?.textContent || '🐷';
  if (!name || !(target > 0)) return toast('Pon un nombre y la meta');
  const id = 'g-' + Date.now();
  write(setDoc(ref('money', id), { kind: 'goal', name, emoji, target, saved: 0, at: Date.now(), by: uid(), log: [] }));
  if (!cfg().goal) write(setDoc(ref('money', 'cfg'), { goal: id }, { merge: true }));
  closeSheet(); toast('Alcancía creada 🐷');
}
function goalAdd(id) {
  const g = goals().find(x => x.id === id); if (!g) return;
  openSheet(`<div class="stack"><h2>${g.emoji} ${esc(g.name)}</h2>
    <input id="glAmt" inputmode="numeric" placeholder="¿Cuánto apartan?" aria-label="Monto">
    <div class="grid2"><button class="btn ghost" onclick="saveGoalAdd('${id}', -1)">Sacar</button><button class="btn" onclick="saveGoalAdd('${id}', 1)">Aportar</button></div></div>`);
  setTimeout(() => $('glAmt')?.focus(), 200);
}
function saveGoalAdd(id, sign) {
  const g = goals().find(x => x.id === id), amount = parseAmount($('glAmt').value);
  if (!g || !(amount > 0)) return toast('Escribe un monto');
  const saved = (g.saved || 0) + sign * amount, done = saved >= g.target;
  write(updateDoc(ref('money', id), { saved: increment(sign * amount), log: arrayUnion({ by: uid(), amount: sign * amount, at: Date.now() }), ...(done && !g.done ? { done: true } : {}) }));
  closeSheet();
  if (done && !g.done) { celebrate(); toast(`🎉 ¡Llenaron «${g.name}»!`); notify('money', { title: `🎉 ¡Llenaron la alcancía «${g.name}»!`, body: `${fmtMoney(saved)} de ${fmtMoney(g.target)} 🐷`, url: './?open=money', tag: 'goal' }); }
  else toast(sign > 0 ? `+${fmtMoney(amount)} en ${g.name} 🐷` : `Sacaron ${fmtMoney(amount)}`);
}
function goalStar(id) { write(setDoc(ref('money', 'cfg'), { goal: id }, { merge: true })); toast('Lo que sobre cada semana cae ahí 🐷'); }
function goalDel(id) { const star = cfg().goal === id; softDelete('money', id, 'la alcancía', { after: () => { if (star) write(setDoc(ref('money', 'cfg'), { goal: null }, { merge: true })); } }); }

/* ---------- Desde el aviso del banco ----------
   Un atajo del teléfono (Atajos en iPhone, MacroDroid en Android) abre Futari con el texto del aviso en el enlace:
   …/#banco=<texto>. Va después del «#» para que el texto no salga del teléfono (no se manda al servidor). */
export function parseBank(text) {
  const t = String(text || '').replace(/\s+/g, ' ').trim();
  const cur = '(₡|CRC|colones|US\\$|USD|\\$|dólares|dolares)';
  const m = new RegExp(`${cur}\\s*([0-9][0-9.,]*)`, 'i').exec(t) || (x => x && [x[0], x[2], x[1]])(new RegExp(`([0-9][0-9.,]*)\\s*${cur}`, 'i').exec(t));
  let amount = 0, currency = '';
  if (m) { amount = parseAmount(m[2]); currency = /us|\$|d[oó]lar/i.test(m[1]) && !/₡/.test(m[1]) ? 'USD' : 'CRC'; }
  else { const n = /(?:monto|total|por)\s*:?\s*([0-9][0-9.,]*)/i.exec(t); if (n) amount = parseAmount(n[1]); }
  const w = /(?:\ben\b|comercio|establecimiento|lugar)\s*:?\s+([A-Za-zÁÉÍÓÚÑáéíóúñ0-9*][^,;\n]{1,38}?)(?=\s+(?:el|por|con|monto|fecha|a las|del|hora|autorizaci)\b|[,;.\n]|$)/i.exec(t);
  return { amount: amount > 0 ? amount : 0, currency, place: w ? w[1].trim().replace(/\s+\d{2}[/-]\d{2}.*$/, '') : '' };
}
export function moneyShortcut() {
  const qs = new URLSearchParams(location.search), hs = new URLSearchParams(location.hash.slice(1));
  const bank = hs.get('banco'), quick = qs.has('gasto') || hs.has('gasto');
  if (bank == null && !quick) return;
  const amt = Number(qs.get('gasto') || hs.get('gasto')) || 0;
  qs.delete('gasto');
  history.replaceState(null, '', location.pathname + (qs.toString() ? '?' + qs.toString().replace(/=(&|$)/g, '$1') : '')); // sin el #: el texto del aviso no queda en el historial
  let tries = 0;
  const run = () => {
    if ($('lockScreen') || !S.me || !document.body.classList.contains('in')) { if (++tries < 240) setTimeout(run, 400); return; }
    if (bank != null) {
      const b = parseBank(bank), sure = ['CRC', 'USD'].includes(home()); // con otra moneda en Ajustes, «$» puede ser la suya
      quickSpend({ amount: b.amount, desc: b.place, cur: b.amount ? (sure && b.currency) || home() : undefined, note: b.amount ? `Del aviso del banco${!sure && b.currency && b.currency !== home() ? ` (venía en ${b.currency}: revisa el monto)` : ''}` : 'No encontré el monto en el aviso: escríbelo' });
    } else quickSpend({ amount: amt });
  };
  setTimeout(run, 300);
}
// Si Futari ya estaba abierto (Safari en iPhone), el atajo solo cambia el #: también hay que escucharlo
addEventListener('hashchange', () => { if (/[#&](banco|gasto)\b/.test(location.hash)) moneyShortcut(); });
function bankTutorial(tab = IOS ? 'ios' : 'android') {
  const base = location.origin + location.pathname, url = base + '#banco=';
  const step = (n, html) => `<li><b>${n}</b><span>${html}</span></li>`;
  const ios = [
    'Abre Futari <b>una vez en Safari</b> (no desde el ícono) e inicia sesión con tu cuenta. El atajo abre Futari en Safari y así ya te encuentra con la sesión abierta.',
    'Abre la app <b>Atajos</b> → pestaña <b>Automatización</b> → <b>+</b> (Nueva automatización).',
    'Elige <b>Mensaje</b> si el banco te manda SMS, o <b>Correo</b> si te manda correos.',
    'En <b>Remitente</b> elige el número o correo del banco, y en <b>El mensaje contiene</b> escribe una palabra que siempre venga en los avisos de compra (por ejemplo <i>compra</i> o <i>transacción</i>). → Siguiente.',
    'Marca <b>Ejecutar inmediatamente</b> (y apaga «Notificar al ejecutar»).',
    'Toca <b>Nuevo atajo en blanco</b> y agrega la acción <b>Codificar URL</b>. En su texto elige la variable <b>Entrada del atajo</b> (si te deja elegir, <b>Contenido</b> o <b>Cuerpo</b> del mensaje).',
    `Agrega la acción <b>Abrir URL</b> y escribe la dirección de abajo, y justo después pega la variable <b>URL codificada</b>:<div class="code-copy"><code>${esc(url)}</code><button class="chip" onclick="copyBankUrl()">Copiar</button></div>`,
    'Listo. Cuando llegue el aviso de una compra, se abre Futari con el monto y el lugar ya puestos: solo tocas la categoría.',
  ];
  const android = [
    'Ten Futari <b>instalado desde Chrome</b> (el ícono en la pantalla de inicio): así el enlace abre la app y no una pestaña.',
    'Instala <b>MacroDroid</b> (Play Store, es gratis) y dale el permiso de <b>Acceso a notificaciones</b> cuando lo pida.',
    'En MacroDroid toca <b>Agregar macro</b>.',
    'En <b>Disparadores</b> toca <b>+</b> → <b>Notificación</b> → <b>Notificación recibida</b> → elige la app del banco (o <b>Mensajes</b> si te llega por SMS) → <b>Contiene texto</b>: una palabra que siempre venga en los avisos de compra (por ejemplo <i>compra</i>).',
    `En <b>Acciones</b> toca <b>+</b> → <b>Aplicaciones</b> → <b>Abrir sitio web / URL</b>. Escribe la dirección de abajo y, justo después, toca <b>…</b> (texto mágico) y elige <b>Texto de la notificación</b>:<div class="code-copy"><code>${esc(url)}</code><button class="chip" onclick="copyBankUrl()">Copiar</button></div>`,
    'Ponle un nombre (por ejemplo <i>Gasto a Futari</i>) y guarda la macro.',
    'Listo. Cuando llegue el aviso de una compra, se abre Futari con el monto y el lugar ya puestos: solo tocas la categoría. En Samsung, si no se abre, quita a MacroDroid del ahorro de batería (Ajustes → Aplicaciones → MacroDroid → Batería → Sin restricciones).',
  ];
  openSheet(`<div class="stack"><h2>⚡ Anotar desde el aviso del banco</h2>
    <p class="small muted" style="margin:0">Si su banco les manda un SMS, correo o notificación con cada compra, el teléfono puede abrir Futari con el monto ya puesto. Se configura una vez en cada teléfono (cada uno el suyo). Los nombres de los botones pueden cambiar un poquito según la versión.</p>
    <div class="seg"><button class="${tab === 'ios' ? 'on' : ''}" onclick="bankTutorial('ios')">📱 iPhone</button><button class="${tab === 'android' ? 'on' : ''}" onclick="bankTutorial('android')">🤖 Samsung / Android</button></div>
    <ol class="steps">${(tab === 'ios' ? ios : android).map((h, i) => step(i + 1, h)).join('')}</ol>
    <div class="glass stack" style="gap:6px"><span class="label">🧪 Probar con un aviso</span>
      <textarea id="bankTry" rows="3" placeholder="Pega aquí un mensaje de compra de tu banco" oninput="bankTry()"></textarea>
      <p class="small" id="bankTryOut" style="margin:0"></p>
      <button class="btn ghost small" onclick="bankTryOpen()">Abrir como si fuera el atajo</button></div>
    <p class="tiny muted" style="margin:0">El texto del aviso solo se usa en el teléfono para sacar el monto y el lugar; Futari no lo guarda. Si su banco no manda avisos, actívenlos en su app o banca en línea.</p></div>`);
}
function copyBankUrl() { const u = location.origin + location.pathname + '#banco='; navigator.clipboard?.writeText(u).then(() => toast('Copiado')).catch(() => toast(u)); }
function bankTry() {
  const b = parseBank($('bankTry').value);
  $('bankTryOut').innerHTML = $('bankTry').value.trim() ? (b.amount ? `✅ Monto: <b>${fmtMoney(b.amount)}</b>${b.currency ? ` (${b.currency})` : ''}${b.place ? ` · En: <b>${esc(b.place)}</b>` : ''}` : '⚠️ No encontré el monto. Mándame un ejemplo del mensaje (sin datos de la tarjeta) y lo ajusto.') : '';
}
function bankTryOpen() { const b = parseBank($('bankTry').value); quickSpend({ amount: b.amount, desc: b.place, note: 'Prueba del aviso del banco' }); }

// Botón flotante mientras hay una salida en curso o están de viaje: en cualquier pantalla, un toque y a anotar (muestra el
// total de la salida o lo de hoy). El del viaje sale y se va solo con las fechas, y cada uno lo puede esconder en su teléfono
// (💸 del viaje); en los juegos y la mascota no sale (.trip en styles.css).
export const tripFabOff = id => { try { return localStorage.getItem('futari-tripfab') === id; } catch { return false; } };
function tripFab(id) { try { tripFabOff(id) ? localStorage.removeItem('futari-tripfab') : localStorage.setItem('futari-tripfab', id); } catch {} syncOutFab(); window.tripTab?.('money'); }
function syncOutFab() {
  const o = outing(), t = o ? null : tripNow(); let el = $('outFab');
  if (!S.me || !o && (!t || tripFabOff(t.id))) { el?.remove(); return; }
  if (!el) { el = document.createElement('button'); el.id = 'outFab'; el.className = 'out-fab'; el.onclick = () => quickSpend(); document.body.appendChild(el); }
  el.classList.toggle('trip', !!t);
  if (t) {
    const hoy = spends().filter(e => e.tripId === t.id && e.date === todayKey()).reduce((s, e) => s + e.amount, 0);
    el.classList.remove('over'); el.setAttribute('aria-label', `Anotar un gasto en ${t.name}`);
    el.innerHTML = `<span class="out-fab-ic">＋</span><span class="out-fab-txt"><b>Anotar</b><small>✈️ hoy ${fmtMoney(hoy)}</small></span>`;
    return;
  }
  const total = spends().filter(e => e.outing === o.oid).reduce((s, e) => s + e.amount, 0), over = o.limit && total > o.limit;
  el.classList.toggle('over', !!over);
  el.setAttribute('aria-label', `Anotar un gasto en ${o.name}`);
  el.innerHTML = `<span class="out-fab-ic">＋</span><span class="out-fab-txt"><b>Anotar</b><small>🎉 ${fmtMoney(total)}${o.limit ? ` de ${fmtMoney(o.limit)}` : ''}</small></span>`;
}
// Notificación fija mientras dura la salida (Android: se queda hasta terminar; iPhone: queda en el centro de
// notificaciones). Tocarla —o su botón «＋ Anotar gasto»— abre «Anotar». Se actualiza con el total, sin sonar.
let outNotifKey = '';
async function syncOutNotif() {
  try {
    if (!('serviceWorker' in navigator) || !('Notification' in window) || Notification.permission !== 'granted') return;
    const reg = await navigator.serviceWorker.getRegistration(); if (!reg) return;
    const o = outing(), open = await reg.getNotifications({ tag: 'outing-live' });
    if (!o) { open.forEach(n => n.close()); outNotifKey = ''; return; }
    const total = spends().filter(e => e.outing === o.oid).reduce((s, e) => s + e.amount, 0), key = `${o.oid}|${total}`;
    if (key === outNotifKey && open.length) return;
    outNotifKey = key;
    await reg.showNotification(`🎉 ${o.name} en curso`, {
      body: `Llevan ${fmtMoney(total)}${o.limit ? ` de ${fmtMoney(o.limit)}${total > o.limit ? ' 🙈' : ''}` : ''} · Toca para anotar un gasto`,
      tag: 'outing-live', renotify: false, silent: true, requireInteraction: true, icon: 'icon-192.png', badge: 'icon-badge.png',
      actions: [{ action: 'gasto', title: '＋ Anotar gasto' }], data: { url: './?open=gasto' } });
  } catch (e) { console.warn('outing notif', e); }
}
on('expenses trips money', () => { render(); rollWeek(); syncOutFab(); syncOutNotif(); preRate(); });
addEventListener('visibilitychange', () => { if (!document.hidden && S.me) { syncOutFab(); preRate(); } }); // pudo cambiar el día
expose({ exConv, exCurChange, exRateTyped, editExpense, mvFilter, openExpense, saveExpense, settleUp, delExpense, quickSpend, qsKey, qsAdd, qsToggle, qsMore, qsBack, qsFreq, qsRepeat, qsSave, qsDescIn, qsLater, qsRateTyped, openPend, pendDesc, pendToggle, pendSkip, pendSave, pendDel, tripFab,
  startOuting, saveOuting, endOuting, budgetSheet, saveBudget, goalSheet, saveGoal, goalAdd, saveGoalAdd, goalStar, goalDel,
  bankTutorial, copyBankUrl, bankTry, bankTryOpen });
