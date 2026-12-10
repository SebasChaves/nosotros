// Lo que Futari aprende de ustedes (1.45.0). Todo se apaga y se borra desde Ajustes → 🧠 Lo que Futari sabe.
//  1. Horarios: cada teléfono anota a qué hora abre la app por primera vez cada día y hasta qué hora la usa
//     (localStorage «futari-horas-<uid>», últimos 28 días; no se sube). Con 5 días o más calcula la hora típica de la
//     mañana y de la noche. Si la persona prende «Avisos a mi hora» (prefs.learn.notif), se guarda en su perfil
//     learn = { am, pm, diary } (minutos del día, de 15 en 15) y el Worker (v23) manda a esas horas los avisos que antes
//     salían a hora fija: casilla del adviento, «Hoy es…» y recordatorios sin hora (am), racha/mascota (pm) y diario (diary).
//  2. Inicio por uso: home.js cuenta qué tarjetas toca cada uno (en el teléfono) y, con prefs.auto.home, las ordena.
//  3. Preguntas a su gusto: pregunta.js (typeScores / myqs/_cfg.learn).
//  4. Recomendaciones: tarjeta «✨ Para ustedes» de Inicio (tipsCard), sale de lo que ya guardaron (restaurantes, recetas,
//     pelis, gastos de salidas). No guarda nada nuevo.
//  5. La pantalla que muestra todo esto (aprendeHTML, en Ajustes).
import { setDoc, deleteField, arrayUnion } from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-firestore.js';
import { S, esc, uid, partnerName, profile, write, ref, plural, today, todayKey, dayKey, parseDate, epochDay, screenHooks, on, expose, toast, ask } from './core.js';
import { DEFAULT_IDEAS } from './data.js';
import { RECIPES } from './recipes-data.js';
import { menuOrder, sectionName, hiddenInMore } from './menu.js';
import { autoPrefs, byUse, usoCount, usoForgetAll } from './uso.js';
import { Q_TYPES, typeScores, typeWeights, qLearnOn, qCfg } from './pregunta.js';

/* ---------- 1. Horarios ---------- */
const HKEY = () => 'futari-horas-' + (S.me?.uid || '');
const loadH = () => { try { return JSON.parse(localStorage.getItem(HKEY())) || {}; } catch { return {}; } };
const saveH = d => { try { localStorage.setItem(HKEY(), JSON.stringify(d)); } catch {} };
const DAY_START = 4 * 60; // antes de las 4:00 cuenta como la noche del día anterior
function markNow() {
  if (!S.me || document.hidden) return;
  const n = new Date(), m = n.getHours() * 60 + n.getMinutes(), d = loadH(), days = d.days || {};
  let key = todayKey(), mm = m;
  if (m < DAY_START) { const y = today(); y.setDate(y.getDate() - 1); key = dayKey(y); mm = m + 1440; }
  const x = days[key] || {};
  if (m >= DAY_START && (x.f === undefined || mm < x.f)) x.f = mm; // primera vez que la abre en el día
  x.l = Math.max(x.l || 0, mm); // última vez que la está usando
  days[key] = x;
  const keep = Object.keys(days).sort().slice(-28);
  saveH({ days: Object.fromEntries(keep.map(k => [k, days[k]])) });
}
const median = a => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : null; };
const round15 = m => Math.round(m / 15) * 15;
const clamp = (m, a, b) => Math.max(a, Math.min(b, m));
export const fmtMin = m => { m = ((m % 1440) + 1440) % 1440; const h = Math.floor(m / 60), mi = m % 60; return `${h % 12 || 12}:${String(mi).padStart(2, '0')} ${h < 12 ? 'a. m.' : 'p. m.'}`; };
// { wake, night, days } con lo de los últimos 21 días; wake/night son null si todavía no hay 5 días
export function learnedTimes() {
  const days = Object.entries(loadH().days || {}).sort(([a], [b]) => a.localeCompare(b)).slice(-21).map(([, v]) => v);
  const f = days.map(d => d.f).filter(m => m !== undefined && m >= DAY_START && m <= 13 * 60);
  const l = days.map(d => d.l).filter(m => m >= 17 * 60);
  return { wake: f.length >= 5 ? round15(median(f)) : null, night: l.length >= 5 ? round15(median(l)) : null, days: days.length };
}
// Las horas de los avisos: la mañana un poquito antes de cuando suele abrirla; la racha 1 h antes de su hora de dormir;
// el diario 30 min antes (con límites para que nada llegue de madrugada)
export function noticeTimes() {
  const t = learnedTimes();
  return {
    am: t.wake !== null ? clamp(t.wake - 15, 6 * 60, 11 * 60) : null,
    pm: t.night !== null ? clamp(t.night - 60, 18 * 60, 22 * 60 + 30) : null,
    diary: t.night !== null ? clamp(t.night - 30, 19 * 60, 23 * 60) : null,
  };
}
export const learnPrefs = () => profile(uid()).prefs?.learn || {};
// Sube las horas al perfil (solo si «Avisos a mi hora» está prendido y cambiaron)
function syncTimes() {
  if (!S.me || !learnPrefs().notif) return;
  const t = noticeTimes(), cur = profile(uid()).learn || {};
  const next = { am: t.am ?? 480, pm: t.pm ?? 1200, diary: t.diary ?? 1290 };
  if (cur.am === next.am && cur.pm === next.pm && cur.diary === next.diary) return;
  write(setDoc(ref('profiles', uid()), { learn: { ...next, at: Date.now() } }, { merge: true }));
}
setInterval(markNow, 60e3);
document.addEventListener('visibilitychange', () => { if (!document.hidden) { markNow(); setTimeout(syncTimes, 3000); } });
screenHooks.push(() => markNow());
let started = false;
on('profiles', () => { if (S.me && !started) { started = true; markNow(); setTimeout(syncTimes, 5000); } });

/* ---------- 4. Recomendaciones: tarjeta «✨ Para ustedes» ---------- */
const OUT_CATS = ['🍽️', '🎬', '🎉'];
const daysAgo = key => Math.round((today() - parseDate(key)) / 864e5);
const pickDay = (list, salt = 0) => list[(epochDay() + salt) % list.length];
export function tips() {
  const out = [], D = S.data, pn = esc(partnerName());
  // Hace cuánto no salen: el último gasto de salidas (comida fuera, cine, fiesta) o la última visita a un restaurante
  const outs = [...(D.expenses || []).filter(e => e.type !== 'settle' && e.date && (e.outing || OUT_CATS.includes(e.cat))).map(e => e.date),
    ...(D.places || []).flatMap(p => (p.visits || []).map(v => v.date)).filter(Boolean)].filter(k => k <= todayKey()).sort();
  if (outs.length) {
    const n = daysAgo(outs[outs.length - 1]);
    if (n >= 14) {
      const ideas = [...DEFAULT_IDEAS, ...(D.ideas || [])].filter(i => i.place === 'afuera' && i.t), idea = ideas.length ? pickDay(ideas) : null;
      out.push({ e: '🍷', t: `Hace ${n} días que no salen juntos`, s: idea ? `¿Qué tal esta: ${esc(idea.e || '')} ${esc(idea.t)}?` : '¿Una cita esta semana?', a: "go('s-decide')", b: 'Ideas de citas' });
    }
  }
  // Restaurantes: uno por conocer, o uno que les encantó y al que hace mucho no van
  const avg = p => { const r = Object.values(p.ratings || {}).map(Number).filter(Boolean); return r.length ? r.reduce((a, b) => a + b, 0) / r.length : 0; };
  const lastVisit = p => (p.visits || []).map(v => v.date).filter(Boolean).sort().pop();
  const loved = (D.places || []).filter(p => p.status === 'been' && avg(p) >= 4 && lastVisit(p) && daysAgo(lastVisit(p)) >= 60);
  const want = (D.places || []).filter(p => p.status === 'want');
  if (loved.length) { const p = pickDay(loved, 1); out.push({ e: '⭐', t: `Hace ${Math.round(daysAgo(lastVisit(p)) / 30)} meses no van a ${esc(p.name)}`, s: `Le dieron ${avg(p).toFixed(1)} ⭐`, a: `go('s-places');setTimeout(()=>openPlace('${p.id}'),300)`, b: 'Ver' }); }
  else if (want.length) { const p = pickDay(want, 1); out.push({ e: '🍽️', t: `Tienen ${plural(want.length, 'restaurante', 'restaurantes')} por conocer`, s: `¿Y si prueban ${esc(p.name)}?`, a: `go('s-places');setTimeout(()=>openPlace('${p.id}'),300)`, b: 'Ver' }); }
  // Recetas: una favorita que hace mucho no cocinan, o una nueva del tipo que más cocinan
  const recs = [...RECIPES, ...(D.recipes || [])], byId = id => recs.find(r => r.id === id);
  const lastCook = id => (D.cooked || []).filter(c => c.rid === id).map(c => c.date).filter(Boolean).sort().pop();
  const favs = (D.recipefav || []).map(f => byId(f.id)).filter(Boolean).filter(r => !lastCook(r.id) || daysAgo(lastCook(r.id)) >= 30);
  if (favs.length) { const r = pickDay(favs, 2); out.push({ e: r.emoji || '👩‍🍳', t: `Hace tiempo no cocinan ${esc(r.name)}`, s: 'Es una de sus favoritas', a: `go('s-recipes');setTimeout(()=>openRecipe('${esc(r.id)}'),300)`, b: 'Ver receta' }); }
  else {
    const tags = {}; for (const c of D.cooked || []) for (const t of byId(c.rid)?.tags || []) tags[t] = (tags[t] || 0) + 1;
    const top = Object.entries(tags).sort((a, b) => b[1] - a[1])[0]?.[0], cooked = new Set((D.cooked || []).map(c => c.rid));
    const pool = top ? recs.filter(r => r.tags?.includes(top) && !cooked.has(r.id)) : [];
    if (pool.length) { const r = pickDay(pool, 2); out.push({ e: r.emoji || '👩‍🍳', t: `Para cocinar: ${esc(r.name)}`, s: 'Se parece a lo que más cocinan', a: `go('s-recipes');setTimeout(()=>openRecipe('${esc(r.id)}'),300)`, b: 'Ver receta' }); }
  }
  // Pelis y series: una de las pendientes, del tipo que más ven
  const seen = (D.shows || []).filter(s => s.status === 'seen'), movies = seen.filter(s => s.type === 'movie').length;
  const pending = (D.shows || []).filter(s => (s.status || 'want') === 'want');
  const likeType = seen.length >= 3 ? (movies >= seen.length / 2 ? 'movie' : 'tv') : '';
  const pool = likeType && pending.some(s => s.type === likeType) ? pending.filter(s => s.type === likeType) : pending;
  if (pool.length) { const s = pickDay(pool, 3); out.push({ e: s.type === 'tv' ? '📺' : '🎬', t: `Pendiente: ${esc(s.title)}`, s: likeType ? `Ven más ${likeType === 'movie' ? 'pelis' : 'series'}: esta es de las que les gustan` : 'Está en su lista de pendientes', a: `go('s-shows');setTimeout(()=>openShow('${s.id}'),300)`, b: 'Ver' }); }
  return out;
}
export function tipsCard() {
  const list = tips(); if (!list.length) return '';
  const k = Math.floor(Date.now() / 864e5), shown = [list[k % list.length], ...(list.length > 1 ? [list[(k + 1) % list.length]] : [])];
  return `<div class="glass stack"><span class="label">✨ Para ustedes</span>
    ${shown.map(x => `<div class="tip"><span class="e">${x.e}</span><span class="grow"><b>${x.t}</b><span class="tiny muted" style="display:block">${x.s}</span></span><button class="btn ghost small" onclick="${x.a}">${x.b}</button></div>`).join('')}
    <p class="tiny muted" style="margin:0">Sale de lo que guardan en Futari · ${plural(list.length, 'idea', 'ideas')} hoy</p></div>`;
}

/* ---------- 5. Pantalla «Lo que Futari sabe de ustedes» (Ajustes) ---------- */
export function aprendeHTML({ homeTop = [] } = {}) {
  const t = learnedTimes(), nt = noticeTimes(), lp = learnPrefs(), a = autoPrefs(), pn = esc(partnerName());
  const top = byUse(menuOrder().filter(id => !hiddenInMore(id))).slice(0, 5);
  const sc = typeScores(), w = typeWeights(), learnQ = qLearnOn(), maxW = Math.max(...Object.values(w));
  const nq = Object.values(sc).reduce((s, x) => s + x.n, 0);
  return `<div class="glass stack"><span class="label">🧠 Lo que Futari sabe de ustedes</span>
      <p class="small muted" style="margin:0">Futari aprende de cómo la usan para acomodarse a ustedes. Casi todo se queda en este teléfono; abajo dice qué se comparte. Se puede apagar y borrar.</p></div>

    <div class="glass stack"><span class="label">🕐 Tus horarios</span>
      ${t.wake !== null || t.night !== null ? `<p class="small" style="margin:0">Sueles abrir Futari ${t.wake !== null ? `a las <b>${fmtMin(t.wake)}</b>` : '(todavía no sé a qué hora)'} y usarla hasta ${t.night !== null ? `las <b>${fmtMin(t.night)}</b>` : '… (todavía no sé)'}</p>`
        : `<p class="small" style="margin:0">Todavía aprendiendo: ${plural(t.days, 'día', 'días')} de 5.</p>`}
      <label class="row" style="cursor:pointer"><span class="small">🔔 Mandarme los avisos a mi hora<span class="tiny muted" style="display:block">La casilla del adviento, «Hoy es…» y los recordatorios sin hora ${nt.am !== null ? `a las ${fmtMin(nt.am)}` : 'cerca de cuando la abres'} (en vez de las 8:00); la racha ${nt.pm !== null ? `a las ${fmtMin(nt.pm)}` : 'antes de que te duermas'} (en vez de las 8:00 p. m.) y el diario ${nt.diary !== null ? `a las ${fmtMin(nt.diary)}` : 'después'} (en vez de las 9:30 p. m.)</span></span>
        <input type="checkbox" ${lp.notif ? 'checked' : ''} onchange="learnNotif(this.checked)" aria-label="Avisos a mi hora"></label>
      ${lp.notif ? '<p class="tiny muted" style="margin:0">Tus horas se guardan en tu perfil para que el servicio de avisos sepa cuándo mandarlos. Mientras no haya 5 días, siguen a la hora de siempre.</p>' : ''}</div>

    <div class="glass stack"><span class="label">📋 Lo que más usas</span>
      ${usoCount() ? `<p class="small" style="margin:0">${top.map(id => esc(sectionName(id))).join(' · ')}</p>` : '<p class="small muted" style="margin:0">Todavía no hay datos.</p>'}
      ${homeTop.length ? `<p class="tiny muted" style="margin:0">En Inicio tocas más: ${homeTop.map(x => `«${esc(x)}»`).join(', ')}</p>` : ''}
      <label class="row" style="cursor:pointer"><span class="small">🏠 Ordenar Inicio por lo que más toco<span class="tiny muted" style="display:block">Los avisos (urgentes, antojos, momento sorpresa…) siguen arriba</span></span>
        <input type="checkbox" ${a.home ? 'checked' : ''} onchange="setAuto('home', this.checked)" aria-label="Ordenar Inicio por uso"></label>
      <button class="link" style="align-self:flex-start" onclick="setSec('menu')">Más y accesos rápidos: Tu menú → Se acomoda solo</button></div>

    <div class="glass stack"><span class="label">💬 Las preguntas que más disfrutan</span>
      <p class="tiny muted" style="margin:0">Según qué tan largo responden, si reaccionan, si comentan y qué preguntas cambian (${plural(nq, 'pregunta', 'preguntas')} con tipo hasta hoy).</p>
      ${Object.entries(Q_TYPES).map(([k, l]) => `<div class="learn-bar"><span class="small">${esc(l)}</span><i style="--w:${Math.round(w[k] / maxW * 100)}%"></i></div>`).join('')}
      <label class="row" style="cursor:pointer"><span class="small">✨ Que salgan más de las que les gustan<span class="tiny muted" style="display:block">Es para los dos: ${pn} también lo ve así</span></span>
        <input type="checkbox" ${learnQ ? 'checked' : ''} onchange="learnQuestions(this.checked)" aria-label="Preguntas a su gusto"></label></div>

    <div class="glass stack"><span class="label">✨ Recomendaciones</span>
      <p class="small muted" style="margin:0">La tarjeta «Para ustedes» de Inicio sugiere restaurantes, recetas, pelis y citas según lo que ya guardaron. Se prende o se apaga en Tu Inicio → Tarjetas.</p>
      <button class="link" style="align-self:flex-start" onclick="setSec('inicio')">Ir a Tu Inicio</button></div>

    <button class="btn ghost" onclick="learnForget()">🧹 Borrar lo que aprendió este teléfono</button>
    <p class="tiny muted center" style="margin:0">Borra tus horarios, lo que más usas y lo que tocas en Inicio. Las preguntas se aprenden de lo que ya respondieron, así que eso no se borra aquí.</p>`;
}
function learnNotif(v) {
  write(setDoc(ref('profiles', uid()), { prefs: { learn: { ...learnPrefs(), notif: v } }, ...(v ? {} : { learn: deleteField() }) }, { merge: true }));
  if (v) setTimeout(syncTimes, 800);
  toast(v ? 'Listo: los avisos te llegarán a tu hora 🔔' : 'Los avisos vuelven a la hora de siempre');
}
function learnQuestions(v) { write(setDoc(ref('myqs', '_cfg'), { learn: v }, { merge: true })); toast(v ? 'Saldrán más de las que les gustan ✨' : 'Las preguntas vuelven a salir al azar'); }
async function learnForget() {
  if (!(await ask('¿Borrar lo que este teléfono aprendió de ti (horarios, lo que más usas y lo que tocas en Inicio)? Vuelve a aprender desde hoy.', { ok: 'Borrar' }))) return;
  try { localStorage.removeItem(HKEY()); localStorage.removeItem('futari-hc-n-' + uid()); } catch {}
  usoForgetAll();
  if (profile(uid()).learn) write(setDoc(ref('profiles', uid()), { learn: deleteField() }, { merge: true }));
  window.rerenderSettings?.(); toast('Listo, empieza de cero');
}
expose({ learnNotif, learnQuestions, learnForget });
