// 🛫 Modo lejos (1.23.0): cuando uno se va unos días, en Inicio sale para los dos una tarjeta con la cuenta regresiva para
// volver a verse, la hora de cada uno (si está en otro huso), «☀️ Buenos días» / «🌙 Buenas noches» y la foto del día de
// cada uno. Se apaga sola cuando llega la fecha de vuelta (sale «🏠 ¡Ya se ven hoy!» unas horas).
// Datos: couples/nosotros.away.<uid> = { place, until (ms), from (ms), tz (huso donde está quien viajó, se actualiza
//        solo), home (huso al activar = el de la casa), at }.
//        Saludos del día: thinks/<día>.x.gm.<uid> / x.gn.<uid> = ms (dentro de «x» para no sumarse a los corazones).
import { setDoc, deleteField } from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-firestore.js';
import { $, S, esc, expose, toast, openSheet, closeSheet, write, ref, coupleRef, todayKey, nameOf, partnerUid, partnerName, uid, celebrate, thumbId, go } from './core.js';
import { notify, meForPartner } from './push.js';
import { dailyPhotoId } from './daily.js';

const HOME_AFTER = 12 * 3600e3; // cuánto se queda «¡Ya se ven hoy!» después de la hora de vuelta
const myTz = () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch { return ''; } };
const entries = () => Object.entries(S.settings.away || {}).filter(([, a]) => a && a.until);
export const awayOf = who => (S.settings.away || {})[who] || null;
const isActive = a => a && Date.now() < a.until;
export const someoneAway = () => entries().some(([, a]) => isActive(a));

/* ---------- Tiempo ---------- */
function left(ms) {
  if (ms <= 0) return 'ya casi';
  const m = Math.round(ms / 60000), d = Math.floor(m / 1440), h = Math.floor((m % 1440) / 60), mi = m % 60;
  if (d) return `${d} ${d === 1 ? 'día' : 'días'}${h ? ` y ${h} ${h === 1 ? 'hora' : 'horas'}` : ''}`;
  if (h) return `${h} ${h === 1 ? 'hora' : 'horas'}${mi ? ` y ${mi} min` : ''}`;
  return `${Math.max(1, mi)} min`;
}
const clock = tz => { try { return new Date().toLocaleTimeString('es', { hour: 'numeric', minute: '2-digit', ...(tz ? { timeZone: tz } : {}) }); } catch { return ''; } };
const offsetMin = tz => { try { const d = new Date(), s = d.toLocaleString('en-US', { timeZone: tz }); return Math.round((new Date(s) - new Date(d.toLocaleString('en-US'))) / 60000); } catch { return 0; } };
const whenBack = until => new Date(until).toLocaleString('es', { weekday: 'long', day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit' });
const greetAt = (kind, who) => S.data.thinks.find(x => x.id === todayKey())?.x?.[kind]?.[who] || 0;
const hhmm = ms => new Date(ms).toLocaleTimeString('es', { hour: 'numeric', minute: '2-digit' });

/* ---------- Tarjeta de Inicio ---------- */
export function lejosCard() {
  const p = partnerUid(); if (!p || !S.me) return '';
  setTimeout(lejosSync, 0);
  const list = entries(), now = Date.now();
  const act = list.filter(([, a]) => isActive(a)), back = list.filter(([, a]) => !isActive(a) && now - a.until < HOME_AFTER);
  if (back.length && !act.length) {
    const [w] = back[0];
    try { const k = 'futari-lejos-home-' + back[0][1].until; if (!localStorage.getItem(k)) { localStorage.setItem(k, '1'); setTimeout(() => celebrate(), 400); } } catch {}
    return `<div class="glass stack lejos-card home"><span class="label">🏠 ¡Ya se ven hoy!</span>
      <span class="small">${w === uid() ? `Volviste de ${esc(back[0][1].place || 'tu viaje')}` : `${esc(nameOf(w))} volvió de ${esc(back[0][1].place || 'su viaje')}`}. Aprovechen el abrazo 🤗</span>
      ${w === uid() ? `<button class="link" style="align-self:flex-start" onclick="lejosClear()">Quitar</button>` : ''}</div>`;
  }
  if (!act.length) return `<button class="link lejos-start" onclick="lejosOpen()">🛫 ¿Te vas unos días? Activa el modo lejos</button>`;
  const [w, a] = act.find(([x]) => x === uid()) || act[0], me = w === uid(), pn = esc(partnerName());
  // home = huso de la casa (el del teléfono al activar); tz = el de donde está ahora quien viajó
  const homeTz = a.home || (me ? '' : myTz()), tzDiff = !!(a.tz && homeTz && a.tz !== homeTz && offsetMin(a.tz) !== offsetMin(homeTz));
  const slot = who => {
    const has = S.data.daily.find(d => d.id === todayKey())?.[who];
    return `<div class="lejos-pic">${has ? `<img data-photo="${thumbId(dailyPhotoId(todayKey(), who))}" alt="" onclick="go('s-moments');momTab('daily')">` : `<button class="empty" onclick="go('s-moments');momTab('daily')">${who === uid() ? '📷 Sube tu foto del día' : 'Aún no sube su foto'}</button>`}<small>${who === uid() ? 'Tú' : esc(nameOf(who))}${tzDiff ? ` · ${clock(who === w ? a.tz : homeTz)}` : ''}</small></div>`;
  };
  const g = (kind, e, l) => { const mine = greetAt(kind, uid()); return `<button class="btn ${mine ? 'ghost' : ''} small" style="width:100%" ${mine ? 'disabled' : `onclick="lejosGreet('${kind}')"`}>${e} ${mine ? 'Enviado' : l}</button>`; };
  const theirG = [['gm', '☀️ te dio los buenos días'], ['gn', '🌙 te dio las buenas noches']].map(([k, l]) => greetAt(k, p) ? `${pn} ${l} (${hhmm(greetAt(k, p))})` : '').filter(Boolean).join(' · ');
  return `<div class="glass stack lejos-card">
    <div class="row"><span class="label">🛫 ${me ? `Estás en ${esc(a.place || 'tu viaje')}` : `${esc(nameOf(w))} está en ${esc(a.place || 'su viaje')}`}</span>${me ? `<button class="link" onclick="lejosOpen()">Cambiar</button>` : ''}</div>
    <div class="lejos-count"><span class="tiny muted">Se vuelven a ver en</span><b id="lejosLeft" data-until="${a.until}">${left(a.until - now)}</b><span class="tiny muted">${esc(whenBack(a.until))}</span></div>
    ${tzDiff ? `<p class="small" style="margin:0;text-align:center">🕘 ${me ? 'Aquí' : 'Allá'} son las <b>${clock(a.tz)}</b> · ${me ? `donde ${pn}` : 'aquí'}, las <b>${clock(homeTz)}</b></p>` : ''}
    <div class="grid2">${g('gm', '☀️', 'Buenos días')}${g('gn', '🌙', 'Buenas noches')}</div>
    ${theirG ? `<p class="tiny muted" style="margin:0">${theirG}</p>` : ''}
    <div class="lejos-pics">${slot(uid())}${slot(p)}</div>
  </div>`;
}
// La cuenta regresiva avanza sola mientras Inicio está abierto
setInterval(() => { const el = $('lejosLeft'); if (el && !document.hidden) el.textContent = left(Number(el.dataset.until) - Date.now()); }, 30000);

/* ---------- Activar / cambiar ---------- */
const pad = n => String(n).padStart(2, '0');
function lejosOpen() {
  const a = awayOf(uid()), d = a && isActive(a) ? new Date(a.until) : new Date(Date.now() + 3 * 864e5);
  const date = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`, time = a && isActive(a) ? `${pad(d.getHours())}:${pad(d.getMinutes())}` : '18:00';
  openSheet(`<div class="stack"><h2>🛫 Modo lejos</h2>
    <p class="small muted" style="margin:-6px 0 0">Mientras estés fuera, a los dos les sale en Inicio cuánto falta para verse, la hora de cada uno y la foto del día. Se apaga sola cuando vuelvas.</p>
    <div><label class="f" for="lxPlace">¿A dónde vas?</label><input id="lxPlace" maxlength="40" placeholder="Ej: Guanacaste, Madrid, donde mi mamá" value="${esc(a?.place || '')}"></div>
    <div class="grid2"><div><label class="f" for="lxDate">Vuelvo el</label><input id="lxDate" type="date" value="${date}"></div>
      <div><label class="f" for="lxTime">A las</label><input id="lxTime" type="time" value="${time}"></div></div>
    <button class="btn" onclick="lejosSave()">${a && isActive(a) ? 'Guardar' : '🛫 Activar'}</button>
    ${a ? `<button class="btn ghost" onclick="lejosClear()">🏠 Ya volví</button>` : ''}</div>`);
}
function lejosSave() {
  const place = $('lxPlace').value.trim(), [y, m, d] = ($('lxDate').value || '').split('-').map(Number), [h, mi] = ($('lxTime').value || '18:00').split(':').map(Number);
  if (!y) return toast('Elige cuándo vuelves');
  const until = new Date(y, m - 1, d, h || 0, mi || 0).getTime();
  if (until <= Date.now()) return toast('La vuelta tiene que ser después de ahora');
  const was = awayOf(uid()), fresh = !was || !isActive(was);
  write(setDoc(coupleRef, { away: { [uid()]: { place, until, from: fresh ? Date.now() : was.from || Date.now(), tz: myTz(), home: fresh ? myTz() : was.home || myTz(), at: Date.now() } } }, { merge: true }));
  closeSheet(); toast(fresh ? '🛫 Modo lejos activado' : 'Guardado');
  if (fresh) notify('thinks', { title: `🛫 ${meForPartner()} activó el modo lejos`, body: `${place ? `Está en ${place}. ` : ''}Vuelve el ${whenBack(until)}`, url: './?open=home', tag: 'lejos' });
}
function lejosClear() {
  const a = awayOf(uid()), early = a && isActive(a);
  write(setDoc(coupleRef, { away: { [uid()]: deleteField() } }, { merge: true }));
  closeSheet(); toast(early ? '🏠 ¡Bienvenido de vuelta!' : 'Listo');
  if (early) { celebrate(); notify('thinks', { title: `🏠 ${meForPartner()} ya volvió`, body: '¡Ya se pueden ver! 🤗', url: './?open=home', tag: 'lejos' }); }
}
function lejosGreet(kind) {
  if (greetAt(kind, uid())) return;
  write(setDoc(ref('thinks', todayKey()), { x: { [kind]: { [uid()]: Date.now() } } }, { merge: true }));
  celebrate('hearts');
  const a = awayOf(uid()), from = a && isActive(a) && a.place ? ` desde ${a.place}` : '';
  notify('thinks', kind === 'gm' ? { title: `☀️ ${meForPartner()} te da los buenos días${from}`, body: 'Que tengas un lindo día 💛', url: './?open=home', tag: 'lejos-gm' }
    : { title: `🌙 ${meForPartner()} te da las buenas noches${from}`, body: 'Que descanses 💤', url: './?open=home', tag: 'lejos-gn' });
}

// Quien viajó: si su teléfono cambió de huso (llegó a otro país), se actualiza solo; y lo vencido se limpia
let tzChecked = '';
export function lejosSync() {
  if (!S.me) return;
  const a = awayOf(uid()); if (!a) return;
  if (Date.now() - a.until > HOME_AFTER) { write(setDoc(coupleRef, { away: { [uid()]: deleteField() } }, { merge: true })); return; }
  const tz = myTz();
  if (isActive(a) && tz && a.tz !== tz && tzChecked !== tz) { tzChecked = tz; write(setDoc(coupleRef, { away: { [uid()]: { tz } } }, { merge: true })); }
}

expose({ lejosOpen, lejosSave, lejosClear, lejosGreet });
