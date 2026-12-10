// Regalitos del adviento (desde 1.17.0; 1.21.0 con mucho más): cada uno le da a su pareja un regalito físico por día del
// 1 al 24 de diciembre. Pestaña «🎁 Regalitos» de la pantalla de adviento (advent.js).
// - Mi lista es PRIVADA: private/<uid>/regalitos/r-<año>-<dd>
//     = { year, day, text, emoji, price, store, status: idea|comprado|envuelto|escondido, cat, link, spot, pic?, at }
//   spot = dónde lo escondí (nota para mí), pic = foto pequeña del producto (data URL, solo mía).
//   private/<uid>/regalitos/cfg-<año> = { year, budget } (presupuesto total de mis 24).
// - Lo que ve la pareja va en la colección compartida "advent": g-<año>-<uid de quien regala>-<dd>
//     = { year, day, by, to, hint, teaser?, special?, at, guess?, guessAt?, guessOk?, found?: { at, ms }, moment?,
//         react?, thanks?, reactAt?, reactSeen?, fav? }
//   hint = pista del escondite (se ve al abrir la casilla); teaser = pista de la noche anterior (desde las 18:00 del día
//   antes); special = día especial (casilla dorada, rango aparte); guess = lo que la pareja cree que es (quien regala
//   marca guessOk); found = cuándo lo encontró y cuánto tardó desde que abrió la casilla; moment = la foto (va a Momentos).
// - Rangos de los dos: couples/nosotros.adv.range = { min, max } (por defecto ₡1.000 – ₡2.000) y adv.special (₡3.000 – ₡6.000).
// Avisos al teléfono del Worker (v19): 9:00 si el de mañana no está comprado, 19:00 la pista de la noche anterior a quien
// recibe, 21:00 si el de mañana no está envuelto o escondido. Ver docs/ADVIENTO.md.
import { setDoc, updateDoc, deleteDoc, deleteField, writeBatch } from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-firestore.js';
import { $, S, db, esc, expose, toast, openSheet, closeSheet, write, ref, newRef, privRef, coupleRef, uid, partnerUid, partnerName,
         nameOf, celebrate, cachePhoto, compressImage, makeThumb, photoError, thumbId, loadPhotos, plural, ask, profile, EMU } from './core.js';
import { YEAR, now, inDec, pad, wdShort, dayLong, openedAt, canOpen, DAYS, adventSeason } from './advent.js';
import { notify, meForPartner } from './push.js';
import { LIKE_FIELDS } from './data.js';

/* ---------- Datos ---------- */
const crc = n => '₡' + String(Math.round(Number(n) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
export const range = () => { const r = S.settings.adv?.range || {}; return { min: Number(r.min ?? 1000), max: Number(r.max ?? 2000) }; };
const specialRange = () => { const r = S.settings.adv?.special || {}; return { min: Number(r.min ?? 3000), max: Number(r.max ?? 6000) }; };
const myId = d => `r-${YEAR()}-${pad(d)}`;
const mine = d => (S.priv.regalitos || []).find(x => x.id === myId(d)) || null;
const myCfg = () => (S.priv.regalitos || []).find(x => x.id === `cfg-${YEAR()}`) || {};
const myList = () => DAYS.map(d => ({ d, g: mine(d) }));
const gId = (by, d) => `g-${YEAR()}-${by}-${pad(d)}`;
const gDoc = (by, d) => by ? (S.data.advent || []).find(x => x.id === gId(by, d)) || null : null;
const mySh = d => gDoc(uid(), d);
// El regalito que me da mi pareja el día d (solo lo que se comparte)
export const regalitoFrom = d => gDoc(partnerUid(), d);
const ST = [['idea', '💡', 'Idea'], ['comprado', '🛒', 'Comprado'], ['envuelto', '🎀', 'Envuelto'], ['escondido', '📍', 'Escondido']];
const CATS = [['comida', '🍫', 'Comida'], ['detalle', '🎁', 'Detalle'], ['hecho', '✍️', 'Hecho a mano'], ['experiencia', '🎟️', 'Experiencia']];
// El estado del regalito NO depende de la casilla del calendario (que la pareja abra la casilla para ver el reto o la
// pista no quiere decir que ya tenga el regalito): solo cambia cuando ella toca «¡Lo encontré!» o sube la foto, o
// cuando quien regala marca «🎉 Ya lo encontró» o «🤝 Se lo di en la mano». Una reacción o un «gracias» NO cuentan
// (1.22.1): con la versión vieja se podían escribir apenas se abría la casilla, antes de tener el regalito.
const foundIn = s => !!(s?.found || s?.moment);
const isFound = d => foundIn(mySh(d));
const isDone = d => isFound(d) || mine(d)?.status === 'entregado';
const sawHint = d => !!openedAt(partnerUid(), d) && !isDone(d);
// Días juntos (1.22.0): el regalito del día d se da el día t junto con el de ese día (joinTo en el doc compartido).
const joinedTo = d => Number(mySh(d)?.joinTo) || 0;
const joinsInto = t => DAYS.filter(d => joinedTo(d) === t);
const fromJoins = t => DAYS.filter(d => Number(regalitoFrom(d)?.joinTo) === t);
const stOf = (d, g) => isFound(d) ? 'encontrado' : g?.status === 'entregado' ? 'entregado' : joinedTo(d) ? 'junto' : g?.status || 'idea';
const ST_LABEL = { idea: '💡 Idea', comprado: '🛒 Comprado', envuelto: '🎀 Envuelto', escondido: '📍 Escondido', entregado: '🤝 Entregado', encontrado: '🎉 Lo encontró', junto: '🔗 Junto' };
const ST_ICON = { idea: '💡', comprado: '🛒', envuelto: '🎀', escondido: '📍', entregado: '🤝', encontrado: '🎉', junto: '🔗' };
const rangeFor = d => mySh(d)?.special ? specialRange() : range();
const outOfRange = (p, r = range()) => p && (p < r.min || p > r.max);
// Hora actual (now() de advent.js es solo el día). En el emulador, ?advHora=19 simula la hora.
const fakeHour = EMU ? new URLSearchParams(location.search).get('advHora') : null;
const hourNow = () => fakeHour != null && fakeHour !== '' ? Number(fakeHour) : new Date().getHours();
const mins = ms => ms < 60000 ? `${Math.max(1, Math.round(ms / 1000))} s` : `${Math.round(ms / 60000)} min`;

// Ideas que suelen caber en ₡1.000 – ₡2.000: [emoji, idea, precio aproximado]
export const IDEAS = [
  ['🍫', 'Su chocolate favorito', 1200], ['🧦', 'Medias navideñas', 1800], ['🕯️', 'Una vela aromática pequeña', 2000], ['🌵', 'Una suculenta en maceta', 1800],
  ['☕', 'Un café para llevar de su lugar favorito', 1800], ['🍪', 'Galletas navideñas', 1500], ['🍭', 'Una bolsita de confites', 1000], ['🧴', 'Una crema de manos pequeña', 1900],
  ['💋', 'Un bálsamo de labios', 1500], ['✨', 'Una hoja de stickers bonitos', 1000], ['🔑', 'Un llavero', 1500], ['📝', 'Una libreta pequeña', 1500],
  ['🖊️', 'Un lapicero bonito', 1200], ['🧖', 'Una mascarilla facial', 1200], ['🍿', 'Palomitas para ver una peli juntos', 1200], ['🥤', 'Su bebida favorita', 1000],
  ['🍦', 'Un vale por un helado hoy', 1500], ['🍬', 'Gomitas', 1000], ['🥜', 'Maní garapiñado', 1000], ['🍞', 'Un pan dulce pequeño', 1800],
  ['🧁', 'Un cupcake', 1800], ['🎀', 'Un accesorio para el pelo', 1500], ['🖼️', 'Una foto de los dos impresa', 1000], ['💌', 'Una carta a mano con un dulce', 1000],
  ['🃏', 'Un juego de cartas', 2000], ['🌱', 'Semillas para sembrar juntos', 1000], ['🌹', 'Una flor', 1500], ['🫖', 'Un té especial', 1500],
  ['🛁', 'Sales de baño', 1500], ['🧼', 'Un jabón artesanal', 1500], ['🎄', 'Un adorno navideño', 1500], ['🦌', 'Una diadema de reno', 1800],
  ['🎅', 'Un gorro navideño', 2000], ['☕', 'Chocolate caliente en sobres', 1200], ['🥨', 'Snacks salados', 1000], ['🍓', 'Fresas con chocolate', 2000],
  ['🧲', 'Un imán para la refri', 1200], ['🧸', 'Un peluche pequeñito', 2000], ['💅', 'Un esmalte de uñas', 1800], ['🌶️', 'Una salsa picante para probar', 1500],
  ['🥥', 'Una pipa fría', 1000], ['🍍', 'Su fruta favorita', 1000], ['🎟️', 'Un vale hecho por ti con un dulce', 1000], ['🍯', 'Miel en frasco pequeño', 2000],
  ['🧃', 'Un jugo natural', 1200], ['🪥', 'Un cepillo de dientes navideño', 1200], ['🎧', 'Un estuche para audífonos', 2000], ['🧤', 'Calcetines graciosos', 1500],
  ['📌', 'Pinzas para colgar fotos', 1200], ['🍰', 'Un pedazo de queque navideño', 1800], ['🧩', 'Un rompecabezas pequeño', 2000], ['🫧', 'Burbujas para jugar', 1000],
];
const fitIdeas = r => { const f = IDEAS.filter(i => i[2] >= r.min && i[2] <= r.max); return f.length ? f : IDEAS; };
const usedTexts = () => new Set((S.priv.regalitos || []).filter(x => x.year === YEAR() && x.text).map(x => x.text));

/* ---------- Pestaña «🎁 Regalitos» ---------- */
let part = 'list';
function rgPart(p) { part = p; window.advView?.('gifts'); }
export function giftsHTML() {
  const pn = esc(partnerName()), L = myList(), withGift = L.filter(x => x.g?.text);
  const bought = withGift.filter(x => (x.g.status || 'idea') !== 'idea' || isDone(x.d)).length;
  const ready = withGift.filter(x => ['envuelto', 'escondido', 'entregado'].includes(x.g.status) || isDone(x.d)).length;
  const spent = withGift.reduce((s, x) => s + (Number(x.g.price) || 0), 0), priced = withGift.filter(x => Number(x.g.price) > 0).length;
  const budget = Number(myCfg().budget) || 0;
  const { min, max } = range(), sp = specialRange(), end = inDec() && now().getDate() >= 24;
  const parts = [['list', '📋 Los 24'], ['shop', '🛒 Por comprar'], ...(inDec() ? [['got', end ? '🎄 Resumen' : '🎁 Recibidos'], ['album', '🖼️ Álbum']] : [])];
  if (!parts.some(p => p[0] === part)) part = 'list';
  return `<div class="glass stack"><span class="label">🎁 Tus regalitos para ${pn}</span>
      <span class="small"><b>${withGift.length}</b> de 24 con regalito · ${plural(bought, 'comprado', 'comprados')} · ${plural(ready, 'listo', 'listos')} (envuelto o escondido)</span>
      <div class="progress"><i style="width:${Math.round(bought / 24 * 100)}%"></i></div>
      ${budget ? `<div class="row"><span class="small">Planeado <b class="${spent > budget ? 'vac-neg' : ''}">${crc(spent)}</b> de ${crc(budget)}</span><button class="link" onclick="rgBudget()">Cambiar</button></div>
        <div class="progress"><i style="width:${Math.min(100, Math.round(spent / budget * 100))}%;${spent > budget ? 'background:#E63946' : ''}"></i></div>`
      : `<div class="row"><span class="small">Planeado <b>${crc(spent)}</b>${priced ? ` · promedio ${crc(spent / priced)}` : ''}</span><button class="link" onclick="rgBudget()">Poner presupuesto</button></div>`}
      <div class="row"><span class="small muted">Rango: ${crc(min)} – ${crc(max)} · ⭐ especial: ${crc(sp.min)} – ${crc(sp.max)}</span><button class="link" onclick="rgRange()">Cambiar</button></div>
      <p class="tiny muted" style="margin:0">🔒 Esta lista solo la ves tú. ${pn} solo ve las pistas y el 🎀 en su casilla.</p></div>
    <div class="chips scroll">${parts.map(([k, l]) => `<button class="chip ${part === k ? 'on' : ''}" onclick="rgPart('${k}')">${l}</button>`).join('')}</div>
    ${part === 'list' ? pendingHTML() : ''}
    ${part === 'shop' ? shopHTML() : part === 'got' ? gotHTML(end) : part === 'album' ? albumHTML() : gridHTML() + listHTML()}`;
}
// Atrasados sin dar: juntarlos con el de hoy en un toque
function pendingHTML() {
  const P = pendingDays(); if (!P.length) return '';
  const td = todayDay();
  return `<div class="glass stack rg-ask" style="gap:8px"><span class="label">⏳ ${P.length === 1 ? 'Te quedó 1 regalito sin dar' : `Te quedaron ${P.length} regalitos sin dar`}</span>
    <div class="chips scroll">${P.map(d => `<button class="chip" onclick="rgEdit(${d})">${esc(mine(d).emoji || '🎁')} ${dayShort(d)}</button>`).join('')}</div>
    <button class="btn small" onclick="rgBundleGo()">🔗 ${canTarget(td) ? 'Dárselos hoy con el de hoy' : 'Elegir cuándo dárselos'}</button>
    <p class="tiny muted" style="margin:0">Si alguno ya se lo diste, márcalo con 🤝 en la hoja que se abre.</p></div>`;
}
function dayChip(d) { return `<span class="rg-day"><b>${d}</b><small>${wdShort(d)}</small></span>`; }
// Los 24 de un vistazo
function gridHTML() {
  const td = inDec() ? now().getDate() : 0;
  return `<div class="glass stack"><div class="rg-grid">${DAYS.map(d => { const g = mine(d), st = g?.text ? stOf(d, g) : '', sp = mySh(d)?.special;
    return `<button class="rg-cell ${st || 'none'} ${sp ? 'special' : ''} ${d === td ? 'today' : ''} ${d < td && !st ? 'late' : ''}" onclick="rgEdit(${d})" aria-label="Día ${d}${st ? ', ' + ST_LABEL[st] : ', sin regalito'}">
      <b>${d}</b><small>${wdShort(d)}</small><span>${st ? ST_ICON[st] : '＋'}</span>${sp ? '<i>⭐</i>' : ''}</button>`; }).join('')}</div>
    <p class="tiny muted" style="margin:0">💡 idea · 🛒 comprado · 🎀 envuelto · 📍 escondido · 🔗 junto con otro día · 🤝 entregado · 🎉 lo encontró · ⭐ día especial</p></div>`;
}
function listHTML() {
  return `<div class="glass">${myList().map(({ d, g }) => {
    const st = stOf(d, g), p = Number(g?.price) || 0, sh = mySh(d), c = CATS.find(x => x[0] === g?.cat);
    return `<button class="result-row" onclick="rgEdit(${d})">${dayChip(d)}
      <span class="grow">${g?.text ? `<b>${esc(g.emoji || '🎁')} ${esc(g.text)}</b>${sh?.special ? ' ⭐' : ''}` : '<span class="muted">Sin regalito · toca para elegir</span>'}
        ${g?.text ? `<span class="tiny muted" style="display:block">${p ? `<span class="${outOfRange(p, rangeFor(d)) ? 'vac-neg' : ''}">${crc(p)}</span>` : 'Sin precio'}${g.store ? ' · ' + esc(g.store) : ''}${c ? ' · ' + c[1] : ''}${g.spot ? ` · 📍 ${esc(g.spot)}` : ''}${sh?.guess && sh.guessOk == null ? ' · 🔮 adivinó algo' : ''}${sawHint(d) ? ' · 👀 vio la pista' : ''}${joinedTo(d) ? ` · 🔗 se lo das el ${joinedTo(d)}` : ''}${joinsInto(d).length ? ` · 🔗 + el del ${joinsInto(d).join(', ')}` : ''}</span>` : ''}</span>
      ${g?.text ? `<span class="rg-st ${st}">${ST_LABEL[st]}</span>` : ''}</button>`;
  }).join('')}</div>`;
}
// Lista de compras: lo que falta comprar, por tienda
function shopHTML() {
  const todo = myList().filter(x => x.g?.text && (x.g.status || 'idea') === 'idea' && !isDone(x.d));
  if (!todo.length) return `<p class="empty">${myList().some(x => x.g?.text) ? 'Nada por comprar 🎉' : 'Primero elige los regalitos en «Los 24».'}</p>`;
  const by = {}; for (const x of todo) (by[x.g.store?.trim() || 'Sin tienda'] ||= []).push(x);
  return Object.entries(by).sort((a, b) => (a[0] === 'Sin tienda') - (b[0] === 'Sin tienda') || b[1].length - a[1].length).map(([store, xs]) => `<div class="glass">
    <div class="row"><span class="label">🏪 ${esc(store)}</span><span class="small muted">${plural(xs.length, 'cosa', 'cosas')} · ${crc(xs.reduce((s, x) => s + (Number(x.g.price) || 0), 0))}</span></div>
    ${xs.map(({ d, g }) => `<div class="result-row" style="cursor:default">${dayChip(d)}<span class="grow">${esc(g.emoji || '🎁')} ${esc(g.text)}${g.price ? `<span class="tiny muted" style="display:block">${crc(g.price)}</span>` : ''}${g.link ? `<a class="tiny" href="${esc(g.link)}" target="_blank" rel="noopener" onclick="event.stopPropagation()">🔗 Ver en la tienda</a>` : ''}</span>
      <button class="btn small" onclick="rgBought(${d})">🛒 Comprado</button></div>`).join('')}</div>`).join('');
}
// Lo que me regalaron (y, desde el 24, el resumen de los dos)
function gotHTML(end) {
  const p = partnerUid(), pn = esc(partnerName());
  const got = DAYS.filter(d => openedAt(uid(), d) && gDoc(p, d));
  const rows = got.map(d => { const g = gDoc(p, d), jt = Number(g.joinTo) || 0;
    // Juntado con otro día y todavía sin encontrar: no se ha recibido (1.26.4)
    if (jt && !foundIn(g)) return `<div class="result-row" style="cursor:default;opacity:.75">${dayChip(d)}
      <span class="grow">🔗 Te lo da el ${esc(dayLong(jt))}<span class="tiny muted" style="display:block">Junto con el de ese día</span></span></div>`;
    return `<div class="result-row" style="cursor:default">${dayChip(d)}
      <span class="grow">${g.hint ? `📍 ${esc(g.hint)}` : '🎁 Regalito'}${!foundIn(g) ? `<span class="tiny muted" style="display:block">⏳ Todavía no lo encuentras</span>` : ''}${g.found ? `<span class="tiny muted" style="display:block">🎉 Lo encontraste en ${mins(g.found.ms || 0)}${g.guess ? ` · 🔮 «${esc(g.guess)}» ${g.guessOk === true ? '✅' : g.guessOk === false ? '❌' : '⏳'}` : ''}</span>` : ''}${g.thanks ? `<span class="tiny muted" style="display:block">«${esc(g.thanks)}»</span>` : ''}</span>
      ${g.moment ? `<img class="rg-thumb" data-photo="${thumbId(g.moment)}" alt="" onclick="viewPhoto(this)">` : ''}${g.react ? `<span style="font-size:22px">${esc(g.react)}</span>` : ''}${g.fav ? '⭐' : ''}</div>`; }).join('');
  return (end ? summaryHTML(got) : '') + `<div class="glass"><span class="label">🎁 Lo que te regaló ${pn}</span>${rows || '<p class="small muted" style="margin:6px 0 0">Todavía no has abierto casillas con regalito.</p>'}</div>`;
}
function summaryHTML(got) {
  const p = partnerUid(), pn = esc(partnerName());
  const L = myList().filter(x => x.g?.text), spent = L.reduce((s, x) => s + (Number(x.g.price) || 0), 0);
  const given = DAYS.map(d => ({ d, g: gDoc(uid(), d), m: mine(d) })).filter(x => x.g);
  const theirFav = given.find(x => x.g.fav), myFav = got.find(d => gDoc(p, d).fav);
  // Adivinanzas
  const theyGuessed = given.filter(x => x.g.guess), theyOk = theyGuessed.filter(x => x.g.guessOk === true).length;
  const iGuessed = got.map(d => gDoc(p, d)).filter(g => g.guess), iOk = iGuessed.filter(g => g.guessOk === true).length;
  // Escondites: lo que tardó en encontrar los míos
  const foundMine = given.filter(x => x.g.found?.ms != null).sort((a, b) => b.g.found.ms - a.g.found.ms);
  const avg = foundMine.length ? foundMine.reduce((s, x) => s + x.g.found.ms, 0) / foundMine.length : 0;
  // Qué tipo le gustó más (😍, 🥹 y favorito cuentan)
  const love = {}; for (const x of given) { const c = x.m?.cat; if (c && (['😍', '🥹', '🔥'].includes(x.g.react) || x.g.fav)) love[c] = (love[c] || 0) + 1 + (x.g.fav ? 1 : 0); }
  const topCat = Object.entries(love).sort((a, b) => b[1] - a[1])[0], tc = topCat && CATS.find(c => c[0] === topCat[0]);
  return `<div class="glass stack"><span class="label">🎄 Sus 24 regalitos</span>
    <p class="small" style="margin:0">Le diste <b>${L.length}</b> regalitos a ${pn} por <b>${crc(spent)}</b> y recibiste <b>${got.filter(d => { const g = gDoc(p, d); return !(g.joinTo && !foundIn(g)); }).length}</b>.</p>
    ${theirFav ? `<p class="small" style="margin:0">⭐ El favorito de ${pn}: tu regalito del ${dayLong(theirFav.d)}${theirFav.m?.text ? ` (${esc(theirFav.m.text)})` : ''} ${esc(theirFav.g.react || '')}</p>` : ''}
    ${myFav ? `<p class="small" style="margin:0">⭐ Tu favorito: el del ${dayLong(myFav)}</p>` : ''}
    ${theyGuessed.length || iGuessed.length ? `<p class="small" style="margin:0">🔮 ${pn} adivinó ${theyOk} de ${theyGuessed.length} · tú adivinaste ${iOk} de ${iGuessed.length}</p>` : ''}
    ${foundMine.length ? `<p class="small" style="margin:0">⏱️ ${pn} tardó en promedio ${mins(avg)} en encontrar tus regalitos. El escondite más difícil: el del ${foundMine[0].d}${foundMine[0].m?.spot ? ` («${esc(foundMine[0].m.spot)}»)` : ''}, ${mins(foundMine[0].g.found.ms)}.</p>` : ''}
    ${tc ? `<p class="small" style="margin:0">💘 Lo que más le gustó: ${tc[1]} ${tc[2]}</p>` : ''}</div>`;
}
// Álbum: las fotos de los regalitos de los dos (al encontrarlos)
function albumHTML() {
  const p = partnerUid(), items = [];
  for (const d of DAYS) {
    const a = gDoc(p, d), b = gDoc(uid(), d);
    if (a?.moment) items.push({ d, g: a, who: 'got' });
    if (b?.moment) items.push({ d, g: b, who: 'gave' });
  }
  if (!items.length) return `<p class="empty">Aquí van a quedar las fotos de cada regalito cuando lo encuentren 📸<br><span class="small">Al abrir la casilla, toca «🎉 ¡Lo encontré!».</span></p>`;
  setTimeout(() => loadPhotos($('s-advent')), 0);
  return `<div class="rg-album">${items.map(x => `<button class="rg-pic" onclick="viewPhoto(this.querySelector('img'))" aria-label="Regalito ${x.d}">
    <img data-photo="${thumbId(x.g.moment)}" alt=""><span><b>${x.d}</b> · ${x.who === 'got' ? `de ${esc(partnerName())}` : `para ${esc(partnerName())}`}${x.g.react ? ' ' + esc(x.g.react) : ''}${x.g.fav ? ' ⭐' : ''}</span></button>`).join('')}</div>
    <p class="tiny muted center" style="margin:0">Todas también quedan en Momentos.</p>`;
}

/* ---------- Editar el regalito de un día ---------- */
let edDay = 0, draft = null;
function rgEdit(d, keep) {
  edDay = d; const g = mine(d), sh = mySh(d), opened = openedAt(partnerUid(), d);
  const v = keep && draft ? draft : { text: g?.text || '', emoji: g?.emoji || '🎁', price: g?.price || '', store: g?.store || '', status: g?.status || 'idea', hint: sh?.hint || '',
    teaser: sh?.teaser || '', special: !!sh?.special, cat: g?.cat || '', link: g?.link || '', spot: g?.spot || '', pic: g?.pic || '' };
  draft = v;
  const stores = [...new Set((S.priv.regalitos || []).map(x => x.store).filter(Boolean))], sp = specialRange(), pn = esc(partnerName());
  openSheet(`<div class="stack"><h2>🎁 Regalito del ${d}${v.special ? ' ⭐' : ''}</h2>
    <p class="small muted" style="margin:-6px 0 0">${esc(dayLong(d))}${isFound(d) ? ` · 🎉 lo encontró${sh?.found?.ms ? ` en ${mins(sh.found.ms)}` : ''}` : v.status === 'entregado' ? ' · 🤝 ya se lo diste' : opened ? ` · 👀 ${pn} abrió la casilla${sh?.hint ? ' y vio la pista' : ''}` : ''}</p>
    ${sh?.guess ? `<div class="glass stack" style="gap:6px;padding:10px"><span class="small">🔮 ${pn} cree que es: <b>«${esc(sh.guess)}»</b></span>
      ${sh.guessOk == null ? `<div class="grid2"><button class="btn small" style="width:100%" onclick="rgGuessOk(${d},true)">✅ Acertó</button><button class="btn ghost small" style="width:100%" onclick="rgGuessOk(${d},false)">❌ No era</button></div>`
        : `<span class="tiny muted">${sh.guessOk ? '✅ Le dijiste que acertó' : '❌ Le dijiste que no era'}</span>`}</div>` : ''}
    ${g?.text && !isDone(d) ? (joinedTo(d) ? `<div class="glass row rg-ask" style="padding:10px"><span class="small grow">🔗 Se lo das el <b>${joinedTo(d)}</b>, junto con el de ese día</span><button class="btn ghost small" onclick="rgUnjoin(${d})">Separar</button></div>`
      : joinsInto(d).length ? `<div class="glass row rg-ask" style="padding:10px"><span class="small grow">🔗 Este día le das juntos el del ${joinsInto(d).join(', ')} y el del ${d}</span>${canTarget(d) ? `<button class="btn ghost small" onclick="rgBundle(${d})">Cambiar</button>` : ''}</div>`
      : `<div class="grid2"><button class="btn ghost small" style="width:100%" onclick="rgMoveAsk(${d})">↔️ Cambiar de día</button>
        <button class="btn ghost small" style="width:100%" onclick="rgJoinAsk(${d})">🔗 Dárselo junto con otro</button></div>
        ${canTarget(d) && pendingDays().some(x => x < d) ? `<button class="btn ghost small" onclick="rgBundle(${d},true)">🧺 Darle con este los atrasados (${pendingDays().filter(x => x < d).map(dayShort).join(', ')})</button>` : ''}`) : ''}
    ${g?.text && !joinedTo(d) && inDec() && d <= now().getDate() ? (isFound(d) ? (sh?.found?.by === uid() ? `<button class="btn ghost small" onclick="rgFoundBy(${d}, true)">↩️ Todavía no lo ha encontrado</button>` : '')
      : `<div class="glass stack rg-ask" style="gap:6px;padding:10px"><span class="small"><b>¿${pn} ya lo encontró?</b></span>
        <div class="grid2"><button class="btn small" style="width:100%" onclick="rgFoundBy(${d})">🎉 Ya lo encontró</button>
        <button class="btn ghost small" style="width:100%" onclick="rgDelivered(${d})">${v.status === 'entregado' ? '↩️ No se lo he dado' : '🤝 Se lo di en la mano'}</button></div></div>`) : ''}
    ${sh?.moment ? `<img class="rg-thumb big" data-photo="${thumbId(sh.moment)}" alt="Foto del regalito" onclick="viewPhoto(this)">` : ''}
    <div class="add-row"><input id="rgEmoji" style="flex:0 0 60px;text-align:center" maxlength="4" value="${esc(v.emoji)}" aria-label="Emoji"><input id="rgText" maxlength="60" placeholder="¿Qué le vas a regalar?" value="${esc(v.text)}" aria-label="Regalito"></div>
    <div class="grid2"><button class="btn ghost small" style="width:100%" onclick="rgIdeas()">💡 Ideas</button><button class="btn ghost small" style="width:100%" onclick="rgSurprise()">🎲 Sorpréndeme</button></div>
    <div><span class="f">Tipo</span><div class="chips scroll" id="rgCat">${CATS.map(([k, e, l]) => `<button class="chip ${v.cat === k ? 'on' : ''}" data-c="${k}" onclick="rgCatPick('${k}')">${e} ${l}</button>`).join('')}</div></div>
    <div class="grid2"><div><label class="f" for="rgPrice">Precio (₡)</label><input type="number" id="rgPrice" inputmode="numeric" min="0" step="50" value="${esc(String(v.price))}" oninput="rgWarn()"></div>
      <div><label class="f" for="rgStore">¿Dónde?</label><input id="rgStore" list="rgStores" maxlength="40" placeholder="Tienda" value="${esc(v.store)}"><datalist id="rgStores">${stores.map(s => `<option value="${esc(s)}">`).join('')}</datalist></div></div>
    <p class="small" id="rgWarnTxt" style="margin:-4px 0 0"></p>
    <label class="row" style="cursor:pointer"><span class="small">⭐ Día especial <span class="tiny muted">(rango ${crc(sp.min)} – ${crc(sp.max)}, casilla dorada)</span></span><input type="checkbox" id="rgSpecial" ${v.special ? 'checked' : ''} onchange="rgWarn()"></label>
    <div><label class="f" for="rgLink">🔗 Enlace de la tienda (opcional)</label><input id="rgLink" type="url" maxlength="300" placeholder="https://…" value="${esc(v.link)}"></div>
    <div class="row" style="gap:10px">${v.pic ? `<img class="rg-thumb" src="${v.pic}" alt="Foto del producto" onclick="viewPhoto(this)">` : ''}<label class="btn ghost small" style="flex:1;text-align:center">📷 ${v.pic ? 'Cambiar foto del producto' : 'Foto del producto (solo tú)'}<input type="file" accept="image/*" hidden onchange="rgPic(this)"></label></div>
    <div><span class="f">Estado</span><div class="seg" id="rgSt">${ST.map(([k, e, l]) => `<button data-s="${k}" class="${v.status === k ? 'on' : ''}" onclick="rgSt('${k}')">${e} ${l}</button>`).join('')}</div></div>
    <div><label class="f" for="rgSpot">📍 ¿Dónde lo escondiste? (solo tú)</label><input id="rgSpot" maxlength="80" placeholder="Ej: detrás de los libros del cuarto" value="${esc(v.spot)}"></div>
    <div><label class="f" for="rgTeaser">🔮 Pista para la noche anterior (opcional)</label><input id="rgTeaser" maxlength="100" placeholder="Ej: mañana busca algo dulce…" value="${esc(v.teaser)}">
      <p class="tiny muted" style="margin:4px 0 0">${pn} la ve desde las 6 p. m. del día antes.</p></div>
    <div><label class="f" for="rgHint">🗺️ Pista del escondite (opcional)</label><input id="rgHint" maxlength="100" placeholder="Ej: Búscalo debajo de tu almohada" value="${esc(v.hint)}">
      <p class="tiny muted" style="margin:4px 0 0">${pn} la ve cuando abre la casilla ese día. Lo demás es solo tuyo.</p></div>
    <button class="btn" onclick="rgSave()">Guardar</button>
    ${g ? `<button class="btn ghost danger" onclick="rgClear(${d})">Vaciar este día</button>` : ''}</div>`);
  rgWarn(); loadPhotos($('sheet'));
}
const readDraft = () => {
  if (!$('rgText')) return draft;
  draft = { ...draft, text: $('rgText').value.trim(), emoji: $('rgEmoji').value.trim() || '🎁', price: $('rgPrice').value, store: $('rgStore').value.trim(),
    status: document.querySelector('#rgSt button.on')?.dataset.s || (draft?.status === 'entregado' ? 'entregado' : 'idea'), hint: $('rgHint').value.trim(), teaser: $('rgTeaser').value.trim(), special: $('rgSpecial').checked,
    cat: document.querySelector('#rgCat .chip.on')?.dataset.c || '', link: $('rgLink').value.trim(), spot: $('rgSpot').value.trim() };
  return draft;
};
function rgSt(s) { document.querySelectorAll('#rgSt button').forEach(b => b.classList.toggle('on', b.dataset.s === s)); if (s === 'escondido') setTimeout(() => $('rgSpot')?.focus(), 50); }
function rgCatPick(c) { document.querySelectorAll('#rgCat .chip').forEach(b => b.classList.toggle('on', b.dataset.c === c && !b.classList.contains('on'))); }
function rgWarn() {
  const p = Number($('rgPrice')?.value) || 0, t = $('rgWarnTxt'); if (!t) return;
  const { min, max } = $('rgSpecial')?.checked ? specialRange() : range();
  t.innerHTML = !p ? '' : p > max ? `<span class="vac-neg">Se pasa del rango (máximo ${crc(max)})</span>` : p < min ? `<span class="muted">Está debajo del rango (mínimo ${crc(min)})</span>` : '<span class="muted">✓ Dentro del rango</span>';
}
async function rgPic(input) {
  const f = input.files?.[0]; input.value = ''; if (!f) return;
  readDraft();
  try { draft.pic = await makeThumb(await compressImage(f, 800)); } catch (e) { return photoError(e); }
  rgEdit(edDay, true);
}
function rgIdeas() {
  readDraft();
  const used = usedTexts(), r = draft.special ? specialRange() : range(), likes = profile(partnerUid()).likes || {};
  const L = LIKE_FIELDS.filter(([k]) => k !== 'talla' && k !== 'zapatos' && likes[k]);
  openSheet(`<div class="stack"><h2>💡 Ideas para el ${edDay}</h2>
    ${L.length ? `<div class="glass stack" style="gap:6px;padding:10px"><span class="label">💜 Lo que le gusta a ${esc(partnerName())}</span>
      ${L.map(([k, l]) => `<button class="result-row" ${k === 'alergias' ? 'style="cursor:default"' : `onclick="rgLike('${k}')"`}><span class="e">${k === 'alergias' ? '⚠️' : '💜'}</span><span class="grow"><span class="tiny muted" style="display:block">${esc(l)}</span>${esc(likes[k])}</span></button>`).join('')}
      <span class="tiny muted">De «Gustos y regalos». Toca uno para usarlo.</span></div>` : ''}
    <p class="small muted" style="margin:0">Cuestan más o menos entre ${crc(r.min)} y ${crc(r.max)}. Toca una para usarla.</p>
    <div class="alert-list">${fitIdeas(r).map(([e, t, p]) => `<button class="result-row" onclick="rgPick(${IDEAS.findIndex(x => x[1] === t)})" ${used.has(t) ? 'style="opacity:.45"' : ''}><span class="e">${e}</span><span class="grow">${esc(t)}<span class="tiny muted" style="display:block">≈ ${crc(p)}${used.has(t) ? ' · ya la usaste' : ''}</span></span></button>`).join('')}</div>
    <button class="btn ghost" onclick="rgEdit(${edDay}, true)">Volver</button></div>`);
}
function rgLike(k) { const v = (profile(partnerUid()).likes || {})[k]; if (!v) return; draft = { ...draft, text: v.slice(0, 60), emoji: draft.emoji || '💜' }; rgEdit(edDay, true); }
function rgPick(i) { const [e, t, p] = IDEAS[i]; draft = { ...draft, emoji: e, text: t, price: draft.price || p }; rgEdit(edDay, true); }
function rgSurprise() {
  readDraft();
  const used = usedTexts(), pool0 = fitIdeas(draft.special ? specialRange() : range()), pool = pool0.filter(i => !used.has(i[1]) && i[1] !== draft.text);
  const [e, t, p] = (pool.length ? pool : pool0)[Math.floor(Math.random() * (pool.length || pool0.length))];
  draft = { ...draft, emoji: e, text: t, price: p }; rgEdit(edDay, true);
}
function rgSave() {
  const v = readDraft(), d = edDay, p = partnerUid();
  if (!v.text) return toast('Escribe qué le vas a regalar');
  if (v.link && !/^https?:\/\//i.test(v.link)) v.link = 'https://' + v.link;
  const price = Math.max(0, Math.round(Number(v.price) || 0));
  write(setDoc(privRef('regalitos', myId(d)), { year: YEAR(), day: d, text: v.text, emoji: v.emoji, price, store: v.store, status: v.status, cat: v.cat, link: v.link, spot: v.spot, pic: v.pic || '', at: Date.now() }, { merge: true }));
  // Lo compartido: que hay regalito, las pistas y si es especial
  if (p) write(setDoc(ref('advent', gId(uid(), d)), { year: YEAR(), day: d, by: uid(), to: p, hint: v.hint, teaser: v.teaser, special: !!v.special, at: Date.now() }, { merge: true }));
  closeSheet(); draft = null;
  toast(outOfRange(price, v.special ? specialRange() : range()) ? `Guardado (ojo: ${crc(price)} está fuera del rango)` : v.status === 'escondido' ? 'Guardado 📍 (escondido)' : 'Guardado 🎁');
}
async function rgClear(d) {
  if (!(await ask(`¿Vaciar el regalito del ${d}?`, { ok: 'Vaciar', danger: true }))) return;
  write(deleteDoc(privRef('regalitos', myId(d))));
  const sh = mySh(d); if (sh && !sh.react && !sh.moment && !sh.found) write(deleteDoc(ref('advent', sh.id)));
  closeSheet(); draft = null; toast('Día vacío');
}
// «🎉 Ya lo encontró»: lo marca quien regala si la pareja no tocó «¡Lo encontré!». Va en el doc compartido (found.by),
// así a ella le sale «Encontraste el regalito» para reaccionar o subir la foto. Se puede deshacer si lo marcó él.
function rgFoundBy(d, undo) {
  const sh = mySh(d); if (!sh) return toast('Guarda primero el regalito');
  const b = writeBatch(db), op = openedAt(partnerUid(), d);
  // Los días que se juntaron con este también quedan encontrados (o se deshacen)
  for (const x of [d, ...joinsInto(d)]) b.update(ref('advent', gId(uid(), x)), { found: undo ? deleteField() : { at: Date.now(), ms: op ? Math.max(0, Date.now() - op) : 0, by: uid() } });
  write(b.commit());
  if (!undo) celebrate();
  closeSheet(); draft = null;
  toast(undo ? `El ${d} vuelve a su estado` : `Regalito del ${d}: lo encontró 🎉`);
}
// «🤝 Se lo di en la mano»: para los que se dan en la mano (o si la pareja no tocó «¡Lo encontré!»). Se puede deshacer.
function rgDelivered(d) {
  const g = mine(d); if (!g) return;
  const back = g.status === 'entregado';
  const b = writeBatch(db);
  for (const x of [d, ...joinsInto(d)]) if (mine(x)) b.set(privRef('regalitos', myId(x)), { status: back ? 'escondido' : 'entregado', deliveredAt: back ? null : Date.now() }, { merge: true });
  write(b.commit());
  closeSheet(); draft = null;
  if (!back) celebrate('hearts');
  toast(back ? `El ${d} vuelve a «📍 Escondido»` : `Regalito del ${d}: entregado 🤝`);
}
function rgBought(d) { write(setDoc(privRef('regalitos', myId(d)), { status: 'comprado' }, { merge: true })); toast(`Regalito del ${d}: comprado 🛒`); }

/* ---------- Pasar un regalito a otro día (si el otro día tiene uno, se intercambian) ---------- */
function rgMoveAsk(from) {
  const td = inDec() ? now().getDate() : 0;
  openSheet(`<div class="stack"><h2>↔️ Pasar el regalito del ${from}</h2><p class="small muted" style="margin:0">Elige el día. Si ya tiene regalito, se intercambian (con sus pistas).</p>
    <div class="rg-grid">${DAYS.map(d => { const g = mine(d), dis = d === from || isDone(d) || d < td || joinedTo(d) || joinsInto(d).length;
      return `<button class="rg-cell ${g?.text ? stOf(d, g) : 'none'}" ${dis ? 'disabled style="opacity:.3"' : `onclick="rgMove(${from},${d})"`}><b>${d}</b><small>${wdShort(d)}</small><span>${g?.text ? esc(g.emoji || '🎁') : '＋'}</span></button>`; }).join('')}</div>
    <button class="btn ghost" onclick="rgEdit(${from})">Volver</button></div>`);
}
function rgMove(from, to) {
  const a = mine(from), b = mine(to), sa = mySh(from), sb = mySh(to), p = partnerUid();
  if (!a) return;
  const strip = x => { if (!x) return null; const { id, ...r } = x; return r; };
  const shared = x => x ? { hint: x.hint || '', teaser: x.teaser || '', special: !!x.special } : null;
  const bt = writeBatch(db);
  bt.set(privRef('regalitos', myId(to)), { ...strip(a), day: to, at: Date.now() });
  if (b) bt.set(privRef('regalitos', myId(from)), { ...strip(b), day: from, at: Date.now() }); else bt.delete(privRef('regalitos', myId(from)));
  if (p) {
    bt.set(ref('advent', gId(uid(), to)), { year: YEAR(), day: to, by: uid(), to: p, ...(shared(sa) || { hint: '', teaser: '', special: false }), at: Date.now() });
    if (b) bt.set(ref('advent', gId(uid(), from)), { year: YEAR(), day: from, by: uid(), to: p, ...(shared(sb) || { hint: '', teaser: '', special: false }), at: Date.now() });
    else if (sa) bt.delete(ref('advent', gId(uid(), from)));
  }
  write(bt.commit()); closeSheet();
  toast(b ? `Intercambiados: el ${from} ↔ el ${to}` : `Pasado al ${to}`);
}

/* ---------- Juntar días: «hoy no la veo, mañana le doy los dos» (1.22.0) ---------- */
function rgJoinAsk(from) {
  const td = inDec() ? now().getDate() : 0, pn = esc(partnerName());
  if (!mySh(from)) return toast('Guarda primero el regalito');
  const ok = d => d > from && d >= td && mine(d)?.text && !isDone(d) && !joinedTo(d);
  openSheet(`<div class="stack"><h2>🔗 Dar el regalito del ${from} junto con otro</h2>
    <p class="small muted" style="margin:0">Elige el día en que le vas a dar los dos. En la casilla del ${from}, ${pn} verá que ese se lo das el día que elijas, y ese día le salen juntos.</p>
    <div class="rg-grid">${DAYS.map(d => { const g = mine(d);
      return `<button class="rg-cell ${g?.text ? stOf(d, g) : 'none'}" ${ok(d) ? `onclick="rgJoin(${from},${d})"` : 'disabled style="opacity:.3"'}><b>${d}</b><small>${wdShort(d)}</small><span>${g?.text ? esc(g.emoji || '🎁') : '＋'}</span></button>`; }).join('')}</div>
    <p class="tiny muted" style="margin:0">Solo días que vienen después y ya tienen regalito. Si ese día no tiene, mejor usa «↔️ Cambiar de día».</p>
    <button class="btn ghost" onclick="rgEdit(${from})">Volver</button></div>`);
}
function rgJoin(from, to) {
  const b = writeBatch(db);
  // Si otros días ya venían a este, se van con él al nuevo día
  for (const x of [from, ...joinsInto(from)]) b.update(ref('advent', gId(uid(), x)), { joinTo: to });
  write(b.commit()); closeSheet(); draft = null;
  toast(`🔗 El ${from} se lo das el ${to}, junto con ese`);
}
function rgUnjoin(d) {
  write(updateDoc(ref('advent', gId(uid(), d)), { joinTo: deleteField() }));
  closeSheet(); draft = null; toast(`El ${d} vuelve a su día`);
}

/* ---------- Juntar varios de una vez (1.51.0): «el del lunes y el de ayer se los doy hoy con el de hoy» ---------- */
const todayDay = () => inDec() && now().getDate() <= 24 ? now().getDate() : 0;
// Atrasados: días que ya pasaron, con regalito, sin dar ni encontrar y sin juntar con otro
export const pendingDays = () => { const td = todayDay(); return td ? DAYS.filter(d => d < td && mine(d)?.text && mySh(d) && !isDone(d) && !joinedTo(d)) : []; };
// Días que pueden recibir a otros: hoy o después, con regalito, sin dar y sin ir juntos a otro
const canTarget = d => d >= todayDay() && mine(d)?.text && mySh(d) && !isDone(d) && !joinedTo(d);
const dayShort = d => `${wdShort(d)} ${d}`;
let bTo = 0, bSel = null;
// Desde el aviso o la tarjeta: con el de hoy si se puede; si no, elegir el día
function rgBundleGo() {
  const td = todayDay();
  if (td && canTarget(td)) return rgBundle(td, true);
  openSheet(`<div class="stack"><h2>🔗 ¿Cuándo se los das?</h2>
    <p class="small muted" style="margin:0">${td && !mine(td)?.text ? `Hoy (${td}) no tiene regalito. ` : ''}Elige el día en que le vas a dar los atrasados, junto con el de ese día.</p>
    <div class="rg-grid">${DAYS.map(d => { const g = mine(d);
      return `<button class="rg-cell ${g?.text ? stOf(d, g) : 'none'}" ${canTarget(d) ? `onclick="rgBundle(${d},true)"` : 'disabled style="opacity:.3"'}><b>${d}</b><small>${wdShort(d)}</small><span>${g?.text ? esc(g.emoji || '🎁') : '＋'}</span></button>`; }).join('')}</div>
    <p class="tiny muted" style="margin:0">Solo hoy o días que vienen y ya tienen regalito. Si quieres dárselos hoy, primero guarda el regalito de hoy.</p></div>`);
}
// Hoja para elegir de una vez qué días se dan junto con el día «to». fresh = marcar solos los atrasados.
function rgBundle(to, fresh) {
  if (!canTarget(to)) return toast('Ese día ya no puede juntar regalitos');
  if (fresh || bTo !== to || !bSel) { bTo = to; bSel = new Set(DAYS.filter(d => joinedTo(d) === to)); if (fresh) pendingDays().filter(d => d < to).forEach(d => bSel.add(d)); }
  const pn = esc(partnerName()), td = todayDay(), g = mine(to);
  const cands = DAYS.filter(d => d < to && mine(d)?.text && mySh(d) && !isDone(d) && !joinsInto(d).length);
  openSheet(`<div class="stack"><h2>🔗 Juntar regalitos para el ${to}</h2>
    <p class="small muted" style="margin:-6px 0 0">${esc(dayLong(to))} · ${esc(g.emoji || '🎁')} ${esc(g.text)}</p>
    <p class="small" style="margin:0">Marca los que le vas a dar ese día junto con el del ${to}. En esas casillas ${pn} verá que se los das el ${to}, y ese día le salen todos juntos.</p>
    ${cands.length ? `<div class="glass">${cands.map(d => { const x = mine(d), on = bSel.has(d), jt = joinedTo(d), late = d < td && !jt;
      return `<div class="result-row" style="cursor:default"><button class="rg-check ${on ? 'on' : ''}" onclick="rgBundleTog(${d})" aria-pressed="${on}" aria-label="Juntar el ${d}">${on ? '✓' : ''}</button>
        <span class="grow" onclick="rgBundleTog(${d})" style="cursor:pointer">${dayChip(d)} <b>${esc(x.emoji || '🎁')} ${esc(x.text)}</b>
          <span class="tiny muted" style="display:block">${jt && jt !== to ? `Ahora va con el ${jt}` : late ? '⏳ Atrasado' : ST_LABEL[stOf(d, x)]}</span></span>
        ${d < td ? `<button class="btn ghost small" onclick="rgBundleGave(${d})" title="Ya se lo di">🤝</button>` : ''}</div>`; }).join('')}</div>
      <p class="tiny muted" style="margin:0">🤝 = ese ya se lo diste en la mano (sale de la lista).</p>`
      : `<p class="empty">No hay otros regalitos antes del ${to} para juntar.</p>`}
    ${cands.length ? `<button class="btn" onclick="rgBundleSave()">${bSel.size ? `🔗 Dárselos el ${to} (${bSel.size + 1} regalitos)` : 'Guardar'}</button>` : ''}
    <button class="btn ghost" onclick="closeSheet()">Cancelar</button></div>`);
}
function rgBundleTog(d) { bSel.has(d) ? bSel.delete(d) : bSel.add(d); rgBundle(bTo); }
// «🤝 Ya se lo di»: el atrasado queda entregado y sale de la lista
function rgBundleGave(d) {
  if (!mine(d)) return;
  write(setDoc(privRef('regalitos', myId(d)), { status: 'entregado', deliveredAt: Date.now() }, { merge: true }));
  bSel.delete(d); toast(`Regalito del ${d}: entregado 🤝`);
  setTimeout(() => rgBundle(bTo), 60);
}
function rgBundleSave() {
  const to = bTo, b = writeBatch(db); let changed = 0, all = 0;
  for (const d of DAYS) {
    if (d >= to || !mySh(d)) continue;
    // Lo que venía a un día marcado se va con él (no quedan cadenas)
    const want = bSel.has(d) || bSel.has(joinedTo(d));
    if (want) all++;
    if (want && joinedTo(d) !== to) { b.update(ref('advent', gId(uid(), d)), { joinTo: to }); changed++; }
    else if (!want && joinedTo(d) === to) { b.update(ref('advent', gId(uid(), d)), { joinTo: deleteField() }); changed++; }
  }
  if (changed) write(b.commit());
  closeSheet(); draft = null; bSel = null;
  toast(all ? `🔗 El ${to} le das ${all + 1} regalitos juntos` : `El ${to} va solo`);
}

/* ---------- Presupuesto y rangos ---------- */
function rgBudget() {
  openSheet(`<div class="stack"><h2>💰 Presupuesto total</h2><p class="small muted" style="margin:0">Lo máximo que quieres gastar en tus 24 regalitos. Es solo tuyo.</p>
    <label class="f" for="rgBud">Presupuesto (₡)</label><input type="number" id="rgBud" inputmode="numeric" min="0" step="1000" value="${myCfg().budget || ''}" placeholder="Ej: 40000">
    <button class="btn" onclick="rgBudgetSave()">Guardar</button></div>`);
}
function rgBudgetSave() { write(setDoc(privRef('regalitos', `cfg-${YEAR()}`), { year: YEAR(), budget: Math.max(0, Math.round(Number($('rgBud').value) || 0)) }, { merge: true })); closeSheet(); toast('Presupuesto guardado'); }
function rgRange() {
  const { min, max } = range(), sp = specialRange();
  openSheet(`<div class="stack"><h2>💰 Rangos de precio</h2><p class="small muted" style="margin:0">Lo que acordaron gastar en cada regalito. Vale para los dos.</p>
    <span class="label">Cada regalito</span>
    <div class="grid2"><div><label class="f" for="rgMin">Desde (₡)</label><input type="number" id="rgMin" inputmode="numeric" min="0" step="100" value="${min}"></div>
      <div><label class="f" for="rgMax">Hasta (₡)</label><input type="number" id="rgMax" inputmode="numeric" min="0" step="100" value="${max}"></div></div>
    <span class="label">⭐ Días especiales</span>
    <div class="grid2"><div><label class="f" for="rgSMin">Desde (₡)</label><input type="number" id="rgSMin" inputmode="numeric" min="0" step="100" value="${sp.min}"></div>
      <div><label class="f" for="rgSMax">Hasta (₡)</label><input type="number" id="rgSMax" inputmode="numeric" min="0" step="100" value="${sp.max}"></div></div>
    <button class="btn" onclick="rgRangeSave()">Guardar</button></div>`);
}
function rgRangeSave() {
  const n = id => Math.round(Number($(id).value) || 0), min = n('rgMin'), max = n('rgMax'), smin = n('rgSMin'), smax = n('rgSMax');
  if (!max || max < min || !smax || smax < smin) return toast('El máximo tiene que ser mayor que el mínimo');
  write(setDoc(coupleRef, { adv: { range: { min, max }, special: { min: smin, max: smax } } }, { merge: true }));
  closeSheet(); toast(`Rango: ${crc(min)} – ${crc(max)}`);
  if (partnerUid()) notify('advent', { title: `💰 ${meForPartner()} cambió el rango de los regalitos`, body: `Ahora: ${crc(min)} – ${crc(max)} cada uno · ⭐ especiales ${crc(smin)} – ${crc(smax)}`, url: './?open=advent', tag: 'advent-range' });
}

/* ---------- En la casilla abierta: el regalito de mi pareja ---------- */
const REACTS = ['😍', '🥹', '😂', '🤗', '🔥'];
export function regalitoBlock(d) {
  const g = regalitoFrom(d); if (!g || !canOpen(d)) return ''; // (recién abierta, «abierta» todavía no llegó de la base)
  const pn = esc(partnerName()), jt = Number(g.joinTo) || 0, extra = fromJoins(d).filter(x => regalitoFrom(x));
  // Este día se junta con otro: aquí solo el aviso
  if (jt && !foundIn(g)) return `<div class="glass stack rg-open" style="text-align:left"><b>🔗 Tu regalito ${d} de ${pn} viene después</b>
    <p class="small" style="margin:0">Te lo da el <b>${esc(dayLong(jt))}</b>, junto con el de ese día 🎁🎁</p></div>`;
  const extraHints = extra.map(x => regalitoFrom(x).hint ? `<p class="adv-text" style="font-size:16px">🗺️ (el del ${x}) ${esc(regalitoFrom(x).hint)}</p>` : '').join('');
  const extraLine = extra.length ? `<p class="small" style="margin:0">🔗 Hoy son ${extra.length + 1}: el de hoy y el del ${extra.join(', ')} 🎁🎁</p>` : '';
  const guess = g.guess ? `<p class="small" style="margin:0">🔮 Tu apuesta: «${esc(g.guess)}» ${g.guessOk === true ? '· ✅ ¡Acertaste!' : g.guessOk === false ? '· ❌ No era eso' : `· ${pn} te dirá si acertaste`}</p>`
    : !g.found ? `<div class="add-row"><input id="rgGuess" maxlength="60" placeholder="🔮 Antes de buscarlo: ¿qué crees que es?" aria-label="Qué crees que es"><button class="btn small ghost" onclick="rgGuess(${d})">Apostar</button></div>` : '';
  // Encontrado = «¡Lo encontré!» o foto (una reacción o un «gracias» viejo no cuentan; lo guardado se ve después)
  if (!foundIn(g)) return `<div class="glass stack rg-open${g.special ? ' special' : ''}" style="text-align:left"><b>🎁 ${g.special ? '⭐ Regalito especial' : extra.length ? 'Hoy hay regalitos' : 'Hoy hay regalito'} de ${pn}</b>
    ${extraLine}
    ${g.hint ? `<p class="adv-text" style="font-size:16px">🗺️ ${esc(g.hint)}</p>` : `<p class="small muted" style="margin:0">Búscalo o pídeselo a ${pn} 😉</p>`}
    ${extraHints}
    ${guess}
    <label class="btn rg-found">🎉 ¡Lo encontré! <span class="tiny">(con foto)</span><input type="file" accept="image/*" hidden onchange="rgFound(${d}, this)"></label>
    <button class="link" onclick="rgFound(${d}, null)">Lo encontré, sin foto</button></div>`;
  return `<div class="glass stack rg-open${g.special ? ' special' : ''}" style="text-align:left"><b>🎉 Encontraste ${extra.length ? `los regalitos ${[...extra, d].join(' y ')}` : `el regalito ${d}`} de ${pn}</b>
    <span class="small muted">${g.found?.ms ? `Lo encontraste en ${mins(g.found.ms)}` : ''}${g.hint ? ` · 🗺️ ${esc(g.hint)}` : ''}</span>
    ${guess}
    <div class="rg-reacts">${REACTS.map(e => `<button class="${g.react === e ? 'on' : ''}" onclick="rgReact(${d},'${e}')" aria-label="Reaccionar ${e}">${e}</button>`).join('')}</div>
    <div class="add-row"><input id="rgThanks" maxlength="120" placeholder="Dale las gracias…" value="${esc(g.thanks || '')}" aria-label="Gracias"><button class="btn small" onclick="rgThanks(${d})">Enviar</button></div>
    <div class="grid2">${g.moment ? `<img class="rg-thumb big" data-photo="${thumbId(g.moment)}" alt="Foto del regalito" onclick="viewPhoto(this)">`
      : `<label class="btn ghost small" style="width:100%;text-align:center">📸 Foto del regalito<input type="file" accept="image/*" hidden onchange="rgPhoto(${d}, this)"></label>`}
      <button class="btn ghost small ${g.fav ? 'on' : ''}" style="width:100%" onclick="rgFav(${d})">${g.fav ? '⭐ Tu favorito' : '☆ Mi favorito'}</button></div></div>`;
}
const refreshOpen = d => setTimeout(() => { if ($('sheet')?.classList.contains('show')) window.adventShow?.(d); }, 250);
function rgGuess(d) {
  const g = regalitoFrom(d), t = $('rgGuess')?.value.trim(); if (!g || !t) return toast('Escribe qué crees que es');
  write(updateDoc(ref('advent', g.id), { guess: t, guessAt: Date.now() }));
  notify('advent', { title: `🔮 ${meForPartner()} cree que su regalito ${d} es…`, body: `«${t}» ¿Acertó? Dile en Regalitos`, url: './?open=advent', tag: `advent-guess-${d}` });
  toast('Apuesta hecha 🔮 Ahora a buscarlo'); refreshOpen(d);
}
function rgGuessOk(d, ok) {
  const sh = mySh(d); if (!sh) return;
  write(updateDoc(ref('advent', sh.id), { guessOk: ok }));
  notify('advent', { title: ok ? `✅ ¡Adivinaste el regalito ${d}!` : `❌ El regalito ${d} no era eso`, body: ok ? `${meForPartner()} dice que acertaste 🔮` : '¿Ya lo encontraste? 😉', url: './?open=advent', tag: `advent-guess-${d}` });
  toast(ok ? 'Le dijiste que acertó ✅' : 'Le dijiste que no era ❌'); rgEdit(d);
}
// ¡Lo encontré!: con foto (va a Momentos y al álbum) o sin foto. Se guarda cuánto tardó desde que abrió la casilla.
async function rgFound(d, input) {
  const g = regalitoFrom(d); if (!g) return;
  const file = input?.files?.[0]; if (input) input.value = '';
  if (input && !file) return;
  const op = openedAt(uid(), d), found = { at: Date.now(), ms: op ? Math.max(0, Date.now() - op) : 0 };
  try {
    const b = writeBatch(db), upd = { found, reactSeen: false, reactAt: Date.now() };
    if (file) {
      const full = await compressImage(file, 1280), thumb = await makeThumb(full).catch(() => null), r = newRef('moments');
      b.set(ref('photos', r.id), { data: full }); cachePhoto(r.id, full);
      if (thumb) { b.set(ref('photos', thumbId(r.id)), { data: thumb }); cachePhoto(thumbId(r.id), thumb); }
      b.set(r, { title: `🎁 Regalito ${d} de ${partnerName()}`, date: `${YEAR()}-12-${pad(d)}`, note: [g.hint && `🗺️ ${g.hint}`, found.ms && `Lo encontré en ${mins(found.ms)}`].filter(Boolean).join('\n'), hasPhoto: true, place: null, by: uid(), createdAt: Date.now(), fromAdvent: true });
      upd.moment = r.id;
    }
    b.update(ref('advent', g.id), upd);
    for (const x of fromJoins(d)) { const j = regalitoFrom(x); if (j && !j.found) b.update(ref('advent', j.id), { found }); }
    write(b.commit());
    celebrate(); navigator.vibrate?.([60, 40, 120]);
    toast(file ? '🎉 ¡Lo encontraste! Foto guardada en Momentos' : '🎉 ¡Lo encontraste!');
    notify('advent', { title: `🎉 ${meForPartner()} encontró tu regalito ${d}${found.ms ? ` en ${mins(found.ms)}` : ''}`, body: file ? '📸 Con foto: míralo en Regalitos' : '¿Le gustó? Ya va a reaccionar 😉', url: './?open=advent', tag: `advent-found-${d}` });
    refreshOpen(d);
  } catch (e) { photoError(e); }
}
function rgReact(d, e) {
  const g = regalitoFrom(d); if (!g) return;
  write(updateDoc(ref('advent', g.id), { react: e, reactAt: Date.now(), reactSeen: false }));
  if (!g.react) celebrate('hearts');
  notify('advent', { title: `${e} ${meForPartner()} reaccionó a tu regalito ${d}`, body: g.thanks || 'Del calendario de adviento 🎄', url: './?open=advent', tag: `advent-react-${d}` });
  refreshOpen(d);
}
function rgThanks(d) {
  const g = regalitoFrom(d), t = $('rgThanks')?.value.trim(); if (!g || !t) return toast('Escribe algo');
  write(updateDoc(ref('advent', g.id), { thanks: t, reactAt: Date.now(), reactSeen: false }));
  notify('advent', { title: `💌 ${meForPartner()} te agradeció el regalito ${d}`, body: t, url: './?open=advent', tag: `advent-thanks-${d}` });
  toast('Enviado 💖'); refreshOpen(d);
}
async function rgPhoto(d, input) {
  const g = regalitoFrom(d), file = input.files?.[0]; if (!g || !file) return;
  try {
    const full = await compressImage(file, 1280), thumb = await makeThumb(full).catch(() => null);
    const r = newRef('moments'), b = writeBatch(db);
    b.set(ref('photos', r.id), { data: full }); cachePhoto(r.id, full);
    if (thumb) { b.set(ref('photos', thumbId(r.id)), { data: thumb }); cachePhoto(thumbId(r.id), thumb); }
    b.set(r, { title: `🎁 Regalito ${d} de ${partnerName()}`, date: `${YEAR()}-12-${pad(d)}`, note: [g.hint && `🗺️ ${g.hint}`, g.thanks].filter(Boolean).join('\n'), hasPhoto: true, place: null, by: uid(), createdAt: Date.now(), fromAdvent: true });
    b.update(ref('advent', g.id), { moment: r.id, reactSeen: false, reactAt: Date.now() });
    write(b.commit());
    toast('Guardada en Momentos 📸'); refreshOpen(d);
  } catch (e) { photoError(e); }
}
function rgFav(d) {
  const p = partnerUid(), b = writeBatch(db), was = regalitoFrom(d)?.fav;
  for (const x of DAYS) { const g = gDoc(p, x); if (g?.fav && x !== d) b.update(ref('advent', g.id), { fav: false }); }
  const g = regalitoFrom(d); if (!g) return;
  b.update(ref('advent', g.id), { fav: !was, reactSeen: false, reactAt: Date.now() });
  write(b.commit());
  if (!was) { celebrate('hearts'); toast('⭐ Tu favorito'); }
  refreshOpen(d);
}
// Casilla cerrada de mañana: la pista de la noche anterior (desde las 18:00)
export function teaserFor(d) {
  const g = regalitoFrom(d), tm = tomorrowDay();
  return g?.teaser && !g.joinTo && d === tm && hourNow() >= 18 ? g.teaser : '';
}
export const specialFrom = d => !!regalitoFrom(d)?.special;

/* ---------- Avisos (campana), Inicio ---------- */
// Mañana (o el 1 si hoy es 30 de noviembre): qué casilla toca
const tomorrowDay = () => { const t = now(); const m = new Date(t.getFullYear(), t.getMonth(), t.getDate() + 1); return m.getMonth() === 11 && m.getDate() <= 24 ? m.getDate() : 0; };
export function regalitoAlerts() {
  if (!uid() || !partnerUid() || !adventSeason()) return [];
  const out = [], pn = esc(partnerName()), go = () => { window.openAdvent?.('gifts'); };
  const td = inDec() && now().getDate() <= 24 ? now().getDate() : 0, tm = tomorrowDay(), h = hourNow();
  const notBought = d => d && !isDone(d) && (!mine(d)?.text || (mine(d).status || 'idea') === 'idea');
  if (notBought(td)) out.push({ key: 'rg-buy-' + td, e: '🛒', text: `Hoy toca el regalito ${td} para ${pn} y todavía no lo has comprado`, short: 'Regalito de hoy sin comprar', run: () => { go(); setTimeout(() => rgEdit(td), 350); } });
  const P = pendingDays();
  if (P.length) out.push({ key: 'rg-late-' + P.join('-'), e: '⏳', text: `${P.length === 1 ? `Te quedó sin dar el regalito del ${dayShort(P[0])}` : `Te quedaron sin dar los regalitos del ${P.map(dayShort).join(', ')}`}: dáselos junto con otro`, short: 'Regalitos atrasados', run: () => { go(); setTimeout(rgBundleGo, 350); } });
  if (notBought(tm)) out.push({ key: 'rg-buy-' + tm, e: '🛒', text: `Mañana (${wdShort(tm)} ${tm}) toca el regalito para ${pn} y todavía no lo has comprado`, short: 'Regalito de mañana sin comprar', run: () => { go(); setTimeout(() => rgEdit(tm), 350); } });
  if (tm && h >= 18 && ['comprado', 'envuelto'].includes(mine(tm)?.status))
    out.push({ key: 'rg-wrap', e: mine(tm).status === 'comprado' ? '🎀' : '📍', text: mine(tm).status === 'comprado' ? 'Esta noche: envuelve el regalito de mañana, escóndelo y pon la pista' : 'Esta noche: esconde el regalito de mañana y anota dónde', short: 'Preparar el de mañana', run: () => { go(); setTimeout(() => rgEdit(tm), 350); } });
  // Lo que pasa del otro lado
  for (const d of DAYS) { const g = mySh(d); if (!g) continue;
    if (g.guess && g.guessOk == null) out.push({ key: 'rg-guess-' + d, e: '🔮', text: `${pn} cree que tu regalito ${d} es «${esc(g.guess)}»: ¿acertó?`, short: 'Te apostó una adivinanza', run: () => { go(); setTimeout(() => rgEdit(d), 350); } });
    if (g.reactAt && g.reactSeen === false) out.push({ key: 'rg-react-' + d, e: g.found && !g.react ? '🎉' : g.react || '💌', text: g.found && !g.react && !g.thanks ? `${pn} encontró tu regalito ${d}${g.found.ms ? ` en ${mins(g.found.ms)}` : ''}${g.moment ? ' 📸' : ''}` : `${pn} reaccionó a tu regalito ${d}${g.thanks ? `: «${esc(g.thanks)}»` : ''}`, short: 'Novedad de tu regalito', run: go }); }
  // Pista de la noche anterior que me dejó mi pareja
  const tz = tm && teaserFor(tm);
  if (tz) out.push({ key: 'rg-teaser-' + tm, e: '🔮', text: `Pista de ${pn} para mañana: «${esc(tz)}»`, short: 'Pista para mañana', run: () => window.openAdvent?.('mine') });
  return out;
}
// Al ver la pestaña, las reacciones nuevas a mis regalitos quedan vistas
export function markReactsSeen() {
  const xs = DAYS.map(d => mySh(d)).filter(g => g?.reactSeen === false); if (!xs.length) return;
  const b = writeBatch(db); xs.forEach(g => b.update(ref('advent', g.id), { reactSeen: true })); write(b.commit());
}
export function regalitosHomeLine() {
  if (!partnerUid()) return '';
  const L = myList().filter(x => x.g?.text), tm = tomorrowDay(), g = tm && mine(tm), tz = tm && teaserFor(tm);
  const txt = inDec() && tm ? (g?.text ? `Mañana: ${esc(g.emoji || '🎁')} ${esc(g.text)} · ${ST_LABEL[stOf(tm, g)]}` : `Mañana toca el ${tm} y no tiene regalito`)
    : `${L.length} de 24 regalitos listos`;
  const P = pendingDays();
  return `<div class="row"><span class="small">🎁 ${txt}</span><button class="link" onclick="openAdvent('gifts')">Regalitos</button></div>${P.length ? `<div class="row"><span class="small">⏳ Sin dar: ${P.map(dayShort).join(', ')}</span><button class="link" onclick="openAdvent('gifts');setTimeout(rgBundleGo,350)">Juntar</button></div>` : ''}${tz ? `<div class="small">🔮 Pista de ${esc(partnerName())} para mañana: «${esc(tz)}»</div>` : ''}`;
}

expose({ rgDelivered, rgFoundBy, rgJoinAsk, rgJoin, rgUnjoin, rgBundleGo, rgBundle, rgBundleTog, rgBundleGave, rgBundleSave, rgPart, rgEdit, rgSt, rgCatPick, rgWarn, rgPic, rgIdeas, rgLike, rgPick, rgSurprise, rgSave, rgClear, rgBought, rgMoveAsk, rgMove, rgBudget, rgBudgetSave,
  rgRange, rgRangeSave, rgReact, rgThanks, rgPhoto, rgFav, rgGuess, rgGuessOk, rgFound });
