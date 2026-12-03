// ⚡ Momento sorpresa (1.19.0): cada día, a una hora al azar entre las 10:00 y las 21:00 (la misma para los dos,
// surpriseMins en core.js), los dos tienen 10 minutos para subir una foto de lo que están haciendo. La foto del otro se
// ve cuando subes la tuya. Se puede subir tarde (queda marcada). El Worker manda el aviso a esa hora (Worker v17).
// 1.31.0: el dueño elige en Administración → Juegos cuántos hay al día (1 a 3): couples/nosotros.features.sorpresa =
// { n, prev, from } (desde el día `from` hay n; antes, prev). El Worker v21 usa la misma cuenta (spCount).
// Datos: sorpresa/<día> = { <uid>: {...}, m2: { <uid>: {...} }, m3: {...} } con { photo, at, late, caption? }: el primer
// momento va suelto (como siempre) y el 2.º y 3.º dentro de m2 / m3. Fotos en photos/sp-<día>-<uid> y sp-<día>-m2-<uid>.
// Cuenta para la racha (home.js didSomething, spAny) y para la Liga del mes (2 puntos a tiempo, 1 tarde, por momento).
// En el emulador: ?emu&sorpHora=HH:MM pone la hora del momento de hoy (con varios, &sorpIdx=2 elige cuál; por defecto el 1).
import { writeBatch, setDoc } from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-firestore.js';
import { $, S, db, esc, icon, expose, toast, ask, openSheet, closeSheet, write, ref, coupleRef, cachePhoto, compressImage, photoError, makeThumb, thumbId,
         todayKey, dayKey, parseDate, nameOf, partnerUid, partnerName, uid, celebrate, markActive, surpriseMins, EMU, rerender } from './core.js';
import { notify, meForPartner } from './push.js';

export const WINDOW_MIN = 10;
const hhmm = m => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
const qs = new URLSearchParams(location.search), override = EMU && qs.get('sorpHora'), overIdx = Math.max(1, Number(qs.get('sorpIdx')) || 1) - 1;
// Cuántos momentos hay ese día (1 a 3)
export function spCount(day = todayKey()) {
  const f = S.settings.features?.sorpresa;
  if (!f?.n) return 1;
  return Math.max(1, Math.min(3, (f.from && day < f.from ? f.prev : f.n) || 1));
}
export function spMins(day = todayKey()) {
  const t = surpriseMins(day, spCount(day));
  if (override && day === todayKey() && overIdx < t.length) { const [h, m] = override.split(':').map(Number); t[overIdx] = h * 60 + (m || 0); t.sort((a, b) => a - b); }
  return t;
}
const nowMin = () => { const d = new Date(); return d.getHours() * 60 + d.getMinutes() + d.getSeconds() / 60; };
// El momento de hoy que está corriendo o el último que pasó (-1: todavía no llega el primero)
export function spIdx() { const n = nowMin(); return spMins().reduce((k, t, i) => t <= n ? i : k, -1); }
export const spTime = (day = todayKey(), i = 0) => { const t = spMins(day)[i]; return t == null ? '' : hhmm(t); };
// before = todavía no llega; open = están los 10 minutos; after = ya pasó
export function spPhase() { const i = spIdx(); if (i < 0) return 'before'; return nowMin() < spMins()[i] + WINDOW_MIN ? 'open' : 'after'; }
const key = i => i ? 'm' + (i + 1) : null;
const pick = (d, i, who) => i ? d?.[key(i)]?.[who] : d?.[who];
const entry = (day, who, i = 0) => pick(S.data.sorpresa?.find(d => d.id === day), i, who);
// ¿Subió la foto de algún momento ese día? (racha)
export const spAny = (d, who) => !!(d && (d[who] || d.m2?.[who] || d.m3?.[who]));
// Todas las fotos de un día: [[i, { <uid>: {...} }]]
export const spMoments = d => [[0, d], [1, d?.m2], [2, d?.m3]].filter(([, x]) => x);
export const mySpDone = (day = todayKey(), i = Math.max(0, spIdx())) => !!entry(day, uid(), i);
export const partnerSpDone = (day = todayKey(), i = Math.max(0, spIdx())) => { const p = partnerUid(); return !!p && !!entry(day, p, i); };
export const spEntry = entry;
const title = (i, n) => n > 1 ? `Momento sorpresa ${i + 1} de ${n}` : 'Momento sorpresa';

// Avisos para la campana (alerts.js)
export function sorpresaAlerts() {
  const out = [], ph = spPhase(), pn = esc(partnerName()), i = spIdx();
  if (i < 0 || mySpDone()) return out;
  if (ph === 'open') out.push({ key: 'sorpresa', e: '⚡', text: `<b>¡${title(i, spCount())}!</b> Te quedan ${Math.max(1, Math.ceil(spMins()[i] + WINDOW_MIN - nowMin()))} minutos para tu foto`, short: '¡Momento sorpresa!' });
  else if (ph === 'after' && partnerSpDone()) out.push({ key: 'sorpresa', e: '⚡', text: `${pn} ya subió su momento sorpresa: sube el tuyo para verlo`, short: 'Momento sorpresa' });
  return out;
}

const slot = (day, who, revealed, i = 0) => {
  const e = entry(day, who, i), me = who === uid();
  if (!e) return `<div class="daily-slot empty"><span class="small muted">${me ? 'Aún no subes la tuya' : `${esc(nameOf(who))} aún no sube la suya`}</span></div>`;
  if (!revealed) return `<div class="daily-slot locked"><span style="font-size:28px">🔒</span><span class="small">${esc(nameOf(who))} ya subió la suya</span><span class="tiny muted">Sube la tuya para verla</span></div>`;
  const at = new Date(e.at).toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit' });
  return `<button class="daily-slot" onclick="viewPhoto(this.querySelector('img'))" aria-label="Momento sorpresa de ${esc(nameOf(who))}">
    <img data-thumb="${e.photo}" alt=""><span class="daily-cap"><b>${esc(nameOf(who))}</b>${e.caption ? ' · ' + esc(e.caption) : ''}<span class="tiny"> · ${at}${e.late ? ' ⏰ tarde' : ' ⚡'}</span></span></button>`;
};
const pickBtn = (label, ghost = false) => `<label class="btn ${ghost ? 'ghost' : ''}">${icon('photo')} ${label}<input type="file" accept="image/*" hidden onchange="pickSorpresa(this)"></label>`;

// Tarjeta de Inicio: no sale antes de la hora (es sorpresa); durante los 10 minutos con cuenta regresiva; después,
// las fotos de ese momento (o subirla tarde). Con varios al día muestra el último que llegó.
export function sorpresaCard() {
  const p = partnerUid(); if (!p) return '';
  const ph = spPhase(), tk = todayKey(), i = spIdx(), mine = mySpDone(), theirs = partnerSpDone();
  if (ph === 'before') return '';
  const head = `<div class="row"><span class="label">⚡ ${title(i, spCount())}</span><span class="pill ${ph === 'open' ? 'hot' : ''}">${ph === 'open' ? `<span id="spCount">${countTxt()}</span>` : `fue a las ${spTime(tk, i)}`}</span></div>`;
  if (ph === 'open' && !mine) return `<div class="glass stack sp-card sp-live">${head}
    <p class="small" style="margin:0"><b>¡Ahora!</b> Toma una foto de lo que estás haciendo en este momento. ${theirs ? `${esc(partnerName())} ya subió la suya 👀` : ''}</p>
    ${pickBtn('Tomar mi foto')}</div>`;
  return `<div class="glass stack sp-card">${head}
    <div class="daily-pair">${slot(tk, uid(), true, i)}${slot(tk, p, mine, i)}</div>
    ${!mine ? `${pickBtn(ph === 'open' ? 'Tomar mi foto' : 'Subirla tarde', ph !== 'open')}` : ''}
    ${!mine && ph === 'after' ? '<p class="tiny muted center" style="margin:0">Todavía cuenta para la racha; en la Liga vale menos que a tiempo.</p>' : ''}</div>`;
}
const countTxt = () => { const s = Math.max(0, Math.round((spMins()[Math.max(0, spIdx())] + WINDOW_MIN - nowMin()) * 60)); return `quedan ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

// Álbum (Momentos → Foto del día, abajo): días anteriores y los momentos de hoy que ya no salen en Inicio
export function sorpresaAlbumHTML() {
  const p = partnerUid(), tk = todayKey(), cur = spIdx(), has = x => x && (x[uid()] || (p && x[p]));
  const past = (S.data.sorpresa || []).filter(d => d.id <= tk).sort((a, b) => b.id.localeCompare(a.id))
    .flatMap(d => spMoments(d).filter(([i, x]) => has(x) && (d.id < tk || i < cur)).reverse().map(([i]) => [d.id, i])).slice(0, 30);
  if (!past.length) return '';
  const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
  return `<span class="label">⚡ Momentos sorpresa</span>${past.map(([day, i]) => { const t = spTime(day, i); return `<div class="glass stack" style="gap:8px">
    <span class="small muted">${cap(parseDate(day).toLocaleDateString('es', { weekday: 'long', day: 'numeric', month: 'long' }))}${i ? ` · el ${i + 1}.º` : ''}${t ? ` · a las ${t}` : ''}</span>
    <div class="daily-pair">${slot(day, uid(), true, i)}${p ? slot(day, p, true, i) : ''}</div></div>`; }).join('')}`;
}

let pending = null;
async function pickSorpresa(input) {
  const f = input.files[0]; input.value = ''; if (!f) return;
  try { pending = await compressImage(f, 1080); } catch (e) { return photoError(e); }
  const late = spPhase() === 'after';
  openSheet(`<div class="stack"><h2>⚡ Tu momento sorpresa</h2><img src="${pending}" alt="" style="width:100%;max-height:50vh;object-fit:cover;border-radius:18px">
    <input id="spCap" placeholder="¿Qué estabas haciendo? (opcional)" maxlength="80" aria-label="Descripción">
    ${late ? '<p class="tiny muted" style="margin:0">⏰ Ya pasaron los 10 minutos: queda marcada como tarde.</p>' : ''}
    <button class="btn" id="spBtn" onclick="saveSorpresa()">Publicar</button></div>`);
}
async function saveSorpresa() {
  if (!pending) return;
  $('spBtn').disabled = true;
  const day = todayKey(), i = Math.max(0, spIdx()), id = `sp-${day}-${i ? key(i) + '-' : ''}${uid()}`, late = spPhase() === 'after', first = !mySpDone();
  const thumb = await makeThumb(pending).catch(() => null);
  const batch = writeBatch(db);
  batch.set(ref('photos', id), { data: pending }); cachePhoto(id, pending);
  if (thumb) { batch.set(ref('photos', thumbId(id)), { data: thumb }); cachePhoto(thumbId(id), thumb); }
  const mineE = { [uid()]: { photo: id, caption: $('spCap').value.trim(), at: Date.now(), late } };
  batch.set(ref('sorpresa', day), i ? { [key(i)]: mineE } : mineE, { merge: true });
  write(batch.commit());
  pending = null; closeSheet(); markActive();
  toast(partnerSpDone() ? `¡Listo! Ya puedes ver la de ${partnerName()}` : late ? 'Publicada (tarde)' : '¡A tiempo! ⚡');
  if (first) {
    if (!late) celebrate();
    notify('sorpresa', { title: `⚡ ${meForPartner()} ya subió su momento sorpresa`, body: partnerSpDone() ? 'Ya pueden ver las dos fotos 👀' : late ? 'Sube la tuya para verla' : 'Sube la tuya para verla: ¡corre!', url: './?open=sorpresa', tag: 'sorpresa-' + day + (i ? '-' + (i + 1) : '') });
  }
}

// Con la app abierta: al llegar la hora se avisa y se repinta Inicio; durante los 10 minutos corre la cuenta regresiva
let lastPhase = null;
setInterval(() => {
  if (!S.me) return;
  const ph = spIdx() + ':' + spPhase();
  if (lastPhase && ph !== lastPhase) {
    if (ph.endsWith(':open') && !mySpDone()) { toast('⚡ ¡Momento sorpresa! Tienes 10 minutos para tu foto'); navigator.vibrate?.([120, 60, 120]); }
    rerender('sorpresa');
  }
  lastPhase = ph;
  const c = document.getElementById('spCount'); if (c) c.textContent = countTxt();
}, 1000);

/* ---------- Administración → Juegos: cuántos momentos al día ---------- */
export function spAdminCard() {
  const f = S.settings.features?.sorpresa || {}, tk = todayKey(), n = spCount(tk), next = f.n || 1;
  const tomorrow = (() => { const d = parseDate(tk); d.setDate(d.getDate() + 1); return dayKey(d); })();
  return `<div class="glass stack"><span class="label">⚡ Momento sorpresa</span>
    <p class="small muted" style="margin:0">Cuántos hay cada día. Con más de uno, el día (10:00 a 21:00) se reparte y cada uno cae a una hora al azar en su parte.</p>
    <div class="chips">${[1, 2, 3].map(k => `<button class="chip ${next === k ? 'on' : ''}" onclick="spSetCount(${k})">${k} al día</button>`).join('')}</div>
    <p class="tiny muted" style="margin:0">Hoy: ${n === 1 ? '1 momento' : `${n} momentos`} (${spMins(tk).map(hhmm).join(', ')}).${next !== n ? ` Desde mañana: ${next}.` : ''} Mañana: ${surpriseMins(tomorrow, next).map(hhmm).join(', ')}.
      Los avisos al teléfono de los momentos extra necesitan el Worker v21.</p></div>`;
}
async function spSetCount(k) {
  const tk = todayKey(), d = parseDate(tk); d.setDate(d.getDate() + 1);
  if ((S.settings.features?.sorpresa?.n || 1) === k) return;
  if (!(await ask(`¿${k === 1 ? 'Un momento sorpresa' : `${k} momentos sorpresa`} al día? Empieza mañana (hoy se queda como está).`, { ok: 'Cambiar' }))) return;
  write(setDoc(coupleRef, { features: { sorpresa: { n: k, prev: spCount(tk), from: dayKey(d), at: Date.now() } } }, { merge: true }));
  setTimeout(() => window.admRender?.(), 300);
}
expose({ pickSorpresa, saveSorpresa, spSetCount });
