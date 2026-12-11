// 🟢 Activo ahora (1.54.0): mientras la app está abierta y a la vista, cada teléfono guarda «estoy aquí» en
// presence/<uid> = { at, on } (al abrir, cada minuto y al salir). Cuenta como activo si on y la última señal tiene
// menos de ACTIVE_MS: si el teléfono se apaga de golpe o el iPhone no avisa al cerrar, se cae solo.
// Se muestra como puntito verde en el avatar de la pareja (Inicio) y una línea bajo «Pensando en ti».
// Ajustes → Qué guarda Futari: «Mostrar cuándo estoy activo» (prefs.hidePresence). Como en WhatsApp: si lo apagas,
// se guarda { off: true } y tampoco ves el de tu pareja. No va en COLLECTIONS ni en el respaldo: no hace falta.
import { setDoc, onSnapshot } from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-firestore.js';
import { S, col, ref, uid, profile, partnerUid, partnerName, esc, toast, expose } from './core.js';

const BEAT_MS = 60e3, ACTIVE_MS = 150e3;
let state = {}, timer = null, started = false;

export const presenceHidden = () => !!profile(uid()).prefs?.hidePresence;

function beat(on) {
  if (!S.me) return;
  const data = presenceHidden() ? { at: 0, on: false, off: true } : { at: Date.now(), on, off: false };
  setDoc(ref('presence', uid()), data).catch(() => {});
}
function loop() {
  clearInterval(timer); timer = null;
  if (!S.me || document.hidden) return;
  if (!S.data.profiles?.length) { timer = setTimeout(loop, 2000); return; } // hasta saber si lo escondió
  beat(true);
  if (!presenceHidden()) timer = setInterval(() => { if (!document.hidden) beat(true); }, BEAT_MS);
}

// Estado de alguien: null si no hay dato o alguno de los dos lo escondió
export function presenceOf(id) {
  const p = state[id];
  if (!p || p.off || presenceHidden() || !p.at) return null;
  return { active: !!p.on && Date.now() - p.at < ACTIVE_MS, at: p.at };
}
const hhmm = t => new Date(t).toLocaleTimeString('es', { hour: 'numeric', minute: '2-digit' });
export function presenceText(id = partnerUid()) {
  const p = id && presenceOf(id); if (!p) return '';
  if (p.active) return '🟢 En Futari ahora';
  const min = Math.floor((Date.now() - p.at) / 60e3);
  if (min < 1) return 'Visto hace un momento';
  if (min < 60) return `Visto hace ${min} min`;
  const d = new Date(p.at), t0 = new Date(); t0.setHours(0, 0, 0, 0);
  if (d >= t0) return `Visto hoy a las ${hhmm(p.at)}`;
  if (d >= new Date(t0.getTime() - 864e5)) return `Visto ayer a las ${hhmm(p.at)}`;
  if (Date.now() - p.at < 7 * 864e5) return `Visto el ${d.toLocaleDateString('es', { weekday: 'long' })}`;
  return '';
}
// Para pintar en Inicio: puntito sobre el avatar y la línea de texto
export const presenceDot = (id = partnerUid()) => `<i class="pres-dot${presenceOf(id)?.active ? ' on' : ''}" data-pres-dot aria-hidden="true"></i>`;
export const presenceLine = () => { const t = presenceText(); return `<p class="tiny muted pres-line" data-pres-line style="margin:0"${t ? '' : ' hidden'}>${esc(t)}</p>`; };

// Actualiza lo que ya está pintado sin volver a pintar Inicio
function paint() {
  const p = partnerUid(), on = !!presenceOf(p)?.active, t = presenceText(p);
  document.querySelectorAll('[data-pres-dot]').forEach(el => el.classList.toggle('on', on));
  document.querySelectorAll('[data-pres-line]').forEach(el => { el.textContent = t; el.hidden = !t; });
}
function presInfo() { toast(presenceText() ? `${partnerName()}: ${presenceText().replace('🟢 ', '')}` : presenceHidden() ? 'Escondiste cuándo estás activo (Ajustes)' : `Aún no se sabe cuándo entró ${partnerName()}`); }

// app.js → listen(): devuelve la función para dejar de escuchar (al cerrar sesión)
export function startPresence() {
  const unsub = onSnapshot(col('presence'), s => {
    state = Object.fromEntries(s.docs.map(d => [d.id, d.data()]));
    paint();
  }, () => {});
  loop();
  if (!started) {
    started = true;
    document.addEventListener('visibilitychange', () => { if (document.hidden) { clearInterval(timer); timer = null; beat(false); } else loop(); });
    addEventListener('pagehide', () => beat(false));
    setInterval(paint, 30e3); // «hace N min» y el paso de activo a visto aunque no llegue nada
  }
  return () => { unsub(); clearInterval(timer); timer = null; state = {}; };
}
// settings.js: al cambiar el interruptor
export function presenceChanged() { loop(); paint(); }

expose({ presInfo });
