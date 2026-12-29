// Arranque: sesión, sincronización en vivo y avisos (puntitos) de la barra de abajo.
import { onAuthStateChanged, signInWithEmailAndPassword, sendPasswordResetEmail, verifyPasswordResetCode, confirmPasswordReset }
  from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-auth.js';
import { onSnapshot, disableNetwork, enableNetwork, query, where, documentId, getDocs, waitForPendingWrites } from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-firestore.js';
import { $, S, auth, db, go, esc, openSheet, configured, placeTabPill, coupleRef, col, privCol, COLLECTIONS, PRIVATE, toast, expose, rerender, rerenderAll,
         partnerUid, profile, uid, ask, inBar, setBar, barIds, dayKey, EMU, dataReady, vnum, logHooks, screenHooks } from './core.js';
if (EMU) window.__S = S; // solo emulador: para las pruebas automáticas
import './home.js';
import './decide.js';
import './love.js';
import './moments.js';
import './photo-save.js';
import { snapShortcut } from './snaps.js';
import { moneyShortcut } from './money.js';
import { shareShortcut } from './location.js';
import './money-tour.js';
import './money-charts.js';
import './shows-finder.js';
import { handleOpenParam } from './push.js';
import './guess.js';
import './lists.js';
import './money.js';
import './places.js';
import './trips.js';
import './us.js';
import './cravings.js';
import './advent.js';
import './vacations.js';
import './plata.js';
import './empleo.js';
import './car.js';
import './car-report.js';
import './sorpresa.js';
import './racha.js';
import './tree.js';
import './diary.js';
import './liga.js';
import './mejengas.js';
import './season.js';
import './arrows.js';
import './bus.js';
import './fruta.js';
import { alertItems, alertTotal, homeAlerts, sectionAlerts } from './alerts.js';
import './summary.js';
import './calendar.js';
import './shows.js';
import './games.js';
import { applyAccent, applyTheme, applyTextSize, applySkin, uploadData } from './settings.js';
import './search.js';
import './admin.js';
import './recipes.js';
import './map.js';
import './music.js';
import './reminders.js';
import { startBadgeWatch } from './badges.js';
import { lockNow } from './lock.js';
import { logVisit, logActions, logError } from './tracking.js';
import { startPresence } from './presence.js';
import { maybeStartTour, resetTourCheck } from './tour.js';

// Versión de esta copia de la app. Súbela junto con version.json y la caché de sw.js al publicar.
export const APP_VERSION = '1.80.0';
window.FUTARI_VERSION = APP_VERSION; // lo guarda el registro de ingresos (panel de administración)

// Si la app estuvo abierta hace poco (Android la cierra sola al salir), se vuelve rápido a la misma pantalla.
const RESUME_KEY = 'futari-resume';
const resume = (() => { try { const r = JSON.parse(localStorage.getItem(RESUME_KEY)); return r && Date.now() - r.t < 30 * 60000 ? r : null; } catch { return null; } })();
addEventListener('visibilitychange', () => {
  if (!document.hidden || !S.me) return;
  try { localStorage.setItem(RESUME_KEY, JSON.stringify({ t: Date.now(), screen: document.querySelector('.screen.active')?.id })); } catch {}
});
addEventListener('pagehide', () => { if (S.me) try { localStorage.setItem(RESUME_KEY, JSON.stringify({ t: Date.now(), screen: document.querySelector('.screen.active')?.id })); } catch {} });

// La pantalla de carga se muestra al menos ~2 s para que se vea la animación (salvo con "reducir movimiento" o al volver).
const splashEnd = performance.now() + (matchMedia('(prefers-reduced-motion: reduce)').matches || resume ? 0 : 2200);
let nextState = null, stateTimer = null;
setBar(barIds().slice(1, -1)); // la barra que eligió este teléfono la última vez (menu.js la actualiza)
const applyState = s => { document.body.classList.remove('loading', 'out', 'in', 'noconfig'); document.body.classList.add(s); if (s === 'in') { requestAnimationFrame(placeTabPill); lockNow(); afterIn(); } };
const setState = s => {
  const wait = splashEnd - performance.now();
  if (document.body.classList.contains('loading') && wait > 0) {
    nextState = s;
    stateTimer ??= setTimeout(() => { stateTimer = null; applyState(nextState); }, wait);
  } else applyState(s);
};
const updateOnline = () => document.body.classList.toggle('is-offline', !navigator.onLine);
addEventListener('online', updateOnline); addEventListener('offline', updateOnline); updateOnline();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});

/* ---------- Sesión ---------- */
let unsubs = [];
if (!configured) setState('noconfig');
else onAuthStateChanged(auth, user => {
  unsubs.forEach(u => u()); unsubs = [];
  S.me = user; resetTourCheck();
  if (!user) { setState('out'); return; }
  logHooks.perf?.('auth');
  setState('in');
  listen();
  snapShortcut(); // acceso directo «Historia» del ícono
  moneyShortcut(); // «Anotar gasto» del ícono y el atajo del aviso del banco (#banco=…)
  shareShortcut(); // lugar compartido a Futari desde Google Maps o Waze (Android)
  handleOpenParam(); // al tocar una notificación (?open=…)
});

async function login() {
  const btn = $('loginBtn'); btn.disabled = true; btn.textContent = 'Entrando…';
  try {
    await signInWithEmailAndPassword(auth, $('loginEmail').value.trim(), $('loginPass').value);
    $('loginPass').value = '';
  } catch (e) {
    toast({
      'auth/invalid-credential': 'Correo o contraseña incorrectos',
      'auth/invalid-email': 'Ese correo no es válido',
      'auth/too-many-requests': 'Demasiados intentos, espera un rato',
      'auth/network-request-failed': 'Sin conexión a internet',
    }[e.code] || 'No se pudo entrar');
  } finally { btn.disabled = false; btn.textContent = 'Entrar'; }
}
let resetSentAt = 0;
async function resetPass() {
  const email = $('loginEmail').value.trim();
  if (!email) return toast('Escribe tu correo arriba primero');
  if (Date.now() - resetSentAt < 60000) return toast('Ya te lo mandamos. Usa el correo más reciente');
  try {
    await sendPasswordResetEmail(auth, email); resetSentAt = Date.now();
    ask('Te mandamos un correo para cambiar la contraseña. Ábrelo en este teléfono y usa solo el más reciente: los enlaces anteriores dejan de servir. Si no aparece, revisa la carpeta de spam.', { ok: 'Entendido', cancel: 'Cerrar' });
  } catch (e) { toast(e.code === 'auth/invalid-email' ? 'Ese correo no es válido' : e.code === 'auth/too-many-requests' ? 'Demasiados intentos, espera un rato' : 'No se pudo enviar el correo'); }
}

/* ---------- Cambiar la contraseña con el enlace del correo ---------- */
// El correo trae ?mode=resetPassword&oobCode=… cuando en Firebase la "URL de acción" apunta a esta app.
const qs = new URLSearchParams(location.search);
if (configured && qs.get('mode') === 'resetPassword' && qs.get('oobCode')) showResetGate(qs.get('oobCode'));
async function showResetGate(code) {
  const el = document.createElement('div'); el.className = 'lock'; el.id = 'resetGate';
  const paintGate = inner => { el.innerHTML = `<div class="lock-box" style="max-width:340px">${inner}</div>`; };
  const cleanUrl = () => history.replaceState(null, '', location.pathname);
  paintGate('<h2>Revisando el enlace…</h2>');
  document.body.appendChild(el);
  const fail = e => paintGate(`<div style="font-size:40px">😕</div><h2>${e?.code === 'auth/weak-password' ? 'Contraseña muy corta' : 'El enlace ya no sirve'}</h2>
    <p class="muted" style="margin:4px 0 14px;line-height:1.45">${e?.code === 'auth/weak-password' ? 'Usa al menos 6 caracteres.' : 'Ya se usó o venció. En la pantalla de entrada toca «¿Olvidaste tu contraseña?» y abre solo el correo más reciente.'}</p>
    <button class="btn" onclick="document.getElementById('resetGate').remove()">Ir a entrar</button>`);
  let email;
  try { email = await verifyPasswordResetCode(auth, code); } catch (e) { cleanUrl(); return fail(e); }
  paintGate(`<h2>Nueva contraseña</h2><p class="small muted" style="margin:4px 0 12px">Para ${esc(email)}</p>
    <input id="newPass" type="password" autocomplete="new-password" placeholder="Mínimo 6 caracteres" aria-label="Nueva contraseña" style="width:100%">
    <button class="btn" id="newPassBtn" style="width:100%;margin-top:10px">Guardar contraseña</button>`);
  el.querySelector('#newPassBtn').onclick = async () => {
    const p = el.querySelector('#newPass').value;
    if (p.length < 6) return toast('Usa al menos 6 caracteres');
    el.querySelector('#newPassBtn').disabled = true;
    try {
      await confirmPasswordReset(auth, code, p); cleanUrl();
      if ($('loginEmail')) $('loginEmail').value = email;
      paintGate(`<div style="font-size:40px">✅</div><h2>¡Listo!</h2><p class="muted" style="margin:4px 0 14px">Ya puedes entrar con tu nueva contraseña.</p>
        <button class="btn" onclick="document.getElementById('resetGate').remove()">Entrar</button>`);
    } catch (e) { if (e.code === 'auth/weak-password') { el.querySelector('#newPassBtn').disabled = false; return toast('Usa al menos 6 caracteres'); } cleanUrl(); fail(e); }
  };
}

/* ---------- Sincronización ---------- */
// Colecciones de "un documento por día" (crecen para siempre): en vivo solo se escuchan los últimos días.
// Los días viejos ya no cambian: se bajan una sola vez por teléfono y se guardan aquí, así cada vez que se abre
// la app no se vuelven a leer cientos de documentos (el plan gratis de Firebase cobra cada lectura).
const DAY_COLS = ['moods', 'answers', 'thinks', 'daily', 'activity', 'sorpresa', 'diary'];
const LIVE_DAYS = 40, OLD_KEY_PREFIX = 'futari-old-';
const oldDays = {}, recent = {};
const cutoffKey = () => { const d = new Date(); d.setDate(d.getDate() - LIVE_DAYS); return dayKey(d); };
async function loadOld(name, cut) {
  let saved = null; try { saved = JSON.parse(localStorage.getItem(OLD_KEY_PREFIX + name)); } catch {}
  if (saved?.v !== 1) saved = { v: 1, upTo: '', docs: [] };
  oldDays[name] = saved.docs;
  if (saved.upTo < cut) {
    try {
      const q = saved.upTo ? query(col(name), where(documentId(), '>=', saved.upTo), where(documentId(), '<', cut)) : query(col(name), where(documentId(), '<', cut));
      const snap = await getDocs(q);
      if (snap.metadata.fromCache && !navigator.onLine) return; // sin internet: se intenta la próxima vez
      const have = new Set(saved.docs.map(d => d.id));
      saved.docs.push(...snap.docs.filter(d => !have.has(d.id)).map(d => ({ id: d.id, ...d.data() })));
      saved.upTo = cut;
      try { localStorage.setItem(OLD_KEY_PREFIX + name, JSON.stringify(saved)); } catch {}
      oldDays[name] = saved.docs;
    } catch (e) { console.warn('días viejos', name, e); return; }
  }
  S.data[name] = [...oldDays[name], ...(recent[name] || [])];
  rerender(name);
}
function listen() {
  const fail = name => err => {
    console.error(err);
    logError(err?.message || String(err), 'escuchar ' + name, { kind: 'escuchar', code: err?.code, stack: err?.stack });
    if (err.code === 'permission-denied') toast('Esta cuenta no tiene acceso');
  };
  unsubs.push(onSnapshot(coupleRef, { includeMetadataChanges: true }, snap => {
    logHooks.perf?.(snap.metadata.fromCache ? 'cache' : 'server');
    logActions('_couple', snap); // ajustes de los dos (nombres, rango de regalitos, vacaciones…)
    S.settings = Object.assign({ start: '', members: {}, currency: 'USD' }, snap.data());
    if (S.data.profiles?.length) applySkin(); // si se comparte o se esconde el diseño nuevo
    rerenderAll(); updateBadges();
    if (!snap.metadata.fromCache) maybeMigrate();
  }, fail('pareja')));
  const pending = new Set(COLLECTIONS);
  setTimeout(dataReady, 4000); // sin internet y sin nada guardado: igual se muestra lo que haya
  for (const name of COLLECTIONS) {
    const byDay = DAY_COLS.includes(name), cut = byDay && cutoffKey();
    if (byDay) loadOld(name, cut);
    unsubs.push(onSnapshot(byDay ? query(col(name), where(documentId(), '>=', cut)) : col(name), s => {
      const docs = s.docs.map(d => ({ id: d.id, ...d.data() }));
      logActions(name, s); // bitácora de acciones (solo lo hecho en este teléfono)
      S.data[name] = byDay ? [...(oldDays[name] || []), ...docs] : docs;
      if (byDay) recent[name] = docs;
      if (pending.delete(name) && !pending.size) setTimeout(dataReady, 0);
      if (name === 'profiles') { applyAccent(profile(uid()).prefs?.accent, profile(uid()).prefs?.customAccent); applyTheme(profile(uid()).prefs?.theme); applyTextSize(profile(uid()).prefs?.textSize); applySkin(); if (!s.metadata.fromCache || profile(uid()).prefs) maybeStartTour(); }
      if (name === 'profiles') rerenderAll(); else rerender(name); // los apodos cambian nombres en toda la app
      updateBadges();
    }, fail(name)));
  }
  for (const name of PRIVATE) {
    unsubs.push(onSnapshot(privCol(name), s => {
      S.priv[name] = s.docs.map(d => ({ id: d.id, ...d.data() }));
      rerender(name);
    }, fail(name)));
  }
  unsubs.push(startPresence()); // 🟢 activo ahora (presence.js)
  rerenderAll(); updateBadges();
  logVisit();
  startBadgeWatch();
}

window.updateBadges = () => updateBadges(); // alerts.js: al marcar algo como visto sin que cambien los datos
function updateBadges() {
  if (!S.me) return;
  const setDot = (id, n) => { const el = $(id); if (!el) return; el.hidden = !n; el.textContent = n > 9 ? '9+' : n; };
  // Todo sale de la lista única de avisos (alerts.js): campana de Inicio, Inicio, cada sección de la barra y Más
  const items = alertItems();
  setDot('dot-bell', alertTotal(items));
  setDot('dot-home', homeAlerts(items));
  let more = 0;
  for (const id of barIds()) if (id !== 's-home' && id !== 's-more') setDot('dot-' + id.slice(2), 0);
  for (const [id, n] of Object.entries(sectionAlerts(items))) { if (inBar(id)) setDot('dot-' + id.slice(2), n); else more += n; }
  setDot('dot-more', more);
}

/* ---------- Datos de la primera versión (solo en el teléfono) ---------- */
const OLD_KEY = 'nosotros-data';
let migrating = false;
async function maybeMigrate() {
  if (migrating || localStorage.getItem(OLD_KEY + '-subido')) return;
  let old; try { old = JSON.parse(localStorage.getItem(OLD_KEY)); } catch {}
  if (!old || !(old.bucket?.length || old.notes?.length || old.ideas?.length || old.start)) return;
  migrating = true;
  if (await ask('Encontré datos guardados en este teléfono de la versión anterior. ¿Subirlos para compartirlos?')) {
    try { await uploadData(old); localStorage.setItem(OLD_KEY + '-subido', '1'); toast('Datos subidos'); }
    catch (e) { console.error(e); toast('No se pudieron subir, se intentará de nuevo'); }
  } else localStorage.setItem(OLD_KEY + '-subido', 'no');
  migrating = false;
}

// Actualiza fechas, pregunta y ánimo si la app queda abierta pasada la medianoche.
// Si estuvo en segundo plano un rato, se reconecta la base de datos: en Android la conexión queda dormida y no llegaban los cambios.
let hiddenSince = 0;
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { hiddenSince = Date.now(); return; }
  if (!S.me) return;
  rerenderAll();
  if (hiddenSince && Date.now() - hiddenSince > 15000) { disableNetwork(db).then(() => enableNetwork(db)).catch(() => {}); checkUpdate(); }
});

/* ---------- Sin internet ---------- */
// Una barrita arriba cuando no hay conexión, para que sepan que lo que anotan no se pierde: se sube al volver.
function netBar() {
  const off = !navigator.onLine;
  let bar = $('netBar');
  if (off && !bar) {
    bar = document.createElement('div'); bar.id = 'netBar'; bar.className = 'net-bar'; bar.setAttribute('role', 'status');
    bar.innerHTML = '<span aria-hidden="true">📡</span> Sin conexión: lo que anoten se guarda cuando vuelva';
    document.body.appendChild(bar); document.body.classList.add('offline');
  } else if (!off && bar) {
    bar.remove(); document.body.classList.remove('offline');
    if (S.me) waitForPendingWrites(db).then(() => toast('De vuelta en línea: todo guardado ✓')).catch(() => {});
  }
}
addEventListener('online', netBar); addEventListener('offline', netBar); netBar();

/* ---------- Versión nueva ---------- */
let firstIn = true;
function afterIn() {
  if (!firstIn) return; firstIn = false;
  // Pantallas que dependen de algo elegido antes (un viaje, una partida) no se restauran.
  if (resume?.screen && !['s-home', 's-trip', 's-search', 's-game', 's-quiz'].includes(resume.screen) && $(resume.screen)) go(resume.screen);
  // «futari-version» = la última versión cuyas Novedades se vieron. Solo se actualiza cuando se cierran (ver showNews):
  // si algo las tapa (el PIN, otra ventana) o no hay internet para leerlas, salen la próxima vez.
  let seen = null; try { seen = localStorage.getItem('futari-version'); if (!seen) localStorage.setItem('futari-version', APP_VERSION); } catch {}
  if (seen && seen !== APP_VERSION) setTimeout(() => showNews(seen), 1200);
  setTimeout(checkUpdate, 4000);
  setInterval(checkUpdate, 30 * 60000);
}
const getVersion = () => fetch('version.json?t=' + Date.now(), { cache: 'no-store' }).then(r => r.json());
/* Apps aparte (Mi plata y Postulaciones, 1.73.0, lo pidió el dueño): ahí no sale la barra de «Hay una versión nueva» ni
   Novedades; la app se actualiza sola cuando no se está escribiendo nada ni hay una hoja abierta (al recargar vuelve a la
   misma sección, por RESUME_KEY). En el resto de Futari todo sigue igual. */
const APART = ['s-plata', 's-empleo'];
const inApart = () => APART.includes(document.querySelector('.screen.active')?.id);
let newVersion = null, lastTouch = Date.now(), silentT = null;
addEventListener('pointerdown', () => { lastTouch = Date.now(); }, true);
addEventListener('input', () => { lastTouch = Date.now(); }, true);
const apartBusy = () => !!document.querySelector('#mpSheet.show, #epSheet.show, #mpIntro:not(.off)') ||
  !!document.activeElement?.matches?.('input, textarea, select') || Date.now() - lastTouch < 15000;
function silentUpdate() {
  clearTimeout(silentT);
  if (!newVersion || !inApart()) return;
  if (!document.hidden && apartBusy()) { silentT = setTimeout(silentUpdate, 10000); return; }
  // Una sola vez por versión: si después de recargar sigue la vieja (la caché), no se recarga en bucle
  try { if (sessionStorage.getItem('futari-silent') === newVersion) return; sessionStorage.setItem('futari-silent', newVersion); } catch {}
  $('updateBar')?.remove();
  (async () => { try { const reg = await navigator.serviceWorker?.getRegistration(); await reg?.update(); } catch {} location.reload(); })();
}
screenHooks.push(id => { if (APART.includes(id)) { $('updateBar')?.remove(); if (newVersion) silentT = setTimeout(silentUpdate, 3000); } });
addEventListener('visibilitychange', () => { if (inApart()) { if (newVersion) silentUpdate(); else if (!document.hidden) checkUpdate(); } });
async function checkUpdate() {
  let v; try { v = await getVersion(); } catch { return; }
  // Versión sin aviso (docs/PUBLICAR.md): «latest» es la publicada de verdad y «version» queda en la última anunciada
  const last = v?.latest || v?.version;
  if (!last || last === APP_VERSION) return;
  newVersion = last;
  if (inApart()) return silentUpdate();
  if (v.latest) return; // llega sola la próxima vez que se abra la app (sw.js pide primero a la red)
  if ($('updateBar')) return;
  const bar = document.createElement('div'); bar.className = 'update-bar'; bar.id = 'updateBar'; bar.setAttribute('role', 'status');
  bar.innerHTML = `<span style="font-size:20px">✨</span><div class="grow"><b style="display:block">Hay una versión nueva</b><span class="tiny muted">${esc((v.notes || [])[0] || 'Mejoras y arreglos')}</span></div>
    <button class="btn small" onclick="updateNow(this)">Actualizar</button><button class="x" aria-label="Después" onclick="this.parentElement.remove()">✕</button>`;
  document.body.appendChild(bar);
}
async function updateNow(btn) {
  btn.disabled = true; btn.textContent = 'Actualizando…';
  try { const reg = await navigator.serviceWorker?.getRegistration(); await reg?.update(); } catch {}
  location.reload();
}
// Muestra todo lo nuevo desde la última versión que se abrió en este teléfono (acumulado, de lo más nuevo a lo más viejo).
// Espera a que no haya PIN, guía ni otra ventana abierta, y queda como vista solo cuando se cierra después de verla.
const markNewsSeen = () => { try { localStorage.setItem('futari-version', APP_VERSION); } catch {} };
const newsSeen = () => { try { return localStorage.getItem('futari-version') === APP_VERSION; } catch { return true; } };
let newsBusy = false;
async function showNews(seen, tries = 0) {
  if (newsSeen() || newsBusy) return; // ya se vieron (o ya están en pantalla): no repetir
  if ($('lockScreen') || $('tour') || document.querySelector('.dialog') || $('sheet')?.classList.contains('show') || document.hidden || inApart()) {
    if (tries < 600) setTimeout(() => showNews(seen, tries + 1), 1000);
    return;
  }
  newsBusy = true;
  let v; try { v = await getVersion(); } catch { newsBusy = false; return; } // sin internet: salen la próxima vez que abran la app
  newsBusy = false; if (newsSeen() || $('sheet')?.classList.contains('show')) return showNews(seen, tries + 1);
  const hist = (v?.history || [{ version: v?.version, notes: v?.notes || [] }])
    .filter(h => vnum(h.version) > vnum(seen) && vnum(h.version) <= vnum(APP_VERSION) && h.notes?.length)
    .sort((a, b) => vnum(b.version) - vnum(a.version));
  if (!hist.length) return markNewsSeen();
  const notes = hist.flatMap(h => h.notes);
  openSheet(`<div class="stack" id="newsSheet"><h2>✨ Novedades <span class="tiny muted" style="font-weight:500">versión ${esc(APP_VERSION)}</span></h2>${hist.length > 1 ? `<p class="small muted" style="margin:0">Lo nuevo de las últimas ${hist.length} actualizaciones</p>` : ''}
    <ul class="news" style="margin:0;padding-left:20px;max-height:52vh;overflow:auto">${notes.map(n => `<li>${esc(n)}</li>`).join('')}</ul>
    <button class="btn" onclick="markNewsSeen();closeSheet()">¡Genial!</button></div>`);
  // Cerrarla de cualquier forma («¡Genial!», deslizando, atrás) cuenta como vista. Solo si otra ventana la reemplazó
  // enseguida (antes de 2,5 s) se vuelve a mostrar cuando esa se cierre.
  newsBusy = true; const shownAt = Date.now();
  const watch = setInterval(() => {
    if ($('newsSheet') && $('sheet').classList.contains('show')) return;
    clearInterval(watch); newsBusy = false;
    if (newsSeen()) return;
    if ($('sheet')?.classList.contains('show') && Date.now() - shownAt < 2500) setTimeout(() => showNews(seen), 3000);
    else markNewsSeen();
  }, 500);
}

expose({ login, resetPass, updateNow, markNewsSeen });
