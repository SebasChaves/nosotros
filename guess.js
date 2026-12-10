// «¿Qué respondería tu pareja?»: una pregunta al día con opciones. Cada uno responde por sí mismo y adivina qué
// eligió su pareja. Cuando responden los dos se revela quién acertó. Cada acierto da 5 🪙 a la mascota (si ya nació).
// Doc "guess/<día>": { q: índice en el banco (BANK = GUESS_QS + MORE_GUESS; los viejos solo tienen esto),
//   qt, qo: texto y opciones (desde 1.44.0 se guardan siempre), mq/qby (pregunta de ustedes: myqs con kind 'g'),
//   again (día de hace un año), skip (veces que se cambió), manual (puesta en Administración),
//   <uid>: { me, guess, at }, paid?: true, react: { <uid>: emoji }, chat: [{ by, t, at }] }
// Qué pregunta sale (pickGuess), igual que la pregunta del día (pregunta.js): la de hace un año, una de ustedes (un día
// sí y otro no, en los días contrarios a las de la pregunta del día) o una del banco que no haya salido.
import { setDoc, updateDoc, increment, arrayUnion, arrayRemove, deleteField } from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-firestore.js';
import { $, S, esc, icon, expose, toast, openSheet, closeSheet, write, ref, newRef, todayKey, today, dayKey, epochDay, parseDate, fmtDate, nameOf, partnerUid, partnerName, uid, profile, plural, softDelete, celebrate, markActive, on } from './core.js';
import { notify, meForPartner } from './push.js';
import { MORE_GUESS } from './guess-data.js';

export const GUESS_COINS = 5;
// [pregunta (se responde por uno mismo), [4 opciones]]
export const GUESS_QS = [
  ['Para una cita perfecta, ¿qué eliges?', ['Cena elegante', 'Picnic al aire libre', 'Peli en casa con cobija', 'Una aventura nueva']],
  ['Si mañana tuvieras el día libre, ¿qué harías primero?', ['Dormir hasta tarde', 'Salir a desayunar', 'Hacer ejercicio', 'Ver series']],
  ['¿Cuál es tu comida de consuelo?', ['Pizza', 'Algo dulce', 'Comida de la casa', 'Comida rápida']],
  ['¿Qué tipo de vacaciones prefieres?', ['Playa', 'Montaña', 'Ciudad nueva', 'Quedarse en casa']],
  ['¿Qué te pone de mejor humor?', ['Un abrazo', 'Comer rico', 'Música', 'Dormir bien']],
  ['Si fueras un animal, ¿cuál serías?', ['Gato', 'Perro', 'Perezoso', 'Delfín']],
  ['¿Qué superpoder elegirías?', ['Volar', 'Teletransportarme', 'Leer mentes', 'Detener el tiempo']],
  ['¿Café, té o ninguno?', ['Café', 'Té', 'Chocolate caliente', 'Ninguno']],
  ['¿Qué haces cuando estás estresado/a?', ['Hablo con alguien', 'Me encierro en mi mundo', 'Como algo', 'Hago ejercicio o salgo']],
  ['¿Cuál es tu momento favorito del día?', ['La mañana', 'El mediodía', 'La tarde', 'La noche']],
  ['¿Qué regalo te haría más ilusión?', ['Algo hecho a mano', 'Una experiencia', 'Algo que necesito', 'Una sorpresa cualquiera']],
  ['En una peli, ¿qué género eliges?', ['Comedia', 'Terror', 'Romance', 'Acción']],
  ['¿Cómo prefieres pasar un domingo?', ['En pijama todo el día', 'Paseando', 'Con la familia', 'Haciendo pendientes']],
  ['¿Qué te cuesta más?', ['Levantarme temprano', 'Decidir qué comer', 'Pedir perdón', 'Quedarme quieto/a']],
  ['¿Cuál es tu lenguaje del amor favorito?', ['Palabras bonitas', 'Tiempo juntos', 'Detalles y regalos', 'Abrazos y cariño']],
  ['Si ganaras la lotería, ¿qué harías primero?', ['Viajar', 'Comprar casa', 'Ayudar a la familia', 'Ahorrar todo']],
  ['¿Qué estación del año prefieres?', ['Verano', 'Lluvia', 'Navidad', 'Cuando hace fresco']],
  ['¿Qué te molesta más?', ['La impuntualidad', 'El ruido', 'El desorden', 'Que me interrumpan']],
  ['¿Dulce o salado?', ['Dulce', 'Salado', 'Las dos cosas juntas', 'Depende del día']],
  ['¿Qué harías en una noche de lluvia?', ['Ver una peli', 'Dormir', 'Cocinar algo rico', 'Platicar horas']],
  ['¿Cuál sería tu trabajo soñado?', ['Viajar por el mundo', 'Tener mi negocio', 'Algo creativo', 'Ayudar a otros']],
  ['¿Qué prefieres para cenar fuera?', ['Sushi', 'Tacos o comida típica', 'Pasta o pizza', 'Hamburguesa']],
  ['¿Cómo reaccionas a una sorpresa?', ['Me emociono un montón', 'Me da pena', 'Lloro', 'Me río nervioso/a']],
  ['¿Qué llevarías a una isla desierta?', ['Mi teléfono', 'Comida', 'A mi pareja', 'Un libro']],
  ['¿Qué tan ordenado/a eres?', ['Súper ordenado/a', 'Ordenado/a a mi manera', 'Un poco caótico/a', 'Desastre feliz']],
  ['¿Qué haces primero al despertar?', ['Ver el teléfono', 'Ir al baño', 'Quedarme un rato en la cama', 'Buscar café']],
  ['¿Qué canción cantarías en un karaoke?', ['Una romántica', 'Una de los 2000', 'Reguetón', 'Ni loco/a canto']],
  ['¿Qué mascota tendrías?', ['Perro', 'Gato', 'Algo exótico', 'Ninguna']],
  ['¿Qué plan te da más pereza?', ['Ir de compras', 'Hacer fila', 'Fiestas grandes', 'Madrugar para un paseo']],
  ['¿Cuál es tu postre favorito?', ['Helado', 'Pastel o queque', 'Galletas', 'Fruta']],
  ['¿Qué haces cuando no puedes dormir?', ['Ver el teléfono', 'Pensar en todo', 'Leer o ver algo', 'Comer algo']],
  ['¿Qué te gustaría aprender?', ['Un idioma', 'Un instrumento', 'Cocinar mejor', 'Un deporte']],
  ['Si pudieras vivir en otro país, ¿dónde?', ['Europa', 'Japón u Asia', 'Estados Unidos o Canadá', 'Me quedo aquí']],
  ['¿Qué haces en una fiesta?', ['Bailo toda la noche', 'Platico en una esquina', 'Me quedo cerca de la comida', 'Me voy temprano']],
  ['¿Cómo te gusta celebrar tu cumpleaños?', ['Fiesta grande', 'Algo tranquilo en pareja', 'Con la familia', 'Que no lo celebren']],
  ['¿Qué es lo que más extrañas cuando no nos vemos?', ['Los abrazos', 'Platicar', 'Reírnos', 'Hacer nada juntos']],
  ['¿Playa: sol o sombra?', ['Sol todo el día', 'Sombra y agua', 'Solo para la foto', 'Prefiero la piscina']],
  ['¿Qué app usas más?', ['WhatsApp', 'Instagram o TikTok', 'YouTube', 'Futari 😉']],
  ['¿Qué harías con una tarde libre solo/a?', ['Dormir', 'Salir a caminar', 'Ver series', 'Hacer algo productivo']],
  ['¿Qué tan bueno/a eres cocinando?', ['Chef', 'Me defiendo', 'Solo lo básico', 'Mejor pedimos']],
  ['¿Qué te da más miedo?', ['Las alturas', 'Los bichos', 'La oscuridad', 'Hablar en público']],
  ['¿Qué tipo de libro o serie prefieres?', ['Misterio', 'Romance', 'Fantasía', 'Documentales']],
  ['¿Qué emoji usas más?', ['😂', '❤️', '🥺', '😅']],
  ['¿Qué prefieres de desayuno?', ['Gallo pinto o algo típico', 'Pan con café', 'Fruta o yogur', 'No desayuno']],
  ['¿Cómo te gusta que te consuelen?', ['Con un abrazo', 'Escuchándome', 'Distrayéndome', 'Dejándome solo/a un rato']],
  ['¿Qué tipo de viaje harías juntos?', ['Mochileros', 'Hotel con todo incluido', 'Road trip', 'Crucero']],
  ['¿Qué cosa nunca puede faltar en tu casa?', ['Café', 'Algo dulce', 'Papel higiénico', 'Wifi']],
  ['¿Qué haces cuando te enojas?', ['Lo digo de una vez', 'Me quedo callado/a', 'Necesito espacio', 'Se me pasa rápido']],
  ['¿Cuál es tu tipo de clima favorito?', ['Soleado', 'Nublado', 'Lluvioso', 'Frío']],
  ['¿Qué prefieres ver juntos?', ['Una peli', 'Una serie larga', 'Videos cortos', 'Deportes']],
  ['¿Qué plan harías un viernes en la noche?', ['Salir a bailar', 'Cena tranquila', 'Juegos de mesa', 'Dormir temprano']],
  ['¿Qué parte de una relación es la más importante para ti?', ['La confianza', 'La comunicación', 'Reírnos juntos', 'Los detalles']],
  ['¿Qué te gustaría hacer juntos este año?', ['Un viaje', 'Aprender algo', 'Ahorrar para algo grande', 'Más citas']],
  ['¿Qué haces con un antojo a medianoche?', ['Me levanto a buscar algo', 'Pido delivery', 'Me aguanto', 'Despierto a mi pareja']],
  ['¿Cuál es tu forma favorita de pasar tiempo juntos?', ['Platicando', 'Saliendo', 'Viendo algo', 'Abrazados sin hacer nada']],
  ['¿Qué tipo de música te pone a bailar?', ['Salsa o merengue', 'Reguetón', 'Pop', 'Rock']],
  ['¿Qué harías si nos perdemos en un viaje?', ['Pregunto a alguien', 'Saco el mapa', 'Sigo caminando a ver qué sale', 'Me río y lo disfruto']],
  ['¿Qué foto subirías a redes?', ['Una de los dos', 'De comida', 'Un paisaje', 'Ninguna, no subo']],
  ['¿Qué tan friolento/a eres?', ['Siempre tengo frío', 'Normal', 'Siempre tengo calor', 'Depende del día']],
  ['¿Qué te gustaría que hiciéramos más seguido?', ['Salir a comer', 'Viajar', 'Cocinar juntos', 'Ver pelis abrazados']],
];

// Banco completo: las 60 de siempre + las nuevas (solo se agrega al final para no mover los índices viejos)
export const GUESS_BANK = [...GUESS_QS, ...MORE_GUESS];
const REACTS = ['❤️', '😂', '😮', '🥹', '🔥'];
const EDIT_MIN = 10;
const hash = n => { n = Math.imul(n ^ (n >>> 16), 0x45d9f3b); n = Math.imul(n ^ (n >>> 16), 0x45d9f3b); return (n ^ (n >>> 16)) >>> 0; };

export const guessDoc = (day = todayKey()) => S.data.guess.find(g => g.id === day);
export const guessWaiting = () => { const g = guessDoc(), p = partnerUid(); return !!(p && g?.[p] && !g?.[uid()]); };
// Pregunta y opciones de un día guardado (los viejos solo tienen el índice)
export const qOf = g => g?.qt ? [g.qt, g.qo || []] : GUESS_BANK[g?.q] || ['', []];
window.guessQ = qOf; // search.js (sin importar guess.js)
// Aciertos totales de cada uno (en días donde respondieron los dos)
export function guessScore(who, since = '') {
  const p = who === uid() ? partnerUid() : uid();
  return S.data.guess.filter(g => g.id >= since && g[who] && g[p] && g[who].guess === g[p].me).length;
}

/* ---------- Qué pregunta sale ---------- */
// Ajustes del banco desde Administración: «myqs/_gcfg» = { off: [textos quitados], add: [{ t, o }] }
export const gCfg = () => S.data.myqs?.find(x => x.id === '_gcfg') || {};
// [índice o null, [texto, opciones]] de todo el banco disponible
export function guessPool() {
  const c = gCfg(), off = new Set(c.off || []);
  return [...GUESS_BANK.map((x, i) => [i, x]), ...(c.add || []).filter(x => x?.t && x.o?.length >= 2).map(x => [null, [x.t, x.o]])].filter(([, [t]]) => !off.has(t));
}
const yearAgoKey = () => { const d = today(); d.setFullYear(d.getFullYear() - 1); return dayKey(d); };
export const usedGuessMq = () => new Set(S.data.guess.map(g => g.mq).filter(Boolean));
// Preguntas con opciones que se escriben ustedes (myqs con kind 'g'), la más vieja primero
export const pendingGuessQs = () => { const used = usedGuessMq(); return (S.data.myqs || []).filter(x => x.kind === 'g' && x.t && x.o?.length >= 2 && !used.has(x.id)).sort((a, b) => (a.at || 0) - (b.at || 0)); };
// { t, o, q?, mq?, qby?, again? }
export function pickGuess(skip = 0) {
  if (!skip) {
    const old = guessDoc(yearAgoKey()), p = partnerUid();
    if (old && p && old[uid()] && old[p]) { const [t, o] = qOf(old); if (t) return { t, o, ...(old.q !== undefined && !old.mq ? { q: old.q } : {}), again: old.id }; }
  }
  const mine = pendingGuessQs();
  if (mine.length && (epochDay() + 1 + skip) % 2 === 0) return { t: mine[0].t, o: mine[0].o, mq: mine[0].id, qby: mine[0].by };
  const tk = todayKey(), used = new Set(S.data.guess.filter(g => g.id !== tk).map(g => qOf(g)[0]).filter(Boolean));
  const all = guessPool().length ? guessPool() : GUESS_BANK.map((x, i) => [i, x]);
  let pool = all.filter(([, [t]]) => !used.has(t));
  if (!pool.length) pool = all;
  const [i, [t, o]] = pool[(hash(epochDay() + 7) + skip) % pool.length];
  return { t, o, ...(i !== null ? { q: i } : {}) };
}
// La de hoy: la guardada o la que toca
export function guessToday() {
  const g = guessDoc();
  if (g && (g.qt || g.q !== undefined)) { const [t, o] = qOf(g); return { t, o, q: g.q, mq: g.mq, qby: g.qby, again: g.again, skip: g.skip || 0 }; }
  return { ...pickGuess(g?.skip || 0), skip: g?.skip || 0 };
}
export const guessFields = c => ({ qt: c.t, qo: c.o, ...(c.q !== undefined && c.q !== null ? { q: c.q } : {}), ...(c.mq ? { mq: c.mq, qby: c.qby } : {}), ...(c.again ? { again: c.again } : {}) });
// Racha: días seguidos (hasta hoy o ayer) en que respondieron los dos
export function guessStreak() {
  const p = partnerUid(); if (!p) return 0;
  const both = new Set(S.data.guess.filter(g => g[uid()] && g[p]).map(g => g.id));
  const d = today(); if (!both.has(dayKey(d))) d.setDate(d.getDate() - 1);
  let n = 0; while (both.has(dayKey(d))) { n++; d.setDate(d.getDate() - 1); }
  return n;
}

/* ---------- Tarjeta de Inicio ---------- */
let draft = {};
// En Inicio vive dentro de la fila de «Para hoy» (1.46.0): se repinta solo su contenido
const refresh = () => { const el = document.querySelector('#s-home .hub-item[data-card="guess"] .hub-body'); if (el) el.innerHTML = guessCard(); else window.rerenderHome?.(); };
function chatHTML(g) {
  const msgs = g.chat || [];
  return `<div class="q-chat">${msgs.map(m => `<div class="q-msg ${m.by === uid() ? 'me' : ''}"><b>${m.by === uid() ? 'Tú' : esc(partnerName())}</b> ${esc(m.t)}</div>`).join('')}
    <div class="q-send"><input id="gChat" maxlength="300" placeholder="${msgs.length ? 'Responder…' : '¿Por qué elegiste eso? Coméntalo…'}" aria-label="Comentario" onkeydown="if(event.key==='Enter')guessChat()"><button class="btn small" onclick="guessChat()">Enviar</button></div></div>`;
}
function oldHTML(c) {
  const old = c.again && guessDoc(c.again), p = partnerUid(); if (!old || !p) return '';
  const [, o] = qOf(old);
  return `<div class="q-old"><span class="tiny muted">🕰️ El ${esc(fmtDate(parseDate(old.id)))} eligieron</span>
    <div class="small"><b>Tú:</b> ${esc(o[old[uid()].me] || '')} · <b>${esc(partnerName())}:</b> ${esc(o[old[p].me] || '')}</div></div>`;
}
export function guessCard() {
  const p = partnerUid(); if (!p) return '';
  const g = guessDoc(), c = guessToday(), q = c.t, opts = c.o || [], pn = esc(partnerName());
  const mine = g?.[uid()], theirs = g?.[p], editing = draft.day === todayKey() && draft.edit;
  const tag = c.qby ? `<p class="q-tag">✍️ ${c.qby === uid() ? `La escribiste tú para ${pn}` : `Te la hizo ${pn}`}</p>`
    : c.again ? '<p class="q-tag">🕰️ Hace un año también salió</p>' : '';
  let body;
  if (!mine || editing) {
    const step = draft.day === todayKey() && draft.me !== undefined ? 2 : 1;
    body = step === 1
      ? `<p class="small" style="margin:0"><b>Tú:</b> ${esc(q)}</p><div class="guess-opts">${opts.map((o, i) => `<button class="chip" onclick="guessPick(${i})">${esc(o)}</button>`).join('')}</div>`
      : `<p class="small" style="margin:0">Elegiste <b>${esc(opts[draft.me])}</b>. <button class="link" onclick="guessBack()">Cambiar</button></p>
        <p class="small" style="margin:0"><b>¿Qué crees que respondió ${pn}?</b></p><div class="guess-opts">${opts.map((o, i) => `<button class="chip" onclick="guessSend(${i})">${esc(o)}</button>`).join('')}</div>`;
    if (editing) body += '<button class="link" onclick="guessCancelEdit()">Cancelar</button>';
    else if (theirs) body += `<p class="tiny muted" style="margin:0">${pn} ya respondió. ¡Adivina!</p>`;
    else if (!g?.[uid()] && !g?.[p] && c.skip < 1) body += '<button class="link" onclick="guessOther()">🔄 Otra pregunta</button>';
  } else if (!theirs) {
    const left = Math.ceil((mine.at + EDIT_MIN * 60e3 - Date.now()) / 60e3);
    body = `<p class="small" style="margin:0">${esc(q)}</p><p class="small muted" style="margin:0">Elegiste <b>${esc(opts[mine.me])}</b> y crees que ${pn} eligió <b>${esc(opts[mine.guess])}</b>. Esperando a que responda… 👀</p>
      ${left > 0 ? `<button class="link" onclick="guessEdit()">✏️ Cambiar mi respuesta (te ${left === 1 ? 'queda 1 minuto' : `quedan ${left} minutos`})</button>` : ''}`;
  } else {
    const iOk = mine.guess === theirs.me, tOk = theirs.guess === mine.me;
    body = `<p class="small" style="margin:0">${esc(q)}</p>
      <div class="guess-res"><div>${g.react?.[uid()] ? `<span class="q-react">${g.react[uid()]}</span>` : ''}<span class="tiny muted">${pn} eligió</span><b>${esc(opts[theirs.me])}</b><span class="small">${iOk ? '✅ ¡Adivinaste!' : `❌ Dijiste ${esc(opts[mine.guess])}`}</span></div>
        <div>${g.react?.[p] ? `<span class="q-react">${g.react[p]}</span>` : ''}<span class="tiny muted">Tú elegiste</span><b>${esc(opts[mine.me])}</b><span class="small">${tOk ? `✅ ${pn} adivinó` : `❌ ${pn} dijo ${esc(opts[theirs.guess])}`}</span></div></div>
      ${iOk && tOk ? '<p class="small center" style="margin:0">💞 ¡Se conocen perfecto!</p>' : ''}
      <div class="q-reacts" role="group" aria-label="Reaccionar a lo que eligió ${pn}">${REACTS.map(e => `<button class="${g.react?.[uid()] === e ? 'on' : ''}" aria-label="Reaccionar ${e}" onclick="guessReact('${e}')">${e}</button>`).join('')}</div>
      ${chatHTML(g)}${oldHTML(c)}`;
  }
  const n = guessStreak();
  return `<div class="glass stack guess-card"><div class="row"><span class="label">🔮 ¿Qué respondería ${pn}?${n >= 2 ? ` <span class="pill" title="${n} días seguidos jugando los dos">🔥 ${n}</span>` : ''}</span>
      <button class="link" onclick="guessHistory()">Aciertos: ${guessScore(uid())} · ${guessScore(p)}</button></div>${tag}${body}
    <button class="link q-ask" style="margin-top:0" onclick="openMyGuess()">✍️ Hazle una pregunta con opciones</button></div>`;
}
function guessPick(i) { draft = { ...draft, day: todayKey(), me: i }; refresh(); }
function guessBack() { draft = { day: draft.day, edit: draft.edit }; refresh(); }
function guessEdit() { draft = { day: todayKey(), edit: true }; refresh(); }
function guessCancelEdit() { draft = {}; refresh(); }
function guessSend(i) {
  if (draft.day !== todayKey() || draft.me === undefined) return;
  const day = todayKey(), g = guessDoc(day), p = partnerUid(), c = guessToday(), mine = g?.[uid()];
  if (draft.edit && mine) {
    if (g?.[p]) { draft = {}; refresh(); return toast(`${partnerName()} ya respondió: ya no se puede cambiar`); }
    write(setDoc(ref('guess', day), { [uid()]: { me: draft.me, guess: i, at: mine.at, ed: Date.now() } }, { merge: true }));
    draft = {}; refresh(); return toast('Respuesta cambiada');
  }
  write(setDoc(ref('guess', day), { ...guessFields(c), [uid()]: { me: draft.me, guess: i, at: Date.now() } }, { merge: true }));
  markActive();
  const theirs = g?.[p];
  if (theirs) {
    // Soy el segundo en responder: se revela y se reparten las monedas (una sola vez)
    const hits = (i === theirs.me ? 1 : 0) + (theirs.guess === draft.me ? 1 : 0);
    const pet = S.data.pet.find(x => x.id === 'main');
    if (hits && pet?.hatchedAt && !g.paid) { write(updateDoc(ref('pet', 'main'), { bonus: increment(hits * GUESS_COINS) })); write(updateDoc(ref('guess', day), { paid: true })); }
    if (i === theirs.me) celebrate('hearts');
    toast(hits === 2 ? '¡Los dos adivinaron! 💞' + (pet?.hatchedAt ? ` +${2 * GUESS_COINS} 🪙` : '') : hits ? `Un acierto${pet?.hatchedAt ? ` · +${GUESS_COINS} 🪙` : ''}` : 'Esta vez nadie adivinó 😅');
    notify('guess', { title: `🔮 ¡Ya están las respuestas!`, body: `${meForPartner()} también respondió. Mira quién adivinó.`, url: './?open=guess', tag: 'guess' });
  } else {
    toast('¡Listo! Cuando responda tu pareja verán quién adivinó');
    notify('guess', { title: `🔮 ${meForPartner()} ya respondió la pregunta de hoy`, body: `${c.t} ¿Adivinas qué dijo?`, url: './?open=guess', tag: 'guess' });
  }
  draft = {};
}
// «Otra pregunta»: una vez al día y solo si nadie ha respondido
function guessOther() {
  const g = guessDoc(), p = partnerUid();
  if (g?.[uid()] || (p && g?.[p]) || (g?.skip || 0) >= 1) return toast('Hoy ya no se puede cambiar');
  write(setDoc(ref('guess', todayKey()), { ...guessFields(pickGuess(1)), skip: 1 }));
  draft = {}; toast('Les tocó otra 🔄');
}
function guessReact(e) {
  const g = guessDoc(); if (!g) return;
  const same = g.react?.[uid()] === e;
  write(setDoc(ref('guess', todayKey()), { react: { [uid()]: same ? deleteField() : e } }, { merge: true }));
  if (!same) notify('guess', { title: `${e} ${meForPartner()} reaccionó a lo que elegiste`, body: guessToday().t, url: './?open=guess', tag: 'guess-react' });
}
function guessChat() {
  const t = $('gChat')?.value.trim(); if (!t) return;
  write(setDoc(ref('guess', todayKey()), { chat: arrayUnion({ by: uid(), t, at: Date.now() }) }, { merge: true }));
  $('gChat').value = '';
  notify('guess', { title: `🔮 ${meForPartner()} comentó «¿Qué respondería?»`, body: t.slice(0, 120), url: './?open=guess', tag: 'guess-chat' });
}
export function focusGuess() { setTimeout(() => window.hubOpen?.('guess'), 300); }

/* ---------- Historial: aciertos, buscar y favoritas (prefs.gfav = [días]) ---------- */
const gfavs = () => profile(uid()).prefs?.gfav || [];
let onlyFav = false;
function guessHistory() {
  const p = partnerUid(), pn = esc(partnerName()), f = new Set(gfavs());
  const days = [...S.data.guess].filter(g => g[uid()] && g[p]).sort((a, b) => b.id.localeCompare(a.id));
  const perfect = days.filter(g => g[uid()].guess === g[p].me && g[p].guess === g[uid()].me).length;
  const item = g => { const [q, o] = qOf(g), a = g[uid()], b = g[p];
    const words = [q, o[a.me], o[b.me], ...(g.chat || []).map(m => m.t)].join(' ').toLowerCase();
    return `<li class="q-past" data-s="${esc(words)}" data-f="${f.has(g.id) ? 1 : 0}"><div class="txt"><span class="small">${esc(q)}${g.qby ? ' ✍️' : ''}</span>
      <span class="sub">${parseDate(g.id).toLocaleDateString('es', { day: 'numeric', month: 'short' })} · Tú: ${esc(o[a.me] || '')} ${b.guess === a.me ? '✅' : '❌'} · ${pn}: ${esc(o[b.me] || '')} ${a.guess === b.me ? '✅' : '❌'} ${Object.values(g.react || {}).join('')}</span>
      ${(g.chat || []).length ? `<span class="sub">💬 ${g.chat.map(m => `${m.by === uid() ? 'Tú' : pn}: ${esc(m.t)}`).join(' · ')}</span>` : ''}</div>
      <button class="q-star ${f.has(g.id) ? 'on' : ''}" aria-label="Favorita" onclick="guessFav('${g.id}', this)">${f.has(g.id) ? '★' : '☆'}</button></li>`; };
  onlyFav = false;
  openSheet(`<div class="stack"><h2>🔮 ¿Qué tanto se conocen?</h2>
    <div class="grid2"><div class="adm-kpi"><b class="num">${guessScore(uid())}</b><span class="tiny muted">tus aciertos</span></div><div class="adm-kpi"><b class="num">${guessScore(p)}</b><span class="tiny muted">aciertos de ${pn}</span></div></div>
    <p class="small muted center" style="margin:0">💞 ${plural(perfect, 'día perfecto', 'días perfectos')} (los dos adivinaron) · 🔥 racha de ${plural(guessStreak(), 'día', 'días')}</p>
    ${days.length ? `<input id="gSearch" type="search" placeholder="Buscar…" oninput="guessFilter()" aria-label="Buscar">
      <div class="seg"><button class="on" id="gAll" onclick="guessOnlyFav(false)">Todas (${days.length})</button><button id="gFavs" onclick="guessOnlyFav(true)">★ Favoritas</button></div>` : ''}
    <ul class="list" id="gPast">${days.map(item).join('') || '<li class="empty">Todavía no hay días con respuestas de los dos</li>'}</ul><p id="gNone" class="empty" hidden>Nada por aquí</p>
    <button class="btn ghost" onclick="closeSheet()">Cerrar</button></div>`);
}
function guessFilter() {
  const s = ($('gSearch')?.value || '').trim().toLowerCase(); let n = 0;
  document.querySelectorAll('#gPast .q-past').forEach(el => { const ok = (!s || el.dataset.s.includes(s)) && (!onlyFav || el.dataset.f === '1'); el.hidden = !ok; if (ok) n++; });
  const none = $('gNone'); if (none) { none.hidden = !!n; none.textContent = onlyFav && !s ? 'Toca ☆ en un día para guardarlo aquí' : 'Nada por aquí'; }
}
function guessOnlyFav(v) { onlyFav = v; $('gAll')?.classList.toggle('on', !v); $('gFavs')?.classList.toggle('on', v); guessFilter(); }
function guessFav(id, btn) {
  const on = !gfavs().includes(id);
  write(setDoc(ref('profiles', uid()), { prefs: { gfav: on ? arrayUnion(id) : arrayRemove(id) } }, { merge: true }));
  btn.classList.toggle('on', on); btn.textContent = on ? '★' : '☆'; btn.closest('.q-past').dataset.f = on ? 1 : 0;
  if (onlyFav) guessFilter();
}

/* ---------- Preguntas con opciones que se escriben ustedes: «myqs/<id>» = { kind: 'g', t, o: [2 a 4], by, at } ---------- */
function openMyGuess() {
  const pn = esc(partnerName()), used = usedGuessMq(), mine = (S.data.myqs || []).filter(x => x.kind === 'g' && x.by === uid());
  const pending = mine.filter(x => !used.has(x.id)).sort((a, b) => (a.at || 0) - (b.at || 0)), done = mine.length - pending.length;
  openSheet(`<div class="stack"><h2>✍️ Pregunta con opciones para ${pn}</h2>
    <p class="small muted" style="margin:0">Escribe una pregunta y sus opciones. Le saldrá a ${pn} en «¿Qué respondería?» (un día sí y otro no, como mucho): los dos eligen y adivinan. ${pn} no la ve antes.</p>
    <input id="mgQ" maxlength="150" placeholder="Pregunta (ej: ¿Qué pedirías en nuestro restaurante favorito?)" aria-label="Pregunta">
    ${[1, 2, 3, 4].map(n => `<input id="mgO${n}" maxlength="60" placeholder="Opción ${n}${n > 2 ? ' (si quieres)' : ''}" aria-label="Opción ${n}">`).join('')}
    <button class="btn" onclick="addMyGuess()">Guardar pregunta</button>
    ${pending.length ? `<span class="label">Por salir (${pending.length})</span><ul class="list">${pending.map(x => `<li><span class="txt">${esc(x.t)}<span class="sub">${x.o.map(esc).join(' · ')}</span></span>
      <button class="del" aria-label="Borrar" onclick="delMyGuess('${x.id}')">${icon('trash')}</button></li>`).join('')}</ul>` : ''}
    ${done ? `<p class="tiny muted" style="margin:0">${plural(done, 'pregunta tuya ya salió', 'preguntas tuyas ya salieron')}.</p>` : ''}
    <button class="btn ghost" onclick="closeSheet()">Cerrar</button></div>`);
}
function addMyGuess() {
  let t = $('mgQ')?.value.trim(); const o = [1, 2, 3, 4].map(n => $('mgO' + n)?.value.trim()).filter(Boolean);
  if (!t) return toast('Escribe la pregunta');
  if (o.length < 2) return toast('Pon al menos 2 opciones');
  if (new Set(o.map(x => x.toLowerCase())).size !== o.length) return toast('Hay opciones repetidas');
  if (!/[?¿]/.test(t)) t = `¿${t.replace(/[.!]+$/, '')}?`;
  write(setDoc(newRef('myqs'), { kind: 'g', t, o, by: uid(), at: Date.now() }));
  toast(`Guardada: le saldrá a ${partnerName()} uno de estos días ✍️`);
  setTimeout(openMyGuess, 400);
}
function delMyGuess(id) { softDelete('myqs', id, 'la pregunta', { after: () => setTimeout(openMyGuess, 300) }); }

on('guess', () => { const g = guessDoc(); if (draft.edit && g?.[partnerUid()]) draft = {}; });
expose({ guessPick, guessBack, guessSend, guessEdit, guessCancelEdit, guessOther, guessReact, guessChat, guessHistory, guessFilter, guessOnlyFav, guessFav, openMyGuess, addMyGuess, delMyGuess, focusGuess });
