// Datos de la mascota (1.24.0): comida de la despensa, lugares y postales de los paseos, stickers y misiones del día.
// pet.js los usa; aquí no se guarda nada.

// [id, emoji, nombre, precio, cuánto llena (0..100), tipo]
export const FOODS = [
  ['croqueta', '🥣', 'Croquetas', 5, 25, 'salado'], ['arroz', '🍙', 'Bolita de arroz', 10, 30, 'salado'], ['pescado', '🐟', 'Pescadito', 15, 40, 'salado'],
  ['pollo', '🍗', 'Pollito', 20, 45, 'salado'], ['pizza', '🍕', 'Pizza', 25, 50, 'salado'],
  ['fresa', '🍓', 'Fresas', 8, 15, 'fruta'], ['manzana', '🍎', 'Manzana', 8, 18, 'fruta'], ['banano', '🍌', 'Banano', 8, 20, 'fruta'], ['sandia', '🍉', 'Sandía', 12, 25, 'fruta'],
  ['galleta', '🍪', 'Galleta', 10, 15, 'dulce'], ['helado', '🍦', 'Helado', 18, 20, 'dulce'], ['cupcake', '🧁', 'Cupcake', 20, 25, 'dulce'],
  // 1.24.1 (las favoritas de la semana salen de toda la lista desde la semana 50 de 2026; ver favFood en pet.js)
  ['empanada', '🥟', 'Empanada', 15, 35, 'salado'], ['taco', '🌮', 'Taco', 18, 40, 'salado'], ['gallopinto', '🍛', 'Gallo pinto', 22, 50, 'salado'], ['sushi', '🍣', 'Sushi', 24, 40, 'salado'],
  ['mango', '🥭', 'Mango', 10, 22, 'fruta'], ['aguacate', '🥑', 'Aguacate', 12, 25, 'fruta'], ['uvas', '🍇', 'Uvas', 10, 18, 'fruta'],
  ['pancito', '🥐', 'Pancito', 12, 22, 'dulce'], ['chocolate', '🍫', 'Chocolate', 14, 18, 'dulce'], ['dona', '🍩', 'Dona', 16, 22, 'dulce'],
];
// Huerto del Jardín (1.34.0): [id, emoji, nombre, días regados para estar lista, precio de la semilla, comida que da, cuántas]
export const SEEDS = [['fresa', '🍓', 'Fresas', 2, 10, 'fresa', 3], ['uvas', '🍇', 'Uvas', 3, 14, 'uvas', 3], ['sandia', '🍉', 'Sandía', 4, 20, 'sandia', 3],
  ['mango', '🥭', 'Mango', 5, 22, 'mango', 4], ['aguacate', '🥑', 'Aguacate', 6, 25, 'aguacate', 4]];
export const FAV_POOL_OLD = 12; // cuántas había antes de 1.24.1 (para no cambiar la favorita de esta semana a media semana)
export const KIND_HINT = { salado: 'algo saladito', fruta: 'alguna fruta', dulce: 'algo dulce' };

// Paseos: [horas, nombre, monedas, % de traer algo raro, % de sticker]
export const WALKS = [[1, 'Una vueltita', 10, 4, 45], [3, 'Un paseo', 25, 10, 75], [8, 'Una aventura', 50, 22, 100]];
export const PLACES = ['la playa', 'el volcán', 'el parque', 'la feria', 'el mercado', 'la montaña', 'un cafecito', 'la biblioteca', 'el río', 'un mirador',
  'el bosque', 'la plaza', 'una panadería', 'el zoológico', 'un jardín de mariposas', 'la estación del tren'];
export const POSTCARDS = [
  'Fui a {p} y me acordé de ustedes 💕', 'En {p} vi una pareja tomada de la mano y pensé: «como mis humanos» 🥹', 'En {p} me regalaron una galleta. Les guardé la mitad 🍪',
  'Desde {p} les mando un abrazo gigante 🤗', 'En {p} hice un amigo nuevo. Le conté todo de ustedes 🐾', '¡{P} es lindísimo! Algún día vamos los tres 🌄',
  'En {p} llovió un poquito y me dio frío. Ya quiero mi camita 🌧️', 'En {p} encontré un tesoro. Vean qué les traje ✨', 'Me perdí un ratito en {p}, pero seguí el olor de su casa 🏡',
  'En {p} sonaba una canción que ustedes cantan 🎶',
];
// Stickers del álbum (salen en los paseos): [emoji, nombre]
export const STICKERS = [['🐚', 'Concha'], ['🍂', 'Hoja'], ['🌸', 'Flor de cerezo'], ['🪶', 'Pluma'], ['🍄', 'Hongo'], ['🦋', 'Mariposa'], ['🌈', 'Arcoíris'], ['🐞', 'Mariquita'],
  ['🌵', 'Cactus'], ['🌋', 'Volcán'], ['🏖️', 'Playa'], ['🎡', 'Rueda'], ['☕', 'Café'], ['🍦', 'Helado'], ['🎈', 'Globo'], ['🦜', 'Lapa'],
  ['🐸', 'Ranita'], ['🦥', 'Perezoso'], ['🐢', 'Tortuga'], ['🌺', 'Flor'], ['🌙', 'Luna'], ['🏔️', 'Montaña'], ['🎪', 'Circo'], ['💎', 'Diamante']];

// Misiones del día: una de pareja y una de cuidado (salen de la fecha, iguales en los dos teléfonos).
// check(c) recibe { tk (día), me, p (pareja), S, pet } y dice si ya se cumplió.
// (c.day(ms) dice si esa hora cae hoy, con la hora local del teléfono)
const both = (x, me, p) => !!(x && x[me] && x[p]);
export const MISSIONS_US = [
  { id: 'mood', e: '🙂', text: 'Los dos marquen cómo se sienten', check: c => both(c.S.data.moods.find(x => x.id === c.tk), c.me, c.p) },
  { id: 'question', e: '💬', text: 'Los dos respondan la pregunta del día', check: c => both(c.S.data.answers.find(x => x.id === c.tk)?.answers, c.me, c.p) },
  { id: 'daily', e: '📷', text: 'Los dos suban su foto del día', check: c => both(c.S.data.daily.find(x => x.id === c.tk), c.me, c.p) },
  { id: 'toque', e: '💓', text: 'Mándense un toque cada uno', check: c => both(c.S.data.thinks.find(x => x.id === c.tk), c.me, c.p) },
  { id: 'diary', e: '📖', text: 'Los dos escriban en el diario', check: c => both((c.S.data.diary || []).find(x => x.id === c.tk), c.me, c.p) },
  { id: 'note', e: '💌', text: 'Déjense una nota en el frasco', check: c => c.S.data.notes.some(n => c.day(n.createdAt)) },
  { id: 'moment', e: '📸', text: 'Guarden un momento juntos', check: c => c.S.data.moments.some(m => c.day(m.createdAt)) },
  { id: 'song', e: '🎵', text: 'Dedíquense una canción', check: c => c.S.data.songs.some(s => c.day(s.dedication?.at)) },
  // 1.47.0 (salen desde el 11 de diciembre de 2026, ver missions() en pet.js)
  { id: 'guess', e: '🔮', text: 'Los dos jueguen «¿Qué respondería?»', check: c => both((c.S.data.guess || []).find(x => x.id === c.tk), c.me, c.p) },
  { id: 'sorpresa', e: '⚡', text: 'Los dos suban la foto del momento sorpresa', check: c => { const d = (c.S.data.sorpresa || []).find(x => x.id === c.tk); return !!d && [d, d.m2, d.m3].some(x => both(x, c.me, c.p)); } },
];
export const MISSIONS_CARE = [
  { id: 'feed', e: '🍖', text: 'Denle de comer 2 veces', check: c => c.pet?.fedLog?.day === c.tk && c.pet.fedLog.n >= 2 },
  { id: 'pet', e: '🤲', text: 'Los dos acarícienlo', check: c => c.pet?.petDay?.[c.me] === c.tk && c.pet?.petDay?.[c.p] === c.tk },
  { id: 'walk', e: '🎒', text: 'Sáquenlo de paseo', check: c => c.pet?.walkDay === c.tk },
  { id: 'game', e: '🎮', text: 'Los dos jueguen con él', check: c => c.pet?.gameDay?.[c.me]?.day === c.tk && c.pet?.gameDay?.[c.p]?.day === c.tk },
];
export const MISSION_COINS = 25;
