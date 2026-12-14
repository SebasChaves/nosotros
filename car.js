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
// - Los vencimientos y la cuota salen en el calendario (carItemsFor, calendar.js → itemsFor) y en los avisos del dueño
//   (carAlerts, alerts.js). El Worker manda el aviso al teléfono (tipo `car`, 9:00).
import { setDoc, updateDoc, deleteDoc } from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-firestore.js';
import { $, S, esc, icon, paint, on, onShow, expose, toast, openSheet, closeSheet, write, ref, newRef, go, uid, partnerUid,
         nameOf, today, todayKey, parseDate, dayKey, fmtShort, fmtMoney, plural, daysBetween, undoBar, markActive, celebrate, warn } from './core.js';
import { backBar } from './lists.js';
import { parseAmount } from './money.js';

/* ---------- Datos ---------- */
export const carCfg = () => S.data.car?.find(d => d.id === 'cfg') || null;
const loan = () => S.data.car?.find(d => d.id === 'loan') || null;
// Quien paga el carro: el que se eligió en la ficha (si no, quien la creó)
export const carOwner = () => { const c = carCfg(); return c?.owner || c?.by || uid(); };
const payerTxt = () => carOwner() === uid() ? 'lo pagas tú' : `lo paga ${esc(nameOf(carOwner()))}`;
const carName = (c = carCfg()) => [c?.brand, c?.model, c?.year].filter(Boolean).join(' ') || 'El carro';
const FUELS = [['super', 'Súper'], ['regular', 'Regular'], ['diesel', 'Diésel'], ['hibrido', 'Híbrido'], ['electrico', 'Eléctrico']];
// Vencimientos: [clave, emoji, nombre, se renueva cada N años (0 = se pone a mano)]
const DUES = [['marchamo', '🧾', 'Marchamo', 1], ['rtv', '🔧', 'Revisión técnica (RTV)', 1], ['seguro', '🛡️', 'Seguro', 1], ['licencia', '🪪', 'Licencia de conducir', 0]];
const dueOf = k => DUES.find(d => d[0] === k);
const carSpends = () => S.data.expenses.filter(e => e.type !== 'settle' && (e.car || e.cat === '⛽'));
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
  paint('s-car', `${top}${fichaCard(c)}${monthCard()}${loanCard()}${duesCard(c)}${fuelCard()}
    <p class="tiny muted center" style="margin:4px 0 0">Lo que anoten aquí también sale en Gastos: por defecto ${payerTxt()} y no se divide.</p>`);
}
function fichaCard(c) {
  const fuel = FUELS.find(f => f[0] === c.fuel)?.[1];
  const bits = [c.plate && `Placa ${esc(c.plate)}`, c.color && esc(c.color), fuel, c.tank && `tanque de ${lTxt(c.tank)}`].filter(Boolean);
  return `<div class="glass stack" style="gap:6px"><div class="row"><span class="label">🚗 ${esc(carName(c))}</span><button class="link" onclick="carSetup()">Editar</button></div>
    ${bits.length ? `<p class="small muted" style="margin:0">${bits.join(' · ')}</p>` : ''}
    <div class="row small"><span>${c.km ? `<b class="num">${kmTxt(c.km)}</b> <span class="muted">· al ${esc(fmtShort(parseDate(c.kmAt || todayKey())))}</span>` : '<span class="muted">Sin kilometraje todavía</span>'}</span>
      <button class="link" onclick="carKm()">Actualizar km</button></div></div>`;
}
// Este mes: cuánto costó el carro (los reportes completos vienen en la próxima tanda)
function monthCard() {
  const m = ymOf(todayKey()), list = carSpends().filter(e => e.date?.startsWith(m));
  const sum = f => list.filter(f).reduce((s, e) => s + e.amount, 0), total = sum(() => true);
  const parts = [['⛽ Gasolina', sum(e => kindOf(e) === 'gas')], ['🏦 Cuota', sum(e => kindOf(e) === 'cuota')], ['🧾 Lo demás', sum(e => !['gas', 'cuota'].includes(kindOf(e)))]].filter(p => p[1] > 0);
  return `<div class="glass stack" style="gap:6px"><div class="row"><span class="label">📊 El carro este mes</span><b class="num">${fmtMoney(total)}</b></div>
    ${parts.length ? parts.map(([l, v]) => `<div class="row small"><span>${l}</span><span class="num">${fmtMoney(v)}</span></div>`).join('') : '<p class="small muted" style="margin:0">Nada anotado este mes.</p>'}</div>`;
}
function loanCard() {
  const L = loan();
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
  const rows = DUES.map(([k, e, name, every]) => {
    const d = c.due?.[k];
    if (!d) return `<li><span style="font-size:22px">${e}</span><div class="txt">${esc(name)}<span class="sub">Sin fecha</span></div><button class="chip" onclick="carDue('${k}')">Poner fecha</button></li>`;
    const n = daysTo(d), cls = n < 0 ? 'bad' : n <= 30 ? 'warn-txt' : 'muted';
    return `<li><span style="font-size:22px">${e}</span><div class="txt" role="button" tabindex="0" style="cursor:pointer" onclick="carDue('${k}')">${esc(name)}
      <span class="sub"><span class="${cls}">${esc(fmtShort(parseDate(d)))} ${parseDate(d).getFullYear()} · ${dueTxt(n)}</span></span></div>
      ${n <= 60 ? `<button class="chip" onclick="carDuePaid('${k}')">${every ? 'Pagado' : 'Renovada'}</button>` : ''}</li>`;
  }).join('');
  return `<div class="glass"><div class="row"><span class="label">📅 Fechas que no se pueden olvidar</span></div>
    <ul class="list">${rows}</ul>
    <p class="tiny muted" style="margin:6px 0 0">Salen en el calendario y avisan desde 30 días antes${carOwner() === uid() ? '' : ` a ${esc(nameOf(carOwner()))}`}. Toca una para cambiar la fecha.</p></div>`;
}
function fuelCard() {
  const list = carSpends().filter(e => kindOf(e) === 'gas').sort((a, b) => (b.date || '').localeCompare(a.date || '') || b.createdAt - a.createdAt);
  const row = e => { const l = e.car?.l, km = e.car?.km;
    return `<li><span style="font-size:22px">⛽</span><div class="txt" role="button" tabindex="0" style="cursor:pointer" onclick="openExpense({id:'${e.id}'})">${esc(fmtShort(parseDate(e.date)))}${e.car?.full === false ? ' · no lleno' : ''}
      <span class="sub">${[l && lTxt(l), l && `${fmtMoney(e.amount / l)}/L`, km && kmTxt(km)].filter(Boolean).join(' · ') || 'Sin litros ni km'}</span></div><b class="num">${fmtMoney(e.amount)}</b></li>`; };
  return `<div class="glass"><div class="row"><span class="label">⛽ Tanqueadas</span>${list.length > 5 ? `<button class="link" onclick="carAllFuel()">Ver todas (${list.length})</button>` : ''}</div>
    <ul class="list">${list.length ? list.slice(0, 5).map(row).join('') : '<li class="empty">Anoten la primera con «⛽ Tanqueada»</li>'}</ul>
    <button class="btn ghost" style="margin-top:8px" onclick="carFuel()">⛽ Anotar tanqueada</button></div>`;
}
// Todas las tanqueadas: en Gastos, filtradas por la categoría
function carAllFuel() { go('s-money'); setTimeout(() => window.mvFilter?.('cat', '⛽'), 350); }

/* ---------- Ficha ---------- */
function carSetup() {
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
    <div><label class="f" for="carOwnerIn">¿Quién paga el carro?</label><select id="carOwnerIn"><option value="${uid()}">Yo</option>${p ? `<option value="${p}" ${owner === p ? 'selected' : ''}>${esc(nameOf(p))}</option>` : ''}</select>
      <p class="tiny muted" style="margin:4px 0 0">Sale como quien pagó en cada gasto del carro (se puede cambiar en cada uno) y le llegan los avisos de las fechas y la cuota.</p></div>
    <button class="btn" onclick="saveCarSetup()">Guardar</button></div>`);
}
function saveCarSetup() {
  const v = id => $(id).value.trim(), km = Math.round(parseAmount(v('carKmIn')) || 0), old = carCfg();
  const data = { brand: v('carBrand'), model: v('carModel'), year: v('carYear'), plate: v('carPlate').toUpperCase(), color: v('carColor'),
    fuel: $('carFuelT').value, tank: parseAmount(v('carTank')) || 0, owner: $('carOwnerIn').value, ...(km && km !== old?.km ? { km, kmAt: todayKey() } : {}) };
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
function carFuel() {
  const c = carCfg(); if (!c) return carSetup();
  const p = partnerUid(), owner = carOwner();
  openSheet(`<div class="stack"><h2>⛽ Tanqueada</h2>
    <input id="fuAmt" inputmode="decimal" placeholder="Monto" aria-label="Monto" style="font-size:22px;font-weight:700">
    <div class="grid2"><input id="fuL" inputmode="decimal" placeholder="Litros (opcional)" aria-label="Litros">
      <input id="fuKm" inputmode="numeric" placeholder="${c.km ? `Km (último ${kmTxt(c.km)})` : 'Km del tablero (opcional)'}" aria-label="Kilometraje"></div>
    <label class="check"><input type="checkbox" id="fuFull" checked> Llené el tanque</label>
    <div class="grid2"><div><label class="f" for="fuPaid">Pagó</label><select id="fuPaid"><option value="${uid()}" ${owner === uid() ? 'selected' : ''}>Yo</option>${p ? `<option value="${p}" ${owner === p ? 'selected' : ''}>${esc(nameOf(p))}</option>` : ''}</select></div>
      <div><label class="f" for="fuSplit">Se divide</label><select id="fuSplit"><option value="none">No (solo de quien pagó)</option><option value="half">A medias</option><option value="full">El otro debe todo</option></select></div></div>
    <div><label class="f" for="fuDate">Fecha</label><input type="date" id="fuDate" value="${todayKey()}"></div>
    <p class="tiny muted" style="margin:0">Con los litros y el kilometraje, más adelante Futari calcula cuánto rinde el carro.</p>
    <button class="btn" onclick="saveCarFuel()">Anotar</button></div>`);
  setTimeout(() => $('fuAmt')?.focus(), 250);
}
function saveCarFuel() {
  const amount = Math.round(parseAmount($('fuAmt').value) * 100) / 100, l = parseAmount($('fuL').value) || 0, km = Math.round(parseAmount($('fuKm').value) || 0);
  if (!(amount > 0)) return toast('Escribe el monto');
  const c = carCfg(), r = newRef('expenses'), date = $('fuDate').value || todayKey();
  const car = { k: 'gas', full: $('fuFull').checked, ...(l > 0 ? { l: Math.round(l * 100) / 100 } : {}), ...(km > 0 ? { km } : {}) };
  write(setDoc(r, { desc: 'Gasolina', amount, paidBy: $('fuPaid').value, split: $('fuSplit').value, cat: '⛽', date, tripId: null, createdAt: Date.now(), by: uid(), car }));
  const prevKm = c?.km, prevAt = c?.kmAt;
  if (km > (c?.km || 0)) write(setDoc(ref('car', 'cfg'), { km, kmAt: date }, { merge: true }));
  markActive(); closeSheet();
  undoBar(`⛽ Anotado ${fmtMoney(amount)}${l > 0 ? ` · ${lTxt(l)}` : ''}`, () => {
    write(deleteDoc(r));
    if (km > (prevKm || 0)) write(setDoc(ref('car', 'cfg'), { km: prevKm || 0, kmAt: prevAt || null }, { merge: true }));
  }, { undoneMsg: 'Listo, no se anotó' });
}

/* ---------- Préstamo ---------- */
function carLoan() {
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
  const [, e, name] = dueOf(k) || [], c = carCfg(); if (!name || !c) return warn('Vencimiento desconocido', 'carDue');
  const d = c.due?.[k] || (k === 'marchamo' ? `${today().getFullYear()}-12-31` : '');
  const hint = { marchamo: 'En Costa Rica vence el 31 de diciembre.', rtv: 'Pongan la fecha límite de su próxima revisión (la que sale en la última calcomanía o en la cita).', seguro: 'La fecha en que se renueva la póliza.', licencia: 'La fecha de vencimiento que sale en la licencia.' }[k];
  openSheet(`<div class="stack"><h2>${e} ${esc(name)}</h2><p class="small muted" style="margin:0">${hint}</p>
    <input type="date" id="dueDate" value="${esc(d)}" aria-label="Fecha de vencimiento">
    <button class="btn" onclick="saveCarDue('${k}')">Guardar</button>
    ${c.due?.[k] ? `<button class="link" onclick="saveCarDue('${k}', true)">Quitar la fecha</button>` : ''}</div>`);
}
function saveCarDue(k, clear) {
  const d = clear === true ? null : $('dueDate').value;
  if (clear !== true && !d) return toast('Elige la fecha');
  write(setDoc(ref('car', 'cfg'), { due: { [k]: d } }, { merge: true })); closeSheet(); toast(d ? 'Fecha guardada' : 'Fecha quitada');
}
// Pagado / renovada: anota el gasto (si tiene monto) y pasa la fecha a la próxima
function carDuePaid(k) {
  const [, e, name, every] = dueOf(k) || [], c = carCfg(); if (!name || !c?.due?.[k]) return warn('Vencimiento sin fecha', 'carDuePaid');
  const next = every ? addYears(c.due[k], every) : '';
  openSheet(`<div class="stack"><h2>${e} ${esc(name)}</h2>
    <input id="dpAmt" inputmode="decimal" placeholder="¿Cuánto costó? (opcional)" aria-label="Monto">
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
  write(setDoc(ref('car', 'cfg'), { due: { [k]: next } }, { merge: true }));
  markActive(); closeSheet();
  undoBar(`${name}: listo hasta el ${fmtShort(parseDate(next))} ${parseDate(next).getFullYear()}`, () => { if (r) write(deleteDoc(r)); write(setDoc(ref('car', 'cfg'), { due: { [k]: prev || null } }, { merge: true })); });
}

// Subtítulo del mosaico de Más
window.carSub = () => { const c = carCfg(); if (!c) return 'Tanqueadas, préstamo y fechas'; const a = carAlerts()[0]; return a ? a.short : carName(c); };

onShow('s-car', render);
on('car expenses', () => { if ($('s-car')?.classList.contains('active')) render(); });
expose({ carSetup, saveCarSetup, carKm, saveCarKm, carFuel, saveCarFuel, carLoan, saveCarLoan, delCarLoan, carPay, carDue, saveCarDue, carDuePaid, saveCarDuePaid, carAllFuel });
