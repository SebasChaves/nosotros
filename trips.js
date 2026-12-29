// Viajes: itinerario por día, ideas, pendientes antes de salir, reservas, maleta, presupuesto (unido a Gastos y a una
// alcancía), diario con resumen y clima. La lista tiene dos vistas: sus viajes y «Por conocer» (trips-dreams.js).
// Doc trips/<id>: name, dest, start, end, guests, budget, currency?, goalId?, dreamId?, geo?, plan[], ideas[], todo[],
// bookings[], packing[], stays[], flights[], journal[], budgetPlan[], savedMoment? (pestañas extra en trips-extra.js).
import { setDoc, updateDoc, deleteDoc, writeBatch } from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-firestore.js';
import { $, S, esc, icon, paint, on, expose, toast, openSheet, closeSheet, write, ref, newRef, go, undoBar, softDelete, warn, partnerUid,
         parseDate, today, todayKey, daysBetween, fmtShort, fmtDay, dayKey, whenText, fmtMoney, nameOf, plural, uid, ask, db, loadPhotos, thumbId } from './core.js';
import { PACKING_TPL, CURRENCIES } from './data.js';
import { renderIdeas, renderTodo, renderBookings, renderJournal, loadWeather, weatherHTML, weatherPack, wxDay, todoLeft } from './trips-extra.js';
import { dreamsHTML, afterDreams, dreamsPending } from './trips-dreams.js';
import { backBar } from './lists.js';
import { parseAmount, catOf, fmtCur, pendBanner, tripFabOff } from './money.js';
import { renderStays, renderFlights } from './booking.js';
import { songChip, songOptions } from './music.js';

// Opciones que guardó tu pareja y que tú aún no votas
const pendingVotes = (t, k) => { const n = (t[k] || []).filter(o => o.votes?.[uid()] === undefined).length; return n ? `<b class="dot">${n}</b>` : ''; };

let current = null, tab = 'plan', pendingTrip = null;
const trip = () => S.data.trips.find(t => t.id === current);
const newId = () => Math.random().toString(36).slice(2, 10);
const tripSpent = t => S.data.expenses.filter(e => e.tripId === t.id && e.type !== 'settle').reduce((s, e) => s + e.amount, 0);
const tripDays = t => {
  if (!t.start) return [];
  const s = parseDate(t.start), e = t.end ? parseDate(t.end) : s, out = [];
  for (let d = s; d <= e && out.length < 60; d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1)) out.push(dayKey(d));
  return out;
};

// ¿Están de viaje hoy? Y qué día del viaje es (1 = el de la ida)
export const tripOn = (t, k = todayKey()) => !!t.start && t.start <= k && (t.end || t.start) >= k;
const dayNum = (t, k) => daysBetween(parseDate(t.start), parseDate(k)) + 1;
const nVotes = t => ['stays', 'flights'].reduce((s, k) => s + (t[k] || []).filter(o => o.votes?.[uid()] === undefined).length, 0);

/* ---------- Lista de viajes ---------- */
function renderTrips() {
  const now = today(), tk = todayKey();
  const items = [...S.data.trips].sort((a, b) => (a.start || '9').localeCompare(b.start || '9'));
  const nowOn = items.filter(t => tripOn(t, tk)), upcoming = items.filter(t => !tripOn(t, tk) && (!t.end || parseDate(t.end) >= now)),
    past = items.filter(t => t.end && parseDate(t.end) < now).reverse();
  // Cada tarjeta dice cómo va: maleta, pendientes, gasto contra presupuesto y opciones por votar (o, si ya pasó, el diario)
  const card = t => {
    const left = t.start ? daysBetween(now, parseDate(t.start)) : null, on = tripOn(t, tk), ended = t.end && t.end < tk;
    const pk = t.packing || [], spent = tripSpent(t), nv = nVotes(t), nj = (t.journal || []).length;
    const bits = ended ? [spent && `💸 ${fmtMoney(spent)}`, nj && `📔 ${plural(nj, 'recuerdo', 'recuerdos')}`]
      : [pk.length && `🧳 ${pk.filter(p => p.done).length}/${pk.length}`, !on && todoLeft(t) && `✅ ${todoLeft(t)} por hacer`,
        (spent || t.budget) && `💸 ${fmtMoney(spent)}${t.budget ? ` de ${fmtMoney(t.budget)}` : ''}`, nv && `🗳️ ${nv} por votar`];
    const pill = on ? `<span class="pill hot">Día ${dayNum(t, tk)} de ${tripDays(t).length}</span>` : left !== null && left >= 0 ? `<span class="pill hot">${whenText(left)}</span>` : '';
    return `<button class="tile ${on ? 'trip-now' : ''}" style="min-height:0;width:100%" onclick="openTrip('${t.id}')">
      <div class="row"><b>${esc(t.name)}</b>${pill}</div>
      <span class="sub">${esc(t.dest || '')}${t.start ? ` · ${fmtShort(parseDate(t.start))}${t.end ? ' – ' + fmtShort(parseDate(t.end)) : ''}` : ''}</span>
      ${bits.some(Boolean) ? `<span class="tiny muted">${bits.filter(Boolean).join(' · ')}</span>` : ''}
      ${!ended && t.budget ? `<div class="progress" style="height:5px"><i style="width:${Math.min(100, Math.round(spent / t.budget * 100))}%"></i></div>` : ''}</button>`;
  };
  const nd = S.data.dreams.filter(d => !d.went).length, dp = dreamsPending();
  const seg = `<div class="seg"><button class="${view === 'trips' ? 'on' : ''}" onclick="tripsView('trips')">Sus viajes</button><button class="${view === 'dreams' ? 'on' : ''}" onclick="tripsView('dreams')">Por conocer${nd ? ' · ' + nd : ''}${dp ? `<b class="dot">${dp}</b>` : ''}</button></div>`;
  if (view === 'dreams') { paint('s-trips', `${backBar('Viajes', 's-more', `<button class="btn small" onclick="newTrip()">${icon('plus')} Viaje</button>`)}${seg}${dreamsHTML()}`); afterDreams($('s-trips')); return; }
  // Viaje que salió de «Por conocer» y ya terminó: ese lugar pasa a «Ya fueron»
  for (const t of past) if (t.dreamId) { const d = S.data.dreams.find(x => x.id === t.dreamId); if (d && !d.went) write(updateDoc(ref('dreams', d.id), { went: Date.now() })); }
  paint('s-trips', `${backBar('Viajes', 's-more', `<button class="btn small" onclick="newTrip()">${icon('plus')} Viaje</button>`)}${seg}
    ${nowOn.length ? `<span class="label">✈️ De viaje ahora</span>${nowOn.map(card).join('')}${upcoming.length ? '<span class="label">Próximos</span>' : ''}` : ''}
    ${upcoming.length ? upcoming.map(card).join('') : nowOn.length ? '' : `<div class="glass center stack"><div style="font-size:42px">✈️</div><p class="muted" style="margin:0">Planeen su próximo viaje: itinerario, maleta y presupuesto en un solo lugar.</p>
      <button class="btn" onclick="newTrip()">Planear un viaje</button></div>`}
    ${past.length ? `<span class="label">Viajes pasados</span>${past.map(card).join('')}` : ''}`);
}
let view = 'trips';
function tripsView(v) { view = v; renderTrips(); }
window.renderTripsList = () => renderTrips();
let editing = null, fromDream = null;
function tripForm(t = {}) {
  editing = t.id || null;
  openSheet(`<div class="stack"><h2>${editing ? 'Editar viaje' : 'Nuevo viaje'}</h2>
    <input id="tName" placeholder="Nombre del viaje" maxlength="50" aria-label="Nombre" value="${esc(t.name || '')}">
    <input id="tDest" placeholder="Destino (ej. Tamarindo, Costa Rica)" maxlength="60" aria-label="Destino" value="${esc(t.dest || '')}">
    <div class="grid2"><div><label class="f" for="tStart">Ida</label><input type="date" id="tStart" value="${esc(t.start || '')}"></div>
      <div><label class="f" for="tEnd">Vuelta</label><input type="date" id="tEnd" value="${esc(t.end || '')}"></div></div>
    <div class="grid2"><div><label class="f" for="tGuests">Personas</label><input id="tGuests" type="number" min="1" max="16" inputmode="numeric" value="${esc(t.guests || 2)}"></div>
      <div><label class="f" for="tBudget">Presupuesto</label><input id="tBudget" inputmode="decimal" placeholder="Opcional" value="${t.budget ? esc(t.budget) : ''}"></div></div>
    <div><label class="f" for="tCur">Moneda del destino</label><select id="tCur">${CURRENCIES.map(([k, l]) => `<option value="${k}" ${(t.currency || S.settings.currency || 'USD') === k ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></div>
    ${S.data.songs.length ? `<div><label class="f" for="tSong">🎵 La canción de este viaje (opcional)</label><select id="tSong">${songOptions(t.song)}</select></div>` : ''}
    ${!t.goalId ? `<label class="check"><input type="checkbox" id="tGoal" ${editing ? '' : 'checked'}> 🐷 Abrir una alcancía para este viaje (meta = presupuesto)</label>` : ''}
    <span class="label" style="margin-top:6px">Para buscar vuelos (opcional)</span>
    <input id="tOrigin" placeholder="Salen desde (ej. San José)" maxlength="60" aria-label="Ciudad de salida" value="${esc(t.origin || '')}">
    <div class="grid2"><input id="tOCode" placeholder="Aeropuerto salida (SJO)" maxlength="3" autocapitalize="characters" aria-label="Código aeropuerto de salida" value="${esc(t.originCode || '')}">
      <input id="tDCode" placeholder="Aeropuerto llegada (LIR)" maxlength="3" autocapitalize="characters" aria-label="Código aeropuerto de llegada" value="${esc(t.destCode || '')}"></div>
    <button class="btn" onclick="saveTrip()">${editing ? 'Guardar cambios' : 'Crear viaje'}</button></div>`);
}
function newTrip() { fromDream = null; tripForm(); }
// Desde «Por conocer»: el formulario con nombre, destino y presupuesto ya puestos
// Desde los días libres del calendario: el viaje con esas fechas
function newTripDates(start, end) { go('s-trips'); fromDream = null; tripForm({ name: '', start, end }); }
function newTripFrom(d) { tripForm({ name: d.name, dest: d.dest, budget: d.budget }); fromDream = d; }
function editTrip() { tripForm(trip()); }
function saveTrip() {
  const name = $('tName').value.trim(), start = $('tStart').value, end = $('tEnd').value;
  if (!name) return toast('Ponle nombre al viaje');
  if (start && end && end < start) return toast('La vuelta no puede ser antes de la ida');
  const code = v => v.trim().toUpperCase().replace(/[^A-Z]/g, '').slice(0, 3);
  const fields = { name, dest: $('tDest').value.trim(), start, end, budget: parseAmount($('tBudget').value) || 0,
    guests: Math.min(16, Math.max(1, parseInt($('tGuests').value, 10) || 2)), origin: $('tOrigin').value.trim(),
    originCode: code($('tOCode').value), destCode: code($('tDCode').value), currency: $('tCur').value, ...($('tSong') ? { song: $('tSong').value || null } : {}) };
  const wantGoal = $('tGoal')?.checked && fields.budget > 0;
  if ($('tGoal')?.checked && !fields.budget) return toast('Pongan un presupuesto para la alcancía (o desmárquenla)');
  const r = editing ? ref('trips', editing) : newRef('trips'), b = writeBatch(db);
  if (wantGoal) { const gid = 'g-' + Date.now(); b.set(ref('money', gid), { kind: 'goal', name, emoji: '✈️', target: fields.budget, saved: 0, at: Date.now(), by: uid(), log: [], tripId: r.id }); fields.goalId = gid; }
  if (editing) {
    const old = trip(); if (old?.goalId && fields.budget && fields.budget !== old.budget) b.update(ref('money', old.goalId), { target: fields.budget });
    if (old?.dest !== fields.dest) fields.geo = null; // el clima se vuelve a buscar con el destino nuevo
    b.update(r, fields); write(b.commit()); closeSheet(); toast('Viaje actualizado'); return;
  }
  const fd = fromDream; fromDream = null;
  b.set(r, { ...fields, plan: [], packing: [], stays: [], flights: [], ideas: [], todo: [], bookings: [], journal: [], createdAt: Date.now(), by: uid(), ...(fd ? { dreamId: fd.dreamId, geo: fd.geo } : {}) });
  if (fd?.dreamId) b.update(ref('dreams', fd.dreamId), { tripId: r.id });
  write(b.commit());
  pendingTrip = r.id; closeSheet(); openTrip(r.id);
  if (wantGoal) toast('Viaje creado con su alcancía 🐷');
}

/* ---------- Detalle ---------- */
// De viaje: abre el Plan en el día de hoy. Ya terminó: abre el Diario. day (AAAA-MM-DD) abre el Plan en ese día
// (desde el calendario o Inicio).
let focusDay = null;
function openTrip(id, day) {
  current = id; const t = trip(), tk = todayKey();
  tab = !day && t?.end && t.end < tk ? 'diary' : 'plan';
  focusDay = day || (t && tripOn(t, tk) ? tk : null);
  go('s-trip'); renderTrip();
}
function renderTrip() {
  const t = trip();
  if (!t) { if (current !== pendingTrip && $('s-trip').classList.contains('active')) go('s-trips'); return; }
  const left = t.start ? daysBetween(today(), parseDate(t.start)) : null;
  if (!$('tripBody')) $('s-trip').innerHTML = `<div id="tripHead" class="stack"></div><div id="tripBody" class="stack" style="gap:14px"></div>`;
  paint('tripHead', `${backBar(esc(t.name), 's-trips', `<div class="row" style="gap:8px"><button class="icon-btn" aria-label="Editar viaje" onclick="editTrip()">${icon('gear')}</button><button class="icon-btn" aria-label="Borrar viaje" onclick="delTrip()">${icon('trash')}</button></div>`)}
    <div class="glass center"><div class="small muted">${esc(t.dest || '')}${t.start ? ` · ${fmtShort(parseDate(t.start))}${t.end ? ' – ' + fmtShort(parseDate(t.end)) : ''}` : ''}</div>
      ${left !== null && left > 0 ? `<div class="big grad-text" style="font-size:48px;margin-top:6px">${left}</div><div class="muted">${left === 1 ? 'día' : 'días'} para el viaje</div>` : left !== null && left <= 0 && (!t.end || parseDate(t.end) >= today()) ? `<h2 style="margin-top:6px">¡Están de viaje!</h2>${tripOn(t) ? `<div class="muted">Día ${dayNum(t, todayKey())} de ${tripDays(t).length}</div>` : ''}` : ''}${t.song ? `<div style="margin-top:8px">${songChip(t.song)}</div>` : ''}</div>
    <div class="chips scroll trip-tabs">${TABS.map(([k, l]) => `<button class="chip ${tab === k ? 'on' : ''}" onclick="tripTab('${k}')">${l}${k === 'stays' || k === 'flights' ? pendingVotes(t, k) : k === 'todo' && todoLeft(t) && left !== null && left >= 0 ? `<b class="dot">${todoLeft(t)}</b>` : ''}</button>`).join('')}</div>`);
  ({ plan: renderPlan, ideas: renderIdeas, todo: renderTodo, stays: renderStays, flights: renderFlights, book: renderBookings, pack: renderPack, money: renderBudget, diary: renderJournal }[tab] || renderPlan)(t);
  document.querySelector('.trip-tabs .chip.on')?.scrollIntoView({ inline: 'center', block: 'nearest' });
}
const TABS = [['plan', '🗓️ Plan'], ['ideas', '💡 Ideas'], ['todo', '✅ Antes de salir'], ['stays', '🏨 Estadía'], ['flights', '✈️ Vuelos'], ['book', '🎫 Reservas'], ['pack', '🧳 Maleta'], ['money', '💸 Dinero'], ['diary', '📔 Diario']];
function tripTab(x) { tab = x; renderTrip(); }
// Clima: se pide una vez y se vuelve a pintar el Plan o la Maleta cuando llega
const wxCache = {};
function wx(t) {
  if (!t.start || !(t.dest || t.geo)) return null;
  const key = `${t.id}|${t.start}|${t.end}|${t.dest}`;
  if (!(key in wxCache)) { wxCache[key] = null; loadWeather(t).then(w => { wxCache[key] = w; if (w && current === t.id && (tab === 'plan' || tab === 'pack')) renderTrip(); }).catch(() => {}); }
  return wxCache[key];
}

// Lugar de una actividad: un enlace (Maps, Waze…) se abre tal cual; un texto se busca en Google Maps
const safeUrl = u => /^https?:\/\//i.test(u || '');
const placeHref = s => safeUrl(s) ? s : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(s)}`;
const placeText = s => { if (!safeUrl(s)) return s; try { const h = new URL(s).hostname.replace(/^www\./, ''); return /google|goo\.gl|waze|apple/.test(h) ? 'Abrir en el mapa' : h; } catch { return 'Abrir enlace'; } };
const placeLink = s => s ? `<a href="${esc(placeHref(s))}" target="_blank" rel="noopener" onclick="event.stopPropagation()">📍 ${esc(placeText(s))}</a>` : '';
// Lo de 🎫 Reservas que cae en ese día (llegada y salida del hospedaje, el carro, tours…): sale en el Plan sin copiarlo
const BOOK_IN = { '🏨': ['Llegada a', 'Salida de'], '🚗': ['Recoger', 'Devolver'] };
function bookingsOn(t, d) {
  const out = [];
  for (const b of t.bookings || []) {
    const [a, z] = BOOK_IN[b.kind] || ['', 'Termina:'], k = b.kind || '📄';
    if (b.when?.slice(0, 10) === d) out.push({ b, time: b.when.slice(11, 16), text: `${k} ${a ? a + ' ' : ''}${b.name}` });
    if (b.until?.slice(0, 10) === d && b.until.slice(0, 10) !== b.when?.slice(0, 10)) out.push({ b, time: b.until.slice(11, 16), text: `${k} ${z} ${b.name}` });
  }
  return out;
}
const dayOpts = (days, sel) => [...days, ...(sel && !days.includes(sel) ? [sel] : [])].map(d => `<option value="${d}" ${d === sel ? 'selected' : ''}>${days.includes(d) ? `Día ${days.indexOf(d) + 1} · ` : ''}${fmtShort(parseDate(d))}</option>`).join('');
function renderPlan(t) {
  const days = tripDays(t), plan = t.plan || [], tk = todayKey(), w = wx(t);
  const groups = days.length ? days : [...new Set(plan.map(p => p.date))].sort();
  paint('tripBody', `${weatherHTML(w)}
    <div class="glass stack"><h2>Agregar al itinerario</h2>
      <div class="grid2">${days.length ? `<select id="pDay" aria-label="Día">${dayOpts(days, days.includes(tk) ? tk : '')}</select>` : `<input type="date" id="pDay" aria-label="Día">`}
        <input type="time" id="pTime" aria-label="Hora"></div>
      <input id="pPlace" placeholder="📍 Lugar o enlace de Maps (opcional)" maxlength="300" aria-label="Lugar">
      <div class="add-row"><input id="pText" placeholder="Ej: Tour en lancha" maxlength="80" aria-label="Actividad" onkeydown="if(event.key==='Enter')addPlan()">
        <button class="btn" aria-label="Agregar" onclick="addPlan()">${icon('plus')}</button></div></div>
    ${groups.map((d, i) => {
      const items = [...plan.filter(p => p.date === d).map(p => ({ p, time: p.time, text: p.text })), ...bookingsOn(t, d)].sort((a, b) => (a.time || '99').localeCompare(b.time || '99'));
      const isToday = d === tk, wd = wxDay(w, d);
      return `<div class="glass ${isToday ? 'trip-today' : ''}" id="tday-${d}"><div class="row"><span class="label">${isToday ? '📍 Hoy · ' : ''}Día ${days.length ? days.indexOf(d) + 1 : i + 1} · ${fmtDay(parseDate(d))}</span>${wd ? `<span class="small" style="white-space:nowrap">${wd}</span>` : ''}</div>
        <ul class="list" style="margin-top:6px">${items.length ? items.map(x => x.p ? `<li><b class="num" style="width:46px;font-size:13px">${esc(x.time || '—')}</b>
          <div class="txt" role="button" tabindex="0" style="cursor:pointer" aria-label="Editar ${esc(x.text)}" onclick="editPlan('${x.p.id}')"><span class="main">${esc(x.text)}</span>${x.p.place ? `<span class="sub">${placeLink(x.p.place)}</span>` : ''}</div>
          <button class="del" aria-label="Quitar" onclick="delPlan('${x.p.id}')">${icon('x')}</button></li>`
          : `<li><b class="num" style="width:46px;font-size:13px">${esc(x.time || '—')}</b>
          <div class="txt" role="button" tabindex="0" style="cursor:pointer" onclick="tripTab('book')"><span class="main">${esc(x.text)}</span><span class="sub">🎫 Reserva${x.b.code ? ` · código ${esc(x.b.code)}` : ''}${x.b.address ? ` · ${placeLink(x.b.address)}` : ''}</span></div></li>`).join('')
          : '<li class="empty" style="padding:8px">Día libre</li>'}</ul></div>`;
    }).join('') || '<div class="glass center muted">Pongan fechas al viaje o agreguen actividades</div>'}`);
  // Después de que entra la pantalla; se busca otra vez porque el clima puede volver a pintar el Plan mientras tanto
  if (focusDay) { const k = focusDay; focusDay = null; setTimeout(() => $('tday-' + k)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 380); }
}
function addPlan() {
  const t = trip(), text = $('pText').value.trim(), date = $('pDay').value;
  if (!text || !date) return toast('Escribe la actividad y el día');
  const place = $('pPlace').value.trim();
  write(updateDoc(ref('trips', t.id), { plan: [...(t.plan || []), { id: newId(), date, time: $('pTime').value, text, by: uid(), ...(place ? { place } : {}) }] }));
  $('pText').value = ''; $('pPlace').value = '';
}
// Editar una actividad: texto, día (también moverla a otro), hora y lugar
function editPlan(id) {
  const t = trip(), p = (t?.plan || []).find(x => x.id === id); if (!p) return warn('editPlan: la actividad ya no existe', 'trips');
  const days = tripDays(t);
  openSheet(`<div class="stack"><h2>Editar actividad</h2>
    <input id="epText" maxlength="80" aria-label="Actividad" value="${esc(p.text)}">
    <div class="grid2">${days.length ? `<select id="epDay" aria-label="Día">${dayOpts(days, p.date)}</select>` : `<input type="date" id="epDay" aria-label="Día" value="${esc(p.date)}">`}
      <input type="time" id="epTime" aria-label="Hora" value="${esc(p.time || '')}"></div>
    <input id="epPlace" maxlength="300" placeholder="📍 Lugar o enlace de Maps (opcional)" aria-label="Lugar" value="${esc(p.place || '')}">
    <button class="btn" onclick="savePlan('${id}')">Guardar cambios</button>
    <button class="btn ghost danger" onclick="delPlan('${id}')">${icon('trash')} Quitar del plan</button></div>`);
}
function savePlan(id) {
  const t = trip(), text = $('epText').value.trim(), date = $('epDay').value; if (!t) return warn('savePlan sin viaje', 'trips');
  if (!text || !date) return toast('Escribe la actividad y el día');
  const place = $('epPlace').value.trim();
  write(updateDoc(ref('trips', t.id), { plan: (t.plan || []).map(p => p.id === id ? { ...p, text, date, time: $('epTime').value, place } : p) }));
  closeSheet(); toast('Actividad actualizada');
}
function delPlan(id) {
  const t = trip(), it = (t?.plan || []).find(p => p.id === id); if (!it) return warn('delPlan: la actividad ya no existe', 'trips');
  write(updateDoc(ref('trips', t.id), { plan: t.plan.filter(p => p.id !== id) })); closeSheet();
  undoBar(`Quitaste «${it.text}»`, () => { const n = S.data.trips.find(x => x.id === t.id); if (n) write(updateDoc(ref('trips', n.id), { plan: [...(n.plan || []), it] })); });
}

// Maleta por persona: cada cosa es de los dos (who vacío o 'ambos') o de uno (su uid). El filtro vive en el teléfono.
let packF = '';
const packMatch = p => !packF || (packF === 'ambos' ? !p.who || p.who === 'ambos' : p.who === packF);
const packWhoTxt = w => !w || w === 'ambos' ? '' : w === uid() ? 'tuyo' : `de ${nameOf(w)}`;
function packFilter(v) { packF = packF === v ? '' : v; renderTrip(); }
function renderPack(t) {
  const all = t.packing || [], pack = all.filter(packMatch), p = partnerUid();
  const done = pack.filter(p => p.done).length;
  const have = new Set(all.map(p => p.text.toLowerCase()));
  const fChip = (v, l) => `<button class="chip ${packF === v ? 'on' : ''}" onclick="packFilter('${v}')">${l}</button>`;
  paint('tripBody', `
    <div class="glass stack"><div class="row"><b>${done} de ${pack.length} empacadas</b></div>
      <div class="progress"><i style="width:${pack.length ? Math.round(done / pack.length * 100) : 0}%"></i></div>
      ${all.some(x => x.who && x.who !== 'ambos') ? `<div class="chips scroll">${fChip('', 'Todo')}${fChip(uid(), '🙋 Lo mío')}${p ? fChip(p, `👤 De ${esc(nameOf(p))}`) : ''}${fChip('ambos', '👫 De los dos')}</div>` : ''}
      <div class="add-row"><input id="packText" placeholder="¿Qué hay que llevar?" maxlength="60" aria-label="Cosa para la maleta" onkeydown="if(event.key==='Enter')addPack()">
        <button class="btn" aria-label="Agregar" onclick="addPack()">${icon('plus')}</button></div>
      <select id="packWho" aria-label="¿De quién?"><option value="ambos">👫 De los dos</option><option value="${uid()}" ${packF === uid() ? 'selected' : ''}>🙋 Mío</option>${p ? `<option value="${p}" ${packF === p ? 'selected' : ''}>👤 De ${esc(nameOf(p))}</option>` : ''}</select>
      ${(s => s.length ? `<p class="tiny muted" style="margin:0">Por el clima de allá:</p><div class="chips scroll">${s.map(([e, x]) => `<button class="chip" onclick="addPack('${esc(x)}')">${e} ${esc(x)}</button>`).join('')}</div>` : '')(weatherPack(wx(t)).filter(([, x]) => !have.has(x.toLowerCase())))}
      <div class="chips scroll">${PACKING_TPL.filter(x => !have.has(x.toLowerCase())).map(x => `<button class="chip" onclick="addPack('${esc(x)}')">${icon('plus')} ${esc(x)}</button>`).join('')}</div>
      ${S.data.trips.some(o => o.id !== t.id && (o.packing || []).length) ? `<select aria-label="Copiar la maleta de otro viaje" onchange="copyPack(this.value)"><option value="">🧳 Copiar la maleta de otro viaje…</option>${S.data.trips.filter(o => o.id !== t.id && (o.packing || []).length).map(o => `<option value="${o.id}">${esc(o.name)} (${o.packing.length})</option>`).join('')}</select>` : ''}</div>
    <div class="glass"><ul class="list">${pack.length ? [...pack].sort((a, b) => a.done - b.done).map(p => { const wt = packWhoTxt(p.who); return `<li class="${p.done ? 'done' : ''}">
      <button class="check-btn" aria-label="${p.done ? 'Desmarcar' : 'Marcar empacado'}" onclick="togglePack('${p.id}')">${p.done ? icon('check') : ''}</button>
      <div class="txt" role="button" tabindex="0" style="cursor:pointer" aria-label="Cambiar de quién es" onclick="packOwner('${p.id}')"><span class="main">${esc(p.text)}</span>${wt || p.done && p.doneBy ? `<span class="sub">${[wt && esc(wt), p.done && p.doneBy ? `lo empacó ${esc(nameOf(p.doneBy))}` : ''].filter(Boolean).join(' · ')}</span>` : ''}</div>
      <button class="del" aria-label="Quitar" onclick="delPack('${p.id}')">${icon('x')}</button></li>`; }).join('') : `<li class="empty">${all.length ? 'Nada con este filtro' : 'La maleta está vacía'}</li>`}</ul>
      ${pack.length ? '<p class="tiny muted center" style="margin:6px 0 0">Toca una cosa para cambiar de quién es</p>' : ''}</div>`);
}
function addPack(text) {
  const t = trip(), v = (text ?? $('packText').value).trim(); if (!v) return;
  const who = $('packWho')?.value || 'ambos';
  write(updateDoc(ref('trips', t.id), { packing: [...(t.packing || []), { id: newId(), text: v, done: false, who }] }));
  if (text === undefined) $('packText').value = '';
}
// De los dos → mío → de mi pareja → de los dos
function packOwner(id) {
  const t = trip(), p = partnerUid(); if (!t) return;
  const next = w => !w || w === 'ambos' ? uid() : w === uid() && p ? p : 'ambos';
  write(updateDoc(ref('trips', t.id), { packing: (t.packing || []).map(x => x.id === id ? { ...x, who: next(x.who) } : x) }));
}
// Copia lo de la maleta de otro viaje (sin repetir y sin marcar; cada cosa sigue siendo de quien era)
function copyPack(from) {
  const t = trip(), o = S.data.trips.find(x => x.id === from); if (!t || !o) return;
  const have = new Set((t.packing || []).map(p => p.text.toLowerCase())), add = (o.packing || []).filter(p => !have.has(p.text.toLowerCase())).map(p => ({ id: newId(), text: p.text, done: false, who: p.who || 'ambos' }));
  if (!add.length) return toast('Ya tienen todo lo de esa maleta');
  write(updateDoc(ref('trips', t.id), { packing: [...(t.packing || []), ...add] })); toast(`${add.length} cosas copiadas de «${o.name}» 🧳`);
}
function togglePack(id) {
  const t = trip();
  write(updateDoc(ref('trips', t.id), { packing: (t.packing || []).map(p => p.id === id ? { ...p, done: !p.done, doneBy: p.done ? null : uid() } : p) }));
}
function delPack(id) {
  const t = trip(), it = (t?.packing || []).find(p => p.id === id); if (!it) return warn('delPack: ya no está en la maleta', 'trips');
  write(updateDoc(ref('trips', t.id), { packing: t.packing.filter(p => p.id !== id) }));
  undoBar(`Quitaste «${it.text}» de la maleta`, () => { const n = S.data.trips.find(x => x.id === t.id); if (n) write(updateDoc(ref('trips', n.id), { packing: [...(n.packing || []), it] })); });
}

function renderBudget(t) {
  const spent = tripSpent(t), pct = t.budget ? Math.min(100, Math.round(spent / t.budget * 100)) : 0;
  const ex = S.data.expenses.filter(e => e.tripId === t.id && e.type !== 'settle').sort((a, b) => b.date.localeCompare(a.date));
  // Lo reservado en 🏨 Estadía y ✈️ Vuelos (cada estadía con su total; su gasto ya cuenta en «Gastado»)
  const res = k => (t[k] || []).filter(o => o.booked).reduce((s, o) => s + (o.total || 0), 0), hs = res('stays'), fl = res('flights');
  const nStays = (t.stays || []).filter(o => o.booked).length;
  paint('tripBody', `
    <div class="glass stack"><div class="row"><span class="label">Gastado</span><span class="label">Presupuesto</span></div>
      <div class="row"><span class="money grad-text" style="font-size:28px">${fmtMoney(spent)}</span><b class="num">${t.budget ? fmtMoney(t.budget) : '—'}</b></div>
      ${t.budget ? `<div class="progress"><i style="width:${pct}%"></i></div><p class="small muted" style="margin:0">${spent > t.budget ? `Se pasaron por ${fmtMoney(spent - t.budget)}` : `Les quedan ${fmtMoney(t.budget - spent)}`}</p>` : ''}
      ${hs || fl ? `<p class="small muted" style="margin:0">Reservado: ${[hs ? `<button class="link" style="padding:0" onclick="tripTab('stays')">🏨 ${nStays > 1 ? `${nStays} estadías` : 'hospedaje'} ${fmtMoney(hs)}</button>` : '', fl ? `<button class="link" style="padding:0" onclick="tripTab('flights')">✈️ vuelos ${fmtMoney(fl)}</button>` : ''].filter(Boolean).join(' · ')}</p>` : ''}
      <div class="add-row"><input id="tBudgetEdit" inputmode="decimal" placeholder="${t.budget ? 'Cambiar presupuesto' : 'Poner presupuesto'}" aria-label="Presupuesto">
        <button class="btn" aria-label="Guardar presupuesto" onclick="setBudget()">${icon('check')}</button></div></div>
    ${planBox(t, hs, fl)}
    ${goalBox(t)}
    <button class="btn" onclick="quickSpend({tripId:'${t.id}'})">${icon('plus')} Anotar gasto del viaje</button>
    <div class="row" style="justify-content:center;gap:18px;flex-wrap:wrap"><button class="link" onclick="openExpense({tripId:'${t.id}',cat:'✈️'})">Con más detalle</button>${tripOn(t) ? `<button class="link" onclick="tripFab('${t.id}')">${tripFabOff(t.id) ? 'Mostrar' : 'Esconder'} el botón flotante</button>` : ''}</div>
    ${pendBanner()}
    <div class="glass"><ul class="list">${ex.length ? ex.map(e => `<li><span style="font-size:20px">${e.pending ? '🕓' : catOf(e.cat)[0]}</span><div class="txt" role="button" tabindex="0" style="cursor:pointer" onclick="openExpense({id:'${e.id}'})">${esc(e.desc)}<span class="sub">${fmtShort(parseDate(e.date))} · pagó ${esc(nameOf(e.paidBy))}</span></div>
      <b class="num">${fmtMoney(e.amount)}${e.orig ? `<small class="muted" style="display:block;font-weight:500">${esc(fmtCur(e.orig.amount, e.orig.cur))}</small>` : ''}</b></li>`).join('') : '<li class="empty">Los gastos de este viaje aparecen aquí y también en Gastos</li>'}</ul></div>`);
}
// Desglose del presupuesto (solo el plan, no se liga a los gastos): budgetPlan[] = { id, e, name, amount, note? }.
// 🏨 y ✈️ muestran al lado lo ya reservado en Estadía y Vuelos.
const BP_SUG = [['🏨', 'Hospedaje'], ['✈️', 'Vuelos'], ['🍽️', 'Comida'], ['🚗', 'Transporte'], ['🎟️', 'Actividades'], ['🛍️', 'Compras'], ['📦', 'Otro']];
const BP_EMO = ['🏨', '✈️', '🍽️', '🚗', '⛽', '🎟️', '🛍️', '🎁', '🏖️', '🍹', '💊', '📦'];
function planBox(t, hs, fl) {
  const bp = t.budgetPlan || [], sum = bp.reduce((s, x) => s + (x.amount || 0), 0), have = new Set(bp.map(x => x.name.toLowerCase()));
  const resOf = x => x.e === '🏨' ? hs : x.e === '✈️' ? fl : 0;
  const left = t.budget - sum;
  return `<div class="glass stack"><div class="row"><span class="label">🧾 ¿En qué lo vamos a gastar?</span>${sum ? `<b class="num">${fmtMoney(sum)}</b>` : ''}</div>
    ${bp.length ? `<ul class="list">${bp.map(x => { const r = resOf(x); return `<li><span style="font-size:20px">${x.e}</span>
      <div class="txt" role="button" tabindex="0" style="cursor:pointer" aria-label="Editar ${esc(x.name)}" onclick="bpEdit('${x.id}')"><span class="main">${esc(x.name)}</span>${x.note || r ? `<span class="sub">${[x.note && esc(x.note), r && `reservado ${fmtMoney(r)}${x.amount && r > x.amount ? ` · se pasa por ${fmtMoney(r - x.amount)}` : ''}`].filter(Boolean).join(' · ')}</span>` : ''}</div>
      <b class="num">${x.amount ? fmtMoney(x.amount) : '—'}</b></li>`; }).join('')}</ul>`
      : '<p class="small muted" style="margin:0">Repartan el presupuesto: cuánto para hospedaje, comida, paseos… Toquen una idea para empezar.</p>'}
    ${sum && t.budget ? `<p class="small ${left < 0 ? '' : 'muted'}" style="margin:0">${left > 0 ? `Faltan por repartir ${fmtMoney(left)}` : left < 0 ? `⚠️ El desglose se pasa del presupuesto por ${fmtMoney(-left)}` : '✅ Repartieron todo el presupuesto'}</p>` : ''}
    ${sum && !t.budget ? `<button class="btn ghost" onclick="bpUseSum()">Usar ${fmtMoney(sum)} como presupuesto</button>` : ''}
    <div class="chips scroll">${BP_SUG.filter(([, n]) => !have.has(n.toLowerCase())).map(([e, n]) => `<button class="chip" onclick="bpEdit('', '${e}', '${n}')">${icon('plus')} ${e} ${n}</button>`).join('')}<button class="chip" onclick="bpEdit('')">${icon('plus')} Otra cosa</button></div></div>`;
}
function bpEdit(id, e = '📦', name = '') {
  const t = trip(); if (!t) return warn('bpEdit sin viaje', 'trips');
  const x = id ? (t.budgetPlan || []).find(p => p.id === id) : { e, name, amount: 0, note: '' };
  if (!x) return warn('bpEdit: esa parte del desglose ya no existe', 'trips');
  openSheet(`<div class="stack"><h2>${id ? 'Editar' : 'Agregar al desglose'}</h2>
    <div class="grid2" style="grid-template-columns:90px 1fr"><select id="bpE" aria-label="Emoji">${BP_EMO.map(m => `<option ${m === x.e ? 'selected' : ''}>${m}</option>`).join('')}</select>
      <input id="bpName" maxlength="40" placeholder="¿En qué?" aria-label="En qué" value="${esc(x.name)}"></div>
    <input id="bpAmount" inputmode="decimal" placeholder="¿Cuánto piensan gastar?" aria-label="Monto" value="${x.amount ? esc(x.amount) : ''}">
    <input id="bpNote" maxlength="80" placeholder="Nota (opcional), p. ej. 4 noches en Airbnb" aria-label="Nota" value="${esc(x.note || '')}">
    <button class="btn" onclick="bpSave('${id}')">${id ? 'Guardar cambios' : 'Agregar'}</button>
    ${id ? `<button class="btn ghost danger" onclick="bpDel('${id}')">${icon('trash')} Quitar del desglose</button>` : ''}</div>`);
  setTimeout(() => $(name ? 'bpAmount' : 'bpName')?.focus(), 250);
}
function bpSave(id) {
  const t = trip(); if (!t) return warn('bpSave sin viaje', 'trips');
  const name = $('bpName').value.trim(), raw = $('bpAmount').value.trim(), amount = raw ? parseAmount(raw) : 0;
  if (!name) return toast('Escriban en qué');
  if (!(amount >= 0)) return toast('Monto no válido');
  const it = { e: $('bpE').value, name, amount, note: $('bpNote').value.trim() }, bp = t.budgetPlan || [];
  write(updateDoc(ref('trips', t.id), { budgetPlan: id ? bp.map(p => p.id === id ? { ...p, ...it } : p) : [...bp, { id: newId(), ...it, by: uid() }] }));
  closeSheet();
}
function bpDel(id) {
  const t = trip(), it = (t?.budgetPlan || []).find(p => p.id === id); if (!it) return warn('bpDel: ya no está en el desglose', 'trips');
  write(updateDoc(ref('trips', t.id), { budgetPlan: t.budgetPlan.filter(p => p.id !== id) })); closeSheet();
  undoBar(`Quitaste «${it.name}» del desglose`, () => { const n = S.data.trips.find(x => x.id === t.id); if (n) write(updateDoc(ref('trips', n.id), { budgetPlan: [...(n.budgetPlan || []), it] })); });
}
// Sin presupuesto: la suma del desglose pasa a ser el presupuesto (y la meta de la alcancía, si hay)
function bpUseSum() {
  const t = trip(); if (!t) return warn('bpUseSum sin viaje', 'trips');
  const v = (t.budgetPlan || []).reduce((s, x) => s + (x.amount || 0), 0); if (!v) return warn('bpUseSum: el desglose suma 0', 'trips');
  write(updateDoc(ref('trips', t.id), { budget: v }));
  if (t.goalId) write(updateDoc(ref('money', t.goalId), { target: v }));
  toast(`Presupuesto: ${fmtMoney(v)}`);
}
// La alcancía del viaje (si tiene): cuánto llevan ahorrado y botón para aportar
function goalBox(t) {
  const g = t.goalId && S.data.money.find(x => x.id === t.goalId);
  if (!g) return t.budget ? `<button class="btn ghost" onclick="tripGoal()">🐷 Abrir una alcancía para este viaje</button>` : '';
  const pc = g.target ? Math.min(100, Math.round((g.saved || 0) / g.target * 100)) : 0;
  return `<div class="glass stack"><div class="row"><span class="label">🐷 Alcancía del viaje</span><b class="num">${fmtMoney(g.saved || 0)} <span class="muted">/ ${fmtMoney(g.target)}</span></b></div>
    <div class="progress"><i style="width:${pc}%"></i></div>
    <div class="row"><span class="small muted">${g.done ? '🎉 ¡Ya juntaron todo!' : `Llevan el ${pc} % · faltan ${fmtMoney(Math.max(0, g.target - (g.saved || 0)))}`}</span><button class="link" onclick="goalAdd('${g.id}')">+ Aportar</button></div></div>`;
}
function tripGoal() {
  const t = trip(); if (!t?.budget) return;
  const gid = 'g-' + Date.now(), b = writeBatch(db);
  b.set(ref('money', gid), { kind: 'goal', name: t.name, emoji: '✈️', target: t.budget, saved: 0, at: Date.now(), by: uid(), log: [], tripId: t.id });
  b.update(ref('trips', t.id), { goalId: gid }); write(b.commit()); toast('Alcancía creada 🐷 (también está en Gastos)');
}
function setBudget() {
  const v = parseAmount($('tBudgetEdit').value);
  if (!(v >= 0)) return toast('Monto no válido');
  const t = trip(); write(updateDoc(ref('trips', current), { budget: v })); $('tBudgetEdit').value = '';
  if (t?.goalId && v) write(updateDoc(ref('money', t.goalId), { target: v }));
}
// Borrar con «Deshacer»: las fotos del diario se borran solo si no se deshace. Los gastos y la alcancía quedan en Gastos.
async function delTrip() {
  const t = trip(); if (!t) return warn('delTrip sin viaje', 'trips');
  if (!await ask('¿Borrar este viaje? Los gastos y la alcancía quedan en Gastos.')) return;
  const photos = (t.journal || []).filter(j => j.photo).flatMap(j => [`tj-${j.id}`, thumbId(`tj-${j.id}`)]);
  softDelete('trips', t.id, 'el viaje', { photos, after: () => { current = null; go('s-trips'); } });
}

on('trips expenses dreams money', () => { renderTrips(); if (current) renderTrip(); });
expose({ tripsView, newTripFrom, newTripDates, tripGoal, copyPack, newTrip, editTrip, saveTrip, openTrip, tripTab, addPlan, editPlan, savePlan, delPlan, addPack, togglePack, delPack, packOwner, packFilter, setBudget, delTrip, bpEdit, bpSave, bpDel, bpUseSum });
