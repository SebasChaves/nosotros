// Hospedaje y vuelos de un viaje: búsquedas ya filtradas en otras páginas y opciones guardadas para comparar y votar.
import { setDoc, updateDoc, deleteDoc, writeBatch } from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-firestore.js';
import { $, S, db, esc, icon, paint, expose, toast, openSheet, closeSheet, write, ref, newRef, loadPhotos,
         parseDate, daysBetween, todayKey, today, dayKey, fmtShort, fmtMoney, nameOf, partnerUid, avatar, plural, uid, ask, celebrate, warn } from './core.js';
import { parseAmount, rateFor } from './money.js';
import { parseStay } from './stay-parse.js';

let compare = { stays: false, flights: false };
const newId = () => Math.random().toString(36).slice(2, 10);
export const nights = t => t.start && t.end ? Math.max(1, daysBetween(parseDate(t.start), parseDate(t.end))) : null;
const guests = t => Math.max(1, Number(t.guests) || 2);
const tripOf = id => S.data.trips.find(t => t.id === id);
const spentOn = t => S.data.expenses.filter(e => e.tripId === t.id && e.type !== 'settle').reduce((s, e) => s + e.amount, 0);
const SITES = { airbnb: 'Airbnb', booking: 'Booking', vrbo: 'Vrbo', expedia: 'Expedia', hotels: 'Hotels.com', google: 'Google',
  kayak: 'Kayak', skyscanner: 'Skyscanner', trivago: 'Trivago', agoda: 'Agoda', despegar: 'Despegar', tripadvisor: 'Tripadvisor' };
const siteOf = url => {
  try { const h = new URL(url).hostname.replace(/^www\./, ''); return Object.entries(SITES).find(([k]) => h.includes(k))?.[1] || h; }
  catch { return ''; }
};
const safeUrl = u => /^https?:\/\//i.test(u || '') ? u : '';

/* ---------- Búsquedas con un toque ---------- */
function stayLinks(t, range) {
  const d = encodeURIComponent(t.dest), ci = range?.[0] || t.start, co = range?.[1] || t.end, n = guests(t), cur = S.settings.currency || 'USD';
  const dates = ci && co;
  return [
    ['Airbnb', `https://www.airbnb.com/s/${encodeURIComponent(t.dest.trim().replace(/\s*,\s*/g, '--').replace(/\s+/g, '-'))}/homes?query=${d}&adults=${n}&currency=${cur}${dates ? `&checkin=${ci}&checkout=${co}` : ''}`],
    ['Booking', `https://www.booking.com/searchresults.es.html?ss=${d}&group_adults=${n}&no_rooms=1&group_children=0&selected_currency=${cur}${dates ? `&checkin=${ci}&checkout=${co}` : ''}`],
    ['Google Hoteles', `https://www.google.com/travel/search?hl=es&q=${encodeURIComponent(`hoteles en ${t.dest}${dates ? ` del ${ci} al ${co}` : ''} para ${n}`)}`],
    ['Vrbo', `https://www.vrbo.com/search?destination=${d}&adults=${n}${dates ? `&startDate=${ci}&endDate=${co}` : ''}`],
    ['Expedia', `https://www.expedia.com/Hotel-Search?destination=${d}&adults=${n}${dates ? `&startDate=${ci}&endDate=${co}` : ''}`],
    ['Hotels.com', `https://www.hotels.com/Hotel-Search?destination=${d}&adults=${n}${dates ? `&startDate=${ci}&endDate=${co}` : ''}`],
  ];
}
function flightLinks(t) {
  const n = guests(t), O = (t.originCode || '').toUpperCase(), D = (t.destCode || '').toUpperCase();
  const from = O || t.origin, to = D || t.dest, ci = t.start, co = t.end;
  const yymmdd = s => s.slice(2).replace(/-/g, '');
  const out = [['Google Flights', `https://www.google.com/travel/flights?hl=es&q=${encodeURIComponent(`Flights to ${to} from ${from}${ci ? ` on ${ci}` : ''}${co ? ` through ${co}` : ''} for ${n} adults`)}`]];
  if (O && D && ci) {
    out.push(['Skyscanner', `https://www.skyscanner.net/transport/flights/${O.toLowerCase()}/${D.toLowerCase()}/${yymmdd(ci)}/${co ? yymmdd(co) + '/' : ''}?adultsv2=${n}`]);
    out.push(['Kayak', `https://www.kayak.com/flights/${O}-${D}/${ci}${co ? '/' + co : ''}/${n}adults`]);
  }
  return out;
}
const linkGrid = links => `<div class="grid2">${links.map(([n, u]) => `<a class="btn ghost small" style="width:100%;text-decoration:none" href="${esc(u)}" target="_blank" rel="noopener">${esc(n)} ↗</a>`).join('')}</div>`;

/* ---------- Votos y comparación ---------- */
const likes = o => Object.entries(o.votes || {}).filter(([, v]) => v).map(([k]) => k);
const voteRow = (t, kind, o) => {
  const mine = o.votes?.[uid()];
  return `<div class="row"><span class="avatars">${likes(o).map(id => avatar(id, 26)).join('') || '<span class="small muted">Sin votos</span>'}</span>
    <div class="row" style="gap:6px"><button class="icon-btn" style="width:38px;height:38px;${mine === false ? 'background:var(--glass-2)' : ''}" aria-label="No me gusta" onclick="optVote('${t.id}','${kind}','${o.id}',false)">${icon('x')}</button>
    <button class="icon-btn" style="width:38px;height:38px;${mine ? 'background:var(--grad);color:var(--on-grad)' : ''}" aria-label="Me gusta" onclick="optVote('${t.id}','${kind}','${o.id}',true)">${icon('heart-f')}</button></div></div>`;
};
const sortOpts = arr => [...arr].sort((a, b) => (b.booked - a.booked) || (likes(b).length - likes(a).length) || ((a.total || 9e15) - (b.total || 9e15)));
function budgetPill(t, o) {
  if (!t.budget || !o.total || o.booked) return '';
  const left = t.budget - spentOn(t);
  return o.total <= left ? `<span class="pill ok">Cabe en el presupuesto</span>` : `<span class="pill hot">Se pasa por ${fmtMoney(o.total - left)}</span>`;
}

/* ---------- Hospedaje ----------
   Cada opción puede tener sus fechas (checkIn/checkOut), así un viaje puede tener varias estadías (p. ej. dos Airbnb).
   Opción: { id, name, url, site, checkIn?, checkOut?, inTime?, outTime?, perNight, total, orig?{cur,amount,rate}, rating,
   code?, address?, notes, votes, booked, expenseId?, bookingId?, by, createdAt } */
const nextDay = k => { const d = parseDate(k); return dayKey(new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1)); };
const stayNights = (o, t) => o.checkIn && o.checkOut ? Math.max(1, daysBetween(parseDate(o.checkIn), parseDate(o.checkOut))) : nights(t);
const fmtRange = (a, b) => {
  const x = parseDate(a), y = parseDate(b);
  return x.getMonth() === y.getMonth() && x.getFullYear() === y.getFullYear() ? `${x.getDate()} – ${fmtShort(y)}` : `${fmtShort(x)} – ${fmtShort(y)}`;
};
const nightsText = ([a, b]) => a === b ? `la noche del ${fmtShort(parseDate(a))}` : `las noches del ${fmtShort(parseDate(a))} al ${fmtShort(parseDate(b))}`;
// Noches del viaje sin hospedaje reservado y noches con dos reservas a la vez
function coverage(t) {
  const booked = (t.stays || []).filter(o => o.booked);
  if (!t.start || !t.end || t.end <= t.start || !booked.length) return null;
  const span = o => [o.checkIn || t.start, o.checkOut || t.end], gaps = [], overlaps = [];
  let gap = null, ov = null;
  for (let k = t.start; k < t.end; k = nextDay(k)) {
    const c = booked.filter(o => { const [a, b] = span(o); return a <= k && k < b; }).length;
    if (!c) { if (gap) gap[1] = k; else gaps.push(gap = [k, k]); } else gap = null;
    if (c > 1) { if (ov) ov[1] = k; else overlaps.push(ov = [k, k]); } else ov = null;
  }
  return { booked: [...booked].sort((a, b) => span(a)[0].localeCompare(span(b)[0])), gaps, overlaps, span };
}
function coverageBox(t, cov) {
  if (!cov) return '';
  const sum = cov.booked.reduce((s, o) => s + (o.total || 0), 0);
  return `<div class="glass stack"><span class="label">🛏️ Dónde duermen</span>
    <ul class="list">${cov.booked.map(o => { const [a, b] = cov.span(o); return `<li><div class="txt">${esc(o.name)}<span class="sub">${fmtRange(a, b)} · ${plural(stayNights(o, t), 'noche', 'noches')}</span></div><b class="num">${o.total ? fmtMoney(o.total) : '—'}</b></li>`; }).join('')}</ul>
    ${cov.gaps.length ? cov.gaps.map(g => `<p class="small" style="margin:0">⚠️ Les falta dónde dormir ${nightsText(g)}.</p>`).join('') : '<p class="small muted" style="margin:0">✅ Todas las noches del viaje tienen dónde dormir.</p>'}
    ${cov.overlaps.map(g => `<p class="small" style="margin:0">↔️ Dos reservas se cruzan ${nightsText(g)}.</p>`).join('')}
    <div class="row"><span class="small muted">Hospedaje reservado</span><b class="num">${fmtMoney(sum)}</b></div>
    ${t.budget ? `<p class="tiny muted" style="margin:0">${(l => l >= 0 ? `Del presupuesto les quedan ${fmtMoney(l)} (ya cuenta lo reservado que está en Gastos).` : `Se pasaron del presupuesto por ${fmtMoney(-l)}.`)(t.budget - spentOn(t))}</p>` : ''}</div>`;
}
export function renderStays(t) {
  const g = guests(t), opts = sortOpts(t.stays || []), cov = coverage(t);
  // Si ya reservaron una parte, la búsqueda va con las fechas que faltan
  const gap = cov?.gaps[0], range = gap ? [gap[0], nextDay(gap[1])] : null;
  const ci = range?.[0] || t.start, co = range?.[1] || t.end, n = ci && co ? Math.max(1, daysBetween(parseDate(ci), parseDate(co))) : null;
  const ready = !!t.dest;
  paint('tripBody', `
    ${coverageBox(t, cov)}
    ${cov && !gap ? '' : `<div class="glass stack"><span class="label">${icon('spark')} Buscar dónde quedarse${range ? ' (lo que falta)' : ''}</span>
      ${ready ? `<p class="small muted" style="margin:0">${esc(t.dest)} · ${ci && co ? `${fmtRange(ci, co)} · ${plural(n, 'noche', 'noches')}` : 'sin fechas'} · ${plural(g, 'persona', 'personas')}</p>
        ${linkGrid(stayLinks(t, range))}<p class="tiny muted" style="margin:0">Se abre la página con la búsqueda lista. Cuando vean algo que les guste, copien el enlace (o el correo de confirmación) y péguenlo en «Guardar opción».</p>`
      : `<p class="small muted" style="margin:0">Pon el destino del viaje para buscar.</p><button class="btn ghost small" onclick="editTrip()">Editar viaje</button>`}</div>`}
    <div class="row"><h2>Opciones (${opts.length})</h2><div class="row" style="gap:6px">${opts.length > 1 ? `<button class="link" onclick="toggleCompare('stays')">${compare.stays ? 'Ver tarjetas' : 'Comparar'}</button>` : ''}
      <button class="btn small" onclick="openStay('${t.id}')">${icon('plus')} Guardar opción</button></div></div>
    ${compare.stays && opts.length > 1 ? compareTable(opts, o => [o.name, o.total ? fmtMoney(o.total) : '—', o.total ? fmtMoney(o.total / g) : '—', o.rating ? `⭐ ${o.rating}` : '—', likes(o).length])
      : opts.length ? opts.map(o => { const sn = stayNights(o, t); return `<div class="glass stack">
      <div class="row"><div class="grow"><h2 style="font-size:16px">${safeUrl(o.url) ? `<a href="${esc(o.url)}" target="_blank" rel="noopener" style="color:inherit">${esc(o.name)} ↗</a>` : esc(o.name)}</h2>
        <span class="small muted">${[o.checkIn && o.checkOut ? `📅 ${fmtRange(o.checkIn, o.checkOut)}` : '', o.site, o.rating ? `⭐ ${o.rating}` : ''].filter(Boolean).join(' · ')}</span></div>
        ${o.booked ? '<span class="pill ok">Reservado</span>' : ''}<button class="del" aria-label="Editar opción" onclick="openStay('${t.id}','${o.id}')">${icon('edit')}</button></div>
      ${o.total ? `<div class="row"><div><div class="money grad-text" style="font-size:24px">${fmtMoney(o.total)}</div>
        <div class="tiny muted">${o.perNight && sn ? `${fmtMoney(o.perNight)} × ${plural(sn, 'noche', 'noches')} · ` : ''}${fmtMoney(o.total / g)} por persona${o.orig ? ` · ${esc(fmtCur(o.orig.amount, o.orig.cur))}` : ''}</div></div>${budgetPill(t, o)}</div>` : ''}
      ${o.code ? `<span class="small muted">Código: <b>${esc(o.code)}</b></span>` : ''}
      ${o.notes ? `<p class="small" style="margin:0">${esc(o.notes)}</p>` : ''}
      ${voteRow(t, 'stays', o)}
      <div class="grid2"><button class="btn ${o.booked ? 'ghost' : ''} small" style="width:100%" onclick="bookOpt('${t.id}','stays','${o.id}')">${o.booked ? 'Quitar reserva' : `${icon('check')} Reservamos esta`}</button>
        <button class="btn ghost small" style="width:100%" onclick="delOpt('${t.id}','stays','${o.id}')">${icon('trash')} Quitar</button></div></div>`; }).join('')
      : '<div class="glass center muted small">Aún no guardan opciones. Busquen arriba, o peguen el correo de confirmación de Airbnb en «Guardar opción» y se llena solo.</div>'}`);
  loadPhotos($('tripBody'));
}
const fmtCur = (n, c) => { try { return new Intl.NumberFormat('es', { style: 'currency', currency: c, currencyDisplay: 'narrowSymbol', maximumFractionDigits: 2 }).format(n); } catch { return `${n} ${c}`; } };

// Hoja para guardar o editar. `prefill`: texto compartido desde la app de Airbnb (Android).
let sheetTrip = null, stayOrig = null, pasteTimer = null;
function openStay(tripId, optId = '', prefill = '') {
  const t = tripOf(tripId); if (!t) return warn('openStay sin viaje', 'booking', { tripId });
  const o = (t.stays || []).find(x => x.id === optId) || {};
  sheetTrip = tripId; stayOrig = o.orig || null;
  // La siguiente estadía empieza donde termina la última reservada
  const lastOut = (t.stays || []).filter(x => x.booked && x.checkOut).map(x => x.checkOut).sort().pop();
  const ci = optId ? o.checkIn || '' : lastOut && (!t.end || lastOut < t.end) ? lastOut : t.start || '';
  const co = optId ? o.checkOut || '' : t.end || '';
  const v = x => esc(x ?? '');
  openSheet(`<div class="stack"><h2>${optId ? 'Editar hospedaje' : 'Guardar hospedaje'}</h2>
    ${optId ? '' : `<div class="stack" style="gap:6px"><div class="add-row"><textarea id="oPaste" rows="2" style="min-height:0;resize:none" placeholder="Pega aquí el correo de confirmación o el enlace de Airbnb" aria-label="Texto o enlace para llenar solo" oninput="stayPasted()"></textarea>
      <button class="btn ghost" aria-label="Pegar lo que copiaste" onclick="stayClip()">📋</button></div>
      <p id="oFilled" class="tiny muted" style="margin:0">✨ Se llenan solos el nombre, las fechas, el total, el código y la dirección.</p></div>`}
    <input id="oUrl" type="url" placeholder="Enlace (Airbnb, Booking…)" aria-label="Enlace" value="${v(o.url)}" oninput="guessSite(this.value)">
    <input id="oName" placeholder="Nombre del lugar" maxlength="70" aria-label="Nombre" value="${v(o.name)}">
    <div class="grid2"><div><label class="f" for="oIn">Llegada</label><input type="date" id="oIn" value="${v(ci)}" onchange="calcTotal()"></div>
      <div><label class="f" for="oOut">Salida</label><input type="date" id="oOut" value="${v(co)}" onchange="calcTotal()"></div></div>
    <div class="grid2"><div><label class="f" for="oNight">Precio por noche</label><input id="oNight" inputmode="decimal" value="${o.perNight || ''}" oninput="calcTotal(true)"></div>
      <div><label class="f" id="oTotalL" for="oTotal">Total</label><input id="oTotal" inputmode="decimal" value="${o.total || ''}" oninput="stayTotalTyped()"></div></div>
    <p id="oConv" class="tiny muted" style="margin:0" ${o.orig ? '' : 'hidden'}>${o.orig ? `${esc(fmtCur(o.orig.amount, o.orig.cur))} convertido (1 ${esc(o.orig.cur)} = ${fmtMoney(o.orig.rate)})` : ''}</p>
    <div class="grid2"><div><label class="f" for="oRating">Calificación</label><input id="oRating" inputmode="decimal" placeholder="Ej: 4.8" value="${o.rating || ''}"></div>
      <div><label class="f" for="oCode">Código de reserva</label><input id="oCode" maxlength="40" autocapitalize="characters" value="${v(o.code)}"></div></div>
    <input id="oAddr" maxlength="140" placeholder="Dirección (opcional)" aria-label="Dirección" value="${v(o.address)}">
    <div class="grid2"><div><label class="f" for="oInT">Hora de llegada</label><input type="time" id="oInT" value="${v(o.inTime || '15:00')}"></div>
      <div><label class="f" for="oOutT">Hora de salida</label><input type="time" id="oOutT" value="${v(o.outTime || '11:00')}"></div></div>
    <textarea id="oNotes" maxlength="200" placeholder="Notas: piscina, cerca de la playa, cancelación gratis…" style="min-height:70px" aria-label="Notas">${v(o.notes)}</textarea>
    <button class="btn" onclick="saveStay('${tripId}','${optId}')">${optId ? 'Guardar cambios' : 'Guardar opción'}</button></div>`);
  nightsLabel();
  if (prefill && $('oPaste')) { $('oPaste').value = prefill; stayPasted(true); }
}
function sheetNights() {
  const a = $('oIn')?.value, b = $('oOut')?.value;
  if (a && b && b > a) return daysBetween(parseDate(a), parseDate(b));
  return a || b ? null : nights(tripOf(sheetTrip) || {});
}
function nightsLabel() { const n = sheetNights(), l = $('oTotalL'); if (l) l.textContent = `Total${n ? ` (${plural(n, 'noche', 'noches')})` : ''}`; return n; }
function guessSite(url) {
  const name = $('oName'); if (!name || name.value) return;
  const s = siteOf(url); if (s) name.placeholder = `Nombre del lugar (${s})`;
}
// Por noche → total; si cambian las fechas y el total vino pegado, se recalcula el precio por noche
function calcTotal(fromNight) {
  const n = nightsLabel(), per = parseAmount($('oNight').value), tot = parseAmount($('oTotal').value);
  if (fromNight) { stayOrig = null; $('oConv').hidden = true; }
  if (!n) return;
  if (per > 0 && (fromNight || !stayOrig)) $('oTotal').value = Math.round(per * n * 100) / 100;
  else if (tot > 0) $('oNight').value = Math.round(tot / n * 100) / 100;
}
function stayTotalTyped() {
  stayOrig = null; $('oConv').hidden = true;
  const n = sheetNights(), tot = parseAmount($('oTotal').value);
  if (n && tot > 0) $('oNight').value = Math.round(tot / n * 100) / 100;
}
async function stayClip() {
  let txt = '';
  try { txt = await navigator.clipboard.readText(); } catch {}
  if (txt) { $('oPaste').value = txt; return stayPasted(true); }
  $('oPaste').focus(); toast('Mantén presionado el cuadro → Pegar');
}
function stayPasted(now) {
  clearTimeout(pasteTimer);
  if (!now) { pasteTimer = setTimeout(() => stayPasted(true), 300); return; }
  const raw = $('oPaste')?.value.trim(); if (!raw) return;
  const t = tripOf(sheetTrip), p = parseStay(raw, t?.start ? parseDate(t.start) : today()), got = [];
  const set = (id, val) => { if (val != null && val !== '' && $(id)) $(id).value = val; };
  if (p.url) { set('oUrl', p.url); guessSite(p.url); got.push('enlace'); }
  if (p.name) { set('oName', p.name); got.push('nombre'); }
  if (p.checkIn) { set('oIn', p.checkIn); set('oOut', p.checkOut || ''); got.push('fechas'); }
  if (p.inTime) set('oInT', p.inTime);
  if (p.outTime) set('oOutT', p.outTime);
  if (p.code) { set('oCode', p.code); got.push('código'); }
  if (p.address) { set('oAddr', p.address); got.push('dirección'); }
  if (p.rating) set('oRating', p.rating);
  nightsLabel();
  if (p.total) { got.push('total'); setTotal(p.total, p.cur); }
  const list = got.length > 1 ? `${got.slice(0, -1).join(', ')} y ${got.at(-1)}` : got[0];
  $('oFilled').textContent = got.length ? `✨ Listo: ${list}. Revísenlo antes de guardar.` : 'No reconocí nada en ese texto. Llénenlo a mano o peguen el correo completo.';
  if (!got.length) warn('Estadía: texto pegado sin datos reconocidos', 'booking', { largo: raw.length, airbnb: /airbnb|abnb/i.test(raw) });
}
// El total en otra moneda se convierte a la de Ajustes (como los gastos del viaje) y se guarda el original
async function setTotal(total, cur) {
  const home = S.settings.currency || 'USD', t = tripOf(sheetTrip), conv = $('oConv');
  if (cur === '$') cur = ['MXN', 'COP', 'CLP', 'ARS'].includes(home) ? home : ['MXN', 'COP', 'CLP', 'ARS'].includes(t?.currency) ? t.currency : 'USD';
  const done = () => { const n = sheetNights(), v = parseAmount($('oTotal').value); if (n && v > 0) $('oNight').value = Math.round(v / n * 100) / 100; };
  if (!cur || cur === home) { stayOrig = null; conv.hidden = true; $('oTotal').value = total; return done(); }
  conv.hidden = false; conv.textContent = 'Buscando el tipo de cambio…';
  let rate = 0; try { rate = await rateFor(cur); } catch {}
  if (!$('oTotal')) return; // cerraron la hoja
  if (!rate) { stayOrig = null; $('oTotal').value = total; conv.textContent = `⚠️ El total viene en ${cur} y no se pudo traer el tipo de cambio: pónganlo en ${home} antes de guardar.`; return; }
  stayOrig = { cur, amount: total, rate };
  $('oTotal').value = Math.round(total * rate * 100) / 100;
  conv.textContent = `${fmtCur(total, cur)} convertido a ${home} (1 ${cur} = ${fmtMoney(rate)}, tipo de cambio de hoy)`;
  done();
}
// La reserva que se crea en 🎫 Reservas al marcar «Reservamos esta»
const bookingOf = (o, t) => {
  const a = o.checkIn || t.start, b = o.checkOut || t.end;
  return { kind: '🏨', name: o.name, code: o.code || '', when: a ? `${a}T${o.inTime || '15:00'}` : '', until: b ? `${b}T${o.outTime || '11:00'}` : '', address: o.address || '', stayId: o.id };
};
function saveStay(tripId, optId) {
  const t = tripOf(tripId); if (!t) return warn('saveStay sin viaje', 'booking', { tripId });
  const url = $('oUrl').value.trim(), name = $('oName').value.trim() || siteOf(url);
  if (!name) return toast('Pon el nombre o el enlace');
  const checkIn = $('oIn').value, checkOut = $('oOut').value;
  if (checkIn && checkOut && checkOut <= checkIn) return toast('La salida tiene que ser después de la llegada');
  const fields = { name, url: safeUrl(url), site: siteOf(url), checkIn, checkOut, inTime: $('oInT').value, outTime: $('oOutT').value,
    perNight: parseAmount($('oNight').value) || 0, total: parseAmount($('oTotal').value) || 0, orig: stayOrig,
    rating: parseFloat(String($('oRating').value).replace(',', '.')) || 0, code: $('oCode').value.trim(), address: $('oAddr').value.trim(), notes: $('oNotes').value.trim() };
  if (!optId) {
    const opt = { id: newId(), ...fields, votes: { [uid()]: true }, booked: false, by: uid(), createdAt: Date.now() };
    write(updateDoc(ref('trips', tripId), { stays: [...(t.stays || []), opt] }));
    closeSheet(); toast('Opción guardada. ¡Que vote tu pareja!'); return;
  }
  const o = (t.stays || []).find(x => x.id === optId); if (!o) { closeSheet(); return warn('saveStay: la opción ya no existe', 'booking'); }
  const nu = { ...o, ...fields }, batch = writeBatch(db), upd = { stays: t.stays.map(x => x.id === optId ? nu : x) };
  // Si ya estaba reservada, se actualizan también su reserva y su gasto
  if (o.booked && o.bookingId) upd.bookings = (t.bookings || []).map(b => b.id === o.bookingId ? { ...b, ...bookingOf(nu, t) } : b);
  if (o.booked && o.expenseId && S.data.expenses.some(e => e.id === o.expenseId) && (nu.total !== o.total || nu.name !== o.name) && nu.total > 0)
    batch.update(ref('expenses', o.expenseId), { amount: nu.total, desc: `Hospedaje: ${nu.name}`, ...(nu.orig ? { orig: nu.orig } : {}) });
  batch.update(ref('trips', tripId), upd);
  write(batch.commit()); closeSheet(); toast(o.booked ? 'Cambios guardados (también en Reservas y Gastos)' : 'Cambios guardados');
}
// Compartido desde la app de Airbnb (Android): se guarda en el próximo viaje
function stayFromShare(text, tries = 0) {
  if (!S.data.trips?.length && tries < 15) return setTimeout(() => stayFromShare(text, tries + 1), 400);
  const now = todayKey(), up = (S.data.trips || []).filter(t => !t.end || t.end >= now).sort((a, b) => (a.start || '9').localeCompare(b.start || '9'));
  if (!up.length) { window.go('s-trips'); return toast('Primero creen el viaje en Viajes y después compartan el alojamiento otra vez'); }
  window.__sharedStay = text;
  if (up.length === 1) return stayToTrip(up[0].id);
  openSheet(`<div class="stack"><h2>🏨 ¿Para cuál viaje?</h2>${up.map(t => `<button class="btn ghost" onclick="stayToTrip('${t.id}')">${esc(t.name)}${t.start ? ` · ${fmtShort(parseDate(t.start))}` : ''}</button>`).join('')}</div>`);
}
function stayToTrip(id) {
  const text = window.__sharedStay || ''; window.__sharedStay = null;
  closeSheet(); window.openTrip(id); window.tripTab('stays');
  setTimeout(() => openStay(id, '', text), 250);
}

/* ---------- Vuelos ---------- */
export function renderFlights(t) {
  const g = guests(t), opts = sortOpts(t.flights || []);
  const hasFrom = t.origin || t.originCode;
  paint('tripBody', `
    <div class="glass stack"><span class="label">${icon('plane')} Buscar vuelos</span>
      ${hasFrom && t.dest ? `<p class="small muted" style="margin:0">${esc(t.originCode || t.origin)} → ${esc(t.destCode || t.dest)} · ${plural(g, 'persona', 'personas')}</p>
        ${linkGrid(flightLinks(t))}${!(t.originCode && t.destCode) ? '<p class="tiny muted" style="margin:0">Con los códigos de aeropuerto (ej. SJO, LIR) también aparecen Skyscanner y Kayak.</p>' : ''}`
      : `<p class="small muted" style="margin:0">Pon desde dónde salen y el destino para buscar vuelos.</p>`}
      <button class="btn ghost small" onclick="editTrip()">Editar viaje</button></div>
    <div class="row"><h2>Opciones (${opts.length})</h2><div class="row" style="gap:6px">${opts.length > 1 ? `<button class="link" onclick="toggleCompare('flights')">${compare.flights ? 'Ver tarjetas' : 'Comparar'}</button>` : ''}
      <button class="btn small" onclick="openFlight('${t.id}')">${icon('plus')} Guardar opción</button></div></div>
    ${compare.flights && opts.length > 1 ? compareTable(opts, o => [o.airline, o.total ? fmtMoney(o.total) : '—', o.total ? fmtMoney(o.total / g) : '—', o.stops === 0 ? 'Directo' : o.stops ? `${o.stops} esc.` : '—', likes(o).length])
      : opts.length ? opts.map(o => `<div class="glass stack">
      <div class="row"><div class="grow"><h2 style="font-size:16px">${safeUrl(o.url) ? `<a href="${esc(o.url)}" target="_blank" rel="noopener" style="color:inherit">${esc(o.airline)} ↗</a>` : esc(o.airline)}</h2>
        <span class="small muted">${[o.stops === 0 ? 'Directo' : o.stops ? plural(o.stops, 'escala', 'escalas') : '', o.site].filter(Boolean).join(' · ')}</span></div>
        ${o.booked ? '<span class="pill ok">Comprado</span>' : ''}</div>
      ${o.out || o.back ? `<div class="small">${o.out ? `Ida: ${esc(o.out)}` : ''}${o.out && o.back ? '<br>' : ''}${o.back ? `Vuelta: ${esc(o.back)}` : ''}</div>` : ''}
      ${o.total ? `<div class="row"><div><div class="money grad-text" style="font-size:24px">${fmtMoney(o.total)}</div><div class="tiny muted">${fmtMoney(o.total / g)} por persona</div></div>${budgetPill(t, o)}</div>` : ''}
      ${o.notes ? `<p class="small" style="margin:0">${esc(o.notes)}</p>` : ''}
      ${voteRow(t, 'flights', o)}
      <div class="grid2"><button class="btn ${o.booked ? 'ghost' : ''} small" style="width:100%" onclick="bookOpt('${t.id}','flights','${o.id}')">${o.booked ? 'Quitar compra' : `${icon('check')} Compramos este`}</button>
        <button class="btn ghost small" style="width:100%" onclick="delOpt('${t.id}','flights','${o.id}')">${icon('trash')} Quitar</button></div></div>`).join('')
      : '<div class="glass center muted small">Guarden aquí los vuelos que encuentren para compararlos.</div>'}`);
  loadPhotos($('tripBody'));
}
function openFlight(tripId) {
  openSheet(`<div class="stack"><h2>Guardar vuelo</h2>
    <input id="fUrl" type="url" placeholder="Enlace (opcional)" aria-label="Enlace">
    <input id="fAirline" placeholder="Aerolínea" maxlength="50" aria-label="Aerolínea">
    <input id="fOut" placeholder="Ida: ej. 20 dic 6:30 am → 8:00 am" maxlength="60" aria-label="Ida">
    <input id="fBack" placeholder="Vuelta: ej. 23 dic 5:00 pm → 6:30 pm" maxlength="60" aria-label="Vuelta">
    <div class="grid2"><div><label class="f" for="fTotal">Precio total</label><input id="fTotal" inputmode="decimal"></div>
      <div><label class="f" for="fStops">Escalas</label><select id="fStops"><option value="0">Directo</option><option value="1">1</option><option value="2">2 o más</option></select></div></div>
    <textarea id="fNotes" maxlength="200" placeholder="Notas: incluye maleta, horario cómodo…" style="min-height:70px" aria-label="Notas"></textarea>
    <button class="btn" onclick="saveFlight('${tripId}')">Guardar opción</button></div>`);
}
function saveFlight(tripId) {
  const t = tripOf(tripId), url = $('fUrl').value.trim(), airline = $('fAirline').value.trim() || siteOf(url);
  if (!airline) return toast('Pon la aerolínea o el enlace');
  const opt = { id: newId(), airline, url: safeUrl(url), site: siteOf(url), out: $('fOut').value.trim(), back: $('fBack').value.trim(),
    total: parseAmount($('fTotal').value) || 0, stops: Number($('fStops').value), notes: $('fNotes').value.trim(),
    votes: { [uid()]: true }, booked: false, by: uid(), createdAt: Date.now() };
  write(updateDoc(ref('trips', tripId), { flights: [...(t.flights || []), opt] }));
  closeSheet(); toast('Opción guardada');
}

/* ---------- Comunes ---------- */
function compareTable(opts, row) {
  const head = ['Opción', 'Total', 'Por persona', opts[0].airline !== undefined ? 'Escalas' : 'Nota', '👍'];
  return `<div class="glass" style="overflow-x:auto;padding:10px"><table style="width:100%;border-collapse:collapse;font-size:13px;font-variant-numeric:tabular-nums">
    <thead><tr>${head.map(h => `<th style="text-align:left;padding:8px 6px;color:var(--muted);font-weight:600;white-space:nowrap">${h}</th>`).join('')}</tr></thead>
    <tbody>${opts.map(o => `<tr style="border-top:1px solid var(--line)">${row(o).map((c, i) => `<td style="padding:10px 6px;${i ? 'white-space:nowrap' : 'font-weight:600'}">${esc(c)}${i === 0 && o.booked ? ' ✓' : ''}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
}
function toggleCompare(k) { compare[k] = !compare[k]; window.tripTab(k === 'stays' ? 'stays' : 'flights'); }
function optVote(tripId, kind, id, val) {
  const t = tripOf(tripId);
  write(updateDoc(ref('trips', tripId), { [kind]: (t[kind] || []).map(o => o.id === id ? { ...o, votes: { ...(o.votes || {}), [uid()]: val } } : o) }));
}
async function delOpt(tripId, kind, id) {
  const t = tripOf(tripId), o = (t?.[kind] || []).find(x => x.id === id);
  if (!o) return warn('delOpt: la opción ya no existe', 'booking', { kind });
  if (!await ask(o.booked ? `¿Quitar esta opción? También se borra su gasto${o.bookingId ? ' y su reserva en 🎫 Reservas' : ''}.` : '¿Quitar esta opción?')) return;
  const t2 = tripOf(tripId) || t, batch = writeBatch(db), upd = { [kind]: (t2[kind] || []).filter(x => x.id !== id) };
  if (o.expenseId) batch.delete(ref('expenses', o.expenseId));
  if (o.bookingId) upd.bookings = (t2.bookings || []).filter(b => b.id !== o.bookingId);
  batch.update(ref('trips', tripId), upd);
  write(batch.commit());
}
// Marcar como reservado crea el gasto en Gastos (pagado por quien lo marca, mitad y mitad) y, si es hospedaje, su
// reserva en 🎫 Reservas (llegada, salida, código, dirección). Desmarcar borra los dos.
async function bookOpt(tripId, kind, id) {
  const t = tripOf(tripId), o = (t[kind] || []).find(x => x.id === id); if (!o) return warn('bookOpt: la opción ya no existe', 'booking', { kind });
  const batch = writeBatch(db);
  if (o.booked) {
    if (!await ask(`¿Quitar la reserva? Se borra el gasto que se había agregado${o.bookingId ? ' y su reserva en 🎫 Reservas' : ''}.`)) return;
    const t2 = tripOf(tripId) || t, upd = { [kind]: (t2[kind] || []).map(x => x.id === id ? { ...x, booked: false, expenseId: null, bookingId: null } : x) };
    if (o.expenseId) batch.delete(ref('expenses', o.expenseId));
    if (o.bookingId) upd.bookings = (t2.bookings || []).filter(b => b.id !== o.bookingId);
    batch.update(ref('trips', tripId), upd);
    write(batch.commit()); return;
  }
  let expenseId = null;
  if (o.total > 0 && await ask(`¿Agregar ${fmtMoney(o.total)} a Gastos, pagado por ti y dividido mitad y mitad? (Luego se puede cambiar en Gastos)`)) {
    const er = newRef('expenses'); expenseId = er.id;
    batch.set(er, { desc: `${kind === 'stays' ? 'Hospedaje' : 'Vuelo'}: ${o.name || o.airline}`, amount: o.total, paidBy: uid(), split: 'half',
      cat: '✈️', date: todayKey(), tripId, createdAt: Date.now(), by: uid(), ...(o.orig ? { orig: o.orig } : {}) });
  }
  const t2 = tripOf(tripId) || t, upd = {};
  let bookingId = null;
  if (kind === 'stays') { bookingId = newId(); upd.bookings = [...(t2.bookings || []), { id: bookingId, by: uid(), phone: '', note: '', ...bookingOf(o, t2) }]; }
  upd[kind] = (t2[kind] || []).map(x => x.id === id ? { ...x, booked: true, expenseId, bookingId } : x);
  batch.update(ref('trips', tripId), upd);
  write(batch.commit()); toast(kind === 'stays' ? '¡Reservado! También quedó en 🎫 Reservas' : '¡Comprado!'); celebrate();
}

expose({ openStay, guessSite, calcTotal, stayTotalTyped, stayClip, stayPasted, saveStay, stayFromShare, stayToTrip, openFlight, saveFlight, toggleCompare, optVote, delOpt, bookOpt });
