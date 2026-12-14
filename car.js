// 🚗 Carro (s-car, 1.55.0): ficha del carro, préstamo con su cuota, vencimientos (marchamo, RTV, seguro, licencia) y
// tanqueadas. Lo ven los dos. Ver docs/CARRO.md.
// - Todo lo que se paga queda como un gasto normal en `expenses` (Gastos lo cuenta, sale en sus gráficos y en el balance):
//   cat ⛽ (gasolina) o 🚗 (lo demás), con car: { k: gas|cuota|marchamo|rtv|seguro|licencia|otro, l (litros), km, full,
//   n (número de cuota), m ('AAAA-MM' de la cuota) }. Por defecto lo paga el dueño del carro (cfg.owner) y no se divide.
// - Colección `car`:
//   cfg  { brand, model, year, plate, color, fuel, tank, owner (uid: paga por defecto y recibe los avisos), km, kmAt,
//          due: { marchamo, rtv, seguro, licencia: 'AAAA-MM-DD' }, by, at }
//   loan { cuota, day (1–31), total, paid (cuotas pagadas), lastPaid ('AAAA-MM' de la última pagada), bank, ins (la cuota
//          trae el seguro), saldo?, saldoAt?, by, at }
//   s-<ms> (tanda 2, 1.56.0) { kind: 'service', date, km, items[claves de MAINT], other, shop, note, cost, expId (su gasto),
//          apptId (la cita de donde salió), by, at } — historial del taller. cfg.plan.<clave> = { km, mo, off } cambia el plan.
// - Los vencimientos y la cuota salen en el calendario (carItemsFor, calendar.js → itemsFor) y en los avisos del dueño
//   (carAlerts, alerts.js). El Worker manda el aviso al teléfono (tipo `car`, 9:00).
// - Citas al taller (1.56.0): planes normales de `events` con car: { items, other, shop, done (id del servicio) }; el
//   calendario y el Worker las avisan como cualquier plan.
// - 1.59.0: lo ve la pareja pero con menos detalle (decisión del dueño): fechas y citas, anotar tanqueadas, mantenimiento,
//   km y rendimiento, y la cuota mensual; NO ve montos, cuántas cuotas van ni cuánto falta, historial, reportes ni la
//   ficha para editar. Es solo en la app (la base la comparten los dos). En Gastos los gastos del carro sí se ven.
import { setDoc, updateDoc, deleteDoc, writeBatch } from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-firestore.js';
import { $, S, db, esc, icon, paint, on, onShow, expose, toast, openSheet, closeSheet, write, ref, newRef, go, uid, partnerUid,
         nameOf, today, todayKey, parseDate, dayKey, fmtShort, fmtMoney, plural, daysBetween, undoBar, markActive, celebrate, warn, addMonths,
         compressImage, cachePhoto, loadPhotos, photoError } from './core.js';
import { backBar } from './lists.js';
import { parseAmount } from './money.js';

/* ---------- Datos ---------- */
export const carCfg = () => S.data.car?.find(d => d.id === 'cfg') || null;
const loan = () => S.data.car?.find(d => d.id === 'loan') || null;
// Quien paga el carro: el que se eligió en la ficha (si no, quien la creó)
export const carOwner = () => { const c = carCfg(); return c?.owner || c?.by || uid(); };
const payerTxt = () => carOwner() === uid() ? 'lo pagas tú' : `lo paga ${esc(nameOf(carOwner()))}`;
// ¿Es el dueño quien mira? (si no, la vista de la pareja: sin montos ni detalle del préstamo)
export const carMine = () => !carCfg() || carOwner() === uid();
// Para las hojas que solo usa el dueño (ficha, préstamo, montos, importar, taller): si las abre la pareja, no pasa nada
const notMine = where => { if (carMine()) return false; warn('Solo el dueño del carro', where); toast(`Eso lo lleva ${nameOf(carOwner())}`); return true; };
// Rendimiento en la unidad que eligió el dueño (cfg.unit: 'kml' o 'kmgal'); se guarda siempre en km/L
export const GAL = 3.785411784;
export const effUnit = () => carCfg()?.unit === 'kmgal' ? 'km/gal' : 'km/L';
export const effVal = kmpl => carCfg()?.unit === 'kmgal' ? kmpl * GAL : kmpl;
export const effTxt = (kmpl, unit = true) => `${effVal(kmpl).toLocaleString('es', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}${unit ? ' ' + effUnit() : ''}`;
// Segmentos para comparar (rangos APROXIMADOS de uso mixto a gasolina, en km/L; no son datos oficiales de ningún modelo)
export const SEGMENTS = [['peq', 'Carro pequeño (hatchback o sedán compacto)', 13, 17], ['sedan', 'Sedán mediano', 11, 14], ['suvc', 'SUV pequeña o compacta', 9, 13],
  ['suvm', 'SUV mediana', 8, 11], ['grande', 'Pickup o SUV grande', 6, 9], ['hib', 'Híbrido', 17, 25]];
const carName = (c = carCfg()) => [c?.brand, c?.model, c?.year].filter(Boolean).join(' ') || 'El carro';
const FUELS = [['super', 'Súper'], ['regular', 'Regular'], ['diesel', 'Diésel'], ['hibrido', 'Híbrido'], ['electrico', 'Eléctrico']];
// Vencimientos: [clave, emoji, nombre, se renueva cada N años (0 = se pone a mano)]
const DUES = [['marchamo', '🧾', 'Marchamo', 1], ['rtv', '🔧', 'Revisión técnica (RTV)', 1], ['seguro', '🛡️', 'Seguro', 1], ['licencia', '🪪', 'Licencia de conducir', 0]];
const dueOf = k => DUES.find(d => d[0] === k);
// Plan de mantenimiento: [clave, emoji, nombre, cada cuántos km (0 = solo por tiempo), cada cuántos meses (0 = solo por km)].
// Son valores típicos: cada uno se cambia (o se apaga) en cfg.plan.<clave>. Las claves viven en los servicios: no cambiarlas.
const MAINT = [['aceite', '🛢️', 'Cambio de aceite y filtro', 5000, 6], ['aire', '🌬️', 'Filtro de aire', 15000, 12],
  ['rotacion', '🔄', 'Rotación de llantas', 10000, 6], ['alineamiento', '📐', 'Alineamiento y balanceo', 10000, 12],
  ['frenos', '🛑', 'Revisión de frenos', 20000, 12], ['refrigerante', '💧', 'Refrigerante', 40000, 24],
  ['bateria', '🔋', 'Batería', 0, 36], ['llantas', '🛞', 'Cambio de llantas', 50000, 60]];
const maintOf = k => MAINT.find(m => m[0] === k);
const services = () => (S.data.car || []).filter(d => d.kind === 'service').sort((a, b) => (b.date || '').localeCompare(a.date || '') || (b.at || 0) - (a.at || 0));
const appts = () => S.data.events.filter(e => e.car && !e.car.done).sort((a, b) => (a.date || '').localeCompare(b.date || ''));
const svcNames = s => [...(s.items || []).map(k => maintOf(k)?.[2]).filter(Boolean), s.other].filter(Boolean).join(', ') || 'Servicio';
const svcCost = s => S.data.expenses.find(e => e.id === s.expId)?.amount ?? (s.cost || 0);
// Historial importado de otra app (1.58.0, car/hist.rows[{ d, km, l, a, full }]): cuenta en Carro, sus reportes y el
// Resumen del año, pero NO en Gastos (lo decidió el dueño: en esa época no anotaban lo demás en Futari).
const histDoc = () => S.data.car?.find(d => d.id === 'hist') || null;
const histSpends = () => (histDoc()?.rows || []).map((r, i) => ({ id: 'hist-' + i, hist: i, imported: true, date: r.d, amount: Number(r.a) || 0, cat: '⛽', createdAt: i, car: { k: 'gas', l: r.l || 0, km: r.km || 0, full: r.full !== false } }));
const carSpends = () => [...S.data.expenses.filter(e => e.type !== 'settle' && (e.car || e.cat === '⛽')), ...histSpends()];
const kindOf = e => e.car?.k || (e.cat === '⛽' ? 'gas' : 'otro');

/* ---------- Fechas ---------- */
const ymOf = k => k.slice(0, 7);
const addMonth = (m, n) => { const [y, mo] = m.split('-').map(Number), d = new Date(y, mo - 1 + n, 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; };
const dayIn = (m, day) => { const [y, mo] = m.split('-').map(Number), last = new Date(y, mo, 0).getDate(); return `${m}-${String(Math.min(Number(day) || 1, last)).padStart(2, '0')}`; };
const monthTxt = m => { const [y, mo] = m.split('-').map(Number); return new Date(y, mo - 1, 1).toLocaleDateString('es', { month: 'long', year: 'numeric' }); };
const addYears = (k, n) => { const d = parseDate(k); return dayKey(new Date(d.getFullYear() + n, d.getMonth(), d.getDate())); };
const daysTo = k => daysBetween(today(), parseDate(k));
const inDays = n => n === 0 ? 'hoy' : n === 1 ? 'mañana' : n === -1 ? 'ayer' : n < 0 ? `hace ${plural(-n, 'día', 'días')}` : `en ${plural(n, 'día', 'días')}`;
const dueTxt = n => `${n < 0 ? 'venció' : 'vence'} ${inDays(n)}`;

/* ---------- Rendimiento, kilometraje y costos (tanda 3, 1.57.0; los usa car-report.js) ---------- */
export const fuelings = () => carSpends().filter(e => kindOf(e) === 'gas' && e.date).sort((a, b) => a.date.localeCompare(b.date) || (a.createdAt || 0) - (b.createdAt || 0));
// Rendimiento de tanque lleno a tanque lleno: km entre dos llenas ÷ litros echados después de la primera (las parciales
// del medio cuentan). Si una del medio no tiene litros, ese tramo no se puede calcular y se salta.
export function efficiency() {
  const out = []; let prev = null, liters = 0, cost = 0, ok = true;
  for (const f of fuelings()) {
    const l = Number(f.car?.l) || 0, km = Number(f.car?.km) || 0, full = f.car?.full !== false;
    liters += l; cost += f.amount || 0; if (!l) ok = false;
    if (!full) continue;
    if (prev && km > prev.km && ok && liters > 0) { const d = km - prev.km; out.push({ id: f.id, date: f.date, kmpl: d / liters, km: d, l: liters, cost }); }
    prev = km ? { km } : null; liters = 0; cost = 0; ok = true;
  }
  return out;
}
// Más o menos cuándo toca tanquear: el promedio de días entre las últimas tanqueadas (hacen falta 3)
export function nextFuel() {
  const ds = [...new Set(fuelings().map(f => f.date))].slice(-7); if (ds.length < 3) return null;
  const gaps = ds.slice(1).map((d, i) => daysBetween(parseDate(ds[i]), parseDate(d))), avg = gaps.reduce((a, b) => a + b, 0) / gaps.length;
  if (!(avg >= 1)) return null;
  const d = parseDate(ds[ds.length - 1]); d.setDate(d.getDate() + Math.round(avg));
  return { date: dayKey(d), every: Math.round(avg) };
}
// Lecturas del tablero (tanqueadas, servicios y la ficha) y km recorridos entre dos fechas (null si no hay 2 lecturas)
const kmReadings = () => [...fuelings().filter(f => f.car?.km).map(f => [f.date, Number(f.car.km)]), ...services().filter(s => s.km).map(s => [s.date, Number(s.km)]),
  ...(carCfg()?.km ? [[carCfg().kmAt || todayKey(), Number(carCfg().km)]] : [])];
export function kmBetween(from, to) {
  const r = kmReadings().filter(([d]) => d >= from && d <= to).map(([, k]) => k); if (r.length < 2) return null;
  const d = Math.max(...r) - Math.min(...r); return d > 0 ? d : null;
}
// Tipo de cada gasto del carro para los reportes: gas | cuota | taller | anual (marchamo, RTV, seguro, licencia) | otro
export const repKind = e => { const k = kindOf(e); return ['gas', 'cuota', 'taller'].includes(k) ? k : DUES.some(d => d[0] === k) ? 'anual' : 'otro'; };
export { carSpends, services, carName };
export const loanInfo = () => { const L = loan(); return L?.cuota ? { ...L, next: loanNext() } : null; };

/* ---------- Mantenimiento ---------- */
const planOf = k => { const [, , , km, mo] = maintOf(k); return { km, mo, off: false, ...(carCfg()?.plan?.[k] || {}) }; };
// Cómo va cada cosa del plan: { level: due (ya toca) | soon (≤ 1000 km o ≤ 30 días) | ok | unknown (sin registro) }
function maintState(k) {
  const [, e, name] = maintOf(k), p = planOf(k); if (p.off) return null;
  const last = services().find(s => (s.items || []).includes(k)), nowKm = carCfg()?.km || 0;
  if (!last) return { k, e, name, p, last: null, level: 'unknown', txt: 'Sin registro: anoten cuándo fue la última vez' };
  const kmLeft = p.km && last.km && nowKm ? last.km + p.km - nowKm : null;
  const due = p.mo ? dayKey(addMonths(parseDate(last.date), p.mo)) : null, dLeft = due ? daysTo(due) : null;
  const isDue = (kmLeft !== null && kmLeft <= 0) || (dLeft !== null && dLeft <= 0);
  const level = isDue ? 'due' : (kmLeft !== null && kmLeft <= 1000) || (dLeft !== null && dLeft <= 30) ? 'soon' : 'ok';
  const when = [kmLeft !== null && (kmLeft > 0 ? `en ${kmTxt(kmLeft)}` : `pasó por ${kmTxt(-kmLeft)}`), due && (dLeft > 0 ? `el ${fmtShort(parseDate(due))}${parseDate(due).getFullYear() !== today().getFullYear() ? ' ' + parseDate(due).getFullYear() : ''}` : `desde el ${fmtShort(parseDate(due))}`)].filter(Boolean);
  // Si ya toca, solo se dice lo que se cumplió (los km pasados o la fecha)
  const why = [kmLeft !== null && kmLeft <= 0 && `pasó por ${kmTxt(-kmLeft)}`, dLeft !== null && dLeft <= 0 && `desde el ${fmtShort(parseDate(due))}`].filter(Boolean);
  const txt = isDue ? `Ya toca (${why.join(' · ')})` : when.length ? `Toca ${when.join(' o ')}` : 'Sin kilometraje para calcular';
  return { k, e, name, p, last, level, txt, kmLeft, due };
}
const maintList = () => MAINT.map(m => maintState(m[0])).filter(Boolean);

/* ---------- Préstamo ---------- */
// La cuota que sigue: el mes después de la última pagada. Null si no hay préstamo o ya se pagó todo.
export function loanNext() {
  const L = loan(); if (!L?.cuota || !L.total || (L.paid || 0) >= L.total) return null;
  const m = addMonth(L.lastPaid || addMonth(ymOf(todayKey()), -1), 1), left = L.total - (L.paid || 0);
  return { m, date: dayIn(m, L.day), n: (L.paid || 0) + 1, left, last: addMonth(m, left - 1) };
}

/* ---------- Calendario y avisos ---------- */
// Lo del carro en un día del calendario: vencimientos y la cuota del préstamo (cada mes que falta pagar)
export function carItemsFor(key) {
  const c = carCfg(), out = []; if (!c) return out;
  for (const [k, e, name] of DUES) if (c.due?.[k] === key) out.push({ kind: 'car', label: `${e} Vence: ${name}`, short: `Vence: ${name}` });
  const nx = loanNext(), m = ymOf(key);
  if (nx && m >= nx.m && m <= nx.last && key === dayIn(m, loan().day)) out.push({ kind: 'car', label: '🚗 Cuota del carro', short: 'Cuota del carro' });
  return out;
}
// Avisos (campana, «Hoy», puntito): solo al dueño del carro. Vencimientos desde 30 días antes; la cuota desde 3 días antes.
export function carAlerts() {
  const c = carCfg(), out = []; if (!c || !S.me || carOwner() !== uid()) return out;
  for (const [k, e, name] of DUES) {
    const d = c.due?.[k]; if (!d) continue;
    const n = daysTo(d); if (n > 30) continue;
    out.push({ key: 'car-' + k, e, text: `<b>${esc(name)}</b>: ${dueTxt(n)}${n > 1 ? ` (${esc(fmtShort(parseDate(d)))})` : ''}`, short: `${name} ${dueTxt(n)}`, run: () => go('s-car') });
  }
  const nx = loanNext();
  if (nx) { const n = daysTo(nx.date); if (n <= 3) out.push({ key: 'car-cuota', e: '🚗', text: `<b>Cuota del carro</b> ${n < 0 ? `atrasada: tocaba ${inDays(n)}` : `toca ${inDays(n)}`} · ${esc(fmtMoney(loan().cuota))}`, short: 'Cuota del carro', run: () => go('s-car') }); }
  // Mantenimiento que ya toca (si no hay una cita agendada para eso) y citas que pasaron sin anotar cómo fueron
  const booked = new Set(appts().filter(a => a.date >= todayKey()).flatMap(a => a.car.items || []));
  for (const m of maintList()) if (m.level === 'due' && !booked.has(m.k)) out.push({ key: 'car-m-' + m.k, e: m.e, text: `<b>${esc(m.name)}</b>: ${esc(m.txt.toLowerCase())}`, short: `Toca: ${m.name}`, run: () => carMaint(m.k) });
  // Rinde mucho menos de lo normal (≥ 15 % menos que el promedio de los 5 tramos anteriores): puede ser algo del carro
  const low = lowEff();
  if (low) out.push({ key: 'car-eff-' + low.last.id, e: '⛽', text: `El carro rindió <b>${effTxt(low.last.kmpl)}</b> en la última llena (lo normal: ${effTxt(low.normal)}). Toca para ver qué puede ser`, short: 'Rinde menos de lo normal', run: () => { go('s-car'); setTimeout(() => carTips(), 350); } });
  for (const a of appts().filter(a => a.date < todayKey())) out.push({ key: 'car-cita-' + a.id, e: '🔧', text: `Cita del taller del ${esc(fmtShort(parseDate(a.date)))}: anota cómo les fue`, short: 'Anotar la cita del taller', run: () => carService(null, null, a.id) });
  return out;
}

/* ---------- Pantalla ---------- */
const kmTxt = n => `${Math.round(n).toLocaleString('es')} km`;
const lTxt = n => `${(Math.round(n * 10) / 10).toLocaleString('es')} L`;
function render() {
  const c = carCfg();
  const top = backBar('Carro', 's-more', c ? `<button class="btn small" onclick="carFuel()">⛽ Tanqueada</button>` : '');
  if (!c) {
    paint('s-car', `${top}<div class="glass stack center"><div style="font-size:48px">🚗</div><h2>Su carro en Futari</h2>
      <p class="small muted" style="margin:0">Las tanqueadas, la cuota del préstamo y las fechas que no se pueden olvidar (marchamo, revisión técnica, seguro y licencia), con aviso antes de que venzan.</p>
      <button class="btn" onclick="carSetup()">Configurar el carro</button></div>`);
    return;
  }
  // La pareja ve una versión corta: sin montos, sin el detalle del préstamo ni el historial con costos
  paint('s-car', carMine() ? `${top}${fichaCard(c)}${monthCard()}${maintCard()}${loanCard()}${duesCard(c)}${fuelCard()}${historyCard()}
    <p class="tiny muted center" style="margin:4px 0 0">Lo que anoten aquí también sale en Gastos: por defecto ${payerTxt()} y no se divide.</p>`
    : `${top}${fichaCard(c)}${fuelCard()}${maintCard()}${duesCard(c)}${loanCard()}
    <p class="tiny muted center" style="margin:4px 0 0">${esc(nameOf(carOwner()))} lleva las cuentas del carro. Lo que anotes aquí también sale en Gastos.</p>`);
  loadPhotos($('s-car'));
}
function fichaCard(c) {
  const fuel = FUELS.find(f => f[0] === c.fuel)?.[1], seg = SEGMENTS.find(s => s[0] === c.seg);
  const bits = [c.plate && `Placa ${esc(c.plate)}`, c.color && esc(c.color), fuel, c.tank && `tanque de ${lTxt(c.tank)}`, seg && esc(seg[1])].filter(Boolean);
  const logo = c.logo ? `<img data-photo="${esc(c.logo)}" alt="" class="car-logo">` : `<span class="car-logo car-logo-e">🚗</span>`;
  return `<div class="glass stack" style="gap:6px"><div class="row" style="gap:12px;justify-content:flex-start">${logo}
      <div style="flex:1;min-width:0"><div class="row"><b style="font-size:17px">${esc(carName(c))}</b>${carMine() ? '<button class="link" onclick="carSetup()">Editar</button>' : ''}</div>
      ${bits.length ? `<p class="tiny muted" style="margin:2px 0 0">${bits.join(' · ')}</p>` : ''}</div></div>
    <div class="row small"><span>${c.km ? `<b class="num">${kmTxt(c.km)}</b> <span class="muted">· al ${esc(fmtShort(parseDate(c.kmAt || todayKey())))}</span>` : '<span class="muted">Sin kilometraje todavía</span>'}</span>
      <button class="link" onclick="carKm()">Actualizar km</button></div></div>`;
}
// Este mes: cuánto costó el carro (los reportes completos vienen en la próxima tanda)
function monthCard() {
  const m = ymOf(todayKey()), list = carSpends().filter(e => e.date?.startsWith(m));
  const sum = f => list.filter(f).reduce((s, e) => s + e.amount, 0), total = sum(() => true);
  const parts = [['⛽ Gasolina', sum(e => kindOf(e) === 'gas')], ['🏦 Cuota', sum(e => kindOf(e) === 'cuota')], ['🔧 Taller', sum(e => kindOf(e) === 'taller')], ['🧾 Lo demás', sum(e => !['gas', 'cuota', 'taller'].includes(kindOf(e)))]].filter(p => p[1] > 0);
  return `<div class="glass stack" style="gap:6px"><div class="row"><span class="label">📊 El carro este mes</span><b class="num">${fmtMoney(total)}</b></div>
    ${parts.length ? parts.map(([l, v]) => `<div class="row small"><span>${l}</span><span class="num">${fmtMoney(v)}</span></div>`).join('') : '<p class="small muted" style="margin:0">Nada anotado este mes.</p>'}
    <button class="btn ghost small" onclick="carReport()">📊 Ver reportes</button></div>`;
}
function loanCard() {
  const L = loan();
  // La pareja solo ve cuánto se paga y cuándo (no cuántas van ni cuánto falta)
  if (!carMine()) return L?.cuota && loanNext() ? `<div class="glass row small"><span>🏦 Cuota del préstamo</span><span><b class="num">${fmtMoney(L.cuota)}</b> <span class="muted">· el ${Number(L.day)} de cada mes</span></span></div>` : '';
  if (!L?.cuota) return `<div class="glass stack" style="gap:6px"><div class="row"><span class="label">🏦 Préstamo</span></div>
    <p class="small muted" style="margin:0">Si el carro tiene préstamo, anoten la cuota: Futari avisa antes del día de pago y cuenta cuántas faltan.</p>
    <button class="btn ghost small" onclick="carLoan()">Agregar el préstamo</button></div>`;
  const paid = L.paid || 0, pct = Math.min(100, Math.round(paid / L.total * 100)), nx = loanNext();
  let next = '';
  if (!nx) next = '<p class="small" style="margin:0">🎉 ¡Pagaron todas las cuotas! El carro es todo suyo.</p>';
  else {
    const n = daysTo(nx.date), thisM = ymOf(todayKey());
    next = `${nx.m > thisM ? `<p class="small" style="margin:0">✅ La de ${esc(monthTxt(thisM).split(' ')[0])} ya está pagada.</p>` : ''}
      <div class="row small"><span>Cuota ${nx.n} de ${L.total} · <b>${esc(fmtShort(parseDate(nx.date)))}</b> <span class="${n < 0 ? 'bad' : n <= 3 ? '' : 'muted'}">(${n < 0 ? 'atrasada, ' : ''}${inDays(n)})</span></span><b class="num">${fmtMoney(L.cuota)}</b></div>
      ${n <= 10 ? `<button class="btn${n <= 5 ? '' : ' ghost'}" onclick="carPay()">✅ Ya pagué la de ${esc(monthTxt(nx.m).split(' ')[0])}</button>` : ''}`; // antes no: que no se marque un mes por adelantado sin querer
  }
  return `<div class="glass stack" style="gap:8px"><div class="row"><span class="label">🏦 Préstamo${L.bank ? ' · ' + esc(L.bank) : ''}</span><button class="link" onclick="carLoan()">Editar</button></div>
    <div class="progress"><i style="width:${pct}%"></i></div>
    <p class="tiny muted" style="margin:0">${paid} de ${L.total} cuotas (${pct} %)${nx ? ` · faltan ${nx.left} · terminan en ${esc(monthTxt(nx.last))}` : ''}</p>
    ${L.saldo ? `<p class="tiny muted" style="margin:0">Saldo según el banco: ${fmtMoney(L.saldo)}${L.saldoAt ? ` (al ${esc(fmtShort(parseDate(L.saldoAt)))})` : ''}</p>` : ''}
    ${next}${L.ins ? '<p class="tiny muted" style="margin:0">La cuota ya trae el seguro.</p>' : ''}</div>`;
}
function duesCard(c) {
  const mine = carMine();
  const rows = DUES.map(([k, e, name, every]) => {
    const d = c.due?.[k], amt = Number(c.dueAmt?.[k]) || 0;
    if (!d) return mine ? `<li><span style="font-size:22px">${e}</span><div class="txt">${esc(name)}<span class="sub">Sin fecha</span></div><button class="chip" onclick="carDue('${k}')">Poner fecha</button></li>` : '';
    const n = daysTo(d), cls = n < 0 ? 'bad' : n <= 30 ? 'warn-txt' : 'muted';
    // «sin pagar» explícito cuando se acerca: el botón dice lo que hace («Registrar pago»), no parece un estado
    return `<li><span style="font-size:22px">${e}</span><div class="txt" ${mine ? `role="button" tabindex="0" style="cursor:pointer" onclick="carDue('${k}')"` : ''}>${esc(k === 'licencia' && !mine ? `Licencia de ${nameOf(carOwner())}` : name)}
      <span class="sub"><span class="${cls}">${esc(fmtShort(parseDate(d)))} ${parseDate(d).getFullYear()} · ${dueTxt(n)}${n <= 60 ? (every ? ' · sin pagar' : ' · sin renovar') : ''}</span>${mine && amt ? ` · ${fmtMoney(amt)}` : ''}</span></div>
      ${mine && n <= 60 ? `<button class="chip" onclick="carDuePaid('${k}')">${every ? 'Registrar pago' : 'Ya la renové'}</button>` : ''}</li>`;
  }).join('');
  if (!rows) return '';
  return `<div class="glass"><div class="row"><span class="label">📅 Fechas que no se pueden olvidar</span></div>
    <ul class="list">${rows}</ul>
    <p class="tiny muted" style="margin:6px 0 0">Salen en el calendario y avisan desde 30 días antes${carOwner() === uid() ? '' : ` a ${esc(nameOf(carOwner()))}`}.${mine ? ' Toca una para cambiar la fecha o el monto.' : ''}</p></div>`;
}
function fuelCard() {
  const list = carSpends().filter(e => kindOf(e) === 'gas').sort((a, b) => (b.date || '').localeCompare(a.date || '') || b.createdAt - a.createdAt);
  const row = e => { const l = e.car?.l, km = e.car?.km, d = parseDate(e.date);
    return `<li><span style="font-size:22px">⛽</span><div class="txt" role="button" tabindex="0" style="cursor:pointer" onclick="${e.imported ? `carHistEdit(${e.hist})` : `openExpense({id:'${e.id}'})`}">${esc(fmtShort(d))}${d.getFullYear() !== today().getFullYear() ? ' ' + d.getFullYear() : ''}${e.car?.full === false ? ' · no lleno' : ''}${e.imported ? ' <span class="pill tiny">importada</span>' : ''}
      <span class="sub">${[l && lTxt(l), l && `${fmtMoney(e.amount / l)}/L`, km && kmTxt(km), e.car?.st && esc(e.car.st)].filter(Boolean).join(' · ') || 'Sin litros ni km'}</span></div><b class="num">${fmtMoney(e.amount)}</b></li>`; };
  const nHist = histDoc()?.rows?.length || 0;
  // Rendimiento (últimos 3 tramos de tanque lleno a tanque lleno) y cuándo tocaría la próxima
  const eff = efficiency().slice(-3), kmpl = eff.length ? eff.reduce((s, x) => s + x.km, 0) / eff.reduce((s, x) => s + x.l, 0) : 0, nf = nextFuel();
  const facts = [kmpl && `Rinde <b>${effTxt(kmpl)}</b>`, nf && `próxima aprox. ${daysTo(nf.date) <= 0 ? '<b>ya</b>' : `el <b>${esc(fmtShort(parseDate(nf.date)))}</b>`} (cada ${plural(nf.every, 'día', 'días')})`].filter(Boolean);
  // La pareja: cuánto rinde y anotar; sin la lista con montos
  if (!carMine()) return `<div class="glass stack" style="gap:8px"><span class="label">⛽ Tanqueadas</span>${facts.length ? `<p class="small" style="margin:0">${facts.join(' · ')}</p>` : ''}
    <button class="btn ghost" onclick="carFuel()">⛽ Anotar tanqueada</button></div>`;
  return `<div class="glass"><div class="row"><span class="label">⛽ Tanqueadas</span>${list.length > 5 ? `<button class="link" onclick="carAllFuel()">${fuelAll ? 'Ver menos' : `Ver todas (${list.length})`}</button>` : ''}</div>
    ${facts.length ? `<p class="small" style="margin:6px 0 0">${facts.join(' · ')}</p>` : ''}
    <ul class="list">${list.length ? list.slice(0, fuelAll ? 999 : 5).map(row).join('') : '<li class="empty">Anoten la primera con «⛽ Tanqueada»</li>'}</ul>
    <button class="btn ghost" style="margin-top:8px" onclick="carFuel()">⛽ Anotar tanqueada</button>
    <p class="tiny muted center" style="margin:8px 0 0">${nHist ? `${plural(nHist, 'tanqueada importada', 'tanqueadas importadas')} de otra app (no salen en Gastos) · <button class="link tiny" onclick="carImport()">Importar más</button> · <button class="link tiny" onclick="carHistDrop()">Quitar lo importado</button>`
      : `¿Llevaban el historial en otra app? <button class="link tiny" onclick="carImport()">📥 Importar historial</button>`}</p></div>`;
}
// Mantenimiento: lo que toca primero arriba, y las citas al taller agendadas
const LEVEL = { due: 0, soon: 1, unknown: 2, ok: 3 };
function maintCard() {
  const list = maintList().sort((a, b) => LEVEL[a.level] - LEVEL[b.level]), cls = { due: 'bad', soon: 'warn-txt', unknown: 'muted', ok: 'muted' };
  const nowAppts = appts(), tk = todayKey();
  // La pareja: qué toca y las citas, solo para ver (sin anotar servicios ni cambiar el plan)
  if (!carMine()) return `<div class="glass"><span class="label">🔧 Mantenimiento</span>
    ${nowAppts.filter(a => a.date >= tk).length ? `<ul class="list">${nowAppts.filter(a => a.date >= tk).map(a => `<li><span style="font-size:22px">📅</span><div class="txt">${esc(fmtShort(parseDate(a.date)))}${a.time ? ' · ' + esc(a.time) : ''}${a.car.shop ? ' · ' + esc(a.car.shop) : ''}<span class="sub">${esc(svcNames(a.car))} · ${a.date === tk ? 'hoy' : inDays(daysTo(a.date))}</span></div></li>`).join('')}</ul>` : ''}
    <ul class="list">${list.filter(m => m.level !== 'unknown').map(m => `<li><span style="font-size:22px">${m.e}</span><div class="txt">${esc(m.name)}<span class="sub"><span class="${cls[m.level]}">${esc(m.txt)}</span></span></div></li>`).join('') || '<li class="empty">Todavía no hay mantenimientos anotados</li>'}</ul></div>`;
  const apptRow = a => a.date < tk
    ? `<li><span style="font-size:22px">🔧</span><div class="txt">${esc(fmtShort(parseDate(a.date)))}${a.car.shop ? ' · ' + esc(a.car.shop) : ''}<span class="sub">¿Cómo les fue? Anoten el servicio</span></div><button class="chip" onclick="carService(null, null, '${a.id}')">Anotar</button></li>`
    : `<li><span style="font-size:22px">📅</span><div class="txt" role="button" tabindex="0" style="cursor:pointer" onclick="openEvent(null,'${a.id}')">${esc(fmtShort(parseDate(a.date)))}${a.time ? ' · ' + esc(a.time) : ''}${a.car.shop ? ' · ' + esc(a.car.shop) : ''}
      <span class="sub">${esc(svcNames(a.car))} · ${a.date === tk ? 'hoy' : inDays(daysTo(a.date))}</span></div></li>`;
  return `<div class="glass"><div class="row"><span class="label">🔧 Mantenimiento</span><button class="link" onclick="carAppt()">📅 Agendar cita</button></div>
    ${nowAppts.length ? `<ul class="list">${nowAppts.map(apptRow).join('')}</ul>` : ''}
    <ul class="list">${list.slice(0, maintOpen ? 99 : 4).map(m => `<li><span style="font-size:22px">${m.e}</span><div class="txt" role="button" tabindex="0" style="cursor:pointer" onclick="carMaint('${m.k}')">${esc(m.name)}
      <span class="sub"><span class="${cls[m.level]}">${esc(m.txt)}</span>${m.last ? ` · última: ${esc(fmtShort(parseDate(m.last.date)))}${m.last.km ? ' · ' + kmTxt(m.last.km) : ''}` : ''}</span></div></li>`).join('')}</ul>
    ${list.length > 4 ? `<button class="link" style="margin-top:4px" onclick="carMaintAll()">${maintOpen ? 'Ver menos' : `Ver todo el plan (${list.length})`}</button>` : ''}
    <button class="btn ghost" style="margin-top:8px" onclick="carService()">🔧 Anotar un servicio</button>
    <p class="tiny muted" style="margin:6px 0 0">Lo que toque sale según el último kilometraje anotado y la fecha. Los intervalos son los típicos: revísenlos con el manual del carro (toquen cada uno).</p></div>`;
}
let maintOpen = false;
function carMaintAll() { maintOpen = !maintOpen; render(); }
// Historial del taller (los servicios anotados)
let histOpen = false;
function historyCard() {
  const list = services(); if (!list.length) return '';
  return `<div class="glass"><div class="row"><span class="label">📋 Historial del taller</span>${list.length > 5 ? `<button class="link" onclick="carHistAll()">${histOpen ? 'Ver menos' : `Ver todo (${list.length})`}</button>` : ''}</div>
    <ul class="list">${list.slice(0, histOpen ? 999 : 5).map(s => `<li><span style="font-size:22px">🔧</span><div class="txt" role="button" tabindex="0" style="cursor:pointer" onclick="carService('${s.id}')">${esc(svcNames(s))}
      <span class="sub">${esc(fmtShort(parseDate(s.date)))} ${parseDate(s.date).getFullYear()}${s.km ? ' · ' + kmTxt(s.km) : ''}${s.shop ? ' · ' + esc(s.shop) : ''}${s.note ? ' · ' + esc(s.note) : ''}</span></div>
      ${svcCost(s) ? `<b class="num">${fmtMoney(svcCost(s))}</b>` : ''}</li>`).join('')}</ul></div>`;
}
function carHistAll() { histOpen = !histOpen; render(); }

// Todas las tanqueadas: en Gastos, filtradas por la categoría
let fuelAll = false;
function carAllFuel() { fuelAll = !fuelAll; render(); }

/* ---------- Importar historial de otra app (1.58.0) ----------
   Se pega texto, una tanqueada por línea: «AAAA-MM-DD; km; litros; monto; lleno|parcial» (separador ; , o tabulador;
   decimales con coma o punto). Vista previa con avisos antes de guardar; lo guarda la sesión de quien importa en
   car/hist (un solo documento: «Quitar lo importado» lo borra todo de una vez, con Deshacer). No va a Gastos. */
// Litros: nunca llegan a mil, así que la coma o el punto siempre es decimal («35,263» o «35.263» = 35,263 L).
// (parseAmount de Gastos lee «35.263» como treinta y cinco mil: sirve para montos, no para litros.)
const litersOf = s => { const v = Number(String(s ?? '').trim().replace(/[^\d.,]/g, '').replace(',', '.')); return v > 0 && v < 1000 ? Math.round(v * 1000) / 1000 : 0; };
const validDay = d => /^\d{4}-\d{2}-\d{2}$/.test(d) && dayKey(parseDate(d)) === d;
const IMP_NUM = s => { s = String(s || '').trim().replace(/[^\d.,-]/g, ''); if (!s) return 0; if (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(s)) s = s.replace(/\./g, '').replace(',', '.'); else s = s.replace(',', '.'); return Number(s) || 0; };
function parseImport(txt) {
  return String(txt || '').split(/\r?\n/).map(l => l.trim()).filter(Boolean).map((line, i) => {
    const p = line.split(/\s*[;\t]\s*|\s*\|\s*/).filter(x => x !== '');
    const d = (p[0] || '').replace(/\//g, '-'), km = Math.round(IMP_NUM(p[1])), l = litersOf(p[2]), a = Math.round(IMP_NUM(p[3]) * 100) / 100;
    const full = !/^(parcial|no|p)$/i.test((p[4] || 'lleno').trim()), errs = [];
    if (!validDay(d)) errs.push('fecha');
    if (!(a > 0)) errs.push('monto');
    return { n: i + 1, line, d, km, l, a, full, errs };
  });
}
let impRows = [];
function carImport() {
  if (notMine('carImport')) return;
  if (!carCfg()) return carSetup();
  impRows = [];
  openSheet(`<div class="stack"><h2>📥 Importar historial</h2>
    <p class="small muted" style="margin:0">Una tanqueada por línea: <b>fecha; km; litros; monto; lleno o parcial</b>. Ejemplo:<br><code>2025-05-05; 297; 33,923; 22796,26; lleno</code></p>
    <textarea id="impTxt" rows="7" placeholder="Pega aquí el historial" style="font-family:ui-monospace,monospace;font-size:13px"></textarea>
    <button class="btn ghost" onclick="carImportCheck()">Revisar</button>
    <div id="impOut"></div>
    <p class="tiny muted" style="margin:0">Lo importado sale en Carro, sus reportes y el Resumen del año, pero no en Gastos. Se puede quitar todo de una vez.</p></div>`);
}
function carImportCheck() {
  const rows = parseImport($('impTxt').value), have = carSpends().filter(e => kindOf(e) === 'gas');
  if (!rows.length) { $('impOut').innerHTML = ''; return toast('Pega el historial primero'); }
  // Avisos: repetidas (ya están en Futari), km que bajan, sin litros o sin km (el rendimiento no se puede calcular ahí)
  const sorted = [...rows].sort((a, b) => a.d.localeCompare(b.d) || a.km - b.km);
  sorted.forEach((r, i) => { r.warn = [];
    if (have.some(e => e.date === r.d && Math.abs(e.amount - r.a) < 1)) r.warn.push('ya está en Futari');
    const prev = sorted.slice(0, i).reverse().find(x => x.km); if (r.km && prev && r.km < prev.km) r.warn.push('el km baja');
    if (!r.l || !r.km) r.warn.push(!r.l ? 'sin litros' : 'sin km'); });
  impRows = sorted;
  const ok = sorted.filter(r => !r.errs.length), skip = ok.filter(r => r.warn.includes('ya está en Futari')), total = ok.reduce((s, r) => s + r.a, 0);
  $('impOut').innerHTML = `<p class="small" style="margin:0"><b>${plural(ok.length, 'tanqueada', 'tanqueadas')}</b> · ${fmtMoney(total)}${ok.length ? ` · del ${esc(fmtShort(parseDate(ok[0].d)))} ${ok[0].d.slice(0, 4)} al ${esc(fmtShort(parseDate(ok[ok.length - 1].d)))} ${ok[ok.length - 1].d.slice(0, 4)}` : ''}${sorted.length - ok.length ? ` · <span class="bad">${sorted.length - ok.length} con error (no se importan)</span>` : ''}${skip.length ? ` · ${skip.length} repetidas (se saltan)` : ''}</p>
    <div style="max-height:46vh;overflow:auto;margin-top:6px"><table class="imp-table"><thead><tr><th>Fecha</th><th>Km</th><th>Litros</th><th>Monto</th><th>Lleno</th><th></th></tr></thead><tbody>
    ${sorted.map((r, i) => `<tr class="${r.errs.length ? 'bad' : ''}"><td>${r.errs.length ? `⚠️ línea ${r.n}: ${esc(r.errs.join(', '))}` : esc(r.d)}${r.warn.length && !r.errs.length ? `<br><small class="warn-txt">${esc(r.warn.join(', '))}</small>` : ''}</td>
      <td class="num">${r.km ? r.km.toLocaleString('es') : '—'}</td><td class="num">${r.l ? r.l.toLocaleString('es') : '—'}</td><td class="num">${fmtMoney(r.a)}</td>
      <td><input type="checkbox" ${r.full ? 'checked' : ''} aria-label="Tanque lleno" onchange="carImpFull(${i}, this.checked)"></td><td><button class="del" aria-label="Quitar fila" onclick="carImpDrop(${i})">✕</button></td></tr>`).join('')}</tbody></table></div>
    <p class="tiny muted" style="margin:6px 0 0">Si algo está mal, corrígelo en el texto y toca «Revisar» otra vez. «Lleno» importa para el rendimiento: las parciales se suman a la siguiente llena.</p>
    ${ok.length - skip.length ? `<button class="btn" style="margin-top:8px" onclick="carImportSave()">Importar ${plural(ok.length - skip.length, 'tanqueada', 'tanqueadas')}</button>` : ''}`;
}
function carImpFull(i, v) { if (impRows[i]) impRows[i].full = v; }
function carImpDrop(i) { const r = impRows[i]; if (!r) return; const t = $('impTxt'); t.value = t.value.split(/\r?\n/).filter(l => l.trim() !== r.line).join('\n'); carImportCheck(); }
function carImportSave() {
  const add = impRows.filter(r => !r.errs.length && !r.warn.includes('ya está en Futari')).map(r => ({ d: r.d, km: r.km || 0, l: r.l || 0, a: r.a, full: r.full }));
  if (!add.length) return warn('Nada que importar', 'carImportSave');
  const old = histDoc(), rows = [...(old?.rows || []), ...add].sort((a, b) => a.d.localeCompare(b.d) || a.km - b.km);
  write(setDoc(ref('car', 'hist'), { rows, n: rows.length, at: Date.now(), by: uid() }));
  const maxKm = Math.max(...add.map(r => r.km)), last = add.filter(r => r.km === maxKm).pop();
  if (maxKm > (carCfg()?.km || 0)) write(setDoc(ref('car', 'cfg'), { km: maxKm, kmAt: last.d }, { merge: true }));
  closeSheet(); impRows = []; celebrate();
  toast(`📥 ${plural(add.length, 'tanqueada importada', 'tanqueadas importadas')}`);
}
// Quitar todo lo importado (con Deshacer)
function carHistDrop() {
  const old = histDoc(); if (!old) return;
  const { id, ...data } = old;
  write(deleteDoc(ref('car', 'hist')));
  undoBar(`Se quitaron ${plural(old.rows?.length || 0, 'tanqueada importada', 'tanqueadas importadas')}`, () => write(setDoc(ref('car', 'hist'), data)), { ms: 8000 });
}
// Editar o quitar una importada
function carHistEdit(i) {
  if (notMine('carHistEdit')) return;
  const r = histDoc()?.rows?.[i]; if (!r) return warn('Importada no encontrada', 'carHistEdit');
  openSheet(`<div class="stack"><h2>⛽ Tanqueada importada</h2>
    <div class="grid2"><div><label class="f" for="hiD">Fecha</label><input type="date" id="hiD" value="${esc(r.d)}"></div>
      <div><label class="f" for="hiA">Monto</label><input id="hiA" inputmode="decimal" value="${esc(r.a)}"></div>
      <div><label class="f" for="hiL">Litros</label><input id="hiL" inputmode="decimal" value="${esc(r.l || '')}"></div>
      <div><label class="f" for="hiK">Km</label><input id="hiK" inputmode="numeric" value="${esc(r.km || '')}"></div></div>
    <label class="check"><input type="checkbox" id="hiF" ${r.full !== false ? 'checked' : ''}> Llené el tanque</label>
    <button class="btn" onclick="carHistSave(${i})">Guardar</button>
    <button class="btn ghost danger" onclick="carHistSave(${i}, true)">${icon('trash')} Quitar esta</button></div>`);
}
function carHistSave(i, del) {
  const old = histDoc(); if (!old?.rows?.[i]) return warn('Importada no encontrada', 'carHistSave');
  const rows = [...old.rows];
  if (del === true) rows.splice(i, 1);
  else { const a = parseAmount($('hiA').value); if (!(a > 0) || !validDay($('hiD').value)) return toast('Revisa la fecha y el monto');
    rows[i] = { d: $('hiD').value, a: Math.round(a * 100) / 100, l: litersOf($('hiL').value), km: Math.round(parseAmount($('hiK').value) || 0), full: $('hiF').checked };
    rows.sort((a, b) => a.d.localeCompare(b.d) || a.km - b.km); }
  write(setDoc(ref('car', 'hist'), { ...(({ id, ...d }) => d)(old), rows, n: rows.length }));
  closeSheet();
  if (del === true) undoBar('Se quitó la tanqueada importada', () => write(setDoc(ref('car', 'hist'), (({ id, ...d }) => d)(old)))); else toast('Cambios guardados');
}

/* ---------- Ficha ---------- */
function carSetup() {
  if (notMine('carSetup')) return;
  const c = carCfg() || {}, p = partnerUid(), owner = carOwner();
  openSheet(`<div class="stack"><h2>🚗 El carro</h2>
    <div class="grid2"><input id="carBrand" maxlength="30" placeholder="Marca (ej. Toyota)" aria-label="Marca" value="${esc(c.brand || '')}">
      <input id="carModel" maxlength="30" placeholder="Modelo (ej. Yaris)" aria-label="Modelo" value="${esc(c.model || '')}">
      <input id="carYear" inputmode="numeric" maxlength="4" placeholder="Año" aria-label="Año" value="${esc(c.year || '')}">
      <input id="carPlate" maxlength="10" placeholder="Placa" aria-label="Placa" value="${esc(c.plate || '')}">
      <input id="carColor" maxlength="20" placeholder="Color" aria-label="Color" value="${esc(c.color || '')}">
      <select id="carFuelT" aria-label="Combustible"><option value="">Combustible…</option>${FUELS.map(([k, l]) => `<option value="${k}" ${c.fuel === k ? 'selected' : ''}>${l}</option>`).join('')}</select>
      <input id="carTank" inputmode="decimal" placeholder="Tanque (litros)" aria-label="Litros del tanque" value="${esc(c.tank || '')}">
      <input id="carKmIn" inputmode="numeric" placeholder="Kilometraje actual" aria-label="Kilometraje actual" value="${esc(c.km || '')}"></div>
    <div class="row" style="gap:12px;justify-content:flex-start">${c.logo ? `<img data-photo="${esc(c.logo)}" alt="" class="car-logo">` : '<span class="car-logo car-logo-e">🚗</span>'}
      <label class="btn ghost small" style="cursor:pointer">📷 ${c.logo ? 'Cambiar' : 'Poner'} logo o foto<input type="file" accept="image/*" hidden onchange="carPickLogo(this)"></label>
      ${c.logo ? '<button class="link" onclick="carDropLogo()">Quitar</button>' : ''}</div>
    <span class="label">Para comparar el rendimiento</span>
    <div><label class="f" for="carSeg">Tipo de carro</label><select id="carSeg"><option value="">Elegir…</option>${SEGMENTS.map(([k, l]) => `<option value="${k}" ${c.seg === k ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></div>
    <div class="grid2"><div><label class="f" for="carUnit">Mostrar el rendimiento en</label><select id="carUnit"><option value="kml">km por litro</option><option value="kmgal" ${c.unit === 'kmgal' ? 'selected' : ''}>km por galón</option></select></div>
      <div><label class="f" for="carOff">Consumo oficial (${effUnit()})</label><input id="carOff" inputmode="decimal" placeholder="del manual" value="${c.official ? String(Math.round(effVal(c.official) * 10) / 10).replace('.', ',') : ''}"></div></div>
    <p class="tiny muted" style="margin:-4px 0 0">El consumo oficial sale en el manual o la ficha técnica (uso combinado). Si no lo tienen, se compara solo con el rango aproximado del tipo de carro.</p>
    <div><label class="f" for="carOwnerIn">¿Quién paga el carro?</label><select id="carOwnerIn"><option value="${uid()}">Yo</option>${p ? `<option value="${p}" ${owner === p ? 'selected' : ''}>${esc(nameOf(p))}</option>` : ''}</select>
      <p class="tiny muted" style="margin:4px 0 0">Sale como quien pagó en cada gasto del carro (se puede cambiar en cada uno), le llegan los avisos y es quien ve las cuentas completas del carro.</p></div>
    <button class="btn" onclick="saveCarSetup()">Guardar</button></div>`);
  loadPhotos($('sheet'));
}
// Logo o foto del carro: la suben ellos (no se publica nada de la marca en el código). photos/car-logo-<ms>, cfg.logo
async function carPickLogo(input) {
  const f = input.files[0]; input.value = ''; if (!f) return;
  try {
    const data = await compressImage(f, 360), id = `car-logo-${Date.now()}`, old = carCfg()?.logo;
    const batch = writeBatch(db);
    batch.set(ref('photos', id), { data });
    if (old) batch.delete(ref('photos', old));
    batch.set(ref('car', 'cfg'), { logo: id }, { merge: true });
    cachePhoto(id, data); write(batch.commit());
    closeSheet(); toast('Listo, ya tiene su foto 🚗');
  } catch (e) { photoError(e); }
}
function carDropLogo() {
  const old = carCfg()?.logo; if (!old) return;
  const batch = writeBatch(db); batch.delete(ref('photos', old)); batch.set(ref('car', 'cfg'), { logo: null }, { merge: true });
  write(batch.commit()); closeSheet(); toast('Foto quitada');
}
function saveCarSetup() {
  const v = id => $(id).value.trim(), km = Math.round(parseAmount(v('carKmIn')) || 0), old = carCfg();
  const data = { brand: v('carBrand'), model: v('carModel'), year: v('carYear'), plate: v('carPlate').toUpperCase(), color: v('carColor'),
    fuel: $('carFuelT').value, tank: litersOf(v('carTank')), owner: $('carOwnerIn').value, ...(km && km !== old?.km ? { km, kmAt: todayKey() } : {}),
    seg: $('carSeg').value, unit: $('carUnit').value };
  // Consumo oficial: se escribe en la unidad que se ve en la hoja y se guarda en km/L
  const off = Number(v('carOff').replace(',', '.')) || 0;
  data.official = off > 0 ? Math.round((effUnit() === 'km/gal' ? off / GAL : off) * 100) / 100 : 0;
  if (!data.brand && !data.model && !data.plate) return toast('Pon al menos la marca, el modelo o la placa');
  // Primera vez: el marchamo vence el 31 de diciembre (se puede cambiar)
  write(setDoc(ref('car', 'cfg'), old ? data : { ...data, due: { marchamo: `${today().getFullYear()}-12-31` }, by: uid(), at: Date.now() }, { merge: true }));
  closeSheet(); toast(old ? 'Cambios guardados' : '🚗 ¡Listo! Revisen las fechas de abajo');
}
function carKm() {
  const c = carCfg(); if (!c) return warn('Sin ficha del carro', 'carKm');
  openSheet(`<div class="stack"><h2>Kilometraje</h2><input id="carKmNow" inputmode="numeric" placeholder="Lo que dice el tablero" aria-label="Kilometraje" value="${esc(c.km || '')}">
    <button class="btn" onclick="saveCarKm()">Guardar</button></div>`);
  setTimeout(() => $('carKmNow')?.select(), 200);
}
function saveCarKm() {
  const km = Math.round(parseAmount($('carKmNow').value) || 0);
  if (!(km > 0)) return toast('Escribe el kilometraje');
  write(setDoc(ref('car', 'cfg'), { km, kmAt: todayKey() }, { merge: true })); closeSheet(); toast('Kilometraje al día');
}

/* ---------- Tanqueada ---------- */
// Monto, litros y precio por litro: con dos se calcula el tercero (el que no se tocó de último). El precio arranca con
// el de la última tanqueada (cfg.ppl), así lo normal es escribir solo el monto y salen los litros.
let fuOrder = [];
const lastPpl = () => { const c = carCfg(); if (c?.ppl) return c.ppl; const f = [...fuelings()].reverse().find(x => Number(x.car?.l) > 0); return f ? Math.round(f.amount / f.car.l * 100) / 100 : 0; };
const stations = () => [...new Set([...fuelings()].reverse().map(f => f.car?.st).filter(Boolean))].slice(0, 15);
function fuCalc(k) {
  fuOrder = [k, ...fuOrder.filter(x => x !== k)];
  const v = { a: parseAmount($('fuAmt').value) || 0, l: litersOf($('fuL').value), p: parseAmount($('fuP').value) || 0 };
  const missing = ['a', 'l', 'p'].find(x => !fuOrder.slice(0, 2).includes(x));
  const [x, y] = ['a', 'l', 'p'].filter(z => z !== missing);
  if (!(v[x] > 0 && v[y] > 0)) return;
  const out = missing === 'a' ? v.l * v.p : missing === 'l' ? v.a / v.p : v.a / v.l;
  const id = { a: 'fuAmt', l: 'fuL', p: 'fuP' }[missing], el = $(id);
  el.value = missing === 'l' ? (Math.round(out * 1000) / 1000).toLocaleString('es', { maximumFractionDigits: 3, useGrouping: false }) : (Math.round(out * 100) / 100).toLocaleString('es', { maximumFractionDigits: 2, useGrouping: false });
  el.classList.add('calc'); ['fuAmt', 'fuL', 'fuP'].filter(z => z !== id).forEach(z => $(z).classList.remove('calc'));
}
function carFuel() {
  const c = carCfg(); if (!c) return carSetup();
  const p = partnerUid(), owner = carOwner(), ppl = lastPpl();
  fuOrder = ppl ? ['p'] : [];
  openSheet(`<div class="stack"><h2>⛽ Tanqueada</h2>
    <input id="fuAmt" inputmode="decimal" placeholder="Monto" aria-label="Monto" style="font-size:22px;font-weight:700" oninput="fuCalc('a')">
    <div class="grid2"><div><label class="f" for="fuP">Precio por litro</label><input id="fuP" inputmode="decimal" placeholder="ej. 777" value="${ppl ? String(ppl).replace('.', ',') : ''}" oninput="fuCalc('p')"></div>
      <div><label class="f" for="fuL">Litros</label><input id="fuL" inputmode="decimal" placeholder="se calcula" oninput="fuCalc('l')"></div></div>
    <p class="tiny muted" style="margin:-4px 0 0">Con dos de los tres (monto, precio o litros) se calcula el otro.${ppl ? ' El precio es el de la última vez: cámbialo si subió o bajó.' : ''}</p>
    <div class="grid2"><input id="fuKm" inputmode="numeric" placeholder="${c.km ? `Km (último ${kmTxt(c.km)})` : 'Km del tablero'}" aria-label="Kilometraje">
      <input id="fuSt" maxlength="30" list="fuSts" placeholder="Gasolinera (opcional)" aria-label="Gasolinera"><datalist id="fuSts">${stations().map(s => `<option value="${esc(s)}">`).join('')}</datalist></div>
    <label class="check"><input type="checkbox" id="fuFull" checked> Llené el tanque</label>
    <div class="grid2"><div><label class="f" for="fuPaid">Pagó</label><select id="fuPaid"><option value="${uid()}" ${owner === uid() ? 'selected' : ''}>Yo</option>${p ? `<option value="${p}" ${owner === p ? 'selected' : ''}>${esc(nameOf(p))}</option>` : ''}</select></div>
      <div><label class="f" for="fuSplit">Se divide</label><select id="fuSplit"><option value="none">No (solo de quien pagó)</option><option value="half">A medias</option><option value="full">El otro debe todo</option></select></div></div>
    <div><label class="f" for="fuDate">Fecha</label><input type="date" id="fuDate" value="${todayKey()}"></div>
    <p class="tiny muted" style="margin:0">Con los litros, el kilometraje y «Llené el tanque», Futari calcula cuánto rinde el carro.</p>
    <button class="btn" onclick="saveCarFuel()">Anotar</button></div>`);
  setTimeout(() => $('fuAmt')?.focus(), 250);
}
function saveCarFuel() {
  const amount = Math.round(parseAmount($('fuAmt').value) * 100) / 100, l = litersOf($('fuL').value), km = Math.round(parseAmount($('fuKm').value) || 0);
  if ($('fuL').value.trim() && !l) return toast('Revisa los litros');
  if (!(amount > 0)) return toast('Escribe el monto');
  const c = carCfg(), r = newRef('expenses'), date = $('fuDate').value || todayKey(), st = $('fuSt').value.trim(), ppl = l > 0 ? Math.round(amount / l * 100) / 100 : 0;
  const car = { k: 'gas', full: $('fuFull').checked, ...(l > 0 ? { l, p: ppl } : {}), ...(km > 0 ? { km } : {}), ...(st ? { st } : {}) };
  write(setDoc(r, { desc: st ? `Gasolina · ${st}` : 'Gasolina', amount, paidBy: $('fuPaid').value, split: $('fuSplit').value, cat: '⛽', date, tripId: null, createdAt: Date.now(), by: uid(), car }));
  const prevKm = c?.km, prevAt = c?.kmAt;
  // El km de la ficha y el último precio por litro (para la próxima)
  write(setDoc(ref('car', 'cfg'), { ...(km > (c?.km || 0) ? { km, kmAt: date } : {}), ...(ppl ? { ppl } : {}) }, { merge: true }));
  markActive(); closeSheet();
  undoBar(`⛽ Anotado ${fmtMoney(amount)}${l > 0 ? ` · ${lTxt(l)}` : ''}`, () => {
    write(deleteDoc(r));
    if (km > (prevKm || 0)) write(setDoc(ref('car', 'cfg'), { km: prevKm || 0, kmAt: prevAt || null }, { merge: true }));
  }, { undoneMsg: 'Listo, no se anotó' });
  // Si esta llena cerró un tramo que rindió mucho menos de lo normal, de una vez las recomendaciones
  setTimeout(() => { const e = efficiency(), last = e[e.length - 1]; if (last?.id === r.id && lowEff(e)) carTips(); }, 900);
}

/* ---------- Recomendaciones cuando una llena rinde mucho menos ---------- */
// ¿La última llena rindió ≥ 15 % menos que el promedio de las 5 anteriores? (hacen falta 4 tramos)
function lowEff(eff = efficiency()) {
  if (eff.length < 4) return null;
  const last = eff[eff.length - 1], prev = eff.slice(-6, -1), normal = prev.reduce((s, x) => s + x.km, 0) / prev.reduce((s, x) => s + x.l, 0);
  return last.kmpl < normal * 0.85 ? { last, normal, drop: 1 - last.kmpl / normal } : null;
}
function carTips() {
  const eff = efficiency(), low = lowEff(eff), last = eff[eff.length - 1];
  if (!last) return toast('Todavía no hay cómo calcular el rendimiento');
  const normal = low?.normal || (eff.length > 1 ? eff.slice(0, -1).reduce((s, x) => s + x.km, 0) / eff.slice(0, -1).reduce((s, x) => s + x.l, 0) : last.kmpl);
  const ratio = last.kmpl / normal, tips = [];
  // 1. Que no sea un dato mal anotado (lo más común cuando el cambio es enorme)
  if (ratio < 0.6 || ratio > 1.5) tips.push(['✏️', 'Revisen los datos', 'Un cambio tan grande casi siempre es un km o unos litros mal anotados, o que la tanqueada anterior no fue con el tanque lleno. Revísenlas en la lista.']);
  // 2. Lo que el plan dice que está pendiente y sube el consumo
  const pend = maintList().filter(m => ['aire', 'aceite', 'alineamiento', 'rotacion', 'frenos'].includes(m.k) && m.level === 'due');
  if (pend.length) tips.push(['🔧', 'Hay mantenimiento pendiente', `${pend.map(m => m.name).join(', ')}: un filtro de aire sucio, el aceite vencido, las llantas desalineadas o un freno que roza hacen que gaste más.`]);
  tips.push(['🛞', 'Presión de las llantas', 'Llantas bajas son la causa más común. Revísenlas en frío con la presión que dice la calcomanía de la puerta del chofer.']);
  tips.push(['🚦', 'Presas y viajes cortos', 'Mucho tráfico o muchos viajes cortos (el motor no llega a calentar) suben el consumo aunque el carro esté bien.']);
  tips.push(['❄️', 'Aire acondicionado y peso', 'El aire al máximo, ventanas abiertas en carretera, un rack o peso extra en la cajuela también se notan.']);
  tips.push(['🦶', 'Forma de manejar', 'Arrancar y frenar fuerte o ir a más de 100 km/h gasta bastante más. Ir parejo y anticipar los altos ayuda.']);
  tips.push(['🩺', 'Si se repite', 'Si 2 o 3 llenas seguidas rinden poco sin razón, conviene que lo revise el taller (bujías, sensores, inyectores o frenos pegados).']);
  openSheet(`<div class="stack"><h2>⛽ ¿Por qué rindió menos?</h2>
    <p class="small" style="margin:0">La última llena rindió <b>${effTxt(last.kmpl)}</b>${normal ? `; lo normal en este carro es ${effTxt(normal)}` : ''}${ratio < 1 ? ` (${Math.round((1 - ratio) * 100)} % menos)` : ''}. Lo más probable:</p>
    <ul class="list">${tips.map(([e, t, d]) => `<li><span style="font-size:22px">${e}</span><div class="txt">${esc(t)}<span class="sub">${esc(d)}</span></div></li>`).join('')}</ul>
    <p class="tiny muted" style="margin:0">Son ideas generales, no un diagnóstico: el taller es quien puede confirmar si algo anda mal.</p>
    <button class="btn ghost" onclick="closeSheet()">Entendido</button></div>`);
}

/* ---------- Préstamo ---------- */
function carLoan() {
  if (notMine('carLoan')) return;
  const L = loan() || {}, nx = loanNext(), thisM = ymOf(todayKey()), paidNow = !!L.cuota && (!nx || nx.m > thisM);
  openSheet(`<div class="stack"><h2>🏦 Préstamo del carro</h2>
    <div class="grid2"><div><label class="f" for="lnCuota">Cuota mensual</label><input id="lnCuota" inputmode="decimal" value="${esc(L.cuota || '')}"></div>
      <div><label class="f" for="lnDay">Día de pago</label><input id="lnDay" inputmode="numeric" maxlength="2" placeholder="1 a 31" value="${esc(L.day || '')}"></div>
      <div><label class="f" for="lnTotal">Cuotas en total</label><input id="lnTotal" inputmode="numeric" placeholder="ej. 72" value="${esc(L.total || '')}"></div>
      <div><label class="f" for="lnPaid">Cuotas ya pagadas</label><input id="lnPaid" inputmode="numeric" placeholder="ej. 20" value="${esc(L.paid ?? '')}"></div></div>
    <label class="check"><input type="checkbox" id="lnThis" ${paidNow ? 'checked' : ''}> La de ${esc(monthTxt(thisM).split(' ')[0])} ya está pagada (y contada arriba)</label>
    <input id="lnBank" maxlength="30" placeholder="Banco (opcional)" aria-label="Banco" value="${esc(L.bank || '')}">
    <input id="lnSaldo" inputmode="decimal" placeholder="Saldo que dice el banco (opcional)" aria-label="Saldo" value="${esc(L.saldo || '')}">
    <label class="check"><input type="checkbox" id="lnIns" ${L.ins ? 'checked' : ''}> La cuota ya trae el seguro</label>
    <p class="tiny muted" style="margin:0">Futari no calcula intereses: el saldo exacto siempre es el del estado de cuenta.</p>
    <button class="btn" onclick="saveCarLoan()">Guardar</button>
    ${L.cuota ? '<button class="link" onclick="delCarLoan()">Quitar el préstamo</button>' : ''}</div>`);
}
function saveCarLoan() {
  const n = id => parseAmount($(id).value) || 0;
  const cuota = Math.round(n('lnCuota') * 100) / 100, day = Math.round(n('lnDay')), total = Math.round(n('lnTotal')), paid = Math.round(n('lnPaid'));
  if (!(cuota > 0)) return toast('Escribe la cuota');
  if (!(day >= 1 && day <= 31)) return toast('El día de pago va del 1 al 31');
  if (!(total > 0) || paid > total) return toast('Revisa las cuotas: pagadas no puede ser más que el total');
  const thisM = ymOf(todayKey()), saldo = n('lnSaldo'), old = loan();
  write(setDoc(ref('car', 'loan'), { cuota, day, total, paid, lastPaid: $('lnThis').checked ? thisM : addMonth(thisM, -1), bank: $('lnBank').value.trim(), ins: $('lnIns').checked,
    saldo: saldo || 0, ...(saldo && saldo !== old?.saldo ? { saldoAt: todayKey() } : {}), by: old?.by || uid(), at: Date.now() }, { merge: true }));
  closeSheet(); toast('Préstamo guardado');
}
function delCarLoan() {
  const old = loan(); if (!old) return;
  const { id, ...data } = old;
  write(deleteDoc(ref('car', 'loan'))); closeSheet();
  undoBar('Se quitó el préstamo', () => write(setDoc(ref('car', 'loan'), data)));
}
// «Ya la pagué»: anota el gasto en Gastos y cuenta la cuota (con Deshacer)
function carPay() {
  if (notMine('carPay')) return;
  const L = loan(), nx = loanNext(); if (!L || !nx) return warn('Sin cuota pendiente', 'carPay');
  const r = newRef('expenses'), before = { paid: L.paid || 0, lastPaid: L.lastPaid || null };
  write(setDoc(r, { desc: `Cuota del carro (${nx.n} de ${L.total})`, amount: L.cuota, paidBy: carOwner(), split: 'none', cat: '🚗', date: todayKey(), tripId: null,
    createdAt: Date.now(), by: uid(), car: { k: 'cuota', n: nx.n, m: nx.m } }));
  write(updateDoc(ref('car', 'loan'), { paid: nx.n, lastPaid: nx.m }));
  markActive();
  if (nx.n >= L.total) { celebrate(); toast('🎉 ¡Última cuota! El carro es todo suyo'); }
  undoBar(`✅ Cuota ${nx.n} de ${L.total} pagada · ${fmtMoney(L.cuota)}`, () => { write(deleteDoc(r)); write(updateDoc(ref('car', 'loan'), before)); }, { undoneMsg: 'Listo, no se anotó' });
}

/* ---------- Vencimientos ---------- */
function carDue(k) {
  if (notMine('carDue')) return;
  const [, e, name] = dueOf(k) || [], c = carCfg(); if (!name || !c) return warn('Vencimiento desconocido', 'carDue');
  const d = c.due?.[k] || (k === 'marchamo' ? `${today().getFullYear()}-12-31` : '');
  const hint = { marchamo: 'En Costa Rica vence el 31 de diciembre.', rtv: 'Pongan la fecha límite de su próxima revisión (la que sale en la última calcomanía o en la cita).', seguro: 'La fecha en que se renueva la póliza.', licencia: 'La fecha de vencimiento que sale en la licencia.' }[k];
  openSheet(`<div class="stack"><h2>${e} ${esc(name)}</h2><p class="small muted" style="margin:0">${hint}</p>
    <div class="grid2"><div><label class="f" for="dueDate">Vence el</label><input type="date" id="dueDate" value="${esc(d)}"></div>
      <div><label class="f" for="dueAmt">Monto (aprox.)</label><input id="dueAmt" inputmode="decimal" placeholder="opcional" value="${esc(c.dueAmt?.[k] || '')}"></div></div>
    <p class="tiny muted" style="margin:-4px 0 0">Con el monto, Futari lo cuenta en lo que cuesta el carro al mes (repartido en el año) y lo pone solo cuando lo paguen.</p>
    <button class="btn" onclick="saveCarDue('${k}')">Guardar</button>
    ${c.due?.[k] ? `<button class="link" onclick="saveCarDue('${k}', true)">Quitar la fecha</button>` : ''}</div>`);
}
function saveCarDue(k, clear) {
  const d = clear === true ? null : $('dueDate').value, amt = clear === true ? 0 : Math.round((parseAmount($('dueAmt').value) || 0) * 100) / 100;
  if (clear !== true && !d) return toast('Elige la fecha');
  write(setDoc(ref('car', 'cfg'), { due: { [k]: d }, dueAmt: { [k]: amt } }, { merge: true })); closeSheet(); toast(d ? 'Guardado' : 'Fecha quitada');
}
// Pagado / renovada: anota el gasto (si tiene monto) y pasa la fecha a la próxima
function carDuePaid(k) {
  if (notMine('carDuePaid')) return;
  const [, e, name, every] = dueOf(k) || [], c = carCfg(); if (!name || !c?.due?.[k]) return warn('Vencimiento sin fecha', 'carDuePaid');
  const next = every ? addYears(c.due[k], every) : '';
  openSheet(`<div class="stack"><h2>${e} ${esc(name)}</h2>
    <div><label class="f" for="dpAmt">¿Cuánto se pagó?</label><input id="dpAmt" inputmode="decimal" placeholder="opcional" value="${esc(c.dueAmt?.[k] || '')}"></div>
    <div class="grid2"><div><label class="f" for="dpDate">Se pagó el</label><input type="date" id="dpDate" value="${todayKey()}"></div>
      <div><label class="f" for="dpNext">Próximo vencimiento</label><input type="date" id="dpNext" value="${next}"></div></div>
    <p class="tiny muted" style="margin:0">El monto se anota en Gastos (🚗, ${payerTxt()}).</p>
    <button class="btn" onclick="saveCarDuePaid('${k}')">Listo</button></div>`);
}
function saveCarDuePaid(k) {
  const [, , name] = dueOf(k), c = carCfg(), amount = Math.round(parseAmount($('dpAmt').value) * 100) / 100 || 0, next = $('dpNext').value, prev = c?.due?.[k];
  if (!next) return toast('Pon la fecha del próximo vencimiento');
  const r = amount > 0 ? newRef('expenses') : null;
  if (r) write(setDoc(r, { desc: k === 'marchamo' ? `Marchamo ${parseDate(next).getFullYear()}` : name, amount, paidBy: carOwner(), split: 'none', cat: '🚗', date: $('dpDate').value || todayKey(), tripId: null, createdAt: Date.now(), by: uid(), car: { k } }));
  // El monto pagado queda como el aproximado del año que viene
  const prevAmt = c?.dueAmt?.[k] || 0;
  write(setDoc(ref('car', 'cfg'), { due: { [k]: next }, ...(amount > 0 ? { dueAmt: { [k]: amount } } : {}) }, { merge: true }));
  markActive(); closeSheet();
  undoBar(`${name}: pagado, el próximo vence el ${fmtShort(parseDate(next))} ${parseDate(next).getFullYear()}`, () => { if (r) write(deleteDoc(r)); write(setDoc(ref('car', 'cfg'), { due: { [k]: prev || null }, dueAmt: { [k]: prevAmt } }, { merge: true })); });
}

/* ---------- Mantenimiento: plan, servicios y citas ---------- */
const itemChips = (sel = [], cls = 'svItem') => `<div class="qs-chips">${MAINT.filter(([k]) => !planOf(k).off || sel.includes(k)).map(([k, e, name]) => `<label class="chip ${sel.includes(k) ? 'on' : ''}"><input type="checkbox" class="${cls}" value="${k}" ${sel.includes(k) ? 'checked' : ''} hidden onchange="this.parentNode.classList.toggle('on', this.checked)">${e} ${esc(name)}</label>`).join('')}</div>`;
const pickedItems = cls => [...document.querySelectorAll(`.${cls}:checked`)].map(x => x.value);
const shopList = () => [...new Set([...services().map(s => s.shop), ...S.data.events.filter(e => e.car).map(e => e.car.shop)].filter(Boolean))].slice(0, 20);
const shopField = (v = '') => `<input id="svShop" maxlength="40" list="svShops" placeholder="Taller (opcional)" aria-label="Taller" value="${esc(v)}"><datalist id="svShops">${shopList().map(s => `<option value="${esc(s)}">`).join('')}</datalist>`;

// Una cosa del plan: cuándo toca, cada cuánto (se puede cambiar o apagar) y atajos para anotarla o agendarla
function carMaint(k) {
  if (notMine('carMaint')) return;
  const m = maintOf(k); if (!m) return warn('Mantenimiento desconocido', 'carMaint');
  if (!$('s-car')?.classList.contains('active')) go('s-car');
  const [, e, name, dkm, dmo] = m, p = planOf(k), st = maintState(k);
  openSheet(`<div class="stack"><h2>${e} ${esc(name)}</h2>
    ${st ? `<p class="small" style="margin:0">${esc(st.txt)}${st.last ? `<br><span class="muted">Última vez: ${esc(fmtShort(parseDate(st.last.date)))} ${parseDate(st.last.date).getFullYear()}${st.last.km ? ' · ' + kmTxt(st.last.km) : ''}${st.last.shop ? ' · ' + esc(st.last.shop) : ''}</span>` : ''}</p>` : ''}
    <div class="grid2"><button class="btn" onclick="carService(null, '${k}')">✅ Se hizo</button><button class="btn ghost" onclick="carAppt('${k}')">📅 Agendar</button></div>
    <span class="label">Cada cuánto</span>
    <div class="grid2"><div><label class="f" for="mpKm">Kilómetros (0 = no)</label><input id="mpKm" inputmode="numeric" value="${p.km || 0}"></div>
      <div><label class="f" for="mpMo">Meses (0 = no)</label><input id="mpMo" inputmode="numeric" value="${p.mo || 0}"></div></div>
    <p class="tiny muted" style="margin:0">Lo típico: ${dkm ? kmTxt(dkm) : ''}${dkm && dmo ? ' o ' : ''}${dmo ? plural(dmo, 'mes', 'meses') : ''}, lo que llegue primero.</p>
    <label class="check"><input type="checkbox" id="mpOff" ${p.off ? 'checked' : ''}> No aplica a este carro (no se muestra)</label>
    <button class="btn ghost" onclick="saveCarPlan('${k}')">Guardar</button></div>`);
}
function saveCarPlan(k) {
  const km = Math.round(parseAmount($('mpKm').value) || 0), mo = Math.round(parseAmount($('mpMo').value) || 0), off = $('mpOff').checked;
  if (!off && !km && !mo) return toast('Pon cada cuántos km o meses (o márcalo como que no aplica)');
  write(setDoc(ref('car', 'cfg'), { plan: { [k]: { km, mo, off } } }, { merge: true })); closeSheet(); toast(off ? 'Listo, ya no se muestra' : 'Plan guardado');
}
function maintPlanOffList() { return MAINT.filter(([k]) => planOf(k).off); }

// Anotar (o editar) un servicio. presetKey: la cosa del plan que se hizo; apptId: la cita del taller de donde sale.
let editingSvc = null, svcAppt = null;
function carService(id, presetKey, apptId) {
  if (notMine('carService')) return;
  const c = carCfg(); if (!c) return carSetup();
  if (!$('s-car')?.classList.contains('active')) go('s-car');
  const s = id ? services().find(x => x.id === id) : null, a = apptId ? S.data.events.find(e => e.id === apptId) : null;
  editingSvc = s ? s.id : null; svcAppt = a ? a.id : null;
  const sel = s?.items || a?.car?.items || (presetKey ? [presetKey] : []), p = partnerUid(), payer = S.data.expenses.find(e => e.id === s?.expId)?.paidBy || carOwner();
  const off = maintPlanOffList();
  openSheet(`<div class="stack"><h2>🔧 ${s ? 'Editar servicio' : 'Servicio del carro'}</h2>
    <span class="label">¿Qué se hizo?</span>${itemChips(sel)}
    ${off.length ? `<p class="tiny muted" style="margin:-4px 0 0">No salen: ${off.map(m => esc(m[2])).join(', ')} (no aplican).</p>` : ''}
    <input id="svOther" maxlength="60" placeholder="Otra cosa (ej. cambio de bujías)" aria-label="Otra cosa" value="${esc(s?.other ?? a?.car?.other ?? '')}">
    <div class="grid2"><div><label class="f" for="svDate">Fecha</label><input type="date" id="svDate" value="${esc(s?.date || (a && a.date <= todayKey() ? a.date : todayKey()))}"></div>
      <div><label class="f" for="svKm">Kilometraje</label><input id="svKm" inputmode="numeric" placeholder="${c.km ? `último ${kmTxt(c.km)}` : 'Km del tablero'}" value="${esc(s?.km || '')}"></div></div>
    ${shopField(s?.shop ?? a?.car?.shop ?? '')}
    <div class="grid2"><input id="svCost" inputmode="decimal" placeholder="Costo (opcional)" aria-label="Costo" value="${esc(s ? svcCost(s) || '' : '')}">
      <select id="svPaid" aria-label="Pagó"><option value="${uid()}" ${payer === uid() ? 'selected' : ''}>Pagué yo</option>${p ? `<option value="${p}" ${payer === p ? 'selected' : ''}>Pagó ${esc(nameOf(p))}</option>` : ''}</select></div>
    <textarea id="svNote" rows="2" maxlength="300" placeholder="Nota (opcional): qué aceite, garantía, lo que dijo el mecánico…">${esc(s?.note || '')}</textarea>
    <p class="tiny muted" style="margin:0">Si no se acuerdan del costo, déjenlo vacío: igual sirve para saber cuándo toca lo próximo. El costo se anota en Gastos (🚗, no se divide).</p>
    <button class="btn" onclick="saveCarService()">${s ? 'Guardar cambios' : 'Anotar'}</button>
    ${s ? `<button class="btn ghost danger" onclick="delCarService('${s.id}')">${icon('trash')} Borrar servicio</button>` : ''}</div>`);
}
function saveCarService() {
  const items = pickedItems('svItem'), other = $('svOther').value.trim(), date = $('svDate').value || todayKey();
  if (!items.length && !other) return toast('Elige qué se hizo o escríbelo');
  const km = Math.round(parseAmount($('svKm').value) || 0), cost = Math.round(parseAmount($('svCost').value) * 100) / 100 || 0, paidBy = $('svPaid').value;
  const shop = $('svShop').value.trim(), note = $('svNote').value.trim(), old = editingSvc && services().find(x => x.id === editingSvc);
  const id = old ? old.id : 's-' + Date.now(), names = svcNames({ items, other });
  // Su gasto: se crea, se cambia o se borra según el costo
  const oldExp = old?.expId && S.data.expenses.find(e => e.id === old.expId);
  let expId = oldExp ? oldExp.id : null;
  const exp = { desc: `Taller: ${names}`.slice(0, 60), amount: cost, paidBy, date };
  if (cost > 0 && oldExp) write(updateDoc(ref('expenses', oldExp.id), exp));
  else if (cost > 0) { const r = newRef('expenses'); expId = r.id; write(setDoc(r, { ...exp, split: 'none', cat: '🚗', tripId: null, createdAt: Date.now(), by: uid(), car: { k: 'taller', sid: id } })); }
  else if (oldExp) { write(deleteDoc(ref('expenses', oldExp.id))); expId = null; }
  const data = { kind: 'service', date, km, items, other, shop, note, cost, expId, ...(old ? { editedBy: uid(), editedAt: Date.now() } : { apptId: svcAppt || null, by: uid(), at: Date.now() }) };
  write(setDoc(ref('car', id), data, { merge: true }));
  if (km > (carCfg()?.km || 0)) write(setDoc(ref('car', 'cfg'), { km, kmAt: date }, { merge: true }));
  if (svcAppt && S.data.events.some(e => e.id === svcAppt)) write(updateDoc(ref('events', svcAppt), { 'car.done': id }));
  markActive(); closeSheet(); toast(old ? 'Servicio actualizado' : `🔧 Anotado: ${names}`);
  editingSvc = null; svcAppt = null;
}
// Borrar un servicio borra también su gasto (con Deshacer para los dos)
function delCarService(id) {
  const s = services().find(x => x.id === id); if (!s) return warn('Servicio no encontrado', 'delCarService');
  const { id: _s, ...sData } = s, e = s.expId && S.data.expenses.find(x => x.id === s.expId), eData = e ? (({ id: _e, ...d }) => d)(e) : null;
  write(deleteDoc(ref('car', id))); if (e) write(deleteDoc(ref('expenses', e.id)));
  closeSheet(); editingSvc = null;
  undoBar('Se borró el servicio', () => { write(setDoc(ref('car', id), sData)); if (eData) write(setDoc(ref('expenses', e.id), eData)); });
}

// Agendar una cita al taller: es un plan del calendario (avisa como cualquier plan) para el dueño del carro
const APPT_REMINDS = [['1440', '1 día antes'], ['60', '1 hora antes'], ['15', '15 minutos antes'], ['0', 'A la hora'], ['none', 'Sin aviso']];
function carAppt(presetKey) {
  if (notMine('carAppt')) return;
  if (!carCfg()) return carSetup();
  openSheet(`<div class="stack"><h2>📅 Cita al taller</h2>
    <div class="grid2"><div><label class="f" for="apDate">Día</label><input type="date" id="apDate" min="${todayKey()}"></div>
      <div><label class="f" for="apTime">Hora (opcional)</label><input type="time" id="apTime"></div></div>
    <span class="label">¿Para qué?</span>${itemChips(presetKey ? [presetKey] : [], 'apItem')}
    <input id="svOther" maxlength="60" placeholder="Otra cosa (opcional)" aria-label="Otra cosa">
    ${shopField()}
    <input id="apNote" maxlength="120" placeholder="Nota (opcional)" aria-label="Nota">
    <div><label class="f" for="apRemind">Aviso</label><select id="apRemind">${APPT_REMINDS.map(([k, l]) => `<option value="${k}">${l}</option>`).join('')}</select></div>
    <p class="tiny muted" style="margin:0">Sale en el calendario como un plan${carOwner() === uid() ? ' tuyo' : ` de ${esc(nameOf(carOwner()))}`}. Cuando pase, Futari les pregunta cómo les fue para anotarlo en el historial.</p>
    <button class="btn" onclick="saveCarAppt()">Agendar</button></div>`);
}
function saveCarAppt() {
  const date = $('apDate').value, items = pickedItems('apItem'), other = $('svOther').value.trim(), shop = $('svShop').value.trim();
  if (!date) return toast('Elige el día de la cita');
  if (!items.length && !other) return toast('Elige para qué es la cita');
  const note = [svcNames({ items, other }), $('apNote').value.trim()].filter(Boolean).join(' · ');
  write(setDoc(newRef('events'), { title: `🔧 Taller${shop ? ': ' + shop : ''}`, date, time: $('apTime').value || '', who: carOwner(), note, repeat: 'none', until: '',
    remind: $('apRemind').value, car: { items, other, shop }, by: uid(), createdAt: Date.now() }));
  markActive(); closeSheet(); toast(`📅 Cita agendada: ${fmtShort(parseDate(date))}`);
}

// Subtítulo del mosaico de Más
window.carSub = () => { const c = carCfg(); if (!c) return 'Tanqueadas, préstamo y fechas'; const a = carAlerts()[0]; return a ? a.short : carName(c); };

onShow('s-car', render);
on('car expenses events', () => { if ($('s-car')?.classList.contains('active')) render(); });
expose({ fuCalc, carTips, carPickLogo, carDropLogo, carImport, carImportCheck, carImpFull, carImpDrop, carImportSave, carHistDrop, carHistEdit, carHistSave, carMaint, saveCarPlan, carMaintAll, carHistAll, carService, saveCarService, delCarService, carAppt, saveCarAppt, carSetup, saveCarSetup, carKm, saveCarKm, carFuel, saveCarFuel, carLoan, saveCarLoan, delCarLoan, carPay, carDue, saveCarDue, carDuePaid, saveCarDuePaid, carAllFuel });
