// Administración → 🐾 Mascota (1.25.0, solo el dueño): ver cómo está y ajustar qué tan exigente es cuidarla.
// Los ajustes viven en pet/main.cfg (pet.js los lee con petCfg()), así que valen al instante en los dos teléfonos:
//   decay (cuánto bajan comida, cariño y diversión: ×0.5 relajado … ×1.6 exigente; 0 = en pausa), noSleep (no duerme de
//   noche), alertAt (con cuánta comida avisa en la campana), coinsDay, missionCoins, gameCap, walkMult (duración de los
//   paseos) y growBonus (días extra de crecimiento).
// Al cambiar el ritmo se «rebasan» las necesidades (se guardan como están ahora), para que el cambio no sea hacia atrás.
// Al cambiar las monedas por día se ajusta el bonus, para que las monedas que ya tienen no cambien.
// Acciones: llenar necesidades, regalar o quitar monedas, llenar la despensa, terminar el paseo, regalar cualquier cosa
// (también las raras y los disfraces) y cambiar de animal para siempre.
import { updateDoc, increment, deleteField } from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-firestore.js';
import { esc, expose, toast, write, ref, ask, plural, partnerUid } from './core.js';
import { isOwner } from './gifts.js';
import { pet, petCfg, need, coins, coinsDay, fedDays, stageOf, STAGES, SPECIES, petLabel } from './pet.js';
import { sceneSVG, ITEMS, CLOTH_SLOTS, ROOM_SLOTS, timeOfDay } from './pet-art.js';
import { FOODS } from './pet-data.js';
import { notify, meForPartner } from './push.js';

const upd = patch => write(updateDoc(ref('pet', 'main'), patch));
const NEEDS = [['food', '🍖 Comida'], ['love', '💕 Cariño'], ['fun', '🎈 Diversión']];
// Las necesidades como están ahora, con la hora de ahora (antes de cambiar el ritmo)
const rebase = p => Object.fromEntries(NEEDS.map(([k]) => [`needs.${k}`, { v: need(k, p), at: Date.now() }]));
const chips = (list, cur, fn) => `<div class="chips">${list.map(([v, l]) => `<button class="chip ${String(cur) === String(v) ? 'on' : ''}" onclick="${fn}(${JSON.stringify(v).replace(/"/g, '&quot;')})">${l}</button>`).join('')}</div>`;
let giftSlot = 'disfraz';

export function mascotaHTML() {
  if (!isOwner()) return '<p class="empty">Solo para el dueño</p>';
  const p = pet();
  if (!p?.hatchedAt) return `<div class="glass"><p class="empty">${p ? 'Todavía es un huevo: cuando nazca, aquí la administras.' : 'Todavía no han adoptado una mascota.'}</p></div>`;
  const c = petCfg(p), n = fedDays(p), grow = c.growBonus || 0, st = stageOf(n + grow, p);
  const scene = sceneSVG({ species: p.species, mood: 'feliz', stage: st, wear: p.wear || {}, food: need('food', p), time: timeOfDay(), label: petLabel(p) }).replace('<svg ', '<svg class="pet-scene" style="max-height:180px" ');
  const owned = Object.keys(p.owned || {}).length, pantry = Object.values(p.pantry || {}).reduce((s, x) => s + (x || 0), 0);
  const walk = p.walk?.end ? (Date.now() < p.walk.end ? `de paseo en ${esc(p.walk.place)} hasta las ${new Date(p.walk.end).toLocaleTimeString('es', { hour: 'numeric', minute: '2-digit' })}` : `volvió de ${esc(p.walk.place)} (falta que abran el recuerdo)`) : 'en casa';
  const items = ITEMS.filter(i => i.slot === giftSlot);
  return `<div class="glass stack"><span class="label">🐾 ${esc(p.name || 'Su mascota')} ahora</span>
      <div style="display:flex;gap:12px;align-items:center">${scene.replace('class="pet-scene"', 'class="pet-scene" style="width:130px;flex:0 0 130px"')}
        <div class="stack" style="gap:6px;flex:1;min-width:0">${NEEDS.map(([k, l]) => `<div class="small">${l}: <b>${need(k, p)}%</b></div>`).join('')}
          <div class="small">🪙 <b>${coins(p)}</b> monedas</div><div class="small">🌱 ${esc(STAGES[st][1])} · ${n} días${grow ? ` + ${grow} extra` : ''}</div></div></div>
      <p class="tiny muted" style="margin:0">Está ${walk} · ${plural(owned, 'cosa', 'cosas')} · ${plural(pantry, 'comida', 'comidas')} en la despensa · ${(p.postcards || []).length} postales · ${(p.msgLog || []).length} recados</p></div>

    <div class="glass stack"><span class="label">⚖️ Qué tan exigente es cuidarla</span>
      <p class="tiny muted" style="margin:0">Cuánto bajan la comida, el cariño y la diversión con las horas. En «Normal», la comida va de llena a vacía en un día.</p>
      ${chips([[0, '⏸️ En pausa'], [.5, '😌 Relajado'], [.75, '🙂 Suave'], [1, '😊 Normal'], [1.6, '😤 Exigente'], [2.5, '🔥 Muy exigente']], c.decay ?? 1, 'apDecay')}
      <span class="label">De noche</span>${chips([[0, '😴 Duerme de 10 p. m. a 6 a. m.'], [1, '🌙 No duerme']], c.noSleep ? 1 : 0, 'apSleep')}
      <span class="label">Aviso de hambre en la campana</span>${chips([[0, 'Nunca'], [15, 'Con 15% o menos'], [25, 'Con 25% (normal)'], [40, 'Con 40%']], c.alertAt ?? 25, 'apAlert')}</div>

    <div class="glass stack"><span class="label">🪙 Monedas</span>
      <span class="small">Por cada día que los dos hacen algo</span>${chips([[5, '5'], [10, '10 (normal)'], [15, '15'], [20, '20'], [30, '30']], coinsDay(p), 'apCoinsDay')}
      <span class="small">Por misión cumplida</span>${chips([[10, '10'], [25, '25 (normal)'], [40, '40'], [60, '60']], c.missionCoins ?? 25, 'apMission')}
      <span class="small">Tope al día jugando (cada uno)</span>${chips([[15, '15'], [30, '30 (normal)'], [50, '50'], [100, '100']], c.gameCap ?? 30, 'apGameCap')}
      <span class="small">Regalar o quitar monedas</span>
      <div class="chips">${[50, 100, 250, 500].map(x => `<button class="chip" onclick="apCoins(${x})">+${x}</button>`).join('')}${[-50, -200].map(x => `<button class="chip" onclick="apCoins(${x})">${x}</button>`).join('')}</div></div>

    <div class="glass stack"><span class="label">🎒 Paseos y crecimiento</span>
      <span class="small">Duración de los paseos</span>${chips([[.25, '⚡ Muy cortos (×¼)'], [.5, 'Cortos (×½)'], [1, 'Normal (1, 3 y 8 h)'], [2, 'Largos (×2)']], c.walkMult ?? 1, 'apWalkMult')}
      ${p.walk?.end && Date.now() < p.walk.end ? `<button class="btn ghost small" onclick="apWalkEnd()">🏠 Que vuelva del paseo ya</button>` : ''}
      <span class="small">Días extra para crecer (ahora ${grow})</span>
      <div class="chips"><button class="chip" onclick="apGrow(-5)">−5</button><button class="chip" onclick="apGrow(-1)">−1</button><button class="chip" onclick="apGrow(1)">+1</button><button class="chip" onclick="apGrow(5)">+5</button><button class="chip" onclick="apGrow(0)">Quitar extra</button></div>
      <p class="tiny muted" style="margin:0">Etapas: ${STAGES.slice(1).map(([d, l]) => `${l} ${d}`).join(' · ')} días.</p></div>

    <div class="glass stack"><span class="label">🛠️ Acciones</span>
      <div class="grid2"><button class="btn ghost small" style="width:100%" onclick="apFill()">💯 Llenar comida, cariño y diversión</button><button class="btn ghost small" style="width:100%" onclick="apPantry()">🍖 +3 de cada comida básica</button></div>
      <span class="label">🎁 Regalarle algo (también raras y disfraces)</span>
      <div class="chips scroll">${[...CLOTH_SLOTS, ...ROOM_SLOTS].map(([k, l]) => `<button class="chip ${giftSlot === k ? 'on' : ''}" onclick="apGiftSlot('${k}')">${l}</button>`).join('')}</div>
      <div class="chips">${items.map(i => `<button class="chip ${p.owned?.[i.id] ? 'on' : ''}" onclick="apGift('${i.id}')">${i.rare ? '✨ ' : i.season ? '🎄 ' : ''}${esc(i.name)}${p.owned?.[i.id] ? ' ✓' : ''}</button>`).join('')}</div>
      <button class="link" style="align-self:flex-start" onclick="apGiftAll()">Regalarle todo lo de «${esc([...CLOTH_SLOTS, ...ROOM_SLOTS].find(s => s[0] === giftSlot)[1])}»</button>
      <span class="label">🔁 Cambiar de animal para siempre</span>
      <p class="tiny muted" style="margin:0">Si solo quieren probar otro, mejor un disfraz (Tienda → Ropa → Disfraz). Esto cambia el animal de verdad; conserva nombre, ropa, monedas y todo lo demás.</p>
      <div class="chips">${SPECIES.map(([e, nm]) => `<button class="chip ${p.species === e ? 'on' : ''}" onclick="apSpecies('${e}')">${e} ${esc(nm)}</button>`).join('')}</div></div>`;
}

const setCfg = (patch, msg) => { upd(Object.fromEntries(Object.entries(patch).map(([k, v]) => [`cfg.${k}`, v]))); if (msg) toast(msg); };
function apDecay(v) { const p = pet(); if (!p) return; upd({ ...rebase(p), 'cfg.decay': v }); toast(v === 0 ? '⏸️ En pausa: no le baja nada' : `Ritmo ×${v}`); }
function apSleep(v) { setCfg({ noSleep: !!v }, v ? 'Ya no duerme de noche' : 'Duerme de noche'); }
function apAlert(v) { setCfg({ alertAt: v }, v ? `Avisa con ${v}% de comida` : 'Sin aviso de hambre'); }
function apCoinsDay(v) {
  const p = pet(); if (!p) return;
  const old = coinsDay(p), n = fedDays(p);
  // Que las monedas que ya tienen no cambien: lo de los días pasados se compensa en el bonus
  upd({ 'cfg.coinsDay': v, bonus: increment(n * (old - v)) });
  toast(`${v} 🪙 por día desde hoy (lo que ya tenían no cambia)`);
}
function apMission(v) { setCfg({ missionCoins: v }, `${v} 🪙 por misión`); }
function apGameCap(v) { setCfg({ gameCap: v }, `Tope de ${v} 🪙 al día jugando`); }
function apWalkMult(v) { setCfg({ walkMult: v }, 'Listo: aplica a los próximos paseos'); }
function apGrow(d) { const p = pet(); if (!p) return; const cur = petCfg(p).growBonus || 0, v = d === 0 ? 0 : Math.max(0, cur + d); setCfg({ growBonus: v }, `Días extra: ${v}`); }
async function apCoins(x) {
  const p = pet(); if (!p) return;
  if (x < 0 && !(await ask(`¿Quitarle ${-x} 🪙? Quedarían ${coins(p) + x}.`, { ok: 'Quitar', danger: true }))) return;
  upd({ bonus: increment(x) }); toast(x > 0 ? `+${x} 🪙` : `${x} 🪙`);
  if (x > 0 && partnerUid()) notify('pet', { title: `🎁 ${p.name || 'Su mascota'} recibió ${x} 🪙`, body: `Regalo de ${meForPartner()}. ¡Vayan a la tienda!`, url: './?open=petcasa', tag: 'pet-coins' });
}
function apFill() { upd(Object.fromEntries(NEEDS.map(([k]) => [`needs.${k}`, { v: 100, at: Date.now() }]))); toast('💯 Lleno de todo'); }
function apPantry() { upd(Object.fromEntries(FOODS.slice(0, 12).map(([id]) => [`pantry.${id}`, increment(3)]))); toast('🍖 Despensa llena'); }
function apWalkEnd() { upd({ 'walk.end': Date.now() - 1000 }); toast('🏠 Ya volvió: abran el recuerdo en su pantalla'); }
function apGiftSlot(k) { giftSlot = k; window.admTab?.('mascota'); }
function apGift(id) {
  const p = pet(), it = ITEMS.find(i => i.id === id); if (!p || !it) return;
  if (p.owned?.[id]) { upd({ [`owned.${id}`]: deleteField(), ...(p.wear?.[it.slot] === id ? { [`wear.${it.slot}`]: null } : {}) }); return toast(`Le quitaste ${it.name}`); }
  upd({ [`owned.${id}`]: true }); toast(`🎁 ${it.name}: ya es suyo`);
}
function apGiftAll() { const p = pet(); if (!p) return; upd(Object.fromEntries(ITEMS.filter(i => i.slot === giftSlot).map(i => [`owned.${i.id}`, true]))); toast('🎁 Todo eso ya es suyo'); }
async function apSpecies(e) {
  const p = pet(); if (!p || p.species === e) return;
  const nm = SPECIES.find(s => s[0] === e)?.[1];
  if (!(await ask(`¿Convertir a ${p.name || 'su mascota'} en ${nm} para siempre?`, { ok: 'Cambiar' }))) return;
  upd({ species: e }); toast(`${e} Ahora es ${nm}`);
  if (partnerUid()) notify('pet', { title: `${e} ¡${p.name || 'Su mascota'} cambió!`, body: `Ahora es ${nm}. Vayan a verlo`, url: './?open=petcasa', tag: 'pet-species' });
}
expose({ apDecay, apSleep, apAlert, apCoinsDay, apMission, apGameCap, apWalkMult, apGrow, apCoins, apFill, apPantry, apWalkEnd, apGiftSlot, apGift, apGiftAll, apSpecies });
