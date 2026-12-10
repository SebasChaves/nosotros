// Logros: medallas que se desbloquean solas según lo que hacen en la app.
import { $, S, esc, paint, on, onShow, expose, toast, celebrate, parseDate, today, daysBetween, partnerUid, plural, uid } from './core.js';
import { backBar } from './lists.js';
import { bestStreak } from './home.js';
import { dailyBothDays } from './daily.js';
import { cookedCount } from './recipes.js';
import { spMoments } from './sorpresa.js';

const D = () => S.data;
const p = () => partnerUid();
const bothAnswered = () => D().answers.filter(a => a.answers?.[uid()] && p() && a.answers?.[p()]).length;
const matches = () => D().lists.filter(l => { const v = l.votes || {}, a = v[uid()], b = p() && v[p()]; return a && b && (l.options || []).some(o => a[o] && b[o]); }).length;
const quizDone = () => D().quiz.filter(r => Object.keys(r.guesses?.[uid()] || {}).length >= r.qs.length && p() && Object.keys(r.guesses?.[p()] || {}).length >= r.qs.length);
const visits = () => D().places.reduce((s, x) => s + (x.visits || []).length, 0);
const daysTogether = () => S.settings.start ? daysBetween(parseDate(S.settings.start), today()) : 0;
const hearts = () => D().thinks.reduce((s, t) => s + Object.entries(t).filter(([k]) => k !== 'id').reduce((a, [, v]) => a + (Number(v) || 0), 0), 0);
const countries = () => new Set(D().pins.map(x => x.country).filter(Boolean)).size;
// 1.47.0: logros de lo que se agregó después (¿Qué respondería?, diario, momento sorpresa, preguntas, mascota, juegos, liga)
const guessBoth = () => (D().guess || []).filter(g => g[uid()] && p() && g[p()]);
const perfectDays = () => guessBoth().filter(g => g[uid()].guess === g[p()].me && g[p()].guess === g[uid()].me).length;
const diaryBoth = () => (D().diary || []).filter(d => d[uid()] && p() && d[p()]).length;
const spBoth = () => (D().sorpresa || []).reduce((s, d) => s + spMoments(d).filter(([, x]) => p() && x[uid()] && x[p()]).length, 0);
const written = () => (D().myqs || []).filter(x => x.t && x.by).length;
const talk = () => [...(D().answers || []), ...(D().guess || [])].reduce((s, x) => s + (x.chat || []).length, 0);
const petDays = () => { const x = (D().pet || []).find(q => q.id === 'main'); return x?.hatchedAt ? Math.floor((Date.now() - x.hatchedAt) / 864e5) : 0; };
const frutaLv = () => Math.max(0, ...(D().fruta || []).filter(a => /^p-/.test(a.id)).map(a => (a.lv || 1) - 1));
const ligaMonths = () => (D().liga || []).filter(l => /^\d{4}-\d{2}$/.test(l.id) && l.closed).length;
const mejengas = () => (D().mejengas || []).filter(m => m.status === 'final').length;

// [id, emoji, nombre, descripción, progreso(), meta]
const BADGES = [
  ['note-1', '💌', 'Primera nota', 'Escribir la primera nota de amor', () => D().notes.length, 1],
  ['note-50', '💌', 'Cartero del amor', '50 notas en el frasco', () => D().notes.length, 50],
  ['heart-100', '❤️', '100 corazones', 'Mandar 100 "pensando en ti" entre los dos', hearts, 100],
  ['streak-7', '🔥', 'Una semana juntos', 'Racha de 7 días', bestStreak, 7],
  ['streak-30', '🔥', 'Un mes sin fallar', 'Racha de 30 días', bestStreak, 30],
  ['streak-100', '☄️', 'Imparables', 'Racha de 100 días', bestStreak, 100],
  ['q-10', '💬', 'Buenas pláticas', '10 preguntas del día respondidas por los dos', bothAnswered, 10],
  ['q-100', '🗣️', 'Se lo saben todo', '100 preguntas del día respondidas por los dos', bothAnswered, 100],
  ['daily-7', '📷', 'Una semana en fotos', '7 días con foto del día de los dos', dailyBothDays, 7],
  ['daily-30', '🎞️', 'Álbum de un mes', '30 días con foto del día de los dos', dailyBothDays, 30],
  ['moment-1', '📸', 'Primer recuerdo', 'Guardar el primer momento', () => D().moments.length, 1],
  ['moment-25', '📚', 'Historia larga', '25 momentos guardados', () => D().moments.length, 25],
  ['match-1', '💞', 'Pensamos igual', 'Coincidir en un match de Decidir', matches, 1],
  ['quiz-5', '🧠', 'Se conocen', 'Jugar 5 rondas del quiz', () => quizDone().length, 5],
  ['coupon-1', '🎟️', 'Vale cumplido', 'Canjear el primer cupón', () => D().coupons.filter(c => c.redeemedAt).length, 1],
  ['coupon-10', '🎁', 'Consentidos', '10 cupones canjeados', () => D().coupons.filter(c => c.redeemedAt).length, 10],
  ['bucket-1', '✅', 'Sueño cumplido', 'Tachar el primer sueño de la bucket list', () => D().bucket.filter(b => b.done).length, 1],
  ['bucket-10', '🌟', 'Soñadores', '10 sueños cumplidos', () => D().bucket.filter(b => b.done).length, 10],
  ['challenge-10', '🏆', 'Retadores', 'Cumplir 10 retos de la semana', () => D().challenges.filter(c => c.doneAt).length, 10],
  ['game-10', '🎭', 'Fiesteros', 'Jugar 10 partidas del juego de retos', () => D().games.length, 10],
  ['trip-1', '✈️', 'Primer viaje', 'Planear el primer viaje juntos', () => D().trips.length, 1],
  ['trip-3', '🧳', 'Trotamundos', '3 viajes juntos', () => D().trips.length, 3],
  ['map-10', '🗺️', 'Exploradores', '10 lugares en el mapa', () => D().pins.length, 10],
  ['country-3', '🌎', 'Internacionales', 'Lugares en 3 países', countries, 3],
  ['food-10', '🍽️', 'Foodies', '10 salidas a comer registradas', visits, 10],
  ['cook-10', '👩‍🍳', 'Chefs en casa', '10 recetas en el menú', cookedCount, 10],
  ['shows-25', '🍿', 'Cinéfilos', '25 pelis o series vistas', () => D().shows.filter(s => s.status === 'seen').length, 25],
  ['songs-10', '🎵', 'Su banda sonora', '10 canciones en la playlist', () => D().songs.length, 10],
  ['plans-10', '🗓️', 'Agenda llena', '10 planes en el calendario', () => D().events.length, 10],
  ['money-50', '💸', 'Cuentas claras', 'Anotar 50 gastos', () => D().expenses.filter(e => e.type !== 'settle').length, 50],
  ['goal-1', '🐷', 'Primera alcancía llena', 'Llenar una alcancía', () => D().money.filter(g => g.kind === 'goal' && g.done).length, 1],
  ['outing-5', '🎉', 'Salidas con control', '5 salidas con «Salimos»', () => new Set(D().expenses.map(e => e.outing).filter(Boolean)).size, 5],
  ['crave-20', '🍓', 'Consentidores', 'Cumplir 20 antojos', () => D().cravings.filter(c => c.done && !c.fav).length, 20],
  ['places-photo', '📷', 'Fotógrafos de platos', '5 visitas a restaurantes con foto', () => D().places.reduce((s, x) => s + (x.visits || []).filter(v => v.photo).length, 0), 5],
  ['arrows-30', '🏹', 'Flechas maestras', 'Llegar al nivel 30 de Flechas (uno de los dos)', () => Math.max(0, ...D().arrows.filter(a => /^p-/.test(a.id)).map(a => (a.lv || 1) - 1)), 30],
  ['days-365', '💍', 'Un año juntos', '365 días juntos', daysTogether, 365],
  ['days-1000', '🎉', 'Mil días', '1.000 días juntos', daysTogether, 1000],
  ['guess-10', '🔮', 'Se leen la mente', '10 días de «¿Qué respondería?» jugados por los dos', () => guessBoth().length, 10],
  ['guess-perfect', '💞', 'Telepatía', '5 días perfectos en «¿Qué respondería?» (los dos adivinan)', perfectDays, 5],
  ['guess-100', '🧿', 'Se conocen de memoria', '100 días de «¿Qué respondería?» jugados por los dos', () => guessBoth().length, 100],
  ['diary-7', '📖', 'Querido diario', '7 días en que los dos escriben en el diario', diaryBoth, 7],
  ['diary-30', '📚', 'Una historia escrita', '30 días de diario de los dos', diaryBoth, 30],
  ['sorpresa-5', '⚡', 'Siempre listos', '5 momentos sorpresa con foto de los dos', spBoth, 5],
  ['sorpresa-30', '📸', 'Paparazzi', '30 momentos sorpresa con foto de los dos', spBoth, 30],
  ['myq-5', '✍️', 'Curiosos', 'Escribirse 5 preguntas (del día o con opciones)', written, 5],
  ['talk-20', '💬', 'Sobremesa', '20 comentarios en sus respuestas', talk, 20],
  ['pet-30', '🐾', 'Un mes con su mascota', 'Su mascota cumple 30 días de nacida', petDays, 30],
  ['fruta-50', '🍍', 'Pura frutita', 'Llegar al nivel 50 de Pura fruta (uno de los dos)', frutaLv, 50],
  ['liga-3', '🏆', 'Temporada completa', 'Jugar 3 meses de la Liga del mes', ligaMonths, 3],
  ['mejenga-10', '⚽', 'Mejengueros', '10 mejengas registradas', mejengas, 10],
];
export const badgeState = () => BADGES.map(([id, e, name, desc, fn, goal]) => { let n = 0; try { n = Number(fn()) || 0; } catch {} return { id, e, name, desc, n: Math.min(n, goal), goal, done: n >= goal }; });
export const badgeCount = () => { const s = badgeState(); return [s.filter(b => b.done).length, s.length]; };

// Avisos de logros nuevos. Se empieza a vigilar unos segundos después de entrar, cuando ya llegaron los datos.
let ready = false;
const key = () => `futari-badges-${uid()}`;
function check() {
  if (!ready || !S.me) return;
  const done = badgeState().filter(b => b.done);
  let seen = null; try { seen = JSON.parse(localStorage.getItem(key())); } catch {}
  if (!seen) { try { localStorage.setItem(key(), JSON.stringify(done.map(b => b.id))); } catch {} return; }
  const fresh = done.filter(b => !seen.includes(b.id));
  if (!fresh.length) return;
  try { localStorage.setItem(key(), JSON.stringify([...seen, ...fresh.map(b => b.id)])); } catch {}
  toast(`🏅 Logro: ${fresh[0].e} ${fresh[0].name}${fresh.length > 1 ? ` y ${fresh.length - 1} más` : ''}`);
  celebrate();
}
let timer = null;
export function startBadgeWatch() { ready = false; clearTimeout(timer); timer = setTimeout(() => { ready = true; check(); }, 4000); }
const debounced = (() => { let t; return () => { clearTimeout(t); t = setTimeout(check, 800); }; })();

function render() {
  const s = badgeState(), done = s.filter(b => b.done).length;
  paint('s-badges', `${backBar('Logros')}
    <div class="glass center stack"><div class="money grad-text">${done} de ${s.length}</div><div class="progress"><i style="width:${Math.round(done / s.length * 100)}%"></i></div>
      <span class="small muted">Se desbloquean solos mientras usan la app</span></div>
    <div class="badges">${[...s].sort((a, b) => b.done - a.done || (b.n / b.goal) - (a.n / a.goal)).map(b => `
      <div class="badge-card ${b.done ? 'on' : ''}"><div class="be">${b.e}</div><b>${esc(b.name)}</b><span class="tiny muted">${esc(b.desc)}</span>
        ${b.done ? '<span class="pill ok">Desbloqueado</span>' : `<div class="progress" style="height:6px"><i style="width:${Math.round(b.n / b.goal * 100)}%"></i></div><span class="tiny muted">${b.n} / ${b.goal}</span>`}</div>`).join('')}</div>`);
}

on('notes thinks answers daily moments lists quiz coupons bucket challenges games trips pins places menu shows songs events moods guess diary sorpresa myqs pet fruta liga mejengas', debounced);
on('notes thinks answers daily moments lists quiz coupons bucket challenges games trips pins places menu shows songs events guess diary sorpresa myqs pet fruta liga mejengas', () => { if ($('s-badges').classList.contains('active')) render(); });
onShow('s-badges', render);
expose({});
