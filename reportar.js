// Reportar un problema (1.35.2): cualquiera de los dos cuenta qué pasó y puede adjuntar una captura de pantalla (la toma con
// los botones del teléfono y la elige de la galería). Se manda junto con sus últimos pasos (tracking.js) y, si viene de un
// juego, con una foto del tablero que arma el propio juego (Pura fruta). El dueño lo ve en Administración → Bitácoras → Reportes.
// Datos: adminlogs/nosotros/reports/<id> { uid, at, text, where, auto, screen, os, browser, model, app, taps[], img, shot, data }
//   img = captura que adjuntó (JPEG en base64) · shot = foto del tablero · data = estado del juego (texto) · auto = lo mandó
//   la app sola al notar algo raro (sin texto de la persona).
import { setDoc } from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-firestore.js';
import { $, S, toast, newLogRef, compressImage, photoError, syncBack, expose } from './core.js';
import { device, recentSteps } from './tracking.js';

let sentAuto = 0;
export function saveReport({ text = '', img = '', shot = '', where = '', data = '', auto = false } = {}) {
  if (!S.me) return Promise.resolve();
  if (auto && ++sentAuto > 3) return Promise.resolve(); // la app sola manda pocos por sesión
  const dv = device();
  return setDoc(newLogRef('reports'), { uid: S.me.uid, at: Date.now(), text: String(text).slice(0, 1500), where: String(where).slice(0, 200), auto,
    screen: document.querySelector('.screen.active')?.id || '', os: dv.os, browser: dv.browser, model: dv.model, app: dv.app,
    taps: recentSteps(25), img, shot, data: String(data).slice(0, 6000) }).catch(e => console.warn('reporte', e));
}

let draft = null, box = null;
// opts: { where, shot (foto del tablero), data (estado del juego) }
export function openReport(opts = {}) {
  draft = { ...opts, img: '' };
  box?.remove();
  box = document.createElement('div'); box.className = 'dialog rep-dialog';
  box.innerHTML = `<div class="box stack" role="dialog" aria-modal="true" aria-label="Reportar un problema" style="gap:10px">
    <b style="font-size:18px">🐞 Reportar un problema</b>
    <p class="tiny muted" style="margin:0">Cuenta qué pasó. Se manda con lo último que tocaste${opts.shot ? ' y una foto del tablero' : ''}, para encontrar el error. Si quieres, toma una captura con los botones del teléfono y adjúntala.</p>
    <textarea id="repText" rows="4" maxlength="1500" placeholder="Ej.: quedó un hueco y las frutas no bajaban"></textarea>
    ${opts.shot ? `<figure class="rep-fig"><img src="${opts.shot}" alt="Foto del tablero"><figcaption class="tiny muted">Así estaba el tablero</figcaption></figure>` : ''}
    <label class="btn ghost small rep-pick">📎 Adjuntar captura<input id="repFile" type="file" accept="image/*" hidden onchange="repPick(this)"></label>
    <figure class="rep-fig" id="repImgBox" hidden><img id="repImg" alt="Captura adjunta"><button class="chip" onclick="repDrop()">Quitar</button></figure>
    <div class="grid2"><button class="btn ghost" data-v="0" onclick="repClose()">Cancelar</button><button class="btn" onclick="repSend()">Mandar</button></div></div>`;
  document.body.appendChild(box); syncBack();
}
async function repPick(input) {
  const f = input.files?.[0]; input.value = ''; if (!f || !draft) return;
  try { draft.img = await compressImage(f, 1000); } catch (e) { return photoError(e); }
  $('repImg').src = draft.img; $('repImgBox').hidden = false;
}
function repDrop() { if (draft) draft.img = ''; $('repImgBox').hidden = true; }
function repClose() { const el = box; box = null; draft = null; if (!el) return; el.classList.add('out'); setTimeout(() => { el.remove(); syncBack(); }, 160); }
function repSend() {
  if (!draft) return;
  const text = $('repText')?.value.trim() || '';
  if (!text && !draft.img) return toast('Escribe qué pasó o adjunta una captura');
  saveReport({ ...draft, text });
  toast('¡Gracias! Reporte enviado 🐞');
  repClose();
}
expose({ openReport, repPick, repDrop, repClose, repSend });
