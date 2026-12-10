// Administración → 💬 Pregunta (1.43.0, solo el dueño): la pregunta del día por dentro (pregunta.js).
//   - Hoy: cuál salió y de dónde (banco, de ustedes, hace un año, cambiada o puesta a mano), quién respondió; cambiarla por
//     otra, ponerla a mano (del banco o escrita) o reiniciar el día (borra lo que respondieron, con confirmación).
//   - Números: preguntas del banco que ya salieron y cuántas quedan, preguntas de ustedes por salir (de la pareja solo el
//     número: son sorpresa), respondidas por los dos, racha y quién responde primero.
//   - Banco: buscar, quitar las que no les gustan y agregar preguntas propias. Se guarda en «myqs/_cfg» = { off, add }.
// Todo lo que se escribe aquí vale al instante en los dos teléfonos.
import { setDoc, arrayUnion, arrayRemove, deleteField } from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-firestore.js';
import { $, S, esc, expose, toast, write, ref, ask, plural, uid, partnerUid, nameOf, todayKey, openSheet, closeSheet } from './core.js';
import { BANK, qCfg, allQuestions, pickQuestion, todayQuestion, todayAnswers, qStreak, pendingMyqs, qFields } from './pregunta.js';
import { guessAdminHTML } from './admin-guess.js';

const hhmm = t => new Date(t).toLocaleTimeString('es', { hour: 'numeric', minute: '2-digit' });
const people = () => [uid(), partnerUid()].filter(Boolean);
const origin = (c, a) => a?.manual ? '✏️ Puesta a mano desde aquí' : c.qby ? `✍️ Pregunta de ustedes, la escribió ${esc(nameOf(c.qby))}` : c.again ? '🕰️ Se repite de hace un año' : c.skip ? `🔄 Del banco (cambiada ${plural(c.skip, 'vez', 'veces')})` : '📚 Del banco';
let bankSearch = '', bankShow = 'todas', sub = 'dia';

// Dos partes: la pregunta del día (aquí) y «¿Qué respondería?» (admin-guess.js, 1.44.0)
export function preguntaHTML() {
  return `<div class="seg"><button class="${sub === 'dia' ? 'on' : ''}" onclick="aqSub('dia')">💬 Pregunta del día</button><button class="${sub === 'guess' ? 'on' : ''}" onclick="aqSub('guess')">🔮 ¿Qué respondería?</button></div>
    ${sub === 'guess' ? guessAdminHTML() : dayHTML()}`;
}
function aqSub(k) { sub = k; window.admRender?.(); }

function dayHTML() {
  const c = todayQuestion(), a = todayAnswers(), p = partnerUid(), ans = a?.answers || {}, anyone = Object.keys(ans).length;
  const used = new Set(S.data.answers.filter(x => x.q).map(x => x.q)), all = allQuestions(), left = all.filter(q => !used.has(q)).length;
  const both = S.data.answers.filter(x => p && x.answers?.[uid()] && x.answers?.[p]);
  const first = Object.fromEntries(people().map(u => [u, both.filter(x => { const o = people().find(v => v !== u); return x.answers[u].at < x.answers[o].at; }).length]));
  const pend = pendingMyqs(), mine = pend.filter(x => x.by === uid()).length, theirs = pend.length - mine;
  const cfg = qCfg();
  return `<div class="glass stack"><span class="label">💬 Pregunta de hoy</span>
      <div class="q" style="margin:0">${esc(c.q)}</div>
      <p class="tiny muted" style="margin:0">${origin(c, a)}${a?.q ? '' : ' · todavía no se guarda: se guarda cuando alguien responde'}</p>
      ${people().map(u => `<div class="row"><span class="small">${esc(nameOf(u))}</span><span class="small">${ans[u] ? `✅ ${hhmm(ans[u].at)}${ans[u].ed ? ' (editó)' : ''}` : '⏳ Sin responder'}</span></div>`).join('')}
      ${a && (a.react || a.chat) ? `<p class="tiny muted" style="margin:0">${Object.values(a.react || {}).join(' ')} ${a.chat?.length ? `· ${plural(a.chat.length, 'comentario', 'comentarios')}` : ''}</p>` : ''}
      <div class="grid2"><button class="btn ghost small" style="width:100%" onclick="aqOther()">🔄 Otra del banco</button><button class="btn ghost small" style="width:100%" onclick="aqPick()">✏️ Elegir a mano</button></div>
      ${anyone ? '<button class="btn ghost small danger" onclick="aqReset()">♻️ Reiniciar hoy (borra lo que respondieron)</button>' : ''}
      <p class="tiny muted" style="margin:0">Desde aquí se puede cambiar aunque ya hayan usado «Otra pregunta»${anyone ? '; como ya respondieron, cambiarla borra sus respuestas de hoy' : ''}.</p></div>

    <div class="glass stack"><span class="label">📊 Números</span>
      <div class="row"><span class="small">Banco</span><b class="small">${all.length - left} de ${all.length} ya salieron · quedan ${left}</b></div>
      <div class="row"><span class="small">Respondidas por los dos</span><b class="small">${both.length}</b></div>
      <div class="row"><span class="small">Racha de los dos</span><b class="small">🔥 ${qStreak()} ${qStreak() === 1 ? 'día' : 'días'}</b></div>
      ${p ? `<div class="row"><span class="small">Responde primero</span><b class="small">${people().map(u => `${esc(nameOf(u))} ${first[u]}`).join(' · ')}</b></div>` : ''}
      <div class="row"><span class="small">Preguntas de ustedes por salir</span><b class="small">tuyas ${mine}${p ? ` · de ${esc(nameOf(p))} ${theirs}` : ''}</b></div>
      ${theirs ? `<p class="tiny muted" style="margin:0">Las de ${esc(nameOf(p))} no se muestran: son sorpresa para ti.</p>` : ''}</div>

    <div class="glass stack"><span class="label">📚 Banco de preguntas</span>
      <p class="small muted" style="margin:0">${BANK.length} de Futari${cfg.add?.length ? ` + ${cfg.add.length} suyas` : ''}${cfg.off?.length ? ` · ${cfg.off.length} quitadas` : ''}. Quita las que no les gusten (no vuelven a salir) o agrega las suyas: salen como cualquier otra, sin etiqueta.</p>
      <div class="q-send"><input id="aqNew" maxlength="200" placeholder="Agregar una pregunta al banco…" aria-label="Pregunta nueva"><button class="btn small" onclick="aqAdd()">Agregar</button></div>
      <input id="aqSearch" type="search" placeholder="Buscar en el banco…" value="${esc(bankSearch)}" oninput="aqSearch(this.value)" aria-label="Buscar">
      <div class="chips">${[['todas', 'Todas'], ['nuevas', 'Sin salir'], ['salieron', 'Ya salieron'], ['quitadas', 'Quitadas'], ['suyas', 'Suyas']].map(([k, l]) => `<button class="chip ${bankShow === k ? 'on' : ''}" onclick="aqShow('${k}')">${l}</button>`).join('')}</div>
      <ul class="list" id="aqList">${bankList(used)}</ul></div>`;
}
function bankList(used = new Set(S.data.answers.filter(x => x.q).map(x => x.q))) {
  const cfg = qCfg(), off = new Set(cfg.off || []), add = new Set(cfg.add || []), s = bankSearch.trim().toLowerCase();
  let list = [...new Set([...BANK, ...add])];
  if (bankShow === 'nuevas') list = list.filter(q => !used.has(q) && !off.has(q));
  if (bankShow === 'salieron') list = list.filter(q => used.has(q));
  if (bankShow === 'quitadas') list = list.filter(q => off.has(q));
  if (bankShow === 'suyas') list = list.filter(q => add.has(q));
  if (s) list = list.filter(q => q.toLowerCase().includes(s));
  const shown = list.slice(0, 60);
  return (shown.map(q => { const k = encodeURIComponent(q).replace(/'/g, '%27');
    return `<li><span class="txt ${off.has(q) ? 'muted' : ''}">${esc(q)}${used.has(q) ? ' <span class="tiny muted">· ya salió</span>' : ''}${add.has(q) ? ' <span class="tiny muted">· suya</span>' : ''}</span>
      ${add.has(q) ? `<button class="chip" onclick="aqDelAdd('${k}')">Borrar</button>` : `<button class="chip ${off.has(q) ? 'on' : ''}" onclick="aqToggle('${k}')">${off.has(q) ? 'Volver a poner' : 'Quitar'}</button>`}</li>`; }).join('')
    || '<li class="empty">Nada con ese filtro</li>') + (list.length > shown.length ? `<li class="empty">… y ${list.length - shown.length} más (busca para encontrarlas)</li>` : '');
}
const rerender = () => window.admRender?.();
const CLEAR = () => ({ mq: deleteField(), qby: deleteField(), again: deleteField(), manual: deleteField() });
const cfgSet = patch => write(setDoc(ref('myqs', '_cfg'), patch, { merge: true }));

// Cambiar la de hoy: si ya respondieron, se borran sus respuestas (el documento se reescribe sin merge)
async function setToday(fields, msg) {
  const a = todayAnswers(), anyone = Object.keys(a?.answers || {}).length;
  if (anyone && !(await ask('Ya respondieron la de hoy: al cambiarla se borran sus respuestas, reacciones y comentarios de hoy. ¿Cambiarla?', { ok: 'Cambiar' }))) return;
  const skip = (a?.skip || 0) + 1;
  // Sin respuestas se junta con lo que había: se borran las marcas de la pregunta anterior (de ustedes, de hace un año…)
  write(anyone ? setDoc(ref('answers', todayKey()), { ...fields, skip })
    : setDoc(ref('answers', todayKey()), { ...CLEAR(), ...fields, skip }, { merge: true }));
  toast(msg); setTimeout(rerender, 400);
}
function aqOther() {
  const skip = (todayAnswers()?.skip || 0) + 1;
  let c = pickQuestion(skip), n = skip;
  while (c.q === todayQuestion().q && n < skip + 10) c = pickQuestion(++n); // que de verdad cambie
  setToday(qFields(c), 'Listo: otra pregunta para hoy 🔄');
}
async function aqReset() {
  if (!(await ask('¿Reiniciar la pregunta de hoy? Se borran las respuestas, reacciones y comentarios de hoy y sale otra.', { ok: 'Reiniciar' }))) return;
  const skip = (todayAnswers()?.skip || 0) + 1;
  let c = pickQuestion(skip), n = skip;
  while (c.q === todayQuestion().q && n < skip + 10) c = pickQuestion(++n);
  write(setDoc(ref('answers', todayKey()), { ...qFields(c), skip }));
  toast('Reiniciada ♻️'); setTimeout(rerender, 400);
}
// Elegir a mano: escribir una o tocar una del banco (las que no han salido primero)
function aqPick() {
  const used = new Set(S.data.answers.filter(x => x.q).map(x => x.q)), list = allQuestions().filter(q => !used.has(q));
  openSheet(`<div class="stack"><h2>✏️ Pregunta de hoy a mano</h2>
    <textarea id="aqHand" maxlength="200" placeholder="Escríbela tú…" style="min-height:60px" aria-label="Pregunta"></textarea>
    <button class="btn" onclick="aqHand()">Poner esta</button>
    <span class="label">O elige una del banco que no ha salido (${list.length})</span>
    <input type="search" placeholder="Buscar…" oninput="document.querySelectorAll('#aqPickList li').forEach(li=>li.hidden=!li.textContent.toLowerCase().includes(this.value.toLowerCase()))" aria-label="Buscar">
    <ul class="list" id="aqPickList">${list.map(q => `<li><button class="result-row" style="padding:8px 0" onclick="aqUse('${encodeURIComponent(q).replace(/'/g, '%27')}')"><span class="grow">${esc(q)}</span></button></li>`).join('')}</ul>
    <button class="btn ghost" onclick="closeSheet()">Cerrar</button></div>`);
}
function aqHand() {
  let q = $('aqHand')?.value.trim(); if (!q) return toast('Escribe la pregunta');
  if (!/[?¿]/.test(q)) q = `¿${q.replace(/[.!]+$/, '')}?`;
  closeSheet(); setToday({ q, manual: true }, 'Listo: esa es la de hoy ✏️');
}
function aqUse(k) { closeSheet(); setToday({ q: decodeURIComponent(k), manual: true }, 'Listo: esa es la de hoy ✏️'); }
function aqAdd() {
  let q = $('aqNew')?.value.trim(); if (!q) return toast('Escribe la pregunta');
  if (!/[?¿]/.test(q)) q = `¿${q.replace(/[.!]+$/, '')}?`;
  if (allQuestions().includes(q) || BANK.includes(q)) return toast('Esa ya está en el banco');
  cfgSet({ add: arrayUnion(q) }); toast('Agregada al banco 📚'); setTimeout(rerender, 400);
}
async function aqDelAdd(k) {
  const q = decodeURIComponent(k);
  if (!(await ask(`¿Borrar «${q}» del banco?`, { ok: 'Borrar' }))) return;
  cfgSet({ add: arrayRemove(q) }); setTimeout(rerender, 400);
}
function aqToggle(k) {
  const q = decodeURIComponent(k), off = (qCfg().off || []).includes(q);
  cfgSet({ off: off ? arrayRemove(q) : arrayUnion(q) }); toast(off ? 'Volvió al banco' : 'Quitada: ya no sale'); setTimeout(rerender, 400);
}
function aqSearch(v) { bankSearch = v; const el = $('aqList'); if (el) el.innerHTML = bankList(); }
function aqShow(k) { bankShow = k; rerender(); }

expose({ aqSub, aqOther, aqReset, aqPick, aqHand, aqUse, aqAdd, aqDelAdd, aqToggle, aqSearch, aqShow });
