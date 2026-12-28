// 💼 Mi plata (s-plata, 1.63.0): mini-app de finanzas PERSONALES, aparte de todo Futari (ver docs/MIPLATA.md).
// - Solo la ve el dueño (isOwner) hasta que se la da a su pareja en Administración → Pruebas (features.plata). Aun así,
//   los datos de cada uno son suyos: viven en private/<uid>/plata (las reglas dejan leer y escribir solo a su dueño),
//   así que el otro nunca los ve. No sale en Inicio, «Hoy», Calendario, Buscador, Liga ni estadísticas: solo la sección
//   en Más y una fila en la campana cuando un pago se acerca.
// - Look propio («banca limpia», plata.css, todo con prefijo .mp- y colgado de #s-plata): no usa las clases de Futari
//   (.glass, .btn, h1…) ni sus hojas, diálogos o toasts. Pantalla a pantalla completa con su propia barra de abajo.
// - Documentos de private/<uid>/plata (un solo listener, S.priv.plata):
//   cfg            { cats: [{id,e,n,b}], incs: [{id,e,n}], accs: [{id,e,n}], warn }  (b = presupuesto del mes)
//   m-…            movimiento { t: 'g' gasto | 'i' ingreso | 'p' pago de tarjeta, amt, cat, acc, date, note,
//                  pay?: { k: 'l' préstamo | 'c' tarjeta | 'f' fijo, id, per: 'AAAA-MM' }, abono? (préstamo), at }
//   l-…            préstamo { n, e, bal (saldo), orig, cuota, abono (lo que baja el saldo cada cuota), day, from, note, at }
//   c-…            tarjeta { n, e, cut (día de corte), due (día de pago), limit, bal0 (del último corte), cyc0 (del ciclo),
//                  cutAt (corte vigente al poner bal0/cyc0), balTs (cuándo), from, at }
//   f-…            fijo { t: 'g'|'i', n, e, amt, day, cat, acc, from, at }
//   sched          lo que lee el Worker para avisar al teléfono: { warn, items: [{ n, e, d }], at } (pagos sin hacer)
// - Las compras con tarjeta cuentan como gasto el día de la compra; el pago de la tarjeta (t 'p') no es gasto (si no, se
//   contaría dos veces), solo baja lo que se debe.
import { setDoc, deleteDoc, writeBatch } from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-firestore.js';
import { $, S, db, esc, paint, on, onShow, expose, go, gates, gateOn, uid, privRef, todayKey, dayKey, parseDate, write, warn,
         partnerUid, nameOf, coupleRef, ask } from './core.js';
import { isOwner } from './gifts.js';
import { notify } from './push.js';
import { EXPENSE_CATS } from './data.js';
import { spendFromPlata, debtTxt, lastSplit } from './money.js';
import { openIntro, introOpen, introBack, introSkipped } from './plata-intro.js';

export const plataShared = () => !!S.settings.features?.plata?.on;
const plataOn = () => !!S.me && (isOwner() || plataShared());
gates['s-plata'] = plataOn;
gates['notif:plata'] = plataOn;

/* ---------- Datos ---------- */
const CATS0 = [['comida', '🍽️', 'Comida'], ['super', '🛒', 'Súper'], ['transp', '🚗', 'Transporte'], ['casa', '🏠', 'Casa'], ['serv', '💡', 'Servicios'],
  ['subs', '📱', 'Suscripciones'], ['gustos', '🎉', 'Gustos'], ['salud', '💊', 'Salud'], ['ropa', '👕', 'Ropa'], ['regalos', '🎁', 'Regalos'],
  ['mejenga', '⚽', 'Mejengas'],
  ['prest', '🏦', 'Préstamos'], ['otros', '📦', 'Otros']].map(([id, e, n]) => ({ id, e, n, b: 0 }));
const INCS0 = [['salario', '💼', 'Salario'], ['extra', '✨', 'Extra'], ['devol', '↩️', 'Devoluciones']].map(([id, e, n]) => ({ id, e, n }));
const ACCS0 = [{ id: 'efe', e: '💵', n: 'Efectivo' }, { id: 'deb', e: '🏧', n: 'Débito' }];
const ALL = () => S.priv.plata || [];
const byPre = p => ALL().filter(x => x.id.startsWith(p));
// Categorías que usan los gastos que vienen del Carro de Futari (1.65.0): se agregan solas si no están
const CAR_CATS = [{ id: 'gas', e: '⛽', n: 'Gasolina', b: 0 }, { id: 'carro', e: '🚗', n: 'Carro', b: 0 }];
// ⚽ Mejengas (1.75.1): a quien ya tenía sus categorías guardadas se le agrega sola hasta la próxima vez que guarde
// (saveCfg pone mej: true), así se puede borrar o renombrar como cualquiera
const MEJ = { id: 'mejenga', e: '⚽', n: 'Mejengas', b: 0 };
export const cfg = () => {
  const c = ALL().find(x => x.id === 'cfg') || {}, own = c.cats || CATS0, cats = c.mej || own.some(x => x.id === MEJ.id || /mejenga/i.test(x.n)) ? own : [...own, MEJ];
  return { cats: [...cats, ...CAR_CATS.filter(k => !cats.some(x => x.id === k.id))], incs: c.incs || INCS0, accs: c.accs || ACCS0, warn: c.warn ?? 3,
    car: c.car !== false, carAcc: c.carAcc || null };
};
/* ---------- Del Carro de Futari (1.65.0, lo pidió el dueño) ----------
   Los gastos de couples/nosotros/expenses que son del carro (car: { k }) o de gasolina (cat ⛽) y que pagó uno mismo
   (paidBy = mi uid, por el monto completo) salen aquí como movimientos de solo lectura (id x-<id del gasto>). No se copian:
   si se editan o borran en Futari, aquí cambian solos. Lo único que se guarda en Mi plata es x-<id> = { acc, hide }
   (con qué se pagó, o no contarlo). La cuenta por defecto es cfg.carAcc (Ajustes); se apaga con cfg.car = false. */
const carExp = e => e && e.type !== 'settle' && (e.car || e.cat === '⛽') && e.paidBy === uid() && Number(e.amount) > 0 && /^\d{4}-\d{2}-\d{2}$/.test(e.date || '');
const extMovs = () => {
  const c = cfg(); if (!c.car) return [];
  const ov = Object.fromEntries(byPre('x-').map(x => [x.id, x])), acc0 = c.carAcc || mainAcc();
  return (S.data.expenses || []).filter(carExp).map(e => {
    const id = 'x-' + e.id, o = ov[id] || {};
    return { id, ext: true, t: 'g', amt: Number(e.amount), cat: e.car?.k === 'gas' || (!e.car && e.cat === '⛽') ? 'gas' : 'carro', acc: o.acc || acc0, date: e.date, note: e.desc || (e.car?.k === 'gas' ? 'Gasolina' : 'Carro'), at: e.createdAt || Date.parse(e.date), hide: !!o.hide };
  }).filter(m => !m.hide);
};
const hiddenExt = () => { const c = cfg(); if (!c.car) return []; const h = new Set(byPre('x-').filter(x => x.hide).map(x => x.id)); return (S.data.expenses || []).filter(e => carExp(e) && h.has('x-' + e.id)); };
const movs = () => [...byPre('m-'), ...extMovs()];
const loans = () => byPre('l-');
const cards = () => byPre('c-');
const fixes = () => byPre('f-');
const savs = () => byPre('s-'); // ahorros (1.66.0); ojo: 'sched' no lleva guion, no entra aquí
const hasData = () => ALL().some(x => x.id !== 'sched');
const newId = p => `${p}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
const sum = (a, f = m => m.amt) => a.reduce((s, m) => s + (Number(f(m)) || 0), 0);
const num = v => Math.max(0, Math.round(Number(String(v ?? '').replace(/[^\d]/g, '')) || 0));
const sel = s => document.querySelector(s);

/* ---------- Números y fechas ---------- */
const grp = n => String(Math.round(Math.abs(n))).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
const crc = n => (n < 0 ? '−' : '') + '₡' + grp(n);
const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
const thisYm = () => todayKey().slice(0, 7);
const lastDay = ym => new Date(+ym.slice(0, 4), +ym.slice(5, 7), 0).getDate();
const dueIn = (ym, day) => `${ym}-${String(Math.min(Math.max(1, Number(day) || 1), lastDay(ym))).padStart(2, '0')}`;
const addYm = (ym, n) => dayKey(new Date(+ym.slice(0, 4), +ym.slice(5, 7) - 1 + n, 1)).slice(0, 7);
const ymName = (ym, year = true) => cap(MONTHS[+ym.slice(5, 7) - 1]) + (year && ym.slice(0, 4) !== thisYm().slice(0, 4) ? ' ' + ym.slice(0, 4) : '');
const daysTo = k => Math.round((parseDate(k) - parseDate(todayKey())) / 864e5);
const whenTxt = n => n === 0 ? 'hoy' : n === 1 ? 'mañana' : n === -1 ? 'ayer' : n < 0 ? `hace ${-n} días` : `en ${n} días`;
const dShort = k => `${+k.slice(8)} ${MONTHS[+k.slice(5, 7) - 1].slice(0, 3)}`;
const yesterday = () => { const d = parseDate(todayKey()); d.setDate(d.getDate() - 1); return dayKey(d); };
const MON3 = k => MONTHS[+k.slice(5, 7) - 1].slice(0, 3);

/* ---------- Look «fintech» (1.64.0): degradados de las tarjetas, anillos, número que cuenta ---------- */
export const GRADS = { indigo: ['#6366F1', '#8B5CF6'], ocean: ['#0EA5E9', '#2563EB'], emerald: ['#10B981', '#0F766E'], rose: ['#F43F5E', '#A21CAF'], gold: ['#F59E0B', '#C2410C'], graphite: ['#64748B', '#1E293B'] };
const gradOf = (c, i = 0) => GRADS[c.color] || Object.values(GRADS)[i % 6];
// Colores de las categorías en la barra de «¿En qué se va?»
const CATCOL = ['#8B5CF6', '#22D3EE', '#F472B6', '#FBBF24', '#34D399', '#60A5FA', '#FB7185', '#A3E635'];
const ring = (pct, size = 92, sw = 9, cls = '') => {
  const r = (size - sw) / 2, C = 2 * Math.PI * r, p = Math.max(0, Math.min(1, pct || 0)), h = size / 2;
  return `<svg class="mp-ring ${cls}" viewBox="0 0 ${size} ${size}" aria-hidden="true"><circle cx="${h}" cy="${h}" r="${r}" class="trk" stroke-width="${sw}"/><circle cx="${h}" cy="${h}" r="${r}" class="val" stroke-width="${sw}" stroke-dasharray="${C.toFixed(1)}" stroke-dashoffset="${(C * (1 - p)).toFixed(1)}" transform="rotate(-90 ${h} ${h})"/></svg>`;
};
const count = n => `<span class="mp-count" data-v="${Math.round(n)}">${crc(n)}</span>`;
// Al cambiar de pestaña, los montos grandes cuentan desde 0 (no en cada cambio de datos)
function runCounts() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  document.querySelectorAll('#s-plata .mp-count').forEach(el => {
    const to = Number(el.dataset.v) || 0, t0 = performance.now(), D = 750;
    const step = t => { const k = Math.min(1, (t - t0) / D), e = 1 - Math.pow(1 - k, 3); el.textContent = crc(to * e); if (k < 1) requestAnimationFrame(step); };
    requestAnimationFrame(step);
  });
}
// Letra Inter solo para Mi plata (se baja la primera vez que se abre; el service worker la guarda)
function loadFont() {
  if (document.getElementById('mpFont')) return;
  const l = document.createElement('link'); l.id = 'mpFont'; l.rel = 'stylesheet';
  l.href = 'https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&display=swap'; document.head.appendChild(l);
}

const catOf = (t, id) => (t === 'i' ? cfg().incs : cfg().cats).find(c => c.id === id) || (t === 'p' ? { e: '💳', n: 'Pago de tarjeta' } : { e: '❔', n: 'Sin categoría' });
const accOf = id => cfg().accs.find(a => a.id === id) || cards().find(c => c.id === id) || null;
const accName = id => { const a = accOf(id); return a ? `${a.e || ''} ${a.n}`.trim() : ''; };

/* ---------- Tarjetas: corte, ciclo y lo que toca pagar ---------- */
// cutK = último corte (≤ hoy); stmt = lo que falta pagar de ese corte; cycle = lo gastado desde el corte; payK = fecha de pago
export function cardState(c) {
  const tk = todayKey(), ym = tk.slice(0, 7), ts = c.balTs || 0;
  let cutK = dueIn(ym, c.cut); if (cutK > tk) cutK = dueIn(addYm(ym, -1), c.cut);
  const after = movs().filter(m => (m.at || 0) > ts);
  const spent = after.filter(m => m.t === 'g' && m.acc === c.id), paid = after.filter(m => m.t === 'p' && m.pay?.id === c.id);
  const debt = (c.bal0 || 0) + (c.cyc0 || 0) + sum(spent) - sum(paid);
  // Lo que se abonó de más (después de cubrir el corte) baja lo del ciclo: nunca se cobra más de lo que se debe (1.76.0)
  const cycle = Math.min((c.cutAt === cutK ? c.cyc0 || 0 : 0) + sum(spent.filter(m => m.date > cutK)), Math.max(0, debt));
  const stmt = Math.max(0, debt - Math.max(0, cycle));
  const cutYm = cutK.slice(0, 7), payK = Number(c.due) > Number(c.cut) ? dueIn(cutYm, c.due) : dueIn(addYm(cutYm, 1), c.due);
  return { debt, cycle, stmt, cutK, payK, nextCut: dueIn(addYm(cutYm, 1), c.cut), free: c.limit ? c.limit - debt : null };
}
/* ---------- Saldos de las cuentas y «Puedes gastar» (1.68.0) ----------
   Cuenta { id, e, n, bal?, balTs? }: bal = lo que tenía libre cuando lo puso (balTs). Después se mueve sola con lo anotado:
   ingresos que entran ahí (+), gastos y pagos de tarjeta que salen de ahí (−) y lo que se mete (−) o saca (+) de un ahorro
   que vive en esa cuenta (s.acc, como los «sobres» del BCR). «Puedes gastar» = saldo de las cuentas + crédito libre de las
   tarjetas con límite; los ahorros nunca cuentan. */
const hasBal = a => typeof a.bal === 'number' && !!a.balTs;
function accBal(a) {
  if (!hasBal(a)) return null;
  const after = movs().filter(m => m.acc === a.id && (m.at || 0) > a.balTs);
  let sv = 0; for (const s of savs()) if (s.acc === a.id) for (const x of s.log || []) if ((x.at || 0) > a.balTs) sv += Number(x.a) || 0;
  return a.bal + sum(after.filter(m => m.t === 'i')) - sum(after.filter(m => m.t === 'g' || m.t === 'p')) - sv;
}
function spendable() {
  const accs = cfg().accs.filter(hasBal).map(a => ({ a, v: accBal(a) }));
  const crd = cards().filter(c => Number(c.limit) > 0).map(c => ({ c, st: cardState(c) }));
  return { on: accs.length > 0, accs, crd, tot: sum(accs, x => x.v) + sum(crd, x => Math.max(0, x.st.free)) };
}
/* ---------- Con qué suele pagar (1.76.0, lo pidió el dueño: «siempre viene en efectivo, que casi no uso») ----------
   Se aprende de lo anotado (no se guarda nada nuevo): lo de ese mismo pago fijo, luego lo de esa categoría y luego lo de
   todos los días; lo reciente pesa más. Una cuenta sin saldo, si hay otras con saldo, casi no cuenta: suele ser Efectivo,
   que salía elegido solo. */
const mainAcc = () => { const a = cfg().accs; return (a.find(hasBal) || a[0])?.id || ''; };
const weakAcc = id => { const L = cfg().accs, a = L.find(x => x.id === id); return !!a && !hasBal(a) && L.some(hasBal); };
function accScores(L) { const o = {}; L.slice(0, 15).forEach((m, i) => { o[m.acc] = (o[m.acc] || 0) + (weakAcc(m.acc) ? .2 : 1) / (1 + i * .15); }); return o; }
const topAcc = L => Object.entries(accScores(L)).sort((a, b) => b[1] - a[1])[0]?.[0] || '';
function usualAcc(t, cat, pay) {
  const ok = new Set([...cfg().accs, ...(t === 'g' ? cards() : [])].map(a => a.id));
  const L = byPre('m-').filter(m => m.t === t && ok.has(m.acc)).sort((a, b) => (b.at || 0) - (a.at || 0));
  return (pay && topAcc(L.filter(m => m.pay?.k === pay.k && m.pay.id === pay.id && !weakAcc(m.acc)))) || (cat && topAcc(L.filter(m => m.cat === cat))) || topAcc(L.filter(m => t === 'p' || !m.pay)) || mainAcc();
}
// Las cuentas que más usa, primero
function byUse(list) { const o = accScores(byPre('m-').sort((a, b) => (b.at || 0) - (a.at || 0)).slice(0, 60)); return [...list].sort((a, b) => (o[b.id] || 0) - (o[a.id] || 0) || weakAcc(a.id) - weakAcc(b.id)); }
// «Lo de siempre»: gastos anotados 2 veces o más en los últimos 4 meses (misma nota, o misma categoría sin nota)
function usualMovs() {
  const from = dayKey(new Date(Date.now() - 120 * 864e5)), G = {}, cats = cfg().cats;
  for (const m of byPre('m-').sort((a, b) => (b.at || 0) - (a.at || 0))) {
    const note = (m.note || '').trim();
    if (m.t !== 'g' || m.pay || m.date < from || /^ajuste/i.test(note) || (!note && m.cat === 'otros') || !cats.some(c => c.id === m.cat)) continue;
    (G[m.cat + '|' + note.toLowerCase()] ||= []).push(m);
  }
  return Object.values(G).filter(L => L.length > 1).sort((a, b) => b.length - a.length || (b[0].at || 0) - (a[0].at || 0)).slice(0, 6)
    .map(L => ({ cat: L[0].cat, note: (L[0].note || '').trim(), amt: L[0].amt, acc: topAcc(L.filter(m => accOf(m.acc))) || usualAcc('g', L[0].cat) }));
}
// Cuándo se paga lo que se compre desde hoy (pago del corte que sigue)
const payAfter = c => { const nc = cardState(c).nextCut, y = nc.slice(0, 7); return Number(c.due) > Number(c.cut) ? dueIn(y, c.due) : dueIn(addYm(y, 1), c.due); };
const cardCut = c => { const tk = todayKey(), ym = tk.slice(0, 7); let k = dueIn(ym, c.cut); if (k > tk) k = dueIn(addYm(ym, -1), c.cut); return k; };

/* ---------- Pagos de un mes: préstamos, tarjetas y fijos ---------- */
// { k, id, e, n, date, amt (lo que toca; null = todavía no se sabe), paid (lo pagado), done, t: 'g'|'i'|'p' }
const paidOf = (k, id, per) => movs().filter(m => m.pay?.k === k && m.pay.id === id && m.pay.per === per);
export function itemsFor(ym) {
  const out = [];
  for (const l of loans()) {
    if ((l.from || '0000-00') > ym) continue;
    const p = paidOf('l', l.id, ym);
    if (!p.length && !(l.bal > 0)) continue;
    out.push({ k: 'l', id: l.id, e: l.e || '🏦', n: l.n, date: dueIn(ym, l.day), amt: p.length ? sum(p) : Math.min(l.cuota || 0, Math.max(l.bal, 0) + (l.cuota || 0) - (l.abono || l.cuota || 0)) || l.cuota || 0, paid: sum(p), done: !!p.length, t: 'g', sub: 'Préstamo', m: p[0] });
  }
  for (const f of fixes()) {
    if ((f.from || '0000-00') > ym) continue;
    const p = paidOf('f', f.id, ym);
    out.push({ k: 'f', id: f.id, e: f.e || catOf(f.t, f.cat).e, n: f.n, date: dueIn(ym, f.day), amt: p.length ? sum(p) : f.amt || 0, paid: sum(p), done: !!p.length, t: f.t === 'i' ? 'i' : 'g', sub: f.t === 'i' ? 'Ingreso fijo' : 'Gasto fijo', m: p[0] });
  }
  for (const c of cards()) {
    if ((c.from || '0000-00') > ym) continue;
    const st = cardState(c), p = paidOf('c', c.id, ym), payYm = st.payK.slice(0, 7), date = dueIn(ym, c.due);
    if (ym === payYm) out.push({ k: 'c', id: c.id, e: c.e || '💳', n: c.n, date, amt: st.stmt + sum(p), paid: sum(p), done: st.stmt <= 0, t: 'p', sub: st.stmt + sum(p) ? `Tarjeta · corte del ${dShort(st.cutK)}` : 'Tarjeta · nada que pagar de este corte', m: p[0] });
    else if (ym < payYm) { if (p.length) out.push({ k: 'c', id: c.id, e: c.e || '💳', n: c.n, date, amt: sum(p), paid: sum(p), done: true, t: 'p', sub: 'Tarjeta', m: p[0] }); }
    else out.push({ k: 'c', id: c.id, e: c.e || '💳', n: c.n, date, amt: null, paid: sum(p), done: false, t: 'p', sub: `Tarjeta · se sabe al corte del ${dShort(dueIn(addYm(ym, Number(c.due) > Number(c.cut) ? 0 : -1), c.cut))}` });
  }
  return out.sort((a, b) => a.date.localeCompare(b.date) || a.n.localeCompare(b.n));
}
const left = i => Math.max(0, (i.amt || 0) - (i.k === 'c' ? i.paid : 0));
// Pagos por hacer (sin los ingresos) de este mes y el que sigue, hasta «hasta» días
function pending(days = 99) {
  const ym = thisYm();
  return [...itemsFor(addYm(ym, -1)), ...itemsFor(ym), ...itemsFor(addYm(ym, 1))].filter(i => !i.done && i.t !== 'i' && i.amt && left(i) > 0 && daysTo(i.date) <= days);
}

/* ---------- Avisos (campana de Futari, solo quien la ve) ---------- */
export function plataAlerts() {
  if (!plataOn() || !hasData()) return [];
  const w = cfg().warn;
  return pending(w).filter(i => daysTo(i.date) >= -10).map(i => {
    const d = daysTo(i.date);
    return { key: `plata-${i.k}-${i.id}-${i.date.slice(0, 7)}`, e: '💼', text: d < 0 ? `Mi plata: el pago de <b>${esc(i.n)}</b> venció ${whenTxt(d)}` : `Mi plata: el pago de <b>${esc(i.n)}</b> vence ${whenTxt(d)}`, short: d < 0 ? 'Pago vencido' : 'Pago que se acerca', run: () => { tab = 'pagos'; pagosYm = i.date.slice(0, 7); go('s-plata'); } };
  });
}
export function plataSub() {
  if (!hasData()) return 'Tus finanzas, aparte y solo tuyas';
  const sp = spendable(); if (sp.on) return `Puedes gastar ${crc(sp.tot)}`;
  const ym = thisYm(), m = movs().filter(x => x.date.startsWith(ym)), q = sum(m.filter(x => x.t === 'i')) - sum(m.filter(x => x.t === 'g'));
  return `${ymName(ym)}: te quedan ${crc(q)}`;
}

/* ---------- Lo que lee el Worker para avisar al teléfono (sched) ---------- */
let schedT = null;
function syncSched() {
  clearTimeout(schedT);
  schedT = setTimeout(() => {
    if (!plataOn() || !hasData() || !S.priv.plata) return;
    const items = pending(45).map(i => ({ n: i.n, e: i.e, d: i.date }));
    const next = { warn: cfg().warn, items }, cur = ALL().find(x => x.id === 'sched');
    if (cur && JSON.stringify({ warn: cur.warn, items: cur.items }) === JSON.stringify(next)) return;
    write(setDoc(privRef('plata', 'sched'), { ...next, at: Date.now() }));
  }, 1500);
}

/* ---------- Estado de la pantalla ---------- */
let tab = 'home', movYm = thisYm(), pagosYm = thisYm(), movF = 'all', draft = null, toastT = null, undoFn = null;
const TITLES = { home: 'Resumen', movs: 'Movimientos', pagos: 'Pagos', deudas: 'Deudas', ajustes: 'Ajustes' };
const ICO = {
  home: '<path d="M4 11.5 12 5l8 6.5V19a1 1 0 0 1-1 1h-4.5v-5h-5v5H5a1 1 0 0 1-1-1Z"/>',
  movs: '<path d="M5 7h14M5 12h14M5 17h9"/>',
  pagos: '<rect x="4" y="5.5" width="16" height="14" rx="2"/><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4M8.5 14l2 2 4-4"/>',
  deudas: '<rect x="3.5" y="6" width="17" height="12" rx="2"/><path d="M3.5 10h17M7 14.5h4"/>',
  gear: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2.2"/><circle cx="9" cy="17" r="2.2"/>',
  back: '<path d="M14.5 5.5 8 12l6.5 6.5"/>',
};
const svg = k => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICO[k]}</svg>`;

function shell() {
  return `<div class="topbar mp-ghost"><button aria-label="Volver" onclick="mpBack()"></button></div>
  <div class="mp-app" data-pi="no" data-nolog>
    <header class="mp-head" id="mpHead"></header>
    <div class="mp-body" id="mpBody"></div>
    <button class="mp-fab" onclick="mpAdd()" aria-label="Anotar movimiento"><span>+</span></button>
    <nav class="mp-tabs" id="mpTabs" aria-label="Mi plata"></nav>
    <div class="mp-sheet" id="mpSheet" onclick="if(event.target===this)mpClose()"><div class="mp-panel" role="dialog" aria-modal="true"><div class="mp-grab"></div><div id="mpSheetBody"></div></div></div>
    <div class="mp-toast" id="mpToast" role="status"></div>
    <div class="mp-intro off" id="mpIntro"><div class="pi-top" id="mpIntroTop"></div><div class="pi-body" id="mpIntroBody"></div><div class="pi-foot" id="mpIntroFoot"></div></div>
  </div>`;
}
let enter = true, autoIntro = false;
function render() {
  const s = $('s-plata'); if (!s || !S.me) return;
  if (!s.querySelector('.mp-app')) s.innerHTML = shell();
  loadFont();
  if (!gateOn('s-plata')) { $('mpHead').innerHTML = head(); $('mpBody').innerHTML = '<p class="mp-empty">Esta sección todavía no está disponible.</p>'; return; }
  $('mpHead').innerHTML = head();
  const body = $('mpBody');
  body.classList.toggle('mp-enter', enter);
  paint('mpBody', ({ home: homeHTML, movs: movsHTML, pagos: pagosHTML, deudas: deudasHTML, ajustes: ajustesHTML }[tab] || homeHTML)());
  $('mpTabs').innerHTML = ['home', 'movs', '', 'pagos', 'deudas'].map(k => k ? `<button class="${tab === k ? 'on' : ''}" onclick="mpTab('${k}')" aria-label="${TITLES[k]}">${svg(k)}<span>${TITLES[k]}</span></button>` : '<i class="mp-gap"></i>').join('');
  sel('#s-plata .mp-fab').hidden = tab === 'ajustes';
  if (enter) { enter = false; runCounts(); setTimeout(() => body.classList.remove('mp-enter'), 700); }
  // La primera vez (sin nada guardado) se abre sola la configuración guiada
  if (!hasData() && S.priv.plata && !introSkipped() && !introOpen() && !autoIntro) { autoIntro = true; setTimeout(() => openIntro(), 350); }
}
const head = () => `<button class="mp-hbtn mp-exit" onclick="go('s-more')" aria-label="Salir a Futari">${svg('back')}<span>Futari</span></button>
  <div class="mp-htitle"><b>Mi plata</b><span>${TITLES[tab]}</span></div>
  <button class="mp-hbtn${tab === 'ajustes' ? ' on' : ''}" onclick="mpTab('ajustes')" aria-label="Ajustes de Mi plata">${svg('gear')}</button>`;
const monthNav = (ym, fn) => `<div class="mp-month"><button onclick="${fn}(-1)" aria-label="Mes anterior">‹</button><b>${ymName(ym, false)} <small>${ym.slice(0, 4)}</small></b><button onclick="${fn}(1)" aria-label="Mes siguiente" ${ym >= addYm(thisYm(), fn === 'mpPagosYm' ? 6 : 0) ? 'disabled' : ''}>›</button></div>`;
const bar = (v, max, cls = '') => `<div class="mp-bar ${cls}"><i style="width:${max > 0 ? Math.min(100, Math.round(v / max * 100)) : 0}%"></i></div>`;

/* ---------- Resumen ---------- */
function homeHTML() {
  if (!hasData()) return welcomeHTML();
  const ym = thisYm(), m = movs().filter(x => x.date.startsWith(ym));
  const inc = sum(m.filter(x => x.t === 'i')), out = sum(m.filter(x => x.t === 'g')), cardPay = sum(m.filter(x => x.t === 'p')), q = inc - out;
  const its = itemsFor(ym), toPay = its.filter(i => !i.done && i.t === 'g'), toGet = its.filter(i => !i.done && i.t === 'i');
  const proj = q + sum(toGet) - sum(toPay);
  const up = pending(14).slice(0, 6), cats = cfg().cats, budg = cats.filter(c => c.b > 0);
  const byCat = {}; for (const x of m.filter(x => x.t === 'g')) byCat[x.cat] = (byCat[x.cat] || 0) + x.amt;
  const top = Object.entries(byCat).sort((a, b) => b[1] - a[1]).slice(0, 5), topMax = top[0]?.[1] || 0;
  const ld = sum(loans().filter(l => l.bal > 0), l => l.bal), cd = sum(cards(), c => Math.max(0, cardState(c).debt));
  const pct = inc ? out / inc : 0, all = Object.values(byCat).reduce((s, x) => s + x, 0) || 1, segs = Object.entries(byCat).sort((a, b) => b[1] - a[1]);
  void topMax;
  const sp = spendable();
  return `${sp.on ? spendHero(sp, { ym, inc, out, toPay, toGet, cardPay }) : `<section class="mp-hero">
      <div class="mp-hero-top"><div class="mp-hero-txt"><span class="mp-k">${ymName(ym)} · te queda</span>
        <div class="mp-big ${q < 0 ? 'neg' : ''}">${count(q)}</div>
        <span class="mp-sub">${inc ? `de ${crc(inc)} que te entraron` : 'Todavía no anotas ingresos este mes'}</span></div>
        <div class="mp-ringbox">${ring(pct, 92, 9, pct > 1 ? 'over' : pct > .85 ? 'warn' : '')}<span><b>${inc ? Math.round(pct * 100) + '%' : '—'}</b><small>gastado</small></span></div></div>
      <div class="mp-io"><div><span><i class="mp-dot pos"></i>Ingresos</span><b>${crc(inc)}</b></div><div><span><i class="mp-dot neg"></i>Gastos</span><b>${crc(out)}</b></div></div>
      ${toPay.length || toGet.length ? `<div class="mp-proj"><span>Si ${toGet.length ? `recibes ${crc(sum(toGet))} y ` : ''}pagas lo que falta (${crc(sum(toPay))})</span><b class="${proj < 0 ? 'neg' : ''}">te quedarían ${crc(proj)}</b></div>` : ''}
      ${cardPay ? `<p class="mp-note">Pagaste ${crc(cardPay)} a tarjetas este mes (sus compras ya cuentan en tus gastos).</p>` : ''}
      <button class="mp-hint" onclick="mpAcc('${esc((cfg().accs.find(a => a.id !== 'efe') || cfg().accs[0])?.id || '')}')">💡 Ponle a tu cuenta cuánto tiene hoy y aquí verás cuánto <b>puedes gastar</b></button>
    </section>`}
    <div class="mp-sec"><b>Próximos pagos</b><button class="mp-link" onclick="mpTab('pagos')">Ver el mes</button></div>
    ${up.length ? `<div class="mp-hs">${up.map(payTile).join('')}</div>` : '<section class="mp-card mp-calm"><span>✓</span><p>Nada por pagar en los próximos 14 días</p></section>'}
    ${segs.length ? `<section class="mp-card"><div class="mp-ch"><b>¿En qué se va?</b><button class="mp-link" onclick="mpTab('movs')">Movimientos</button></div>
      <div class="mp-stack">${segs.map(([, v], i) => `<i style="width:${(v / all * 100).toFixed(2)}%;background:${CATCOL[i % CATCOL.length]}"></i>`).join('')}</div>
      <div class="mp-legend">${segs.slice(0, 6).map(([id, v], i) => { const c = catOf('g', id); return `<button onclick="mpMovF('cat:${esc(id)}');mpTab('movs')"><i style="background:${CATCOL[i % CATCOL.length]}"></i><span>${c.e} ${esc(c.n)}</span><b>${crc(v)}</b><small>${Math.round(v / all * 100)}%</small></button>`; }).join('')}</div></section>` : ''}
    <section class="mp-card"><div class="mp-ch"><b>Presupuesto de ${ymName(ym, false).toLowerCase()}</b><button class="mp-link" onclick="mpTab('ajustes')">Ajustar</button></div>
      ${budg.length ? budg.map(c => { const s = byCat[c.id] || 0, r = c.b - s; return `<div class="mp-bud"><div class="mp-row"><span>${c.e} ${esc(c.n)}</span><span class="${s > c.b ? 'neg' : 'mp-mut'}"><b class="${s > c.b ? 'neg' : ''}">${crc(s)}</b> / ${crc(c.b)}</span></div>${bar(s, c.b, s > c.b ? 'over' : s > c.b * .8 ? 'warn' : 'ok')}<small class="mp-mut">${r >= 0 ? `Te quedan ${crc(r)}` : `Te pasaste por ${crc(-r)}`}</small></div>`; }).join('')
        : '<p class="mp-empty sm">Ponle un tope al mes a tus categorías y aquí ves cuánto llevas. <button class="mp-link" onclick="mpIntro()">Usar la configuración guiada</button></p>'}</section>
    ${savHTML()}
    ${loans().length || cards().length ? `<section class="mp-card mp-tap mp-owe" onclick="mpTab('deudas')"><div class="mp-ch"><b>Lo que debes</b><span class="mp-link">Deudas ›</span></div>
      <div class="mp-big md">${crc(ld + cd)}</div>
      <div class="mp-io"><div><span><i class="mp-dot" style="background:#8B5CF6"></i>Préstamos</span><b>${crc(ld)}</b></div><div><span><i class="mp-dot" style="background:#22D3EE"></i>Tarjetas</span><b>${crc(cd)}</b></div></div></section>` : ''}`;
}
// Número grande cuando alguna cuenta tiene saldo: cuánto puedes gastar y dónde está (cuenta, efectivo, tarjeta); lo apartado aparte
function spendHero(sp, { ym, inc, out, toPay, toGet, cardPay }) {
  const sv = savs(), svTot = sum(sv, s => s.bal || 0), proj = sp.tot + sum(toGet) - sum(toPay);
  const row = (e, n, sub, v, click, cls = '') => `<button class="mp-wr ${cls}" ${click ? `onclick="${click}"` : 'disabled'}><span class="mp-e">${e}</span><span class="mp-grow"><b>${esc(n)}</b><small>${sub}</small></span><b class="mp-wv ${v < 0 ? 'neg' : ''}">${crc(v)}</b></button>`;
  return `<section class="mp-hero">
      <div class="mp-hero-txt"><span class="mp-k">Puedes gastar</span>
        <div class="mp-big ${sp.tot < 0 ? 'neg' : ''}">${count(sp.tot)}</div>
        <span class="mp-sub">${svTot ? 'Sin contar lo que tienes apartado' : 'Lo que tienes libre en tus cuentas y tarjetas'}</span></div>
      <div class="mp-where">
        ${sp.accs.map(({ a, v }) => row(esc(a.e || '🏦'), a.n, a.id === 'efe' ? 'En la billetera' : 'En la cuenta · SINPE y débito', v, `mpAcc('${a.id}')`)).join('')}
        ${sp.crd.map(({ c, st }) => row(esc(c.e || '💳'), c.n, `Crédito libre · lo que uses lo pagas el ${dShort(payAfter(c))}`, Math.max(0, st.free), `mpCard('${c.id}')`, 'mp-cr')).join('')}
        ${svTot ? row('🔒', sv.some(s => s.acc) ? 'Apartado en sobres' : 'Ahorros apartados', 'No lo cuento para gastar', svTot, '', 'mp-lk') : ''}
      </div>
      ${cards().some(c => cardState(c).debt > 0) ? '<button class="mp-btn soft mp-abn" onclick="mpAbonar()">💳 Pasar plata a la tarjeta</button>' : ''}
      <div class="mp-io"><div><span><i class="mp-dot pos"></i>Entró en ${ymName(ym, false).toLowerCase()}</span><b>${crc(inc)}</b></div><div><span><i class="mp-dot neg"></i>Gastaste</span><b>${crc(out)}</b></div></div>
      ${toPay.length || toGet.length ? `<div class="mp-proj"><span>Si ${toGet.length ? `recibes ${crc(sum(toGet))} y ` : ''}pagas lo que falta (${crc(sum(toPay))})</span><b class="${proj < 0 ? 'neg' : ''}">podrías gastar ${crc(proj)}</b></div>` : ''}
      ${cardPay ? `<p class="mp-note">Pagaste ${crc(cardPay)} a tarjetas este mes (sus compras ya cuentan en tus gastos).</p>` : ''}
    </section>`;
}
// Ficha de un pago en la fila deslizable de Resumen
function payTile(i) {
  const d = daysTo(i.date), late = d < 0;
  return `<div class="mp-pt ${late ? 'late' : d <= 3 ? 'soon' : ''}"><div class="mp-pt-d"><b>${+i.date.slice(8)}</b><span>${MON3(i.date)}</span></div>
    <span class="mp-pt-n">${esc(i.e)} ${esc(i.n)}</span><b class="mp-pt-a">${crc(left(i))}</b><small>${late ? `Venció ${whenTxt(d)}` : cap(whenTxt(d))}</small>
    <button class="mp-chip pri" onclick="mpPay('${i.k}','${i.id}','${i.date.slice(0, 7)}')">Pagar</button></div>`;
}
function welcomeHTML() {
  return `<section class="mp-hero mp-welcome"><div class="pi-orb"><span>₡</span></div><span class="mp-k">Para empezar</span><div class="mp-big sm">Tu plata, en orden</div>
    <p class="mp-proj-p">Esto es solo tuyo: tu pareja no lo ve y no se mezcla con Gastos de Futari.</p>
    <button class="mp-btn pi-go" onclick="mpIntro()">Configurar paso a paso</button></section>
    <div class="mp-sec"><b>O agrega cada cosa a mano</b></div>
    <section class="mp-card"><ol class="mp-steps">
      <li><button onclick="mpFix(null,'i')"><b>Tu salario y otros ingresos fijos</b><span>Para saber con cuánto cuentas cada mes</span></button></li>
      <li><button onclick="mpLoan()"><b>Tus préstamos</b><span>Cuota, día de pago y saldo: Mi plata cuenta cuántas cuotas faltan</span></button></li>
      <li><button onclick="mpCard()"><b>Tus tarjetas</b><span>Corte y día de pago: te dice cuánto pagar y cuándo</span></button></li>
      <li><button onclick="mpFix(null,'g')"><b>Gastos fijos</b><span>Alquiler, internet, teléfono, suscripciones…</span></button></li>
      <li><button onclick="mpAdd()"><b>Anota un gasto</b><span>Con el botón + de abajo, cuando quieras</span></button></li>
    </ol></section>`;
}
function payRow(i) {
  const d = daysTo(i.date), late = !i.done && d < 0 && i.amt;
  const st = i.done ? `<span class="mp-ok">✓ ${i.t === 'i' ? 'Recibido' : i.amt ? 'Pagado' : 'Nada que pagar'}</span>` : late ? `<span class="neg">Venció ${whenTxt(d)}</span>` : `<span class="mp-mut">${cap(whenTxt(d))} · ${dShort(i.date)}</span>`;
  const btn = i.done ? (i.m ? `<button class="mp-chip" onclick="mpEdit('${i.m.id}')">Ver</button>` : '')
    : i.amt === null ? '' : `<button class="mp-chip pri" onclick="mpPay('${i.k}','${i.id}','${i.date.slice(0, 7)}')">${i.t === 'i' ? 'Recibí' : 'Pagar'}</button>`;
  return `<li class="mp-li ${i.done ? 'done' : late ? 'late' : ''}"><span class="mp-date"><b>${+i.date.slice(8)}</b><small>${MON3(i.date)}</small></span><span class="mp-grow"><b>${esc(i.e)} ${esc(i.n)}</b><small>${esc(i.sub)} · ${st}</small></span>
    <span class="mp-amt ${i.t === 'i' ? 'pos' : ''}">${i.amt === null ? '—' : crc(i.k === 'c' && !i.done ? left(i) : i.amt)}</span>${btn}</li>`;
}

/* ---------- Movimientos ---------- */
function movsHTML() {
  let m = movs().filter(x => x.date.startsWith(movYm));
  const accs = [...cfg().accs, ...cards()];
  if (movF === 'g' || movF === 'i' || movF === 'p') m = m.filter(x => x.t === movF);
  else if (movF.startsWith('acc:')) m = m.filter(x => x.acc === movF.slice(4) || (x.t === 'p' && x.pay?.id === movF.slice(4)));
  else if (movF.startsWith('cat:')) m = m.filter(x => x.cat === movF.slice(4));
  m.sort((a, b) => b.date.localeCompare(a.date) || (b.at || 0) - (a.at || 0));
  const days = []; for (const x of m) { const last = days[days.length - 1]; if (last?.d === x.date) last.l.push(x); else days.push({ d: x.date, l: [x] }); }
  const inc = sum(m.filter(x => x.t === 'i')), out = sum(m.filter(x => x.t === 'g'));
  const chip = (k, t) => `<button class="mp-chip ${movF === k ? 'on' : ''}" onclick="mpMovF('${k}')">${t}</button>`;
  const fCat = movF.startsWith('cat:') ? catOf('g', movF.slice(4)) : null;
  return `${monthNav(movYm, 'mpMovYm')}
    <div class="mp-chips">${chip('all', 'Todo')}${chip('g', 'Gastos')}${chip('i', 'Ingresos')}${chip('p', 'Pagos de tarjeta')}
      ${fCat ? chip(movF, `${fCat.e} ${esc(fCat.n)} ✕`) : ''}
      <select class="mp-sel sm" id="mpAccF" data-fresh onchange="mpMovF(this.value ? 'acc:' + this.value : 'all')" aria-label="Cuenta o tarjeta"><option value="">Cuenta o tarjeta…</option>${accs.map(a => `<option value="${a.id}" ${movF === 'acc:' + a.id ? 'selected' : ''}>${esc(`${a.e || ''} ${a.n}`)}</option>`).join('')}</select></div>
    <div class="mp-tot"><span>Entró <b class="pos">${crc(inc)}</b></span><span>Salió <b class="neg">${crc(out)}</b></span><span>${m.length} ${m.length === 1 ? 'movimiento' : 'movimientos'}</span></div>
    ${days.length ? days.map(g => `<div class="mp-day"><span>${cap(parseDate(g.d).toLocaleDateString('es', { weekday: 'long', day: 'numeric', month: 'short' }))}</span><span>${crc(sum(g.l.filter(x => x.t === 'i')) - sum(g.l.filter(x => x.t === 'g')))}</span></div>
      <ul class="mp-list">${g.l.map(movRow).join('')}</ul>`).join('') : `<p class="mp-empty">No hay movimientos ${movF === 'all' ? 'este mes' : 'con ese filtro'}.<br>Toca + para anotar uno.</p>`}`;
}
function movRow(x) {
  const c = catOf(x.t, x.cat), a = x.t === 'p' ? accName(x.pay?.id) : accName(x.acc);
  return `<li class="mp-li mp-tap" onclick="mpEdit('${x.id}')"><span class="mp-e">${esc(c.e)}</span><span class="mp-grow"><b>${esc(x.note || c.n)}</b><small>${esc(x.note ? c.n : '')}${x.note && a ? ' · ' : ''}${esc(a)}${x.pay ? ' · 📅' : ''}${x.ext ? ' · <span class="mp-ext">Futari</span>' : ''}</small></span>
    <span class="mp-amt ${x.t === 'i' ? 'pos' : x.t === 'p' ? 'mp-mut' : ''}">${x.t === 'i' ? '+' : x.t === 'g' ? '−' : ''}${crc(x.amt)}</span></li>`;
}

/* ---------- Pagos del mes ---------- */
function pagosHTML() {
  const its = itemsFor(pagosYm), out = its.filter(i => i.t !== 'i' && i.amt !== null), inc = its.filter(i => i.t === 'i');
  const total = sum(out, i => i.amt), done = sum(out, i => i.k === 'c' ? i.paid : i.done ? i.amt : 0);
  return `${monthNav(pagosYm, 'mpPagosYm')}
    ${its.length ? `<section class="mp-card"><div class="mp-row"><span class="mp-mut">Pagado</span><b>${crc(done)} <small class="mp-mut">de ${crc(total)}</small></b></div>${bar(done, total, 'ok')}
      ${inc.length ? `<div class="mp-row" style="margin-top:10px"><span class="mp-mut">Ingresos fijos recibidos</span><b class="pos">${crc(sum(inc.filter(i => i.done)))} <small class="mp-mut">de ${crc(sum(inc))}</small></b></div>` : ''}</section>
      <ul class="mp-list mp-card">${its.map(payRow).join('')}</ul>` : ''}
    ${!loans().length && !cards().length && !fixes().length ? `<p class="mp-empty">Aquí salen, mes a mes, tus préstamos, tarjetas y gastos o ingresos fijos, con «Pagar» para cada uno.</p>` : !its.length ? '<p class="mp-empty">Nada este mes.</p>' : ''}
    <div class="mp-add3"><button onclick="mpLoan()">＋ Préstamo</button><button onclick="mpCard()">＋ Tarjeta</button><button onclick="mpFix()">＋ Fijo</button></div>`;
}

/* ---------- Deudas ---------- */
function deudasHTML() {
  const L = loans(), act = L.filter(l => l.bal > 0), fin = L.filter(l => !(l.bal > 0)), C = cards();
  const ld = sum(act, l => l.bal), cd = sum(C, c => Math.max(0, cardState(c).debt));
  return `<section class="mp-hero sm"><span class="mp-k">Debes en total</span><div class="mp-big">${crc(ld + cd)}</div>
      <div class="mp-io"><div><span>Préstamos</span><b>${crc(ld)}</b></div><div><span>Tarjetas</span><b>${crc(cd)}</b></div></div></section>
    <div class="mp-sec"><b>Préstamos</b><button class="mp-link" onclick="mpLoan()">＋ Agregar</button></div>
    ${act.length ? act.map(loanCard).join('') : '<p class="mp-empty sm">Sin préstamos. Agrega uno con su cuota y día de pago.</p>'}
    ${fin.length ? `<details class="mp-card"><summary>Pagados (${fin.length})</summary><ul class="mp-list">${fin.map(l => `<li class="mp-li mp-tap" onclick="mpLoan('${l.id}')"><span class="mp-e">${esc(l.e || '🏦')}</span><span class="mp-grow"><b>${esc(l.n)}</b><small>🎉 Pagado</small></span><span class="mp-amt mp-mut">${crc(l.orig || 0)}</span></li>`).join('')}</ul></details>` : ''}
    <div class="mp-sec"><b>Tarjetas</b><button class="mp-link" onclick="mpCard()">＋ Agregar</button></div>
    ${C.length ? C.map(cardCard).join('') : '<p class="mp-empty sm">Sin tarjetas. Agrega una con su día de corte y de pago.</p>'}`;
}
function loanCard(l) {
  const ab = l.abono || l.cuota || 0, n = ab ? Math.ceil(l.bal / ab) : 0, end = n ? addYm(thisYm(), n - (paidOf('l', l.id, thisYm()).length ? 0 : 1)) : '';
  const nx = itemsFor(thisYm()).find(i => i.k === 'l' && i.id === l.id && !i.done) || itemsFor(addYm(thisYm(), 1)).find(i => i.k === 'l' && i.id === l.id && !i.done);
  const pp = l.orig ? (l.orig - l.bal) / l.orig : 0;
  return `<section class="mp-card mp-debt"><div class="mp-ch"><span class="mp-row start"><span class="mp-e">${esc(l.e || '🏦')}</span><b>${esc(l.n)}</b></span><button class="mp-link" onclick="mpLoan('${l.id}')">Editar</button></div>
    <div class="mp-loan">${l.orig ? `<div class="mp-ringbox sm">${ring(pp, 76, 8, 'ok')}<span><b>${Math.round(pp * 100)}%</b><small>pagado</small></span></div>` : ''}
      <div><span class="mp-mut">Saldo</span><b class="mp-mid">${count(l.bal)}</b>${l.orig ? `<small class="mp-mut">Llevas ${crc(l.orig - l.bal)} de ${crc(l.orig)}</small>` : ''}</div></div>
    <div class="mp-facts"><span><small>Cuota</small><b>${crc(l.cuota || 0)}</b></span><span><small>Día de pago</small><b>${l.day}</b></span><span><small>Faltan</small><b>${n ? `~${n}` : '—'}</b></span></div>
    ${end ? `<small class="mp-mut">A este ritmo terminas en ${ymName(end, false).toLowerCase()} ${end.slice(0, 4)}.</small>` : ''}
    ${nx ? `<button class="mp-btn" onclick="mpPay('l','${l.id}','${nx.date.slice(0, 7)}')">Pagar la cuota de ${ymName(nx.date.slice(0, 7), false).toLowerCase()} · ${crc(nx.amt)}</button>` : ''}</section>`;
}
function cardCard(c) {
  const st = cardState(c), use = c.limit ? Math.max(0, st.debt) : 0, [g1, g2] = gradOf(c, cards().indexOf(c));
  return `<section class="mp-card mp-debt mp-ccwrap">
    <button class="mp-cc" style="--g1:${g1};--g2:${g2}" onclick="mpCard('${c.id}')" aria-label="Editar ${esc(c.n)}">
      <div class="mp-cc-top"><b>${esc(c.n)}</b><span class="mp-cc-chip"></span></div>
      <div class="mp-cc-mid"><small>Debes</small><div>${count(st.debt)}</div></div>
      <div class="mp-cc-bot"><span><small>Corte</small>${c.cut}</span><span><small>Pago</small>${c.due}</span>${c.limit ? `<span><small>Disponible</small>${crc(st.free)}</span>` : ''}</div>
      ${c.limit ? `<div class="mp-cc-use"><i style="width:${Math.min(100, Math.round(use / c.limit * 100))}%"></i></div>` : ''}</button>
    <div class="mp-facts"><span><small>Del corte (${dShort(st.cutK)})</small><b>${crc(st.stmt)}</b></span><span><small>Pagar antes del</small><b>${dShort(st.payK)}</b></span><span><small>En este ciclo</small><b>${crc(st.cycle)}</b></span></div>
    <small class="mp-mut">Próximo corte: ${dShort(st.nextCut)} (${whenTxt(daysTo(st.nextCut))}). Lo que compres hasta ahí se paga el ${dShort(Number(c.due) > Number(c.cut) ? dueIn(st.nextCut.slice(0, 7), c.due) : dueIn(addYm(st.nextCut.slice(0, 7), 1), c.due))}.</small>
    <div class="mp-row gap">${st.stmt > 0 ? `<button class="mp-btn" onclick="mpPay('c','${c.id}','${st.payK.slice(0, 7)}')">Pagar ${crc(st.stmt)}</button>` : `<span class="mp-ok">✓ El último estado de cuenta ya está pagado${st.cycle > 0 ? ` · ${crc(st.cycle)} se cobran el ${dShort(st.nextCut)}` : ''}</span>`}
      ${st.debt > 0 ? `<button class="mp-chip pri" onclick="mpAbonar('${c.id}')">Abonar</button>` : ''}<button class="mp-chip" onclick="mpMovF('acc:${c.id}');mpTab('movs')">Movimientos</button></div></section>`;
}

/* ---------- Ajustes ---------- */
function ajustesHTML() {
  const c = cfg(), F = fixes();
  return `<button class="mp-card mp-guide" onclick="mpIntro()"><span class="pi-orb sm"><span>₡</span></span><span class="mp-grow"><b>Configuración guiada</b><small>Paso a paso: ingresos, cuentas, tarjetas, préstamos, fijos y presupuesto. Lo que ya tienes se queda.</small></span><span class="mp-link">›</span></button>
    <div class="mp-sec"><b>Categorías de gasto</b><button class="mp-link" onclick="mpCat(null,'g')">＋ Agregar</button></div>
    <ul class="mp-list mp-card">${c.cats.map(x => `<li class="mp-li mp-tap" onclick="mpCat('${x.id}','g')"><span class="mp-e">${esc(x.e)}</span><span class="mp-grow"><b>${esc(x.n)}</b></span><span class="mp-amt mp-mut">${x.b ? `Tope ${crc(x.b)}` : 'Sin tope'}</span></li>`).join('')}</ul>
    <p class="mp-note">El tope es lo máximo que quieres gastar al mes en esa categoría; en Resumen ves cuánto llevas.</p>
    <div class="mp-sec"><b>Categorías de ingreso</b><button class="mp-link" onclick="mpCat(null,'i')">＋ Agregar</button></div>
    <ul class="mp-list mp-card">${c.incs.map(x => `<li class="mp-li mp-tap" onclick="mpCat('${x.id}','i')"><span class="mp-e">${esc(x.e)}</span><span class="mp-grow"><b>${esc(x.n)}</b></span></li>`).join('')}</ul>
    <div class="mp-sec"><b>Cuentas</b><button class="mp-link" onclick="mpAcc()">＋ Agregar</button></div>
    <ul class="mp-list mp-card">${c.accs.map(x => `<li class="mp-li mp-tap" onclick="mpAcc('${x.id}')"><span class="mp-e">${esc(x.e)}</span><span class="mp-grow"><b>${esc(x.n)}</b><small>${hasBal(x) ? 'Tiene libre ahora' : 'Toca para ponerle saldo'}</small></span>${hasBal(x) ? `<span class="mp-amt ${accBal(x) < 0 ? 'neg' : ''}">${crc(accBal(x))}</span>` : ''}</li>`).join('')}</ul>
    <p class="mp-note">Las tarjetas de crédito se agregan en Deudas.</p>
    <div class="mp-sec"><b>Ahorros</b><button class="mp-link" onclick="mpSav()">＋ Agregar</button></div>
    ${savs().length ? `<ul class="mp-list mp-card">${savs().map(s => `<li class="mp-li mp-tap" onclick="mpSav('${s.id}')"><span class="mp-e">${esc(s.e || '🐷')}</span><span class="mp-grow"><b>${esc(s.n)}</b></span><span class="mp-amt pos">${crc(s.bal || 0)}</span></li>`).join('')}</ul>`
      : '<p class="mp-empty sm">La plata que tienes guardada (ahorros, fondo de emergencia). Sale en Resumen.</p>'}
    <div class="mp-sec"><b>Gastos e ingresos fijos</b><button class="mp-link" onclick="mpFix()">＋ Agregar</button></div>
    ${F.length ? `<ul class="mp-list mp-card">${F.sort((a, b) => (a.day || 0) - (b.day || 0)).map(f => `<li class="mp-li mp-tap" onclick="mpFix('${f.id}')"><span class="mp-e">${esc(f.e || catOf(f.t, f.cat).e)}</span><span class="mp-grow"><b>${esc(f.n)}</b><small>${f.t === 'i' ? 'Ingreso' : 'Gasto'} · el ${f.day} de cada mes</small></span><span class="mp-amt ${f.t === 'i' ? 'pos' : ''}">${crc(f.amt || 0)}</span></li>`).join('')}</ul>`
      : '<p class="mp-empty sm">Salario, alquiler, internet, suscripciones… Salen cada mes en Pagos.</p>'}
    ${carHTML()}
    <div class="mp-sec"><b>Avisos</b></div>
    <section class="mp-card"><div class="mp-row"><span>Avisarme antes de cada pago</span><select class="mp-sel sm" id="mpWarn" onchange="mpWarn(this.value)">${[0, 1, 2, 3, 5, 7].map(n => `<option value="${n}" ${c.warn === n ? 'selected' : ''}>${n ? `${n} ${n === 1 ? 'día' : 'días'} antes` : 'El mismo día'}</option>`).join('')}</select></div>
      <p class="mp-note">Sale en la campana de Futari (solo en tu teléfono) y, si tienes activas las notificaciones, te llega un aviso a las 9:00 (Ajustes de Futari → Notificaciones → Mi plata). El aviso no dice montos.</p></section>
    <section class="mp-card mp-priv"><b>🔒 Solo tú</b><p>Todo lo de Mi plata se guarda en tu espacio privado: ${esc(nameOf(partnerUid()) || 'tu pareja')} no lo ve, no se mezcla con Gastos de Futari (salvo lo del carro que pagas tú, si lo dejas prendido) y no sale en Inicio, el calendario ni el buscador. Entra en el respaldo que bajas en Ajustes → Respaldo.</p></section>
    <button class="mp-btn ghost" onclick="go('s-more')">‹ Volver a Futari</button>`;
}

/* ---------- Hoja propia (no usa la de Futari) ---------- */
const sheetOpen = () => !!sel('#mpSheet.show');
// keep = repintar la misma hoja conservando lo escrito; si no, se vacía antes (que no se cuelen valores de otra hoja)
function openMp(html, keep = false) { const sh = $('mpSheet'); if (!sh) return; if (!keep) $('mpSheetBody').innerHTML = ''; paint('mpSheetBody', html); sh.classList.add('show'); if (!keep) sh.querySelector('.mp-panel').scrollTop = 0; }
function mpClose() { $('mpSheet')?.classList.remove('show'); draft = null; }
function mpBack() { if (introOpen()) return introBack(); if (sheetOpen()) return mpClose(); if (tab !== 'home') return mpTab('home'); go('s-more'); }
function mpColor(k) { if (!draft) return; draft.color = k; document.querySelectorAll('#mpCols button').forEach((b, i) => b.classList.toggle('on', Object.keys(GRADS)[i] === k)); }
function mpIntro() { if (sheetOpen()) mpClose(); openIntro(); }
function mpToast(text, undo) {
  const t = $('mpToast'); if (!t) return;
  clearTimeout(toastT); undoFn = undo || null;
  t.innerHTML = `<span>${esc(text)}</span>${undo ? '<button onclick="mpUndo()">Deshacer</button>' : ''}`;
  t.classList.add('show'); toastT = setTimeout(() => { t.classList.remove('show'); undoFn = null; }, undo ? 5500 : 2600);
}
function mpUndo() { const f = undoFn; undoFn = null; $('mpToast')?.classList.remove('show'); f?.(); }
const field = (label, inner) => `<label class="mp-f"><span>${label}</span>${inner}</label>`;
const amtIn = (id, v, ph = '0') => `<div class="mp-amtin"><span>₡</span><input id="${id}" inputmode="numeric" autocomplete="off" placeholder="${ph}" value="${v ? grp(v) : ''}" oninput="mpFmt(this)"></div>`;
function mpFmt(el, z) { const n = num(el.value); el.value = n || (z && /\d/.test(el.value)) ? grp(n) : ''; abPrev(); } // z: deja escribir 0 (saldo)
const dayOpts = (v, max = 31) => Array.from({ length: max }, (_, i) => `<option value="${i + 1}" ${Number(v) === i + 1 ? 'selected' : ''}>${i + 1}</option>`).join('');
const val = id => $(id)?.value ?? '';
const strip = o => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined));

/* ---------- Movimiento: anotar y editar ---------- */
function mpAdd(t = 'g') {
  if (!gateOn('s-plata')) return warn('Mi plata sin permiso', 'plata: mpAdd');
  const c = cfg(); draft = { id: null, t, cat: t === 'i' ? c.incs[0]?.id : '', acc: usualAcc(t, t === 'i' ? c.incs[0]?.id : ''), date: todayKey() };
  movSheet(true);
}
function mpEdit(id) {
  const m = movs().find(x => x.id === id); if (!m) return mpToast('Ese movimiento ya no está');
  if (m.ext) return extSheet(m);
  draft = { id, t: m.t, cat: m.cat || '', acc: m.acc || '', date: m.date, pay: m.pay || null, fut: m.fut || null };
  movSheet(true, m);
}
/* ---------- También (o solo) en Gastos de Futari (1.77.0, lo pidió el dueño) ----------
   Al anotar un gasto se elige dónde: solo aquí (siempre empieza así: lo de Mi plata es privado), en los dos o solo en
   Futari. En Futari queda un gasto normal que pagó uno mismo; el movimiento de aquí guarda fut = su id. La gasolina (⛽)
   ya vuelve sola de Futari (extMovs), así que no se copia: se le pone la cuenta, o se esconde si era solo para Futari. */
const FUT_CAT = { comida: '🍽️', super: '🛒', transp: '🚗', carro: '🚗', gas: '⛽', casa: '🏠', serv: '🏠', regalos: '🎁', gustos: '🎉' };
const futOk = () => (S.settings.currency || 'USD') === 'CRC';
const futCat = d => d.fcat || (d.cat ? FUT_CAT[d.cat] || '📦' : '');
function whereHTML(d) {
  if (d.id || d.t !== 'g' || !futOk()) return '';
  const w = d.where || 'mp', pn = partnerUid() ? nameOf(partnerUid()) || 'tu pareja' : '', sp = d.fsplit || lastSplit();
  const seg = `<div class="mp-seg">${[['mp', 'Solo aquí'], ['both', 'En los dos'], ['fut', 'Solo Futari']].map(([k, n]) => `<button class="${w === k ? 'on p' : ''}" onclick="mpPick('where','${k}')">${n}</button>`).join('')}</div>`;
  return field('¿Dónde lo anoto?', seg) + (w === 'mp' ? '' : `
    ${pn ? field('En Futari se divide', `<div class="mp-chips wrap">${['half', 'full', 'none'].map(k => `<button class="mp-chip ${sp === k ? 'on' : ''}" onclick="mpPick('fsplit','${k}')">${esc(debtTxt(k, uid(), 0))}</button>`).join('')}</div>`) : ''}
    ${field('Categoría en Futari', `<div class="mp-chips">${EXPENSE_CATS.map(([e, n]) => `<button class="mp-chip ${futCat(d) === e ? 'on' : ''}" onclick="mpPick('fcat','${e}')">${e} ${n}</button>`).join('')}</div>`)}
    <p class="mp-note">${pn ? `${esc(pn)} lo ve en Gastos con el monto, la fecha y la nota` : 'Queda en Gastos de Futari'}${w === 'fut' ? '. Aquí no se anota ni baja tus cuentas.' : '; con qué pagaste, no.'}</p>`);
}
const segHTML = t => `<div class="mp-seg"><button class="${t === 'g' ? 'on' : ''}" onclick="mpT('g')">Gasto</button><button class="${t === 'i' ? 'on i' : ''}" onclick="mpT('i')">Ingreso</button>${cards().length ? `<button class="${t === 'p' ? 'on p' : ''}" onclick="mpT('p')">A la tarjeta</button>` : ''}</div>`;
function movSheet(first, m) {
  const d = draft, c = cfg(), list = d.t === 'i' ? c.incs : c.cats, accs = byUse(d.t === 'g' ? [...c.accs, ...cards()] : c.accs);
  const usual = d.t === 'g' && !d.id ? usualMovs() : [], where = !d.id && d.t === 'g' && futOk() ? d.where || 'mp' : 'mp', onlyFut = where === 'fut';
  const tk = todayKey(), yd = yesterday();
  openMp(`<div class="mp-sh"><b class="mp-shT">${d.id ? 'Editar movimiento' : 'Anotar'}</b>
    ${d.t === 'p' ? `<p class="mp-note">💳 Pago de ${esc(accName(d.pay?.id) || 'tarjeta')} (no cuenta como gasto: solo baja lo que debes).</p>`
      : d.id ? `<div class="mp-seg"><button class="${d.t === 'g' ? 'on' : ''}" onclick="mpT('g')">Gasto</button><button class="${d.t === 'i' ? 'on i' : ''}" onclick="mpT('i')">Ingreso</button></div>` : segHTML(d.t)}
    ${amtIn('mpAmt', first && m ? m.amt : null)}
    ${whereHTML(d)}
    ${usual.length ? field('Lo de siempre', `<div class="mp-chips">${usual.map((u, i) => `<button class="mp-chip" onclick="mpUsual(${i})">${esc(catOf('g', u.cat).e)} ${esc(u.note || catOf('g', u.cat).n)} · ${crc(u.amt)}</button>`).join('')}</div>`) : ''}
    ${d.t === 'p' || onlyFut ? '' : `<div class="mp-grid">${list.map(x => `<button class="${d.cat === x.id ? 'on' : ''}" onclick="mpPick('cat','${x.id}')"><span>${esc(x.e)}</span>${esc(x.n)}</button>`).join('')}</div>`}
    ${onlyFut ? '' : field(d.t === 'i' ? 'Entró a' : 'Pagué con', `<div class="mp-chips wrap">${accs.map(a => `<button class="mp-chip ${d.acc === a.id ? 'on' : ''}" onclick="mpPick('acc','${a.id}')">${esc(`${a.e || ''} ${a.n}`)}</button>`).join('')}</div>`)}
    ${field('Fecha', `<div class="mp-chips"><button class="mp-chip ${d.date === tk ? 'on' : ''}" onclick="mpPick('date','${tk}')">Hoy</button><button class="mp-chip ${d.date === yd ? 'on' : ''}" onclick="mpPick('date','${yd}')">Ayer</button><input type="date" class="mp-in sm" id="mpDate" data-fresh value="${d.date}" onchange="mpPick('date',this.value)"></div>`)}
    ${field('Nota (opcional)', `<input class="mp-in" id="mpNote" maxlength="80" placeholder="${d.t === 'i' ? 'Ej.: quincena' : 'Ej.: almuerzo con el equipo'}" value="${first && m ? esc(m.note || '') : ''}">`)}
    ${m?.fut || d.fut ? '<p class="mp-note">También está en Gastos de Futari: si lo cambias o borras aquí, allá se queda igual.</p>' : ''}
    ${d.pay && d.pay.k === 'l' ? `<p class="mp-note">Es la cuota de un préstamo: si lo borras, el saldo del préstamo vuelve a subir.</p>` : ''}
    <button class="mp-btn" onclick="mpSave()">${d.id ? 'Guardar' : { mp: 'Anotar', both: 'Anotar en los dos', fut: 'Anotar en Futari' }[where]}</button>
    ${d.id ? `<button class="mp-btn danger" onclick="mpDel('${d.id}')">Borrar</button>` : ''}</div>`, !first);
  if (first && !d.id) setTimeout(() => $('mpAmt')?.focus(), 250);
}
function mpT(t) {
  if (!draft) return;
  const a = num(val('mpAmt'));
  if (t === 'p') { mpAbonar(null, true); if (a) mpSetAmt(a); return; }
  if (draft.kind === 'pay') { mpAdd(t); if (a) mpSetAmt(a); return; }
  draft.t = t; const c = cfg(); draft.cat = t === 'i' ? c.incs[0]?.id || '' : '';
  if (!draft.id && !draft.accSet || t === 'i' && cards().some(x => x.id === draft.acc)) draft.acc = usualAcc(t, draft.cat);
  movSheet(false);
}
// Repetir algo de «Lo de siempre»: deja todo puesto (se puede cambiar antes de anotar)
function mpUsual(i) {
  const u = usualMovs()[i]; if (!u || !draft) return;
  Object.assign(draft, { cat: u.cat, acc: u.acc, accSet: true }); movSheet(false);
  mpSetAmt(u.amt); const n = $('mpNote'); if (n) n.value = u.note;
}
function mpPick(k, v) { if (!draft) return; draft[k] = v; if (k === 'acc') draft.accSet = true; if (k === 'cat' && !draft.id && !draft.accSet) draft.acc = usualAcc(draft.t, v); if (draft.kind) return (draft.kind === 'pay' ? paySheet : draft.kind === 'fix' ? fixSheet : null)?.(false); movSheet(false); }
function mpSave() {
  const d = draft; if (!d) return;
  const amt = num(val('mpAmt'));
  if (!amt) return mpToast('Escribe el monto');
  const where = !d.id && d.t === 'g' && futOk() ? d.where || 'mp' : 'mp';
  if (where === 'fut' && !futCat(d)) return mpToast('Elige la categoría de Futari');
  if (d.t !== 'p' && !d.cat && where !== 'fut') return mpToast(d.t === 'i' ? 'Elige de dónde viene' : 'Elige una categoría');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d.date || '')) return mpToast('Elige la fecha');
  if (where !== 'mp') return saveFut(d, where, amt);
  const id = d.id || newId('m'), old = d.id ? movs().find(x => x.id === d.id) : null;
  const doc = strip({ t: d.t, amt, cat: d.t === 'p' ? null : d.cat, acc: d.acc || null, date: d.date, note: val('mpNote').trim().slice(0, 80), pay: d.pay || null, abono: old?.abono, fut: old?.fut, at: old?.at || Date.now(), editedAt: old ? Date.now() : undefined });
  write(setDoc(privRef('plata', id), doc));
  mpClose(); mpToast(old ? 'Guardado' : `${d.t === 'i' ? 'Ingreso' : 'Gasto'} anotado: ${crc(amt)}`, old ? null : () => write(deleteDoc(privRef('plata', id))));
}
function saveFut(d, where, amt) {
  const b = writeBatch(db), note = val('mpNote').trim().slice(0, 80), cat = futCat(d), both = where === 'both', id = newId('m');
  const r = spendFromPlata(b, { desc: note || (both && cat === '📦' ? catOf('g', d.cat).n : ''), amount: amt, split: d.fsplit || lastSplit(), cat, date: d.date }), x = privRef('plata', 'x-' + r.id);
  // Con lo del carro prendido, la gasolina de Futari ya sale aquí sola: no se anota dos veces
  const comesBack = cat === '⛽' && cfg().car, own = both && !comesBack;
  if (own) b.set(privRef('plata', id), { t: 'g', amt, cat: d.cat, acc: d.acc || null, date: d.date, note, pay: null, fut: r.id, at: Date.now() });
  if (cat === '⛽') b.set(x, both && comesBack ? { acc: d.acc || null, hide: false, at: Date.now() } : { hide: true, at: Date.now() });
  write(b.commit()); mpClose();
  mpToast(`Anotado ${both ? 'aquí y en Futari' : 'en Gastos de Futari'}: ${crc(amt)}`, () => { const u = writeBatch(db); u.delete(r); if (own) u.delete(privRef('plata', id)); if (cat === '⛽') u.delete(x); write(u.commit()); });
}
function mpDel(id) {
  const m = movs().find(x => x.id === id); if (!m) return;
  const b = writeBatch(db), l = m.pay?.k === 'l' ? loans().find(x => x.id === m.pay.id) : null;
  b.delete(privRef('plata', id));
  if (l && m.abono) b.set(privRef('plata', l.id), { bal: (l.bal || 0) + m.abono }, { merge: true });
  write(b.commit()); mpClose();
  const { id: _, ...rest } = m;
  mpToast('Movimiento borrado', () => {
    const u = writeBatch(db); u.set(privRef('plata', id), rest);
    const l2 = l && loans().find(x => x.id === l.id); if (l2 && m.abono) u.set(privRef('plata', l2.id), { bal: (l2.bal || 0) - m.abono }, { merge: true });
    write(u.commit());
  });
}

/* ---------- Pagar (préstamo, tarjeta o fijo) ---------- */
function mpPay(k, id, per) {
  const it = itemsFor(per).find(i => i.k === k && i.id === id);
  const src = k === 'l' ? loans().find(x => x.id === id) : k === 'c' ? cards().find(x => x.id === id) : fixes().find(x => x.id === id);
  if (!src) return mpToast('Eso ya no está');
  const inc = k === 'f' && src.t === 'i';
  const acc = k === 'f' && src.acc && !weakAcc(src.acc) ? src.acc : usualAcc(k === 'c' ? 'p' : inc ? 'i' : 'g', k === 'f' ? src.cat : '', { k, id });

  const tk = todayKey();
  draft = { kind: 'pay', k, id, per, acc, date: it && it.date < tk ? it.date : tk, amt: k === 'c' ? left(it || { amt: cardState(src).stmt, paid: 0, k }) : it?.amt || src.cuota || src.amt || 0 };
  paySheet(true);
}
// Pasar plata a la tarjeta (abono de cualquier monto, 1.76.0): desde +, Resumen o Deudas. Si ya no se debe nada del corte,
// cuenta para el pago que sigue.
const abPer = c => { const st = cardState(c); return (st.stmt > 0 ? st.payK : payAfter(c)).slice(0, 7); };
function mpAbonar(id, add) {
  if (!gateOn('s-plata')) return warn('Mi plata sin permiso', 'plata: mpAbonar');
  const C = cards(), c = C.find(x => x.id === id) || [...C].sort((a, b) => cardState(b).debt - cardState(a).debt)[0];
  if (!c) return mpToast('Primero agrega tu tarjeta en Deudas');
  draft = { kind: 'pay', k: 'c', id: c.id, per: abPer(c), acc: usualAcc('p'), date: todayKey(), amt: 0, ab: true, add: !!add };
  paySheet(true); setTimeout(() => $('mpAmt')?.focus(), 250);
}
function mpAbCard(id) { const c = cards().find(x => x.id === id); if (!c || !draft) return; Object.assign(draft, { id, per: abPer(c) }); paySheet(false); }
// Cómo quedan la cuenta y la tarjeta con lo que va escribiendo
function abPrev() {
  const el = $('mpAbPrev'), d = draft; if (!el || d?.kind !== 'pay' || d.k !== 'c') return;
  const c = cards().find(x => x.id === d.id), a = cfg().accs.find(x => x.id === d.acc), amt = num(val('mpAmt')); if (!c) return;
  const debt = cardState(c).debt - amt, b = a ? accBal(a) : null, short = b !== null && amt > b;
  el.classList.toggle('neg', short);
  el.textContent = !amt ? `Debes ${crc(cardState(c).debt)}${b !== null ? ` · en ${a.n} tienes ${crc(b)}` : ''}.`
    : short ? `En ${a.n} solo tienes ${crc(b)}.`
    : `${debt >= 0 ? `Vas a deber ${crc(debt)}` : `Te quedan ${crc(-debt)} a favor`}${b !== null ? ` y en ${a.n} te quedan ${crc(b - amt)}` : ''}.`;
}
function paySheet(first) {
  const d = draft, src = d.k === 'l' ? loans().find(x => x.id === d.id) : d.k === 'c' ? cards().find(x => x.id === d.id) : fixes().find(x => x.id === d.id);
  if (!src) return mpClose();
  const inc = d.k === 'f' && src.t === 'i', c = cfg(), accs = byUse(d.k === 'f' && !inc ? [...c.accs, ...cards()] : c.accs), st = d.k === 'c' ? cardState(src) : null;
  const tk = todayKey(), src0 = d.k === 'c' ? c.accs.find(a => a.id === d.acc) : null, ab0 = src0 ? accBal(src0) : null, all = st ? Math.min(ab0 || 0, Math.max(0, st.debt)) : 0;
  openMp(`<div class="mp-sh"><b class="mp-shT">${d.ab ? 'Pasar a' : inc ? 'Recibí' : 'Pagar'} · ${esc(src.e || '')} ${esc(src.n)}</b>
    ${d.add ? segHTML('p') : ''}
    ${d.ab && cards().length > 1 ? `<div class="mp-chips wrap">${cards().map(x => `<button class="mp-chip ${x.id === d.id ? 'on' : ''}" onclick="mpAbCard('${x.id}')">${esc(`${x.e || ''} ${x.n}`)}</button>`).join('')}</div>` : ''}
    <p class="mp-note">${d.k === 'l' ? `Cuota de ${ymName(d.per, false).toLowerCase()}. Saldo hoy: ${crc(src.bal || 0)}.` : d.k === 'c' ? (st.stmt > 0 ? `Del corte del ${dShort(st.cutK)} te falta pagar ${crc(st.stmt)}, antes del ${dShort(st.payK)}.` : `El corte del ${dShort(st.cutK)} ya está pagado: esto baja lo que se cobra el ${dShort(st.nextCut)}.`) : `${inc ? 'Ingreso' : 'Gasto'} fijo de ${ymName(d.per, false).toLowerCase()}.`}</p>
    ${amtIn('mpAmt', first ? d.amt : null)}
    ${d.k === 'c' ? `<div class="mp-chips wrap">${st.stmt > 0 ? `<button class="mp-chip" onclick="mpSetAmt(${st.stmt})">Del corte · ${crc(st.stmt)}</button>` : ''}${st.debt > 0 ? `<button class="mp-chip" onclick="mpSetAmt(${st.debt})">Toda la deuda · ${crc(st.debt)}</button>` : ''}${all > 0 && all < st.debt ? `<button class="mp-chip" onclick="mpSetAmt(${all})">Lo que tengo en ${esc(src0.n)} · ${crc(all)}</button>` : ''}</div>
      <p class="mp-note" id="mpAbPrev"></p>` : ''}
    ${d.k === 'l' ? field('De eso, cuánto baja el saldo (sin intereses ni seguros)', amtIn('mpAbono', first ? src.abono || src.cuota || d.amt : null)) : ''}
    ${field(inc ? 'Entró a' : d.ab ? 'Sale de' : 'Pagué con', `<div class="mp-chips wrap">${accs.map(a => `<button class="mp-chip ${d.acc === a.id ? 'on' : ''}" onclick="mpPick('acc','${a.id}')">${esc(`${a.e || ''} ${a.n}`)}</button>`).join('')}</div>`)}
    ${field('Fecha', `<div class="mp-chips"><button class="mp-chip ${d.date === tk ? 'on' : ''}" onclick="mpPick('date','${tk}')">Hoy</button><input type="date" class="mp-in sm" id="mpDate" data-fresh value="${d.date}" onchange="mpPick('date',this.value)"></div>`)}
    <button class="mp-btn" onclick="mpPaySave()">${d.ab ? 'Pasar a la tarjeta' : inc ? 'Listo, lo recibí' : 'Listo, lo pagué'}</button></div>`, !first);
  abPrev();
}
function mpSetAmt(n) { const el = $('mpAmt'); if (el) { el.value = n ? grp(n) : ''; abPrev(); } }
function mpPaySave() {
  const d = draft; if (!d) return;
  const amt = num(val('mpAmt')); if (!amt) return mpToast('Escribe el monto');
  const src = d.k === 'l' ? loans().find(x => x.id === d.id) : d.k === 'c' ? cards().find(x => x.id === d.id) : fixes().find(x => x.id === d.id);
  if (!src) return mpClose();
  const id = newId('m'), b = writeBatch(db), pay = { k: d.k, id: d.id, per: d.per };
  let doc;
  if (d.k === 'l') {
    const abono = Math.min(num(val('mpAbono')) || amt, Math.max(0, src.bal || 0));
    doc = { t: 'g', amt, cat: cfg().cats.some(c => c.id === 'prest') ? 'prest' : cfg().cats[0]?.id || 'otros', acc: d.acc || null, date: d.date, note: `Cuota ${src.n}`, pay, abono, at: Date.now() };
    b.set(privRef('plata', src.id), { bal: Math.max(0, (src.bal || 0) - abono) }, { merge: true });
  } else if (d.k === 'c') doc = { t: 'p', amt, cat: null, acc: d.acc || null, date: d.date, note: `Pago ${src.n}`, pay, at: Date.now() };
  else doc = { t: src.t === 'i' ? 'i' : 'g', amt, cat: src.cat || (src.t === 'i' ? cfg().incs[0]?.id : 'otros'), acc: d.acc || src.acc || null, date: d.date, note: src.n, pay, at: Date.now() };
  b.set(privRef('plata', id), doc);
  write(b.commit()); mpClose();
  const done = d.k === 'l' && (src.bal || 0) - (doc.abono || 0) <= 0;
  mpToast(done ? `🎉 ¡Terminaste de pagar ${src.n}!` : d.ab ? `Pasaste ${crc(amt)} a ${src.n}` : `${src.t === 'i' ? 'Recibido' : 'Pagado'}: ${crc(amt)}`, () => mpDelQuiet(id));
}
function mpDelQuiet(id) {
  const m = movs().find(x => x.id === id); if (!m) return;
  const b = writeBatch(db), l = m.pay?.k === 'l' ? loans().find(x => x.id === m.pay.id) : null;
  b.delete(privRef('plata', id)); if (l && m.abono) b.set(privRef('plata', l.id), { bal: (l.bal || 0) + m.abono }, { merge: true });
  write(b.commit());
}

/* ---------- Préstamos, tarjetas y fijos ---------- */
const delBtn = (fn, id) => id ? `<button class="mp-btn danger" onclick="${fn}('${id}')">Borrar</button>` : '';
function nextFrom(day) { const tk = todayKey(); return Number(day) >= +tk.slice(8) ? tk.slice(0, 7) : addYm(tk.slice(0, 7), 1); }
function mpLoan(id) {
  const l = id ? loans().find(x => x.id === id) : null;
  draft = { kind: 'loan', id: l?.id || null };
  openMp(`<div class="mp-sh"><b class="mp-shT">${l ? 'Editar préstamo' : 'Nuevo préstamo'}</b>
    <div class="mp-row gap">${field('Emoji', `<input class="mp-in emo" id="mpE" maxlength="4" value="${esc(l?.e || '🏦')}">`)}${field('Nombre', `<input class="mp-in" id="mpN" maxlength="40" placeholder="Ej.: Préstamo personal BN" value="${esc(l?.n || '')}">`)}</div>
    ${field('Saldo que debes hoy', amtIn('mpBal', l?.bal))}
    ${field('Monto original (opcional, para ver cuánto llevas)', amtIn('mpOrig', l?.orig))}
    <div class="mp-row gap">${field('Cuota mensual', amtIn('mpCuota', l?.cuota))}${field('Día de pago', `<select class="mp-sel" id="mpDay">${dayOpts(l?.day || 1)}</select>`)}</div>
    ${field('De la cuota, cuánto baja el saldo (opcional)', amtIn('mpAb', l?.abono, 'Igual a la cuota'))}
    <p class="mp-note">Si tu cuota incluye intereses o seguros, pon aquí solo lo que amortiza; así el saldo y las cuotas que faltan salen bien. Lo puedes cambiar al pagar cada cuota.</p>
    ${l ? '' : field('Primera cuota que vas a anotar', `<select class="mp-sel" id="mpFrom">${[0, 1].map(n => { const ym = addYm(thisYm(), n); return `<option value="${ym}">${ymName(ym, false)} ${ym.slice(0, 4)}</option>`; }).join('')}</select>`)}
    <button class="mp-btn" onclick="mpLoanSave()">Guardar</button>${delBtn('mpLoanDel', l?.id)}</div>`);
}
function mpLoanSave() {
  const id = draft?.id || newId('l'), old = loans().find(x => x.id === id);
  const n = val('mpN').trim(), bal = num(val('mpBal')), cuota = num(val('mpCuota'));
  if (!n) return mpToast('Ponle un nombre'); if (!cuota) return mpToast('Escribe la cuota');
  const orig = num(val('mpOrig')), ab = num(val('mpAb'));
  write(setDoc(privRef('plata', id), strip({ n: n.slice(0, 40), e: val('mpE').trim() || '🏦', bal, orig: orig || old?.orig || bal, cuota, abono: ab || null, day: Number(val('mpDay')) || 1, from: old?.from || val('mpFrom') || thisYm(), at: old?.at || Date.now() }), { merge: true }));
  mpClose(); mpToast(old ? 'Préstamo guardado' : 'Préstamo agregado');
}
function mpCard(id) {
  const c = id ? cards().find(x => x.id === id) : null, st = c ? cardState(c) : null;
  draft = { kind: 'card', id: c?.id || null, st, color: c?.color || Object.keys(GRADS)[cards().length % 6] };
  openMp(`<div class="mp-sh"><b class="mp-shT">${c ? 'Editar tarjeta' : 'Nueva tarjeta'}</b>
    <div class="pi-colors" id="mpCols">${Object.entries(GRADS).map(([k, [a, b]]) => `<button class="${draft.color === k ? 'on' : ''}" style="--g1:${a};--g2:${b}" onclick="mpColor('${k}')" aria-label="Color ${k}"></button>`).join('')}</div>
    <div class="mp-row gap">${field('Emoji', `<input class="mp-in emo" id="mpE" maxlength="4" value="${esc(c?.e || '💳')}">`)}${field('Nombre', `<input class="mp-in" id="mpN" maxlength="40" placeholder="Ej.: Visa BAC" value="${esc(c?.n || '')}">`)}</div>
    <div class="mp-row gap">${field('Día de corte', `<select class="mp-sel" id="mpCut">${dayOpts(c?.cut || 15)}</select>`)}${field('Día de pago', `<select class="mp-sel" id="mpDue">${dayOpts(c?.due || 2)}</select>`)}</div>
    ${field('Límite (opcional)', amtIn('mpLim', c?.limit))}
    ${field('Lo que debes del último corte (lo que tienes que pagar)', amtIn('mpBal0', st ? st.stmt : null))}
    ${field('Lo que llevas gastado desde el último corte', amtIn('mpCyc0', st ? Math.max(0, st.cycle) : null))}
    <p class="mp-note">${c ? 'Si cambias estos dos montos, Mi plata empieza a contar desde hoy con lo que pongas.' : 'Desde hoy, lo que anotes con esta tarjeta se suma solo y los pagos lo bajan.'}</p>
    <button class="mp-btn" onclick="mpCardSave()">Guardar</button>${delBtn('mpCardDel', c?.id)}</div>`);
}
function mpCardSave() {
  const id = draft?.id || newId('c'), old = cards().find(x => x.id === id), st = draft?.st;
  const n = val('mpN').trim(); if (!n) return mpToast('Ponle un nombre');
  const cut = Number(val('mpCut')) || 15, due = Number(val('mpDue')) || 2, bal0 = num(val('mpBal0')), cyc0 = num(val('mpCyc0'));
  const doc = { n: n.slice(0, 40), e: val('mpE').trim() || '💳', cut, due, limit: num(val('mpLim')) || null, color: draft?.color || 'indigo', from: old?.from || thisYm(), at: old?.at || Date.now() };
  const reset = !old || !st || bal0 !== st.stmt || cyc0 !== Math.max(0, st.cycle) || cut !== old.cut;
  if (reset) Object.assign(doc, { bal0, cyc0, balTs: Date.now(), cutAt: cardCut({ cut }) });
  write(setDoc(privRef('plata', id), doc, { merge: true }));
  mpClose(); mpToast(old ? 'Tarjeta guardada' : 'Tarjeta agregada');
}
function mpFix(id, t = 'g') {
  const f = id ? fixes().find(x => x.id === id) : null;
  draft = { kind: 'fix', id: f?.id || null, t: f?.t || t, cat: f?.cat || (t === 'i' ? 'salario' : ''), acc: f?.acc || usualAcc(t, t === 'i' ? 'salario' : ''), vals: f || {} };
  fixSheet(true);
}
function fixSheet(first) {
  const d = draft, c = cfg(), list = d.t === 'i' ? c.incs : c.cats, accs = byUse(d.t === 'g' ? [...c.accs, ...cards()] : c.accs), f = first ? d.vals : {};
  openMp(`<div class="mp-sh"><b class="mp-shT">${d.id ? 'Editar fijo' : d.t === 'i' ? 'Ingreso fijo' : 'Gasto fijo'}</b>
    <div class="mp-seg"><button class="${d.t === 'g' ? 'on' : ''}" onclick="mpFixT('g')">Gasto</button><button class="${d.t === 'i' ? 'on i' : ''}" onclick="mpFixT('i')">Ingreso</button></div>
    ${field('Nombre', `<input class="mp-in" id="mpN" maxlength="40" placeholder="${d.t === 'i' ? 'Ej.: Salario' : 'Ej.: Internet'}" value="${esc(f.n || '')}">`)}
    <div class="mp-row gap">${field('Monto', amtIn('mpAmt', f.amt))}${field('Día del mes', `<select class="mp-sel" id="mpDay">${dayOpts(f.day || (d.t === 'i' ? 30 : 1))}</select>`)}</div>
    <p class="mp-note">${d.t === 'i' ? 'Si te pagan por quincena, agrega dos (el 15 y el 30).' : 'Si el monto cambia cada mes, pon uno aproximado: al pagarlo pones el real.'}</p>
    ${field('Categoría', `<div class="mp-grid sm">${list.map(x => `<button class="${d.cat === x.id ? 'on' : ''}" onclick="mpPick('cat','${x.id}')"><span>${esc(x.e)}</span>${esc(x.n)}</button>`).join('')}</div>`)}
    ${field(d.t === 'i' ? 'Entra a' : 'Lo pago con', `<div class="mp-chips wrap">${accs.map(a => `<button class="mp-chip ${d.acc === a.id ? 'on' : ''}" onclick="mpPick('acc','${a.id}')">${esc(`${a.e || ''} ${a.n}`)}</button>`).join('')}</div>`)}
    <button class="mp-btn" onclick="mpFixSave()">Guardar</button>${delBtn('mpFixDel', d.id)}</div>`, !first);
}
function mpFixT(t) { if (!draft) return; draft.t = t; draft.cat = t === 'i' ? 'salario' : ''; if (!draft.id && !draft.accSet || t === 'i' && cards().some(x => x.id === draft.acc)) draft.acc = usualAcc(t, draft.cat); fixSheet(false); }
function mpFixSave() {
  const d = draft; if (!d) return;
  const id = d.id || newId('f'), old = fixes().find(x => x.id === id), n = val('mpN').trim(), amt = num(val('mpAmt'));
  if (!n) return mpToast('Ponle un nombre'); if (!amt) return mpToast('Escribe el monto'); if (!d.cat) return mpToast('Elige una categoría');
  const day = Number(val('mpDay')) || 1, ce = catOf(d.t, d.cat).e;
  write(setDoc(privRef('plata', id), { t: d.t, n: n.slice(0, 40), e: ce, amt, day, cat: d.cat, acc: d.acc || null, from: old?.from || nextFrom(day), at: old?.at || Date.now() }));
  mpClose(); mpToast(old ? 'Guardado' : `${d.t === 'i' ? 'Ingreso' : 'Gasto'} fijo agregado`);
}
// Borrar préstamo/tarjeta/fijo: sus movimientos quedan (es plata que sí salió); se puede deshacer
function delDoc(id, label) {
  const x = ALL().find(y => y.id === id); if (!x) return;
  const { id: _, ...rest } = x;
  write(deleteDoc(privRef('plata', id))); mpClose();
  mpToast(`${label} borrado`, () => write(setDoc(privRef('plata', id), rest)));
}
const mpLoanDel = id => delDoc(id, 'Préstamo'), mpCardDel = id => delDoc(id, 'Tarjeta'), mpFixDel = id => delDoc(id, 'Fijo');

/* ---------- Ahorros (1.66.0): s-… = { n, e, bal, log: [{ d, a, at }], at } ----------
   Plata guardada aparte. Meter o sacar solo cambia el saldo (y queda en log); no es ingreso ni gasto del mes. */
function savHTML() {
  const L = savs(); if (!L.length) return '';
  const tot = sum(L, s => s.bal || 0);
  return `<section class="mp-card mp-sav"><div class="mp-ch"><b>🔒 Tus ahorros</b><button class="mp-link" onclick="mpSav()">＋ Agregar</button></div>
    <small class="mp-mut">Apartados: no cuentan en «Puedes gastar»</small>
    <div class="mp-big md">${count(tot)}</div>
    ${L.length > 1 || L[0].n ? `<ul class="mp-list">${L.map(s => `<li class="mp-li mp-tap" onclick="mpSav('${s.id}')"><span class="mp-e">${esc(s.e || '🐷')}</span><span class="mp-grow"><b>${esc(s.n)}</b>${s.log?.length ? `<small>${s.log[s.log.length - 1].a >= 0 ? 'Metiste' : 'Sacaste'} ${crc(Math.abs(s.log[s.log.length - 1].a))} el ${dShort(s.log[s.log.length - 1].d)}</small>` : ''}</span><span class="mp-amt">${crc(s.bal || 0)}</span></li>`).join('')}</ul>` : ''}</section>`;
}
function mpSav(id) {
  const s = id ? savs().find(x => x.id === id) : null;
  draft = { kind: 'sav', id: s?.id || null, acc: s ? s.acc || '' : (cfg().accs.find(a => hasBal(a)) || {}).id || '' };
  const accChips = [...cfg().accs.map(a => [a.id, `${a.e || ''} ${a.n}`.trim()]), ['', '🏦 Aparte (otra cuenta)']];
  openMp(`<div class="mp-sh"><b class="mp-shT">${s ? esc(s.n) : 'Nuevo ahorro'}</b>
    ${s ? `<div class="mp-extbox"><span class="mp-mut">Tienes</span><b class="mp-mid pos">${crc(s.bal || 0)}</b></div>
      <label class="mp-f"><span>Meter o sacar plata</span>${amtIn('mpSavAmt', null)}</label>
      <div class="mp-row gap"><button class="mp-btn soft" onclick="mpSavMove(1)">＋ Meter</button><button class="mp-btn ghost" onclick="mpSavMove(-1)">− Sacar</button></div>
      ${s.log?.length ? `<ul class="mp-list">${s.log.slice(-5).reverse().map(x => `<li class="mp-li"><span class="mp-grow"><b>${x.a >= 0 ? 'Metiste' : 'Sacaste'}</b><small>${dShort(x.d)}</small></span><span class="mp-amt ${x.a >= 0 ? 'pos' : 'neg'}">${x.a >= 0 ? '+' : '−'}${crc(Math.abs(x.a))}</span></li>`).join('')}</ul>` : ''}
      <div class="mp-sec"><b>Editar</b></div>` : ''}
    <div class="mp-row gap">${field('Emoji', `<input class="mp-in emo" id="mpE" maxlength="4" value="${esc(s?.e || '🐷')}">`)}${field('Nombre', `<input class="mp-in" id="mpN" maxlength="40" placeholder="Ej.: Fondo de emergencia" value="${esc(s?.n || '')}">`)}</div>
    ${field(s ? 'Saldo (si lo quieres corregir)' : '¿Cuánto tienes guardado?', amtIn('mpSavBal', s ? s.bal : null))}
    ${field('¿Dónde está?', `<div class="mp-chips wrap" id="mpSavAcc">${accChips.map(([id, n]) => `<button class="mp-chip ${draft.acc === id ? 'on' : ''}" data-a="${esc(id)}" onclick="mpSavAcc('${esc(id)}')">${esc(n)}</button>`).join('')}</div>`)}
    <p class="mp-note">Es plata apartada (como los sobres del BCR): no cuenta en «Puedes gastar» ni como ingreso o gasto del mes. Si está en una de tus cuentas, al meterle plata se resta de esa cuenta y al sacarla vuelve a ella.</p>
    <button class="mp-btn" onclick="mpSavSave()">Guardar</button>${delBtn('mpSavDel', s?.id)}</div>`);
}
function mpSavSave() {
  const d = draft; if (!d) return;
  const id = d.id || newId('s'), old = savs().find(x => x.id === id), n = val('mpN').trim() || 'Ahorros', bal = num(val('mpSavBal'));
  write(setDoc(privRef('plata', id), { n: n.slice(0, 40), e: val('mpE').trim() || '🐷', bal, acc: d.acc || null, log: old?.log || [], at: old?.at || Date.now() }));
  mpClose(); mpToast(old ? 'Guardado' : `Ahorro agregado: ${crc(bal)}`);
}
function mpSavMove(sign) {
  const d = draft, s = d && savs().find(x => x.id === d.id); if (!s) return;
  const a = num(val('mpSavAmt')); if (!a) return mpToast('Escribe el monto');
  if (sign < 0 && a > (s.bal || 0)) return mpToast(`Solo tienes ${crc(s.bal || 0)}`);
  const log = [...(s.log || []), { d: todayKey(), a: sign * a, at: Date.now() }].slice(-60), before = { bal: s.bal || 0, log: s.log || [] };
  write(setDoc(privRef('plata', s.id), { bal: (s.bal || 0) + sign * a, log }, { merge: true }));
  const ac = s.acc && cfg().accs.find(x => x.id === s.acc && hasBal(x));
  mpClose(); mpToast(`${sign > 0 ? 'Metiste' : 'Sacaste'} ${crc(a)}${ac ? (sign > 0 ? ' (salió de ' : ' (volvió a ') + ac.n + ')' : ''}`, () => write(setDoc(privRef('plata', s.id), before, { merge: true })));
}
function mpSavAcc(id) { if (!draft) return; draft.acc = id; document.querySelectorAll('#mpSavAcc button').forEach(b => b.classList.toggle('on', b.dataset.a === id)); }
const mpSavDel = id => delDoc(id, 'Ahorro');

/* ---------- Categorías y cuentas ---------- */
const saveCfg = patch => { const c = cfg(); write(setDoc(privRef('plata', 'cfg'), { cats: c.cats, incs: c.incs, accs: c.accs, warn: c.warn, car: c.car, carAcc: c.carAcc, mej: true, ...patch, at: Date.now() }, { merge: true })); };
function mpCat(id, t) {
  const key = t === 'i' ? 'incs' : 'cats', x = id ? cfg()[key].find(c => c.id === id) : null;
  draft = { kind: 'cat', id, t };
  openMp(`<div class="mp-sh"><b class="mp-shT">${x ? 'Editar categoría' : 'Nueva categoría'}</b>
    <div class="mp-row gap">${field('Emoji', `<input class="mp-in emo" id="mpE" maxlength="4" value="${esc(x?.e || (t === 'i' ? '💰' : '🏷️'))}">`)}${field('Nombre', `<input class="mp-in" id="mpN" maxlength="30" value="${esc(x?.n || '')}">`)}</div>
    ${t === 'i' ? '' : field('Tope al mes (opcional)', amtIn('mpB', x?.b, 'Sin tope'))}
    <button class="mp-btn" onclick="mpCatSave()">Guardar</button>${x ? `<button class="mp-btn danger" onclick="mpCatDel()">Borrar</button>` : ''}</div>`);
}
function mpCatSave() {
  const d = draft; if (!d) return;
  const key = d.t === 'i' ? 'incs' : 'cats', list = [...cfg()[key]], n = val('mpN').trim(); if (!n) return mpToast('Ponle un nombre');
  const item = { id: d.id || 'k' + Date.now().toString(36), e: val('mpE').trim() || '🏷️', n: n.slice(0, 30), ...(d.t === 'i' ? {} : { b: num(val('mpB')) }) };
  const i = list.findIndex(c => c.id === item.id); if (i >= 0) list[i] = item; else list.push(item);
  saveCfg({ [key]: list }); mpClose(); mpToast('Categoría guardada');
}
function mpCatDel() {
  const d = draft; if (!d) return;
  const key = d.t === 'i' ? 'incs' : 'cats', before = cfg()[key];
  if (before.length <= 1) return mpToast('Tiene que quedar al menos una');
  saveCfg({ [key]: before.filter(c => c.id !== d.id) }); mpClose();
  mpToast('Categoría borrada (sus movimientos quedan)', () => saveCfg({ [key]: before }));
}
function mpAcc(id) {
  const x = id ? cfg().accs.find(a => a.id === id) : null;
  const cur = x ? accBal(x) : null;
  draft = { kind: 'acc', id, cur };
  openMp(`<div class="mp-sh"><b class="mp-shT">${x ? esc(x.n) : 'Nueva cuenta'}</b>
    ${cur !== null ? `<div class="mp-extbox"><span class="mp-mut">Tienes libre</span><b class="mp-mid ${cur < 0 ? 'neg' : 'pos'}">${crc(cur)}</b><small class="mp-mut">Se actualiza con lo que anotas desde el ${dShort(dayKey(new Date(x.balTs)))}</small></div>` : ''}
    ${field(cur !== null ? 'Ajustar saldo (lo que dice el banco)' : '¿Cuánto tienes libre hoy? (opcional)', `<div class="mp-amtin"><span>₡</span><input id="mpBal" inputmode="numeric" autocomplete="off" placeholder="Sin saldo" value="${cur !== null ? grp(Math.max(0, cur)) : ''}" oninput="mpFmt(this,1)"></div>`)}
    <p class="mp-note">Pon lo que el banco te dice como disponible, sin lo apartado en sobres. Después Mi plata lo va moviendo sola: suma lo que te entra a esta cuenta y resta lo que pagas con ella. Con saldo, cuenta en «Puedes gastar».</p>
    <div class="mp-row gap">${field('Emoji', `<input class="mp-in emo" id="mpE" maxlength="4" value="${esc(x?.e || '🏦')}">`)}${field('Nombre', `<input class="mp-in" id="mpN" maxlength="30" placeholder="Ej.: Cuenta BCR" value="${esc(x?.n || '')}">`)}</div>
    <button class="mp-btn" onclick="mpAccSave()">Guardar</button>${x ? `<button class="mp-btn danger" onclick="mpAccDel()">Borrar</button>` : ''}</div>`);
}
function mpAccSave() {
  const d = draft; if (!d) return;
  const list = [...cfg().accs], n = val('mpN').trim(); if (!n) return mpToast('Ponle un nombre');
  const old = list.find(a => a.id === d.id), raw = val('mpBal').trim(), b = num(raw);
  // Sin cambio en el saldo: se deja como estaba (no se reinicia la cuenta de movimientos)
  const bal = !raw ? {} : old && hasBal(old) && d.cur !== null && b === Math.max(0, d.cur) ? { bal: old.bal, balTs: old.balTs } : { bal: b, balTs: Date.now() };
  const item = { id: d.id || 'a' + Date.now().toString(36), e: val('mpE').trim() || '🏦', n: n.slice(0, 30), ...bal };
  const i = list.findIndex(a => a.id === item.id); if (i >= 0) list[i] = item; else list.push(item);
  saveCfg({ accs: list }); mpClose(); mpToast('Cuenta guardada');
}
function mpAccDel() {
  const d = draft; if (!d) return;
  const before = cfg().accs; if (before.length <= 1) return mpToast('Tiene que quedar al menos una');
  saveCfg({ accs: before.filter(a => a.id !== d.id) }); mpClose();
  mpToast('Cuenta borrada (sus movimientos quedan)', () => saveCfg({ accs: before }));
}
function mpWarn(v) { saveCfg({ warn: Number(v) || 0 }); mpToast('Listo'); }

/* ---------- Del Carro de Futari: ajustes y hoja de cada gasto ---------- */
function carHTML() {
  const c = cfg(), accs = [...c.accs, ...cards()], n = extMovs().filter(m => m.date.startsWith(thisYm())).length, hid = hiddenExt();
  return `<div class="mp-sec"><b>Del Carro de Futari</b></div>
    <section class="mp-card"><div class="mp-row"><span>Traer la gasolina y lo del carro que pago yo</span><button class="mp-sw ${c.car ? 'on' : ''}" onclick="mpCarOn(${!c.car})" role="switch" aria-checked="${c.car}" aria-label="Traer lo del carro"><i></i></button></div>
      ${c.car ? `<div class="mp-row"><span>Se paga con</span><select class="mp-sel sm" id="mpCarAcc" data-fresh onchange="mpCarAcc(this.value)">${accs.map(a => `<option value="${a.id}" ${(c.carAcc || mainAcc()) === a.id ? 'selected' : ''}>${esc(`${a.e || ''} ${a.n}`)}</option>`).join('')}</select></div>
      <p class="mp-note">Las tanqueadas, la cuota del carro, marchamo, RTV, seguro y taller que anotas en Futari (Carro o Gastos) y pagaste tú salen solas en Movimientos, con «Futari», por el monto completo (${n} este mes). Se editan o borran allá. Si alguna la pagaste con otra cuenta o tarjeta, tócala y cámbiala. No anotes aquí la cuota del carro ni la gasolina a mano: se contarían dos veces.</p>
      ${hid.length ? `<button class="mp-link" onclick="mpExtRestore()">Volver a contar ${hid.length === 1 ? '1 que quitaste' : `${hid.length} que quitaste`}</button>` : ''}` : '<p class="mp-note">Apagado: lo del carro solo queda en Futari.</p>'}</section>`;
}
function extSheet(m) {
  const c = cfg(), accs = [...c.accs, ...cards()], cat = catOf('g', m.cat);
  draft = { kind: 'ext', id: m.id, acc: m.acc };
  openMp(`<div class="mp-sh"><b class="mp-shT">${esc(cat.e)} ${esc(m.note)}</b>
    <div class="mp-extbox"><b class="mp-mid">${crc(m.amt)}</b><span class="mp-mut">${esc(cap(parseDate(m.date).toLocaleDateString('es', { weekday: 'long', day: 'numeric', month: 'long' })))}</span>
      <small class="mp-mut">Viene del Carro de Futari: el monto, la fecha y la descripción se cambian allá.</small></div>
    <label class="mp-f"><span>Lo pagué con</span><div class="mp-chips wrap">${accs.map(a => `<button class="mp-chip ${draft.acc === a.id ? 'on' : ''}" onclick="mpExtAcc('${a.id}')">${esc(`${a.e || ''} ${a.n}`)}</button>`).join('')}</div></label>
    <button class="mp-btn ghost" onclick="mpClose()">Listo</button>
    <button class="mp-btn danger" onclick="mpExtHide()">No contarlo en Mi plata</button></div>`);
}
function mpExtAcc(acc) {
  const d = draft; if (!d || d.kind !== 'ext') return;
  d.acc = acc; write(setDoc(privRef('plata', d.id), { acc, hide: false, at: Date.now() }, { merge: true }));
  document.querySelectorAll('#mpSheetBody .mp-chip').forEach(b => b.classList.toggle('on', b.getAttribute('onclick') === `mpExtAcc('${acc}')`));
  mpToast('Cambiado');
}
function mpExtHide() {
  const d = draft; if (!d || d.kind !== 'ext') return; const id = d.id;
  write(setDoc(privRef('plata', id), { hide: true, at: Date.now() }, { merge: true })); mpClose();
  mpToast('Ya no cuenta en Mi plata', () => write(setDoc(privRef('plata', id), { hide: false, at: Date.now() }, { merge: true })));
}
function mpExtRestore() { const b = writeBatch(db); for (const e of hiddenExt()) b.set(privRef('plata', 'x-' + e.id), { hide: false, at: Date.now() }, { merge: true }); write(b.commit()); mpToast('Listo, vuelven a contar'); }
function mpCarOn(on) { saveCfg({ car: !!on }); mpToast(on ? 'Lo del carro vuelve a salir aquí' : 'Lo del carro ya no sale aquí'); }
function mpCarAcc(v) { saveCfg({ carAcc: v || null }); mpToast('Listo'); }

/* ---------- Navegación interna ---------- */
function mpTab(t) { if (t !== tab) enter = true; tab = t; if (sheetOpen()) mpClose(); render(); const b = $('mpBody'); if (b) b.scrollTop = 0; sel('#s-plata .mp-app')?.scrollTo?.(0, 0); }
function mpMovYm(n) { movYm = addYm(movYm, n); render(); }
function mpPagosYm(n) { pagosYm = addYm(pagosYm, n); render(); }
function mpMovF(f) { movF = f; render(); }
export function openPlata(t) { if (t) tab = t; go('s-plata'); }

onShow('s-plata', () => { enter = true; render(); });
on('plata settings expenses', () => { syncSched(); if ($('s-plata')?.classList.contains('active')) render(); });

/* ---------- Administración → Pruebas: dársela a la pareja (con sus propios datos) ---------- */
export function plataAdminCard() {
  if (!isOwner()) return '';
  const f = S.settings.features?.plata || {}, pn = esc(nameOf(partnerUid()) || 'tu pareja');
  return `<div class="glass stack"><span class="label">💼 Mi plata</span>
    <label class="row" style="cursor:pointer"><span>Que ${pn} también tenga la suya</span><input type="checkbox" ${f.on ? 'checked' : ''} onchange="plataShare(this.checked)" aria-label="Dar Mi plata a tu pareja"></label>
    <p class="tiny muted" style="margin:0">${f.on ? `${pn} la tiene desde el ${esc(new Date(f.at).toLocaleDateString('es', { day: 'numeric', month: 'long' }))}. Cada uno ve solo lo suyo: tus datos siguen siendo solo tuyos.`
      : `🔒 Ahora solo tú la tienes (Más → Mi plata). Si se la das, ${pn} tendrá su propia Mi plata vacía: no ve la tuya, ni tú la suya.`}</p>
    <button class="btn ghost small" onclick="go('s-plata')">💼 Abrir Mi plata</button></div>`;
}
async function plataShare(onv) {
  const pn = nameOf(partnerUid()) || 'tu pareja';
  if (!(await ask(onv ? `¿Darle Mi plata a ${pn}? Le aparece en Más, vacía y con sus propios datos (no ve los tuyos).` : `¿Quitarle Mi plata a ${pn}? Deja de verla en Más (no se borra nada).`, { ok: onv ? 'Dársela' : 'Quitarla' }))) return window.admRender?.();
  write(setDoc(coupleRef, { features: { plata: { on: !!onv, at: Date.now(), by: uid() } } }, { merge: true }));
  if (onv && partnerUid()) notify('surprise', { title: '💼 Nueva sección en Futari: Mi plata', body: 'Lleva tus finanzas personales aparte (solo tú las ves)', url: './?open=plata', tag: 'plata-share' });
  setTimeout(() => window.admRender?.(), 150);
}

expose({ mpAbonar, mpAbCard, mpUsual, mpTab, mpBack, mpClose, mpUndo, mpAdd, mpEdit, mpT, mpPick, mpSave, mpDel, mpPay, mpPaySave, mpSetAmt, mpFmt, mpLoan, mpLoanSave, mpLoanDel,
  mpCard, mpCardSave, mpCardDel, mpFix, mpFixT, mpFixSave, mpFixDel, mpCat, mpCatSave, mpCatDel, mpAcc, mpAccSave, mpAccDel, mpWarn, mpMovYm, mpPagosYm, mpMovF,
  openPlata, plataShare, plataSub, mpColor, mpIntro, mpExtAcc, mpExtHide, mpExtRestore, mpCarOn, mpCarAcc, mpSav, mpSavSave, mpSavMove, mpSavDel, mpSavAcc });
// Para la configuración guiada (plata-intro.js)
export { crc, grp, num, newId, nextFrom, cardCut, mpToast, loans, cards, fixes };
