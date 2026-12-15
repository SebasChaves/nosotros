// Se acomoda solo (1.41.0): cada teléfono aprende qué secciones abre su dueño y a qué hora del día, para ordenar «Más» y
// los accesos rápidos de Inicio («⚡ Lo que más usas»). Lo aprendido queda solo en este teléfono (localStorage
// «futari-uso-<uid>»): no se sube ni lo ve nadie. Lo que cada uno elige va en su perfil:
//   prefs.auto = { more: true|false (orden de Más por uso), hora: true|false (accesos rápidos según la hora) }
//   y la tarjeta de accesos rápidos se prende en prefs.home (id «quick»; viene apagada).
// Todo viene apagado: por defecto todo sigue a mano, como antes.
// Cada vez que se abre una sección suma 1 a esa sección y a su franja (mañana 5–12, tarde 12–19, noche 19–5). Lo viejo
// pesa menos: vale la mitad cada 14 días. Volver a la misma sección antes de 90 s no cuenta otra vez. Hasta juntar READY
// aperturas no se usa y queda el orden a mano.
import { S, uid, profile, SECTIONS, screenHooks } from './core.js';

const HALF = 14 * 864e5, GAP = 90e3;
export const READY = 12;
const IDS = new Set(SECTIONS.map(([k]) => k));
const key = () => 'futari-uso-' + (S.me?.uid || '');
const load = () => { try { return JSON.parse(localStorage.getItem(key())) || {}; } catch { return {}; } };
const save = d => { try { localStorage.setItem(key(), JSON.stringify(d)); } catch {} };
const fade = (v, t, now) => (v || 0) * Math.pow(0.5, (now - t) / HALF);

// 0 = mañana, 1 = tarde, 2 = noche
export const franja = (h = new Date().getHours()) => h >= 5 && h < 12 ? 0 : h >= 12 && h < 19 ? 1 : 2;
export const FRANJAS = ['mañana', 'tarde', 'noche'];
export const autoPrefs = () => profile(uid()).prefs?.auto || {};
export const usoCount = () => load().n || 0;
export const usoReady = () => usoCount() >= READY;

let last = { id: '', at: 0 };
screenHooks.push(id => {
  if (!S.me || !IDS.has(id)) return;
  const now = Date.now();
  if (last.id === id && now - last.at < GAP) { last.at = now; return; }
  last = { id, at: now };
  const d = load(), e = d.s?.[id] || { a: 0, b: [0, 0, 0], t: now }, f = franja();
  e.a = fade(e.a, e.t, now) + 1;
  e.b = [0, 1, 2].map(i => fade(e.b?.[i], e.t, now) + (i === f ? 1 : 0));
  e.t = now;
  save({ ...d, s: { ...(d.s || {}), [id]: e }, n: (d.n || 0) + 1 });
});

// Puntaje de cada sección; «byHour» da más peso a lo que se abre en esta franja del día
function scores(byHour) {
  const d = load(), now = Date.now(), f = franja(), out = {};
  for (const [id, e] of Object.entries(d.s || {})) out[id] = byHour ? fade(e.b?.[f], e.t, now) + fade(e.a, e.t, now) * 0.2 : fade(e.a, e.t, now);
  return out;
}
// Ordena la lista por uso; lo que casi no se usa queda detrás, en el orden en que venía (el de a mano)
export function byUse(ids, byHour = false) {
  const s = scores(byHour), v = id => (s[id] || 0) >= 0.3 ? s[id] : 0;
  return ids.map((id, i) => [id, i]).sort((x, y) => v(y[0]) - v(x[0]) || x[1] - y[1]).map(x => x[0]);
}
// Lo último que se abrió (para «Recientes» en Más), del más reciente al más viejo
export function recentIds() {
  const s = load().s || {};
  return Object.keys(s).filter(id => IDS.has(id)).sort((a, b) => (s[b].t || 0) - (s[a].t || 0));
}
export function usoForgetAll() { try { localStorage.removeItem(key()); } catch {} }
