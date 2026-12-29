// Ajustes: datos de la pareja, personalización, respaldo y sesión. También la pantalla "Más".
import { setDoc, deleteDoc, writeBatch, getDocs } from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-firestore.js';
import { signOut } from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-auth.js';
import { $, S, db, auth, esc, icon, picon, pbadge, paint, on, onShow, expose, toast, write, ref, col, privRef, coupleRef, go, openSheet, closeSheet,
         COLLECTIONS, PRIVATE, cachePhoto, forgetPhoto, compressImage, photoError, loadPhotos, parseDate, today, dayKey, daysBetween,
         fmtMoney, nameOf, partnerUid, partnerName, myName, profile, plural, uid, avatar, ask, inBar, gateOn, softDelete, logHooks, warn } from './core.js';
import { ACCENTS, CURRENCIES, accentFromColor } from './data.js';
import { PUSH } from './push-config.js';
import { backBar, groceryPending } from './lists.js';
import { balance } from './money.js';
import { badgeCount } from './badges.js';
import { pinEnabled } from './lock.js';
import { quizWaiting } from './quiz.js';
import { presenceHidden, presenceChanged } from './presence.js';
import { homeLayout, HOME_CARDS, HOME_OFF, COUNTER_UNITS, topTapped, bgImgStyle, heroPhotoHTML, BG_LAYOUTS, bgLayout } from './home.js';
import { aprendeHTML, learnPrefs } from './aprende.js';
import { qLearnOn } from './pregunta.js';
import { diarySub } from './diary.js';
import { ligaSub } from './liga.js';
import { mejengaSub } from './mejengas.js';
import { xmasSeason } from './season.js';
import { isTester } from './testing.js';
import { menuOrder, hiddenInMore, sectionName, sectionIcon, menuPrefsCard, barChoice, MORE_GROUPS, groupOf, sectionMatches } from './menu.js';
import { autoPrefs, usoReady, usoCount, byUse, usoForgetAll, READY, recentIds } from './uso.js';
import { alertItems, sectionAlerts, sectionAlertText } from './alerts.js';
import { partnerCravings } from './cravings.js';
import { giftTile, isOwner } from './gifts.js';
import { notify } from './push.js';
import './reportar.js'; // 🐞 Reportar un problema
import { NOTIF_TYPES, pushConfigured, pushSupported, iosNeedsInstall, pushPermission, pushHere, subsOf, enablePush, disablePush, testPush } from './push.js';

/* ---------- Más ---------- */
function renderMore(onlyBody = false) {
  const bal = balance(), pn = partnerName();
  const nextTrip = S.data.trips.filter(t => t.start && parseDate(t.start) >= today()).sort((a, b) => a.start.localeCompare(b.start))[0];
  const bucketDone = S.data.bucket.filter(b => b.done).length;
  const tk = dayKey(today());
  const nextPlan = S.data.events.filter(e => e.date >= tk).sort((a, b) => (a.date + (a.time || '')).localeCompare(b.date + (b.time || '')))[0];
  // Con avisos: el mosaico dice qué es en rojo (de la lista única de alerts.js) en lugar de su subtítulo
  const tile = (id, ic, title, sub, dot = 0) => `<button class="tile" onclick="go('${id}')">${pbadge(ic)}
    <div><b>${title}</b></div><span class="sub ${dot ? 'alert-sub' : ''}">${dot ? esc(sectionAlertText(id, items)) : sub}</span>${dot ? `<b class="dot">${dot > 9 ? '9+' : dot}</b>` : ''}</button>`;
  const items = alertItems(), alerts = sectionAlerts(items), pending = n => n ? plural(n, 'pendiente', 'pendientes') : 'Nada pendiente';
  const [bDone, bTotal] = badgeCount(), crav = partnerCravings().length;
  // Subtítulo de cada sección en su mosaico
  const SUB = {
    's-decide': () => 'Listas e ideas de citas', 's-moments': () => 'Fotos, foto del día e historias', 's-love': () => 'Notas y cupones',
    's-diary': () => diarySub(), 's-liga': () => ligaSub(), 's-mejengas': () => mejengaSub(),
    's-advent': () => window.adventSub?.() ||'Una casilla por día hasta Nochebuena', 's-vac': () => window.vacSub?.() || 'Saldo y solicitudes', 's-plata': () => window.plataSub?.() || 'Tus finanzas, aparte y solo tuyas', 's-empleo': () => window.empSub?.() || 'Tu búsqueda de trabajo, aparte y solo tuya',
    's-cravings': () => crav ? `${pn} tiene ${plural(crav, 'antojo', 'antojos')}` : 'Pide lo que se te antoje',
    's-grocery': () => groceryPending() ? plural(groceryPending(), 'cosa por comprar', 'cosas por comprar') : 'Nada pendiente',
    's-car': () => window.carSub?.() || 'Tanqueadas, préstamo y fechas',
    's-money': () => bal > 0 ? `${pn} te debe ${fmtMoney(bal)}` : bal < 0 ? `Debes ${fmtMoney(-bal)}` : 'Están a mano',
    's-trips': () => nextTrip ? esc(nextTrip.name) : 'Planear un viaje', 's-places': () => plural(S.data.places.length, 'lugar', 'lugares'),
    's-shows': () => plural(S.data.shows.filter(s => (s.status || 'want') === 'want').length, 'por ver', 'por ver'),
    's-cal': () => nextPlan ? esc(nextPlan.title) : 'Planes de los dos', 's-reminders': () => pending(S.data.reminders.filter(r => !r.done).length),
    's-recipes': () => S.data.menu.length ? 'Recetas y menú semanal' : 'Más de 40 recetas', 's-map': () => plural(S.data.pins.length, 'lugar', 'lugares'),
    's-music': () => plural(S.data.songs.length, 'canción', 'canciones'), 's-pet': () => 'Vestir, tienda y juegos', 's-badges': () => `${bDone} de ${bTotal}`,
    's-game': () => 'Verdad o reto y más', 's-us': () => 'Tallas, gustos, ideas', 's-quiz': () => quizWaiting() ? `${esc(pn)} ya jugó` : 'Quiz de pareja',
    's-bucket': () => `${bucketDone} de ${S.data.bucket.length} cumplidas`, 's-admin': () => 'Solo tú la ves', 's-fruta': () => { const L = S.data.fruta?.find(d => d.id === 'p-' + uid())?.lv || 1; return L > 100 ? '🏆 Los 100 niveles' : L > 1 ? `Vas en el nivel ${L} de 100` : 'Junta frutas tropicales'; }, 's-bus': () => { const L = S.data.bus.find(d => d.id === 'p-' + uid())?.lv || 1; return L > 100 ? '🏆 Los 100 niveles' : L > 1 ? `Vas en el nivel ${L} de 100` : 'Lleva a todos a la parada'; }, 's-arrows': () => { const L = S.data.arrows.find(d => d.id === 'p-' + uid())?.lv || 1; return L > 90 ? '🏆 Los 90 niveles' : L > 1 ? `Vas en el nivel ${L} de 90` : 'Saca las flechas del tablero'; }, 's-summary': () => `Su ${today().getFullYear()} en números`,
  };
  // Los que tienen avisos suben al principio (los ocultos con aviso también salen, mientras tengan algo pendiente)
  // «Por lo que más uso» (Ajustes → Tu menú, uso.js): lo que más abre esta persona sube; si no, su orden a mano
  const withAlert = id => !inBar(id) && alerts[id] > 0, base = autoPrefs().more && usoReady() ? byUse(menuOrder()) : menuOrder();
  const hidden = menuOrder().filter(id => !inBar(id) && hiddenInMore(id)).length;
  const tileOf = id => tile(id, sectionIcon(id), esc(sectionName(id)), SUB[id]?.() || '', alerts[id] || 0);
  let body;
  if (moreQ.trim()) {
    // Buscando: todas las secciones que calzan (también las de la barra y las ocultas), sin grupos
    const hits = menuOrder().filter(id => sectionMatches(id, moreQ));
    body = `${hits.length ? `<div class="tiles">${hits.map(tileOf).join('')}</div>` : `<p class="small muted center" style="margin:6px 0">Ninguna sección con «${esc(moreQ.trim())}»</p>`}
      <button class="btn ghost" onclick="moreSearchAll()">${icon('search')} Buscar «${esc(moreQ.trim())}» en notas, viajes, gastos…</button>`;
  } else {
    // Lo que tiene avisos sale arriba de todo (también si está oculto); después, cada grupo con lo suyo
    const pend = base.filter(withAlert), rest = base.filter(id => !withAlert(id) && !inBar(id) && !hiddenInMore(id));
    const recent = recentIds().filter(id => !inBar(id) && menuOrder().includes(id)).slice(0, 4);
    const closed = moreClosed();
    const group = (k, e, name, ids) => {
      if (!ids.length) return '';
      const shut = closed.includes(k);
      return `<button class="more-group" aria-expanded="${!shut}" onclick="moreGroup('${k}')"><span class="label">${e} ${name}</span><span class="tiny muted">${shut ? plural(ids.length, 'sección', 'secciones') : ''}<span class="chev" aria-hidden="true">▾</span></span></button>
        ${shut ? '' : `<div class="tiles" data-g="${MORE_GROUPS.findIndex(g => g[0] === k) % 3}">${ids.map(tileOf).join('')}</div>`}`;
    };
    body = `${recent.length >= 2 ? `<div class="more-recent"><span class="label">🕘 Recientes</span><div class="chips scroll">${recent.map(id => `<button class="chip" onclick="go('${id}')">${picon(sectionIcon(id), 'ic pi')}${esc(sectionName(id))}</button>`).join('')}</div></div>` : ''}
      ${giftTile() ? `<div class="tiles">${giftTile()}</div>` : ''}
      ${pend.length ? `<span class="label more-pend">🔔 Con pendientes</span><div class="tiles">${pend.map(tileOf).join('')}</div>` : ''}
      ${MORE_GROUPS.map(([k, e, name]) => group(k, e, name, rest.filter(id => groupOf(id) === k))).join('')}
      <button class="link" style="align-self:center" onclick="openMenuPrefs()">${icon('edit')} Organizar el menú${hidden ? ` · ${plural(hidden, 'oculta', 'ocultas')}` : ''}</button>`;
  }
  if (onlyBody && $('moreBody')) return paint('moreBody', body);
  paint('s-more', `<div class="topbar"><h1>Más</h1><button class="icon-btn" aria-label="Ajustes" onclick="go('s-settings')">${icon('gear')}</button></div>
    <input id="moreQ" data-fresh type="search" value="${esc(moreQ)}" placeholder="Buscar: gasolina, recetas, fotos…" autocomplete="off" aria-label="Buscar una sección" oninput="moreFind(this.value)">
    <div id="moreBody" class="stack">${body}</div>`);
}
// Buscador y grupos de Más (1.61.0). Lo escrito se borra al volver a entrar; los grupos cerrados se recuerdan en este teléfono.
let moreQ = '';
const moreClosed = () => { try { return JSON.parse(localStorage.getItem('futari-more-closed')) || []; } catch { return []; } };
function moreFind(v) { moreQ = v; renderMore(true); }
function moreGroup(k) {
  const c = moreClosed(), next = c.includes(k) ? c.filter(x => x !== k) : [...c, k];
  try { localStorage.setItem('futari-more-closed', JSON.stringify(next)); } catch {}
  renderMore(true);
}
function moreSearchAll() { window.searchFor(moreQ.trim()); }
function openMenuPrefs() { openSettings('menu'); }

/* ---------- Ajustes ---------- */
/* Ajustes por apartados (1.41.0): al entrar sale la lista y cada apartado abre su propia pantalla (sec). Antes todo
   estaba en una sola pantalla larga. openSettings('menu') abre directo un apartado (desde Más, la mascota…). */
let sec = '', nextSec = '';
function openSettings(k = '') { nextSec = k; go('s-settings'); }
function setSec(k) { sec = k; renderSettings(); window.scrollTo(0, 0); }
const THEMES = { dark: 'Oscuro', light: 'Claro', auto: 'Automático' };
// [clave, emoji, nombre, resumen, contenido]
const SECS = () => {
  const prefs = profile(uid()).prefs || {}, p = partnerUid(), a = autoPrefs();
  return [
    [['ustedes', '💞', 'Ustedes', () => [myName() || 'Tu nombre', S.settings.currency].filter(Boolean).join(' · '), () => ustedesHTML(p)],
     ['estilo', '🎨', 'Tu estilo', () => `${SKINS.find(s => s[0] === curSkin())[1]} · ${THEMES[prefs.theme || 'dark']} · letra ${TEXT_SIZES.find(t => t[0] === (prefs.textSize || 'n'))[1].toLowerCase()}`, () => estiloHTML(prefs)],
     ['inicio', '🏠', 'Tu Inicio', () => `${plural(homeLayout().filter(c => c.on).length, 'tarjeta', 'tarjetas')} · apodos y contador`, () => homePrefsCard(prefs, p)],
     ['menu', '🧭', 'Tu menú', () => `${plural(barChoice().length, 'sección', 'secciones')} en la barra · Más ${a.more ? 'por uso' : 'a mano'}`, () => autoCard() + menuPrefsCard()],
     ['aprende', '🧠', 'Lo que Futari sabe', () => [learnPrefs().notif && 'avisos a tu hora', a.home && 'Inicio por uso', qLearnOn() && 'preguntas a su gusto'].filter(Boolean).join(' · ') || 'Tus horarios, lo que más usas y sus preguntas', () => aprendeHTML({ homeTop: topTapped() })]],
    [['notif', '🔔', 'Notificaciones', () => !pushConfigured() ? 'Sin conectar' : pushHere ? 'Activadas en este teléfono' : 'Apagadas en este teléfono', () => notifCard(prefs, p)],
     ['pin', '🔒', 'Bloqueo con PIN', () => pinEnabled() ? 'Activado' : 'Apagado', pinHTML],
     ...(isOwner() ? [['respaldo', '💾', 'Respaldo', () => 'Solo tú lo ves · descargar y restaurar', backupCard]] : [])],
    [['ruleta', '🎲', 'Ideas de la ruleta', () => S.data.ideas.length ? plural(S.data.ideas.length, 'idea propia', 'ideas propias') : 'Sin ideas propias', ideasHTML],
     ['privacidad', '🛡️', 'Privacidad', () => 'Qué guarda Futari y quién lo ve', privacyHTML],
     ['ayuda', '🐞', 'Ayuda', () => 'Ver la guía y reportar un problema', helpHTML]],
  ];
};
function renderSettings() {
  const groups = SECS(), cur = groups.flat().find(s => s[0] === sec);
  if (!cur) sec = '';
  if (cur) paint('s-settings', `<div class="topbar"><div class="row start"><button class="icon-btn" aria-label="Volver" onclick="setSec('')">${icon('back')}</button><h1>${cur[1]} ${cur[2]}</h1></div></div>
    ${cur[4]()}`);
  else paint('s-settings', `${backBar('Ajustes')}
    ${groups.map(g => `<div class="glass set-list">${g.map(([k, e, n, sub]) => `<button class="result-row" onclick="setSec('${k}')"><span class="e">${e}</span>
      <span class="grow"><b>${n}</b><span class="tiny muted" style="display:block">${esc(sub())}</span></span><span class="set-go" aria-hidden="true">›</span></button>`).join('')}</div>`).join('')}
    <div class="glass stack"><p class="small muted" style="margin:0">Entraste como ${esc(S.me.email)}</p>
      <button class="btn danger" onclick="logout()">Cerrar sesión</button></div>
    ${isTester() ? `<button class="btn ghost" onclick="go('s-admin')">${icon('gear')} Abrir administración</button>` : ''}
    <p class="tiny muted center" style="margin:0">Futari · versión ${esc(window.FUTARI_VERSION || '')}</p>`);
  loadPhotos($('s-settings'));
  if (isOwner() && (!sec || sec === 'respaldo')) bkStatusCheck();
}
function ustedesHTML(p) {
  return `
    <div class="glass stack"><span class="label">${icon('heart')} Ustedes</span>
      <div class="row start" style="gap:14px">${avatar(uid(), 72)}<div class="stack" style="gap:6px">
        <label class="btn ghost small">${icon('photo')} ${profile(uid()).avatar ? 'Cambiar foto' : 'Poner foto de perfil'}<input type="file" accept="image/*" hidden onchange="pickAvatar(this)"></label>
        ${profile(uid()).avatar ? `<button class="link" style="text-align:left" onclick="removeAvatar()">Quitar foto</button>` : ''}</div></div>
      <div><label class="f" for="setName">Tu nombre</label><input id="setName" maxlength="30" value="${esc(myName())}"></div>
      <div><label class="f" for="setStart">¿Cuándo empezaron?</label><input type="date" id="setStart" value="${esc(S.settings.start || '')}"></div>
      <div><label class="f" for="setCurrency">Moneda para Gastos</label><select id="setCurrency">${CURRENCIES.map(([c, l]) =>
        `<option value="${c}" ${S.settings.currency === c ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
      <p class="small muted" style="margin:0">${p ? `Conectado con ${esc(nameOf(p))}` : 'Tu pareja aparecerá aquí cuando entre por primera vez y ponga su nombre.'}</p>
      <button class="btn" onclick="saveSettings()">Guardar</button></div>`;
}
function estiloHTML(prefs) {
  const accent = prefs.accent || document.body.dataset.accent || 'aurora';
  return `
    <div class="glass stack"><span class="label">${icon('spark')} Tu estilo</span>
      <p class="small muted" style="margin:0">Solo cambia cómo se ve la app en tu teléfono.</p>
      ${curSkin() === 'album-scrap' ? '<p class="small" style="margin:0">🎨 Con Scrapbook los colores son rosa y menta, uno para cada uno. Para elegir tu color, usa otro diseño.</p>' : `<div class="swatches">${ACCENTS.map(([k, l, a, b]) => `<button class="${accent === k ? 'on' : ''}" style="background:linear-gradient(135deg,${a},${b})" aria-label="${l}" title="${l}" onclick="setAccent('${k}')"></button>`).join('')}
        <label class="swatch-custom ${accent === 'custom' ? 'on' : ''}" title="Elegir mi color" aria-label="Elegir mi color"${accent === 'custom' ? ` style="background:linear-gradient(135deg,${esc(prefs.customAccent || '#FF5C8A')},${accentFromColor(prefs.customAccent)[1]})"` : ''}>
          <span>${accent === 'custom' ? '' : '+'}</span><input type="color" value="${esc(prefs.customAccent || '#FF5C8A')}" oninput="previewCustomAccent(this.value)" onchange="setCustomAccent(this.value)"></label></div>
      <p class="tiny muted" style="margin:0">${esc((ACCENTS.find(x => x[0] === accent) || [, 'Tu color'])[1])} · toca el último cuadro para elegir tu propio color.</p>`}
      <span class="label" style="margin-top:6px">Diseño</span>
      <div class="chips">${SKINS.filter(s => canSkin(s[0])).map(([k, l]) => `<button class="chip ${curSkin() === k ? 'on' : ''}" onclick="setSkin('${k}')">${l}</button>`).join('')}</div>
      <p class="tiny muted" style="margin:0">${esc(SKINS.find(s => s[0] === curSkin())[2])}</p>
      <span class="label" style="margin-top:6px">Apariencia</span>
      <div class="seg">${[['dark', 'Oscuro'], ['light', 'Claro'], ['auto', 'Automático']].map(([k, l]) => `<button class="${(prefs.theme || 'dark') === k ? 'on' : ''}" onclick="setTheme('${k}')">${l}</button>`).join('')}</div>
      ${xmasSeason() ? `<label class="row" style="cursor:pointer"><span class="small">🎄 Estilo navideño <span class="tiny muted">(hasta el 6 de enero, solo en tu teléfono)</span></span><input type="checkbox" ${prefs.season !== false ? 'checked' : ''} onchange="setSeason(this.checked)" aria-label="Estilo navideño"></label>` : ''}
      <span class="label" style="margin-top:6px">Tamaño de letra y botones</span>
      <div class="seg">${TEXT_SIZES.map(([k, l]) => `<button class="${(prefs.textSize || 'n') === k ? 'on' : ''}" onclick="setTextSize('${k}')">${l}</button>`).join('')}</div>
      <p class="tiny muted" style="margin:0">Agranda todo en este teléfono (menos los juegos y el mapa).</p>
      <span class="label" style="margin-top:6px">Foto del contador</span>
      ${prefs.bg ? `<div class="chips scroll">${BG_LAYOUTS.map(([k, l]) => `<button class="chip ${bgLayout(prefs) === k ? 'on' : ''}" onclick="setBgLayout('${k}')">${l}</button>`).join('')}</div>
        <p class="tiny muted" style="margin:0">${esc(BG_LAYOUTS.find(l => l[0] === bgLayout(prefs))[2])}</p>
        <div class="bg-prev">${heroPhotoHTML(bgLayout(prefs), counterPreview())}</div>` : ''}
      <div class="grid2"><label class="btn ghost small" style="width:100%">${icon('photo')} ${prefs.bg ? 'Cambiar' : 'Elegir foto'}<input type="file" accept="image/*" hidden onchange="pickBg(this)"></label>
        ${prefs.bg ? `<button class="btn ghost small" style="width:100%" onclick="removeBg()">Quitar</button>` : ''}</div>
      ${prefs.bg ? `<button class="btn small" onclick="openBgAdjust()">✂️ Ajustar la foto (mover, acercar${bgLayout(prefs) === 'fondo' ? ', intensidad' : ''})</button>` : ''}</div>`;
}
function pinHTML() {
  return `
    <div class="glass stack"><span class="label">${icon('lock')} Bloqueo con PIN</span>
      <p class="small muted" style="margin:0">Opcional. Pide un código de 4 números al abrir la app en este teléfono (y si estuvo cerrada más de un minuto).</p>
      ${pinEnabled() ? `<div class="grid2"><button class="btn ghost small" style="width:100%" onclick="setupPin()">Cambiar PIN</button><button class="btn ghost small" style="width:100%" onclick="disablePin()">Desactivar</button></div>` : `<button class="btn ghost" onclick="setupPin()">Activar bloqueo con PIN</button>`}</div>`;
}
function ideasHTML() {
  return `
    <div class="glass"><span class="label">Ideas propias de la ruleta</span>
      <p class="small muted" style="margin:6px 0 0">Las ideas de citas que agregan ustedes en ¿Qué hacemos? (salen en la ruleta). Aquí pueden borrarlas.</p>
      <ul class="list" style="margin-top:6px">${S.data.ideas.length ? S.data.ideas.map(i => `<li><span class="txt">${esc(i.t)}</span>
        <button class="del" aria-label="Borrar" onclick="delIdea('${i.id}')">${icon('trash')}</button></li>`).join('') : '<li class="empty">Aún no agregan ideas propias</li>'}</ul></div>`;
}
function privacyHTML() {
  return `
    <div class="glass stack"><span class="label">🛡️ Qué guarda Futari</span>
      <label class="row" style="cursor:pointer"><span class="small">🟢 Mostrar cuándo estoy activo<span class="tiny muted" style="display:block">Si lo apagas, tampoco ves cuándo está tu pareja</span></span><input type="checkbox" ${presenceHidden() ? '' : 'checked'} onchange="setPresence(this.checked)" aria-label="Mostrar cuándo estoy activo"></label>
      <p class="small" style="margin:0">Futari guarda la hora, el modelo de teléfono, el navegador y la versión de la app cada vez que alguno de los dos la abre, cuánto tiempo pasa cada uno en cada sección, y cuántos avisos se mandan y se abren, para estadísticas de uso y para encontrar errores. También anota qué hace cada uno: en qué sección agregó, cambió o borró algo, a qué hora y desde qué teléfono, qué cambió (cómo estaba antes y cómo quedó, en corto; de las fotos solo que se cambiaron), cuánto rato estuvo cada vez que la abrió y por qué pantallas pasó, qué botones tocó (sin nada de lo que escribe), qué mensajes le salieron y qué contestó en las preguntas de confirmación, cuándo cierra sesión y qué avisos abre; cada aviso que se manda (de qué tipo, para quién y si llegó), los errores con las últimas pantallas que se abrieron y lo último que tocó, los errores que la app escribe en la consola, los botones que se tocaron y no hicieron nada, cuánto tarda la app en abrir y en cargar las fotos (con el tipo de conexión) y cómo terminó el respaldo de cada noche. Si mandan un reporte de problema (🐞), se guarda lo que escriban, la captura que adjunten, sus últimos pasos y, en un juego, una foto del tablero; Pura fruta manda uno solo si nota que la pantalla no coincide con el juego. Estos registros solo los puede ver la cuenta de administración. Si activan las notificaciones, también guarda una dirección de cada teléfono (y si es iPhone o Android) para poder mandarle los avisos. También anota qué días hizo algo cada uno, para la racha y la mascota; el servicio de avisos lo lee para avisarles en la noche si la racha está en peligro. En Gastos guarda lo que anoten, su presupuesto de la semana, las salidas y sus alcancías; el domingo el servicio de avisos lee los gastos de las últimas dos semanas para mandarles el resumen. Si usan el atajo del aviso del banco, ese mensaje solo se usa en el teléfono para sacar el monto: no se guarda. Quien tenga 💼 Mi plata guarda ahí sus movimientos, ingresos, préstamos, tarjetas, ahorros, gastos fijos, categorías y cuentas en su espacio privado, que solo su propia cuenta puede leer (ni la pareja ni la cuenta de administración); el servicio de avisos lee solo el nombre y la fecha de los pagos que le faltan, para avisarle. De Mi plata, las bitácoras anotan el tiempo que pasa ahí y el nombre de los botones que toca, nunca montos ni lo que escribe. Quien tenga 🧭 Postulaciones guarda ahí, también en su espacio privado, las empresas a las que postuló, su etapa, entrevistas, notas, ofertas, plantillas de correo, preguntas, recordatorios y los archivos de su CV; el servicio de avisos lee solo qué recordatorios tocan cada día (sin el nombre de la empresa, salvo que lo prenda), y si usa «Llenar con IA», el texto de la oferta se manda a una inteligencia artificial solo para leerlo, sin guardarse. Las bitácoras anotan de ahí el tiempo y el nombre de los botones, no lo que escribe. Al tocar «Voy al súper» se guarda la hora (por 3 horas se le muestra a la pareja). Mientras tienen la app abierta, guarda cada minuto la hora de la última vez que la usaron, para mostrarle a la pareja si está en Futari o cuándo entró por última vez (se puede apagar arriba). Con cada toque («Pensando en ti», latido, abrazo, beso, te extraño) se guarda de qué tipo fue y a qué hora, y con el modo lejos, a dónde fue, cuándo vuelve, la zona horaria de su teléfono mientras está fuera y a qué hora dio los buenos días y las buenas noches. De la mascota se guarda cuándo le dan de comer, la acarician o juegan con ella (y quién), los recados que le dejan (con el texto), sus paseos y la ciudad que elijan para el clima de su ventana (para eso se manda el nombre de la ciudad a Open-Meteo). Lo que le escriban al chef de Recetas se manda a una inteligencia artificial (la de Cloudflare, o Claude si se configura) solo para armar la receta; no se guarda salvo que guarden la receta. Solo en cada teléfono (no se sube) se recuerda qué tarjetas de Inicio tocan, para esconder las que no usan, qué secciones abren y a qué hora del día, para acomodar Más y los accesos rápidos si lo activan (Tu menú → Se acomoda solo), a qué hora abre la app por primera vez cada día y hasta qué hora la usa, cuántas veces toca cada tarjeta de Inicio (para ordenarlas si lo activan), y una copia de los días viejos para abrir más rápido. En Pelis y series, si ven una serie cada uno a su ritmo, se guarda en qué capítulo va cada uno. Los mensajes del chat de una historia se borran con ella a las 24 horas, salvo que la guarden en Momentos (ahí la conversación queda en la nota). Para el clima de un viaje se manda el nombre del destino a Open-Meteo, y para gastos en otra moneda se pide el tipo de cambio del día (no se manda ningún dato de ustedes). Si alguno prende «Avisos a mi hora» (Lo que Futari sabe), se guarda en su perfil a qué horas mandarle los avisos de la mañana y de la noche, para que el servicio de avisos los mande ahí. Con «Que salgan más de las que les gustan», la pregunta del día se elige según lo que ya respondieron (y las que cambian con «Otra pregunta» se anotan para eso). En la pregunta del día se guardan sus respuestas (y si las editan), las reacciones y los comentarios, y las preguntas que se escriben el uno al otro hasta que las borren; la bitácora de Administración no anota el texto de esas preguntas. En «¿Qué respondería?» se guarda lo que elige y adivina cada uno, las reacciones, los comentarios y las preguntas con opciones que se escriben. Cada uno guarda en su perfil cuáles respuestas y días marcó como favoritos. En su playlist se guardan todas las dedicatorias con sus reacciones, la canción del día de cada uno y el récord de cada uno en Adivina la canción; para buscar canciones y sus adelantos se manda el nombre de la canción a Apple (iTunes). En los juegos se cuentan los intentos de cada nivel y cuántas veces seguidas se pierde, para ajustar la dificultad.</p></div>`;
}
function helpHTML() {
  return `
    <div class="glass stack"><span class="label">🐞 Ayuda</span>
      <p class="small muted" style="margin:0">La guía te muestra lo principal de Futari. Si algo no funciona o se ve raro, mándalo con «Reportar un problema» (puedes adjuntar una captura).</p>
      <button class="btn ghost" onclick="startTour()">Ver la guía otra vez</button>
      <button class="btn ghost" onclick="openReport()">🐞 Reportar un problema</button></div>`;
}
/* ---------- Se acomoda solo (uso.js): orden de Más y accesos rápidos de Inicio por lo que más usa cada uno ---------- */
function autoCard() {
  const a = autoPrefs(), quick = !!homeLayout().find(c => c.id === 'quick')?.on, n = usoCount();
  const top = byUse(menuOrder().filter(id => !inBar(id) && !hiddenInMore(id))).slice(0, 3);
  return `<div class="glass stack"><span class="label">✨ Se acomoda solo</span>
    <p class="small muted" style="margin:0">Este teléfono aprende qué secciones abres más y a qué hora. Se queda solo aquí: no se sube ni lo ve nadie más.</p>
    <span class="label" style="margin-top:6px">Orden de Más</span>
    <div class="seg"><button class="${a.more ? '' : 'on'}" onclick="setAuto('more', false)">A mano</button><button class="${a.more ? 'on' : ''}" onclick="setAuto('more', true)">Por lo que más uso</button></div>
    ${a.more ? '<p class="tiny muted" style="margin:0">Lo que más abres sube solo en Más (lo que tiene avisos sigue saliendo primero). La barra de abajo se queda como la armes aquí abajo.</p>' : ''}
    <label class="row" style="cursor:pointer;margin-top:6px"><span class="small">⚡ Accesos rápidos en Inicio<span class="tiny muted" style="display:block">Una tarjeta con 4 botones a lo que más usas de Más</span></span><input type="checkbox" ${quick ? 'checked' : ''} onchange="setQuick(this.checked)" aria-label="Accesos rápidos en Inicio"></label>
    <label class="row" style="cursor:pointer${quick ? '' : ';opacity:.5'}"><span class="small">🕐 Según la hora<span class="tiny muted" style="display:block">De mañana, de tarde y de noche, lo que sueles abrir a esa hora</span></span><input type="checkbox" ${a.hora ? 'checked' : ''} ${quick ? '' : 'disabled'} onchange="setAuto('hora', this.checked)" aria-label="Accesos rápidos según la hora"></label>
    <p class="tiny muted" style="margin:0">${usoReady() ? `Lo que más usas: ${top.map(id => esc(sectionName(id))).join(', ')}.` : `Todavía está aprendiendo (${n} de ${READY} veces que abres algo): mientras tanto se usa tu orden a mano.`}
      ${n ? ' <button class="link" onclick="usoForget()">Empezar de cero</button>' : ''}</p></div>`;
}
function setAuto(k, v) { savePrefs({ auto: { ...autoPrefs(), [k]: v } }); }
function setQuick(v) { toggleHomeCard('quick', v); if (v) toast('Listo: la verás en Inicio ⚡'); }
async function usoForget() {
  if (!(await ask('¿Olvidar lo que este teléfono aprendió de lo que usas? Vuelve a aprender desde hoy.', { ok: 'Olvidar' }))) return;
  usoForgetAll(); renderSettings(); toast('Listo, empieza de cero');
}
/* ---------- Notificaciones (push.js) ---------- */
function notifCard(prefs, p) {
  const n = prefs.notif || {}, mine = subsOf(uid()), theirs = p ? subsOf(p) : [];
  let state;
  if (!pushConfigured()) state = `<p class="small muted" style="margin:0">Falta conectar el servicio de avisos (ver docs/NOTIFICACIONES.md). Para configurarlo se necesitan los códigos de sus cuentas:</p>
      <p class="tiny" style="margin:0;word-break:break-all;user-select:all">${[uid(), p].filter(Boolean).join(',')}</p>`;
  else if (iosNeedsInstall()) state = `<p class="small muted" style="margin:0">En iPhone, primero instala Futari: en Safari toca <b>Compartir → Agregar a inicio</b> y ábrela desde ese ícono. Ahí podrás activarlas.</p>`;
  else if (!pushSupported()) state = `<p class="small muted" style="margin:0">Este navegador no permite notificaciones. En Android, abre Futari con Chrome.</p>`;
  else if (pushPermission() === 'denied') state = `<p class="small muted" style="margin:0">Las notificaciones están bloqueadas para Futari. Actívalas en los ajustes del teléfono (Notificaciones → Futari) y vuelve aquí.</p>`;
  else if (pushHere) state = `<p class="small" style="margin:0">✅ Activadas en este teléfono</p>
      <div class="grid2"><button class="btn ghost small" style="width:100%" onclick="testPush()">Probar</button><button class="btn ghost small" style="width:100%" onclick="disablePush()">Desactivar</button></div>`;
  else state = `<button class="btn" onclick="enablePush()">🔔 Activar en este teléfono</button>`;
  return `<div class="glass stack"><span class="label">${icon('bell')} Notificaciones</span>
    <p class="small muted" style="margin:0">Te avisan cuando ${esc(p ? nameOf(p) : 'tu pareja')} te manda algo, aunque tengas Futari cerrada.</p>
    ${state}
    ${p ? `<p class="tiny muted" style="margin:0">${theirs.length ? `${esc(nameOf(p))} las tiene activadas (${plural(theirs.length, 'teléfono', 'teléfonos')}).` : `${esc(nameOf(p))} todavía no las activa: a su teléfono no le llegarán avisos.`}${mine.length && !pushHere ? ` Tú las tienes en ${plural(mine.length, 'otro teléfono', 'otros teléfonos')}.` : ''}</p>` : ''}
    <span class="label" style="margin-top:6px">Qué avisos quieres recibir</span>
    ${NOTIF_TYPES.filter(([k]) => gateOn('notif:' + k)).map(([k, l]) => `<label class="check"><input type="checkbox" ${n[k] === false ? '' : 'checked'} onchange="setNotif('${k}', this.checked)"> ${l}</label>`).join('')}</div>`;
}
function setNotif(k, v) { savePrefs({ notif: { ...(profile(uid()).prefs?.notif || {}), [k]: v } }); }

/* ---------- Tu Inicio: apodos, contador y tarjetas (solo para quien lo configura) ---------- */
const savePrefs = patch => write(setDoc(ref('profiles', uid()), { prefs: patch }, { merge: true }));
function homePrefsCard(prefs, p) {
  const c = prefs.counter || {}, custom = c.from === 'custom', layout = homeLayout();
  return `<div class="glass stack"><span class="label">${icon('heart')} Tu Inicio</span>
    <p class="small muted" style="margin:0">Solo cambia lo que ves tú.</p>
    <span class="label" style="margin-top:4px">Apodos</span>
    <div><label class="f" for="nickMe">¿Cómo te saluda la app?</label><input id="nickMe" data-fresh maxlength="24" placeholder="${esc(myName() || 'Tu nombre')}" value="${esc(prefs.myNick || '')}"></div>
    ${p ? `<div><label class="f" for="nickPartner">¿Cómo aparece ${esc(S.settings.members?.[p]?.name || 'tu pareja')} en tu app?</label><input id="nickPartner" data-fresh maxlength="24" placeholder="Ej: Mi amor, Bebé, Gordo…" value="${esc(prefs.partnerNick || '')}"></div>` : ''}
    <button class="btn ghost small" onclick="saveNicks()">Guardar apodos</button>

    <span class="label" style="margin-top:8px">Contador</span>
    <div class="seg">${COUNTER_UNITS.map(([k, l]) => `<button class="${(c.unit || 'days') === k ? 'on' : ''}" onclick="setCounterUnit('${k}')">${l}</button>`).join('')}</div>
    <div><label class="f" for="cntFrom">Contar desde</label><select id="cntFrom" onchange="document.getElementById('cntCustom').hidden=this.value!=='custom'">
      <option value="start" ${!custom ? 'selected' : ''}>El día que empezaron${S.settings.start ? ` (${fmtShortYear(S.settings.start)})` : ''}</option>
      <option value="custom" ${custom ? 'selected' : ''}>Otra fecha</option></select></div>
    <div id="cntCustom" class="stack" style="gap:10px" ${custom ? '' : 'hidden'}>
      <div class="grid2"><div><label class="f" for="cntDate">Fecha</label><input type="date" id="cntDate" data-fresh value="${esc(c.date || '')}"></div>
        <div><label class="f" for="cntLabel">Texto</label><input id="cntLabel" data-fresh maxlength="40" placeholder="desde que nos conocimos" value="${esc(c.label || '')}"></div></div>
      <p class="tiny muted" style="margin:0">Se lee así: "120 días <i>desde que nos conocimos</i>".</p></div>
    <button class="btn ghost small" onclick="saveCounter()">Guardar contador</button>

    <span class="label" style="margin-top:8px">Tarjetas de Inicio</span>
    <p class="tiny muted" style="margin:0">Elige cuáles ves y en qué orden. Las que no tocan en 3 semanas se esconden solas en este teléfono; al final de Inicio aparece «Mostrar» para traerlas.</p>
    <ul class="list home-cards">${layout.map((x, i) => `<li><input type="checkbox" ${x.on ? 'checked' : ''} aria-label="Mostrar ${esc(cardName(x.id))}" onchange="toggleHomeCard('${x.id}', this.checked)">
      <span class="txt ${x.on ? '' : 'muted'}">${esc(cardName(x.id))}</span>
      <button class="del" aria-label="Subir" ${i === 0 ? 'disabled' : ''} onclick="moveHomeCard(${i},-1)">▲</button><button class="del" aria-label="Bajar" ${i === layout.length - 1 ? 'disabled' : ''} onclick="moveHomeCard(${i},1)">▼</button></li>`).join('')}</ul>
    <button class="link" onclick="resetHome()">Volver al orden original</button></div>`;
}
const cardName = id => HOME_CARDS.find(([k]) => k === id)?.[1] || id;
const fmtShortYear = d => parseDate(d).toLocaleDateString('es', { day: 'numeric', month: 'short', year: 'numeric' });
function saveNicks() { savePrefs({ myNick: $('nickMe').value.trim(), partnerNick: $('nickPartner')?.value.trim() || '' }); toast('Apodos guardados'); }
function setCounterUnit(u) { savePrefs({ counter: { ...(profile(uid()).prefs?.counter || {}), unit: u } }); }
function saveCounter() {
  const from = $('cntFrom').value, date = $('cntDate')?.value || '';
  if (from === 'custom' && !date) return toast('Elige la fecha');
  if (from === 'custom' && parseDate(date) > today()) return toast('La fecha no puede ser futura');
  savePrefs({ counter: { ...(profile(uid()).prefs?.counter || {}), from, date, label: $('cntLabel')?.value.trim() || '' } }); toast('Contador guardado');
}
function toggleHomeCard(id, on) {
  if (on) try { const u = JSON.parse(localStorage.getItem('futari-hc-use') || '{}'); u[id] = Date.now(); localStorage.setItem('futari-hc-use', JSON.stringify(u)); } catch {}
  savePrefs({ home: homeLayout().map(c => c.id === id ? { ...c, on } : c) }); }
function moveHomeCard(i, d) {
  const l = homeLayout(), j = i + d; if (j < 0 || j >= l.length) return;
  [l[i], l[j]] = [l[j], l[i]]; savePrefs({ home: l });
}
function resetHome() { savePrefs({ home: HOME_CARDS.map(([id]) => ({ id, on: !HOME_OFF.has(id) })) }); toast('Inicio como al principio'); }

function saveSettings() {
  const name = $('setName').value.trim(), start = $('setStart').value;
  if (!name || !start) return toast('Completa tu nombre y la fecha');
  if (parseDate(start) > today()) return toast('La fecha no puede ser futura');
  const joined = S.settings.members?.[uid()]?.joined || Date.now();
  write(setDoc(coupleRef, { start, currency: $('setCurrency').value, members: { [uid()]: { name, joined } } }, { merge: true }));
  toast('Guardado');
}
// Letra (oscura o blanca) que mejor se lee sobre un color, para los bloques del diseño «Mosaico» (--on1, --on2, --on3)
function inkOn(color) {
  const x = document.createElement('canvas').getContext('2d'); if (!x) return '#17151C';
  x.fillStyle = color; // el canvas pasa hsl(…) a #rrggbb
  const [r, g, b] = [1, 3, 5].map(i => { const v = parseInt(x.fillStyle.slice(i, i + 2), 16) / 255; return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; });
  const L = .2126 * r + .7152 * g + .0722 * b;
  return (L + .05) / .058 >= 1.05 / (L + .05) ? '#17151C' : '#FFFFFF';
}
// Aplica los colores de acento como variables CSS en <body>. Se guardan también en el teléfono para pintarlos
// antes de que cargue la app (ver el script al inicio de index.html).
export function applyAccent(a, custom) {
  if (!a) return;
  const c = a === 'custom' ? accentFromColor(custom) : ACCENTS.find(x => x[0] === a)?.slice(2);
  if (!c) return;
  document.body.dataset.accent = a;
  const vars = { '--g1': c[0], '--g2': c[1], '--g3': c[2], '--on-grad': c[3], '--on1': inkOn(c[0]), '--on2': inkOn(c[1]), '--on3': inkOn(c[2]) };
  for (const [k, v] of Object.entries(vars)) document.body.style.setProperty(k, v);
  try { localStorage.setItem('nosotros-accent', a); localStorage.setItem('futari-accent-vars', JSON.stringify(vars)); } catch {}
}
// Tema claro u oscuro; "auto" sigue al teléfono.
const darkMQ = matchMedia('(prefers-color-scheme: dark)');
// Tamaño de letra: agranda las pantallas con zoom de CSS (los juegos y el mapa se quedan igual, ver styles.css).
const TEXT_SIZES = [['n', 'Normal'], ['g', 'Grande'], ['xg', 'Más grande']], TZ = { n: 1, g: 1.1, xg: 1.2 };
export function applyTextSize(k) {
  k = TZ[k] ? k : (localStorage.getItem('futari-text') || 'n');
  document.documentElement.style.setProperty('--tz', TZ[k]);
  document.documentElement.dataset.ts = k;
  try { localStorage.setItem('futari-text', k); } catch {}
}
applyTextSize();
function setTextSize(k) { applyTextSize(k); write(setDoc(ref('profiles', uid()), { prefs: { textSize: k } }, { merge: true })); renderSettings(); }
export function applyTheme(th) {
  th = th || localStorage.getItem('nosotros-theme') || 'dark';
  const real = th === 'auto' ? (darkMQ.matches ? 'dark' : 'light') : th;
  document.body.dataset.theme = real;
  themeColor();
  try { localStorage.setItem('nosotros-theme', th); } catch {}
}
// Color de la barra de estado del teléfono según el tema
function themeColor() {
  const light = document.body.dataset.theme === 'light';
  const [claro, oscuro] = { 'album-scrap': ['#D9C2A0', '#231C17'], mosaico: ['#F3F2F6', '#121215'] }[document.body.dataset.skin] || ['#FBF6F8', '#140C1C'];
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', light ? claro : oscuro);
}

/* ---------- Diseño (1.35.0): «Scrapbook» o el de siempre, en toda la app y para los dos ----------
   prefs.skin = 'album-scrap' | 'clasico' (cada uno en su teléfono; el de siempre es el predeterminado). Salió de las pruebas
   de 1.27.0–1.30.0 (solo en Inicio y solo para el dueño); los valores viejos ('album', 'album-hilo', 'album-tira', 'noche',
   'arcilla', 'carta', 'sakura', 'cuaderno') cuentan como el de siempre. Se guarda también en el teléfono (futari-skin) para
   pintarlo antes de que cargue la app (index.html, que tiene su propia lista). Respeta el tema claro/oscuro de Apariencia.
   'mosaico' (1.80.0): solo lo tiene el dueño hasta que se lo dé a su pareja en Administración → Pruebas (features.mosaico). */
const mosaicoShared = () => !!S.settings.features?.mosaico?.on;
const canSkin = k => k !== 'mosaico' || isOwner() || mosaicoShared();
const SKINS = [['mosaico', 'Mosaico', '«Mosaico»: bloques grandes con tu color en Inicio, Más y Calendario, y listas limpias en Gastos, Momentos y Súper. Usa el color que elijas arriba y tiene modo claro y oscuro (Apariencia).'],
  ['album-scrap', 'Scrapbook', '«Scrapbook»: papel kraft, cada tarjeta con su cartulina de color y washi tape, títulos a mano y un color para cada uno (rosa y menta). Tiene modo claro y oscuro (Apariencia).'],
  ['clasico', 'El de siempre', 'El diseño de siempre de Futari.']];
const curSkin = () => { const k = profile(uid()).prefs?.skin; return SKINS.some(s => s[0] === k) && canSkin(k) ? k : 'clasico'; };
const SKIN_FONTS = { 'album-scrap': 'family=Fredoka:wght@400;500;600;700&family=Caveat:wght@600', mosaico: 'family=Bricolage+Grotesque:opsz,wght@12..96,400..800' };
function putSkin(k) {
  if (k && k !== 'clasico' && SKINS.some(s => s[0] === k)) {
    document.body.dataset.skin = k;
    // La letra de cada diseño solo se descarga cuando se usa
    if (!document.getElementById('font-' + k)) document.head.insertAdjacentHTML('beforeend', `<link id="font-${k}" rel="stylesheet" href="https://fonts.googleapis.com/css2?${SKIN_FONTS[k]}&display=swap">`);
  } else delete document.body.dataset.skin;
  themeColor();
  try { localStorage.setItem('futari-skin', k); } catch {}
}
export function applySkin() {
  if (!S.me) return;
  // Mientras no llega el doc de la pareja no se sabe si «Mosaico» está compartido: se deja el que ya estaba pintado
  if (!Object.keys(S.settings.members || {}).length && profile(uid()).prefs?.skin === 'mosaico') return;
  putSkin(curSkin());
}
function setSkin(k) {
  if (!canSkin(k)) return warn(`Diseño no disponible: ${k}`, 'settings: setSkin');
  write(setDoc(ref('profiles', uid()), { prefs: { skin: k } }, { merge: true }));
  putSkin(k); window.rerenderSettings(); window.admRender?.();
  if (k !== 'clasico') toast(`¡Listo! Toda la app en ${SKINS.find(s => s[0] === k)[1]} ✨`);
}
{ const k = localStorage.getItem('futari-skin'); if (SKINS.some(s => s[0] === k && k !== 'clasico')) putSkin(k); } // la letra, desde que abre
// Administración → Pruebas: ponerse un diseño, darle «Mosaico» a la pareja y ver cuál tiene cada uno
export function skinAdminCard() {
  if (!isOwner()) return '';
  const f = S.settings.features?.mosaico || {}, pn = esc(nameOf(partnerUid()) || 'tu pareja');
  const name = u => { const k = profile(u).prefs?.skin; return (k !== 'mosaico' || u === uid() || f.on) && SKINS.find(s => s[0] === k)?.[1] || 'El de siempre'; };
  return `<div class="glass stack"><span class="label">${icon('spark')} Diseño</span>
    <p class="small muted" style="margin:0">Tú: <b>${esc(name(uid()))}</b>${partnerUid() ? ` · ${esc(nameOf(partnerUid()))}: <b>${esc(name(partnerUid()))}</b>` : ''}. Cada uno lo elige en Ajustes → Tu estilo → Diseño.</p>
    <span class="small"><b>El tuyo</b></span>
    <div class="chips">${SKINS.map(([k, l]) => `<button class="chip ${curSkin() === k ? 'on' : ''}" aria-pressed="${curSkin() === k}" onclick="setSkin('${k}')">${l}</button>`).join('')}</div>
    <label class="row" style="cursor:pointer"><span>Que ${pn} también pueda elegir Mosaico</span><input type="checkbox" ${f.on ? 'checked' : ''} onchange="mosaicoShare(this.checked)" aria-label="Dar el diseño Mosaico a tu pareja"></label>
    <p class="tiny muted" style="margin:0">${f.on ? `${pn} lo ve entre sus diseños desde el ${esc(new Date(f.at).toLocaleDateString('es', { day: 'numeric', month: 'long' }))}.` : `🔒 Ahora solo tú ves Mosaico. Si se lo das, le aparece entre sus diseños, pero no se le cambia el que tiene.`}</p></div>`;
}
async function mosaicoShare(onv) {
  const pn = nameOf(partnerUid()) || 'tu pareja';
  if (!(await ask(onv ? `¿Darle el diseño Mosaico a ${pn}? Le aparece en Ajustes → Tu estilo para elegirlo. No le llega ningún aviso.` : `¿Quitarle Mosaico a ${pn}? Si lo tiene puesto, vuelve a «El de siempre».`, { ok: onv ? 'Dárselo' : 'Quitarlo' }))) return window.admRender?.();
  write(setDoc(coupleRef, { features: { mosaico: { on: !!onv, at: Date.now(), by: uid() } } }, { merge: true }));
  setTimeout(() => window.admRender?.(), 150);
}
darkMQ.addEventListener?.('change', () => { if ((localStorage.getItem('nosotros-theme') || 'dark') === 'auto') applyTheme('auto'); });
function setTheme(th) { applyTheme(th); write(setDoc(ref('profiles', uid()), { prefs: { theme: th } }, { merge: true })); }
// 🟢 Mostrar cuándo estoy activo (presence.js): prefs.hidePresence; al apagarlo se guarda { off: true } en presence/<uid>
function setPresence(show) { savePrefs({ hidePresence: !show }); setTimeout(presenceChanged, 400); toast(show ? '🟢 Tu pareja verá cuándo estás en Futari' : 'Listo: ninguno de los dos verá cuándo está el otro'); }
// Estilo navideño (season.js): se guarda en el perfil y se aplica al llegar el cambio (on('profiles'))
function setSeason(onNow) { write(setDoc(ref('profiles', uid()), { prefs: { season: onNow } }, { merge: true })); toast(onNow ? 'Estilo navideño encendido 🎄' : 'Estilo navideño apagado'); }
function setAccent(a) { applyAccent(a); write(setDoc(ref('profiles', uid()), { prefs: { accent: a } }, { merge: true })); }
// Mientras se mueve el selector se ve en vivo; al soltarlo se guarda.
function previewCustomAccent(hex) { applyAccent('custom', hex); }
function setCustomAccent(hex) { applyAccent('custom', hex); write(setDoc(ref('profiles', uid()), { prefs: { accent: 'custom', customAccent: hex } }, { merge: true })); }
async function pickBg(input) {
  const f = input.files[0]; input.value = ''; if (!f) return;
  try {
    const data = await compressImage(f, 1100);
    const batch = writeBatch(db);
    batch.set(ref('photos', `bg-${uid()}`), { data });
    batch.set(ref('profiles', uid()), { prefs: { bg: true } }, { merge: true });
    cachePhoto(`bg-${uid()}`, data);
    write(batch.commit()); toast('Foto de fondo lista');
    setTimeout(openBgAdjust, 600); // foto nueva: de una vez a acomodarla
  } catch (e) { photoError(e); }
}
/* ---------- Ajustar la foto del contador (1.50.0) ----------
   prefs.bgPos = { x, y (0–100, qué parte de la foto se ve), z (acercar, 1–3), o (intensidad, 0.2–1) }. La usa bgImg()
   (home.js) en la tarjeta del contador. Se mueve arrastrando la foto o con los controles. */
let bgAdj = null;
function counterPreview() {
  const n = S.settings.start ? Math.max(0, daysBetween(parseDate(S.settings.start), today())) : 0;
  return `<div class="h2-count"><div class="big grad-text">${n.toLocaleString('es')}</div><div class="small muted">días juntos</div></div>`;
}
function openBgAdjust() {
  if (!profile(uid()).prefs?.bg) return;
  const p = profile(uid()).prefs?.bgPos || {}; bgAdj = { x: p.x ?? 50, y: p.y ?? 50, z: p.z ?? 1, o: p.o ?? 0.5 };
  const sl = (k, l, min, max, step, v) => `<div><label class="f" for="bgA-${k}">${l}</label><input type="range" id="bgA-${k}" min="${min}" max="${max}" step="${step}" value="${v}" oninput="bgAdjSet('${k}', this.value)"></div>`;
  const lay = bgLayout();
  openSheet(`<div class="stack"><h2>✂️ Ajustar la foto</h2>
    <p class="small muted" style="margin:0">Arrastra la foto con el dedo para elegir qué parte se ve. Así queda en Inicio${lay !== 'fondo' ? ` (diseño ${esc(BG_LAYOUTS.find(l => l[0] === lay)[1])})` : ''}.</p>
    <div class="bg-prev">${heroPhotoHTML(lay, counterPreview(), '', { imgId: 'bgAdjImg', boxId: 'bgAdjBox' })}</div>
    ${sl('z', '🔍 Acercar', 1, 3, 0.05, bgAdj.z)}
    ${lay === 'fondo' ? sl('o', '☀️ Intensidad de la foto', 0.2, 1, 0.05, bgAdj.o) : ''}
    ${sl('x', '↔️ Izquierda / derecha', 0, 100, 1, bgAdj.x)}
    ${sl('y', '↕️ Arriba / abajo', 0, 100, 1, bgAdj.y)}
    <div class="grid2"><button class="btn ghost" onclick="bgAdjReset()">Volver al centro</button><button class="btn" onclick="bgAdjSave()">Guardar</button></div></div>`);
  loadPhotos($('sheetBody'));
  const box = $('bgAdjBox'); let drag = null;
  box.classList.add('bg-adj', 'noswipe');
  box.addEventListener('pointerdown', e => { drag = { x: e.clientX, y: e.clientY, bx: bgAdj.x, by: bgAdj.y }; box.setPointerCapture(e.pointerId); });
  box.addEventListener('pointermove', e => {
    if (!drag) return; const r = box.getBoundingClientRect(), k = 140 / bgAdj.z;
    bgAdj.x = Math.max(0, Math.min(100, drag.bx - (e.clientX - drag.x) / r.width * k));
    bgAdj.y = Math.max(0, Math.min(100, drag.by - (e.clientY - drag.y) / r.height * k));
    bgAdjPaint();
  });
  const up = () => { drag = null; }; box.addEventListener('pointerup', up); box.addEventListener('pointercancel', up);
}
function setBgLayout(k) {
  if (!BG_LAYOUTS.some(l => l[0] === k)) return;
  write(setDoc(ref('profiles', uid()), { prefs: { bgLayout: k } }, { merge: true }));
  toast(`Contador: ${BG_LAYOUTS.find(l => l[0] === k)[1]}`);
}
function bgAdjPaint() {
  const img = $('bgAdjImg'); if (!img || !bgAdj) return;
  Object.assign(img.style, bgImgStyle(bgAdj));
  if (bgLayout() !== 'fondo') img.style.opacity = '1';
  for (const k of ['x', 'y']) { const s = $('bgA-' + k); if (s) s.value = Math.round(bgAdj[k]); }
}
function bgAdjSet(k, v) { if (!bgAdj) return; bgAdj[k] = Number(v); bgAdjPaint(); }
function bgAdjReset() { bgAdj = { x: 50, y: 50, z: 1, o: 0.5 }; ['z', 'o'].forEach(k => { const s = $('bgA-' + k); if (s) s.value = bgAdj[k]; }); bgAdjPaint(); }
function bgAdjSave() {
  if (!bgAdj) return;
  const r = n => Math.round(n * 100) / 100;
  write(setDoc(ref('profiles', uid()), { prefs: { bgPos: { x: r(bgAdj.x), y: r(bgAdj.y), z: r(bgAdj.z), o: r(bgAdj.o) } } }, { merge: true }));
  closeSheet(); toast('Foto acomodada ✨');
}
async function pickAvatar(input) {
  const f = input.files[0]; input.value = ''; if (!f) return;
  try {
    const data = await compressImage(f, 400);
    const old = profile(uid()).avatar, id = `avatar-${uid()}-${Date.now()}`;
    const batch = writeBatch(db);
    batch.set(ref('photos', id), { data });
    if (old) batch.delete(ref('photos', old));
    batch.set(ref('profiles', uid()), { avatar: id }, { merge: true });
    cachePhoto(id, data);
    write(batch.commit()); toast('Foto de perfil lista');
  } catch (e) { photoError(e); }
}
function removeAvatar() {
  const old = profile(uid()).avatar; if (!old) return;
  const batch = writeBatch(db);
  batch.delete(ref('photos', old));
  batch.set(ref('profiles', uid()), { avatar: null }, { merge: true });
  write(batch.commit());
}
function removeBg() {
  const batch = writeBatch(db);
  batch.delete(ref('photos', `bg-${uid()}`));
  batch.set(ref('profiles', uid()), { prefs: { bg: false } }, { merge: true });
  forgetPhoto(`bg-${uid()}`); write(batch.commit());
}
function delIdea(id) { softDelete('ideas', id, 'la idea'); }
async function logout() { if (await ask('¿Cerrar sesión en este teléfono?')) { go('s-home'); await logHooks.logout?.(); signOut(auth); } }

/* ---------- Respaldo ---------- */
async function exportData(withPhotos) {
  const out = { version: 5, start: S.settings.start, currency: S.settings.currency, members: S.settings.members };
  for (const c of COLLECTIONS) out[c] = S.data[c];
  delete out.push; // suscripciones de avisos de cada teléfono: no sirven en otro y no deben salir de aquí
  if (withPhotos) {
    if (!navigator.onLine) return toast('Para bajar las fotos necesitas internet');
    toast('Juntando las fotos… puede tardar un poco');
    try { out.photos = (await getDocs(col('photos'))).docs.map(d => ({ id: d.id, ...d.data() })); }
    catch (e) { console.error(e); return toast('No se pudieron bajar las fotos'); }
  }
  write(setDoc(coupleRef, { lastBackup: Date.now() }, { merge: true }));
  out.cards = S.data.cards.filter(c => c.level !== 'ours'); // las de "Solo nosotros" no salen del teléfono
  for (const c of PRIVATE) out[c] = S.priv[c];
  const blob = new Blob([JSON.stringify(out, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `futari-respaldo-${dayKey(new Date())}${withPhotos ? '-con-fotos' : ''}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  toast(withPhotos ? `Respaldo descargado con ${out.photos.length} fotos ✓` : 'Respaldo descargado ✓');
}
// Convierte el formato de la primera versión (solo en el teléfono) al actual.
function fromV1(d) {
  return {
    start: d.start,
    members: d.name1 && !S.settings.members?.[uid()] ? { [uid()]: { name: d.name1, joined: Date.now() } } : null,
    ideas: (d.ideas || []).map(i => ({ ...i, by: uid() })),
    bucket: (d.bucket || []).map(b => ({ ...b, doneAt: b.doneAt || null, createdAt: b.createdAt || Date.now(), by: uid() })),
    notes: (d.notes || []).map(n => ({
      id: n.id, text: n.text, createdAt: n.createdAt || Date.now(), readAt: n.readAt || null,
      fromUid: n.from === 2 ? 'antes-pareja' : uid(), fromName: (n.from === 2 ? d.name2 : d.name1) || '',
    })),
  };
}
/* ---------- Respaldos automáticos (servicio de avisos v11 + KV «RESPALDOS», ver docs/NOTIFICACIONES.md) ----------
   Cada noche el servicio copia la base y las fotos nuevas. Aquí se ven los días guardados, se descargan (con o sin fotos)
   o se restauran (se juntan con lo actual, igual que «Restaurar desde un respaldo»). */
async function bkCall(body) {
  if (!PUSH?.url) throw new Error('no-worker');
  let r;
  try { r = await fetch(PUSH.url.replace(/\/$/, '') + '/respaldo', { method: 'POST', headers: { Authorization: 'Bearer ' + await auth.currentUser.getIdToken(), 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); }
  catch { throw new Error(navigator.onLine === false ? 'offline' : 'net'); }
  if (r.status === 404) throw new Error('old-worker');
  if (r.status === 501) throw new Error('no-kv');
  if (r.status === 401 || r.status === 403) throw new Error('auth');
  if (!r.ok) { let d = ''; try { d = (await r.json()).detail || ''; } catch {} const e = new Error('fail'); e.detail = d || 'código ' + r.status; throw e; }
  return body.action === 'get' ? r.blob() : r.json();
}
const BK_ERR = { 'no-worker': 'Falta configurar el servicio de avisos.', 'old-worker': 'Falta pegar la última versión del servicio de avisos (notificaciones/worker.js) en Cloudflare.',
  'no-kv': 'Falta conectar el espacio «RESPALDOS» en Cloudflare (Settings → Bindings → KV namespace).', offline: 'No hay internet en este momento.',
  net: 'El servicio no respondió (puede que se haya caído a medio camino). Revisa que en Cloudflare esté la versión 13 o más del servicio de avisos.',
  auth: 'El servicio no reconoció tu cuenta (revisa ALLOWED_UIDS en Cloudflare).', error: 'No se pudo hablar con el servicio. Revisa el internet.' };
const bkErr = e => e.message === 'fail' ? `El servicio falló: ${e.detail}` : BK_ERR[e.message] || BK_ERR.error;
async function autoBackups() {
  openSheet('<div class="stack"><h2>🌙 Respaldos automáticos</h2><p class="small muted" style="margin:0">Buscando…</p></div>');
  let d; try { d = await bkCall({ action: 'list' }); } catch (e) { return openSheet(`<div class="stack"><h2>🌙 Respaldos automáticos</h2><p class="small" style="margin:0">😕 ${esc(bkErr(e))}</p></div>`); }
  const fmt = m => new Date(m.at).toLocaleString('es', { weekday: 'long', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
  const n = m => Object.values(m.counts || {}).reduce((a, b) => a + b, 0);
  openSheet(`<div class="stack"><h2>🌙 Respaldos automáticos</h2>
    <button class="btn" id="bkNow" onclick="autoBackupNow()">💾 Respaldar ahora</button>
    <p class="small muted" style="margin:0">Cada noche, entre las 3 y las 6 a. m., se guarda una copia de todo. Quedan los últimos 7 días y un domingo de cada semana del último mes. Fotos guardadas: ${d.photos}${d.pendingPhotos ? ` (faltan ${d.pendingPhotos}, siguen las próximas noches)` : ''}.</p>
    ${d.days.length ? `<ul class="list">${d.days.map(m => `<li><div class="txt"><span class="main">${esc(fmt(m))}</span><span class="sub">${n(m)} cosas guardadas</span></div>
      <button class="btn ghost small" onclick="autoBackupGet('${m.day}', false)">Bajar</button><button class="btn ghost small" onclick="autoBackupGet('${m.day}', true)">+ fotos</button>
      <button class="btn small" onclick="autoBackupRestore('${m.day}')">Restaurar</button></li>`).join('')}</ul>`
      : '<p class="small" style="margin:0">Todavía no hay ninguno: el primero se hace esta noche 🌙</p>'}
    <p class="tiny muted" style="margin:0">«Restaurar» junta ese día con lo que tienen ahora (no borra nada): sirve para recuperar algo que se borró sin querer.</p></div>`);
}
// «Respaldar ahora»: el servicio hace un paso por pedido (una sección o unas fotos) y aquí se va mostrando el avance
async function autoBackupNow() {
  const btn = $('bkNow'); if (btn) btn.disabled = true;
  const say = t => { const b = $('bkNow'); if (b) b.textContent = t; };
  try {
    const s = await bkCall({ action: 'start' });
    if (!s.ok && !s.error) throw new Error('old-worker'); // el servicio todavía no conoce «Respaldar ahora»
    if (s.error === 'limit') { toast('Ya se respaldó 4 veces hoy: el próximo se hace solo esta noche 🌙'); if (btn) btn.disabled = false; return say('💾 Respaldar ahora'); }
    const wait = ms => new Promise(r => setTimeout(r, ms));
    for (let k = 0, fails = 0; k < 200; k++) {
      await wait(1200); // Cloudflare deja guardar lo mismo una vez por segundo: pasos con calma
      let r; try { r = await bkCall({ action: 'step' }); fails = 0; }
      catch (e) { if (++fails > 3 || ['old-worker', 'no-kv', 'auth', 'offline'].includes(e.message)) throw e; say('Reintentando…'); await wait(3000); k--; continue; }
      if (r.phase === 'data') say(`Respaldando… ${r.idx} de ${r.total}`);
      else if (r.phase === 'photos') say(`Guardando fotos nuevas…${r.left ? ` (faltan ${r.left})` : ''}`);
      else break;
    }
    toast('Respaldo listo ✓'); bkStatusCheck(true); autoBackups();
  } catch (e) { toast(bkErr(e)); if (btn) btn.disabled = false; say('💾 Respaldar ahora'); }
}
// Tarjeta de respaldos: solo la ve el dueño (isOwner de gifts.js: su uid en TESTERS; en el emulador, la primera cuenta)
function backupCard() {
  return `<div class="glass stack"><span class="label">💾 Respaldo <span class="tiny muted">· solo tú lo ves</span></span>
      <p class="small muted" style="margin:0">Todo está en Firebase. Aquí puedes bajar una copia a este teléfono: <b>Descargar</b> = toda la base sin fotos (liviano); <b>Descargar con fotos</b> = la copia completa. Guárdala en Drive o iCloud. ${S.settings.lastBackup ? `Último respaldo: ${new Date(S.settings.lastBackup).toLocaleDateString('es', { day: 'numeric', month: 'long', year: 'numeric' })}.` : 'Aún no han descargado ninguno.'}</p>
      <div class="grid2"><button class="btn ghost small" style="width:100%" onclick="exportData()">Descargar</button>
        <button class="btn ghost small" style="width:100%" onclick="exportData(true)">Descargar con fotos</button></div>
      <label class="btn ghost small" style="width:100%">Restaurar desde un respaldo<input type="file" accept="application/json,.json" hidden onchange="importData(this)"></label>
      <button class="btn ghost small" style="width:100%" onclick="autoBackups()">🌙 Respaldos automáticos de cada noche</button>
      <p class="small" id="bkStatus" style="margin:0">${bkStatusHTML()}</p>
      <button class="btn ghost small" style="width:100%" onclick="backupHelp()">🆘 ¿Se borró algo? Qué hacer</button></div>`;
}
// Estado del respaldo automático (se pregunta al servicio como mucho cada 15 minutos; se recuerda en el teléfono)
let bkStatus = (() => { try { return JSON.parse(localStorage.getItem('futari-bk-status')) || null; } catch { return null; } })(), bkAsked = 0;
function bkStatusHTML() {
  if (!bkStatus) return '<span class="muted">🌙 Revisando el respaldo automático…</span>';
  if (bkStatus.err) return `<span class="muted">🌙 Respaldo automático: ${esc(BK_ERR[bkStatus.err] || 'no se pudo revisar ahora')}</span>`;
  if (!bkStatus.at) return '<span class="muted">🌙 Todavía no hay respaldos automáticos: el primero se hace esta noche.</span>';
  const days = Math.floor((Date.now() - bkStatus.at) / 864e5), when = new Date(bkStatus.at).toLocaleString('es', { weekday: 'long', hour: 'numeric', minute: '2-digit' });
  return days >= 2 ? `⚠️ <b>No hay respaldo automático desde hace ${days} días.</b> Descarguen uno a mano («Descargar con fotos») y revisen el servicio en Cloudflare (ver «¿Se borró algo?»).`
    : `🌙 Último respaldo automático: ${esc(when)} ✓`;
}
async function bkStatusCheck(force) {
  if (!PUSH?.url || (!force && Date.now() - bkAsked < 15 * 60e3)) return;
  bkAsked = Date.now();
  try { const d = await bkCall({ action: 'list' }); bkStatus = { at: d.days?.[0]?.at || 0, n: d.days?.length || 0 }; }
  catch (e) { bkStatus = { err: e.message }; }
  try { localStorage.setItem('futari-bk-status', JSON.stringify(bkStatus)); } catch {}
  const el = $('bkStatus'); if (el) el.innerHTML = bkStatusHTML();
}
// Guía para cuando algo se borra (la misma de docs/RESPALDO.md, en palabras sencillas)
function backupHelp() {
  openSheet(`<div class="stack"><h2>🆘 ¿Se borró algo?</h2>
    <p class="small" style="margin:0"><b>1. Si fue hace unos segundos:</b> toca «Deshacer» en la barrita de abajo. Vuelve igual que estaba.</p>
    <p class="small" style="margin:0"><b>2. Si fue hoy o en los últimos días:</b> Ajustes → Respaldo → «🌙 Respaldos automáticos» → en el día de <u>antes</u> de que se borrara, toca <b>Restaurar</b>. Se junta con lo que tienen ahora: no se pierde lo nuevo y vuelve lo borrado (con sus fotos).</p>
    <p class="small" style="margin:0"><b>3. Si no hay respaldos automáticos</b> (o el servicio de Cloudflare falla): usen un archivo que hayan descargado con «Descargar con fotos» → «Restaurar desde un respaldo». Por eso conviene bajar uno de vez en cuando y guardarlo en Drive o iCloud.</p>
    <p class="small" style="margin:0"><b>4. Si alguien borró todo desde Firebase</b> o la app no carga los datos: primero entren a la app (si no deja, revisen Firebase → Authentication y las reglas de Firestore). Después restauren el respaldo más reciente (paso 2 o 3).</p>
    <p class="small" style="margin:0"><b>Para que siempre haya respaldo:</b> si aquí sale ⚠️ «No hay respaldo automático desde hace X días», en Cloudflare revisen que el servicio <code>futari-push</code> tenga el Cron (cada minuto), el KV <code>RESPALDOS</code> conectado y la versión 12 o más nueva. Mientras tanto, «💾 Respaldar ahora» o «Descargar con fotos».</p>
    <p class="tiny muted" style="margin:0">«Restaurar» nunca borra: solo vuelve a poner lo que tenía el respaldo. Si algo se había editado, queda como estaba en el respaldo.</p>
    <button class="btn" onclick="closeSheet()">Entendido</button></div>`);
}
async function autoBackupGet(day, photos) {
  toast(photos ? 'Bajando el respaldo con fotos… puede tardar' : 'Bajando el respaldo…');
  try {
    const blob = await bkCall({ action: 'get', day, photos }), a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = `futari-respaldo-${day}${photos ? '-con-fotos' : ''}.json`; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000); toast('Respaldo descargado ✓');
  } catch (e) { toast(bkErr(e)); }
}
async function autoBackupRestore(day) {
  if (!(await ask(`¿Restaurar el respaldo del ${day}? Se junta con lo que tienen ahora (no se borra nada) y se recuperan también las fotos que falten.`, { ok: 'Restaurar' }))) return;
  toast('Restaurando…');
  try { const d = JSON.parse(await (await bkCall({ action: 'get', day, photos: true })).text()); await uploadData(d); toast('Respaldo restaurado ✓'); closeSheet(); }
  catch (e) { console.error(e); toast(BK_ERR[e.message] || 'No se pudo restaurar'); }
}

// Sube un respaldo. Usa los mismos IDs, así que subir el mismo respaldo dos veces no duplica nada.
export async function uploadData(raw) {
  const d = raw.version ? raw : fromV1(raw);
  const ops = [], patch = {};
  if (d.start && !S.settings.start) patch.start = d.start;
  if (d.currency) patch.currency = d.currency;
  if (d.members) patch.members = d.members;
  if (Object.keys(patch).length) ops.push(b => b.set(coupleRef, patch, { merge: true }));
  for (const c of COLLECTIONS) for (const item of d[c] || []) {
    if (!item?.id) continue;
    const { id, ...rest } = item; ops.push(b => b.set(ref(c, id), rest));
  }
  for (const c of PRIVATE) for (const item of d[c] || []) {
    if (!item?.id) continue;
    const { id, ...rest } = item; ops.push(b => b.set(privRef(c, id), rest));
  }
  // Las fotos pesan: van en lotes chicos para no pasar el límite de 10 MB por escritura.
  const photoOps = (d.photos || []).filter(x => x?.id && x.data).map(({ id, ...rest }) => b => b.set(ref('photos', id), rest));
  for (let i = 0; i < photoOps.length; i += 8) {
    const batch = writeBatch(db);
    photoOps.slice(i, i + 8).forEach(op => op(batch));
    await batch.commit();
  }
  // Los días viejos (ánimos, preguntas…) se guardan en el teléfono: se vuelven a bajar para incluir lo restaurado.
  try { Object.keys(localStorage).filter(k => k.startsWith('futari-old-')).forEach(k => localStorage.removeItem(k)); } catch {}
  for (let i = 0; i < ops.length; i += 400) {
    const batch = writeBatch(db);
    ops.slice(i, i + 400).forEach(op => op(batch));
    await batch.commit();
  }
}
function importData(input) {
  const f = input.files[0]; if (!f) return;
  f.text().then(async txt => {
    const d = JSON.parse(txt);
    if (typeof d !== 'object' || !Array.isArray(d.bucket)) throw 0;
    const n = c => (d[c] || []).length, parts = [['expenses', 'gasto', 'gastos'], ['moments', 'momento', 'momentos'], ['photos', 'foto', 'fotos'], ['places', 'restaurante', 'restaurantes'], ['recipes', 'receta', 'recetas'],
      ['trips', 'viaje', 'viajes'], ['shows', 'peli o serie', 'pelis y series'], ['notes', 'nota', 'notas'], ['bucket', 'cosa de la bucket list', 'cosas de la bucket list'], ['events', 'plan', 'planes']].filter(([c]) => n(c)).map(([c, a, b]) => plural(n(c), a, b));
    const when = f.name.match(/\d{4}-\d{2}-\d{2}/)?.[0];
    if (!await ask(`Respaldo${when ? ' del ' + when : ''}: ${parts.join(', ') || 'sin datos'}${parts.length ? ' y más' : ''}. Se juntan con lo que ya tienen (no se borra nada y lo repetido no se duplica). ¿Restaurar?`, { ok: 'Restaurar', cancel: 'Cancelar' })) return;
    toast('Restaurando…');
    return uploadData(d).then(() => toast('Respaldo restaurado ✓'));
  }).catch(() => toast('Ese archivo no es un respaldo válido'));
  input.value = '';
}

on('groceries expenses trips places bucket quiz shows events pins songs menu notes moments thinks answers daily cravings lists coupons snaps profiles reminders arrows bus fruta advent guess vacations diary sorpresa liga mejengas car', () => renderMore());
on('ideas profiles push', () => { if ($('s-settings').classList.contains('active')) renderSettings(); });
onShow('s-settings', () => { sec = nextSec; nextSec = ''; renderSettings(); });
window.rerenderSettings = () => { if ($('s-settings').classList.contains('active')) renderSettings(); };
onShow('s-more', () => { moreQ = ''; renderMore(); });
expose({ moreFind, moreGroup, moreSearchAll, setPresence, openBgAdjust, setBgLayout, bgAdjSet, bgAdjReset, bgAdjSave, openSettings, setSec, setAuto, setQuick, usoForget, setSkin, mosaicoShare, backupHelp, autoBackupNow, autoBackups, autoBackupGet, autoBackupRestore, setTextSize, openMenuPrefs, enablePush, disablePush, testPush, setNotif, previewCustomAccent, setCustomAccent, saveNicks, setCounterUnit, saveCounter, toggleHomeCard, moveHomeCard, resetHome, saveSettings, setTheme, setSeason, setAccent, pickAvatar, removeAvatar, pickBg, removeBg, delIdea, logout, exportData, importData });
