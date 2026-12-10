// Pregunta del día (antes en home.js; ampliada en 1.42.0). Una pregunta para los dos cada día: cada uno responde y la del
// otro se ve cuando responde la suya. Datos en "answers/<día>" (colección de un documento por día, ver app.js DAY_COLS):
//   { q (texto), mq (id de myqs si es una pregunta de ustedes), qby (quién la escribió), again (día de hace un año, si se
//     repite), skip (1 si la cambiaron con «Otra pregunta»),
//     answers: { <uid>: { text, at, ed (si la editó) } },
//     react: { <uid>: emoji con el que reaccionó a la respuesta del otro },
//     chat: [{ by, t, at }] (comentarios cuando ya respondieron los dos) }
// Qué pregunta sale (pickQuestion), igual en los dos teléfonos porque sale de los mismos datos:
//   1. Si hace exactamente un año hubo pregunta, vuelve a salir y al responder se ve lo que dijeron aquella vez.
//   2. Si hay preguntas de ustedes («myqs») sin salir, la más vieja, un día sí y otro no.
//   3. Si no, una del banco (QUESTIONS + MORE_QUESTIONS) que todavía no hayan respondido.
// Al guardar la primera respuesta (o al cambiarla) se escribe «q» y desde ahí ya no cambia.
// Los días viejos (más de 40) quedan guardados en el teléfono y no se actualizan: reaccionar, comentar y editar es solo hoy.
import { setDoc, arrayUnion, arrayRemove, deleteField } from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-firestore.js';
import { $, S, esc, icon, toast, openSheet, closeSheet, write, ref, newRef, uid, profile, partnerUid, partnerName, avatar, plural,
         today, todayKey, dayKey, epochDay, parseDate, fmtDate, softDelete, on, expose } from './core.js';
import { QUESTIONS } from './data.js';
import { MORE_QUESTIONS, Q_TYPES, qType } from './preguntas-data.js';
export { Q_TYPES, qType };
import { notify, meForPartner } from './push.js';

export const BANK = [...new Set([...QUESTIONS, ...MORE_QUESTIONS])];
// Ajustes del banco desde Administración → 💬 Pregunta: «myqs/_cfg» = { off: [preguntas quitadas], add: [preguntas
// agregadas al banco] } (va en myqs para que entre al respaldo de cada noche; no tiene «t», así que no cuenta como pregunta
// de ustedes)
export const qCfg = () => S.data.myqs?.find(x => x.id === '_cfg') || {};
export function allQuestions() {
  const c = qCfg(), off = new Set(c.off || []);
  return [...new Set([...BANK, ...(c.add || [])])].filter(q => !off.has(q));
}
const REACTS = ['❤️', '😂', '😮', '🥹', '🔥'];
const EDIT_MIN = 10;
const hash = n => { n = Math.imul(n ^ (n >>> 16), 0x45d9f3b); n = Math.imul(n ^ (n >>> 16), 0x45d9f3b); return (n ^ (n >>> 16)) >>> 0; };

export const todayAnswers = () => S.data.answers.find(a => a.id === todayKey());
const yearAgoKey = () => { const d = today(); d.setFullYear(d.getFullYear() - 1); return dayKey(d); };
export const usedMq = () => new Set(S.data.answers.map(a => a.mq).filter(Boolean));
// Preguntas de ustedes que todavía no salen (la más vieja primero)
export const pendingMyqs = () => { const used = usedMq(); return (S.data.myqs || []).filter(x => x.t && !x.kind && !used.has(x.id)).sort((a, b) => (a.at || 0) - (b.at || 0)); };

export function pickQuestion(skip = 0) {
  if (!skip) {
    const old = S.data.answers.find(a => a.id === yearAgoKey());
    if (old?.q && Object.keys(old.answers || {}).length) return { q: old.q, again: old.id };
  }
  const mine = pendingMyqs();
  if (mine.length && (epochDay() + skip) % 2 === 0) return { q: mine[0].t, mq: mine[0].id, qby: mine[0].by };
  const tk = todayKey(), used = new Set(S.data.answers.filter(a => a.id !== tk && a.q).map(a => a.q));
  const all = allQuestions().length ? allQuestions() : BANK;
  let pool = all.filter(q => !used.has(q));
  if (!pool.length) pool = all; // se acabaron todas: vuelven a salir
  if (qLearnOn()) {
    // Con «aprender qué les gusta»: cada pregunta pesa según su tipo (las de los tipos que más disfrutan salen más)
    const w = typeWeights(), ws = pool.map(q => w[qType(q)] || 1), tot = ws.reduce((a, b) => a + b, 0);
    let r = ((hash(epochDay()) + skip * 7919) % 100000) / 100000 * tot;
    for (let i = 0; i < pool.length; i++) { r -= ws[i]; if (r < 0) return { q: pool[i] }; }
  }
  return { q: pool[(hash(epochDay()) + skip) % pool.length] };
}

/* ---------- Qué tipos de pregunta les gustan (1.45.0) ----------
   Sale de lo que ya respondieron (los mismos datos en los dos teléfonos, así los dos ven la misma pregunta): por cada día
   con pregunta de un tipo, qué tan largo respondieron, si respondieron los dos, si reaccionaron y si comentaron; cada
   «Otra pregunta» le resta a su tipo (answers.skipped). Se prende para los dos en Ajustes → 🧠 Lo que Futari sabe
   (myqs/_cfg.learn). Las 60 preguntas de siempre (data.js) no tienen tipo y pesan 1. */
export const qLearnOn = () => !!qCfg().learn;
export function typeScores() {
  const p = partnerUid(), sc = {}, n = {};
  for (const a of S.data.answers) {
    for (const s of a.skipped || []) { const t = qType(s); if (t) { sc[t] = (sc[t] || 0) - 1.5; n[t] = (n[t] || 0) + 1; } }
    const t = qType(a.q), ans = Object.values(a.answers || {});
    if (!t || !ans.length) continue;
    const len = ans.reduce((s, x) => s + Math.min(300, (x.text || '').length), 0) / ans.length;
    sc[t] = (sc[t] || 0) + len / 100 + (p && a.answers?.[uid()] && a.answers?.[p] ? 0.5 : 0) + Object.keys(a.react || {}).length * 0.6 + Math.min(3, (a.chat || []).length) * 0.4;
    n[t] = (n[t] || 0) + 1;
  }
  // Promedio por tipo con un «previo» de 1 (dos días imaginarios) para no exagerar con pocos datos
  return Object.fromEntries(Object.keys(Q_TYPES).map(t => [t, { n: n[t] || 0, avg: ((sc[t] || 0) + 2) / ((n[t] || 0) + 2) }]));
}
export function typeWeights() {
  const s = typeScores(), avgs = Object.values(s).map(x => x.avg), mean = avgs.reduce((a, b) => a + b, 0) / avgs.length || 1;
  return Object.fromEntries(Object.entries(s).map(([t, x]) => [t, Math.max(0.4, Math.min(2.5, x.avg / mean))]));
}
// La de hoy: la guardada (si ya respondió alguien o la cambiaron) o la que toca
export function todayQuestion() {
  const a = todayAnswers();
  if (a?.q) return { q: a.q, mq: a.mq, qby: a.qby, again: a.again, skip: a.skip || 0 };
  return { ...pickQuestion(a?.skip || 0), skip: a?.skip || 0 };
}
export const qFields = c => ({ q: c.q, ...(c.mq ? { mq: c.mq, qby: c.qby } : {}), ...(c.again ? { again: c.again } : {}) });

// Racha: días seguidos (hasta hoy o ayer) en que respondieron los dos
export function qStreak() {
  const p = partnerUid(); if (!p) return 0;
  const both = new Set(S.data.answers.filter(a => a.answers?.[uid()] && a.answers?.[p]).map(a => a.id));
  const d = today(); if (!both.has(dayKey(d))) d.setDate(d.getDate() - 1);
  let n = 0; while (both.has(dayKey(d))) { n++; d.setDate(d.getDate() - 1); }
  return n;
}

/* ---------- Tarjeta de Inicio ---------- */
let editing = false;
const minsLeft = a => Math.ceil((a.at + EDIT_MIN * 60e3 - Date.now()) / 60e3);
function answerBox(who, a, react) {
  return `<div class="answer">${react ? `<span class="q-react" title="Reacción">${react}</span>` : ''}<b class="who">${avatar(who, 22)}${who === uid() ? 'Tú' : esc(partnerName())}</b>${esc(a.text)}${a.ed ? ' <span class="tiny muted">(editada)</span>' : ''}</div>`;
}
function chatHTML(ans) {
  const msgs = ans.chat || [];
  return `<div class="q-chat">${msgs.map(m => `<div class="q-msg ${m.by === uid() ? 'me' : ''}"><b>${m.by === uid() ? 'Tú' : esc(partnerName())}</b> ${esc(m.t)}</div>`).join('')}
    <div class="q-send"><input id="qChat" maxlength="300" placeholder="${msgs.length ? 'Responder…' : 'Comenta algo de sus respuestas…'}" aria-label="Comentario" onkeydown="if(event.key==='Enter')sendQChat()"><button class="btn small" onclick="sendQChat()">Enviar</button></div></div>`;
}
function oldHTML(c) {
  const old = c.again && S.data.answers.find(a => a.id === c.again); if (!old) return '';
  return `<div class="q-old"><span class="tiny muted">🕰️ Lo que respondieron el ${esc(fmtDate(parseDate(old.id)))}</span>
    ${Object.entries(old.answers || {}).map(([w, a]) => `<div class="small"><b>${w === uid() ? 'Tú' : esc(partnerName())}:</b> ${esc(a.text)}</div>`).join('')}</div>`;
}
export function questionCard() {
  const c = todayQuestion(), ans = todayAnswers(), p = partnerUid(), pn = esc(partnerName());
  const mine = ans?.answers?.[uid()], theirs = p && ans?.answers?.[p], anyone = Object.keys(ans?.answers || {}).length;
  const tag = c.qby ? `<p class="q-tag">✍️ ${c.qby === uid() ? `La escribiste tú para ${pn}` : `Te la hizo ${pn}`}</p>`
    : c.again ? '<p class="q-tag">🕰️ Hace un año también se la hicieron</p>' : '';
  let body;
  if (!mine || editing) {
    body = `<textarea id="answerText" maxlength="500" placeholder="Tu respuesta…" style="min-height:70px" aria-label="Tu respuesta">${editing && mine ? esc(mine.text) : ''}</textarea>
      ${editing ? `<div class="grid2" style="margin-top:10px"><button class="btn ghost" onclick="cancelEditAnswer()">Cancelar</button><button class="btn" onclick="answerQuestion()">Guardar</button></div>`
        : `<button class="btn" style="margin-top:10px" onclick="answerQuestion()">Responder</button>
      <p class="small muted" style="margin:10px 0 0">${theirs ? `${icon('lock')} ${pn} ya respondió. Responde para ver su respuesta.` : `${pn} aún no responde.`}</p>
      ${!anyone && c.skip < 1 ? '<button class="link" style="margin-top:6px" onclick="otherQuestion()">🔄 Otra pregunta</button>' : ''}`}`;
  } else {
    const left = minsLeft(mine);
    body = answerBox(uid(), mine, p && ans.react?.[p])
      + (left > 0 ? `<button class="link" onclick="editAnswer()">✏️ Editar (te ${left === 1 ? 'queda 1 minuto' : `quedan ${left} minutos`})</button>` : '')
      + (theirs ? answerBox(p, theirs) + `<div class="q-reacts" role="group" aria-label="Reaccionar a la respuesta de ${pn}">${REACTS.map(e => `<button class="${ans.react?.[uid()] === e ? 'on' : ''}" aria-label="Reaccionar ${e}" onclick="reactAnswer('${e}')">${e}</button>`).join('')}</div>` + chatHTML(ans)
        : `<p class="small muted" style="margin:10px 0 0">Esperando la respuesta de ${pn}…</p>`)
      + oldHTML(c);
  }
  const n = qStreak();
  return `<div class="glass"><div class="row"><span class="label">${icon('chat')} Pregunta del día${n >= 2 ? ` <span class="pill" title="${n} días seguidos respondiendo los dos">🔥 ${n}</span>` : ''}</span>
    <button class="link" onclick="openAnswers()">Anteriores</button></div>${tag}<div class="q">${esc(c.q)}</div>${body}
    ${p ? `<button class="link q-ask" onclick="openMyQs()">✍️ Hazle una pregunta a ${pn}</button>` : ''}</div>`;
}
// En Inicio vive dentro de la fila de «Para hoy» (1.46.0): se repinta solo su contenido
function refreshCard() {
  const body = document.querySelector('#s-home .hub-item[data-card="question"] .hub-body');
  if (body) body.innerHTML = questionCard(); else window.rerenderHome?.();
}

function answerQuestion() {
  const text = $('answerText')?.value.trim();
  if (!text) return toast('Escribe tu respuesta');
  const ans = todayAnswers(), mine = ans?.answers?.[uid()], p = partnerUid();
  if (editing && mine) {
    write(setDoc(ref('answers', todayKey()), { answers: { [uid()]: { text, at: mine.at, ed: Date.now() } } }, { merge: true }));
    editing = false; refreshCard(); return toast('Respuesta editada');
  }
  const c = todayQuestion();
  write(setDoc(ref('answers', todayKey()), { ...qFields(c), answers: { [uid()]: { text, at: Date.now() } } }, { merge: true }));
  $('answerText').value = '';
  const theirs = p && ans?.answers?.[p];
  notify('question', { title: `💬 ${meForPartner()} respondió la pregunta del día`, body: theirs ? 'Ya pueden ver lo que respondieron los dos' : 'Responde tú para ver qué dijo', url: './?open=question', tag: 'question' });
}
function editAnswer() { editing = true; refreshCard(); setTimeout(() => $('answerText')?.focus(), 50); }
function cancelEditAnswer() { editing = false; refreshCard(); }
// «Otra pregunta»: una vez por día y solo si nadie ha respondido
function otherQuestion() {
  const a = todayAnswers();
  if (Object.keys(a?.answers || {}).length || (a?.skip || 0) >= 1) return toast('Hoy ya no se puede cambiar');
  // Sin respuestas: se reescribe entero. «skipped» guarda la que no les gustó (para aprender qué tipos no disfrutan)
  write(setDoc(ref('answers', todayKey()), { ...qFields(pickQuestion(1)), skip: 1, skipped: [todayQuestion().q] }));
  toast('Les tocó otra 🔄');
}
function reactAnswer(e) {
  const a = todayAnswers(); if (!a) return;
  const same = a.react?.[uid()] === e;
  write(setDoc(ref('answers', todayKey()), { react: { [uid()]: same ? deleteField() : e } }, { merge: true }));
  if (!same) notify('question', { title: `${e} ${meForPartner()} reaccionó a tu respuesta`, body: a.q || '', url: './?open=question', tag: 'question-react' });
}
function sendQChat() {
  const t = $('qChat')?.value.trim(); if (!t) return;
  write(setDoc(ref('answers', todayKey()), { chat: arrayUnion({ by: uid(), t, at: Date.now() }) }, { merge: true }));
  $('qChat').value = '';
  notify('question', { title: `💬 ${meForPartner()} comentó la pregunta del día`, body: t.slice(0, 120), url: './?open=question', tag: 'question-chat' });
}
export function focusQuestion() {
  setTimeout(() => window.hubOpen?.('question'), 300);
}

/* ---------- Anteriores: buscar y favoritas (prefs.qfav = [días], de cada uno) ---------- */
const favs = () => profile(uid()).prefs?.qfav || [];
let onlyFav = false;
function openAnswers() {
  const p = partnerUid(), pn = esc(partnerName()), f = new Set(favs());
  const past = S.data.answers.filter(a => a.id !== todayKey() && a.answers?.[uid()]).sort((a, b) => b.id.localeCompare(a.id));
  const item = a => {
    const words = [a.q, ...Object.values(a.answers || {}).map(x => x.text), ...(a.chat || []).map(m => m.t)].join(' ').toLowerCase();
    return `<div class="q-past" data-s="${esc(words)}" data-f="${f.has(a.id) ? 1 : 0}">
      <div class="row"><span class="tiny muted">${fmtDate(parseDate(a.id))}${a.qby ? ' · ✍️' : ''}</span>
        <button class="q-star ${f.has(a.id) ? 'on' : ''}" aria-label="Favorita" onclick="favAnswer('${a.id}', this)">${f.has(a.id) ? '★' : '☆'}</button></div>
      <div style="font-weight:600;margin:2px 0 4px">${esc(a.q)}</div>
      <div class="answer">${p && a.react?.[p] ? `<span class="q-react">${a.react[p]}</span>` : ''}<b>Tú</b>${esc(a.answers[uid()].text)}</div>
      ${p && a.answers[p] ? `<div class="answer">${a.react?.[uid()] ? `<span class="q-react">${a.react[uid()]}</span>` : ''}<b>${pn}</b>${esc(a.answers[p].text)}</div>` : `<p class="small muted" style="margin:4px 0">${pn} no respondió</p>`}
      ${(a.chat || []).length ? `<div class="q-chat">${a.chat.map(m => `<div class="q-msg ${m.by === uid() ? 'me' : ''}"><b>${m.by === uid() ? 'Tú' : pn}</b> ${esc(m.t)}</div>`).join('')}</div>` : ''}</div>`;
  };
  onlyFav = false;
  openSheet(`<div class="stack"><h2>Respuestas anteriores</h2>
    ${past.length ? `<input id="qSearch" type="search" placeholder="Buscar en preguntas y respuestas…" oninput="qFilter()" aria-label="Buscar">
      <div class="seg"><button class="on" id="qAll" onclick="qFav(false)">Todas (${past.length})</button><button id="qFavs" onclick="qFav(true)">★ Favoritas</button></div>
      <div id="qPast" class="stack">${past.map(item).join('')}</div><p id="qNone" class="empty" hidden>Nada por aquí</p>`
      : '<p class="empty">Aquí aparecerán las preguntas que ya respondiste.</p>'}
    <button class="btn ghost" onclick="closeSheet()">Cerrar</button></div>`);
}
function qFilter() {
  const s = ($('qSearch')?.value || '').trim().toLowerCase(); let n = 0;
  document.querySelectorAll('#qPast .q-past').forEach(el => { const ok = (!s || el.dataset.s.includes(s)) && (!onlyFav || el.dataset.f === '1'); el.hidden = !ok; if (ok) n++; });
  const none = $('qNone'); if (none) { none.hidden = !!n; none.textContent = onlyFav && !s ? 'Toca ☆ en una respuesta para guardarla aquí' : 'Nada por aquí'; }
}
function qFav(v) { onlyFav = v; $('qAll')?.classList.toggle('on', !v); $('qFavs')?.classList.toggle('on', v); qFilter(); }
function favAnswer(id, btn) {
  const on = !favs().includes(id);
  write(setDoc(ref('profiles', uid()), { prefs: { qfav: on ? arrayUnion(id) : arrayRemove(id) } }, { merge: true }));
  btn.classList.toggle('on', on); btn.textContent = on ? '★' : '☆'; btn.closest('.q-past').dataset.f = on ? 1 : 0;
  if (onlyFav) qFilter();
}

/* ---------- Preguntas de ustedes: «myqs/<id>» = { t, by, at } ----------
   Cada uno escribe preguntas para el otro; salen como pregunta del día (la más vieja, un día sí y otro no) y responden
   los dos. Se sabe que ya salió porque algún "answers" tiene mq = su id. La pareja no las ve antes (tampoco el texto en la
   bitácora de Administración: tracking.js no lo anota). */
function openMyQs() {
  const pn = esc(partnerName()), used = usedMq(), mine = (S.data.myqs || []).filter(x => x.by === uid() && !x.kind);
  const pending = mine.filter(x => !used.has(x.id)).sort((a, b) => (a.at || 0) - (b.at || 0)), done = mine.length - pending.length;
  openSheet(`<div class="stack"><h2>✍️ Pregúntale a ${pn}</h2>
    <p class="small muted" style="margin:0">Escribe preguntas para ${pn}. Le van saliendo como pregunta del día (un día sí y otro no, como mucho) y responden los dos. ${pn} no las ve antes.</p>
    <textarea id="myqText" maxlength="200" placeholder="¿Qué te gustaría preguntarle?" style="min-height:70px" aria-label="Tu pregunta"></textarea>
    <button class="btn" onclick="addMyQ()">Guardar pregunta</button>
    ${pending.length ? `<span class="label">Por salir (${pending.length})</span><ul class="list">${pending.map(x => `<li><span class="txt">${esc(x.t)}</span>
      <button class="del" aria-label="Borrar" onclick="delMyQ('${x.id}')">${icon('trash')}</button></li>`).join('')}</ul>` : ''}
    ${done ? `<p class="tiny muted" style="margin:0">${plural(done, 'pregunta tuya ya salió', 'preguntas tuyas ya salieron')} (están en Anteriores con ✍️).</p>` : ''}
    <button class="btn ghost" onclick="closeSheet()">Cerrar</button></div>`);
}
function addMyQ() {
  let t = $('myqText')?.value.trim(); if (!t) return toast('Escribe la pregunta');
  if (!/[?¿]/.test(t)) t = `¿${t.replace(/[.!]+$/, '')}?`;
  write(setDoc(newRef('myqs'), { t, by: uid(), at: Date.now() }));
  toast(`Guardada: le saldrá a ${partnerName()} uno de estos días ✍️`);
  setTimeout(openMyQs, 400);
}
function delMyQ(id) { softDelete('myqs', id, 'la pregunta', { after: () => setTimeout(openMyQs, 300) }); }

on('answers myqs', () => { if (editing && !todayAnswers()?.answers?.[uid()]) editing = false; });
expose({ focusQuestion, answerQuestion, editAnswer, cancelEditAnswer, otherQuestion, reactAnswer, sendQChat, openAnswers, qFilter, qFav, favAnswer, openMyQs, addMyQ, delMyQ });
