// Calendario compartido: planes de los dos más fechas especiales, mesiversarios y viajes.
import { setDoc, updateDoc, deleteDoc } from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-firestore.js';
import { $, S, esc, icon, paint, on, onShow, expose, toast, openSheet, closeSheet, write, ref, newRef, loadPhotos,
         parseDate, today, dayKey, todayKey, fmtDay, addMonths, nameOf, partnerUid, partnerName, avatar, uid, ask, ANDROID, softDelete, undoBar, daysBetween, fmtShort, plural, celebrate, go, gateOn } from './core.js';
import { notify, meForPartner } from './push.js';
import { backBar } from './lists.js';
import { DATE_KINDS, YEARLY_KINDS } from './data.js';
import { carItemsFor } from './car.js';

const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
let vy = today().getFullYear(), vm = today().getMonth(), sel = todayKey();
let mode = (() => { try { return localStorage.getItem('futari-cal-mode') || 'month'; } catch { return 'month'; } })();

// Repeticiones de un plan: none (una vez), weekly, biweekly, monthly, yearly; "until" opcional.
// Aviso antes del plan (lo manda el Worker de notificaciones): minutos antes, o 'none'. Sin campo = 1 hora antes.
export const REMINDS = [['60', '1 hora antes'], ['15', '15 minutos antes'], ['0', 'A la hora'], ['1440', '1 día antes'], ['none', 'Sin aviso']];
export const REPEATS = [['none', 'No se repite'], ['weekly', 'Cada semana'], ['biweekly', 'Cada 2 semanas'], ['monthly', 'Cada mes'], ['yearly', 'Cada año']];
const repeatLabel = r => REPEATS.find(x => x[0] === r)?.[1] || '';

// Próxima vez que toca una fecha especial (null si era de una sola vez y ya pasó)
export function nextOccurrence(f) {
  const d = parseDate(f.date), now = today();
  if (!f.yearly) return d >= now ? d : null;
  let n = new Date(now.getFullYear(), d.getMonth(), d.getDate());
  if (n < now) n = new Date(now.getFullYear() + 1, d.getMonth(), d.getDate());
  return n;
}
export function occursOn(ev, key) {
  if (ev.date === key) return true;
  if (!ev.repeat || ev.repeat === 'none' || key < ev.date || (ev.until && key > ev.until)) return false;
  const a = parseDate(ev.date), d = parseDate(key);
  if (ev.repeat === 'weekly') return a.getDay() === d.getDay();
  if (ev.repeat === 'biweekly') return Math.round((d - a) / 864e5) % 14 === 0;
  if (ev.repeat === 'monthly') return a.getDate() === d.getDate();
  if (ev.repeat === 'yearly') return a.getMonth() === d.getMonth() && a.getDate() === d.getDate();
  return false;
}
// Próxima fecha (desde hoy) en que ocurre un plan, o null si ya pasó.
export function nextEventDate(ev, fromKey = todayKey()) {
  let d = parseDate(ev.date > fromKey ? ev.date : fromKey);
  for (let i = 0; i < 400; i++, d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1)) { const k = dayKey(d); if (occursOn(ev, k)) return k; }
  return null;
}

/* ---------- Vacaciones y días libres (colección "vacations") ----------
   { title, emoji, kind, color, who ('ambos' o uid), start, end, note?, by, at }. Se ven como barras de color en el mes,
   como etiqueta en la semana y en el día elegido («Día 3 de 12»). Si los dos están libres a la vez, se avisa. */
export const VAC_KINDS = [['🏖️', 'Vacaciones'], ['🎄', 'Feriado'], ['🛌', 'Día libre'], ['🤒', 'Incapacidad'], ['📚', 'Estudio']];
const VAC_COLORS = ['#3ECF8E', '#38BDF8', '#A78BFA', '#F472B6', '#FB923C', '#FACC15', '#F87171', '#94A3B8'];
// Las del trabajo (vacations.js, work: true) también salen aquí, menos las «no aprobadas»; las «por aprobar» llevan ⏳.
const vacList = () => (S.data.vacations || []).filter(v => v.status !== 'rechazada');
const pend = v => v.work && v.status === 'pendiente';
const vacTitle = v => `${v.title}${pend(v) ? ' ⏳' : ''}`;
export const vacsOn = k => vacList().filter(v => k >= v.start && k <= v.end).sort((a, b) => a.start.localeCompare(b.start));
const vacWho = v => !v.who || v.who === 'ambos' ? [uid(), partnerUid()].filter(Boolean) : [v.who];
const addDay = (k, n) => { const d = parseDate(k); d.setDate(d.getDate() + n); return dayKey(d); };
export function vacDays(v) {
  let n = 0, work = 0;
  for (let k = v.start; k <= v.end && n < 400; k = addDay(k, 1)) { n++; const w = parseDate(k).getDay(); if (w !== 0 && w !== 6) work++; }
  return { n, work };
}
const whoLabel = v => !v.who || v.who === 'ambos' ? 'Los dos' : v.who === uid() ? 'Tú' : nameOf(v.who);
// Tramos (desde hoy) en que los dos están libres a la vez
export function freeTogether() {
  const p = partnerUid(); if (!p) return [];
  const tk = todayKey(), end = vacList().reduce((m, v) => v.end > m ? v.end : m, tk), out = [];
  const free = (k, u) => vacList().some(v => k >= v.start && k <= v.end && vacWho(v).includes(u));
  let run = null;
  for (let k = tk; k <= end; k = addDay(k, 1)) {
    if (free(k, uid()) && free(k, p)) { if (run) { run.to = k; run.n++; } else run = { from: k, to: k, n: 1 }; }
    else if (run) { out.push(run); run = null; }
  }
  if (run) out.push(run);
  return out;
}
// Para la tarjeta Hoy de Inicio: las mías (o de los dos) que vienen en 60 días o están en curso
export function myVacationRow() {
  const tk = todayKey(), mine = vacList().filter(v => v.end >= tk && vacWho(v).includes(uid())).sort((a, b) => a.start.localeCompare(b.start))[0];
  if (!mine) return null;
  const { n } = vacDays(mine), left = daysBetween(today(), parseDate(mine.start));
  if (left > 60) return null;
  if (left <= 0) return [mine.emoji || '🏖️', `<b>Día ${daysBetween(parseDate(mine.start), today()) + 1} de ${n}</b> de ${esc(mine.title.toLowerCase())} 😎`, `go('s-cal');calPick('${tk}')`];
  return [mine.emoji || '🏖️', `${left === 1 ? '<b>Mañana</b> empiezan' : `<b>Faltan ${left} días</b> para`} ${esc(mine.title.toLowerCase())}${mine.who === 'ambos' ? ' de los dos' : ''}${pend(mine) ? ' (por aprobar ⏳)' : ''}`, `go('s-cal');calPick('${mine.start}')`];
}
function vacRange(v) { const a = parseDate(v.start), b = parseDate(v.end); return v.start === v.end ? fmtShort(a) : a.getMonth() === b.getMonth() ? `${a.getDate()}–${b.getDate()} ${b.toLocaleDateString('es', { month: 'short' }).replace('.', '')}` : `${fmtShort(a)} – ${fmtShort(b)}`; }
function togetherBanner() {
  const runs = freeTogether(); if (!runs.length) return '';
  const t = runs.find(r => sel >= r.from && sel <= r.to) || runs[0], more = runs.filter(r => r !== t);
  return `<div class="glass stack vac-together"><b>💞 Coinciden ${plural(t.n, 'día libre', 'días libres')}: ${esc(vacRange({ start: t.from, end: t.to }))}</b>
    ${more.length ? `<span class="tiny muted">También coinciden: ${more.slice(0, 3).map(r => `<button class="link" onclick="calPick('${r.from}')">${esc(vacRange({ start: r.from, end: r.to }))}</button>`).join(' · ')}</span>` : ''}
    <div class="grid2"><button class="btn small" onclick="vacTrip('${t.from}','${t.to}')">✈️ Planear un viaje</button><button class="btn ghost small" onclick="vacDreams(${t.n})">🗺️ Lugares que caben</button></div></div>`;
}
let vacEdit = null, vacColor = VAC_COLORS[0];
// Las de tu pareja se ven sin poder editarlas (solo en la app); las tuyas y las «de los dos», cualquiera de los dos.
const canEditVac = v => !v.who || v.who === 'ambos' || v.who === uid();
function viewVac(v) {
  const { n, work } = vacDays(v), tk = todayKey(), left = daysBetween(today(), parseDate(v.start));
  openSheet(`<div class="stack"><div class="vac-row" style="--vc:${esc(v.color || '#3ECF8E')};margin:0;cursor:default"><span style="font-size:28px">${esc(v.emoji || '🏖️')}</span>
      <span class="grow"><b>${esc(vacTitle(v))}</b><span class="tiny muted" style="display:block">De ${esc(nameOf(v.who))}${v.work ? ` · del trabajo${pend(v) ? ', por aprobar' : ', aprobadas'}` : ''}</span></span></div>
    <p class="small" style="margin:0">📅 ${esc(fmtDay(parseDate(v.start)))}${v.end !== v.start ? ` al ${esc(fmtDay(parseDate(v.end)))}` : ''}</p>
    <p class="small muted" style="margin:0">${plural(n, 'día', 'días')}${work !== n ? ` · ${plural(work, 'hábil', 'hábiles')}` : ''}${tk < v.start ? ` · ${left === 1 ? 'empiezan mañana' : `faltan ${left} días`}` : tk <= v.end ? ` · va en el día ${daysBetween(parseDate(v.start), today()) + 1}` : ''}</p>
    ${v.note ? `<p class="small" style="margin:0">📝 ${esc(v.note)}</p>` : ''}
    <button class="btn ghost" onclick="exportEvent('${v.id}')">${icon('cal')} A mi calendario</button>
    <p class="tiny muted center" style="margin:0">${v.work ? 'Son vacaciones del trabajo: se manejan aparte.' : `Solo ${esc(nameOf(v.who))} puede cambiarlas.`}</p></div>`);
}
function openVac(start, id) {
  const v = id ? vacList().find(x => x.id === id) : null, p = partnerUid();
  // Las del trabajo se editan en Vacaciones (saldo y estado); quien todavía no ve esa sección solo las ve
  if (v?.work) return gateOn('s-vac') ? window.vacOpen?.(v.id) : viewVac(v);
  if (v && !canEditVac(v)) return viewVac(v);
  vacEdit = v?.id || null; vacColor = v?.color || VAC_COLORS[0];
  const k = v?.kind || '🏖️';
  openSheet(`<div class="stack"><h2>${v ? 'Editar' : '🏖️ Vacaciones o días libres'}</h2>
    <div class="chips scroll" id="vacKinds">${VAC_KINDS.map(([e, l]) => `<button class="chip ${k === e ? 'on' : ''}" data-k="${e}" onclick="vacKind(this)">${e} ${l}</button>`).join('')}</div>
    <div class="add-row"><input id="vacEmoji" style="flex:0 0 60px;text-align:center" maxlength="4" value="${esc(v?.emoji || k)}" aria-label="Emoji"><input id="vacTitle" maxlength="50" placeholder="Ej: Vacaciones de fin de año" value="${esc(v?.title || '')}" aria-label="Nombre"></div>
    <div class="grid2"><div><label class="f" for="vacStart">Desde</label><input type="date" id="vacStart" value="${v?.start || start || sel}" onchange="vacCount()"></div>
      <div><label class="f" for="vacEnd">Hasta</label><input type="date" id="vacEnd" value="${v?.end || start || sel}" onchange="vacCount()"></div></div>
    <p class="small muted" id="vacCountTxt" style="margin:-4px 0 0"></p>
    <div><label class="f" for="vacWho">¿De quién?</label><select id="vacWho"><option value="${uid()}">Mías</option>${p ? `<option value="${p}">De ${esc(nameOf(p))}</option><option value="ambos">De los dos</option>` : ''}</select></div>
    <div><span class="f">Color</span><div class="vac-colors">${VAC_COLORS.map(c => `<button class="${c === vacColor ? 'on' : ''}" style="background:${c}" aria-label="Color" onclick="vacPick(this,'${c}')"></button>`).join('')}</div></div>
    <input id="vacNote" maxlength="140" placeholder="Nota (opcional): ¿qué quieren hacer?" value="${esc(v?.note || '')}" aria-label="Nota">
    <button class="btn" onclick="saveVac()">${v ? 'Guardar cambios' : 'Guardar'}</button>
    ${v ? `<div class="grid2"><button class="btn ghost" onclick="exportEvent('${v.id}')">${icon('cal')} A mi calendario</button><button class="btn ghost danger" onclick="delVac('${v.id}')">${icon('trash')} Borrar</button></div>` : ''}</div>`);
  if (v) $('vacWho').value = v.who || 'ambos';
  vacCount();
}
function vacKind(b) {
  const old = document.querySelector('#vacKinds .chip.on')?.dataset.k;
  document.querySelectorAll('#vacKinds .chip').forEach(x => x.classList.toggle('on', x === b));
  const e = $('vacEmoji'); if (e && (!e.value || e.value === old)) e.value = b.dataset.k;
}
function vacPick(b, c) { vacColor = c; document.querySelectorAll('.vac-colors button').forEach(x => x.classList.toggle('on', x === b)); }
function vacCount() {
  const s = $('vacStart')?.value, e = $('vacEnd')?.value, t = $('vacCountTxt'); if (!t) return;
  if (s && e && e < s) { $('vacEnd').value = s; return vacCount(); }
  if (!s || !e) { t.textContent = ''; return; }
  const { n, work } = vacDays({ start: s, end: e }); t.textContent = `${plural(n, 'día', 'días')}${work !== n ? ` · ${plural(work, 'hábil', 'hábiles')}` : ''}`;
}
function saveVac() {
  const kind = document.querySelector('#vacKinds .chip.on')?.dataset.k || '🏖️';
  const title = $('vacTitle').value.trim() || VAC_KINDS.find(x => x[0] === kind)[1];
  const start = $('vacStart').value, end = $('vacEnd').value || start;
  if (!start) return toast('Elige desde cuándo');
  const data = { title, emoji: $('vacEmoji').value.trim() || kind, kind, color: vacColor, who: $('vacWho').value, start, end, note: $('vacNote').value.trim() };
  const before = freeTogether().reduce((s, r) => s + r.n, 0);
  if (vacEdit) write(updateDoc(ref('vacations', vacEdit), data));
  else {
    write(setDoc(newRef('vacations'), { ...data, by: uid(), at: Date.now() }));
    const mine = data.who === uid() ? `${meForPartner()} puso` : data.who === 'ambos' ? `${meForPartner()} puso vacaciones de los dos:` : null;
    if (mine) notify('vacations', { title: `${data.emoji} ${mine} ${title.toLowerCase()}`, body: `${vacRange(data)} · ${plural(vacDays(data).n, 'día', 'días')}`, url: './?open=cal', tag: 'vac' });
  }
  sel = start; const d = parseDate(start); vy = d.getFullYear(); vm = d.getMonth();
  closeSheet(); toast(vacEdit ? 'Cambios guardados' : 'Guardado 🏖️'); vacEdit = null;
  // No importa quién las puso primero: al guardar se revisa si ahora los dos están libres más días a la vez,
  // y se celebra aquí y se le avisa a la pareja.
  setTimeout(() => {
    const runs = freeTogether(), after = runs.reduce((s, r) => s + r.n, 0); if (after <= before) return;
    const r = runs.find(x => start <= x.to && end >= x.from) || runs[0];
    celebrate('hearts'); toast(`💞 ¡Coinciden ${plural(r.n, 'día libre', 'días libres')}: ${vacRange({ start: r.from, end: r.to })}!`);
    notify('vacations', { title: `💞 Coinciden sus días libres`, body: `${meForPartner()} también está libre: ${vacRange({ start: r.from, end: r.to })} (${plural(r.n, 'día', 'días')}). ¿Planean algo?`, url: './?open=cal', tag: 'vac-together' });
  }, 700);
}
function delVac(id) {
  const v = vacList().find(x => x.id === id); if (v && !canEditVac(v)) return; softDelete('vacations', id, 'las vacaciones', { after: closeSheet }); }
function vacTrip(from, to) { window.newTripDates?.(from, to); }
function vacDreams(n) { go('s-trips'); window.tripsView?.('dreams'); window.dreamsForDays?.(n); }

// Todo lo que pasa en un día: { kind: plan|date|love|trip, label, time?, ev? }
export function itemsFor(key) {
  const out = [], d = parseDate(key);
  for (const ev of S.data.events) if (occursOn(ev, key)) out.push({ kind: 'plan', label: ev.title, time: ev.time, ev });
  for (const f of S.data.dates) {
    const o = parseDate(f.date);
    const hit = f.yearly ? (o.getMonth() === d.getMonth() && o.getDate() === d.getDate() && d.getFullYear() >= o.getFullYear()) : f.date === key;
    if (hit) {
      const years = d.getFullYear() - o.getFullYear();
      out.push({ kind: 'date', f, label: `${f.emoji} ${f.title}${f.yearly && years > 0 && f.emoji === '🎂' ? ` (cumple ${years})` : f.yearly && years > 0 && f.emoji === '💍' ? ` (${years} años)` : ''}` });
    }
  }
  if (S.settings.start) {
    const s = parseDate(S.settings.start);
    const n = (d.getFullYear() - s.getFullYear()) * 12 + d.getMonth() - s.getMonth();
    if (n > 0 && dayKey(addMonths(s, n)) === key) out.push({ kind: 'love', label: n % 12 === 0 ? `💍 Aniversario #${n / 12}` : `🗓️ Mesiversario #${n}` });
    if (key === S.settings.start) out.push({ kind: 'love', label: '💞 El día que empezaron' });
  }
  // Viajes: «día N de M» y lo que tienen en el plan ese día; al tocarlo se abre el Plan del viaje en ese día
  for (const t of S.data.trips) if (t.start && key >= t.start && key <= (t.end || t.start)) {
    const n = daysBetween(parseDate(t.start), d) + 1, m = daysBetween(parseDate(t.start), parseDate(t.end || t.start)) + 1, plan = (t.plan || []).filter(p => p.date === key).length;
    out.push({ kind: 'trip', trip: t, label: `✈️ ${t.name}`, sub: [m > 1 ? `Día ${n} de ${m}` : '', plan ? `${plan} ${plan === 1 ? 'plan' : 'planes'} en el itinerario` : ''].filter(Boolean).join(' · ') });
  }
  out.push(...carItemsFor(key)); // 🚗 vencimientos y cuota del carro (car.js)
  return out.sort((a, b) => (a.time || '').localeCompare(b.time || ''));
}

// Vista por semana: lunes a domingo de la semana del día elegido. Los planes se arrastran a otro día.
function weekStart(k) { const d = parseDate(k); d.setDate(d.getDate() - (d.getDay() + 6) % 7); return d; }
function renderWeek() {
  const ws = weekStart(sel), tk = todayKey(), days = [...Array(7)].map((_, i) => new Date(ws.getFullYear(), ws.getMonth(), ws.getDate() + i));
  const we = days[6], p = partnerUid();
  const rng = ws.getMonth() === we.getMonth() ? `${ws.getDate()} – ${we.getDate()} de ${we.toLocaleDateString('es', { month: 'long' })}` : `${ws.getDate()} ${ws.toLocaleDateString('es', { month: 'short' })} – ${we.getDate()} ${we.toLocaleDateString('es', { month: 'short' })}`;
  paint('s-cal', `${backBar('Calendario', 's-more', `<button class="btn small" onclick="openAdd()">${icon('plus')} Agregar</button>`)}
    ${modeSeg()}
    <div class="glass stack noswipe">
      <div class="row"><button class="icon-btn" aria-label="Semana anterior" onclick="calWeek(-1)">${icon('back')}</button>
        <h2 style="font-size:17px">${esc(rng)}</h2>
        <button class="icon-btn" aria-label="Semana siguiente" onclick="calWeek(1)" style="transform:scaleX(-1)">${icon('back')}</button></div>
      <div class="wk">${days.map(d => {
        const k = dayKey(d), its = itemsFor(k);
        return `<div class="wk-day ${k === tk ? 'today' : ''}" data-day="${k}">
          <button class="wk-date" onclick="openAdd('${k}')" aria-label="Agregar el ${esc(fmtDay(d))}"><b>${cap(d.toLocaleDateString('es', { weekday: 'short' }).replace('.', ''))}</b><span>${d.getDate()}</span></button>
          <div class="wk-items">${vacsOn(k).map(v => `<button class="wk-vac" style="--vc:${esc(v.color || '#3ECF8E')}" onclick="openVac(null,'${v.id}')">${esc(v.emoji || '🏖️')} ${esc(vacTitle(v))}${v.who && v.who !== 'ambos' ? ` · ${esc(v.who === uid() ? 'Tú' : nameOf(v.who).split(' ')[0])}` : ''}</button>`).join('')}${its.length ? its.map(i => i.kind === 'plan'
            ? `<button class="wk-plan" data-ev="${i.ev.id}" onclick="wkTap(this)">${i.time ? `<small>${esc(i.time)}</small> ` : ''}${esc(i.label)}${i.ev.who && i.ev.who !== 'ambos' ? ` · ${esc(nameOf(i.ev.who).split(' ')[0])}` : ''}${i.ev.repeat && i.ev.repeat !== 'none' ? ' ↻' : ''}</button>`
            : i.kind === 'date' ? `<button class="wk-chip" onclick="openFecha(null,'${i.f.id}')">${esc(i.label)}</button>` : i.kind === 'car' ? `<button class="wk-chip" onclick="go('s-car')">${esc(i.label)}</button>` : i.kind === 'trip' ? `<button class="wk-chip" onclick="openTrip('${i.trip.id}','${k}')">${esc(i.label)}</button>` : `<span class="wk-chip">${esc(i.label)}</span>`).join('')
            : vacsOn(k).length ? '' : '<span class="wk-none">—</span>'}</div></div>`;
      }).join('')}</div>
      <p class="tiny muted center" style="margin:0">Mantén y arrastra un plan a otro día para moverlo · toca un día para agregar</p>
      ${weekStart(tk).getTime() !== ws.getTime() ? `<button class="link" onclick="calToday()">Ir a esta semana</button>` : ''}
    </div>${togetherBanner()}`);
  wkDrag();
}
const modeSeg = () => `<div class="seg"><button class="${mode === 'month' ? 'on' : ''}" onclick="calMode('month')">Mes</button><button class="${mode === 'week' ? 'on' : ''}" onclick="calMode('week')">Semana</button></div>`;
function calMode(m) { mode = m; try { localStorage.setItem('futari-cal-mode', m); } catch {} render(); }
function calWeek(n) { const d = parseDate(sel); d.setDate(d.getDate() + 7 * n); sel = dayKey(d); vy = d.getFullYear(); vm = d.getMonth(); render(); }
let dragged = false;
function wkTap(b) { if (dragged) return; openEvent(null, b.dataset.ev); }
// Arrastrar: con el dedo (o el mouse) se mueve una copia del plan; al soltarlo sobre otro día se cambia la fecha.
function wkDrag() {
  document.querySelectorAll('#s-cal .wk-plan').forEach(chip => {
    chip.onpointerdown = e => {
      if (e.button > 0) return;
      const x0 = e.clientX, y0 = e.clientY; let ghost = null, over = null, timer = null, armed = e.pointerType !== 'touch';
      dragged = false;
      if (!armed) timer = setTimeout(() => { armed = true; navigator.vibrate?.(15); chip.classList.add('armed'); }, 280);
      // En el teléfono: una vez que se mantuvo apretado, el dedo arrastra el plan en vez de mover la pantalla
      const noScroll = te => { if (armed) te.preventDefault(); };
      chip.addEventListener('touchmove', noScroll, { passive: false });
      const move = ev => {
        const dx = ev.clientX - x0, dy = ev.clientY - y0;
        if (!ghost) {
          if (!armed) { if (Math.hypot(dx, dy) > 8) cleanup(); return; }
          if (Math.hypot(dx, dy) < 6) return;
          dragged = true; ghost = chip.cloneNode(true); ghost.className = 'wk-plan wk-ghost'; document.body.appendChild(ghost);
          chip.classList.add('lifting');
        }
        ev.preventDefault();
        ghost.style.transform = `translate(${ev.clientX - 40}px, ${ev.clientY - 18}px)`;
        const t = document.elementFromPoint(ev.clientX, ev.clientY)?.closest('#s-cal [data-day]');
        if (t !== over) { over?.classList.remove('drop'); over = t; over?.classList.add('drop'); }
      };
      const up = () => {
        const target = over?.dataset.day; cleanup();
        if (ghost) { ghost.remove(); if (target) moveEvent(chip.dataset.ev, chip.closest('[data-day]').dataset.day, target); setTimeout(() => { dragged = false; }, 50); }
      };
      const cleanup = () => {
        clearTimeout(timer); chip.classList.remove('armed', 'lifting'); over?.classList.remove('drop');
        removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('pointercancel', up);
        chip.removeEventListener('touchmove', noScroll);
      };
      addEventListener('pointermove', move, { passive: false }); addEventListener('pointerup', up); addEventListener('pointercancel', up);
    };
    chip.oncontextmenu = e => e.preventDefault();
  });
}
// Aviso a la pareja cuando anoto o cambio un plan que también es suyo (no si es «solo yo»)
function evNotify(ev, verb) {
  if (ev.who === uid()) return;
  const when = `${cap(fmtDay(parseDate(ev.date)))}${ev.time ? ' · ' + ev.time : ''}${ev.repeat && ev.repeat !== 'none' ? ' · ' + repeatLabel(ev.repeat).toLowerCase() : ''}`;
  notify('events', { title: `📅 ${meForPartner()} ${verb}: ${ev.title}`, body: `${when}${ev.who === 'ambos' ? ' · los dos' : ' · para ti'}`, url: './?open=cal', tag: 'ev-' + ev.title.slice(0, 30) });
}
// Mover un plan de un día a otro. Si se repite, se corre toda la serie la misma cantidad de días.
function moveEvent(id, from, to) {
  const ev = S.data.events.find(e => e.id === id); if (!ev || from === to) return;
  const delta = Math.round((parseDate(to) - parseDate(from)) / 864e5);
  const nd = new Date(parseDate(ev.date)); nd.setDate(nd.getDate() + delta);
  const old = ev.date, date = dayKey(nd);
  write(updateDoc(ref('events', id), { date, editedBy: uid(), editedAt: Date.now() }));
  evNotify({ ...ev, date }, 'cambió');
  sel = to;
  undoBar(`«${ev.title}» pasó al ${fmtDay(parseDate(to))}${ev.repeat && ev.repeat !== 'none' ? ' (y sus repeticiones)' : ''}`, () => write(updateDoc(ref('events', id), { date: old })), { undoneMsg: 'Listo, volvió a su día' });
}

function render() {
  if (mode === 'week') return renderWeek();
  const first = new Date(vy, vm, 1);
  const offset = (first.getDay() + 6) % 7; // lunes primero
  const gridStart = new Date(vy, vm, 1 - offset);
  const cells = [...Array(42)].map((_, i) => new Date(gridStart.getFullYear(), gridStart.getMonth(), gridStart.getDate() + i));
  const lastRowNeeded = cells.slice(35).some(c => c.getMonth() === vm);
  const tk = todayKey();
  const items = itemsFor(sel);
  const p = partnerUid();
  paint('s-cal', `${backBar('Calendario', 's-more', `<button class="btn small" onclick="openAdd()">${icon('plus')} Agregar</button>`)}
    ${modeSeg()}
    <div class="glass stack">
      <div class="row"><button class="icon-btn" aria-label="Mes anterior" onclick="calMove(-1)">${icon('back')}</button>
        <h2>${cap(first.toLocaleDateString('es', { month: 'long', year: 'numeric' }))}</h2>
        <button class="icon-btn" aria-label="Mes siguiente" onclick="calMove(1)" style="transform:scaleX(-1)">${icon('back')}</button></div>
      <div class="cal">${['L', 'M', 'X', 'J', 'V', 'S', 'D'].map(d => `<span class="dow">${d}</span>`).join('')}
        ${cells.slice(0, lastRowNeeded ? 42 : 35).map(c => {
          const k = dayKey(c), its = itemsFor(k), fecha = its.find(i => i.kind === 'date');
          // Fecha especial: se ve su emoji; lo demás, con puntitos de color
          const marks = (fecha ? [`<b>${esc(fecha.f.emoji)}</b>`] : []).concat(its.filter(i => i.kind !== 'date').map(i => `<i class="${i.kind}"></i>`)).slice(0, 3);
          const vs = vacsOn(k).slice(0, 2);
          return `<button class="${c.getMonth() !== vm ? 'out' : ''} ${k === tk ? 'today' : ''} ${k === sel ? 'sel' : ''}" onclick="calPick('${k}')" aria-label="${fmtDay(c)}${its.length ? ', ' + its.length + ' cosas' : ''}${vs.length ? ', ' + vs.map(v => v.title).join(', ') : ''}">
            ${c.getDate()}<span class="dots">${marks.join('')}</span>${vs.length ? `<span class="vbars">${vs.map(v => `<i class="${k === v.start || c.getDay() === 1 ? 's' : ''} ${k === v.end || c.getDay() === 0 ? 'e' : ''} ${pend(v) ? 'p' : ''}" style="background:${esc(v.color || '#3ECF8E')}"></i>`).join('')}</span>` : ''}</button>`;
        }).join('')}</div>
      <div class="legend"><span><i style="background:#3ECF8E;border-radius:2px;height:4px;width:12px"></i>Vacaciones</span><span><i style="background:var(--c-plan)"></i>Planes</span><span>🎂 Fechas especiales</span><span><i style="background:var(--c-date)"></i>Aniversarios</span><span><i style="background:var(--c-trip)"></i>Viajes</span>${S.data.car?.length ? '<span><i style="background:var(--c-car)"></i>Carro</span>' : ''}</div>
      ${vy !== today().getFullYear() || vm !== today().getMonth() ? `<button class="link" onclick="calToday()">Ir a hoy</button>` : ''}
    </div>
    ${togetherBanner()}
    <div class="glass"><div class="row"><h2>${cap(fmtDay(parseDate(sel)))}</h2>
      <button class="link" onclick="openAdd('${sel}')">${icon('plus')} Agregar</button></div>
      ${vacsOn(sel).map(v => { const { n } = vacDays(v), i = daysBetween(parseDate(v.start), parseDate(sel)) + 1; return `<button class="vac-row" style="--vc:${esc(v.color || '#3ECF8E')}" onclick="openVac(null,'${v.id}')"><span style="font-size:22px">${esc(v.emoji || '🏖️')}</span>
        <span class="grow"><b>${esc(vacTitle(v))}</b><span class="tiny muted" style="display:block">${esc(whoLabel(v))}${pend(v) ? ' · por aprobar' : ''} · ${n > 1 ? `día ${i} de ${n} · ` : ''}${esc(vacRange(v))}${v.note ? ' · ' + esc(v.note) : ''}</span></span></button>`; }).join('')}
      <ul class="list" style="margin-top:6px">${items.length ? items.map(i => i.kind === 'plan' ? `<li>
        ${i.ev.who === 'ambos' || !i.ev.who ? `<span class="avatars">${avatar(uid(), 28)}${p ? avatar(p, 28) : ''}</span>` : avatar(i.ev.who, 28)}
        <div class="txt" role="button" tabindex="0" style="cursor:pointer" aria-label="Editar ${esc(i.label)}" onclick="openEvent(null,'${i.ev.id}')">${esc(i.label)}<span class="sub">${i.ev.repeat && i.ev.repeat !== 'none' ? '↻ ' + repeatLabel(i.ev.repeat).toLowerCase() + ' · ' : ''}${i.time ? esc(i.time) + ' · ' : ''}${i.ev.who === 'ambos' || !i.ev.who ? 'Los dos' : esc(nameOf(i.ev.who))}${i.ev.note ? ' · ' + esc(i.ev.note) : ''}</span></div>
        <button class="del" aria-label="Agregar a mi calendario" onclick="exportEvent('${i.ev.id}')">${icon('cal')}</button>
        <button class="del" aria-label="Borrar plan" onclick="delEvent('${i.ev.id}')">${icon('trash')}</button></li>`
        : i.kind === 'date' ? `<li>
        <div class="txt" role="button" tabindex="0" style="cursor:pointer" aria-label="Editar ${esc(i.label)}" onclick="openFecha(null,'${i.f.id}')">${esc(i.label)}<span class="sub">Fecha especial${i.f.yearly ? ' · cada año' : ''}</span></div>
        <button class="del" aria-label="Agregar a mi calendario" onclick="exportEvent('${i.f.id}')">${icon('cal')}</button>
        <button class="del" aria-label="Borrar fecha" onclick="delFecha('${i.f.id}')">${icon('trash')}</button></li>`
        : i.kind === 'car' ? `<li><div class="txt" role="button" tabindex="0" style="cursor:pointer" onclick="go('s-car')">${esc(i.label)}<span class="sub">Carro · toca para verlo</span></div></li>`
        : i.kind === 'trip' ? `<li><div class="txt" role="button" tabindex="0" style="cursor:pointer" onclick="openTrip('${i.trip.id}','${sel}')">${esc(i.label)}<span class="sub">${i.sub ? esc(i.sub) + ' · ' : ''}toca para ver el plan</span></div></li>`
        : `<li><div class="txt">${esc(i.label)}</div></li>`).join('')
        : vacsOn(sel).length ? '' : '<li class="empty">Nada este día</li>'}</ul></div>`);
  loadPhotos($('s-cal'));
}
function calMove(n) { const d = new Date(vy, vm + n, 1); vy = d.getFullYear(); vm = d.getMonth(); render(); }
function calToday() { vy = today().getFullYear(); vm = today().getMonth(); sel = todayKey(); render(); }
function calPick(k) { sel = k; const d = parseDate(k); if (d.getMonth() !== vm || d.getFullYear() !== vy) { vy = d.getFullYear(); vm = d.getMonth(); } render(); }

// "+ Agregar": elegir entre un plan o una fecha especial para ese día
function openAdd(date) {
  const d = date || sel;
  openSheet(`<div class="stack"><h2>Agregar · ${esc(fmtDay(parseDate(d)))}</h2>
    <button class="btn" onclick="openEvent('${d}')">📌 Un plan</button>
    <p class="tiny muted center" style="margin:-4px 0 4px">Algo que van a hacer: una cena, una cita, una salida…</p>
    <button class="btn ghost" onclick="openFecha('${d}')">🎂 Una fecha especial</button>
    <p class="tiny muted center" style="margin:-4px 0 4px">Un día para recordar: cumpleaños, aniversarios, festivos…</p>
    <button class="btn ghost" onclick="openVac('${d}')">🏖️ Vacaciones o días libres</button>
    <p class="tiny muted center" style="margin:-4px 0 0">Del día que empiezan al que terminan: vacaciones, feriados, días libres…</p>
    ${gateOn('s-vac') ? `<button class="btn ghost" onclick="vacNew(null,'${d}','${d}')">💼 Vacaciones del trabajo</button>
    <p class="tiny muted center" style="margin:-4px 0 0">Con saldo y estado (por aprobar o aprobadas)</p>` : ''}</div>`);
}

/* ---------- Fechas especiales (colección "dates") ---------- */
let editingF = null;
// Sin id: fecha nueva (con el día que se tocó). Con id: editar esa fecha.
function openFecha(date, id) {
  const f = id ? S.data.dates.find(x => x.id === id) : null;
  editingF = f ? f.id : null;
  const kind = f?.emoji || DATE_KINDS[0][0];
  const kinds = DATE_KINDS.some(k => k[0] === kind) ? DATE_KINDS : [[kind, 'Otro'], ...DATE_KINDS];
  const yearly = f ? !!f.yearly : YEARLY_KINDS.includes(kind);
  openSheet(`<div class="stack"><h2>${f ? 'Editar fecha especial' : 'Nueva fecha especial'}</h2>
    <div class="grid2"><div><label class="f" for="fechaKind">Tipo</label><select id="fechaKind" onchange="fechaKindChanged()">
        ${kinds.map(([e, l]) => `<option value="${e}">${e} ${l}</option>`).join('')}</select></div>
      <div><label class="f" for="fechaDate">Fecha</label><input type="date" id="fechaDate" value="${f?.date || date || sel}"></div></div>
    <input id="fechaTitle" placeholder="Ej: Cumpleaños de mamá" maxlength="60" aria-label="Nombre" value="${esc(f?.title || '')}">
    <label class="check"><input type="checkbox" id="fechaYearly" ${yearly ? 'checked' : ''}> Se repite cada año</label>
    <p class="tiny muted" id="fechaHint" style="margin:0" ${kind === '🎂' ? '' : 'hidden'}>Si ponen el año en que nació, la app les dice cuántos cumple.</p>
    <button class="btn" onclick="saveFecha()">${f ? 'Guardar cambios' : 'Guardar fecha'}</button>
    ${f ? `<div class="grid2"><button class="btn ghost" onclick="exportEvent('${f.id}')">${icon('cal')} A mi calendario</button><button class="btn ghost danger" onclick="delFecha('${f.id}')">${icon('trash')} Borrar</button></div>` : ''}</div>`);
  $('fechaKind').value = kind;
}
function fechaKindChanged() {
  const k = $('fechaKind').value;
  if (!editingF) $('fechaYearly').checked = YEARLY_KINDS.includes(k);
  $('fechaHint').hidden = k !== '🎂';
}
function saveFecha() {
  const title = $('fechaTitle').value.trim(), date = $('fechaDate').value;
  if (!title || !date) return toast('Pon un nombre y una fecha');
  const data = { title, date, emoji: $('fechaKind').value, yearly: $('fechaYearly').checked };
  const edit = editingF && S.data.dates.some(x => x.id === editingF);
  if (edit) write(updateDoc(ref('dates', editingF), { ...data, editedBy: uid(), editedAt: Date.now() }));
  else write(setDoc(newRef('dates'), { ...data, by: uid(), createdAt: Date.now() }));
  // En el calendario se va al día guardado (si se repite cada año, a la próxima vez que toca)
  if ($('s-cal').classList.contains('active')) { const n = nextOccurrence(data) || parseDate(date); sel = dayKey(n); vy = n.getFullYear(); vm = n.getMonth(); }
  closeSheet(); toast(edit ? 'Cambios guardados' : 'Fecha guardada'); editingF = null;
}
async function delFecha(id) {
  softDelete('dates', id, 'la fecha', { after: closeSheet });
}

let editing = null;
// Sin id: plan nuevo. Con id: editar ese plan (tocándolo en la lista del día).
function openEvent(date, id) {
  const p = partnerUid(), ev = id ? S.data.events.find(e => e.id === id) : null;
  editing = ev ? ev.id : null;
  openSheet(`<div class="stack"><h2>${ev ? 'Editar plan' : 'Nuevo plan'}</h2>
    <input id="evTitle" placeholder="Ej: Cena con mis papás" maxlength="70" aria-label="Plan" value="${esc(ev?.title || '')}">
    <div class="grid2"><div><label class="f" for="evDate">Día</label><input type="date" id="evDate" value="${ev?.date || date || sel}"></div>
      <div><label class="f" for="evTime">Hora (opcional)</label><input type="time" id="evTime" value="${ev?.time || ''}"></div></div>
    <div><label class="f" for="evWho">¿De quién?</label><select id="evWho"><option value="ambos">Los dos</option><option value="${uid()}">Solo yo</option>
      ${p ? `<option value="${p}">Solo ${esc(nameOf(p))}</option>` : ''}</select></div>
    <div class="grid2"><div><label class="f" for="evRepeat">¿Se repite?</label><select id="evRepeat" onchange="document.getElementById('evUntilBox').hidden=this.value==='none'">${REPEATS.map(([k, l]) => `<option value="${k}">${l}</option>`).join('')}</select></div>
      <div id="evUntilBox" hidden><label class="f" for="evUntil">Hasta (opcional)</label><input type="date" id="evUntil"></div></div>
    <div><label class="f" for="evRemind">🔔 Avisar al teléfono</label><select id="evRemind">${REMINDS.map(([k, l]) => `<option value="${k}">${l}</option>`).join('')}</select>
      <p class="tiny muted" style="margin:4px 0 0">Sin hora: avisa ese día a las 8 a. m. (o «1 día antes», la víspera a las 9 a. m.). Le llega a quien es el plan.</p></div>
    <input id="evNote" placeholder="Nota (opcional)" maxlength="120" aria-label="Nota">
    <button class="btn" onclick="saveEvent()">${ev ? 'Guardar cambios' : 'Guardar plan'}</button>
    ${ev ? `<div class="grid2"><button class="btn ghost" onclick="exportEvent('${ev.id}')">${icon('cal')} A mi calendario</button><button class="btn ghost danger" onclick="delEvent('${ev.id}')">${icon('trash')} Borrar</button></div>` : ''}</div>`);
  if (ev) {
    $('evWho').value = ev.who || 'ambos'; $('evRepeat').value = ev.repeat || 'none';
    $('evUntilBox').hidden = (ev.repeat || 'none') === 'none'; $('evUntil').value = ev.until || ''; $('evNote').value = ev.note || '';
    $('evRemind').value = ev.remind || '60';
  }
}
function saveEvent() {
  const title = $('evTitle').value.trim(), date = $('evDate').value;
  if (!title || !date) return toast('Pon el plan y el día');
  const data = { title, date, time: $('evTime').value || '', who: $('evWho').value, note: $('evNote').value.trim(),
    repeat: $('evRepeat').value, until: $('evRepeat').value !== 'none' ? ($('evUntil').value || '') : '', remind: $('evRemind').value };
  const prev = editing && S.data.events.find(e => e.id === editing);
  if (prev) write(updateDoc(ref('events', editing), { ...data, editedBy: uid(), editedAt: Date.now() }));
  else write(setDoc(newRef('events'), { ...data, by: uid(), createdAt: Date.now() }));
  if (!prev) evNotify(data, 'anotó');
  else if (prev.title !== data.title || prev.date !== data.date || (prev.time || '') !== data.time || (prev.who || 'ambos') !== data.who) evNotify(data, 'cambió');
  sel = date; const d = parseDate(date); vy = d.getFullYear(); vm = d.getMonth();
  closeSheet(); toast(editing ? 'Cambios guardados' : 'Plan guardado'); editing = null;
}
function delEvent(id) {
  const ev = S.data.events.find(e => e.id === id);
  softDelete('events', id, ev?.repeat && ev.repeat !== 'none' ? 'el plan y sus repeticiones' : 'el plan', { after: closeSheet });
}
// Regla de repetición para el calendario del teléfono y Google
const rrule = ev => {
  if (!ev.repeat || ev.repeat === 'none') return '';
  const f = { weekly: 'FREQ=WEEKLY', biweekly: 'FREQ=WEEKLY;INTERVAL=2', monthly: 'FREQ=MONTHLY', yearly: 'FREQ=YEARLY' }[ev.repeat];
  return 'RRULE:' + f + (ev.until ? ';UNTIL=' + ev.until.replace(/-/g, '') + 'T235959' : '');
};

/* ---------- Pasar un plan o una fecha especial al calendario del teléfono ---------- */
// Una fecha especial se exporta como un evento de todo el día (cada año si se repite), desde su próxima vez.
function exportable(id) {
  const ev = S.data.events.find(e => e.id === id);
  if (ev) return ev;
  const v = vacList().find(x => x.id === id);
  if (v) return { id: v.id, title: `${v.emoji || '🏖️'} ${v.title}`, date: v.start, end: v.end, time: '', note: v.note || '', repeat: 'none', until: '', vac: true };
  const f = S.data.dates.find(x => x.id === id); if (!f) return null;
  const next = nextOccurrence(f);
  return { id: f.id, fecha: true, title: `${f.emoji} ${f.title}`, date: next ? dayKey(next) : f.date, time: '', note: '', repeat: f.yearly ? 'yearly' : 'none', until: '' };
}
const compact = (date, time) => date.replace(/-/g, '') + (time ? 'T' + time.replace(':', '') + '00' : '');
function range(ev) {
  if (ev.time) {
    const [h, m] = ev.time.split(':').map(Number), d = parseDate(ev.date);
    const end = new Date(d.getFullYear(), d.getMonth(), d.getDate(), h + 1, m);
    return [compact(ev.date, ev.time), compact(dayKey(end), `${String(end.getHours()).padStart(2, '0')}:${String(end.getMinutes()).padStart(2, '0')}`)];
  }
  const d = parseDate(ev.end || ev.date); // vacaciones: de la fecha de inicio hasta el día después del fin (todo el día)
  return [compact(ev.date), compact(dayKey(new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1)))];
}
function exportEvent(id) {
  const ev = exportable(id); if (!ev) return;
  const [a, b] = range(ev);
  const g = `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(ev.title)}&dates=${a}/${b}&details=${encodeURIComponent(ev.note || '')}${rrule(ev) ? '&recur=' + encodeURIComponent(rrule(ev)) : ''}`;
  openSheet(`<div class="stack"><h2>Agregar a mi calendario</h2><p class="small muted" style="margin:0">${esc(ev.title)} · ${esc(fmtDay(parseDate(ev.date)))}${ev.time ? ' · ' + esc(ev.time) : ''}${ev.fecha && ev.repeat === 'yearly' ? ' · cada año' : ''}</p>
    ${ev.fecha ? '<p class="tiny muted" style="margin:0">Con aviso el día antes y el mismo día a las 9 a. m. (en Google Calendar, los avisos son los de tu cuenta).</p>' : ''}
    ${ANDROID
      ? `<a class="btn" href="${g}" target="_blank" rel="noopener" style="text-decoration:none">${icon('cal')} Google Calendar</a>
         <button class="btn ghost" onclick="downloadIcs('${id}')">Calendario de Samsung u otro</button>
         <p class="tiny muted center" style="margin:0">Si usan el de Samsung con su cuenta de Google, el de Google también aparece ahí. La otra opción manda el plan al calendario que elijas (o lo descarga: ábrelo desde las notificaciones).</p>`
      : `<button class="btn" onclick="downloadIcs('${id}')">${icon('cal')} Calendario del iPhone</button>
         <a class="btn ghost" href="${g}" target="_blank" rel="noopener" style="text-decoration:none">Google Calendar</a>`}</div>`);
}
async function downloadIcs(id) {
  const ev = exportable(id); if (!ev) return;
  const [a, b] = range(ev), allDay = !ev.time;
  const clean = s => String(s || '').replace(/[\\;,]/g, m => '\\' + m).replace(/\n/g, '\\n');
  const ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Futari//ES', 'BEGIN:VEVENT', `UID:${ev.id}@futari`,
    `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, '').slice(0, 15)}Z`,
    allDay ? `DTSTART;VALUE=DATE:${a}` : `DTSTART:${a}`, allDay ? `DTEND;VALUE=DATE:${b}` : `DTEND:${b}`,
    `SUMMARY:${clean(ev.title)}`, rrule(ev), ev.note ? `DESCRIPTION:${clean(ev.note)}` : '',
    // Plan: aviso 1 hora antes. Fecha especial (todo el día): el día antes y el mismo día, a las 9 a. m.
    ...(ev.vac ? [] : ev.fecha ? ['-PT15H', 'PT9H'] : ['-PT1H']).flatMap(t => ['BEGIN:VALARM', `TRIGGER:${t}`, 'ACTION:DISPLAY', `DESCRIPTION:${clean(ev.title)}`, 'END:VALARM']),
    'END:VEVENT', 'END:VCALENDAR'].filter(Boolean).join('\r\n');
  const blob = new Blob([ics], { type: 'text/calendar' });
  // En Android se intenta compartir el archivo (así se puede elegir el Calendario de Samsung); si no se puede, se descarga.
  if (ANDROID && navigator.canShare) {
    const file = new File([blob], ev.fecha ? 'fecha.ics' : 'plan.ics', { type: 'text/calendar' });
    if (navigator.canShare({ files: [file] })) {
      try { await navigator.share({ files: [file], title: ev.title }); closeSheet(); return; }
      catch (e) { if (e.name === 'AbortError') return; }
    }
  }
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url; link.download = ev.fecha ? 'fecha.ics' : 'plan.ics'; link.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
  closeSheet();
}

on('events dates trips profiles vacations car', () => { if ($('s-cal').classList.contains('active')) render(); });
onShow('s-cal', render);
expose({ openVac, vacKind, vacPick, vacCount, saveVac, delVac, vacTrip, vacDreams, calMode, calWeek, wkTap, calMove, calToday, calPick, openAdd, openEvent, saveEvent, delEvent, openFecha, fechaKindChanged, saveFecha, delFecha, exportEvent, downloadIcs });
