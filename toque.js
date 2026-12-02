// 💓 Toque (1.23.0): «Pensando en ti» con tipos (corazón, latido, abrazo, beso, te extraño), cada uno con su vibración y
// su animación, y «🔥 se pensaron al mismo tiempo» si los dos mandan uno con menos de un minuto de diferencia.
// Datos: thinks/<día> = { <uid>: n (el contador de siempre), x: { t: { <uid>: { k, at } }, sync: n, syncAt } }.
// Todo lo nuevo va dentro de «x» (un objeto) para que las sumas de corazones (badges, week, admin, Worker) lo ignoren.
// En el iPhone no vibra (Safari no deja); en Android vibra con la app abierta y en el aviso (sw.js, etiqueta «toque-<tipo>»).
import { setDoc, increment } from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-firestore.js';
import { S, esc, expose, toast, write, ref, todayKey, partnerUid, partnerName, uid, celebrate, on } from './core.js';
import { notify, meForPartner } from './push.js';

// tipo: [emoji, nombre, texto del aviso, cuerpo del aviso, vibración] (la vibración se repite en sw.js)
export const TOQUES = {
  corazon: ['❤️', 'Corazón', 'está pensando en ti', 'Mándale un corazón de vuelta', [70]],
  latido: ['💓', 'Latido', 'te mandó un latido', 'Pum-pum… pum-pum 💓', [90, 110, 90, 500, 90, 110, 90]],
  abrazo: ['🤗', 'Abrazo', 'te mandó un abrazo', 'Uno apretadito 🤗', [600, 120, 600]],
  beso: ['😘', 'Beso', 'te mandó un beso', 'Muak 😘', [40, 60, 40, 60, 220]],
  extrano: ['🥺', 'Te extraño', 'te extraña', 'Ya quiere verte 🥺', [300, 200, 300, 200, 300]],
};
const SYNC_MS = 60e3;
const dayDoc = (k = todayKey()) => S.data.thinks.find(x => x.id === k) || {};
const lastOf = who => dayDoc().x?.t?.[who] || null;
export const syncTotal = () => S.data.thinks.reduce((s, d) => s + (Number(d.x?.sync) || 0), 0);
export const lastToqueFrom = who => lastOf(who);

/* ---------- Animaciones ---------- */
function bigEmoji(e, text = '') {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const el = document.createElement('div');
  el.className = 'toque-fx'; el.setAttribute('aria-hidden', 'true');
  el.innerHTML = `<span class="e">${e}</span>${text ? `<b>${esc(text)}</b>` : ''}`;
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 2200);
}
function fx(k) {
  const t = TOQUES[k] || TOQUES.corazon;
  navigator.vibrate?.(t[4]);
  if (k === 'corazon') celebrate('hearts'); else { bigEmoji(t[0]); celebrate('hearts'); }
}
function syncFx() {
  navigator.vibrate?.([90, 110, 90, 300, 90, 110, 90, 300, 400]);
  bigEmoji('🔥', '¡Se pensaron al mismo tiempo!');
  celebrate();
}

/* ---------- Mandar ---------- */
let lastPush = 0;
export function sendToque(k = 'corazon') {
  if (!TOQUES[k]) k = 'corazon';
  const p = partnerUid(), now = Date.now(), their = p && lastOf(p), d = dayDoc();
  // Al mismo tiempo: la pareja mandó uno hace menos de un minuto y ese todavía no hizo pareja con otro mío
  const sync = !!(their && now - their.at < SYNC_MS && !(Number(d.x?.syncAt) >= their.at));
  write(setDoc(ref('thinks', todayKey()), { [uid()]: increment(1), x: { t: { [uid()]: { k, at: now } }, ...(sync ? { sync: increment(1), syncAt: now } : {}) } }, { merge: true }));
  lastSeen = Math.max(lastSeen, now);
  if (sync) syncFx(); else fx(k);
  if (sync) toast(`🔥 ¡${partnerName()} y tú se pensaron al mismo tiempo!`);
  else if (k !== 'corazon') toast(`${TOQUES[k][0]} ${TOQUES[k][1]} enviado`);
  // Aviso: el corazón simple como mucho uno cada 10 minutos (como antes); los demás, uno por minuto
  const gap = k === 'corazon' ? 10 * 60e3 : 60e3;
  if (!p) return;
  if (sync) { lastPush = now; notify('thinks', { title: `🔥 ¡${meForPartner()} y tú se pensaron al mismo tiempo!`, body: `${TOQUES[k][0]} Te mandó un ${TOQUES[k][1].toLowerCase()} justo cuando tú le mandabas el tuyo`, url: './?open=home', tag: 'toque-sync' }); }
  else if (now - lastPush > gap) { lastPush = now; const t = TOQUES[k]; notify('thinks', { title: `${t[0]} ${meForPartner()} ${t[2]}`, body: t[3], url: './?open=home', tag: 'toque-' + k }); }
}

/* ---------- Llega uno con la app abierta ---------- */
let lastSeen = null;
function checkIncoming() {
  const p = partnerUid(); if (!p || !S.me) return;
  const t = lastOf(p), at = t?.at || 0;
  if (lastSeen === null) { lastSeen = Math.max(at, Date.now() - 5000); return; } // al abrir no se repite lo de antes
  if (at <= lastSeen) return;
  lastSeen = at;
  const d = dayDoc(), k = TOQUES[t.k] ? t.k : 'corazon';
  if (Number(d.x?.syncAt) === at) { syncFx(); toast(`🔥 ¡${partnerName()} y tú se pensaron al mismo tiempo!`); }
  else { fx(k); toast(`${TOQUES[k][0]} ${partnerName()} ${TOQUES[k][2]}`); }
}
on('thinks', checkIncoming);

// Botones de la tarjeta «Hoy» (home.js)
export function toqueRow() {
  const p = partnerUid(), n = syncTotal(), t = p && lastOf(p);
  const when = t ? new Date(t.at).toLocaleTimeString('es', { hour: 'numeric', minute: '2-digit' }) : '';
  return `<div class="toque-row">${Object.entries(TOQUES).filter(([k]) => k !== 'corazon').map(([k, [e, l]]) => `<button class="toque-btn" onclick="sendToque('${k}')" aria-label="Mandar ${l}"><span>${e}</span><small>${l}</small></button>`).join('')}</div>
    ${t || n ? `<p class="tiny muted" style="margin:0">${t ? `Lo último de ${esc(partnerName())}: ${TOQUES[t.k]?.[0] || '❤️'} ${esc((TOQUES[t.k]?.[1] || 'Corazón').toLowerCase())} a las ${when}` : ''}${t && n ? ' · ' : ''}${n ? `🔥 ${n === 1 ? '1 vez' : n + ' veces'} al mismo tiempo` : ''}</p>` : ''}`;
}

expose({ sendToque });
