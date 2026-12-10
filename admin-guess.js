// Administración → 💬 Pregunta → 🔮 ¿Qué respondería? (1.44.0, solo el dueño): el juego de opción múltiple por dentro
// (guess.js), igual que la parte de la pregunta del día (admin-pregunta.js):
//   - Hoy: cuál salió y de dónde, quién respondió (sin decir qué eligió: el dueño también juega); otra del banco, elegir a
//     mano (del banco o escrita con sus opciones) o reiniciar el día (borra las respuestas; las monedas no se pagan dos veces).
//   - Números: banco usado, aciertos, días perfectos, racha, preguntas de ustedes por salir (de la pareja solo el número).
//   - Banco: buscar, quitar y agregar preguntas con opciones. Se guarda en «myqs/_gcfg» = { off: [textos], add: [{ t, o }] }.
import { setDoc, arrayUnion, arrayRemove, deleteField } from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-firestore.js';
import { $, S, esc, expose, toast, write, ref, ask, plural, uid, partnerUid, nameOf, todayKey, openSheet, closeSheet } from './core.js';
import { GUESS_BANK, gCfg, guessPool, pickGuess, guessToday, guessDoc, guessFields, guessStreak, guessScore, pendingGuessQs, qOf } from './guess.js';

const hhmm = t => new Date(t).toLocaleTimeString('es', { hour: 'numeric', minute: '2-digit' });
const people = () => [uid(), partnerUid()].filter(Boolean);
const enc = s => encodeURIComponent(s).replace(/'/g, '%27');
let search = '', show = 'todas';
const usedTexts = () => new Set(S.data.guess.map(g => qOf(g)[0]).filter(Boolean));
const rerender = () => window.admRender?.();
const CLEAR = () => ({ q: deleteField(), mq: deleteField(), qby: deleteField(), again: deleteField(), manual: deleteField() });

export function guessAdminHTML() {
  const g = guessDoc(), c = guessToday(), p = partnerUid(), anyone = people().some(u => g?.[u]);
  const used = usedTexts(), all = guessPool(), left = all.filter(([, [t]]) => !used.has(t)).length;
  const both = S.data.guess.filter(x => p && x[uid()] && x[p]), perfect = both.filter(x => x[uid()].guess === x[p].me && x[p].guess === x[uid()].me).length;
  const pend = pendingGuessQs(), mine = pend.filter(x => x.by === uid()).length, theirs = pend.length - mine, cfg = gCfg();
  const origin = g?.manual ? '✏️ Puesta a mano desde aquí' : c.qby ? `✍️ Pregunta de ustedes, la escribió ${esc(nameOf(c.qby))}` : c.again ? '🕰️ Se repite de hace un año' : c.skip ? `🔄 Del banco (cambiada ${plural(c.skip, 'vez', 'veces')})` : '📚 Del banco';
  return `<div class="glass stack"><span class="label">🔮 Pregunta de hoy</span>
      <div class="q" style="margin:0">${esc(c.t)}</div>
      <p class="small muted" style="margin:0">${(c.o || []).map(esc).join(' · ')}</p>
      <p class="tiny muted" style="margin:0">${origin}${g?.qt || g?.q !== undefined ? '' : ' · se guarda cuando alguien responde'}</p>
      ${people().map(u => `<div class="row"><span class="small">${esc(nameOf(u))}</span><span class="small">${g?.[u] ? `✅ ${hhmm(g[u].at)}` : '⏳ Sin responder'}</span></div>`).join('')}
      ${g && (g.react || g.chat) ? `<p class="tiny muted" style="margin:0">${Object.values(g.react || {}).join(' ')} ${g.chat?.length ? `· ${plural(g.chat.length, 'comentario', 'comentarios')}` : ''}</p>` : ''}
      <div class="grid2"><button class="btn ghost small" style="width:100%" onclick="agOther()">🔄 Otra del banco</button><button class="btn ghost small" style="width:100%" onclick="agPick()">✏️ Elegir a mano</button></div>
      ${anyone ? '<button class="btn ghost small danger" onclick="agReset()">♻️ Reiniciar hoy (borra lo que respondieron)</button>' : ''}
      <p class="tiny muted" style="margin:0">Aquí no se ve qué eligió cada uno, para no arruinarte el juego.</p></div>

    <div class="glass stack"><span class="label">📊 Números</span>
      <div class="row"><span class="small">Banco</span><b class="small">${all.length - left} de ${all.length} ya salieron · quedan ${left}</b></div>
      <div class="row"><span class="small">Días jugados por los dos</span><b class="small">${both.length}</b></div>
      ${p ? `<div class="row"><span class="small">Aciertos</span><b class="small">${people().map(u => `${esc(nameOf(u))} ${guessScore(u)}`).join(' · ')}</b></div>` : ''}
      <div class="row"><span class="small">Días perfectos (los dos adivinaron)</span><b class="small">💞 ${perfect}</b></div>
      <div class="row"><span class="small">Racha de los dos</span><b class="small">🔥 ${plural(guessStreak(), 'día', 'días')}</b></div>
      <div class="row"><span class="small">Preguntas de ustedes por salir</span><b class="small">tuyas ${mine}${p ? ` · de ${esc(nameOf(p))} ${theirs}` : ''}</b></div></div>

    <div class="glass stack"><span class="label">📚 Banco de preguntas con opciones</span>
      <p class="small muted" style="margin:0">${GUESS_BANK.length} de Futari${cfg.add?.length ? ` + ${cfg.add.length} suyas` : ''}${cfg.off?.length ? ` · ${cfg.off.length} quitadas` : ''}. Quita las que no les gusten o agrega las suyas con sus opciones.</p>
      <input id="agNewQ" maxlength="150" placeholder="Pregunta nueva…" aria-label="Pregunta nueva">
      <div class="grid2">${[1, 2, 3, 4].map(n => `<input id="agNewO${n}" maxlength="60" placeholder="Opción ${n}" aria-label="Opción ${n}">`).join('')}</div>
      <button class="btn small" onclick="agAdd()">Agregar al banco</button>
      <input id="agSearch" type="search" placeholder="Buscar en el banco…" value="${esc(search)}" oninput="agSearch(this.value)" aria-label="Buscar">
      <div class="chips">${[['todas', 'Todas'], ['nuevas', 'Sin salir'], ['salieron', 'Ya salieron'], ['quitadas', 'Quitadas'], ['suyas', 'Suyas']].map(([k, l]) => `<button class="chip ${show === k ? 'on' : ''}" onclick="agShow('${k}')">${l}</button>`).join('')}</div>
      <ul class="list" id="agList">${bankList()}</ul></div>`;
}
function bankList() {
  const cfg = gCfg(), off = new Set(cfg.off || []), used = usedTexts(), add = (cfg.add || []).filter(x => x?.t), addT = new Set(add.map(x => x.t)), s = search.trim().toLowerCase();
  let list = [...GUESS_BANK, ...add.map(x => [x.t, x.o])];
  if (show === 'nuevas') list = list.filter(([t]) => !used.has(t) && !off.has(t));
  if (show === 'salieron') list = list.filter(([t]) => used.has(t));
  if (show === 'quitadas') list = list.filter(([t]) => off.has(t));
  if (show === 'suyas') list = list.filter(([t]) => addT.has(t));
  if (s) list = list.filter(([t, o]) => [t, ...o].join(' ').toLowerCase().includes(s));
  const shown = list.slice(0, 60);
  return (shown.map(([t, o]) => `<li><span class="txt ${off.has(t) ? 'muted' : ''}">${esc(t)}${used.has(t) ? ' <span class="tiny muted">· ya salió</span>' : ''}<span class="sub">${o.map(esc).join(' · ')}</span></span>
      ${addT.has(t) ? `<button class="chip" onclick="agDelAdd('${enc(t)}')">Borrar</button>` : `<button class="chip ${off.has(t) ? 'on' : ''}" onclick="agToggle('${enc(t)}')">${off.has(t) ? 'Volver a poner' : 'Quitar'}</button>`}</li>`).join('')
    || '<li class="empty">Nada con ese filtro</li>') + (list.length > shown.length ? `<li class="empty">… y ${list.length - shown.length} más (busca para encontrarlas)</li>` : '');
}
const cfgSet = patch => write(setDoc(ref('myqs', '_gcfg'), patch, { merge: true }));

// Poner otra pregunta hoy. Si ya respondieron se reescribe el día sin sus respuestas (pero se conserva «paid»)
async function setToday(c, msg, extra = {}) {
  const g = guessDoc(), anyone = people().some(u => g?.[u]);
  if (anyone && !(await ask('Ya respondieron la de hoy: al cambiarla se borran sus respuestas, reacciones y comentarios de hoy. ¿Cambiarla?', { ok: 'Cambiar' }))) return;
  const skip = (g?.skip || 0) + 1, fields = { ...guessFields(c), ...extra, skip };
  write(anyone ? setDoc(ref('guess', todayKey()), { ...fields, ...(g?.paid ? { paid: true } : {}) })
    : setDoc(ref('guess', todayKey()), { ...CLEAR(), ...fields }, { merge: true }));
  toast(msg); setTimeout(rerender, 400);
}
function nextPick() {
  const skip = (guessDoc()?.skip || 0) + 1, cur = guessToday().t;
  let c = pickGuess(skip), n = skip;
  while (c.t === cur && n < skip + 10) c = pickGuess(++n); // que de verdad cambie
  return c;
}
function agOther() { setToday(nextPick(), 'Listo: otra pregunta para hoy 🔄'); }
async function agReset() {
  if (!(await ask('¿Reiniciar «¿Qué respondería?» de hoy? Se borran las respuestas, reacciones y comentarios de hoy y sale otra.', { ok: 'Reiniciar' }))) return;
  const g = guessDoc(), c = nextPick();
  write(setDoc(ref('guess', todayKey()), { ...guessFields(c), skip: (g?.skip || 0) + 1, ...(g?.paid ? { paid: true } : {}) }));
  toast('Reiniciada ♻️'); setTimeout(rerender, 400);
}
function agPick() {
  const used = usedTexts(), list = guessPool().filter(([, [t]]) => !used.has(t));
  openSheet(`<div class="stack"><h2>✏️ «¿Qué respondería?» de hoy a mano</h2>
    <input id="agHandQ" maxlength="150" placeholder="Escribe la pregunta…" aria-label="Pregunta">
    <div class="grid2">${[1, 2, 3, 4].map(n => `<input id="agHandO${n}" maxlength="60" placeholder="Opción ${n}" aria-label="Opción ${n}">`).join('')}</div>
    <button class="btn" onclick="agHand()">Poner esta</button>
    <span class="label">O elige una del banco que no ha salido (${list.length})</span>
    <input type="search" placeholder="Buscar…" oninput="document.querySelectorAll('#agPickList li').forEach(li=>li.hidden=!li.textContent.toLowerCase().includes(this.value.toLowerCase()))" aria-label="Buscar">
    <ul class="list" id="agPickList">${list.map(([i, [t, o]]) => `<li><button class="result-row" style="padding:8px 0" onclick="agUse(${i === null ? `null,'${enc(t)}'` : i})"><span class="grow">${esc(t)}<span class="tiny muted" style="display:block">${o.map(esc).join(' · ')}</span></span></button></li>`).join('')}</ul>
    <button class="btn ghost" onclick="closeSheet()">Cerrar</button></div>`);
}
// Lee pregunta y opciones de un formulario (prefijo de los ids)
function readForm(pre) {
  let t = $(pre + 'Q')?.value.trim(); const o = [1, 2, 3, 4].map(n => $(pre + 'O' + n)?.value.trim()).filter(Boolean);
  if (!t) { toast('Escribe la pregunta'); return null; }
  if (o.length < 2) { toast('Pon al menos 2 opciones'); return null; }
  if (new Set(o.map(x => x.toLowerCase())).size !== o.length) { toast('Hay opciones repetidas'); return null; }
  if (!/[?¿]/.test(t)) t = `¿${t.replace(/[.!]+$/, '')}?`;
  return { t, o };
}
function agHand() { const f = readForm('agHand'); if (!f) return; closeSheet(); setToday(f, 'Listo: esa es la de hoy ✏️', { manual: true }); }
function agUse(i, k) {
  const c = i === null ? guessPool().find(([j, [t]]) => j === null && t === decodeURIComponent(k)) : [i, GUESS_BANK[i]];
  if (!c) return;
  closeSheet(); setToday({ t: c[1][0], o: c[1][1], ...(c[0] !== null ? { q: c[0] } : {}) }, 'Listo: esa es la de hoy ✏️', { manual: true });
}
function agAdd() {
  const f = readForm('agNew'); if (!f) return;
  if (guessPool().some(([, [t]]) => t === f.t) || GUESS_BANK.some(([t]) => t === f.t)) return toast('Esa ya está en el banco');
  cfgSet({ add: arrayUnion(f) }); toast('Agregada al banco 📚'); setTimeout(rerender, 400);
}
async function agDelAdd(k) {
  const t = decodeURIComponent(k), item = (gCfg().add || []).find(x => x.t === t); if (!item) return;
  if (!(await ask(`¿Borrar «${t}» del banco?`, { ok: 'Borrar' }))) return;
  cfgSet({ add: arrayRemove(item) }); setTimeout(rerender, 400);
}
function agToggle(k) {
  const t = decodeURIComponent(k), off = (gCfg().off || []).includes(t);
  cfgSet({ off: off ? arrayRemove(t) : arrayUnion(t) }); toast(off ? 'Volvió al banco' : 'Quitada: ya no sale'); setTimeout(rerender, 400);
}
function agSearch(v) { search = v; const el = $('agList'); if (el) el.innerHTML = bankList(); }
function agShow(k) { show = k; rerender(); }

expose({ agOther, agReset, agPick, agHand, agUse, agAdd, agDelAdd, agToggle, agSearch, agShow });
