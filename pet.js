// Mascota de los dos (renovada en 1.24.0). Empieza como huevo y crece con los días en que los dos hacen algo en Futari
// (la misma regla que la racha). Desde 1.24.0 además se la cuida a mano:
//  · Tres necesidades que bajan con las horas: comida 🍖, cariño 💕 y diversión 🎈 (need()). Se le da de comer desde la
//    despensa (comida que se compra con monedas; un plato favorito por semana que hay que descubrir), se la acaricia
//    pasando el dedo en su pantalla, y se juega con ella. Su ánimo y su dibujo salen de eso.
//  · 💌 Recados: le dejas un mensaje para tu pareja y ella se lo entrega con la carta en las manos.
//  · 🎒 Paseos de 1, 3 u 8 horas: vuelve con monedas, una postal, un sticker para el álbum, comida o algo raro.
//  · 🏠 Casita: ropa y muebles (pet-art.js, ~70 cosas; algunas solo en Navidad y otras solo de los paseos), y la ventana
//    con el clima de su ciudad (Open-Meteo).
//  · ⭐ Misiones del día (una de pareja y una de cuidado, pet-data.js) y 🎂 cumplemes/cumpleaños desde que nació.
// Doc "pet/main": { start, createdAt, by, species, name, hatchedAt, hatchedBy, bonus, spent, owned {id: true},
//   wear {head, face, neck, body, pared, piso, ventana, cama, alfombra, izq, der, cuadro, techo, juguete},
//   best { juego: { uid: récord } }, gameDay { uid: { day, n } },
//   v2 (cuándo se renovó), needs { food|love|fun: { v, at } }, pantry { comida: n }, fedLog { day, n }, favFound { semana: uid },
//   petDay { uid: día }, msgs { uidQueRecibe: { text, by, at, readAt? } }, msgLog [{ text, by, to, at }] (últimos 40),
//   walk { by, start, end, place, name, reward { coins, item?, sticker?, card?, food? } }, walkDay, postcards [{ text, place, at, by }],
//   stickers { s<i>: n }, missions { day, done { id: uid } }, city { name, lat, lng },
//   1.33.0: house { bano|cuarto|jardin: cuándo se compró }, rooms { <cuarto>: { pared, piso } } (la Sala usa wear),
//   place { <cuarto>: { <cosa>: [dx, dy, volteada 0|1] } } (lo acomodado; la Sala, mientras nadie la acomode, usa wear),
//   1.38.0: fix { sala: { cama, plato }, cuarto: { camagrande }: [dx, dy] } (la cama y el plato movidos con «Acomodar») }
// Monedas = 10 por cada día que comió (los dos hicieron algo) + bonus − spent (son de los dos).
import { setDoc, updateDoc, increment, deleteField } from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-firestore.js';
import { $, S, esc, picon, paint, onShow, on, expose, toast, syncBack, warn, openSheet, closeSheet, write, ref, today, dayKey, todayKey, parseDate, nameOf, partnerUid,
         plural, uid, celebrate, go, ask, fmtMoney, gateOn, weekKey } from './core.js';
import { bothDid, didSomething, streak } from './home.js';
import { backBar } from './lists.js';
import { sceneSVG, petSVG, itemSVG, ITEMS, CLOTH_SLOTS, ROOM_SLOTS, LEGACY_ROOM, timeOfDay, HOUSE, DECO_SLOTS, plotSVG, clampDeco, decoTransform, isWallSlot, WALL_K,
         FIXED, moveTransform, petZones, clampPet, petPlace, BIG_EXT } from './pet-art.js';
import { FOODS, SEEDS, FAV_POOL_OLD, KIND_HINT, WALKS, PLACES, POSTCARDS, STICKERS, MISSIONS_US, MISSIONS_CARE, MISSION_COINS } from './pet-data.js';
import { GAMES, playGame } from './pet-games.js';
import { arrowsVisible, arrowsWrapped } from './arrows.js';
import { busVisible, busWrapped } from './bus.js';
import { xmasSeason } from './season.js';
import { notify, meForPartner } from './push.js';
// La parada (bus.js), igual: envuelta si todavía no la abre
const frutaRow = () => !gateOn('s-fruta') ? '' : `<div class="pet-game"><span class="pet-game-ic">🍍</span><div class="grow"><b>Pura fruta</b><span class="tiny muted" style="display:block">Junta 3 o más frutas tropicales. 100 niveles, reto del día y duelos</span></div><button class="btn small" onclick="go('s-fruta')">Jugar</button></div>`;
const busRow = () => !busVisible() || !gateOn('s-bus') && !busWrapped() ? '' : busWrapped()
  ? `<div class="pet-game gift-row"><span class="pet-game-ic">🎁</span><div class="grow"><b>Un juego sorpresa</b><span class="tiny muted" style="display:block">Está envuelto para ti</span></div><button class="btn small" onclick="unwrapGift('bus')">Abrir</button></div>`
  : `<div class="pet-game"><span class="pet-game-ic">🚏</span><div class="grow"><b>La parada</b><span class="tiny muted" style="display:block">Saca los vehículos y lleva a los pasajeros de su color. Niveles, reto del día y duelos</span></div><button class="btn small" onclick="go('s-bus')">Jugar</button></div>`;
// Flechas (arrows.js) también sale aquí; envuelto como regalo si la pareja aún no lo abre
const arrowsRow = () => !arrowsVisible() || !gateOn('s-arrows') && !arrowsWrapped() ? '' : arrowsWrapped()
  ? `<div class="pet-game gift-row"><span class="pet-game-ic">🎁</span><div class="grow"><b>Un juego sorpresa</b><span class="tiny muted" style="display:block">Está envuelto para ti</span></div><button class="btn small" onclick="unwrapGift('arrows')">Abrir</button></div>`
  : `<div class="pet-game"><span class="pet-game-ic">🏹</span><div class="grow"><b>Flechas</b><span class="tiny muted" style="display:block">Saca todas las flechas del tablero sin chocar. Niveles y reto del día</span></div><button class="btn small" onclick="go('s-arrows')">Jugar</button></div>`;

// [emoji, nombre, artículo]
export const SPECIES = [['🐱', 'gatito', 'un'], ['🐶', 'perrito', 'un'], ['🐰', 'conejito', 'un'], ['🦊', 'zorrito', 'un'], ['🐼', 'panda', 'un'],
  ['🐧', 'pingüino', 'un'], ['🐻', 'osito', 'un'], ['🐨', 'koala', 'un'], ['🐹', 'hámster', 'un'], ['🦦', 'nutria', 'una']];
// [días comidos para llegar, nombre de la etapa] (1.24.0: más cortas, para que el cambio se note)
export const STAGES = [[0, 'Huevo'], [3, 'Bebé'], [7, 'Pequeño'], [15, 'Grande'], [30, 'Adulto'], [60, 'Leyenda']];
const HATCH_AT = STAGES[1][0];

export const pet = () => S.data.pet.find(p => p.id === 'main') || null;
const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const pick = a => a[Math.floor(Math.random() * a.length)];
const hash = s => { let h = 2166136261; for (const c of String(s)) { h ^= c.codePointAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
const hhmm = t => new Date(t).toLocaleTimeString('es', { hour: 'numeric', minute: '2-digit' });
const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
const hrs = h => h < 1 ? ` min` : plural(Math.round(h * 10) / 10, 'hora', 'horas');
const de = s => /^el /i.test(s) ? 'del ' + s.slice(3) : 'de ' + s; // «volvió del parque», «de la playa»
const upd = patch => write(updateDoc(ref('pet', 'main'), patch));
// Días en que comió (los dos hicieron algo) desde que lo adoptaron
export function fedDays(p = pet()) {
  if (!p?.start) return 0;
  const keys = new Set([...S.data.moods, ...S.data.answers, ...S.data.thinks, ...S.data.daily, ...S.data.activity, ...(S.data.sorpresa || []), ...(S.data.diary || [])].map(x => x.id));
  let n = 0; for (const k of keys) if (k >= p.start && k <= todayKey() && bothDid(k)) n++;
  return n;
}
export function stageOf(n, p = pet()) {
  if (!p?.hatchedAt) return 0; // hasta que lo abran sigue siendo huevo
  let s = 1; STAGES.forEach(([min], i) => { if (i > 0 && n >= min) s = i; });
  return s;
}
const speciesName = e => SPECIES.find(s => s[0] === e)?.[1] || 'mascota';
export const petLabel = (p = pet()) => !p ? '' : !p.hatchedAt ? 'el huevo' : (p.name || `su ${speciesName(p.species)}`);
const Label = (p = pet()) => esc(cap(petLabel(p) || 'su mascota'));
export const petEmoji = (p = pet()) => !p ? '🥚' : !p.hatchedAt ? '🥚' : p.species;
// Ajustes del dueño (Administración → 🐾 Mascota, admin-pet.js, 1.25.0):
// pet.cfg = { decay (×, 0 = pausado), noSleep, alertAt, coinsDay, missionCoins, gameCap, walkMult, growBonus }
export const petCfg = (p = pet()) => p?.cfg || {};
export const COINS_PER_DAY = 10, GAME_CAP = 30;
export const coinsDay = (p = pet()) => petCfg(p).coinsDay ?? COINS_PER_DAY;
const gameCap = (p = pet()) => petCfg(p).gameCap ?? GAME_CAP;
const missionCoins = (p = pet()) => petCfg(p).missionCoins ?? MISSION_COINS;
const walkMult = (p = pet()) => petCfg(p).walkMult ?? 1;
export const coins = (p = pet()) => !p ? 0 : fedDays(p) * coinsDay(p) + (p.bonus || 0) - (p.spent || 0);

/* ---------- Necesidades ---------- */
// puntos que baja cada una por hora (comida: de lleno a vacío en ~25 h). Limpieza (1.34.0) solo cuenta si tienen Baño
const RATE = { food: 4, love: 3.5, fun: 3, clean: 2.5 };
const hasBath = p => !!p?.house?.bano;
const cleanLow = p => hasBath(p) && need('clean', p) < 25;
export function need(k, p = pet()) {
  const n = p?.needs?.[k]; if (!n) return 70;
  return Math.max(0, Math.min(100, Math.round(n.v - RATE[k] * (petCfg(p).decay ?? 1) * Math.max(0, (Date.now() - n.at) / 36e5))));
}
const setNeed = (k, v) => ({ [`needs.${k}`]: { v: Math.max(0, Math.min(100, Math.round(v))), at: Date.now() } });
let transient = null; // ánimo de un ratito: amor (acariciando) o comiendo
export function petMood(p = pet()) {
  if (transient && Date.now() < transient.until) return transient.mood;
  const h = new Date().getHours(), f = need('food', p), l = need('love', p), fu = need('fun', p);
  if (f < 25) return 'hambre';
  if (!petCfg(p).noSleep && (h >= 22 || h < 6)) return 'dormido';
  if (Math.min(l, fu) < 20) return 'triste';
  if (l < 35 || fu < 35 || (hasBath(p) && need('clean', p) < 20)) return 'aburrido';
  return 'feliz';
}
// Paseo y recados
const walkNow = (p = pet()) => p?.walk?.end ? p.walk : null;
const isAway = (p = pet()) => { const w = walkNow(p); return !!w && Date.now() < w.end; };
const isBack = (p = pet()) => { const w = walkNow(p); return !!w && Date.now() >= w.end; };
const letterForMe = (p = pet()) => { const m = p?.msgs?.[uid()]; return m && !m.readAt ? m : null; };
// Favorita de la semana (sale de la semana y la especie: igual en los dos teléfonos)
const favFood = (p = pet()) => { const wk = weekKey(today()), pool = wk < '2026-W50' ? FOODS.slice(0, FAV_POOL_OLD) : FOODS; return pool[hash(wk + (p?.species || '')) % pool.length]; };
// Cumplemes / cumpleaños (desde que nació)
function cumple(p = pet()) {
  if (!p?.hatchedAt) return null;
  const h = new Date(p.hatchedAt), t = today();
  if (t.getDate() !== h.getDate()) return null;
  const m = (t.getFullYear() - h.getFullYear()) * 12 + t.getMonth() - h.getMonth();
  return m <= 0 ? null : m % 12 === 0 ? { text: `cumple ${plural(m / 12, 'año', 'años')}` } : { text: `cumple ${plural(m, 'mes', 'meses')}` };
}

/* ---------- Clima de su ciudad (ventana de la casita) ---------- */
let wx = null, wxBusy = false;
function weatherFor(p = pet()) {
  const c = p?.city; if (!c) return null;
  const k = `${c.lat},${c.lng}`;
  if (!wx) try { wx = JSON.parse(localStorage.getItem('futari-petwx') || 'null'); } catch {}
  if (!wx || wx.k !== k || Date.now() - wx.at > 45 * 60e3) fetchWx(c, k);
  return wx?.k === k ? wx : null;
}
async function fetchWx(c, k) {
  if (wxBusy) return; wxBusy = true;
  try {
    const j = await (await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${c.lat}&longitude=${c.lng}&current=weather_code,temperature_2m&timezone=auto`)).json();
    if (j.current) { wx = { k, at: Date.now(), code: j.current.weather_code, temp: j.current.temperature_2m }; try { localStorage.setItem('futari-petwx', JSON.stringify(wx)); } catch {} redraw(); }
  } catch {} finally { setTimeout(() => { wxBusy = false; }, 60e3); }
}

/* ---------- Lo que pasa en la pareja le alegra el día ----------
   Cosas bonitas de las últimas 24 h (antojo cumplido, plata en la alcancía, algo de la bucket list, cupón cumplido,
   momento nuevo, peli vista juntos). Todo sale de los datos que ya existen; no se guarda nada nuevo. */
const DAY_MS = 864e5;
function happenings(since = 0) {
  const out = [], pn = id => nameOf(id).split(' ')[0];
  for (const c of S.data.cravings || []) if (c.done && c.doneAt > since) out.push({ at: c.doneAt, e: c.emoji || '🍓', joy: `¡Cumplieron el antojo de ${pn(c.by)}: ${c.text}! Hasta a mí se me antojó`, d: `${pn(c.doneBy)} le cumplió el antojo a ${pn(c.by)} (${c.text}) y me dio un poquito 😋` });
  for (const g of S.data.money || []) if (g.kind === 'goal') for (const l of g.log || []) if (l.amount > 0 && l.at > since) out.push({ at: l.at, e: '🐷', joy: `¡Metieron plata en «${g.name}»! Me encanta que ahorren`, d: `${l.auto ? 'Les sobró de la semana y' : `${pn(l.by)}`} metió ${fmtMoney(l.amount)} en la alcancía «${g.name}» 🐷` });
  for (const b of S.data.bucket || []) if (b.done && b.doneAt > since) out.push({ at: b.doneAt, e: '✨', joy: `¡Cumplieron «${b.text}» de su bucket list!`, d: `Cumplieron un sueño de la bucket list: ${b.text} ✨` });
  for (const c of S.data.coupons || []) if (c.doneAt > since) out.push({ at: c.doneAt, e: '🎟️', joy: 'Alguien cumplió un cupón. ¡Qué lindos!', d: `${pn(c.fromUid)} cumplió el cupón «${c.text}» 🎟️` });
  for (const m of S.data.moments || []) if (m.createdAt > since) out.push({ at: m.createdAt, e: '📸', joy: `Guardaron un momento nuevo: «${m.title}»`, d: `Guardaron un momento: ${m.title} 📸` });
  for (const c of S.data.cooked || []) if (c.at > since) out.push({ at: c.at, e: c.emoji || '🍳', joy: `Cocinaron ${c.name}. ¡Huele riquísimo!`, d: `Cocinaron ${c.name}${c.photo ? ' y le tomaron foto' : ''} 🍳` });
  for (const s of S.data.shows || []) if (s.seenAt > since) out.push({ at: s.seenAt, e: '🍿', joy: `Terminaron «${s.title}». ¿La próxima la veo con ustedes?`, d: `Terminaron de ver ${s.title} 🍿` });
  return out.sort((a, b) => b.at - a.at);
}
const joyNow = () => happenings(Date.now() - DAY_MS)[0] || null;

// Diario: lo que le ha pasado, contado por la mascota (se arma con los datos; lo más nuevo primero)
function diary(p = pet()) {
  if (!p?.hatchedAt) return [];
  const out = [], start = p.start || dayKey(new Date(p.hatchedAt));
  out.push({ at: p.hatchedAt, e: '🐣', d: `¡Nací! ${p.hatchedBy ? `${nameOf(p.hatchedBy).split(' ')[0]} me abrió` : 'Me abrieron'} y lo primero que vi fueron sus caras` });
  const keys = [...new Set([...S.data.moods, ...S.data.answers, ...S.data.thinks, ...S.data.daily, ...S.data.activity].map(x => x.id))].filter(k => k >= start && k <= todayKey() && bothDid(k)).sort();
  STAGES.forEach(([min, label], i) => { if (i > 1 && keys[min - 1]) out.push({ at: parseDate(keys[min - 1]).getTime() + 72e6, e: '🌱', d: `Crecí: ya soy ${label.toLowerCase()} (${min} días con ustedes)` }); });
  for (const c of p.postcards || []) out.push({ at: c.at, e: '🎒', d: c.text });
  for (const m of p.msgLog || []) out.push({ at: m.at, e: '💌', d: `Le llevé un recado de ${nameOf(m.by).split(' ')[0]} a ${nameOf(m.to).split(' ')[0]}` });
  for (const h of happenings(p.hatchedAt)) out.push(h);
  const st = streak(); if (st >= 7) out.push({ at: Date.now() - 1, e: '🔥', d: `¡Llevamos ${st} días seguidos juntos! Así da gusto` });
  return out.sort((a, b) => b.at - a.at).slice(0, 50);
}

/* ---------- Dibujo ---------- */
function look(p) {
  const n = fedDays(p) + (petCfg(p).growBonus || 0), st = stageOf(n, p);
  return { n, st, egg: !p?.hatchedAt, ready: !p?.hatchedAt && n >= HATCH_AT, mood: petMood(p), time: timeOfDay() };
}
/* ---------- Casa (1.33.0): cuartos y lo acomodado ---------- */
let roomSel = null; // cuarto que se está viendo (null = donde está: de noche duerme en el Cuarto si lo tienen)
// 1.39.0: ampliaciones por cuarto (pet.big.<cuarto> = 1..4): más ancho (BIG_EXT) y caben 4 cosas más por nivel
const BIG_PRICE = [120, 200, 300, 450];
const bigLvl = (p, r) => Math.max(0, Math.min(BIG_PRICE.length, Number(p?.big?.[r]) || 0));
const exOf = (p, r) => BIG_EXT[bigLvl(p, r)] || 0;
const roomMax = (p, r) => 16 + 4 * bigLvl(p, r); // 1.37.0: 16 (antes 12)
const hasRoom = (p, r) => r === 'sala' || !!p?.house?.[r];
const roomName = r => HOUSE.find(h => h[0] === r)?.[2] || 'Sala';
const laRoom = r => r === 'sala' ? 'la Sala' : `el ${roomName(r)}`;
function curRoom(p = pet()) {
  if (roomSel && hasRoom(p, roomSel)) return roomSel;
  return hasRoom(p, 'cuarto') && p?.hatchedAt && petMood(p) === 'dormido' ? 'cuarto' : 'sala';
}
const isDeco = it => DECO_SLOTS.includes(it?.slot);
function decoFor(p, room) {
  const pl = p?.place?.[room];
  if (pl) return Object.entries(pl).filter(([id]) => p.owned?.[id]).map(([id, v]) => ({ id, dx: Number(v?.[0]) || 0, dy: Number(v?.[1]) || 0, f: !!v?.[2] }));
  return room === 'sala' ? DECO_SLOTS.map(k => p?.wear?.[k]).filter(Boolean).map(id => ({ id, dx: 0, dy: 0, f: false })) : [];
}
const placeObj = list => Object.fromEntries(list.map(d => [d.id, [Math.round(d.dx), Math.round(d.dy), d.f ? 1 : 0]]));
const clampMove = (it, dx, dy) => { const p = pet(); return clampDeco(it.slot, dx, dy, exOf(p, ed?.room || curRoom(p))); };
// Al agregar algo, si ya hay otra cosa de su mismo lugar, se corre un poco para que no queden encimadas
function newSpot(it, list) {
  const n = list.filter(d => ITEMS.find(i => i.id === d.id)?.slot === it.slot).length;
  const [dx, dy] = clampMove(it, (n % 2 ? 1 : -1) * Math.ceil(n / 2) * 36, 0);
  return { id: it.id, dx, dy, f: false };
}
function petScene(p, size = '', room = curRoom(p)) {
  const L = look(p), cu = cumple(p);
  return sceneSVG({ species: p?.species, mood: L.mood, stage: L.st || 1, wear: p?.wear || {}, egg: L.egg, ready: L.ready, food: L.egg ? null : need('food', p),
    time: L.time, weather: weatherFor(p), xmas: document.body.classList.contains('xmas'), label: petLabel(p) || 'Su mascota',
    away: !L.egg && isAway(p), holding: !L.egg && (letterForMe(p) || isBack(p)) ? 'carta' : null, party: !!cu,
    room, roomWear: room === 'sala' ? {} : p?.rooms?.[room] || {}, deco: L.egg ? null : decoFor(p, room),
    dirty: hasBath(p) ? Math.max(0, (40 - need('clean', p)) / 40) : 0, shine: !!p?.bath?.at && Date.now() - p.bath.at < 36e5, garden: room === 'jardin' ? gardenLook(p) : null,
    fix: p?.fix?.[room] || {}, pos: L.egg ? null : walkPos(p, room), big: bigLvl(p, room), cam: camNow(p, room) })
    .replace('<svg ', `<svg class="pet-scene ${size}" `);
}
/* ---------- 📐 1.39.0: cuarto ampliado = más ancho que la pantalla ----------
   Se ve un pedazo de 200 de ancho (el viewBox empieza en cam.x, entre −ex y ex). La vista sigue a la mascota cuando camina,
   salvo si alguien la acaba de deslizar con el dedo (hold). No guarda nada. */
let cam = { room: null, x: 0, fx: 0, t0: 0, dur: 0, hold: 0, raf: 0 };
function camNow(p, room) {
  const ex = exOf(p, room);
  if (cam.room !== room) cam = { ...cam, room, x: Math.max(-ex, Math.min(ex, walk.room === room ? walk.x : 0)), t0: 0, dur: 0 };
  const left = cam.t0 + cam.dur * 1000 - Date.now(), x = left > 0 ? cam.fx + (cam.x - cam.fx) * (1 - left / (cam.dur * 1000)) : cam.x;
  return Math.max(-ex, Math.min(ex, x));
}
const camEls = () => document.querySelectorAll('.pet-stage .pet-scene[data-ex]:not([data-ex="0"])');
const setVB = (sv, x) => sv.setAttribute('viewBox', `${x.toFixed(1)} 0 200 200`);
function camTo(x, dur) {
  const p = pet(), ex = exOf(p, cam.room); if (!ex) return;
  x = Math.max(-ex, Math.min(ex, x)); const from = camNow(p, cam.room);
  if (Math.abs(x - from) < 1) return;
  cam = { ...cam, fx: from, x, t0: Date.now(), dur };
  cancelAnimationFrame(cam.raf);
  const step = () => { const v = camNow(pet(), cam.room); camEls().forEach(sv => setVB(sv, v)); if (Date.now() < cam.t0 + cam.dur * 1000) cam.raf = requestAnimationFrame(step); };
  cam.raf = requestAnimationFrame(step);
}
// Deslizar con el dedo (en la pantalla de la mascota y en «Acomodar»): x0 = dónde estaba la vista; dxPx = cuánto se movió el dedo
function camDrag(sv, x0, dxPx, ex) {
  const x = Math.max(-ex, Math.min(ex, x0 - dxPx * 200 / sv.getBoundingClientRect().width));
  setVB(sv, x); return x;
}
/* ---------- 🚶 1.38.0: la mascota camina por el cuarto ----------
   Según cómo está: dormida → a su cama (si hay), con hambre o comiendo → junto al plato, si no → pasea por el piso
   (un lugar al azar cada unos segundos). walk guarda dónde quedó; al volver a dibujar la escena sale ahí mismo. Caminar es
   una transición de CSS sobre .pa-walk, y en la mitad del camino se reordenan los muebles para que pase por delante o
   por detrás. No guarda nada. */
let walk = { room: null, x: 0, y: 0, f: 0, bed: false, next: 0 };
const reduceMotion = () => matchMedia?.('(prefers-reduced-motion: reduce)').matches;
function walkGoal(p, room) {
  const z = petZones(room, p?.wear || {}, p?.fix?.[room] || {}, exOf(p, room)), m = petMood(p);
  if (m === 'amor' || stroke) return { x: walk.x, y: walk.y, stay: true }; // la están acariciando: se queda quieta
  if (m === 'dormido') return z.bed ? { x: z.bed.x, y: z.bed.y, bed: true } : { x: walk.x, y: walk.y, stay: true };
  if ((m === 'comiendo' || m === 'hambre') && z.bowl) return { ...z.bowl, bed: false };
  return null; // pasear
}
function walkPos(p, room) {
  if (walk.room !== room) {
    const g = walkGoal(p, room), z = petZones(room, p?.wear || {}, p?.fix?.[room] || {}, exOf(p, room));
    walk = { room, f: 0, next: Date.now() + 2500, t0: 0, dur: 0, ...(g || (z.bed && room === 'cuarto' ? { x: z.bed.x, y: z.bed.y, bed: true } : { x: 0, y: 0, bed: false })) };
  }
  // Si se vuelve a dibujar a media caminata, sale donde iba y sigue caminando lo que le falta
  const c = curPos();
  if (c !== walk) requestAnimationFrame(() => { const left = walk.t0 + walk.dur * 1000 - Date.now(); if (left > 30) moveEls(left / 1000, false); });
  return c;
}
function curPos() {
  const left = walk.t0 + walk.dur * 1000 - Date.now();
  if (left <= 60) return walk;
  const k = 1 - left / (walk.dur * 1000);
  return { ...walk, x: walk.fx + (walk.x - walk.fx) * k, y: walk.fy + (walk.y - walk.fy) * k, bed: false };
}
function walkTo(t, minDur = .5) {
  const cur = curPos(), dx = t.x - cur.x, dy = t.y - cur.y, d = Math.hypot(dx, dy);
  if (d < 1 && walk.bed === !!t.bed) return;
  const dur = Math.max(minDur, d / 32);
  walk = { ...walk, fx: cur.x, fy: cur.y, x: t.x, y: t.y, bed: !!t.bed, f: Math.abs(dx) > 3 ? (dx < 0 ? 1 : 0) : walk.f, t0: Date.now(), dur };
  moveEls(dur, true);
  if (Date.now() > cam.hold) camTo(t.x, dur); // la vista la sigue (cuarto ampliado)
}
function moveEls(dur, restackLater) {
  const z = petZones(walk.room, pet()?.wear || {}, pet()?.fix?.[walk.room] || {}, exOf(pet(), walk.room)), pl = petPlace(walk, z);
  for (const g of document.querySelectorAll('.pet-stage .pet-scene .pa-walk')) {
    void g.getBoundingClientRect(); // que tome primero la posición de ahora (si recién se dibujó) y así camine
    g.style.transition = `transform ${dur.toFixed(2)}s linear`; g.style.transform = pl.tf;
    const face = g.querySelector('.pa-face'); if (face) face.style.transform = `scaleX(${walk.f ? -1 : 1})`;
    g.classList.add('pa-walking'); clearTimeout(g._wt); g._wt = setTimeout(() => g.classList.remove('pa-walking'), dur * 1000);
    clearTimeout(g._rt); g._rt = setTimeout(() => restack(g, pl.b), restackLater ? dur * 500 : 0);
  }
}
// Pone delante o detrás de la mascota lo que corresponde (se mueven los demás, no ella, para no cortar su transición)
function restack(g, b) {
  const par = g.parentNode; if (!par) return;
  g.dataset.b = b;
  const all = [...par.children].filter(x => x.dataset?.b != null).sort((a, c) => Number(a.dataset.b) - Number(c.dataset.b) || (a === g ? 1 : c === g ? -1 : 0));
  let past = false;
  for (const x of all) { if (x === g) { past = true; continue; } if (past) par.appendChild(x); else par.insertBefore(x, g); }
}
function walkTick(now = false) {
  if (document.hidden || reduceMotion()) return;
  const p = pet(); if (!p?.hatchedAt || isAway(p) || !document.querySelector('.pet-stage .pet-scene .pa-walk')) return;
  const room = curRoom(p); walkPos(p, room);
  const g = walkGoal(p, room);
  if (g) { if (!g.stay) walkTo(g); return; }
  if (!now && Date.now() < walk.next) return;
  const z = petZones(room, p.wear || {}, p.fix?.[room] || {}, exOf(p, room)), m = petMood(p), lazy = m === 'triste' || m === 'aburrido';
  walk.next = Date.now() + (lazy ? 7000 : 3500) + Math.random() * 4000;
  if (room === 'cuarto' || !z.box) { if (z.bed) walkTo({ x: z.bed.x + (Math.random() - .5) * 50, y: z.bed.y, bed: true }, .8); return; }
  // Un lugar al azar del piso, no muy cerca de donde está; a veces se acerca al plato o a la cama
  let t, n = 0;
  do {
    const r = Math.random();
    t = r < .12 && z.bowl ? { ...z.bowl } : r < .2 && z.bed && room === 'sala' ? { x: z.bed.x, y: z.bed.y, bed: true }
      : clampPet(room, z.box[0] + Math.random() * (z.box[1] - z.box[0]), z.box[2] + Math.random() * (z.box[3] - z.box[2]), exOf(p, room));
  } while (++n < 6 && Math.hypot(t.x - walk.x, t.y - walk.y) < 25);
  walkTo(t);
}
setInterval(walkTick, 1000);
const roomNav = p => `<div class="chips scroll pet-rooms">${HOUSE.map(([k, e, n]) => hasRoom(p, k)
  ? `<button class="chip ${curRoom(p) === k ? 'on' : ''}" onclick="petRoom('${k}')">${e} ${n}</button>`
  : `<button class="chip locked" onclick="petBuyRoom('${k}')" aria-label="${n}: ampliar la casa">🔒 ${n}</button>`).join('')}</div>`;
function petRoom(k) {
  const p = pet(); if (!hasRoom(p, k)) { warn(`Cuarto sin comprar: ${k}`, 'pet: petRoom'); return petBuyRoom(k); }
  roomSel = k; render();
  if (curRoom(p) !== k) warn(`No cambió de cuarto: pidió ${k}, quedó ${curRoom(p)}`, 'pet: petRoom');
}
const NEEDS = [['food', '🍖', 'Comida'], ['love', '💕', 'Cariño'], ['fun', '🎈', 'Diversión'], ['clean', '🫧', 'Limpieza']];
const barsHTML = p => `<div class="pet-needs ${hasBath(p) ? 'four' : ''}">${NEEDS.filter(([k]) => k !== 'clean' || hasBath(p)).map(([k, e, l]) => { const v = need(k, p); return `<div class="pn" title="${l}: ${v}%"><span aria-hidden="true">${e}</span><div class="pn-bar ${v < 25 ? 'low' : ''}" role="progressbar" aria-label="${l}" aria-valuenow="${v}" aria-valuemin="0" aria-valuemax="100"><i style="width:${v}%"></i></div></div>`; }).join('')}</div>`;
function statusText(p) {
  const L = look(p), pn = esc(nameOf(partnerUid())), lb = Label(p);
  if (L.egg) return L.ready ? `¡${lb} se está moviendo! Tóquenlo para que nazca 🐣` : `Nace cuando hayan hecho algo los dos en Futari ${plural(HATCH_AT, 'día', 'días')} (${L.n}/${HATCH_AT})`;
  const m = letterForMe(p), w = walkNow(p), cu = cumple(p);
  if (m) return `💌 ${lb} tiene un recado de ${esc(nameOf(m.by))} para ti. ¡Tócalo!`;
  if (w && isBack(p)) return `🎒 ¡${lb} volvió ${esc(de(w.place))}! Trae algo para ustedes. ¡Tócalo!`;
  if (w) return `🎒 ${lb} está en ${esc(w.place)}. Vuelve a las ${hhmm(w.end)}`;
  if (cu) return `🎂 ¡Hoy ${lb} ${cu.text}! Denle cariño`;
  const mood = petMood(p), joy = joyNow();
  if (mood === 'hambre') return `${lb} tiene hambre 🍖 Dale algo de su despensa`;
  if (mood === 'dormido') return `${lb} está durmiendo 💤`;
  if (mood === 'triste') return `${lb} está triste 🥺 Necesita cariño y jugar un rato`;
  if (cleanLow(p)) return `${lb} está sucio 🫧 Báñenlo en el Baño`;
  if (mood === 'aburrido') return need('love', p) < need('fun', p) ? `${lb} quiere cariño: acarícienlo 🤲` : `${lb} está aburrido: jueguen o sáquenlo de paseo 🎈`;
  if (joy) return `${joy.e} ${esc(joy.joy)}`;
  const mine = p.msgs?.[partnerUid()];
  if (mine?.by === uid()) return mine.readAt ? `✓ ${lb} ya le entregó tu recado a ${pn}` : `💌 ${lb} está esperando para darle tu recado a ${pn}`;
  return `${lb} está feliz 😊`;
}
function progress(p) {
  const { n, st, ready } = look(p);
  const goal = st === 0 ? HATCH_AT : STAGES[st + 1]?.[0], prevMin = st === 0 ? 0 : STAGES[st][0];
  const pct = goal ? Math.max(0, Math.min(100, Math.round((n - prevMin) / (goal - prevMin) * 100))) : 100;
  return goal ? `<div class="pet-bar" role="progressbar" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100"><i style="width:${pct}%"></i></div>
      <p class="tiny muted center" style="margin:0">${st === 0 ? (ready ? 'Ya puede nacer' : `Nace a los ${plural(HATCH_AT, 'día', 'días')} (${n}/${HATCH_AT})`) : `${plural(Math.max(1, goal - n), 'día', 'días')} juntos más para ser ${STAGES[st + 1][1].toLowerCase()}`}</p>`
    : '<p class="tiny muted center" style="margin:0">Llegó a la etapa máxima 👑</p>';
}
const todayRow = () => {
  const partner = partnerUid(); if (!partner) return '';
  const done = id => didSomething(todayKey(), id);
  return `<div class="pet-today"><span class="${done(uid()) ? 'ok' : ''}">${done(uid()) ? '✅' : '⏳'} Tú</span><span class="${done(partner) ? 'ok' : ''}">${done(partner) ? '✅' : '⏳'} ${esc(nameOf(partner))}</span></div>`;
};

/* ---------- Misiones del día ---------- */
function missions(p = pet()) {
  const tk = todayKey(), h = hash(tk);
  // Las 2 misiones nuevas (1.47.0) entran desde el 11/12/2026, para no cambiar la misión de un día ya empezado
  const US = tk < '2026-12-11' ? MISSIONS_US.slice(0, 8) : MISSIONS_US;
  const list = [US[h % US.length], MISSIONS_CARE[(h >>> 4) % MISSIONS_CARE.length]];
  const c = { tk, me: uid(), p: partnerUid(), S, pet: p, day: t => !!t && dayKey(new Date(t)) === tk };
  const done = p?.missions?.day === tk ? p.missions.done || {} : {};
  return list.map(m => ({ ...m, ok: !!c.p && !!m.check(c), claimed: done[m.id] }));
}
function missionsHTML(p) {
  const ms = missions(p);
  return `<div class="glass stack pet-missions" style="gap:8px"><div class="row"><span class="label">⭐ Misiones de hoy</span><span class="tiny muted">🪙 ${missionCoins(p)} cada una</span></div>
    ${ms.map(m => `<div class="pm ${m.claimed ? 'done' : m.ok ? 'ready' : ''}"><span class="e">${m.e}</span><span class="grow small">${esc(m.text)}</span>
      ${m.claimed ? '<span class="tiny">✅ Listo</span>' : m.ok ? `<button class="btn small" onclick="petMission('${m.id}')">Cobrar</button>` : '<span class="tiny muted">Pendiente</span>'}</div>`).join('')}</div>`;
}
function petMission(id) {
  const p = pet(), m = missions(p).find(x => x.id === id); if (!m || !m.ok || m.claimed) return;
  const tk = todayKey(), done = p.missions?.day === tk ? { ...(p.missions.done || {}) } : {};
  done[id] = uid();
  upd({ missions: { day: tk, done }, bonus: increment(missionCoins(p)) });
  celebrate(); toast(`⭐ ¡Misión cumplida! +${missionCoins(p)} 🪙`);
}

/* ---------- Inicio compacto (1.46.0): la mascota chiquita al lado del contador ---------- */
export function petMini() {
  const p = pet();
  if (!p) return `<button class="pet-mini" onclick="go('s-pet')" aria-label="Su mascota"><span class="pm-egg">🥚</span><span class="pm-info"><b class="small">Su mascota</b><span class="tiny muted">Adopten un huevo</span></span></button>`;
  setTimeout(migrate, 0);
  const L = look(p), fn = L.egg ? (L.ready ? 'hatchPet()' : "go('s-pet')") : "petTap('card')";
  return `<button class="pet-mini" onclick="${fn}" aria-label="Abrir a ${Label(p)}"><span class="pm-scene">${petScene(p)}</span>
    <span class="pm-info"><b class="small">${L.egg ? '🥚 Su huevo' : `${p.species} ${esc(p.name || 'Su mascota')}`}</b>${L.egg ? '' : barsHTML(p)}<span class="tiny muted pm-st">${statusText(p)}</span></span></button>`;
}

/* ---------- Tarjeta de Inicio ---------- */
export function petCard() {
  const p = pet();
  if (!p) return `<div class="glass stack pet-card"><div class="row"><span class="label">🥚 Su mascota</span></div>
    <div class="pet-stage">${sceneSVG({ egg: true, time: timeOfDay(), label: 'Huevo' }).replace('<svg ', '<svg class="pet-scene" ')}</div>
    <p class="small muted center" style="margin:0">Adopten un huevo: nace a los pocos días que los dos hagan algo en Futari. Después lo cuidan, lo visten, le decoran su casita y lo sacan de paseo.</p>
    <button class="btn" onclick="adoptPet()">🥚 Adoptar un huevo</button></div>`;
  setTimeout(migrate, 0);
  const L = look(p), s = streak();
  if (L.egg) return `<div class="glass stack pet-card"><div class="row"><span class="label">🥚 Su huevo</span>${s ? `<span class="pill">🔥 ${s}</span>` : ''}</div>
    <button class="pet-stage" onclick="${L.ready ? 'hatchPet()' : 'eggTalk()'}" aria-label="${L.ready ? 'Abrir el huevo' : 'Huevo'}">${petScene(p)}<div class="pet-talk" id="petTalk">${talkTxt()}</div></button>
    <p class="small center" style="margin:0">${statusText(p)}</p>${todayRow()}${progress(p)}</div>`;
  const ms = missions(p), left = ms.filter(m => !m.claimed).length, ready = ms.some(m => m.ok && !m.claimed);
  const act = (e, l, fn) => `<button class="pet-act" onclick="${fn}"><span>${e}</span><small>${l}</small></button>`;
  return `<div class="glass stack pet-card"><div class="row"><span class="label">${p.species} ${esc(p.name || 'Su mascota')}</span>
      <span class="pill">${esc(STAGES[L.st][1])}${s ? ` · 🔥 ${s}` : ''} · ${picon('coin', 'pi sm')} ${coins(p)}</span></div>
    <button class="pet-stage" onclick="petTap('card')" aria-label="Abrir a ${Label(p)}">${petScene(p)}<div class="pet-talk" id="petTalk">${talkTxt()}</div></button>
    ${barsHTML(p)}
    <p class="small center" style="margin:0">${statusText(p)}</p>
    <div class="pet-actions">${act('🍖', 'Comer', "openPet('casita')")}${act('💌', 'Recado', 'petLetterAsk()')}${act('🎒', 'Paseo', 'petWalkAsk()')}${act('🏠', 'Casita', "openPet('casita')")}</div>
    ${left ? `<button class="link" style="align-self:center" onclick="openPet()">${ready ? '⭐ ¡Hay una misión lista para cobrar!' : `⭐ ${plural(left, 'misión', 'misiones')} para hoy`}</button>` : ''}</div>`;
}

/* ---------- Pantalla de la mascota ---------- */
let tab = 'casita', shopCat = 'comida', slotSel = 'head';
function openPet(t) { if (t) tab = t === 'vestir' ? 'casita' : t; go('s-pet'); }
function petTab(t) { tab = t; render(); }
function petSlot(s) { slotSel = s; render(); }
function petShop(c) { tab = 'tienda'; if (c) shopCat = c; if (!$('s-pet').classList.contains('active')) go('s-pet'); else render(); }
function petShopCat(c) { shopCat = c; render(); }
const PHRASES = ['¡Hola! 💕', '¿Jugamos? 🎈', 'Los quiero mucho 💞', '¿Ya se dijeron que se quieren? 💌', '¡Hoy es un buen día! ☀️', '¿Me sacan de paseo? 🎒', 'Pásame el dedito por la cabeza 🤲', '¿Me compran algo bonito? 🛍️'];
// Globito de lo que dice: dura unos segundos aunque la pantalla se vuelva a dibujar (al guardar algo)
let talkNow = null;
const talkTxt = () => talkNow && Date.now() < talkNow.until ? esc(talkNow.t) : '';
function say(t) {
  talkNow = { t, until: Date.now() + 3200 };
  for (const el of [$('petTalk2'), $('petTalk')]) { if (!el) continue; el.textContent = t; el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop'); }
  setTimeout(() => { if (talkNow && Date.now() >= talkNow.until) for (const el of [$('petTalk2'), $('petTalk')]) if (el) el.textContent = ''; }, 3300);
}
function hop() { document.querySelectorAll('.pet-stage .pa-pet').forEach(sv => { sv.classList.remove('pa-hop'); void sv.getBoundingClientRect(); sv.classList.add('pa-hop'); }); }
function redraw() { render(); window.rerenderHome?.(); }
// Tocar la mascota: recado, recuerdo del paseo, nacer… o decir algo
let lastPetGesture = 0;
function petTap(where) {
  if (Date.now() - lastPetGesture < 500) return; // venía de acariciarla
  const p = pet(); if (!p) return;
  if (!p.hatchedAt) return look(p).ready ? hatchPet() : eggTalk();
  if (letterForMe(p)) return openLetter();
  if (isBack(p)) return claimWalk();
  if (where === 'card') return openPet();
  if (isAway(p)) return say(`Volvió a salir… regresa a las ${hhmm(p.walk.end)} 🎒`);
  hop(); navigator.vibrate?.(12); say(petMood(p) === 'hambre' ? 'Tengo hambre… 🥺' : pick(PHRASES));
}
// Acariciar: pasar el dedo sobre la mascota en su pantalla (en Inicio no, para que la página se pueda desplazar)
let stroke = null, lastLoveWrite = 0;
function bindPetting() {
  const el = document.querySelector('#s-pet .pet-stage.touch'); if (!el || el._pt) return; el._pt = 1;
  // 1.39.0: en un cuarto ampliado, el dedo sobre la mascota la acaricia y en otra parte desliza la vista
  let pan = null;
  el.addEventListener('pointerdown', e => {
    const sv = el.querySelector('.pet-scene'), ex = Number(sv?.dataset.ex) || 0;
    if (ex && !e.target.closest?.('.pa-walk')) { pan = { sv, ex, x: e.clientX, x0: camNow(pet(), curRoom(pet())), moved: false }; return; }
    stroke = { x: e.clientX, y: e.clientY, d: 0, done: false };
  });
  el.addEventListener('pointermove', e => {
    if (pan) {
      if (!pan.moved && Math.abs(e.clientX - pan.x) < 6) return;
      pan.moved = true; cancelAnimationFrame(cam.raf);
      cam = { ...cam, x: camDrag(pan.sv, pan.x0, e.clientX - pan.x, pan.ex), t0: 0, dur: 0, hold: Date.now() + 8000 };
      lastPetGesture = Date.now(); // que soltar el dedo no cuente como tocarla
      return;
    }
    if (!stroke) return;
    stroke.d += Math.hypot(e.clientX - stroke.x, e.clientY - stroke.y); stroke.x = e.clientX; stroke.y = e.clientY;
    if (stroke.d > 130 && !stroke.done) { stroke.done = true; lastPetGesture = Date.now(); petted(); }
  });
  for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) el.addEventListener(ev, () => { if (stroke?.done || pan?.moved) lastPetGesture = Date.now(); stroke = null; pan = null; });
}
function petted() {
  const p = pet(); if (!p?.hatchedAt || isAway(p) || letterForMe(p) || isBack(p)) return;
  transient = { mood: 'amor', until: Date.now() + 2600 }; redraw(); setTimeout(redraw, 2700);
  navigator.vibrate?.([8, 45, 8, 45, 8]); say(pick(['Prrr… 💕', '¡Me encanta! 🥰', '¡Más, más!', 'Los quiero mucho 💞', 'Ahí, ahí… 😌']));
  const tk = todayKey(), patch = {};
  if (Date.now() - lastLoveWrite > 20000) { lastLoveWrite = Date.now(); Object.assign(patch, setNeed('love', need('love', p) + 15)); }
  if (p.petDay?.[uid()] !== tk) patch[`petDay.${uid()}`] = tk;
  if (Object.keys(patch).length) upd(patch);
}
// Darle de comer desde la despensa
function pantryHTML(p) {
  const pt = p.pantry || {}, have = FOODS.filter(f => pt[f[0]] > 0), fav = favFood(p), found = p.favFound?.[weekKey(today())];
  return `<div class="pet-pantry">${have.length ? have.map(f => `<button class="pfood" onclick="petFeed('${f[0]}')" aria-label="Darle ${esc(f[2])}"><span>${f[1]}</span><small>${pt[f[0]]}</small></button>`).join('')
      : '<span class="small muted" style="align-self:center">La despensa está vacía</span>'}<button class="pfood add" onclick="petShop('comida')" aria-label="Comprar comida"><span>🛒</span><small>Comprar</small></button></div>
    <p class="tiny muted center" style="margin:0">${found ? `⭐ Su favorita de esta semana: ${fav[1]} ${esc(fav[2])} (la descubrió ${found === uid() ? 'usted' : esc(nameOf(found))})` : `🤔 Esta semana se le antoja ${KIND_HINT[fav[5]]}… ¿cuál será su favorita?`}</p>`;
}
function petFeed(id) {
  const p = pet(), f = FOODS.find(x => x[0] === id); if (!p || !f || !(p.pantry?.[id] > 0)) return;
  if (isAway(p)) return toast(`${cap(petLabel(p))} está de paseo`);
  const cur = need('food', p); if (cur >= 96) return say('¡Estoy llenito! 😌');
  const tk = todayKey(), wk = weekKey(today()), fav = favFood(p)[0] === id;
  const patch = { [`pantry.${id}`]: increment(-1), ...setNeed('food', cur + f[4] * (fav ? 1.5 : 1)), fedLog: { day: tk, n: (p.fedLog?.day === tk ? p.fedLog.n : 0) + 1 } };
  let first = false;
  if (fav) { Object.assign(patch, setNeed('love', need('love', p) + 10)); if (!p.favFound?.[wk]) { first = true; patch[`favFound.${wk}`] = uid(); patch.bonus = increment(15); } }
  upd(patch);
  flyFood(f[1]); transient = { mood: 'comiendo', until: Date.now() + 1800 }; walkTick(true); setTimeout(redraw, 650); setTimeout(redraw, 1900);
  navigator.vibrate?.([10, 40, 10]);
  if (fav) { celebrate('hearts'); setTimeout(() => say(first ? `¡${f[2]}! ¡Es mi favorita! 😍 +15 🪙` : '¡Mi favorita! 😍'), 700); }
  else setTimeout(() => say(pick(['¡Ñam! 😋', '¡Qué rico!', 'Gracias 💕', '¡Más, porfa!'])), 700);
}
function flyFood(e) {
  const st = document.querySelector('#s-pet.active .pet-stage') || document.querySelector('.pet-card .pet-stage'); if (!st) return;
  const s = document.createElement('span'); s.className = 'pet-fly'; s.textContent = e; st.appendChild(s); setTimeout(() => s.remove(), 900);
}

/* ---------- Recados ---------- */
function petLetterAsk() {
  const p = pet(); if (!p?.hatchedAt) return;
  const pn = esc(nameOf(partnerUid())), mine = p.msgs?.[partnerUid()];
  openSheet(`<div class="stack"><h2>💌 Recado para ${pn}</h2>
    <p class="small muted" style="margin:-6px 0 0">${Label(p)} se lo guarda y se lo entrega cuando ${pn} abra Futari.${mine && !mine.readAt && mine.by === uid() ? ' Si escribes otro, reemplaza el que todavía no ha leído.' : ''}</p>
    <textarea id="plText" maxlength="240" rows="4" placeholder="Ej: Te amo. Te espero con café ☕"></textarea>
    <button class="btn" onclick="petLetterSend()">💌 Dárselo a ${Label(p)}</button></div>`);
  setTimeout(() => $('plText')?.focus(), 150);
}
function petLetterSend() {
  const t = $('plText')?.value.trim(), to = partnerUid(), p = pet(); if (!t) return toast('Escribe el recado'); if (!to || !p) return;
  const log = [...(p.msgLog || []), { text: t, by: uid(), to, at: Date.now() }].slice(-40);
  upd({ [`msgs.${to}`]: { text: t, by: uid(), at: Date.now() }, msgLog: log });
  closeSheet(); celebrate('hearts'); toast(`${cap(petLabel(p))} lleva tu recado 💌`);
  notify('pet', { title: `💌 ${cap(petLabel(p))} tiene un recado para ti`, body: `De ${meForPartner()}. Ábrelo en su casita`, url: './?open=petcasa', tag: 'pet-letter' });
}
function openLetter() {
  const p = pet(), m = letterForMe(p); if (!m) return;
  openSheet(`<div class="stack center pet-letter"><div class="pl-env" aria-hidden="true">💌</div>
    <p class="tiny muted" style="margin:0">${Label(p)} te trae un recado de ${esc(nameOf(m.by))}</p>
    <div class="pl-paper">${esc(m.text)}</div><span class="tiny muted">${new Date(m.at).toLocaleString('es', { weekday: 'long', hour: 'numeric', minute: '2-digit' })}</span>
    <button class="btn" onclick="closeSheet();petLetterAsk()">💌 Responder con otro recado</button><button class="link" onclick="closeSheet()">Cerrar</button></div>`);
  upd({ [`msgs.${uid()}.readAt`]: Date.now() });
  celebrate('hearts'); navigator.vibrate?.([10, 60, 10]);
}

/* ---------- Paseos ---------- */
function petWalkAsk() {
  const p = pet(); if (!p?.hatchedAt) return;
  if (isAway(p)) return toast(`${cap(petLabel(p))} ya está de paseo: vuelve a las ${hhmm(p.walk.end)}`);
  if (isBack(p)) return claimWalk();
  if (need('food', p) < 15) return toast(`${cap(petLabel(p))} tiene mucha hambre para salir. Denle de comer primero 🍖`);
  openSheet(`<div class="stack"><h2>🎒 Sacar a ${Label(p)} de paseo</h2>
    <p class="small muted" style="margin:-6px 0 0">Vuelve con monedas y, a veces, una postal, un sticker para su álbum, comida o algo que no se vende en la tienda.</p>
    ${WALKS.map(([h, n, c], i) => `<button class="result-row" onclick="petWalk(${i})"><span class="e">${['🌿', '🗺️', '🏔️'][i]}</span><span class="grow"><b>${n}</b><span class="tiny muted" style="display:block">${hrs(h * walkMult(p))} · vuelve a las ${hhmm(Date.now() + h * walkMult(p) * 36e5)} · ~${c} 🪙</span></span></button>`).join('')}</div>`);
}
function petWalk(i) {
  const p = pet(); if (!p?.hatchedAt || walkNow(p)) return;
  const [h, name, cw, rareP, stickP] = WALKS[i];
  const pins = (S.data.pins || []).map(x => x.title).filter(Boolean);
  const place = pins.length && Math.random() < .45 ? pick(pins) : pick(PLACES);
  const rares = ITEMS.filter(x => x.rare && !p.owned?.[x.id]);
  const reward = { coins: cw + Math.floor(Math.random() * cw * .6) };
  if (rares.length && Math.random() * 100 < rareP) reward.item = pick(rares).id;
  if (Math.random() * 100 < stickP) reward.sticker = Math.floor(Math.random() * STICKERS.length);
  if (h >= 3 || Math.random() < .5) reward.card = pick(POSTCARDS).replace('{p}', place).replace('{P}', cap(place));
  if (Math.random() < .4) reward.food = pick(FOODS)[0];
  const now = Date.now(), end = now + h * walkMult(p) * 36e5;
  upd({ walk: { by: uid(), start: now, end, place, name, reward }, walkDay: todayKey() });
  closeSheet(); toast(`🎒 ${cap(petLabel(p))} salió a ${place}. Vuelve a las ${hhmm(end)}`);
  notify('pet', { title: `🎒 ${meForPartner()} sacó a ${cap(petLabel(p))} de paseo`, body: `Fue a ${place}. Vuelve a las ${hhmm(end)}`, url: './?open=petcasa', tag: 'pet-walk' });
}
function claimWalk() {
  const p = pet(), w = walkNow(p); if (!w || Date.now() < w.end) return;
  const r = w.reward || {}, it = r.item && ITEMS.find(x => x.id === r.item), stk = r.sticker != null && STICKERS[r.sticker], fd = r.food && FOODS.find(f => f[0] === r.food);
  const patch = { walk: deleteField(), ...setNeed('fun', need('fun', p) + 35), ...setNeed('food', need('food', p) - 10), ...(hasBath(p) ? setNeed('clean', need('clean', p) - 15) : {}) };
  if (r.coins) patch.bonus = increment(r.coins);
  if (it) patch[`owned.${it.id}`] = true;
  if (stk) patch[`stickers.s${r.sticker}`] = increment(1);
  if (fd) patch[`pantry.${fd[0]}`] = increment(1);
  if (r.card) patch.postcards = [...(p.postcards || []), { text: r.card, place: w.place, at: w.end, by: w.by }].slice(-60);
  upd(patch);
  celebrate(); navigator.vibrate?.([10, 50, 10, 50, 20]);
  openSheet(`<div class="stack center"><h2>🎒 ¡${Label(p)} volvió ${esc(de(w.place))}!</h2>
    ${r.card ? `<div class="pet-postcard"><span class="tiny muted">Postal ${esc(de(w.place))}</span><p>${esc(r.card)}</p></div>` : ''}
    <div class="pet-loot">${r.coins ? `<span>🪙 <b>+${r.coins}</b></span>` : ''}${stk ? `<span>${stk[0]} <b>Sticker: ${esc(stk[1])}</b></span>` : ''}${fd ? `<span>${fd[1]} <b>${esc(fd[2])}</b></span>` : ''}</div>
    ${it ? `<div class="pet-rare">${itemSVG(p.species, it)}<b>✨ ¡Encontró algo raro: ${esc(it.name)}!</b><span class="tiny muted">No se vende en la tienda</span><button class="btn small" onclick="petWear('${it.id}');closeSheet()">Ponérselo</button></div>` : ''}
    <button class="btn ghost" onclick="closeSheet()">¡Gracias, ${Label(p)}!</button></div>`);
}

/* ---------- Tienda, casita y ropa ---------- */
const seasonOk = it => !it.season || (it.season === 'xmas' && xmasSeason());
// ¿Está puesto? Lo que se acomoda y la pared/piso dependen del cuarto que se está viendo
function isOn(p, it, room = curRoom(p)) {
  if (isDeco(it)) return decoFor(p, room).some(d => d.id === it.id);
  if ((it.slot === 'pared' || it.slot === 'piso') && room !== 'sala') return p.rooms?.[room]?.[it.slot] === it.id;
  return p.wear?.[it.slot] === it.id;
}
function itemCard(p, it, mode) {
  const owned = p.owned?.[it.id], on = isOn(p, it);
  const sub = mode === 'wear' ? (on ? 'Puesto · tocar para quitar' : 'Ponérselo') : owned ? (on ? 'Puesto' : 'Ya es suyo') : it.rare ? '🔒 Solo en paseos' : !seasonOk(it) ? '🎄 Vuelve en Navidad' : `🪙 ${it.price}`;
  const fn = mode === 'wear' || owned ? `petWear('${it.id}')` : it.rare || !seasonOk(it) ? '' : `petBuy('${it.id}')`;
  return `<button class="pet-item ${on ? 'on' : ''} ${owned && mode !== 'wear' ? 'have' : ''} ${it.rare && !owned ? 'locked' : ''}" ${fn ? `onclick="${fn}"` : 'disabled'}>
    ${it.rare && !owned ? '<div class="pet-thumb q">?</div>' : itemSVG(p.species, it)}<b>${esc(it.rare && !owned ? '???' : it.name)}</b><small>${sub}</small>${it.season === 'xmas' ? '<i class="pi-tag">🎄</i>' : it.rare ? '<i class="pi-tag">✨</i>' : ''}</button>`;
}
function shopHTML(p) {
  const pt = p.pantry || {};
  let body = '';
  if (shopCat === 'comida') body = `<p class="small muted" style="margin:0">Cada uno llena distinto. Esta semana hay una favorita: llena más y le da cariño.</p>
    <div class="pet-items">${FOODS.map(([id, e, n, pr, fill]) => `<button class="pet-item" onclick="petBuyFood('${id}')"><span class="pf-e">${e}</span><b>${esc(n)}</b><small>🪙 ${pr} · llena ${fill}%${pt[id] ? ` · tienen ${pt[id]}` : ''}</small></button>`).join('')}</div>`;
  else {
    const slots = shopCat === 'ropa' ? CLOTH_SLOTS : ROOM_SLOTS, sec = (l, list) => `<span class="label">${l}</span><div class="pet-items">${list.map(i => itemCard(p, i, 'shop')).join('')}</div>`;
    body = (shopCat === 'casa' ? houseShopHTML(p) + bigShopHTML(p) : '') + slots.map(([k, l]) => sec(l, ITEMS.filter(i => i.slot === k && !i.zone))).join('');
    if (shopCat === 'casa') body += sec('🛁 Para el baño', ITEMS.filter(i => i.zone === 'bano')) + sec('🌳 Para el jardín', ITEMS.filter(i => i.zone === 'jardin'))
      + `<p class="tiny muted" style="margin:0">Lo que compras queda en el cuarto que estás viendo. Todo se puede poner en cualquier cuarto.</p>`;
  }
  return `<div class="seg">${[['comida', '🍖 Comida'], ['ropa', '👗 Ropa'], ['casa', '🏠 Casa']].map(([k, l]) => `<button class="${shopCat === k ? 'on' : ''}" onclick="petShopCat('${k}')">${l}</button>`).join('')}</div>
    <p class="tiny muted" style="margin:0">Las monedas son de los dos: ${coinsDay(p)} 🪙 por cada día que los dos hacen algo, hasta ${gameCap(p)} 🪙 al día jugando, ${missionCoins(p)} 🪙 por misión y lo que traiga de los paseos.</p>${body}`;
}
// Ampliar la casa (Tienda → Casa)
const roomThumb = (p, k) => sceneSVG({ species: p.species, mood: 'feliz', stage: 3, wear: Object.fromEntries(CLOTH_SLOTS.map(([c]) => [c, p.wear?.[c] || null])), room: k, deco: [], time: 'dia', label: roomName(k) })
  .replace('<svg ', '<svg class="pet-thumb" ');
const houseShopHTML = p => `<span class="label">🏠 Ampliar la casa</span><p class="tiny muted" style="margin:0">Cada cuarto tiene su pared, su piso y sus cosas. Se cambia de cuarto debajo de la casita.</p>
  <div class="pet-items">${HOUSE.slice(1).map(([k, e, n, pr]) => { const own = hasRoom(p, k);
    return `<button class="pet-item ${own ? 'have' : ''}" onclick="${own ? `petRoom('${k}');petTab('casita')` : `petBuyRoom('${k}')`}">${roomThumb(p, k)}<b>${e} ${n}</b><small>${own ? 'Ya es suyo · ir' : `🪙 ${pr}`}</small></button>`; }).join('')}</div>`;
// 📐 Ampliaciones (1.39.0): cada cuarto comprado crece hasta 4 veces (más ancho; se desliza con el dedo)
const bigShopHTML = p => `<span class="label">📐 Agrandar los cuartos</span><p class="tiny muted" style="margin:0">Cada ampliación hace el cuarto más ancho (se recorre deslizando el dedo) y caben 4 cosas más. Hasta ${BIG_PRICE.length} por cuarto.</p>
  <div class="stack" style="gap:8px">${HOUSE.filter(([k]) => hasRoom(p, k)).map(([k, e, n]) => { const l = bigLvl(p, k), pr = BIG_PRICE[l];
    return `<div class="pet-game"><span class="pet-game-ic">${e}</span><div class="grow"><b>${n}</b><span class="tiny muted" style="display:block">${l ? `Ampliado ${l} de ${BIG_PRICE.length} · ` : ''}caben ${roomMax(p, k)} cosas</span></div>
      ${pr ? `<button class="btn small" onclick="petBuyBig('${k}')">🪙 ${pr}</button>` : '<span class="tiny">✅ Al máximo</span>'}</div>`; }).join('')}</div>`;
async function petBuyBig(k) {
  const p = pet(); if (!p || !hasRoom(p, k)) return warn(`Ampliar sin cuarto: ${k}`, 'pet: petBuyBig');
  const l = bigLvl(p, k), pr = BIG_PRICE[l]; if (!pr) return toast(`${laRoom(k)} ya está al máximo`);
  const money = coins(p);
  if (money < pr) return warn(`Sin monedas para ampliar ${k}: tienen ${money}`, 'pet: petBuyBig'), toast(`Les faltan ${pr - money} 🪙 para agrandar ${laRoom(k).toLowerCase()}`);
  if (!(await ask(`¿Agrandar ${laRoom(k).toLowerCase()} (ampliación ${l + 1} de ${BIG_PRICE.length}) por ${pr} 🪙? Quedarían ${money - pr} 🪙.`, { ok: 'Agrandar' }))) return;
  upd({ spent: increment(pr), [`big.${k}`]: l + 1, lastBuy: { id: `big-${k}-${l + 1}`, by: uid(), at: Date.now() } });
  roomSel = k; tab = 'casita'; celebrate();
  toast(`📐 ¡${laRoom(k)} creció! Desliza el dedo sobre el cuarto para recorrerlo`);
  notify('pet', { title: `📐 ${meForPartner()} agrandó ${laRoom(k).toLowerCase()} de ${cap(petLabel(p))}`, body: 'Ahora es más grande y caben más cosas. ¡Vayan a verlo!', url: './?open=petcasa', tag: 'pet-buy' });
  window.scrollTo?.({ top: 0, behavior: 'smooth' });
}
async function petBuyRoom(k) {
  const p = pet(), r = HOUSE.find(h => h[0] === k); if (!p || !r || hasRoom(p, k)) return;
  const money = coins(p);
  if (money < r[3]) return warn(`Sin monedas para ${k}: tienen ${money}`, 'pet: petBuyRoom'), toast(`Les faltan ${r[3] - money} 🪙 para ${laRoom(k).toLowerCase()}. ¡Cuídenlo, jueguen y cumplan misiones!`);
  if (!(await ask(`¿Ampliar la casa con ${laRoom(k).toLowerCase()} por ${r[3]} 🪙? Quedarían ${money - r[3]} 🪙.`, { ok: 'Ampliar' }))) return;
  upd({ spent: increment(r[3]), [`house.${k}`]: Date.now(), lastBuy: { id: 'casa-' + k, by: uid(), at: Date.now() }, ...(k === 'bano' ? setNeed('clean', 100) : {}) });
  roomSel = k; tab = 'casita'; slotSel = 'adornos';
  celebrate(); toast(`¡${cap(petLabel(p))} tiene ${laRoom(k).toLowerCase()}! ${r[1]}`);
  notify('pet', { title: `🏠 ${meForPartner()} amplió la casa de ${cap(petLabel(p))}`, body: `Ahora tiene ${laRoom(k).toLowerCase()} ${r[1]} ¡Vayan a verlo!`, url: './?open=petcasa', tag: 'pet-buy' });
  window.scrollTo?.({ top: 0, behavior: 'smooth' });
}
function casitaHTML(p) {
  const wear = p.wear || {}, room = curRoom(p), rw = room === 'sala' ? wear : p.rooms?.[room] || {}, placed = decoFor(p, room);
  const here = room === 'sala' ? ['pared', 'piso', 'ventana', 'cama', 'alfombra'] : room === 'jardin' ? [] : ['pared', 'piso'];
  const roomChips = [['adornos', 'Muebles y adornos'], ...ROOM_SLOTS.filter(([k]) => here.includes(k))];
  if (!CLOTH_SLOTS.some(s => s[0] === slotSel) && !roomChips.some(s => s[0] === slotSel)) slotSel = 'adornos';
  const all = [...CLOTH_SLOTS, ...roomChips], mine = slotSel === 'adornos' ? ITEMS.filter(i => isDeco(i) && p.owned?.[i.id]) : ITEMS.filter(i => i.slot === slotSel && p.owned?.[i.id]);
  const mark = k => k === 'adornos' ? (placed.length ? ` · ${placed.length}` : '') : (CLOTH_SLOTS.some(s => s[0] === k) || here.slice(2).includes(k) ? wear[k] : rw[k]) ? ' ✓' : '';
  const chip = ([k, l]) => `<button class="chip ${slotSel === k ? 'on' : ''}" onclick="petSlot('${k}')">${l}${mark(k)}</button>`;
  const [, e, n] = HOUSE.find(h => h[0] === room);
  return `<span class="label">👗 Ropa</span><div class="chips scroll">${CLOTH_SLOTS.map(chip).join('')}</div>
    <div class="row"><span class="label">${e} ${n}${bigLvl(p, room) ? ` · 📐 ${bigLvl(p, room)}` : ''}</span><span class="row" style="gap:6px">${BIG_PRICE[bigLvl(p, room)] ? `<button class="btn ghost small" onclick="petBuyBig('${room}')" aria-label="Agrandar ${esc(n)}">📐 Agrandar</button>` : ''}<button class="btn small" onclick="petArrange()">✋ Acomodar</button></span></div>
    <div class="chips scroll">${roomChips.map(chip).join('')}</div>
    ${slotSel === 'adornos' ? `<p class="tiny muted" style="margin:0">Toca para poner o quitar en ${laRoom(room).toLowerCase()} (${placed.length} de ${roomMax(p, room)}). Con «Acomodar» los mueves con el dedo.</p>` : ''}
    ${mine.length ? `<div class="pet-items">${mine.map(i => itemCard(p, i, 'wear')).join('')}</div>`
      : `<p class="empty">Todavía no tienen nada para «${esc(all.find(s => s[0] === slotSel)[1].toLowerCase())}». <button class="link" onclick="petShop('${CLOTH_SLOTS.some(s => s[0] === slotSel) ? 'ropa' : 'casa'}')">Ir a la tienda</button></p>`}
    ${CLOTH_SLOTS.some(([k]) => wear[k]) ? `<button class="link" style="align-self:center" onclick="petUndress()">Quitarle toda la ropa</button>` : ''}
    <div class="row" style="border-top:1px solid var(--line);padding-top:10px"><span class="small">🌦️ Clima en la ventana: <b>${p.city ? esc(p.city.name) : 'sin ciudad'}</b></span><button class="link" onclick="petCityAsk()">${p.city ? 'Cambiar' : 'Elegir ciudad'}</button></div>`;
}
async function petBuy(id) {
  const p = pet(), it = ITEMS.find(i => i.id === id); if (!p || !it || p.owned?.[id] || it.rare || !seasonOk(it)) return;
  const money = coins(p);
  if (money < it.price) return toast(`Les faltan ${it.price - money} 🪙. ¡Cuídenlo, jueguen y cumplan misiones!`);
  if (!(await ask(`¿Comprar ${it.name} por ${it.price} 🪙? Quedarían ${money - it.price} 🪙.`, { ok: 'Comprar' }))) return;
  // Lo de la casa queda en el cuarto que se está viendo (si cabe); la ropa y lo de la Sala, puesto como siempre
  const room = curRoom(p), patch = { spent: increment(it.price), [`owned.${id}`]: true, lastBuy: { id, by: uid(), at: Date.now() } };
  let put = true;
  if (isDeco(it)) { const list = decoFor(p, room); if (list.length < roomMax(p, room)) { list.push(newSpot(it, list)); patch[`place.${room}`] = placeObj(list); } else put = false; }
  else if ((it.slot === 'pared' || it.slot === 'piso') && room !== 'sala') patch[`rooms.${room}.${it.slot}`] = id;
  else patch[`wear.${it.slot}`] = id;
  upd(patch);
  celebrate(); toast(put ? `¡${it.name} para ${cap(petLabel(p))}! Ya está puesto${isDeco(it) || it.slot === 'pared' || it.slot === 'piso' ? ` en ${laRoom(room).toLowerCase()}` : ''}` : `¡${it.name} es suyo! ${laRoom(room)} ya está llena: quita algo para ponerlo`);
  notify('pet', { title: `💝 ${meForPartner()} le compró ${it.name.toLowerCase()} a ${cap(petLabel(p))}`, body: 'Ya lo tiene puesto. ¡Vayan a verlo!', url: './?open=petcasa', tag: 'pet-buy' });
  tab = 'casita'; slotSel = isDeco(it) ? 'adornos' : it.slot;
}
function petBuyFood(id) {
  const p = pet(), f = FOODS.find(x => x[0] === id); if (!p || !f) return;
  if (coins(p) < f[3]) return toast(`Les faltan ${f[3] - coins(p)} 🪙`);
  upd({ spent: increment(f[3]), [`pantry.${id}`]: increment(1) });
  navigator.vibrate?.(10); toast(`${f[1]} a la despensa (−${f[3]} 🪙)`);
}
function petWear(id) {
  const p = pet(), it = ITEMS.find(i => i.id === id); if (!p || !it || !p.owned?.[id]) return;
  const room = curRoom(p);
  if (isDeco(it)) {
    const list = decoFor(p, room), i = list.findIndex(d => d.id === id);
    if (i >= 0) list.splice(i, 1);
    else { if (list.length >= roomMax(p, room)) return toast(`En ${laRoom(room).toLowerCase()} caben ${roomMax(p, room)} cosas: quita alguna primero`); list.push(newSpot(it, list)); }
    upd({ [`place.${room}`]: placeObj(list) });
  } else if ((it.slot === 'pared' || it.slot === 'piso') && room !== 'sala') upd({ [`rooms.${room}.${it.slot}`]: p.rooms?.[room]?.[it.slot] === id ? null : id });
  else upd({ [`wear.${it.slot}`]: p.wear?.[it.slot] === id ? null : id });
  navigator.vibrate?.(10);
}

/* ---------- 🌱 Huerto del Jardín (1.34.0) ----------
   garden.g0..g2 = { s: semilla (SEEDS), at, w: días regada (el de sembrar cuenta), last: último día regada, by }.
   Está lista con w ≥ los días de su semilla. Si un día no la riegan se marchita (sed); con 2 días sin agua se seca. */
const PLOTS = 3;
const dayGap = (a, b) => Math.round((parseDate(b) - parseDate(a)) / 864e5);
function gardenPlots(p = pet()) {
  const tk = todayKey();
  return [...Array(PLOTS)].map((_, i) => {
    const g = p?.garden?.[`g${i}`], sd = g && SEEDS.find(s => s[0] === g.s);
    if (!sd) return { i, empty: true, stage: 0, state: 'ok' };
    const w = g.w || 0, ready = w >= sd[3], gap = Math.max(0, dayGap(g.last || tk, tk));
    const state = ready || !gap ? 'ok' : gap === 1 ? 'agua' : gap === 2 ? 'sed' : 'seca';
    return { i, g, sd, w, ready, gap, state, e: sd[1], stage: ready ? 3 : w >= Math.ceil(sd[3] / 2) ? 2 : 1 };
  });
}
const gardenLook = p => gardenPlots(p).map(x => x.empty ? {} : { stage: x.stage, e: x.e, state: x.state });
function gardenHTML(p) {
  const txt = x => x.empty ? 'Toca para sembrar' : x.state === 'seca' ? '🥀 Se secó · limpiar' : x.ready ? '¡Lista! Cosechar' : x.state === 'ok' ? `💧 Regada · ${x.w}/${x.sd[3]}`
    : x.state === 'sed' ? '🥵 Marchita: ¡regar!' : `Regar 💧 · ${x.w}/${x.sd[3]}`;
  return `<div class="pet-garden"><div class="row"><span class="label">🌱 Huerto</span><span class="tiny muted">Riéguenlo una vez al día</span></div>
    <div class="pg-plots">${gardenPlots(p).map(x => `<button class="pg-plot ${x.ready ? 'ready' : ''} ${x.state}" onclick="petPlot(${x.i})"><svg viewBox="-22 -36 44 44" aria-hidden="true">${plotSVG(x.empty ? {} : x)}</svg>
      <b>${x.empty ? 'Vacía' : esc(x.sd[2])}</b><small>${txt(x)}</small></button>`).join('')}</div></div>`;
}
function petPlot(i) {
  const p = pet(), x = gardenPlots(p)[i]; if (!p || !x) return;
  if (x.empty) return seedSheet(i);
  if (x.state === 'seca') { upd({ [`garden.g${i}`]: deleteField() }); return toast('Limpiaron la parcela. ¡A sembrar otra vez! 🌱'); }
  if (x.ready) {
    const f = FOODS.find(f => f[0] === x.sd[5]);
    upd({ [`garden.g${i}`]: deleteField(), [`pantry.${x.sd[5]}`]: increment(x.sd[6]), harvests: increment(1) });
    celebrate(); toast(`¡Cosecharon ${x.sd[6]} ${f?.[1] || x.sd[1]}! Ya están en la despensa`);
    notify('pet', { title: `🌱 ${meForPartner()} cosechó ${x.sd[2].toLowerCase()} del huerto`, body: 'Ya están en la despensa de su mascota', url: './?open=petcasa', tag: 'pet-garden' });
    return;
  }
  if (!x.gap) return toast(`Ya la regaron hoy 💧 Mañana otra vez (${x.w} de ${x.sd[3]} días)`);
  const w = x.w + 1;
  upd({ [`garden.g${i}.w`]: w, [`garden.g${i}.last`]: todayKey(), [`garden.g${i}.by`]: uid() });
  navigator.vibrate?.(10); toast(w >= x.sd[3] ? `💧 ¡Regada! Ya pueden cosechar ${x.sd[1]}` : `💧 Regada (${w} de ${x.sd[3]} días)`);
}
function seedSheet(i) {
  const money = coins(pet());
  openSheet(`<div class="stack"><h2>🌱 ¿Qué siembran?</h2><p class="small muted" style="margin:-6px 0 0">Hay que regarla una vez al día (cualquiera de los dos). Si un día se les olvida se marchita, y con dos días sin agua se seca.</p>
    <div class="alert-list">${SEEDS.map(([id, e, n, d, pr, , y]) => `<button class="result-row" onclick="petSow(${i},'${id}')"><span class="e">${e}</span><span class="grow">${esc(n)}<span class="tiny muted" style="display:block">${d} días regada · da ${y} ${e}</span></span><b class="small">🪙 ${pr}</b></button>`).join('')}</div>
    <p class="tiny muted" style="margin:0">Tienen ${money} 🪙. Lo que cosechan va a la despensa.</p></div>`);
}
function petSow(i, id) {
  const p = pet(), sd = SEEDS.find(s => s[0] === id); if (!p || !sd || p.garden?.[`g${i}`]) return closeSheet();
  if (coins(p) < sd[4]) return toast(`Les faltan ${sd[4] - coins(p)} 🪙`);
  upd({ spent: increment(sd[4]), [`garden.g${i}`]: { s: id, at: Date.now(), w: 1, last: todayKey(), by: uid() } });
  closeSheet(); navigator.vibrate?.(10); toast(`🌱 Sembraron ${sd[2].toLowerCase()}: ya quedó regada por hoy`);
}

/* ---------- 🫧 Bañarlo (1.34.0, en el Baño): tallar con el dedo, enjuagar con la regadera y secar con la toalla ---------- */
let bathing = false;
function petBath() {
  const p = pet(); if (!p?.hatchedAt || bathing || !hasBath(p)) return warn(bathing ? 'Baño ya abierto' : 'Bañar sin Baño o sin mascota', 'pet: petBath');
  if (isAway(p)) return toast(`${cap(petLabel(p))} está de paseo 🎒`);
  if (need('clean', p) >= 95) return say('¡Ya estoy limpiecito! ✨');
  bathing = true;
  const L = look(p), el = document.createElement('div');
  // Sin ropa (se la quita para bañarse); la mugre se va al enjuagarlo
  const bathScene = dirty => sceneSVG({ species: p.species, mood: 'feliz', stage: L.st || 1, wear: Object.fromEntries(CLOTH_SLOTS.map(([k]) => [k, null])), time: L.time, weather: weatherFor(p), room: 'bano',
    roomWear: p.rooms?.bano || {}, deco: decoFor(p, 'bano'), dirty, label: 'Baño', big: bigLvl(p, 'bano') }).replace('<svg ', '<svg class="pet-scene big" ');
  el.className = 'dialog pet-edit pet-bath'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', 'Bañarlo');
  el.innerHTML = `<div class="pe-top"><b>🫧 Bañar a ${Label(p)}</b><button class="g-x" data-v="0" aria-label="Salir">✕</button></div>
    <div class="pe-stage pb-stage">${bathScene(Math.max(0, (40 - need('clean', p)) / 40))}<canvas></canvas></div>
    <p class="pb-step"></p><div class="pb-bar"><i></i></div>
    <div class="g-btns"><button class="btn ghost" data-v="0">Salir</button></div>`;
  document.body.appendChild(el); syncBack();
  const stage = el.querySelector('.pb-stage'), cv = el.querySelector('canvas'), step = el.querySelector('.pb-step'), bar = el.querySelector('.pb-bar i');
  let phase = 'tallar', prog = 0, bubbles = [], drops = [], spark = [], finger = null, last = null, dist = 0, total = 0, raf = 0, done = false;
  const close = () => { bathing = false; cancelAnimationFrame(raf); el.classList.add('out'); setTimeout(() => { el.remove(); syncBack(); }, 160); };
  el.querySelectorAll('[data-v="0"]').forEach(b => b.onclick = close);
  const TXT = { tallar: '🧽 Tállalo con el dedo hasta llenarlo de espuma', enjuagar: '🚿 ¡Qué espuma! Ahora pasa la regadera para enjuagarlo', secar: '🧺 Sécalo con la toalla', listo: `✨ ¡${Label(p)} quedó brillando!` };
  const setPhase = ph => { if (ph === 'secar') stage.querySelector('svg').outerHTML = bathScene(0); phase = ph; prog = 0; dist = 0; step.textContent = TXT[ph]; bar.style.width = '0%'; navigator.vibrate?.([10, 30, 10]); };
  setPhase('tallar');
  // Coordenadas del dibujo (200 × 200); la mascota ocupa más o menos x 55–145, y 70–185
  let W = 0, H = 0, k = 1; const ctx = cv.getContext('2d');
  const size = () => { const r = stage.getBoundingClientRect(), dpr = Math.min(2, devicePixelRatio || 1); W = r.width; H = r.height; k = W / 200; cv.width = W * dpr; cv.height = H * dpr; ctx.setTransform(dpr * k, 0, 0, dpr * k, 0, 0); };
  size();
  const onPet = q => q.x > 52 && q.x < 148 && q.y > 66 && q.y < 188;
  const at = e => { const r = cv.getBoundingClientRect(); return { x: (e.clientX - r.left) / k, y: (e.clientY - r.top) / k }; };
  const move = e => {
    if (done || !finger) return; const q = at(e); finger = q;
    const d = last ? Math.hypot(q.x - last.x, q.y - last.y) : 0; last = q;
    if (phase === 'tallar' && onPet(q) && d > 0) { dist += d; if (dist > 7) { dist = 0; bubbles.push({ x: q.x + (Math.random() - .5) * 12, y: q.y + (Math.random() - .5) * 12, r: 4 + Math.random() * 6 }); total = bubbles.length; prog = Math.min(1, bubbles.length / 46); } }
    if (phase === 'enjuagar') { for (let n = 0; n < 2; n++) drops.push({ x: q.x + (Math.random() - .5) * 16, y: q.y + 6, v: 120 + Math.random() * 60 }); bubbles = bubbles.filter(b => Math.hypot(b.x - q.x, b.y - (q.y + 14)) > 20); prog = 1 - bubbles.length / Math.max(1, total); }
    if (phase === 'secar' && onPet(q)) { dist += d; prog = Math.min(1, dist / 700); if (Math.random() < .25) spark.push({ x: q.x + (Math.random() - .5) * 20, y: q.y + (Math.random() - .5) * 20, t: 0 }); }
    bar.style.width = Math.round(prog * 100) + '%';
    if (prog >= 1) {
      if (phase === 'tallar') setPhase('enjuagar');
      else if (phase === 'enjuagar') { bubbles = []; setPhase('secar'); }
      else if (phase === 'secar') finish();
    } else if (phase === 'enjuagar' && bubbles.length <= 2 && total) { bubbles = []; prog = 1; setPhase('secar'); }
  };
  cv.addEventListener('pointerdown', e => { e.preventDefault(); finger = at(e); last = finger; cv.setPointerCapture?.(e.pointerId); move(e); });
  cv.addEventListener('pointermove', move);
  const up = () => { finger = null; last = null; };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  cv.style.touchAction = 'none';
  const emo = (e, x, y, s) => { ctx.font = `${s}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(e, x, y); };
  let t0 = performance.now();
  const frame = now => {
    const dt = Math.min(.05, (now - t0) / 1000); t0 = now;
    ctx.clearRect(0, 0, 200, 200);
    for (const b of bubbles) { ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, 7); ctx.fillStyle = 'rgba(255,255,255,.82)'; ctx.fill(); ctx.strokeStyle = 'rgba(140,190,230,.9)'; ctx.lineWidth = .8; ctx.stroke();
      ctx.beginPath(); ctx.arc(b.x - b.r * .35, b.y - b.r * .35, b.r * .25, 0, 7); ctx.fillStyle = '#fff'; ctx.fill(); }
    for (const d of drops) { d.y += d.v * dt; ctx.fillStyle = 'rgba(95,168,255,.85)'; ctx.fillRect(d.x, d.y, 1.4, 4); }
    drops = drops.filter(d => d.y < 200);
    for (const s of spark) { s.t += dt; ctx.globalAlpha = Math.max(0, 1 - s.t * 1.5); emo('✨', s.x, s.y - s.t * 10, 9); ctx.globalAlpha = 1; }
    spark = spark.filter(s => s.t < .7);
    if (finger && !done) emo(phase === 'tallar' ? '🧽' : phase === 'enjuagar' ? '🚿' : '🧺', finger.x + 8, finger.y - 8, 18);
    raf = requestAnimationFrame(frame);
  };
  raf = requestAnimationFrame(frame);
  function finish() {
    done = true; step.textContent = TXT.listo; bar.style.width = '100%';
    for (let n = 0; n < 14; n++) spark.push({ x: 60 + Math.random() * 80, y: 80 + Math.random() * 90, t: -Math.random() * .4 });
    const cur = pet() || p;
    upd({ ...setNeed('clean', 100), ...setNeed('love', need('love', cur) + 10), bath: { at: Date.now(), by: uid() } });
    transient = { mood: 'amor', until: Date.now() + 4000 };
    celebrate(); setTimeout(close, 1600);
  }
}

/* ---------- ✋ Acomodar (1.33.0): mover con el dedo, voltear, quitar y agregar; se guarda al tocar «Listo» ---------- */
let ed = null;
function petArrange() {
  const p = pet(); if (!p?.hatchedAt || ed) return warn(ed ? 'Acomodar ya estaba abierto' : 'Acomodar sin mascota', 'pet: petArrange');
  const room = curRoom(p), orig = decoFor(p, room), fix0 = { ...(p.fix?.[room] || {}) };
  // fix: la cama y el plato (1.38.0), que se mueven pero no se voltean ni se quitan desde aquí
  const ex = exOf(p, room); // 1.39.0: cuarto ampliado: se desliza la vista arrastrando donde no hay nada
  ed = { room, items: orig.map(d => ({ ...d })), orig, sel: null, fix: { ...fix0 }, cam: camNow(p, room) };
  const el = document.createElement('div');
  el.className = 'dialog pet-edit'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', 'Acomodar');
  el.innerHTML = `<div class="pe-top"><b>✋ Acomodar · ${esc(roomName(room))}</b><button class="g-x" data-v="0" aria-label="Cancelar">✕</button></div>
    <div class="pe-stage"></div>
    <p class="pe-hint">Arrastra cada cosa con el dedo${FIXED[room] ? (room === 'sala' ? ', también la cama y el plato' : ', también la cama') : ''}. Toca una para voltearla o quitarla.${ex ? ' Arrastra donde no hay nada para recorrer el cuarto.' : ''}</p>
    <div class="pe-tools"><button class="btn ghost small" data-flip disabled>↔️ Voltear</button><button class="btn ghost small" data-del disabled>🗑️ Quitar</button><button class="btn ghost small" data-reset>↩️ Como estaba</button></div>
    <div class="pe-add-h"><b>＋ Agregar</b><span class="pe-count"></span></div><div class="pe-add"></div>
    <div class="g-btns"><button class="btn ghost" data-v="0">Cancelar</button><button class="btn" data-ok>Listo</button></div>`;
  document.body.appendChild(el); syncBack();
  const stage = el.querySelector('.pe-stage'), close = () => { ed = null; el.classList.add('out'); setTimeout(() => { el.remove(); syncBack(); }, 160); };
  const item = id => ITEMS.find(i => i.id === id);
  const draw = () => {
    const L = look(p);
    stage.innerHTML = sceneSVG({ species: p.species, mood: L.mood, stage: L.st || 1, wear: p.wear || {}, food: need('food', p), time: L.time, weather: weatherFor(p),
      label: 'Acomodar', room, roomWear: room === 'sala' ? {} : p.rooms?.[room] || {}, deco: ed.items, edit: true, sel: ed.sel, fix: ed.fix, big: bigLvl(p, room), cam: ed.cam }).replace('<svg ', '<svg class="pet-scene big" ');
    el.querySelector('[data-flip]').disabled = el.querySelector('[data-del]').disabled = !ed.sel || ed.sel.startsWith('fix:');
    el.querySelector('.pe-count').textContent = `${ed.items.length} de ${roomMax(p, room)}`;
    const free = ITEMS.filter(i => isDeco(i) && p.owned?.[i.id] && !ed.items.some(d => d.id === i.id));
    el.querySelector('.pe-add').innerHTML = free.length ? free.map(i => `<button class="pe-thumb" data-add="${i.id}" aria-label="Agregar ${esc(i.name)}">${itemSVG(p.species, i)}<small>${esc(i.name)}</small></button>`).join('')
      : `<p class="tiny muted" style="margin:0">Todo lo que tienen ya está aquí. Hay más en la tienda (Casa).</p>`;
  };
  // Arrastrar: se pasa del dedo a las coordenadas del dibujo (200 × 200)
  let drag = null;
  const pt = e => { const sv = stage.querySelector('svg'), m = sv.getScreenCTM().inverse(), q = sv.createSVGPoint(); q.x = e.clientX; q.y = e.clientY; return q.matrixTransform(m); };
  stage.addEventListener('pointerdown', e => {
    // La cama o el plato
    const fg = e.target.closest?.('[data-fix]');
    if (fg) {
      e.preventDefault(); const k = fg.dataset.fix, q = pt(e), [dx0, dy0] = (ed.fix[k] || [0, 0]).map(Number);
      drag = { fix: k, x0: q.x, y0: q.y, dx0, dy0, moved: false };
      if (ed.sel !== 'fix:' + k) { ed.sel = 'fix:' + k; draw(); }
      stage.setPointerCapture?.(e.pointerId); return;
    }
    const g = e.target.closest?.('[data-deco]'), d = g && ed.items.find(x => x.id === g.dataset.deco);
    if (!d) {
      if (ed.sel) { ed.sel = null; draw(); }
      if (ex) { drag = { pan: true, x: e.clientX, x0: ed.cam }; stage.setPointerCapture?.(e.pointerId); }
      return;
    }
    e.preventDefault(); const q = pt(e);
    drag = { d, g, x0: q.x, y0: q.y, dx0: d.dx, dy0: d.dy, moved: false };
    if (ed.sel !== d.id) { ed.sel = d.id; draw(); drag.g = stage.querySelector(`[data-deco="${d.id}"]`); }
    stage.setPointerCapture?.(e.pointerId);
  });
  stage.addEventListener('pointermove', e => {
    if (!drag) return;
    if (drag.pan) { ed.cam = camDrag(stage.querySelector('svg'), drag.x0, e.clientX - drag.x, ex); return; }
    if (drag.fix) {
      const q = pt(e), k = drag.fix, [dx, dy] = clampDeco(k, drag.dx0 + q.x - drag.x0, drag.dy0 + q.y - drag.y0, exOf(p, room));
      ed.fix[k] = [Math.round(dx), Math.round(dy)]; drag.moved = true;
      stage.querySelectorAll(`[data-fix="${k}"]`).forEach(g => g.setAttribute('transform', moveTransform(k, dx, dy)));
      return;
    }
    const q = pt(e), d = drag.d, it = item(d.id);
    // Lo de la pared está dentro de la pared del fondo, que se ve más chica (WALL_K): el dedo lo mueve igual que se ve
    const k = isWallSlot(it.slot) ? WALL_K : 1;
    [d.dx, d.dy] = clampMove(it, drag.dx0 + (q.x - drag.x0) / k, drag.dy0 + (q.y - drag.y0) / k);
    drag.moved = true;
    drag.g?.setAttribute('transform', decoTransform(d));
  });
  const up = () => { if (drag?.moved) { navigator.vibrate?.(8); draw(); } drag = null; };
  stage.addEventListener('pointerup', up); stage.addEventListener('pointercancel', up);
  stage.style.touchAction = 'none';
  el.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.v === '0') return close();
    if (b.hasAttribute('data-flip')) { const d = ed.items.find(x => x.id === ed.sel); if (d) { d.f = !d.f; draw(); } }
    else if (b.hasAttribute('data-del')) { ed.items = ed.items.filter(x => x.id !== ed.sel); ed.sel = null; draw(); }
    else if (b.hasAttribute('data-reset')) { ed.items = ed.orig.map(d => ({ ...d })); ed.fix = { ...fix0 }; ed.sel = null; draw(); }
    else if (b.dataset.add) {
      if (ed.items.length >= roomMax(p, room)) return toast(`Caben ${roomMax(p, room)} cosas por cuarto: quita alguna primero`);
      const it = item(b.dataset.add), d = newSpot(it, ed.items);
      // En un cuarto ampliado aparece en la parte que se está viendo
      if (ex) [d.dx, d.dy] = clampMove(it, d.dx + ed.cam / (isWallSlot(it.slot) ? WALL_K : 1), d.dy);
      ed.items.push(d); ed.sel = d.id; draw();
    } else if (b.hasAttribute('data-ok')) {
      upd({ [`place.${room}`]: placeObj(ed.items), ...(Object.keys(ed.fix).length ? { [`fix.${room}`]: ed.fix } : {}) });
      toast(`¡${laRoom(room)} quedó ${room === 'sala' ? 'linda' : 'lindo'}! ✨`);
      close();
    }
  });
  draw();
}
function petUndress() { const p = pet(); if (!p) return; upd(Object.fromEntries(CLOTH_SLOTS.map(([k]) => [`wear.${k}`, null]))); }
// Ciudad para el clima de la ventana (se busca con el geocodificador de Open-Meteo; solo se manda el nombre)
function petCityAsk() {
  openSheet(`<div class="stack"><h2>🌦️ Su ciudad</h2><p class="small muted" style="margin:-6px 0 0">La ventana de la casita muestra el clima de verdad de esa ciudad.</p>
    <div class="add-row"><input id="pcCity" maxlength="60" placeholder="Ej: San José" value="${esc(pet()?.city?.name || '')}"><button class="btn small" onclick="petCityFind()">Buscar</button></div><div id="pcRes"></div></div>`);
}
async function petCityFind() {
  const q = $('pcCity')?.value.trim(); if (!q) return;
  $('pcRes').innerHTML = '<p class="small muted">Buscando…</p>';
  try {
    const j = await (await fetch(`https://geocoding-api.open-meteo.com/v1/search?count=5&language=es&name=${encodeURIComponent(q)}`)).json();
    const r = j.results || []; window._pcRes = r;
    $('pcRes').innerHTML = r.length ? `<div class="alert-list">${r.map((x, i) => `<button class="result-row" onclick="petCitySet(${i})"><span class="e">📍</span><span class="grow">${esc(x.name)}<span class="tiny muted" style="display:block">${esc([x.admin1, x.country].filter(Boolean).join(', '))}</span></span></button>`).join('')}</div>` : '<p class="small muted">No la encontré. Prueba con otro nombre.</p>';
  } catch { $('pcRes').innerHTML = '<p class="small muted">Sin conexión. Intenta más tarde.</p>'; }
}
function petCitySet(i) {
  const x = window._pcRes?.[i]; if (!x) return;
  upd({ city: { name: x.name, lat: Math.round(x.latitude * 100) / 100, lng: Math.round(x.longitude * 100) / 100 } });
  wx = null; try { localStorage.removeItem('futari-petwx'); } catch {}
  closeSheet(); toast(`🌦️ Clima de ${x.name}`);
}

/* ---------- Recuerdos: postales, álbum y recados ---------- */
function recuerdosHTML(p) {
  const fmt = t => new Date(t).toLocaleDateString('es', { day: 'numeric', month: 'short' }), st = p.stickers || {}, got = STICKERS.filter((_, i) => st[`s${i}`]).length;
  const cards = [...(p.postcards || [])].reverse(), msgs = [...(p.msgLog || [])].reverse();
  return `<span class="label">📮 Postales de sus paseos</span>
    ${cards.length ? `<div class="stack" style="gap:8px">${cards.slice(0, 20).map(c => `<div class="pet-postcard"><span class="tiny muted">${esc(c.place)} · ${fmt(c.at)}</span><p>${esc(c.text)}</p></div>`).join('')}</div>` : '<p class="small muted" style="margin:0">Sáquenlo de paseo y les manda postales 🎒</p>'}
    <div class="row"><span class="label">🗂️ Álbum de stickers</span><span class="tiny muted">${got} de ${STICKERS.length}</span></div>
    <div class="pet-album">${STICKERS.map(([e, n], i) => st[`s${i}`] ? `<div class="ps" title="${esc(n)}"><span>${e}</span><small>${st[`s${i}`] > 1 ? '×' + st[`s${i}`] : esc(n)}</small></div>` : `<div class="ps no"><span>?</span></div>`).join('')}</div>
    <span class="label">💌 Recados que ha llevado</span>
    ${msgs.length ? `<ul class="pet-diary">${msgs.slice(0, 20).map(m => `<li><span class="pd-e">💌</span><div><span class="tiny muted">${fmt(m.at)} · de ${esc(nameOf(m.by))}</span><p>${esc(m.text)}</p></div></li>`).join('')}</ul>` : '<p class="small muted" style="margin:0">Todavía no ha llevado recados.</p>'}`;
}

function render() {
  if (!$('s-pet').classList.contains('active')) return;
  const p = pet();
  if (!p?.hatchedAt) { paint('s-pet', `${backBar('Su mascota', 's-home')}<div class="glass">${petCard()}</div>`); return; }
  migrate();
  let body = '';
  if (tab === 'casita') body = casitaHTML(p);
  else if (tab === 'tienda') body = shopHTML(p);
  else if (tab === 'recuerdos') body = recuerdosHTML(p);
  else if (tab === 'diario') {
    const list = diary(p), fmt = t => new Date(t).toLocaleDateString('es', { day: 'numeric', month: 'short' });
    body = `<p class="small muted" style="margin:0">Lo que ${esc(petLabel(p))} ha vivido con ustedes, contado en primera persona.</p>
      <ul class="pet-diary">${list.map(x => `<li><span class="pd-e">${x.e}</span><div><span class="tiny muted">${fmt(x.at)}</span><p>${esc(x.d)}</p></div></li>`).join('')}</ul>`;
  } else {
    const gd = p.gameDay?.[uid()], todayCoins = gd?.day === todayKey() ? gd.n : 0, partner = partnerUid();
    body = `<p class="small muted" style="margin:0">Jugar le sube la diversión 🎈. Hoy ganaste ${todayCoins} de ${gameCap(p)} 🪙 jugando. Los récords son de cada uno: ¡compitan!</p>
      <div class="stack" style="gap:10px">${GAMES.map(g => { const b = p.best?.[g.id] || {}; return `<div class="pet-game"><span class="pet-game-ic">${g.icon}</span>
        <div class="grow"><b>${esc(g.name)}</b><span class="tiny muted" style="display:block">${esc(g.desc)}</span>
          <span class="tiny">🏆 Tú: <b>${b[uid()] || 0}</b>${partner ? ` · ${esc(nameOf(partner))}: <b>${b[partner] || 0}</b>` : ''}</span></div>
        <button class="btn small" onclick="startGame('${g.id}')">Jugar</button></div>`; }).join('')}${frutaRow()}${arrowsRow()}${busRow()}</div>`;
  }
  const away = isAway(p);
  paint('s-pet', `${backBar(p.name || 'Su mascota', 's-home', `<span class="pill pet-coins" aria-label="Monedas">${picon('coin', 'pi sm')} ${coins(p)}</span>`)}
    <div class="glass stack">
      <button class="pet-stage big touch" onclick="petTap('screen')" aria-label="Tocar o acariciar a ${Label(p)}">${petScene(p, 'big')}<div class="pet-talk" id="petTalk2">${talkTxt()}</div></button>
      ${roomNav(p)}
      ${curRoom(p) === 'bano' && !away ? `<button class="btn ${cleanLow(p) ? '' : 'ghost'}" onclick="petBath()">🫧 Bañar a ${Label(p)}</button>` : ''}
      ${curRoom(p) === 'jardin' ? gardenHTML(p) : ''}
      ${away ? '' : '<p class="tiny muted center" style="margin:-4px 0 0">🤲 Pasa el dedo sobre él para acariciarlo</p>'}
      ${barsHTML(p)}<p class="small center" style="margin:0">${statusText(p)}</p>
      ${away ? '' : pantryHTML(p)}
      <div class="grid2"><button class="btn ghost small" style="width:100%" onclick="petLetterAsk()">💌 Recado</button><button class="btn ghost small" style="width:100%" onclick="petWalkAsk()">🎒 ${away ? `Vuelve ${hhmm(p.walk.end)}` : isBack(p) ? '¡Volvió!' : 'Paseo'}</button></div>
      ${todayRow()}${progress(p)}
      <div class="row" style="justify-content:center;gap:14px"><button class="link" onclick="renamePet()">✏️ Nombre</button><button class="link" onclick="petHelp()">¿Cómo lo cuido?</button></div></div>
    ${missionsHTML(p)}
    <div class="seg">${[['casita', '🏠 Casita'], ['tienda', '🛍️ Tienda'], ['juegos', '🎮 Juegos'], ['recuerdos', '🖼️ Recuerdos'], ['diario', '📖 Diario']].map(([k, l]) => `<button class="${tab === k ? 'on' : ''}" onclick="petTab('${k}')">${l}</button>`).join('')}</div>
    <div class="glass stack">${body}</div>`);
  bindPetting();
}
function startGame(id) {
  const p = pet(); if (!p?.hatchedAt) return;
  const L = look(p), g = GAMES.find(x => x.id === id);
  playGame(id, { species: p.species, stage: Math.max(2, L.st), wear: Object.fromEntries(CLOTH_SLOTS.map(([k]) => [k, p.wear?.[k] || null])) }, score => {
    const cur = pet() || p, partner = partnerUid();
    const mine = cur.best?.[id]?.[uid()] || 0, record = score > mine;
    const gd = cur.gameDay?.[uid()], used = gd?.day === todayKey() ? gd.n : 0;
    const earn = Math.max(0, Math.min(15, g.coins(score), gameCap(cur) - used));
    const patch = { ...setNeed('fun', need('fun', cur) + 20), ...(hasBath(cur) ? setNeed('clean', need('clean', cur) - 4) : {}), [`gameDay.${uid()}`]: { day: todayKey(), n: used + earn } };
    if (record) patch[`best.${id}.${uid()}`] = score;
    if (earn) patch.bonus = increment(earn);
    upd(patch);
    // Si superaste el récord de tu pareja (y antes no lo tenías superado), se le avisa
    const theirs = partner ? cur.best?.[id]?.[partner] || 0 : 0;
    if (record && theirs > 0 && score > theirs && mine <= theirs) notify('pet', { title: `🏆 ${meForPartner()} superó tu récord en ${g.name}`, body: `${score} puntos contra tus ${theirs}. ¿La revancha?`, url: './?open=petgames', tag: 'pet-rec-' + id });
    return { coins: earn, capped: !earn && used >= gameCap(cur), mine: Math.max(mine, score), record: record && mine > 0, theirs: partner ? cur.best?.[id]?.[partner] || 0 : null, theirsName: partner ? nameOf(partner) : '' };
  });
}

/* ---------- Renovación 1.24.0: despensa de bienvenida, necesidades y muebles en su lugar ---------- */
let migrating = false;
function migrate() {
  const p = pet(); if (!p?.hatchedAt || migrating) return;
  const patch = {};
  if (!p.v2) Object.assign(patch, { v2: Date.now(), pantry: { croqueta: 6, fresa: 3, galleta: 2, ...(p.pantry || {}) }, ...setNeed('food', 60), ...setNeed('love', 70), ...setNeed('fun', 60) });
  if (p.wear?.room) { const slot = LEGACY_ROOM[p.wear.room]; if (slot && !p.wear[slot]) patch[`wear.${slot}`] = p.wear.room; patch['wear.room'] = deleteField(); }
  if (!Object.keys(patch).length) return;
  migrating = true; upd(patch); setTimeout(() => { migrating = false; }, 5000);
}
// Una sola vez por teléfono: qué hay de nuevo
function newsOnce() {
  const p = pet(); if (!p?.hatchedAt) return;
  try { if (localStorage.getItem('futari-pet2')) return; localStorage.setItem('futari-pet2', '1'); } catch { return; }
  openSheet(`<div class="stack center"><svg viewBox="0 0 160 160" style="width:140px;height:140px;align-self:center" role="img" aria-label="${Label(p)}">${petSVG({ species: p.species, mood: 'amor', stage: 4, wear: p.wear || {} })}</svg>
    <h2>¡${Label(p)} se renovó!</h2>
    <ul class="small" style="text-align:left;margin:0;padding-left:20px;line-height:1.7"><li>🍖 Ahora le dan de comer ustedes, desde su despensa (le dejé unas cositas)</li><li>🤲 Pásenle el dedo para acariciarlo</li>
      <li>💌 Lleva recados entre ustedes</li><li>🎒 Lo pueden sacar de paseo y trae recuerdos</li><li>🏠 Tiene casita para decorar, con muchas cosas nuevas en la tienda</li><li>⭐ Misiones del día con monedas</li></ul>
    <button class="btn" onclick="closeSheet()">¡A verlo!</button></div>`);
}

/* ---------- Avisos de la campana (alerts.js) ---------- */
export function petAlerts() {
  const p = pet(); if (!p?.hatchedAt || !partnerUid()) return [];
  const out = [], lb = Label(p), h = new Date().getHours();
  const m = letterForMe(p); if (m) out.push({ key: 'pet-letter', e: '💌', text: `${lb} tiene un recado de ${esc(nameOf(m.by))} para ti`, short: 'Recado de su mascota', run: () => openPet() });
  if (isBack(p)) out.push({ key: 'pet-walk', e: '🎒', text: `¡${lb} volvió ${esc(de(p.walk.place))}! Trae algo para ustedes`, short: 'Volvió del paseo', run: () => openPet() });
  else if (!isAway(p) && need('food', p) < (petCfg(p).alertAt ?? 25) && h >= 7 && h < 22) out.push({ key: 'pet-food', e: '🍖', text: `${lb} tiene hambre: dale algo de su despensa`, short: `${cap(petLabel(p))} tiene hambre`, run: () => openPet() });
  if (!isAway(p) && hasBath(p) && need('clean', p) < 20 && h >= 8 && h < 22) out.push({ key: 'pet-clean', e: '🫧', text: `${lb} está sucio: báñenlo en el Baño`, short: `${cap(petLabel(p))} está sucio`, run: () => { roomSel = 'bano'; openPet(); } });
  if (hasRoom(p, 'jardin') && h >= 17 && gardenPlots(p).some(g => g.state === 'sed')) out.push({ key: 'pet-garden', e: '🌱', text: 'El huerto tiene sed: riéguenlo en el Jardín 💧', short: 'Regar el huerto', run: () => { roomSel = 'jardin'; openPet(); } });
  if (missions(p).some(x => x.ok && !x.claimed)) out.push({ key: 'pet-mission', e: '⭐', text: 'Cumplieron una misión de su mascota: ¡cobren las monedas!', short: 'Misión cumplida', run: () => openPet() });
  return out;
}

/* ---------- Adoptar, nacer, nombre y ayuda ---------- */
function adoptPet() {
  if (pet()) return;
  write(setDoc(ref('pet', 'main'), { start: todayKey(), createdAt: Date.now(), by: uid() }));
  toast('¡Adoptaron un huevo! 🥚'); celebrate('hearts');
}
function eggTalk() { say(`Todavía no está listo… faltan ${plural(Math.max(1, HATCH_AT - fedDays()), 'día', 'días')} 🥚`); }
function hatchPet() {
  const p = pet(); if (!p || p.hatchedAt) return;
  const sp = SPECIES[Math.floor(Math.random() * SPECIES.length)][0];
  document.querySelector('.pet-card .pet-scene')?.classList.add('pa-crack');
  setTimeout(() => {
    try { localStorage.setItem('futari-pet2', '1'); } catch {}
    upd({ species: sp, hatchedAt: Date.now(), hatchedBy: uid(), v2: Date.now(), pantry: { croqueta: 6, fresa: 3, galleta: 2 }, ...setNeed('food', 70), ...setNeed('love', 80), ...setNeed('fun', 70) });
    celebrate();
    notify('pet', { title: '🐣 ¡Nació su mascota!', body: `Es ${SPECIES.find(s => s[0] === sp)?.[2] || 'un'} ${speciesName(sp)}. ¿Cómo le van a poner?`, url: './?open=pet', tag: 'pet-hatch' });
    openSheet(`<div class="stack center"><svg viewBox="0 0 160 160" style="width:150px;height:150px;align-self:center" role="img" aria-label="${esc(speciesName(sp))}">${petSVG({ species: sp, mood: 'amor', stage: 1 })}</svg>
      <h2>¡Nació ${SPECIES.find(s => s[0] === sp)?.[2] || 'un'} ${esc(speciesName(sp))}!</h2>
      <p class="muted" style="margin:0">¿Cómo le van a poner?</p>
      <input id="petName" maxlength="20" placeholder="Nombre" aria-label="Nombre de la mascota">
      <button class="btn" onclick="savePetName()">Ponerle nombre</button>
      <button class="link" onclick="closeSheet()">Después</button></div>`);
  }, 900);
}
function renamePet() {
  const p = pet(); if (!p?.hatchedAt) return;
  openSheet(`<div class="stack"><h2>Nombre de su ${esc(speciesName(p.species))}</h2>
    <input id="petName" maxlength="20" value="${esc(p.name || '')}" placeholder="Nombre" aria-label="Nombre de la mascota">
    <button class="btn" onclick="savePetName()">Guardar</button></div>`);
}
function savePetName() {
  const name = $('petName').value.trim();
  if (!name) return toast('Escribe un nombre');
  const before = pet()?.name;
  upd({ name, namedBy: uid() });
  closeSheet(); toast(`¡Hola, ${name}! 💕`);
  if (name !== before) notify('pet', { title: `🐾 ${meForPartner()} ${before ? 'le cambió el nombre' : 'le puso nombre'} a su mascota`, body: `Ahora se llama ${name} 💕`, url: './?open=pet', tag: 'pet-name' });
}
function petHelp() {
  const p = pet();
  openSheet(`<div class="stack"><h2>${p?.hatchedAt ? esc(p.species) : '🥚'} Cómo cuidar a ${Label(p)}</h2>
    <ul class="small" style="margin:0;padding-left:20px;line-height:1.7">
      <li><b>🍖 Comida:</b> denle algo de su despensa. Baja con las horas. Cada semana tiene una favorita que llena más.</li>
      <li><b>💕 Cariño:</b> en su pantalla, pásenle el dedo encima para acariciarlo.</li>
      <li><b>🎈 Diversión:</b> jueguen con él o sáquenlo de paseo.</li></ul>
    <p class="small muted" style="margin:0">Crece con los días en que <b>los dos</b> hacen algo en Futari (ánimo, pregunta, toque, foto del día, diario…): nace a los ${HATCH_AT} días y crece a los ${STAGES.slice(2).map(s => s[0]).join(', ')} días. Nunca pierde lo que creció.
      Monedas: ${coinsDay(p)} 🪙 por cada uno de esos días, jugando, con las misiones y en los paseos.</p>
    ${p?.hatchedAt ? `<button class="btn ghost" onclick="renamePet()">✏️ Cambiar su nombre</button>` : ''}
    <button class="btn ghost" onclick="closeSheet();openSettings('notif')">🔔 Notificaciones</button></div>`);
}

on('pet moods answers thinks daily activity profiles cravings money bucket coupons moments shows cooked notes songs diary pins', render);
onShow('s-pet', () => { render(); setTimeout(newsOnce, 400); });
// Las necesidades bajan solas: se vuelven a dibujar cada 5 minutos con la app abierta
setInterval(() => { if (!document.hidden && pet()?.hatchedAt) redraw(); }, 5 * 60e3);
expose({ adoptPet, eggTalk, hatchPet, petTap, renamePet, savePetName, petHelp, openPet, petTab, petSlot, petShop, petShopCat, petBuy, petBuyFood, petWear, petUndress,
  petRoom, petBuyRoom, petBuyBig, petArrange, petBath, petPlot, petSow, startGame, petFeed, petLetterAsk, petLetterSend, petWalkAsk, petWalk, petMission, petCityAsk, petCityFind, petCitySet });
