// Dibujos de la mascota (1.24.0, estilo «peluche»): SVG hecho con código para que se vea igual en iPhone y Android.
// Cabeza grande con brillo, cuerpito con bracitos y patitas, cola propia de cada especie y ojos brillantes.
// petSVG() dibuja solo la mascota (viewBox 0 0 160 160, el piso en y = 146); sceneSVG() la pone en su casita
// (viewBox 0 0 200 200): pared, piso, ventana con la hora y el clima, muebles y platito.
// La especie se guarda como emoji en Firestore (pet.species) para que el Worker y los textos sigan funcionando.
// Ánimos: feliz · amor (la acarician) · comiendo · hambre · aburrido · triste · dormido.

const BLUSH = '#FF8FAB', TEAR = '#8FD3FF', PINK = '#FFB3C7', MOUTH = '#7A3045', INK = '#2B1E2E';
let uidN = 0; // ids únicos para degradados y recortes (puede haber varias mascotas dibujadas en la página)

// Oscurece un color #rrggbb (para los contornos: más suaves que un negro)
function shade(hex, k = .4) {
  const n = parseInt(hex.slice(1), 16), f = c => Math.round(c * (1 - k)).toString(16).padStart(2, '0');
  return '#' + f(n >> 16) + f((n >> 8) & 255) + f(n & 255);
}

// fill: cuerpo · ear: orejas · tail: cola · y detalles propios de cada una
export const ART = {
  '🐱': { fill: '#FFCF9F', ear: 'cat', earIn: PINK, stripe: '#F0A462', tail: 'cat', nose: '#FF7E9D', whiskers: true, belly: '#FFF1E2' },
  '🐶': { fill: '#F3DCC0', ear: 'dog', earC: '#B98962', patch: '#DDB58C', tail: 'dog', nose: INK, tongue: true, belly: '#FFF6EC' },
  '🐰': { fill: '#FFFFFF', line: '#B7A2B4', ear: 'bunny', earIn: PINK, tail: 'puff', nose: '#FF7E9D', belly: '#FFF3F7' },
  '🦊': { fill: '#FF9C55', ear: 'fox', earIn: '#FFE2C8', earTip: '#5E3322', mask: '#FFF7EE', tail: 'fox', nose: INK, limb: '#6B3A26' },
  '🐼': { fill: '#FFFFFF', line: '#8D8796', ear: 'round', earC: '#2E2A33', patches: '#2E2A33', limb: '#2E2A33', tail: 'nub', nose: INK },
  '🐧': { fill: '#3F4C7D', ear: 'none', face: '#FFFFFF', belly: '#FFFFFF', beak: '#FFB547', feet: '#FFB547', flippers: true },
  '🐻': { fill: '#C9946E', ear: 'round', earC: '#C9946E', earIn: '#EAC6A2', muzzle: '#F0D6BA', tail: 'nub', nose: INK, belly: '#E8C6A4' },
  '🐨': { fill: '#BDB8CA', ear: 'fluffy', earC: '#BDB8CA', earIn: '#F3EFF7', bigNose: '#4A4152', tail: 'nub', belly: '#E6E2EE' },
  '🐹': { fill: '#F7C68B', ear: 'small', earC: '#F7C68B', earIn: PINK, cheeks: '#FFF3E1', nose: '#FF7E9D', belly: '#FFF3E1' },
  '🦦': { fill: '#A9784F', ear: 'tiny', earC: '#8E6140', mask: '#EBD5BE', tail: 'otter', nose: INK, whiskers: true, belly: '#D9B794' },
  // Solo como disfraz (1.25.0)
  '🦄': { fill: '#FFFFFF', line: '#BBA8D2', ear: 'cat', earIn: '#FFC6E0', tail: 'unicorn', nose: '#FF9DC0', horn: true, mane: true, belly: '#FFF3FA' },
  '🦖': { fill: '#8FD694', ear: 'none', tail: 'dino', spikes: true, nose: '#5FA866', belly: '#E9F7D8', limb: '#7CC783' },
};
// Disfraces: id de la prenda → animal que parece (1.25.0)
export const DISFRAZ = { 'dz-gato': '🐱', 'dz-perro': '🐶', 'dz-conejo': '🐰', 'dz-zorro': '🦊', 'dz-panda': '🐼', 'dz-pinguino': '🐧', 'dz-oso': '🐻',
  'dz-koala': '🐨', 'dz-hamster': '🐹', 'dz-nutria': '🦦', 'dz-unicornio': '🦄', 'dz-dino': '🦖' };
// Tamaño por etapa (1 bebé … 5 leyenda)
const SCALE = [0, .62, .74, .86, .95, 1.02];

/* ---------- Catálogo: ropa y casita (la tienda y las monedas están en pet.js) ---------- */
export const CLOTH_SLOTS = [['disfraz', 'Disfraz'], ['head', 'Cabeza'], ['face', 'Cara'], ['neck', 'Cuello'], ['body', 'Cuerpo']];
export const ROOM_SLOTS = [['pared', 'Pared'], ['piso', 'Piso'], ['ventana', 'Ventana'], ['cama', 'Cama'], ['alfombra', 'Alfombra'], ['izq', 'Rincón'],
  ['der', 'Esquina'], ['cuadro', 'Cuadro'], ['techo', 'Techo'], ['juguete', 'Juguete']];
export const SLOTS = [...CLOTH_SLOTS, ...ROOM_SLOTS];
// season: 'xmas' = solo se compra en Navidad (lo comprado se queda) · rare: solo sale de los paseos
export const ITEMS = [
  // Disfraces (1.25.0): con uno puesto parece otro animal; la ropa sigue encima
  { id: 'dz-gato', slot: 'disfraz', name: 'Disfraz de gatito', price: 150 }, { id: 'dz-perro', slot: 'disfraz', name: 'Disfraz de perrito', price: 150 },
  { id: 'dz-conejo', slot: 'disfraz', name: 'Disfraz de conejito', price: 150 }, { id: 'dz-zorro', slot: 'disfraz', name: 'Disfraz de zorrito', price: 150 },
  { id: 'dz-panda', slot: 'disfraz', name: 'Disfraz de panda', price: 150 }, { id: 'dz-pinguino', slot: 'disfraz', name: 'Disfraz de pingüino', price: 150 },
  { id: 'dz-oso', slot: 'disfraz', name: 'Disfraz de osito', price: 150 }, { id: 'dz-koala', slot: 'disfraz', name: 'Disfraz de koala', price: 150 },
  { id: 'dz-hamster', slot: 'disfraz', name: 'Disfraz de hámster', price: 150 }, { id: 'dz-nutria', slot: 'disfraz', name: 'Disfraz de nutria', price: 150 },
  { id: 'dz-unicornio', slot: 'disfraz', name: 'Disfraz de unicornio', price: 250 }, { id: 'dz-dino', slot: 'disfraz', name: 'Disfraz de dinosaurio', price: 250 },
  // Cabeza
  { id: 'mono', slot: 'head', name: 'Moño', price: 20 }, { id: 'flor', slot: 'head', name: 'Flor', price: 30 },
  { id: 'gorrito', slot: 'head', name: 'Gorrito de fiesta', price: 40 }, { id: 'gorra', slot: 'head', name: 'Gorra', price: 45 },
  { id: 'boina', slot: 'head', name: 'Boina', price: 50 }, { id: 'lana', slot: 'head', name: 'Gorro de lana', price: 55 },
  { id: 'sombrero', slot: 'head', name: 'Sombrero', price: 60 }, { id: 'cintillo', slot: 'head', name: 'Cintillo de estrellas', price: 70 },
  { id: 'corona', slot: 'head', name: 'Corona', price: 150 },
  { id: 'reno', slot: 'head', name: 'Cachitos de reno', price: 80, season: 'xmas' }, { id: 'santa', slot: 'head', name: 'Gorro navideño', price: 90, season: 'xmas' },
  { id: 'aureola', slot: 'head', name: 'Aureola', price: 0, rare: true },
  // 1.24.1
  { id: 'hoja', slot: 'head', name: 'Hojita', price: 25 }, { id: 'diadema', slot: 'head', name: 'Orejitas de gato', price: 45 },
  { id: 'chef', slot: 'head', name: 'Gorro de chef', price: 65 }, { id: 'vaquero', slot: 'head', name: 'Sombrero vaquero', price: 75 },
  { id: 'pirata', slot: 'head', name: 'Sombrero pirata', price: 85 }, { id: 'audifonos', slot: 'head', name: 'Audífonos', price: 95 },
  { id: 'tiara', slot: 'head', name: 'Tiara', price: 110 }, { id: 'mago', slot: 'head', name: 'Sombrero de mago', price: 130 },
  { id: 'bigote', slot: 'face', name: 'Bigote', price: 35 }, { id: 'payaso', slot: 'face', name: 'Nariz de payaso', price: 30 },
  { id: 'antifaz', slot: 'face', name: 'Antifaz', price: 40 }, { id: 'lentes3d', slot: 'face', name: 'Lentes 3D', price: 55 },
  { id: 'babero', slot: 'neck', name: 'Babero', price: 25 }, { id: 'corbata', slot: 'neck', name: 'Corbata', price: 50 },
  { id: 'lei', slot: 'neck', name: 'Collar de flores', price: 55 }, { id: 'cadena', slot: 'neck', name: 'Cadena de oro', price: 140 },
  { id: 'pijama', slot: 'body', name: 'Pijama de lunas', price: 55 }, { id: 'hawaiana', slot: 'body', name: 'Camisa hawaiana', price: 60 },
  { id: 'chaleco', slot: 'body', name: 'Chaleco', price: 65 }, { id: 'tutu', slot: 'body', name: 'Tutú', price: 70 },
  { id: 'esmoquin', slot: 'body', name: 'Esmoquin', price: 120 }, { id: 'astronauta', slot: 'body', name: 'Traje de astronauta', price: 160 },
  // Cara
  { id: 'lentes', slot: 'face', name: 'Lentes', price: 30 }, { id: 'gafas', slot: 'face', name: 'Lentes de sol', price: 50 },
  { id: 'corazones', slot: 'face', name: 'Lentes de corazón', price: 70 }, { id: 'monoculo', slot: 'face', name: 'Monóculo', price: 90 },
  { id: 'estrellas', slot: 'face', name: 'Lentes de estrella', price: 0, rare: true },
  // Cuello
  { id: 'corbatin', slot: 'neck', name: 'Corbatín', price: 20 }, { id: 'collar', slot: 'neck', name: 'Collar con campanita', price: 30 },
  { id: 'panuelo', slot: 'neck', name: 'Pañuelo', price: 35 }, { id: 'bufanda', slot: 'neck', name: 'Bufanda', price: 40 },
  { id: 'perlas', slot: 'neck', name: 'Collar de perlas', price: 80 }, { id: 'medalla', slot: 'neck', name: 'Medalla', price: 120 },
  { id: 'bufnav', slot: 'neck', name: 'Bufanda navideña', price: 70, season: 'xmas' },
  // Cuerpo
  { id: 'camiseta', slot: 'body', name: 'Camiseta de rayas', price: 40 }, { id: 'sueter', slot: 'body', name: 'Suéter con corazón', price: 60 },
  { id: 'overol', slot: 'body', name: 'Overol', price: 70 }, { id: 'impermeable', slot: 'body', name: 'Impermeable', price: 90 },
  { id: 'capa', slot: 'body', name: 'Capa de héroe', price: 150 }, { id: 'sueternav', slot: 'body', name: 'Suéter navideño', price: 100, season: 'xmas' },
  { id: 'capaestrellas', slot: 'body', name: 'Capa de estrellas', price: 0, rare: true },
  // Casita
  { id: 'rayas', slot: 'pared', name: 'Papel de rayas', price: 60 }, { id: 'ladrillo', slot: 'pared', name: 'Ladrillo', price: 70 },
  { id: 'paredestrellas', slot: 'pared', name: 'Papel de estrellas', price: 80 }, { id: 'madera', slot: 'pared', name: 'Pared de madera', price: 90 },
  { id: 'nubes', slot: 'pared', name: 'Papel de nubes', price: 100 },
  { id: 'baldosa', slot: 'piso', name: 'Baldosa', price: 50 }, { id: 'alfombrado', slot: 'piso', name: 'Alfombrado azul', price: 60 },
  { id: 'cesped', slot: 'piso', name: 'Zacate', price: 80 }, { id: 'marmol', slot: 'piso', name: 'Mármol', price: 120 },
  { id: 'cortinarosa', slot: 'ventana', name: 'Cortinas rosadas', price: 50 }, { id: 'cortinaazul', slot: 'ventana', name: 'Cortinas azules', price: 50 },
  { id: 'macetero', slot: 'ventana', name: 'Florecitas en la ventana', price: 60 },
  { id: 'cojin', slot: 'cama', name: 'Cojín', price: 30 }, { id: 'canasta', slot: 'cama', name: 'Canasta', price: 70 },
  { id: 'camita', slot: 'cama', name: 'Camita', price: 90 }, { id: 'nube', slot: 'cama', name: 'Cama nube', price: 180 },
  { id: 'redonda', slot: 'alfombra', name: 'Alfombra redonda', price: 40 }, { id: 'alfcorazon', slot: 'alfombra', name: 'Alfombra de corazón', price: 60 },
  { id: 'arcoiris', slot: 'alfombra', name: 'Alfombra arcoíris', price: 90 },
  { id: 'cactus', slot: 'izq', name: 'Cactus', price: 35 }, { id: 'planta', slot: 'izq', name: 'Planta', price: 40 },
  { id: 'lampara', slot: 'izq', name: 'Lámpara', price: 70 }, { id: 'estante', slot: 'izq', name: 'Estante con libros', price: 90 },
  { id: 'trofeo', slot: 'izq', name: 'Trofeo', price: 0, rare: true },
  { id: 'globos', slot: 'der', name: 'Globos', price: 50 }, { id: 'rascador', slot: 'der', name: 'Torre para jugar', price: 100 },
  { id: 'pecera', slot: 'der', name: 'Pecera', price: 150 }, { id: 'arbolito', slot: 'der', name: 'Arbolito de Navidad', price: 120, season: 'xmas' },
  { id: 'bola', slot: 'der', name: 'Bola de cristal', price: 0, rare: true },
  { id: 'cuadrocorazon', slot: 'cuadro', name: 'Cuadro de corazón', price: 40 }, { id: 'paisaje', slot: 'cuadro', name: 'Paisaje', price: 60 },
  { id: 'luna', slot: 'cuadro', name: 'Luna y estrellas', price: 60 }, { id: 'dorado', slot: 'cuadro', name: 'Cuadro dorado', price: 0, rare: true },
  { id: 'banderines', slot: 'techo', name: 'Banderines', price: 45 }, { id: 'luces', slot: 'techo', name: 'Lucecitas', price: 60 },
  { id: 'colgantes', slot: 'techo', name: 'Estrellas colgantes', price: 70 }, { id: 'guirnalda', slot: 'techo', name: 'Guirnalda navideña', price: 80, season: 'xmas' },
  { id: 'pelota', slot: 'juguete', name: 'Pelota', price: 25 }, { id: 'ovillo', slot: 'juguete', name: 'Ovillo de lana', price: 30 },
  { id: 'peluche', slot: 'juguete', name: 'Peluchito', price: 60 },
  // 1.24.1
  { id: 'corazones', slot: 'pared', name: 'Papel de corazones', price: 80 }, { id: 'selva', slot: 'pared', name: 'Papel de selva', price: 95 },
  { id: 'atardecer', slot: 'pared', name: 'Pared de atardecer', price: 110 },
  { id: 'arena', slot: 'piso', name: 'Arena de playa', price: 70 }, { id: 'tablero', slot: 'piso', name: 'Piso de ajedrez', price: 90 },
  { id: 'persianas', slot: 'ventana', name: 'Persianas', price: 45 }, { id: 'vitral', slot: 'ventana', name: 'Vitral de colores', price: 120 },
  { id: 'arcoventana', slot: 'ventana', name: 'Arcoíris en la ventana', price: 0, rare: true },
  { id: 'hamaca', slot: 'cama', name: 'Hamaca', price: 110 }, { id: 'castillo', slot: 'cama', name: 'Cama castillo', price: 220 },
  { id: 'lunares', slot: 'alfombra', name: 'Alfombra de lunares', price: 45 }, { id: 'huellita', slot: 'alfombra', name: 'Alfombra de huellita', price: 55 },
  { id: 'girasol', slot: 'izq', name: 'Girasol', price: 50 }, { id: 'guitarra', slot: 'izq', name: 'Guitarra', price: 110 }, { id: 'tele', slot: 'izq', name: 'Tele', price: 140 },
  { id: 'jukebox', slot: 'der', name: 'Rocola', price: 130 }, { id: 'tobogan', slot: 'der', name: 'Tobogán', price: 160 }, { id: 'cohete', slot: 'der', name: 'Cohete', price: 200 },
  { id: 'munecon', slot: 'der', name: 'Muñeco de nieve', price: 110, season: 'xmas' },
  { id: 'reloj', slot: 'cuadro', name: 'Reloj (con la hora de verdad)', price: 50 }, { id: 'pareja', slot: 'cuadro', name: 'Cuadro de ustedes', price: 70 },
  { id: 'retrato', slot: 'cuadro', name: 'Su retrato', price: 100 }, { id: 'calcetin', slot: 'cuadro', name: 'Calcetín navideño', price: 60, season: 'xmas' },
  { id: 'nubescolg', slot: 'techo', name: 'Nubes colgantes', price: 60 }, { id: 'pinata', slot: 'techo', name: 'Piñata', price: 90 }, { id: 'disco', slot: 'techo', name: 'Bola disco', price: 120 },
  { id: 'raton', slot: 'juguete', name: 'Ratoncito', price: 25 }, { id: 'patito', slot: 'juguete', name: 'Patito', price: 30 }, { id: 'cubos', slot: 'juguete', name: 'Cubitos', price: 35 },
  { id: 'varita', slot: 'juguete', name: 'Varita mágica', price: 0, rare: true },
  // 1.33.0: para acomodar (cualquier cosa va en cualquier cuarto; zone solo agrupa en la tienda)
  { id: 'sillon', slot: 'izq', name: 'Sillón', price: 120 }, { id: 'mesanoche', slot: 'izq', name: 'Mesita de noche', price: 80 },
  { id: 'mesita', slot: 'der', name: 'Mesita con flores', price: 70 },
  { id: 'repisa', slot: 'cuadro', name: 'Repisa con velas', price: 60 }, { id: 'cuadrofutari', slot: 'cuadro', name: 'Cuadro «Futari»', price: 50 },
  { id: 'foco', slot: 'techo', name: 'Foco de luz cálida', price: 45 }, { id: 'macetacolg', slot: 'techo', name: 'Maceta colgante', price: 55 },
  { id: 'libros', slot: 'juguete', name: 'Pila de libros', price: 30 }, { id: 'cojines', slot: 'juguete', name: 'Cojines', price: 35 },
  { id: 'regalos', slot: 'juguete', name: 'Cajas de regalo', price: 40 }, { id: 'maneki', slot: 'juguete', name: 'Gatito de la suerte', price: 70 },
  { id: 'toallas', slot: 'cuadro', name: 'Toallas', price: 40, zone: 'bano' }, { id: 'espejosol', slot: 'cuadro', name: 'Espejo de sol', price: 70, zone: 'bano' },
  { id: 'jabon', slot: 'juguete', name: 'Jabón con burbujas', price: 25, zone: 'bano' }, { id: 'alfbano', slot: 'juguete', name: 'Alfombrita de baño', price: 30, zone: 'bano' },
  { id: 'casitapajaro', slot: 'izq', name: 'Casita de pájaros', price: 90, zone: 'jardin' }, { id: 'farol', slot: 'izq', name: 'Farol', price: 80, zone: 'jardin' },
  { id: 'fuente', slot: 'der', name: 'Fuente', price: 150, zone: 'jardin' }, { id: 'banca', slot: 'der', name: 'Banca', price: 100, zone: 'jardin' },
  { id: 'flores', slot: 'juguete', name: 'Flores', price: 35, zone: 'jardin' }, { id: 'hongos', slot: 'juguete', name: 'Honguitos', price: 30, zone: 'jardin' },
];
// 1.33.0: cuartos de la casa (la Sala es la casita de siempre; los demás se compran) [id, emoji, nombre, precio]
export const HOUSE = [['sala', '🛋️', 'Sala', 0], ['bano', '🛁', 'Baño', 80], ['cuarto', '🛏️', 'Cuarto', 150], ['jardin', '🌳', 'Jardín', 250]];
// Lo que se puede mover con «Acomodar»: cuadro, techo, rincón, esquina y juguete. Cada cosa está dibujada en el lugar de su
// categoría; al moverla se guarda cuánto se corrió (dx, dy) y si está volteada (f). cx = centro para voltearla; x/y = hasta dónde
// se puede correr (los cuadros por la pared, lo del techo arriba, lo demás por el piso).
export const DECO_SLOTS = ['cuadro', 'techo', 'izq', 'der', 'juguete'];
// 1.37.0: el piso es más profundo, así que lo del piso se puede llevar más al fondo (y ahí se ve más chico)
export const MOVE = { cuadro: { cx: 41, x: [-36, 136], y: [-26, 64] }, techo: { cx: 100, x: [-70, 70], y: [0, 26] }, izq: { cx: 28, x: [-22, 150], y: [-56, 8] },
  der: { cx: 172, x: [-150, 22], y: [-56, 8] }, juguete: { cx: 44, x: [-38, 146], y: [-72, 4] },
  // 1.38.0: la cama de la Sala, la cama grande del Cuarto y el plato también se mueven (se guardan en pet.fix, no en place)
  cama: { cx: 100, x: [-52, 52], y: [-46, 6] }, camagrande: { cx: 100, x: [-30, 30], y: [-12, 0] }, plato: { cx: 170, x: [-150, 12], y: [-62, 6] } };
const BOTTOM = { izq: 186, der: 186, juguete: 193, cama: 186, camagrande: 196, plato: 188 };
// Qué se puede mover de cada cuarto además de los adornos
export const FIXED = { sala: ['cama', 'plato'], cuarto: ['camagrande'] };
const WALL_SLOTS = ['cuadro', 'techo'];
export const isWallSlot = slot => WALL_SLOTS.includes(slot);
// Dentro de los límites de su lugar y, en el piso, sin salirse hacia las paredes de los lados (al fondo el piso es más angosto)
// ex (1.39.0) = cuánto se amplió el cuarto hacia cada lado: lo de la pared y lo del piso pueden ir más lejos
export function clampDeco(slot, dx, dy, ex = 0) {
  const m = MOVE[slot] || MOVE.juguete, e = isWallSlot(slot) ? ex / K3 : ex;
  dx = Math.max(m.x[0] - e, Math.min(m.x[1] + e, dx)); dy = Math.max(m.y[0], Math.min(m.y[1], dy));
  const b = BOTTOM[slot];
  if (b != null) { const hw = (SIDE + ex) * (b + dy - VY) / (FB - VY) - 12, x = m.cx + dx; if (x < VX - hw) dx = VX - hw - m.cx; if (x > VX + hw) dx = VX + hw - m.cx; }
  return [dx, dy];
}
// Tamaño según qué tan al fondo está (lo de la pared ya se achica con la pared)
const depthK = (y, b) => Math.max(.5, Math.min(1.06, 1 + ((y - VY) / (b - VY) - 1) * .85));
export function moveTransform(slot, dx = 0, dy = 0, f = false) {
  const m = MOVE[slot] || MOVE.juguete, b = BOTTOM[slot];
  let t = `translate(${dx} ${dy})`;
  if (b != null) { const k = depthK(b + dy, b); if (Math.abs(k - 1) > .004) t += ` translate(${m.cx} ${b}) scale(${k.toFixed(3)}) translate(${-m.cx} ${-b})`; }
  if (f) t += ` translate(${2 * m.cx} 0) scale(-1 1)`;
  return t;
}
export const decoTransform = d => moveTransform(ITEM_BY[d.id]?.slot, d.dx || 0, d.dy || 0, !!d.f);
/* ---------- 1.38.0: la mascota camina por el cuarto ----------
   Su posición es un corrimiento (x, y) desde el centro de siempre (pies en y = FEET). bed = está encima de la cama.
   petZones dice dónde está la cama (con lo que se sube), el plato y por dónde puede caminar (box = [x0, x1, y0, y1]). */
const FEET = 180, PET_BOX = { sala: [-66, 66, -44, 8], bano: [-66, 14, -42, 6], jardin: [-68, 68, -38, 8] };
const bedLift = (room, w) => room === 'cuarto' ? -14 : room !== 'sala' || !w.cama ? null : w.cama === 'camita' || w.cama === 'nube' ? -8 : -4;
// Por dónde camina: lo de siempre más lo ampliado (en el Baño ampliado también pasa por detrás de la tina)
const petBox = (room, ex = 0) => { const b = PET_BOX[room] || [-40, 40, -10, 4]; return [b[0] - ex, (room === 'bano' && ex ? 66 : b[1]) + ex, b[2], b[3]]; };
export function petZones(room, wear = {}, fix = {}, ex = 0) {
  const f = k => [Number(fix[k]?.[0]) || 0, Number(fix[k]?.[1]) || 0], lift = bedLift(room, wear), bk = room === 'cuarto' ? 'camagrande' : 'cama';
  const bed = lift == null ? null : { x: f(bk)[0], y: f(bk)[1] + lift, b: BOTTOM[bk] + f(bk)[1], over: room !== 'cuarto' };
  const bowl = room === 'sala' ? clampPet(room, 170 + f('plato')[0] - 40 - 100, BOTTOM.plato + f('plato')[1] - FEET - 2, ex) : null;
  const box = PET_BOX[room] ? petBox(room, ex) : null;
  return { bed, bowl, box };
}
// Dentro de su zona y del piso (al fondo es más angosto)
export function clampPet(room, x, y, ex = 0) {
  const bx = petBox(room, ex);
  y = Math.max(bx[2], Math.min(bx[3], y));
  const hw = (SIDE + ex) * (FEET + y - VY) / (FB - VY) - 36;
  return { x: Math.max(Math.max(bx[0], -hw), Math.min(Math.min(bx[1], hw), x)), y };
}
// Transformación (CSS, para que pueda caminar con una transición) y profundidad para ordenarla con los muebles
export function petPlace(pos, z) {
  const k = pos.bed ? 1 : depthK(FEET + pos.y, FEET);
  return { tf: `translate(${pos.x.toFixed(1)}px, ${pos.y.toFixed(1)}px) scale(${k.toFixed(3)})`, b: pos.bed && z?.bed ? z.bed.b + (z.bed.over ? .5 : -.5) : FEET + pos.y };
}
// Antes (hasta 1.23) los muebles iban todos en «room»: a qué lugar de la casita pasa cada uno
export const LEGACY_ROOM = { cojin: 'cama', planta: 'izq', globos: 'der', luces: 'techo' };

/* ---------- Huevo ---------- */
function eggSVG(ready) {
  const id = 'eg' + (++uidN);
  return `<defs><radialGradient id="${id}" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#FFFFFF"/><stop offset=".55" stop-color="#FFF3DD"/><stop offset="1" stop-color="#F6DDB8"/></radialGradient></defs>
    <ellipse cx="80" cy="147" rx="32" ry="5" fill="#000" opacity=".2"/>
    <g class="${ready ? 'pa-wobble' : 'pa-breathe'}"><path d="M80 50 C 108 50, 120 94, 118 114 C 116 136, 100 145, 80 145 C 60 145, 44 136, 42 114 C 40 94, 52 50, 80 50 Z" fill="url(#${id})" stroke="#C9A77E" stroke-width="2.6"/>
    <path d="M58 92 q 10 -6 20 0 t 20 0 t 18 0" fill="none" stroke="#FF9DB4" stroke-width="5" stroke-linecap="round" opacity=".8"/>
    <circle cx="66" cy="114" r="5" fill="#9ED8FF" opacity=".8"/><circle cx="94" cy="120" r="7" fill="#FFD27A" opacity=".85"/><circle cx="96" cy="72" r="4" fill="#B9E6A2"/>
    <ellipse cx="66" cy="68" rx="7" ry="11" fill="#fff" opacity=".7" transform="rotate(20 66 68)"/>
    ${ready ? `<path d="M48 104 l 9 -8 l 8 8 l 9 -9 l 8 8 l 9 -8 l 8 8 l 9 -7 l 6 5" fill="none" stroke="#8A6A4E" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"/>` : ''}</g>`;
}

/* ---------- Partes ---------- */
function tailSVG(a, ol) {
  const f = a.fill;
  switch (a.tail) {
    case 'cat': return `<g class="pa-wag" style="transform-origin:104px 134px"><path d="M104 134 C 130 134, 134 110, 124 96" fill="none" stroke="${ol}" stroke-width="11" stroke-linecap="round"/><path d="M104 134 C 130 134, 134 110, 124 96" fill="none" stroke="${f}" stroke-width="6.5" stroke-linecap="round"/><path d="M127 104 C 128 100 126 97 124 96" fill="none" stroke="${a.stripe}" stroke-width="6.5" stroke-linecap="round"/></g>`;
    case 'dog': return `<g class="pa-wag fast" style="transform-origin:106px 128px"><ellipse cx="114" cy="120" rx="6" ry="11" fill="${shade(f, .12)}" stroke="${ol}" stroke-width="2.4" transform="rotate(35 114 120)"/></g>`;
    case 'puff': return `<circle cx="109" cy="136" r="8" fill="#fff" stroke="${ol}" stroke-width="2.4"/>`;
    case 'fox': return `<g class="pa-wag slow" style="transform-origin:104px 136px"><path d="M102 138 C 132 142, 146 112, 130 94 C 126 112, 118 124, 102 128 Z" fill="${f}" stroke="${ol}" stroke-width="2.6" stroke-linejoin="round"/><path d="M130 94 C 140 104, 138 116, 132 122 C 130 112, 128 102, 130 94 Z" fill="#FFF7EE"/></g>`;
    case 'otter': return `<g class="pa-wag slow" style="transform-origin:104px 136px"><path d="M102 140 C 124 148, 140 140, 146 126 C 136 134, 120 136, 104 132 Z" fill="${shade(f, .1)}" stroke="${ol}" stroke-width="2.4" stroke-linejoin="round"/></g>`;
    case 'unicorn': return `<g class="pa-wag slow" style="transform-origin:104px 134px">${['#FF8FC0', '#FFD84D', '#8FD3FF', '#B99CFF'].map((c, i) => `<path d="M104 ${132 - i * 3} C ${124 + i * 3} ${130 - i * 4}, ${130 + i * 2} ${112 - i * 3}, ${120 + i * 4} ${100 - i * 2}" fill="none" stroke="${c}" stroke-width="5" stroke-linecap="round"/>`).join('')}</g>`;
    case 'dino': return `<g class="pa-wag slow" style="transform-origin:104px 136px"><path d="M100 140 C 126 146, 144 134, 152 116 C 136 128, 118 130, 102 128 Z" fill="${f}" stroke="${ol}" stroke-width="2.6" stroke-linejoin="round"/>${[[120, 132], [134, 128], [146, 120]].map(([x, y]) => `<path d="M${x - 5} ${y} L${x} ${y - 8} L${x + 5} ${y - 1} Z" fill="#FFB547" stroke="${ol}" stroke-width="1.6" stroke-linejoin="round"/>`).join('')}</g>`;
    case 'nub': return `<circle cx="108" cy="138" r="5.5" fill="${a.limb || f}" stroke="${ol}" stroke-width="2.2"/>`;
    default: return '';
  }
}
function earsBack(a, ol, mood) {
  const droop = mood === 'triste' || mood === 'aburrido', st = `stroke="${ol}" stroke-width="2.6" stroke-linejoin="round"`;
  const side = (k, inner) => `<g ${droop ? `transform="rotate(${k * 22} ${80 + k * 30} 44)"` : `class="pa-ear${k > 0 ? ' r' : ''}" style="transform-origin:${80 + k * 26}px 44px"`}>${inner}</g>`;
  const m = (k, x) => 80 + k * x;
  switch (a.ear) {
    case 'cat': return [-1, 1].map(k => side(k, `<path d="M${m(k, 36)} 54 L${m(k, 34)} 20 L${m(k, 8)} 38 Z" fill="${a.fill}" ${st}/><path d="M${m(k, 32)} 48 L${m(k, 31)} 28 L${m(k, 15)} 40 Z" fill="${a.earIn}"/>`)).join('');
    case 'fox': return [-1, 1].map(k => side(k, `<path d="M${m(k, 40)} 56 L${m(k, 38)} 12 L${m(k, 8)} 38 Z" fill="${a.fill}" ${st}/><path d="M${m(k, 34)} 50 L${m(k, 35)} 24 L${m(k, 16)} 40 Z" fill="${a.earIn}"/><path d="M${m(k, 38.6)} 22 L${m(k, 38)} 12 L${m(k, 30)} 18 Z" fill="${a.earTip}"/>`)).join('');
    case 'bunny': return [-1, 1].map(k => `<g transform="rotate(${k * (droop ? 38 : 9)} ${m(k, 20)} 42)" ${droop ? '' : `class="pa-ear${k > 0 ? ' r' : ''}" style="transform-origin:${m(k, 20)}px 42px"`}><ellipse cx="${m(k, 20)}" cy="12" rx="11" ry="30" fill="${a.fill}" ${st}/><ellipse cx="${m(k, 20)}" cy="14" rx="5.5" ry="21" fill="${a.earIn}"/></g>`).join('');
    case 'round': return [-1, 1].map(k => `<circle cx="${m(k, 34)}" cy="${42 + (droop ? 5 : 0)}" r="13.5" fill="${a.earC}" ${st}/>${a.earIn ? `<circle cx="${m(k, 34)}" cy="${43 + (droop ? 5 : 0)}" r="7" fill="${a.earIn}"/>` : ''}`).join('');
    case 'fluffy': return [-1, 1].map(k => `<circle cx="${m(k, 42)}" cy="${54 + (droop ? 6 : 0)}" r="21" fill="${a.earC}" ${st} stroke-dasharray="5 2.5"/><circle cx="${m(k, 43)}" cy="${56 + (droop ? 6 : 0)}" r="11.5" fill="${a.earIn}"/>`).join('');
    case 'small': return [-1, 1].map(k => `<circle cx="${m(k, 28)}" cy="38" r="10" fill="${a.earC}" ${st}/><circle cx="${m(k, 28)}" cy="39" r="5.5" fill="${a.earIn}"/>`).join('');
    case 'tiny': return [-1, 1].map(k => `<circle cx="${m(k, 30)}" cy="42" r="7.5" fill="${a.earC}" ${st}/>`).join('');
    default: return '';
  }
}
const earsFront = (a, ol, mood) => a.ear !== 'dog' ? '' : [-1, 1].map(k => {
  const x = 80 + k * 34, sad = mood === 'triste' || mood === 'aburrido';
  return `<g ${sad ? '' : `class="pa-ear${k > 0 ? ' r' : ''}" style="transform-origin:${x}px 46px"`}><path d="M${x} 46 C ${x + k * 18} 46, ${x + k * 20} ${sad ? 86 : 78}, ${x + k * 8} ${sad ? 100 : 92} C ${x - k * 2} ${sad ? 100 : 94}, ${x - k * 8} 80, ${x - k * 4} 58 Z" fill="${a.earC}" stroke="${ol}" stroke-width="2.6" stroke-linejoin="round"/></g>`;
}).join('');

// Ojos, cejas, mejillas, nariz y boca según el ánimo
function faceSVG(a, ol, mood) {
  const E = [62, 98], EY = 80, ink = INK, lid = a.patches ? '#FFFFFF' : INK; // en las manchas del panda, los ojos cerrados van en blanco
  let s = '';
  const open = (big = 1) => E.map(x => `<g class="pa-blink" style="transform-origin:${x}px ${EY}px">${a.patches ? `<ellipse cx="${x}" cy="${EY}" rx="${9 * big}" ry="${11 * big}" fill="#fff"/>` : ''}<ellipse cx="${x}" cy="${EY}" rx="${7 * big}" ry="${9 * big}" fill="${ink}"/><circle cx="${x + 2.6}" cy="${EY - 3.6}" r="${3.2 * big}" fill="#fff"/><circle cx="${x - 2.4}" cy="${EY + 3.4}" r="${1.5 * big}" fill="#fff" opacity=".8"/></g>`).join('');
  const arcs = up => E.map(x => `<path d="M${x - 7} ${EY + (up ? 2 : -1)} Q ${x} ${EY + (up ? -8 : 6)} ${x + 7} ${EY + (up ? 2 : -1)}" fill="none" stroke="${lid}" stroke-width="3.2" stroke-linecap="round"/>`).join('');
  if (mood === 'amor' || mood === 'comiendo') s += arcs(true);
  else if (mood === 'dormido') s += arcs(false);
  else if (mood === 'aburrido') s += E.map(x => `<ellipse cx="${x}" cy="${EY + 2}" rx="7" ry="6" fill="${ink}"/><path d="M${x - 9} ${EY - 1} h 18" stroke="${ink}" stroke-width="3" stroke-linecap="round"/><circle cx="${x + 2.4}" cy="${EY + 2}" r="2" fill="#fff"/>`).join('');
  else s += open(mood === 'hambre' ? 1.12 : 1);
  if (mood === 'triste') s += E.map((x, i) => `<path d="M${x + (i ? 8 : -8)} ${EY - 15} L${x + (i ? -4 : 4)} ${EY - 12}" stroke="${ink}" stroke-width="2.8" stroke-linecap="round"/>`).join('') + `<path class="pa-tear" d="M57 90 q -4 7 0 9 q 4 -2 0 -9 z" fill="${TEAR}"/>`;
  s += [50, 110].map(x => `<ellipse cx="${x}" cy="93" rx="8.5" ry="4.8" fill="${BLUSH}" opacity="${mood === 'amor' ? .95 : mood === 'triste' ? .3 : .6}"/>`).join('');
  // Nariz y boca
  if (a.beak) {
    s += mood === 'hambre' || mood === 'comiendo'
      ? `<g ${mood === 'comiendo' ? 'class="pa-chew" style="transform-origin:80px 92px"' : ''}><path d="M72 88 L88 88 L80 94 Z" fill="${a.beak}" stroke="${shade(a.beak, .35)}" stroke-width="2" stroke-linejoin="round"/><path d="M73 97 L87 97 L80 102 Z" fill="${shade(a.beak, .1)}" stroke="${shade(a.beak, .35)}" stroke-width="2" stroke-linejoin="round"/></g>`
      : `<path d="M71 88 L89 88 L80 98 Z" fill="${a.beak}" stroke="${shade(a.beak, .35)}" stroke-width="2" stroke-linejoin="round"/>`;
  } else {
    if (a.muzzle) s += `<ellipse cx="80" cy="93" rx="15" ry="10.5" fill="${a.muzzle}"/>`;
    if (a.bigNose) s += `<ellipse cx="80" cy="88" rx="7.5" ry="9" fill="${a.bigNose}"/><ellipse cx="77.5" cy="84.5" rx="2" ry="2.6" fill="#fff" opacity=".5"/>`;
    else s += `<path d="M75.5 87 Q 80 84.6 84.5 87 Q 82.4 91.4 80 91.4 Q 77.6 91.4 75.5 87 Z" fill="${a.nose}"/>`;
    const my = a.bigNose ? 101 : 95;
    if (mood === 'feliz') s += `<path d="M72.5 ${my - 1} Q 76.2 ${my + 3.4} 80 ${my - 1} Q 83.8 ${my + 3.4} 87.5 ${my - 1}" fill="none" stroke="${ink}" stroke-width="2.4" stroke-linecap="round"/>${a.tongue ? `<path d="M77 ${my + 1.5} q 3 7 6 0 z" fill="#FF7E9D"/>` : ''}`;
    else if (mood === 'amor') s += `<path d="M73 ${my - 2} Q 80 ${my + 9} 87 ${my - 2} Z" fill="${MOUTH}"/><path d="M76.5 ${my + 2.4} Q 80 ${my + 6.4} 83.5 ${my + 2.4} Z" fill="#FF7E9D"/>`;
    else if (mood === 'comiendo') s += `<g class="pa-chew" style="transform-origin:80px ${my + 1}px"><ellipse cx="80" cy="${my + 1}" rx="5.5" ry="3.6" fill="${MOUTH}"/></g><circle cx="90" cy="${my + 4}" r="1.6" fill="#C8763A"/><circle cx="70" cy="${my + 6}" r="1.3" fill="#C8763A"/>`;
    else if (mood === 'hambre') s += `<ellipse cx="80" cy="${my + 1}" rx="3.8" ry="4.6" fill="${MOUTH}"/><path d="M85 ${my + 1} q 2.6 7 0 10" stroke="${TEAR}" stroke-width="2.6" fill="none" stroke-linecap="round"/>`;
    else if (mood === 'triste') s += `<path d="M74 ${my + 3} Q 80 ${my - 2.6} 86 ${my + 3}" fill="none" stroke="${ink}" stroke-width="2.4" stroke-linecap="round"/>`;
    else if (mood === 'aburrido') s += `<path d="M75 ${my + 1} h 10" stroke="${ink}" stroke-width="2.4" stroke-linecap="round"/>`;
    else s += `<ellipse cx="80" cy="${my + 1}" rx="2.4" ry="2" fill="${MOUTH}"/>`;
  }
  if (a.whiskers) s += [-1, 1].map(k => `<path d="M${80 + k * 16} 91 l ${k * 16} -3 M${80 + k * 16} 95 l ${k * 16} 2" stroke="${ol}" stroke-width="1.5" opacity=".55" stroke-linecap="round"/>`).join('');
  return s;
}

/* ---------- Ropa ---------- */
const OL = '#4A3346', sw = (w = 2.4) => `stroke="${OL}" stroke-width="${w}" stroke-linejoin="round"`;
const HEART = (x, y, s, c) => `<path d="M${x} ${y + 6 * s} c ${-9 * s} ${-7 * s} ${-9 * s} ${-15 * s} ${-3 * s} ${-15 * s} c ${2 * s} 0 ${3 * s} ${1 * s} ${3 * s} ${3 * s} c 0 ${-2 * s} ${1 * s} ${-3 * s} ${3 * s} ${-3 * s} c ${6 * s} 0 ${6 * s} ${8 * s} ${-3 * s} ${15 * s} z" fill="${c}"/>`;
const STAR = (x, y, r, c, extra = '') => `<path d="M${x} ${y - r} L${x + r * .29} ${y - r * .4} L${x + r * .95} ${y - r * .31} L${x + r * .47} ${y + r * .15} L${x + r * .59} ${y + r * .81} L${x} ${y + r * .5} L${x - r * .59} ${y + r * .81} L${x - r * .47} ${y + r * .15} L${x - r * .95} ${y - r * .31} L${x - r * .29} ${y - r * .4} Z" fill="${c}" ${extra}/>`;
const CLOTH = {
  mono: () => `<g transform="translate(52 44) rotate(-18)"><path d="M0 0 l -17 -10 l 0 20 z M0 0 l 17 -10 l 0 20 z" fill="#FF7FA8" ${sw()}/><circle r="5" fill="#E8456B" ${sw()}/></g>`,
  flor: () => `<g transform="translate(108 42)">${[0, 72, 144, 216, 288].map(r => `<ellipse cy="-8" rx="5.5" ry="8" fill="#fff" ${sw(2)} transform="rotate(${r})"/>`).join('')}<circle r="5" fill="#FFC93D" ${sw(2)}/></g>`,
  gorrito: () => `<g transform="rotate(-12 80 38)"><path d="M64 40 L80 2 L96 40 Z" fill="#7B5CFF" ${sw()}/><path d="M69 28 L91 28 M74 15 L86 15" stroke="#FFB547" stroke-width="4"/><circle cx="80" cy="2" r="5.5" fill="#FF5C8A" ${sw(2)}/></g>`,
  gorra: () => `<path d="M48 46 C 48 16, 112 16, 112 46 Z" fill="#3D8BFD" ${sw()}/><path d="M106 44 C 124 40, 134 46, 132 52 C 120 53, 108 50, 104 46 Z" fill="#2F6FD6" ${sw()}/><circle cx="80" cy="22" r="3" fill="#2F6FD6"/>`,
  boina: () => `<ellipse cx="74" cy="38" rx="34" ry="12" fill="#D7425A" ${sw()} transform="rotate(-8 74 38)"/><path d="M74 26 l 1 -7" stroke="${OL}" stroke-width="3" stroke-linecap="round"/>`,
  lana: () => `<path d="M42 50 C 40 8, 120 8, 118 50 Z" fill="#5BB4E8" ${sw()}/><rect x="40" y="42" width="80" height="12" rx="6" fill="#3E95CC" ${sw()}/><circle cx="80" cy="12" r="8" fill="#fff" ${sw(2)}/>`,
  sombrero: () => `<ellipse cx="80" cy="42" rx="42" ry="9" fill="#F2D48B" ${sw()}/><path d="M56 42 C 56 14, 104 14, 104 42 Z" fill="#F2D48B" ${sw()}/><path d="M57 35 Q 80 40 103 35" stroke="#E8456B" stroke-width="5" fill="none"/>`,
  cintillo: () => `<path d="M38 58 C 42 24, 118 24, 122 58" fill="none" stroke="#FF7FA8" stroke-width="5.5" stroke-linecap="round"/>${[[60, 32], [80, 27], [100, 32]].map(([x, y]) => STAR(x, y, 7, '#FFD84D', sw(1.6))).join('')}`,
  corona: () => `<path d="M60 42 L57 16 L70 28 L80 10 L90 28 L103 16 L100 42 Z" fill="#FFC93D" ${sw()}/><circle cx="80" cy="34" r="3.6" fill="#FF5C8A"/><circle cx="66" cy="36" r="2.4" fill="#7FD3FF"/><circle cx="94" cy="36" r="2.4" fill="#7FD3FF"/>`,
  reno: () => [-1, 1].map(k => `<path d="M${80 + k * 22} 40 C ${80 + k * 26} 26, ${80 + k * 30} 16, ${80 + k * 36} 6 M${80 + k * 27} 22 C ${80 + k * 36} 20, ${80 + k * 40} 22, ${80 + k * 44} 18 M${80 + k * 30} 14 l ${k * -6} -8" fill="none" stroke="#8B5A3C" stroke-width="5" stroke-linecap="round"/>`).join('') + `<path d="M44 46 C 50 30, 110 30, 116 46" fill="none" stroke="#C0392B" stroke-width="4"/>`,
  santa: () => `<path d="M44 46 C 48 18, 90 2, 116 16 C 126 22, 128 32, 124 40 L118 32 C 112 24, 100 24, 96 32 Z" fill="#E63946" ${sw()}/><rect x="40" y="38" width="76" height="13" rx="6.5" fill="#fff" ${sw()}/><circle cx="124" cy="42" r="7" fill="#fff" ${sw(2)}/>`,
  aureola: () => `<ellipse class="pa-float" cx="80" cy="16" rx="25" ry="6.5" fill="none" stroke="#FFD84D" stroke-width="4.5"/>`,
  lentes: () => `<g fill="rgba(255,255,255,.22)" ${sw(2.6)}><circle cx="62" cy="80" r="12"/><circle cx="98" cy="80" r="12"/></g><path d="M74 79 Q 80 75 86 79" stroke="${OL}" stroke-width="2.6" fill="none"/>`,
  gafas: () => `<g fill="${OL}"><rect x="48" y="72" width="28" height="16" rx="7"/><rect x="84" y="72" width="28" height="16" rx="7"/></g><path d="M76 78 h 8" stroke="${OL}" stroke-width="3"/><path d="M53 76 l 6 -2 M89 76 l 6 -2" stroke="#fff" stroke-width="2" opacity=".75" stroke-linecap="round"/>`,
  corazones: () => `<g opacity=".92">${HEART(62, 74, 1.25, '#FF4D7E')}${HEART(98, 74, 1.25, '#FF4D7E')}</g><path d="M70 78 h 20" stroke="#C7304F" stroke-width="2.4"/>`,
  monoculo: () => `<circle cx="98" cy="80" r="12" fill="rgba(255,255,255,.2)" stroke="#D9A520" stroke-width="3"/><path d="M110 82 C 116 96, 112 108, 104 116" fill="none" stroke="#D9A520" stroke-width="1.6"/>`,
  estrellas: () => `${STAR(62, 80, 15, 'rgba(255,216,77,.75)', sw(2))}${STAR(98, 80, 15, 'rgba(255,216,77,.75)', sw(2))}`,
  corbatin: () => `<path d="M80 110 l -15 -9 l 0 18 z M80 110 l 15 -9 l 0 18 z" fill="#E8456B" ${sw()}/><circle cx="80" cy="110" r="4.6" fill="#C7304F" ${sw(2)}/>`,
  collar: () => `<path d="M54 104 Q 80 118 106 104" stroke="#E8456B" stroke-width="5.5" fill="none" stroke-linecap="round"/><circle cx="80" cy="115" r="6.5" fill="#FFC93D" ${sw(2)}/><circle cx="80" cy="117" r="1.6" fill="${OL}"/>`,
  panuelo: () => `<path d="M54 104 Q 80 112 106 104 L80 130 Z" fill="#E63946" ${sw()}/>${[[72, 110], [86, 111], [79, 119]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="2" fill="#fff"/>`).join('')}`,
  bufanda: () => `<path d="M50 102 Q 80 114 110 102 L110 112 Q 80 124 50 112 Z" fill="#7B5CFF" ${sw()}/><path d="M92 112 l 4 24 l 11 -3 l -5 -22 z" fill="#7B5CFF" ${sw()}/>`,
  bufnav: () => `<path d="M50 102 Q 80 114 110 102 L110 112 Q 80 124 50 112 Z" fill="#E63946" ${sw()}/><path d="M60 106 l 4 8 M72 109 l 4 8 M84 109 l 4 8 M96 107 l 4 8" stroke="#fff" stroke-width="3"/><path d="M92 112 l 4 24 l 11 -3 l -5 -22 z" fill="#2E9E5B" ${sw()}/>`,
  perlas: () => [...Array(9)].map((_, i) => { const t = i / 8, x = 56 + t * 48, y = 104 + Math.sin(t * Math.PI) * 10; return `<circle cx="${x}" cy="${y}" r="3.6" fill="#FFF8F0" stroke="#C9B8A8" stroke-width="1.2"/>`; }).join(''),
  medalla: () => `<path d="M70 104 L80 120 L90 104" fill="none" stroke="#3D8BFD" stroke-width="5"/><circle cx="80" cy="124" r="8" fill="#FFC93D" ${sw(2)}/>${STAR(80, 124, 4.5, '#E0A000')}`,
  camiseta: () => `<rect x="40" y="100" width="80" height="50" fill="#6EC3FF"/>${[0, 1, 2, 3].map(i => `<rect x="40" y="${106 + i * 11}" width="80" height="4.5" fill="#fff" opacity=".85"/>`).join('')}`,
  sueter: () => `<rect x="40" y="100" width="80" height="50" fill="#E8456B"/><rect x="40" y="100" width="80" height="7" fill="#C7304F"/>${HEART(80, 116, 1.1, '#FFF0F4')}`,
  overol: () => `<rect x="40" y="122" width="80" height="30" fill="#4E7FC6"/><rect x="64" y="112" width="32" height="14" rx="3" fill="#4E7FC6"/><path d="M64 113 L58 98 M96 113 L102 98" stroke="#3D69A8" stroke-width="5"/><circle cx="67" cy="116" r="2.4" fill="#FFC93D"/><circle cx="93" cy="116" r="2.4" fill="#FFC93D"/>`,
  impermeable: () => `<rect x="40" y="100" width="80" height="50" fill="#FFD23F"/><path d="M80 100 v 48" stroke="#E0B41E" stroke-width="2.6"/>${[112, 124, 136].map(y => `<circle cx="85" cy="${y}" r="2.2" fill="#C99A12"/>`).join('')}`,
  hoja: () => `<path d="M80 36 v -12" stroke="#4E9F5A" stroke-width="3" stroke-linecap="round"/><path d="M80 26 C 70 12, 58 18, 61 24 C 65 29, 75 29, 80 26 Z M80 24 C 88 8, 101 13, 98 20 C 94 25, 86 26, 80 24 Z" fill="#7BD389" ${sw(2)}/>`,
  diadema: () => `<path d="M40 58 C 44 24, 116 24, 120 58" fill="none" stroke="#2B1E2E" stroke-width="4.5" stroke-linecap="round"/>${[-1, 1].map(k => `<path d="M${80 + k * 26} 33 L${80 + k * 24} 8 L${80 + k * 10} 28 Z" fill="#2B1E2E"/><path d="M${80 + k * 23} 29 L${80 + k * 22} 15 L${80 + k * 14} 27 Z" fill="#FF9DB4"/>`).join('')}`,
  chef: () => `<rect x="60" y="28" width="40" height="15" rx="3" fill="#fff" ${sw()}/><path d="M60 30 C 46 28, 48 4, 66 9 C 68 -2, 92 -2, 94 9 C 112 4, 114 28, 100 30 Z" fill="#fff" ${sw()}/>`,
  vaquero: () => `<path d="M30 46 Q 80 60 130 46 Q 122 38 108 42 L102 16 Q 80 8 58 16 L52 42 Q 38 38 30 46 Z" fill="#B07A45" ${sw()}/><path d="M53 38 Q 80 44 107 38" stroke="#6B4423" stroke-width="5" fill="none"/>`,
  pirata: () => `<path d="M36 46 C 48 36, 112 36, 124 46 C 114 14, 46 14, 36 46 Z" fill="#2B1E2E" ${sw()}/><path d="M42 42 C 56 36, 104 36, 118 42" stroke="#D9A520" stroke-width="2.6" fill="none"/><circle cx="80" cy="28" r="5.5" fill="#fff"/><path d="M75 36 l 10 -4 M75 32 l 10 4" stroke="#fff" stroke-width="2.2" stroke-linecap="round"/>`,
  audifonos: () => `<path d="M36 78 C 34 22, 126 22, 124 78" fill="none" stroke="#3D3A4F" stroke-width="6" stroke-linecap="round"/>${[30, 130].map(x => `<rect x="${x - 9}" y="66" width="18" height="28" rx="8" fill="#FF5C8A" ${sw()}/>`).join('')}`,
  tiara: () => `<path d="M54 42 Q 80 32 106 42 L101 30 L94 22 L88 30 L80 12 L72 30 L66 22 L59 30 Z" fill="#EDE8F7" stroke="#9C8FC2" stroke-width="2" stroke-linejoin="round"/><circle cx="80" cy="30" r="4" fill="#FF7FA8"/><circle cx="66" cy="34" r="2.2" fill="#7FD3FF"/><circle cx="94" cy="34" r="2.2" fill="#7FD3FF"/>`,
  mago: () => `<path d="M54 44 L86 -12 L106 44 Z" fill="#4B3B8F" ${sw()}/><ellipse cx="80" cy="44" rx="36" ry="7" fill="#4B3B8F" ${sw()}/>${STAR(84, 14, 5, '#FFD84D')}${STAR(70, 32, 3.6, '#FFD84D')}${STAR(94, 30, 3, '#FFD84D')}`,
  bigote: () => `<path d="M80 92 C 74 87, 62 87, 57 96 C 65 93, 72 96, 80 94 C 88 96, 95 93, 103 96 C 98 87, 86 87, 80 92 Z" fill="#5A3A2A"/>`,
  payaso: () => `<circle cx="80" cy="88" r="7.5" fill="#FF3B3B" ${sw(2)}/><circle cx="77.5" cy="85.5" r="2" fill="#fff" opacity=".7"/>`,
  antifaz: () => `<path fill-rule="evenodd" d="M42 76 C 52 64, 70 66, 80 74 C 90 66, 108 64, 118 76 C 118 90, 98 94, 80 85 C 62 94, 42 90, 42 76 Z M53 80 a 9 10 0 1 0 18 0 a 9 10 0 1 0 -18 0 Z M89 80 a 9 10 0 1 0 18 0 a 9 10 0 1 0 -18 0 Z" fill="#7B4FD9" ${sw(2)}/>`,
  lentes3d: () => `<rect x="48" y="71" width="28" height="18" rx="3" fill="rgba(255,70,70,.55)" stroke="#fff" stroke-width="3"/><rect x="84" y="71" width="28" height="18" rx="3" fill="rgba(70,210,255,.55)" stroke="#fff" stroke-width="3"/><path d="M76 78 h 8" stroke="#fff" stroke-width="3"/>`,
  babero: () => `<path d="M58 104 Q 80 112 102 104 C 103 128, 57 128, 58 104 Z" fill="#fff" ${sw()}/>${HEART(80, 112, .7, '#FF8FA8')}`,
  corbata: () => `<path d="M74 104 L86 104 L82 111 L78 111 Z" fill="#3D6FD6" ${sw(2)}/><path d="M78 111 L74 134 L80 140 L86 134 L82 111 Z" fill="#3D6FD6" ${sw(2)}/><path d="M76 122 l 8 -4 M75 130 l 10 -5" stroke="#FFD84D" stroke-width="2"/>`,
  lei: () => [...Array(9)].map((_, i) => { const t = i / 8, x = 54 + t * 52, y = 104 + Math.sin(t * Math.PI) * 13; return `<circle cx="${x}" cy="${y}" r="5" fill="${['#FF5C8A', '#FFD84D', '#B99CFF', '#FF9C55'][i % 4]}" stroke="#fff" stroke-width="1.4"/>`; }).join(''),
  cadena: () => `<path d="M56 104 Q 80 122 104 104" stroke="#E0B040" stroke-width="3.6" fill="none" stroke-dasharray="4 2.4"/>${HEART(80, 116, .9, '#FFC93D')}`,
  pijama: () => `<rect x="40" y="100" width="80" height="50" fill="#9DB8F0"/>${[[60, 118], [96, 126], [74, 138]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="5" fill="#FFF3C4"/><circle cx="${x + 2.5}" cy="${y - 1.5}" r="4.4" fill="#9DB8F0"/>`).join('')}${STAR(88, 110, 3.4, '#FFF3C4')}${STAR(64, 134, 3, '#FFF3C4')}`,
  hawaiana: () => `<rect x="40" y="100" width="80" height="50" fill="#36B5E5"/>${[[58, 116, '#FF5C8A'], [96, 112, '#FFD84D'], [72, 136, '#FFD84D'], [102, 134, '#FF5C8A']].map(([x, y, c]) => [0, 72, 144, 216, 288].map(r => `<ellipse cx="${x}" cy="${y - 4}" rx="2.6" ry="4" fill="${c}" transform="rotate(${r} ${x} ${y})"/>`).join('') + `<circle cx="${x}" cy="${y}" r="2" fill="#fff"/>`).join('')}<path d="M70 100 L80 114 L90 100" fill="#fff"/>`,
  chaleco: () => `<rect x="40" y="100" width="80" height="50" fill="#FFFFFF"/><path d="M40 100 H72 L78 150 H40 Z M120 100 H88 L82 150 H120 Z" fill="#5B4A7A"/><circle cx="76" cy="124" r="1.8" fill="#FFD84D"/><circle cx="84" cy="124" r="1.8" fill="#FFD84D"/>`,
  esmoquin: () => `<rect x="40" y="100" width="80" height="50" fill="#2B2838"/><path d="M68 100 L80 132 L92 100 Z" fill="#fff"/><path d="M80 108 l -8 -5 v 10 z M80 108 l 8 -5 v 10 z" fill="#E8456B"/><circle cx="80" cy="118" r="1.6" fill="#2B2838"/><circle cx="80" cy="125" r="1.6" fill="#2B2838"/>`,
  astronauta: () => `<rect x="40" y="100" width="80" height="50" fill="#F4F6FA"/><rect x="66" y="114" width="28" height="18" rx="4" fill="#B6C4DA" stroke="#7D8BA3" stroke-width="1.6"/><circle cx="73" cy="123" r="2.6" fill="#FF5C8A"/><circle cx="80" cy="123" r="2.6" fill="#5EE0A0"/><circle cx="87" cy="123" r="2.6" fill="#FFD84D"/><rect x="46" y="104" width="12" height="8" fill="#3D6FD6"/>`,
  sueternav: () => `<rect x="40" y="100" width="80" height="50" fill="#2E9E5B"/><path d="M40 114 l 8 -6 l 8 6 l 8 -6 l 8 6 l 8 -6 l 8 6 l 8 -6 l 8 6 l 8 -6 l 8 6" fill="none" stroke="#fff" stroke-width="3"/>${STAR(80, 130, 6, '#FFD84D')}<circle cx="64" cy="128" r="2.6" fill="#E63946"/><circle cx="96" cy="128" r="2.6" fill="#E63946"/>`,
};
// Capas: van detrás del cuerpo
const BACK = {
  capa: () => `<path d="M54 104 C 38 126, 40 146, 54 150 L106 150 C 120 146, 122 126, 106 104 Z" fill="#E63946" ${sw()}/>`,
  capaestrellas: () => `<path d="M54 104 C 38 126, 40 146, 54 150 L106 150 C 120 146, 122 126, 106 104 Z" fill="#26306B" ${sw()}/>${[[52, 132], [64, 144], [104, 134], [96, 146]].map(([x, y]) => STAR(x, y, 4, '#FFD84D')).join('')}`,
};
const BODY_ITEMS = ['camiseta', 'sueter', 'overol', 'impermeable', 'sueternav', 'pijama', 'hawaiana', 'chaleco', 'esmoquin', 'astronauta'];
// Encima del cuerpo, sin recortar (se sale de su forma)
const FRONT = {
  tutu: () => `<path d="M46 126 Q 80 134 114 126 L124 142 Q 112 150 100 144 Q 90 152 80 145 Q 70 152 60 144 Q 48 150 36 142 Z" fill="#FFB3D1" stroke="#E87FA6" stroke-width="2" stroke-linejoin="round"/><path d="M48 128 Q 80 136 112 128" stroke="#FF7FA8" stroke-width="4" fill="none"/>`,
};

/* ---------- Mascota ---------- */
// mood: feliz | amor | comiendo | hambre | aburrido | triste | dormido · stage: 1..5 · wear: { head, face, neck, body }
// holding: 'carta' (tiene un recado en las manos) · party: gorrito de cumpleaños encima de todo
export function petSVG({ species = '🐱', mood = 'feliz', stage = 3, wear = {}, egg = false, ready = false, holding = null, party = false } = {}) {
  if (egg) return eggSVG(ready);
  if (DISFRAZ[wear.disfraz]) species = DISFRAZ[wear.disfraz]; // con disfraz parece otro animal
  const a = ART[species] || ART['🐱'], id = 'pa' + (++uidN), k = SCALE[stage] || .86;
  const ol = a.line || shade(a.fill, .42), st = `stroke="${ol}" stroke-width="2.6" stroke-linejoin="round"`;
  const limb = a.limb || a.fill, feet = a.feet || limb;
  const head = `<ellipse cx="80" cy="74" rx="46" ry="40"/>`, body = `<ellipse cx="80" cy="123" rx="30" ry="23.5"/>`;
  const sleep = mood === 'dormido', wearOn = { ...wear }; if (party) wearOn.head = 'gorrito';
  // Cuerpo, bracitos y patitas
  let bodyS = `<g>${BACK[wearOn.body]?.() || ''}${tailSVG(a, ol)}
    <ellipse cx="66" cy="144" rx="10.5" ry="5.6" fill="${feet}" ${st}/><ellipse cx="94" cy="144" rx="10.5" ry="5.6" fill="${feet}" ${st}/>
    <ellipse cx="80" cy="123" rx="30" ry="23.5" fill="${a.fill}" ${st}/>
    <g clip-path="url(#${id}b)">${a.belly ? `<ellipse cx="80" cy="128" rx="18" ry="15" fill="${a.belly}"/>` : ''}${BODY_ITEMS.includes(wearOn.body) ? CLOTH[wearOn.body]() : ''}</g>
    <ellipse cx="80" cy="123" rx="30" ry="23.5" fill="none" ${st}/>${FRONT[wearOn.body]?.() || ''}`;
  if (holding === 'carta') bodyS += `<g class="pa-float"><rect x="64" y="110" width="32" height="22" rx="3" fill="#FFF8EC" ${st}/><path d="M64 112 L80 124 L96 112" fill="none" ${st}/>${HEART(80, 120, .55, '#FF4D7E')}</g>
    <ellipse cx="62" cy="118" rx="7" ry="9" fill="${limb}" ${st}/><ellipse cx="98" cy="118" rx="7" ry="9" fill="${limb}" ${st}/>`;
  else if (a.flippers) bodyS += [-1, 1].map(k2 => `<g class="pa-flap${k2 > 0 ? ' r' : ''}" style="transform-origin:${80 + k2 * 26}px 110px"><path d="M${80 + k2 * 26} 108 C ${80 + k2 * 40} 114, ${80 + k2 * 40} 130, ${80 + k2 * 34} 136 C ${80 + k2 * 30} 130, ${80 + k2 * 27} 120, ${80 + k2 * 25} 116 Z" fill="${a.fill}" ${st}/></g>`).join('');
  else bodyS += [-1, 1].map(k2 => `<ellipse cx="${80 + k2 * 26}" cy="120" rx="7.5" ry="10.5" fill="${limb}" ${st} transform="rotate(${k2 * -24} ${80 + k2 * 26} 120)"/>`).join('');
  bodyS += '</g>';
  // Cabeza con su brillo y marcas
  let marks = '';
  if (a.stripe) marks += `<path d="M73 36 l 2 10 M80 34 v 12 M87 36 l -2 10" stroke="${a.stripe}" stroke-width="3.6" stroke-linecap="round"/>`;
  if (a.patch) marks += `<ellipse cx="99" cy="78" rx="16" ry="14" fill="${a.patch}"/>`;
  if (a.mask) marks += `<path d="M30 88 C 48 76, 68 84, 80 92 C 92 84, 112 76, 130 88 L130 120 L30 120 Z" fill="${a.mask}"/>`;
  if (a.face) marks += `<path d="M80 112 C 38 106, 34 60, 60 50 C 70 47, 77 53, 80 61 C 83 53, 90 47, 100 50 C 126 60, 122 106, 80 112 Z" fill="${a.face}"/>`;
  if (a.patches) marks += [-1, 1].map(k2 => `<ellipse cx="${80 + k2 * 18}" cy="81" rx="12" ry="14" fill="${a.patches}" transform="rotate(${k2 * -22} ${80 + k2 * 18} 81)"/>`).join('');
  const cheeks = a.cheeks ? [-1, 1].map(k2 => `<ellipse cx="${80 + k2 * 36}" cy="98" rx="15" ry="12" fill="${a.cheeks}" ${st}/>`).join('') : '';
  const spikes = a.spikes ? [[50, 44, -40], [64, 34, -18], [80, 30, 0], [96, 34, 18], [110, 44, 40]].map(([x, y, r]) => `<path d="M${x - 8} ${y + 6} L${x} ${y - 10} L${x + 8} ${y + 6} Z" fill="#FFB547" stroke="${ol}" stroke-width="2.2" stroke-linejoin="round" transform="rotate(${r} ${x} ${y})"/>`).join('') : '';
  const horn = a.horn ? `<path d="M73 40 L80 4 L87 40 Z" fill="#FFE07A" stroke="#E0A000" stroke-width="2" stroke-linejoin="round"/><path d="M75 32 L85 28 M77 22 L84 19 M78 13 L82 11" stroke="#E0A000" stroke-width="1.6"/>` : '';
  const mane = a.mane ? [['#FF8FC0', 46, 44, 10], ['#B99CFF', 38, 58, 9], ['#8FD3FF', 36, 73, 8], ['#FFD84D', 64, 36, 8]].map(([c, x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}" stroke="${ol}" stroke-width="1.8"/>`).join('') : '';
  const headS = `${spikes}${earsBack(a, ol, mood)}<ellipse cx="80" cy="74" rx="46" ry="40" fill="${a.fill}"/>
    <g clip-path="url(#${id}h)">${marks}<ellipse cx="80" cy="74" rx="46" ry="40" fill="url(#${id}g)"/></g>
    <ellipse cx="80" cy="74" rx="46" ry="40" fill="none" ${st}/>${mane}${horn}${cheeks}${earsFront(a, ol, mood)}${faceSVG(a, ol, mood)}`;
  const acc = ['neck', 'face', 'head'].map(s => (s === 'face' && sleep) ? '' : CLOTH[wearOn[s]]?.() || '').join('');
  // Efectos
  let fx = '';
  if (mood === 'amor') fx += [[34, 44, 0], [124, 34, .5], [118, 70, 1]].map(([x, y, d]) => `<g class="pa-heartup" style="animation-delay:${d}s">${HEART(x, y, 1, '#FF4D7E')}</g>`).join('');
  if (sleep) fx += `<text class="pa-z" x="122" y="42" font-family="Sora, sans-serif" font-weight="800" font-size="18" fill="#B9A6F5">z</text><text class="pa-z" style="animation-delay:1.1s" x="134" y="26" font-family="Sora, sans-serif" font-weight="800" font-size="13" fill="#B9A6F5">z</text>`;
  if (stage >= 5) fx += [[30, 60, .2], [132, 74, .7], [40, 120, 1.2], [126, 124, 1.6]].map(([x, y, d]) => `<path class="pa-spark" style="animation-delay:${d}s" d="M${x} ${y - 7} l 2 5 l 5 2 l -5 2 l -2 5 l -2 -5 l -5 -2 l 5 -2 z" fill="#FFE07A"/>`).join('');
  const anim = sleep ? 'pa-breathe' : mood === 'triste' || mood === 'aburrido' ? 'pa-breathe slow' : mood === 'amor' ? 'pa-wiggle' : 'pa-squish';
  return `<defs><radialGradient id="${id}g" cx=".32" cy=".22" r=".75"><stop offset="0" stop-color="#fff" stop-opacity=".55"/><stop offset=".5" stop-color="#fff" stop-opacity="0"/></radialGradient>
      <clipPath id="${id}h">${head}</clipPath><clipPath id="${id}b">${body}</clipPath></defs>
    <ellipse cx="80" cy="147" rx="${34 * k}" ry="${5 * k + 1}" fill="#000" opacity=".2"/>
    <g transform="translate(80 146) scale(${k}) translate(-80 -146)"><g class="${anim}" style="transform-origin:80px 146px">${bodyS}${headS}${acc}</g>${fx}</g>`;
}

/* ---------- Casita ---------- */
export const timeOfDay = (h = new Date().getHours()) => h >= 6 && h < 17 ? 'dia' : h >= 17 && h < 19 ? 'tarde' : 'noche';
// Clima de Open-Meteo (weather_code): despejado, nublado, niebla, lluvia, nieve, tormenta
export const weatherKind = code => code == null ? null : code <= 1 ? 'sol' : code <= 3 ? 'nubes' : code <= 48 ? 'niebla' : code >= 95 ? 'tormenta' : (code >= 71 && code <= 77) || code === 85 || code === 86 ? 'nieve' : 'lluvia';
const WALL = { '': ['#FBEFE6', null], rayas: ['#FFE3EC', 'rayas'], ladrillo: ['#E8B79E', 'ladrillo'], paredestrellas: ['#2F3A6B', 'estrellas'], madera: ['#E6C29B', 'madera'], nubes: ['#CDE9FF', 'nubes'],
  corazones: ['#FFE6EE', 'corazones'], selva: ['#D3F0D8', 'selva'], atardecer: ['#FFB28A', 'atardecer'] };
const FLOOR = { '': '#D9A877', baldosa: '#EDEAF2', alfombrado: '#6F8FD8', cesped: '#8FCF6E', marmol: '#F4F1EC', arena: '#F2D9A6', tablero: '#FFFFFF' };
function wallSVG(id) {
  const [c, p] = WALL[id] || WALL[''];
  let s = `<rect width="200" height="152" fill="${c}"/>`;
  if (p === 'rayas') s += [...Array(10)].map((_, i) => `<rect x="${i * 20 + 6}" y="0" width="8" height="152" fill="#FFF6F9"/>`).join('');
  if (p === 'ladrillo') for (let r = 0; r < 8; r++) for (let c2 = -1; c2 < 7; c2++) s += `<rect x="${c2 * 32 + (r % 2) * 16 + 2}" y="${r * 19 + 2}" width="29" height="16" rx="2" fill="#D99B80"/>`;
  if (p === 'estrellas') s += [[20, 30], [60, 16], [96, 40], [40, 70], [90, 100], [24, 120], [60, 132], [110, 120]].map(([x, y]) => STAR(x, y, 4, '#FFE07A')).join('');
  if (p === 'madera') s += [...Array(9)].map((_, i) => `<rect x="${i * 23}" y="0" width="2" height="152" fill="#C99A6E"/>`).join('');
  if (p === 'corazones') for (let r = 0; r < 6; r++) for (let c2 = 0; c2 < 7; c2++) s += HEART(c2 * 30 + (r % 2) * 15 + 8, r * 26 + 6, .55, '#FFB8CC');
  if (p === 'selva') s += [[14, 20, 30], [60, 70, -20], [100, 14, 15], [30, 110, -35], [96, 104, 40], [160, 120, 10]].map(([x, y, r]) => `<path d="M${x} ${y} c 10 -14 26 -12 30 0 c -10 10 -24 10 -30 0 z" fill="#86D193" transform="rotate(${r} ${x} ${y})"/><path d="M${x} ${y} h 28" stroke="#5DB06B" stroke-width="1.2" transform="rotate(${r} ${x} ${y})"/>`).join('');
  if (p === 'atardecer') s += ['#FFC48A', '#FF9E9E', '#E48AC0', '#B48AD9'].map((c2, i) => `<rect y="${38 + i * 28}" width="200" height="${152 - 38 - i * 28}" fill="${c2}"/>`).join('') + `<circle cx="60" cy="60" r="18" fill="#FFE39A" opacity=".8"/>`;
  if (p === 'nubes') s += [[30, 40], [90, 20], [60, 100], [20, 130], [100, 80]].map(([x, y]) => `<g fill="#fff" opacity=".9"><ellipse cx="${x}" cy="${y}" rx="14" ry="6"/><ellipse cx="${x + 8}" cy="${y - 4}" rx="8" ry="6"/></g>`).join('');
  return s;
}
function floorSVG(id) {
  const c = FLOOR[id] || FLOOR[''];
  let s = `<rect y="150" width="200" height="50" fill="${c}"/>`;
  if (!id) s += [0, 1, 2].map(i => `<path d="M0 ${162 + i * 13} H200" stroke="#C4915F" stroke-width="1.4"/>`).join('') + [30, 90, 150, 60, 120, 180].map((x, i) => `<path d="M${x} ${i < 3 ? 150 : 163} v 12" stroke="#C4915F" stroke-width="1.4"/>`).join('');
  if (id === 'baldosa') s += [...Array(10)].map((_, i) => `<path d="M${i * 22} 150 v 50" stroke="#D3CEDC" stroke-width="1.2"/>`).join('') + `<path d="M0 172 H200" stroke="#D3CEDC" stroke-width="1.2"/>`;
  if (id === 'cesped') s += [...Array(24)].map((_, i) => `<path d="M${i * 9 + 3} 200 l 2 -8 l 2 8" fill="#6FB552"/>`).join('');
  if (id === 'arena') s += [...Array(30)].map((_, i) => `<circle cx="${(i * 37) % 200 + 3}" cy="${154 + (i * 13) % 44}" r="1.2" fill="#D9B97E"/>`).join('') + `<path d="M150 192 q 6 -6 12 0" stroke="#FF9C55" stroke-width="3" fill="none"/>`;
  if (id === 'tablero') for (let r = 0; r < 3; r++) for (let c2 = 0; c2 < 10; c2++) if ((r + c2) % 2) s += `<rect x="${c2 * 20}" y="${150 + r * 17}" width="20" height="17" fill="#3B3346"/>`;
  if (id === 'marmol') s += `<path d="M10 160 q 30 10 50 4 t 60 12 M90 190 q 30 -8 60 0" stroke="#D9D2C7" stroke-width="1.4" fill="none"/>`;
  return s + `<rect y="148" width="200" height="5" fill="#fff" opacity=".55"/>`;
}
function windowSVG({ time, weather, wear, xmas }) {
  const sky = { dia: ['#8FD1FF', '#D7F0FF'], tarde: ['#FF9478', '#FFD69A'], noche: ['#1E1640', '#3A2A6E'] }[time];
  const w = weatherKind(weather?.code), gray = w === 'nubes' || w === 'lluvia' || w === 'tormenta' || w === 'niebla';
  let s = `<rect x="130" y="26" width="54" height="58" rx="4" fill="${gray && time !== 'noche' ? '#AFC4D6' : sky[1]}"/><rect x="130" y="26" width="54" height="30" rx="4" fill="${gray && time !== 'noche' ? '#9DB2C6' : sky[0]}" opacity=".9"/>`;
  if (time === 'noche') s += `<circle cx="168" cy="42" r="8" fill="#FFF3C4"/><circle cx="172" cy="39" r="7" fill="#2A1F58"/>` + [[140, 36], [150, 60], [176, 66], [142, 74]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1.2" fill="#fff"/>`).join('');
  else if (!gray) s += `<circle cx="168" cy="${time === 'tarde' ? 64 : 42}" r="9" fill="#FFE07A"/>`;
  if (gray || w === 'nubes') s += `<g fill="#fff" opacity=".9"><ellipse cx="148" cy="44" rx="12" ry="5.5"/><ellipse cx="156" cy="40" rx="8" ry="6"/><ellipse cx="170" cy="56" rx="10" ry="4.5"/></g>`;
  if (w === 'lluvia' || w === 'tormenta') s += `<g class="pa-rain">${[[140, 50], [152, 58], [164, 48], [176, 60], [146, 68], [170, 72]].map(([x, y]) => `<path d="M${x} ${y} l -2 6" stroke="#5B8CC9" stroke-width="1.6" stroke-linecap="round"/>`).join('')}</g>`;
  if (w === 'tormenta') s += `<path d="M160 46 l -5 10 h 5 l -4 10" fill="none" stroke="#FFE07A" stroke-width="2"/>`;
  if (w === 'nieve' || xmas) s += `<g class="pa-snowfall">${[[138, 40], [150, 54], [162, 36], [174, 50], [144, 70], [168, 74], [180, 64]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1.6" fill="#fff"/>`).join('')}</g>`;
  s += `<rect x="130" y="26" width="54" height="58" rx="4" fill="none" stroke="#FFFFFF" stroke-width="5"/><path d="M157 26 V84 M130 55 H184" stroke="#FFFFFF" stroke-width="3.5"/><rect x="126" y="82" width="62" height="6" rx="3" fill="#E9D7C4"/>`;
  if (wear.ventana === 'cortinarosa' || wear.ventana === 'cortinaazul') { const c = wear.ventana === 'cortinarosa' ? '#FF9DB8' : '#7FB5EA'; s += `<path d="M122 20 H192" stroke="#B48A64" stroke-width="3" stroke-linecap="round"/><path d="M124 22 C 132 40, 126 70, 134 88 L124 88 Z M190 22 C 182 40, 188 70, 180 88 L190 88 Z" fill="${c}" stroke="${shade(c, .25)}" stroke-width="1.6"/>`; }
  if (wear.ventana === 'persianas') s += [...Array(6)].map((_, i) => `<rect x="132" y="${28 + i * 5}" width="50" height="3.6" rx="1" fill="#F4ECE2" stroke="#D8C8B4" stroke-width=".8"/>`).join('') + `<path d="M178 28 v 34" stroke="#B48A64" stroke-width="1.2"/>`;
  if (wear.ventana === 'vitral') s += [['#FF5C8A', 132, 28], ['#7FD3FF', 159, 28], ['#FFD84D', 132, 57], ['#8FE0A6', 159, 57]].map(([c, x, y]) => `<rect x="${x}" y="${y}" width="23" height="25" fill="${c}" opacity=".35"/>`).join('');
  if (wear.ventana === 'arcoventana') s += ['#FF5C8A', '#FFB547', '#FFE07A', '#8FE0A6', '#7FB5EA'].map((c, i) => `<path d="M${136 + i * 3} 80 A ${21 - i * 3} ${21 - i * 3} 0 0 1 ${178 - i * 3} 80" stroke="${c}" stroke-width="3" fill="none"/>`).join('');
  if (wear.ventana === 'macetero') s += `<rect x="134" y="78" width="46" height="9" rx="2" fill="#E07F4E"/>${[140, 152, 164, 176].map((x, i) => `<circle cx="${x}" cy="75" r="4" fill="${['#FF5C8A', '#FFD84D', '#B99CFF', '#FF8FA8'][i]}"/>`).join('')}`;
  if (weather?.temp != null) s += `<rect x="141" y="90" width="32" height="13" rx="6.5" fill="#fff" opacity=".85"/><text x="157" y="100" text-anchor="middle" font-family="Sora, sans-serif" font-weight="700" font-size="9" fill="#4A3346">${Math.round(weather.temp)}°</text>`;
  return s;
}
const ROOM = {
  cuadrocorazon: () => `<rect x="22" y="34" width="38" height="32" rx="3" fill="#FFF8EC" stroke="#B48A64" stroke-width="3"/>${HEART(41, 44, 1.1, '#FF4D7E')}`,
  paisaje: () => `<rect x="22" y="34" width="38" height="32" rx="3" fill="#BFE6FF" stroke="#B48A64" stroke-width="3"/><path d="M24 62 L36 46 L44 56 L50 50 L58 62 Z" fill="#6FB552"/><circle cx="50" cy="42" r="3.5" fill="#FFE07A"/>`,
  luna: () => `<rect x="22" y="34" width="38" height="32" rx="3" fill="#2A2458" stroke="#B48A64" stroke-width="3"/><circle cx="36" cy="48" r="7" fill="#FFF3C4"/><circle cx="39" cy="46" r="6" fill="#2A2458"/>${STAR(50, 44, 3, '#FFE07A')}${STAR(48, 58, 2.4, '#FFE07A')}`,
  dorado: () => `<rect x="20" y="32" width="42" height="36" rx="3" fill="#FFF3C4" stroke="#E0A000" stroke-width="4.5"/>${STAR(41, 50, 10, '#FFC93D', 'stroke="#E0A000" stroke-width="1.6"')}`,
  banderines: () => `<path d="M0 8 Q 100 30 200 8" stroke="#8A6A4E" stroke-width="1.4" fill="none"/>${[14, 38, 62, 86, 110, 134, 158, 182].map((x, i) => { const y = 8 + Math.sin(x / 200 * Math.PI) * 18; return `<path d="M${x - 8} ${y} L${x + 8} ${y} L${x} ${y + 13} Z" fill="${['#FF5C8A', '#FFD84D', '#7FD3FF', '#8FE0A6'][i % 4]}"/>`; }).join('')}`,
  luces: () => `<path d="M0 8 Q 100 34 200 8" stroke="#3B2A3A" stroke-width="1.3" fill="none"/>${[16, 40, 64, 88, 112, 136, 160, 184].map((x, i) => `<circle class="pa-twinkle" style="animation-delay:${i * .3}s" cx="${x}" cy="${8 + Math.sin(x / 200 * Math.PI) * 22 + 5}" r="3.8" fill="${['#FF5C8A', '#FFE07A', '#7FE0B0', '#8FD3FF'][i % 4]}"/>`).join('')}`,
  colgantes: () => [[30, 26], [70, 38], [110, 22], [150, 34]].map(([x, y], i) => `<path d="M${x} 0 V${y - 6}" stroke="#B9A6F5" stroke-width="1.2"/><g class="pa-float" style="animation-delay:${i * .4}s">${STAR(x, y, 7, '#FFE07A')}</g>`).join(''),
  guirnalda: () => `<path d="M0 6 Q 100 32 200 6" stroke="#2E7D4F" stroke-width="8" fill="none" stroke-linecap="round"/>${[20, 60, 100, 140, 180].map((x, i) => `<circle cx="${x}" cy="${6 + Math.sin(x / 200 * Math.PI) * 20 + 4}" r="4" fill="${i % 2 ? '#FFD84D' : '#E63946'}"/>`).join('')}`,
  cactus: () => `<path d="M16 186 h 22 l -3 -16 h -16 z" fill="#E07F4E" stroke="#4A3346" stroke-width="2"/><rect x="22" y="138" width="10" height="34" rx="5" fill="#5DBB6A" stroke="#4A3346" stroke-width="2"/><path d="M22 156 h -5 v -9" stroke="#5DBB6A" stroke-width="6" fill="none" stroke-linecap="round"/><circle cx="27" cy="137" r="3" fill="#FF8FA8"/>`,
  planta: () => `<path d="M12 188 h 28 l -4 -22 h -20 z" fill="#E07F4E" stroke="#4A3346" stroke-width="2.2" stroke-linejoin="round"/><path d="M26 166 q -16 -18 -8 -38 q 12 12 8 38 q 4 -24 18 -30 q 2 20 -18 30" fill="#5DBB6A" stroke="#4A3346" stroke-width="2.2" stroke-linejoin="round"/>`,
  lampara: () => `<rect x="24" y="118" width="4" height="66" fill="#8A6A4E"/><ellipse cx="26" cy="186" rx="12" ry="4" fill="#8A6A4E"/><path d="M12 120 L40 120 L34 100 L18 100 Z" fill="#FFD27A" stroke="#4A3346" stroke-width="2"/><ellipse class="pa-twinkle" cx="26" cy="128" rx="18" ry="6" fill="#FFF1B8" opacity=".5"/>`,
  estante: () => `<rect x="6" y="110" width="42" height="76" rx="3" fill="#C99A6E" stroke="#4A3346" stroke-width="2"/><path d="M6 136 h 42 M6 160 h 42" stroke="#4A3346" stroke-width="2"/>${[[10, '#FF5C8A'], [16, '#7FB5EA'], [22, '#FFD84D'], [30, '#8FE0A6']].map(([x, c]) => `<rect x="${x}" y="116" width="5" height="19" fill="${c}"/>`).join('')}${[[12, '#B99CFF'], [19, '#FF8FA8'], [36, '#7FD3FF']].map(([x, c]) => `<rect x="${x}" y="141" width="6" height="18" fill="${c}"/>`).join('')}`,
  trofeo: () => `<rect x="18" y="176" width="18" height="10" fill="#8A6A4E"/><path d="M14 146 h 26 v 6 c 0 10 -6 16 -13 16 c -7 0 -13 -6 -13 -16 z" fill="#FFC93D" stroke="#B88A00" stroke-width="2"/><rect x="24" y="166" width="6" height="10" fill="#FFC93D"/>${STAR(27, 154, 5, '#fff')}`,
  globos: () => `<g class="pa-float"><path d="M168 112 q -2 34 6 70" stroke="#4A3346" stroke-width="1.1" fill="none"/><ellipse cx="168" cy="98" rx="13" ry="15" fill="#FF5C8A" stroke="#4A3346" stroke-width="2"/><path d="M184 118 q 0 30 -8 64" stroke="#4A3346" stroke-width="1.1" fill="none"/><ellipse cx="184" cy="104" rx="11" ry="13" fill="#FFB547" stroke="#4A3346" stroke-width="2"/></g>`,
  rascador: () => `<rect x="160" y="120" width="10" height="66" fill="#E9D1A8" stroke="#4A3346" stroke-width="2"/><rect x="152" y="112" width="34" height="10" rx="4" fill="#B99CFF" stroke="#4A3346" stroke-width="2"/><rect x="150" y="180" width="40" height="8" rx="3" fill="#B99CFF" stroke="#4A3346" stroke-width="2"/><path d="M180 122 v 14" stroke="#4A3346" stroke-width="1.2"/><circle cx="180" cy="139" r="4" fill="#FF5C8A"/>`,
  pecera: () => `<rect x="152" y="170" width="40" height="16" fill="#B48A64" stroke="#4A3346" stroke-width="2"/><ellipse cx="172" cy="152" rx="20" ry="18" fill="rgba(143,211,255,.55)" stroke="#4A3346" stroke-width="2"/><g class="pa-swim"><path d="M166 152 q 6 -6 12 0 q -6 6 -12 0 z M166 152 l -5 -4 v 8 z" fill="#FF9C55"/></g><circle cx="182" cy="144" r="1.6" fill="#fff"/>`,
  arbolito: () => `<rect x="168" y="172" width="8" height="12" fill="#8A6A4E"/><path d="M172 104 L192 140 H182 L194 166 H150 L162 140 H152 Z" fill="#2E9E5B" stroke="#1F6E3E" stroke-width="2" stroke-linejoin="round"/>${STAR(172, 104, 6, '#FFD84D')}${[[164, 136, '#E63946'], [180, 132, '#FFD84D'], [160, 158, '#7FD3FF'], [184, 156, '#E63946'], [172, 148, '#FF8FA8']].map(([x, y, c], i) => `<circle class="pa-twinkle" style="animation-delay:${i * .35}s" cx="${x}" cy="${y}" r="3" fill="${c}"/>`).join('')}`,
  bola: () => `<rect x="160" y="176" width="24" height="10" rx="3" fill="#8A6A4E"/><circle cx="172" cy="160" r="17" fill="rgba(200,180,255,.45)" stroke="#4A3346" stroke-width="2"/><g class="pa-twinkle">${STAR(168, 156, 4, '#fff')}${STAR(178, 164, 3, '#FFE07A')}</g>`,
  reloj: () => { const d = new Date(), h = (d.getHours() % 12 + d.getMinutes() / 60) * 30, m = d.getMinutes() * 6, R = (a, l) => `${41 + Math.sin(a * Math.PI / 180) * l} ${50 - Math.cos(a * Math.PI / 180) * l}`;
    return `<circle cx="41" cy="50" r="16" fill="#fff" stroke="#FF8FA8" stroke-width="4"/>${[0, 90, 180, 270].map(a => `<circle cx="${41 + Math.sin(a * Math.PI / 180) * 11}" cy="${50 - Math.cos(a * Math.PI / 180) * 11}" r="1.3" fill="#4A3346"/>`).join('')}<path d="M41 50 L${R(h, 7)}" stroke="#4A3346" stroke-width="2.4" stroke-linecap="round"/><path d="M41 50 L${R(m, 11)}" stroke="#4A3346" stroke-width="1.6" stroke-linecap="round"/><circle cx="41" cy="50" r="1.8" fill="#E8456B"/>`; },
  pareja: () => `<rect x="22" y="34" width="38" height="32" rx="3" fill="#FFF0F4" stroke="#B48A64" stroke-width="3"/><circle cx="34" cy="46" r="4" fill="#FF8FA8"/><circle cx="48" cy="46" r="4" fill="#FFB547"/><path d="M28 62 q 6 -12 12 0 M42 62 q 6 -12 12 0" fill="#FFD6E6"/><path d="M38 54 h 6" stroke="#4A3346" stroke-width="1.6"/>${HEART(41, 37, .35, '#FF4D7E')}`,
  retrato: sp => `<rect x="20" y="32" width="42" height="36" rx="3" fill="#EAF6FF" stroke="#C99A3C" stroke-width="4"/><svg x="21" y="33" width="40" height="34" viewBox="20 20 120 130">${petSVG({ species: sp || '🐱', mood: 'feliz', stage: 3 })}</svg>`,
  calcetin: () => `<path d="M30 34 h 18 v 22 c 0 8 -6 12 -14 12 h -6 c -6 0 -8 -8 -2 -10 l 4 -2 Z" fill="#E63946" stroke="#4A3346" stroke-width="2"/><rect x="28" y="30" width="22" height="8" rx="3" fill="#fff" stroke="#4A3346" stroke-width="2"/>${STAR(40, 50, 3.5, '#FFD84D')}`,
  nubescolg: () => [[36, 30], [100, 40], [160, 28]].map(([x, y], i) => `<path d="M${x} 0 V${y - 6}" stroke="#B9A6F5" stroke-width="1.2"/><g class="pa-float" style="animation-delay:${i * .5}s" fill="#fff" stroke="#C9D8EE" stroke-width="1.6"><ellipse cx="${x}" cy="${y}" rx="14" ry="7"/><ellipse cx="${x + 7}" cy="${y - 4}" rx="8" ry="6"/></g>`).join(''),
  pinata: () => `<path d="M100 0 V18" stroke="#8A6A4E" stroke-width="1.4"/><g class="pa-wag slow" style="transform-origin:100px 0px">${STAR(100, 32, 16, '#FF5C8A', 'stroke="#4A3346" stroke-width="2"')}<path d="M92 44 l -4 12 M100 46 l 0 12 M108 44 l 4 12" stroke="#FFD84D" stroke-width="3" stroke-linecap="round"/></g>`,
  disco: () => `<path d="M100 0 V14" stroke="#8A6A4E" stroke-width="1.4"/><circle cx="100" cy="28" r="14" fill="#C9CEDB" stroke="#7D8BA3" stroke-width="2"/><path d="M86 28 h 28 M88 21 h 24 M88 35 h 24 M100 14 v 28 M93 15 q -5 13 0 26 M107 15 q 5 13 0 26" stroke="#9AA4B8" stroke-width="1"/>${[[70, 44], [132, 50], [60, 70], [144, 76]].map(([x, y], i) => `<g class="pa-twinkle" style="animation-delay:${i * .3}s">${STAR(x, y, 4, ['#FF8FA8', '#7FD3FF', '#FFE07A', '#B99CFF'][i])}</g>`).join('')}`,
  girasol: () => `<path d="M16 188 h 22 l -3 -16 h -16 z" fill="#E07F4E" stroke="#4A3346" stroke-width="2"/><path d="M27 172 V122" stroke="#5DBB6A" stroke-width="3.6"/><path d="M27 150 q -12 -4 -14 -12 q 12 0 14 12" fill="#7BD389" stroke="#4A3346" stroke-width="1.6"/>${[...Array(10)].map((_, i) => `<ellipse cx="27" cy="110" rx="3.6" ry="8" fill="#FFD23F" transform="rotate(${i * 36} 27 118)"/>`).join('')}<circle cx="27" cy="118" r="6" fill="#8A5A2B"/>`,
  guitarra: () => `<rect x="25" y="104" width="6" height="44" rx="2" fill="#8A5A2B" stroke="#4A3346" stroke-width="1.6"/><rect x="22" y="98" width="12" height="10" rx="2" fill="#5A3A2A"/><path d="M28 146 c -16 -2 -18 14 -10 20 c -10 8 -4 22 10 22 c 14 0 20 -14 10 -22 c 8 -6 6 -22 -10 -20 z" fill="#E59A4F" stroke="#4A3346" stroke-width="2"/><circle cx="28" cy="170" r="5" fill="#5A3A2A"/>`,
  tele: () => `<rect x="20" y="168" width="20" height="18" fill="#8A6A4E" stroke="#4A3346" stroke-width="2"/><rect x="6" y="122" width="48" height="36" rx="5" fill="#3B3346" stroke="#4A3346" stroke-width="2"/><rect x="10" y="126" width="40" height="28" rx="3" fill="#7FD3FF"/><g class="pa-twinkle">${HEART(30, 134, .8, '#FF4D7E')}</g><path d="M24 158 l -4 10 M36 158 l 4 10" stroke="#4A3346" stroke-width="2"/><path d="M22 122 l -6 -12 M38 122 l 6 -12" stroke="#4A3346" stroke-width="1.6"/>`,
  jukebox: () => `<path d="M152 186 V128 C 152 104, 192 104, 192 128 V186 Z" fill="#FF8FA8" stroke="#4A3346" stroke-width="2"/><path d="M158 128 C 158 112, 186 112, 186 128" fill="none" stroke="#FFE07A" stroke-width="4"/><rect x="160" y="134" width="24" height="18" rx="3" fill="#2B2838"/>${[164, 172, 180].map((x, i) => `<rect class="pa-twinkle" style="animation-delay:${i * .25}s" x="${x - 2}" y="138" width="4" height="10" fill="${['#5EE0A0', '#FFD84D', '#7FD3FF'][i]}"/>`).join('')}<circle cx="172" cy="168" r="8" fill="#FFF0F4" stroke="#4A3346" stroke-width="1.6"/>`,
  tobogan: () => `<path d="M188 186 V112 M176 186 V112" stroke="#7FB5EA" stroke-width="4"/>${[124, 140, 156, 172].map(y => `<path d="M176 ${y} h 12" stroke="#7FB5EA" stroke-width="3"/>`).join('')}<path d="M176 114 C 160 120, 158 170, 140 186 L152 186 C 166 170, 170 126, 186 116 Z" fill="#FFD84D" stroke="#4A3346" stroke-width="2"/>`,
  cohete: () => `<path d="M172 96 C 188 112, 188 150, 182 170 H162 C 156 150, 156 112, 172 96 Z" fill="#F4F6FA" stroke="#4A3346" stroke-width="2"/><circle cx="172" cy="128" r="7" fill="#7FD3FF" stroke="#4A3346" stroke-width="2"/><path d="M162 156 L150 178 H164 Z M182 156 L194 178 H180 Z" fill="#E63946" stroke="#4A3346" stroke-width="2"/><path class="pa-twinkle" d="M166 172 q 6 18 12 0 z" fill="#FFB547"/>`,
  munecon: () => `<circle cx="172" cy="168" r="18" fill="#fff" stroke="#9DB4D0" stroke-width="2"/><circle cx="172" cy="136" r="13" fill="#fff" stroke="#9DB4D0" stroke-width="2"/><circle cx="167" cy="133" r="1.6" fill="#2B1E2E"/><circle cx="177" cy="133" r="1.6" fill="#2B1E2E"/><path d="M172 137 l 8 2 l -8 2 z" fill="#FF9C55"/><path d="M160 146 Q 172 152 184 146" stroke="#E63946" stroke-width="4" fill="none"/><rect x="163" y="116" width="18" height="8" fill="#2B2838"/><rect x="159" y="123" width="26" height="3" fill="#2B2838"/>${[160, 168, 176].map(y => `<circle cx="172" cy="${y}" r="1.8" fill="#2B1E2E"/>`).join('')}`,
  raton: () => `<ellipse cx="46" cy="190" rx="10" ry="6" fill="#C7C3D1" stroke="#4A3346" stroke-width="1.8"/><circle cx="38" cy="185" r="3.6" fill="#FFB3C7" stroke="#4A3346" stroke-width="1.4"/><circle cx="37" cy="190" r="1.2" fill="#4A3346"/><path d="M56 190 q 10 0 12 -8" stroke="#4A3346" stroke-width="1.4" fill="none"/>`,
  patito: () => `<ellipse cx="46" cy="188" rx="12" ry="8" fill="#FFD23F" stroke="#4A3346" stroke-width="2"/><circle cx="38" cy="178" r="7" fill="#FFD23F" stroke="#4A3346" stroke-width="2"/><circle cx="36" cy="177" r="1.4" fill="#4A3346"/><path d="M31 180 l -6 1 l 6 2 z" fill="#FF9C55"/>`,
  cubos: () => `<rect x="30" y="180" width="14" height="14" fill="#FF5C8A" stroke="#4A3346" stroke-width="1.8"/><rect x="46" y="180" width="14" height="14" fill="#7FD3FF" stroke="#4A3346" stroke-width="1.8"/><rect x="38" y="166" width="14" height="14" fill="#FFD84D" stroke="#4A3346" stroke-width="1.8"/><text x="45" y="177" text-anchor="middle" font-family="Sora, sans-serif" font-weight="800" font-size="9" fill="#4A3346">A</text>`,
  varita: () => `<path d="M30 192 L54 172" stroke="#8A5A2B" stroke-width="3" stroke-linecap="round"/><g class="pa-twinkle">${STAR(56, 170, 8, '#FFD84D', 'stroke="#E0A000" stroke-width="1.4"')}</g>`,
  pelota: () => `<circle cx="44" cy="188" r="8" fill="#FF5C8A" stroke="#4A3346" stroke-width="2"/><path d="M36 188 h 16 M44 180 c 4 4 4 12 0 16" stroke="#fff" stroke-width="2" fill="none"/>`,
  ovillo: () => `<circle cx="44" cy="188" r="8" fill="#B99CFF" stroke="#4A3346" stroke-width="2"/><path d="M38 184 q 6 6 12 0 M37 190 q 7 5 14 0" stroke="#8C6BE0" stroke-width="1.6" fill="none"/><path d="M52 190 q 10 4 18 -2" stroke="#B99CFF" stroke-width="2" fill="none"/>`,
  // 1.33.0
  sillon: () => `<rect x="10" y="130" width="42" height="30" rx="10" fill="#FF8FA8" stroke="#4A3346" stroke-width="2"/><rect x="6" y="152" width="50" height="28" rx="7" fill="#FF9DB8" stroke="#4A3346" stroke-width="2"/><rect x="14" y="154" width="34" height="9" rx="4.5" fill="#FFC4D4"/><rect x="1" y="146" width="13" height="32" rx="6" fill="#FF8FA8" stroke="#4A3346" stroke-width="2"/><rect x="48" y="146" width="13" height="32" rx="6" fill="#FF8FA8" stroke="#4A3346" stroke-width="2"/><path d="M10 180 v 6 M52 180 v 6" stroke="#8A5A2B" stroke-width="3" stroke-linecap="round"/>`,
  mesanoche: () => `<rect x="25" y="132" width="4" height="18" fill="#8A6A4E"/><path d="M15 136 h 24 l -5 -16 h -14 z" fill="#B99CFF" stroke="#4A3346" stroke-width="1.8" stroke-linejoin="round"/><ellipse class="pa-twinkle" cx="27" cy="140" rx="16" ry="5" fill="#FFF1B8" opacity=".45"/><rect x="8" y="150" width="38" height="36" rx="3" fill="#C99A6E" stroke="#4A3346" stroke-width="2"/><path d="M8 168 h 38" stroke="#4A3346" stroke-width="1.6"/><circle cx="27" cy="159" r="1.8" fill="#4A3346"/><circle cx="27" cy="177" r="1.8" fill="#4A3346"/>`,
  mesita: () => `<path d="M162 186 l 4 -30 M182 186 l -4 -30" stroke="#8A5A2B" stroke-width="3" stroke-linecap="round"/><path d="M172 140 v -10 M168 141 l -5 -8 M176 141 l 5 -8" stroke="#5DBB6A" stroke-width="1.8"/><circle cx="172" cy="128" r="4.2" fill="#FF5C8A"/><circle cx="162" cy="131" r="3.6" fill="#FFD84D"/><circle cx="182" cy="131" r="3.6" fill="#B99CFF"/><path d="M165 140 h 14 l -2 14 h -10 z" fill="#7FD3FF" stroke="#4A3346" stroke-width="1.6"/><ellipse cx="172" cy="156" rx="21" ry="5" fill="#C99A6E" stroke="#4A3346" stroke-width="2"/>`,
  repisa: () => `<rect x="24" y="46" width="6" height="16" fill="#FFF3E0" stroke="#4A3346" stroke-width="1.2"/><rect x="34" y="50" width="6" height="12" fill="#FFE0EC" stroke="#4A3346" stroke-width="1.2"/>${[[27, 46], [37, 50]].map(([x, y], i) => `<path class="pa-twinkle" style="animation-delay:${i * .4}s" d="M${x} ${y - 1} q 3 -5 0 -8 q -3 3 0 8 z" fill="#FFB547"/>`).join('')}<path d="M46 62 h 12 l -2 -8 h -8 z" fill="#E07F4E"/><path d="M52 54 q -6 -8 -2 -12 q 4 4 2 12 q 2 -8 6 -9 q 0 6 -6 9" fill="#5DBB6A"/><rect x="18" y="62" width="46" height="5" rx="2" fill="#C99A6E" stroke="#4A3346" stroke-width="1.6"/><path d="M24 67 l 4 6 M58 67 l -4 6" stroke="#8A5A2B" stroke-width="2"/>`,
  cuadrofutari: () => `<rect x="20" y="32" width="42" height="36" rx="3" fill="#FFF0F4" stroke="#B48A64" stroke-width="3"/>${HEART(41, 41, .7, '#FF4D7E')}<text x="41" y="62" text-anchor="middle" font-family="Pacifico, cursive" font-size="9" fill="#9D5BD2">Futari</text>`,
  foco: () => `<path d="M100 0 V24" stroke="#3B2A3A" stroke-width="1.2"/><circle class="pa-twinkle" cx="100" cy="38" r="24" fill="#FFE9A8" opacity=".3"/><rect x="96" y="22" width="8" height="6" rx="1" fill="#9A93A8"/><path d="M93 28 h 14 c 5 6 4 14 -7 18 c -11 -4 -12 -12 -7 -18 z" fill="#FFF1B8" stroke="#E0A000" stroke-width="1.4"/>`,
  macetacolg: () => `<path d="M100 0 V20 M100 20 L89 29 M100 20 L111 29" stroke="#8A6A4E" stroke-width="1.2" fill="none"/><path d="M92 40 q -7 10 -3 22 M100 42 q 0 12 4 20 M108 40 q 7 8 4 18" stroke="#5DBB6A" stroke-width="3" fill="none" stroke-linecap="round"/>${[[89, 52], [104, 58], [113, 50]].map(([x, y]) => `<ellipse cx="${x}" cy="${y}" rx="3.4" ry="2.2" fill="#7BD389"/>`).join('')}<path d="M88 29 h 24 l -3 13 h -18 z" fill="#E07F4E" stroke="#4A3346" stroke-width="1.8" stroke-linejoin="round"/>`,
  libros: () => `<rect x="30" y="184" width="30" height="9" rx="1.5" fill="#7FB5EA" stroke="#4A3346" stroke-width="1.6"/><rect x="33" y="177" width="26" height="7" rx="1.5" fill="#FF8FA8" stroke="#4A3346" stroke-width="1.6"/><rect x="29" y="170" width="28" height="7" rx="1.5" fill="#FFD84D" stroke="#4A3346" stroke-width="1.6"/><path d="M33 188 h 22 M37 180 h 18 M33 173 h 20" stroke="#fff" stroke-width="1" opacity=".7"/>`,
  cojines: () => `<ellipse cx="36" cy="186" rx="13" ry="8" fill="#B99CFF" stroke="#4A3346" stroke-width="1.8"/><circle cx="36" cy="186" r="1.6" fill="#8C6BE0"/><ellipse cx="55" cy="188" rx="12" ry="7" fill="#FFB547" stroke="#4A3346" stroke-width="1.8"/><circle cx="55" cy="188" r="1.6" fill="#E08A20"/>`,
  regalos: () => `<rect x="28" y="176" width="22" height="18" fill="#FF5C8A" stroke="#4A3346" stroke-width="1.8"/><rect x="37" y="176" width="4" height="18" fill="#FFE07A"/><path d="M39 176 q -8 -9 0 -6 q 8 -3 0 6 z" fill="#FFE07A" stroke="#4A3346" stroke-width="1.2"/><rect x="50" y="182" width="16" height="12" fill="#7FD3FF" stroke="#4A3346" stroke-width="1.8"/><rect x="56" y="182" width="3.5" height="12" fill="#fff"/>`,
  maneki: () => `<ellipse cx="44" cy="184" rx="10" ry="9" fill="#fff" stroke="#4A3346" stroke-width="1.8"/><path d="M37 166 l 1 -8 l 5 5 M51 166 l -1 -8 l -5 5" fill="#fff" stroke="#4A3346" stroke-width="1.6" stroke-linejoin="round"/><circle cx="44" cy="170" r="8" fill="#fff" stroke="#4A3346" stroke-width="1.8"/><circle cx="41" cy="169" r="1.2" fill="#4A3346"/><circle cx="47" cy="169" r="1.2" fill="#4A3346"/><path d="M42 173 q 2 2 4 0" stroke="#4A3346" stroke-width="1" fill="none"/><path d="M35 177 h 18" stroke="#E63946" stroke-width="2.6"/><circle cx="44" cy="179.5" r="2.2" fill="#FFD84D" stroke="#4A3346" stroke-width=".8"/><g class="pa-wag" style="transform-origin:54px 176px"><ellipse cx="55" cy="168" rx="3.4" ry="5" fill="#fff" stroke="#4A3346" stroke-width="1.6"/></g>`,
  toallas: () => `<path d="M18 44 h 46" stroke="#B48A64" stroke-width="3" stroke-linecap="round"/><path d="M22 44 v 28 h 16 v -28 z" fill="#FF8FA8" stroke="#4A3346" stroke-width="1.6"/><path d="M42 44 v 22 h 16 v -22 z" fill="#7FD3FF" stroke="#4A3346" stroke-width="1.6"/><path d="M22 66 h 16 M42 60 h 16" stroke="#fff" stroke-width="2"/>`,
  espejosol: () => `${[...Array(12)].map((_, i) => `<path d="M41 50 L${41 + Math.sin(i * Math.PI / 6) * 21} ${50 - Math.cos(i * Math.PI / 6) * 21}" stroke="#E0A000" stroke-width="3" stroke-linecap="round"/>`).join('')}<circle cx="41" cy="50" r="14" fill="#FFD84D" stroke="#E0A000" stroke-width="2"/><circle cx="41" cy="50" r="10" fill="#D7F0FF"/><path d="M36 46 l 4 -3" stroke="#fff" stroke-width="2" stroke-linecap="round"/>`,
  jabon: () => `<rect x="34" y="184" width="20" height="9" rx="4" fill="#FFB3D1" stroke="#4A3346" stroke-width="1.6"/><g class="pa-float">${[[40, 176, 4], [50, 169, 3], [44, 163, 2.2]].map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="rgba(200,235,255,.7)" stroke="#9DCBEA" stroke-width="1"/>`).join('')}</g>`,
  alfbano: () => `<rect x="18" y="185" width="52" height="10" rx="5" fill="#8FE0C8" stroke="#4FB3A3" stroke-width="1.6"/><path d="M26 190 h 36" stroke="#fff" stroke-width="2" stroke-dasharray="4 3"/>`,
  casitapajaro: () => `<rect x="25" y="118" width="5" height="70" fill="#8A6A4E"/><rect x="13" y="98" width="29" height="24" rx="2" fill="#FFD27A" stroke="#4A3346" stroke-width="2"/><path d="M9 100 L27.5 84 L46 100 Z" fill="#E63946" stroke="#4A3346" stroke-width="2" stroke-linejoin="round"/><circle cx="27.5" cy="109" r="4.4" fill="#4A3346"/><path d="M22 117 h 11" stroke="#8A6A4E" stroke-width="2"/>`,
  farol: () => `<rect x="25" y="112" width="4" height="74" fill="#3B3346"/><ellipse cx="27" cy="187" rx="10" ry="3" fill="#3B3346"/><circle class="pa-twinkle" cx="27" cy="104" r="18" fill="#FFE9A8" opacity=".35"/><path d="M19 94 h 16 l -2 18 h -12 z" fill="#FFF1B8" stroke="#3B3346" stroke-width="2"/><path d="M17 94 L27 86 L37 94 Z" fill="#3B3346"/>`,
  fuente: () => `<ellipse cx="172" cy="180" rx="23" ry="7" fill="#A9C7E8" stroke="#4A3346" stroke-width="2"/><rect x="168" y="150" width="8" height="28" fill="#D8D4E2" stroke="#4A3346" stroke-width="1.6"/><path d="M158 150 h 28 q -2 8 -14 8 q -12 0 -14 -8 z" fill="#D8D4E2" stroke="#4A3346" stroke-width="1.6"/><g class="pa-float"><path d="M172 148 q -10 -14 -16 2 M172 148 q 10 -14 16 2" stroke="#7FD3FF" stroke-width="2" fill="none"/><circle cx="172" cy="140" r="2.4" fill="#7FD3FF"/></g>`,
  banca: () => `${[132, 142].map(y => `<rect x="150" y="${y}" width="46" height="6" rx="2" fill="#C99A6E" stroke="#4A3346" stroke-width="1.6"/>`).join('')}<rect x="146" y="160" width="50" height="7" rx="2" fill="#C99A6E" stroke="#4A3346" stroke-width="1.8"/><path d="M152 130 v 56 M190 130 v 56 M150 167 v 19 M194 167 v 19" stroke="#3B3346" stroke-width="2.6" stroke-linecap="round"/>`,
  flores: () => `${[[30, 168, '#FF5C8A'], [40, 162, '#FFD84D'], [50, 170, '#B99CFF'], [59, 164, '#FF8FA8']].map(([x, y, c]) => `<path d="M${x} 194 V${y}" stroke="#5DBB6A" stroke-width="2"/>${[0, 72, 144, 216, 288].map(r => `<ellipse cx="${x}" cy="${y - 4}" rx="2.4" ry="4" fill="${c}" transform="rotate(${r} ${x} ${y})"/>`).join('')}<circle cx="${x}" cy="${y}" r="2" fill="#FFE07A"/>`).join('')}<ellipse cx="45" cy="194" rx="22" ry="3" fill="#6FB552"/>`,
  hongos: () => `<rect x="34" y="180" width="7" height="13" rx="2" fill="#FFF3E0" stroke="#4A3346" stroke-width="1.4"/><path d="M27 182 q 10 -18 21 0 z" fill="#E63946" stroke="#4A3346" stroke-width="1.6"/><circle cx="34" cy="176" r="1.8" fill="#fff"/><circle cx="41" cy="178" r="1.4" fill="#fff"/><rect x="51" y="186" width="5" height="8" rx="2" fill="#FFF3E0" stroke="#4A3346" stroke-width="1.2"/><path d="M46 188 q 7 -12 15 0 z" fill="#FF9C55" stroke="#4A3346" stroke-width="1.4"/>`,
  peluche: () => `<circle cx="38" cy="180" r="6" fill="#C9946E" stroke="#4A3346" stroke-width="1.8"/><circle cx="50" cy="180" r="6" fill="#C9946E" stroke="#4A3346" stroke-width="1.8"/><circle cx="44" cy="186" r="10" fill="#C9946E" stroke="#4A3346" stroke-width="2"/><circle cx="40.5" cy="185" r="1.4" fill="#4A3346"/><circle cx="47.5" cy="185" r="1.4" fill="#4A3346"/><ellipse cx="44" cy="190" rx="3.4" ry="2.4" fill="#F0D6BA"/>`,
};
function rugSVG(id) {
  if (id === 'redonda') return `<ellipse cx="100" cy="180" rx="62" ry="13" fill="#B99CFF" stroke="#8C6BE0" stroke-width="2"/><ellipse cx="100" cy="180" rx="48" ry="9" fill="none" stroke="#fff" stroke-width="1.6" stroke-dasharray="4 3"/>`;
  if (id === 'alfcorazon') return `<path d="M100 194 C 46 186, 52 164, 74 168 C 86 170, 96 172, 100 176 C 104 172, 114 170, 126 168 C 148 164, 154 186, 100 194 Z" fill="#FF8FA8" stroke="#E8456B" stroke-width="2"/>`;
  if (id === 'lunares') return `<ellipse cx="100" cy="180" rx="62" ry="13" fill="#7FD3C4" stroke="#4FB3A3" stroke-width="2"/>${[[66, 178], [84, 186], [104, 176], [122, 184], [138, 178], [92, 172]].map(([x, y]) => `<ellipse cx="${x}" cy="${y}" rx="4" ry="2.4" fill="#fff"/>`).join('')}`;
  if (id === 'huellita') return `<ellipse cx="100" cy="184" rx="34" ry="11" fill="#C9A6FF" stroke="#9B78E0" stroke-width="2"/>${[[66, 172], [80, 166], [120, 166], [134, 172]].map(([x, y]) => `<ellipse cx="${x}" cy="${y}" rx="9" ry="6" fill="#C9A6FF" stroke="#9B78E0" stroke-width="2"/>`).join('')}`;
  if (id === 'arcoiris') return ['#FF5C8A', '#FFB547', '#FFE07A', '#8FE0A6', '#7FB5EA'].map((c, i) => `<ellipse cx="100" cy="180" rx="${64 - i * 9}" ry="${14 - i * 2}" fill="${c}"/>`).join('');
  return '';
}
function bedSVG(id) {
  if (id === 'cojin') return `<ellipse cx="100" cy="178" rx="54" ry="11" fill="#FF8FA8" stroke="#4A3346" stroke-width="2.2"/><path d="M52 176 q 48 9 96 0" stroke="#fff" stroke-width="2" fill="none" opacity=".6"/>`;
  if (id === 'canasta') return `<path d="M44 168 C 46 190, 154 190, 156 168 Z" fill="#D9A15F" stroke="#4A3346" stroke-width="2.2"/><path d="M50 176 h 100 M54 184 h 92" stroke="#B88044" stroke-width="2"/><ellipse cx="100" cy="168" rx="56" ry="7" fill="#F7E0C0" stroke="#4A3346" stroke-width="2"/>`;
  if (id === 'camita') return `<rect x="40" y="164" width="120" height="22" rx="10" fill="#7FB5EA" stroke="#4A3346" stroke-width="2.2"/><rect x="46" y="160" width="108" height="10" rx="5" fill="#fff" stroke="#4A3346" stroke-width="2"/><rect x="36" y="146" width="10" height="42" rx="4" fill="#C99A6E" stroke="#4A3346" stroke-width="2"/>`;
  if (id === 'hamaca') return `<path d="M16 120 L44 166 M184 120 L156 166" stroke="#B48A64" stroke-width="2"/><path d="M40 164 Q 100 198 160 164 Q 100 182 40 164 Z" fill="#FF9C55" stroke="#4A3346" stroke-width="2"/><path d="M52 170 Q 100 192 148 170" stroke="#FFD84D" stroke-width="3" fill="none"/><path d="M64 176 Q 100 190 136 176" stroke="#5EC4E8" stroke-width="3" fill="none"/>`;
  if (id === 'castillo') return `${[38, 150].map(x => `<rect x="${x}" y="138" width="14" height="46" fill="#FFB3D1" stroke="#4A3346" stroke-width="2"/><path d="M${x - 2} 140 L${x + 7} 124 L${x + 16} 140 Z" fill="#B99CFF" stroke="#4A3346" stroke-width="2"/>`).join('')}<rect x="48" y="164" width="104" height="22" rx="6" fill="#FFD6E6" stroke="#4A3346" stroke-width="2"/><path d="M52 164 v -6 h 8 v 6 h 8 v -6 h 8 v 6 h 8 v -6 h 8 v 6 h 8 v -6 h 8 v 6 h 8 v -6 h 8 v 6 h 8 v -6 h 8 v 6" fill="none" stroke="#4A3346" stroke-width="1.6"/>`;
  if (id === 'nube') return `<g fill="#fff" stroke="#C9D8EE" stroke-width="2"><ellipse cx="70" cy="176" rx="30" ry="13"/><ellipse cx="130" cy="176" rx="30" ry="13"/><ellipse cx="100" cy="170" rx="38" ry="15"/></g>`;
  return '';
}
function bowlSVG(food) {
  const lvl = food == null ? 0 : food > 55 ? 2 : food > 20 ? 1 : 0;
  return `${lvl ? `<ellipse cx="170" cy="${lvl === 2 ? 179 : 182}" rx="${lvl === 2 ? 14 : 10}" ry="4.5" fill="#C8763A"/>${lvl === 2 ? '<circle cx="164" cy="177" r="3" fill="#A65A26"/><circle cx="173" cy="176" r="3" fill="#B86A30"/><circle cx="178" cy="178" r="2.6" fill="#A65A26"/>' : ''}` : ''}
    <path d="M152 181 q 18 16 36 0 z" fill="#FF5C8A" stroke="#4A3346" stroke-width="2"/><rect x="151" y="179.5" width="38" height="3.4" rx="1.7" fill="#FF8FA8"/>`;
}
/* ---------- Cuartos nuevos (1.33.0): Baño, Cuarto y Jardín ---------- */
const skyOf = (time, weather) => {
  const sky = { dia: ['#8FD1FF', '#D7F0FF'], tarde: ['#FF9478', '#FFD69A'], noche: ['#1E1640', '#3A2A6E'] }[time] || ['#8FD1FF', '#D7F0FF'];
  const w = weatherKind(weather?.code), gray = time !== 'noche' && (w === 'nubes' || w === 'lluvia' || w === 'tormenta' || w === 'niebla');
  return { top: gray ? '#9DB2C6' : sky[0], bottom: gray ? '#C4D3E0' : sky[1], w, gray };
};
/* ---------- 1.37.0: el cuarto en perspectiva (más profundo y en 3D) ----------
   La pared del fondo se dibuja como siempre (200 × 152) pero achicada y más atrás (K3); alrededor quedan el techo, las paredes
   de los lados y el piso, que se van juntando hacia el punto de fuga (VX, VY). El piso y sus dibujos salen de fp(u, z):
   u = 0..1 a lo ancho del borde del fondo, z = 1 en el fondo … ZF al frente (y = 200); z parejo = filas parejas de verdad.
   La mascota, la cama, la alfombra y lo del piso siguen en sus mismas coordenadas: lo acomodado no se mueve. */
const K3 = .72, WX = 28, WY = 6, VX = 100, VY = 60, FB = WY + 152 * K3, SIDE = VX - WX, ZF = (FB - VY) / (200 - VY);
export const WALL_K = K3;
const fp = (u, z) => [VX + (WX + 2 * SIDE * u - VX) / z, VY + (FB - VY) / z];
const P = ([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`;
const quad = (u0, u1, z0, z1) => `M${P(fp(u0, z0))} L${P(fp(u1, z0))} L${P(fp(u1, z1))} L${P(fp(u0, z1))} Z`;
const zRow = (i, n) => 1 - (1 - ZF) * i / n;
const wallG = inner => `<g transform="translate(${WX} ${WY}) scale(${K3})">${inner}</g>`;
// 1.39.0: cuartos ampliados. EX = cuánto crece el cuarto hacia cada lado (0 = el de siempre). Mientras se dibuja una escena
// vale lo de ese cuarto: el fondo va de WX − EX a 200 − WX + EX y el borde de la escena de −EX a 200 + EX. El piso sigue
// saliendo de fp(u, z) con la u de siempre (0 y 1 = las esquinas del cuarto sin ampliar): solo se dibuja más ancho.
let EX = 0;
export const BIG_EXT = [0, 30, 60, 100, 150];
// y en la pared del lado (x = −EX o 200 + EX) de una línea que en la esquina del fondo está a la altura y
const ext = y => VY + (y - VY) * (VX + EX) / (SIDE + EX);
const sidePts = (a, b, r) => { const x0 = r ? 200 - WX + EX : WX - EX, x1 = r ? 200 + EX : -EX; return `${x0},${a.toFixed(1)} ${x1},${ext(a).toFixed(1)} ${x1},${ext(b).toFixed(1)} ${x0},${b.toFixed(1)}`; };
// La pared del fondo, en sus coordenadas (200 × 152), va de WA a WB; lo que se repite (papel, azulejos) se pone en tiras de 200
const WA = () => -EX / K3, WB = () => 200 + EX / K3;
const tile = inner => { if (!EX) return inner; let s = ''; for (let k = Math.floor(WA() / 200); k * 200 < WB(); k++) s += k ? `<g transform="translate(${k * 200} 0)">${inner}</g>` : inner; return s; };
function floor3D(id) {
  const c = FLOOR[id] || (id === 'banoTiles' ? '#F4FAFF' : FLOOR['']), g = 'fs' + (++uidN), U = [-8, 16];
  let s = `<rect x="${-EX}" y="${FB - 1}" width="${200 + 2 * EX}" height="${201 - FB}" fill="${c}"/>`;
  const lines = (n, col, w, rows = 0) => { let p = ''; for (let i = U[0] * n / 8; i <= U[1] * n / 8; i++) p += `M${P(fp(i / n, 1))} L${P(fp(i / n, ZF))} `;
    for (let r = 1; r <= rows; r++) { const z = zRow(r, rows); p += `M${P(fp(-8, z))} L${P(fp(9, z))} `; } return `<path d="${p}" stroke="${col}" stroke-width="${w}" fill="none"/>`; };
  const cells = (n, rows, col) => { let p = ''; for (let r = 0; r < rows; r++) for (let i = -n * 2; i < n * 3; i++) if ((i + r) % 2 === 0) p += quad(i / n, (i + 1) / n, zRow(r, rows), zRow(r + 1, rows)) + ' '; return `<path d="${p}" fill="${col}"/>`; };
  if (!id) {
    s += lines(7, '#C4915F', 1.3, 0);
    let p = ''; for (let r = 1; r <= 6; r++) { const z = zRow(r, 6); for (let i = -14; i < 22; i++) if ((i + r) % 3 === 0) p += `M${P(fp(i / 7, z))} L${P(fp((i + 1) / 7, z))} `; }
    s += `<path d="${p}" stroke="#C4915F" stroke-width="1.2" fill="none"/>`;
  }
  if (id === 'baldosa') s += lines(8, '#D3CEDC', 1.2, 5);
  if (id === 'tablero') s += cells(8, 5, '#3B3346');
  if (id === 'banoTiles') s += cells(10, 6, '#CDE7F2');
  if (id === 'alfombrado') s += lines(14, 'rgba(255,255,255,.12)', 1, 0);
  if (id === 'cesped') {
    let p = ''; for (let i = -8; i < 16; i += 2) p += quad(i / 6, (i + 1) / 6, 1, ZF) + ' ';
    s += `<path d="${p}" fill="#76BC58" opacity=".45"/>` + [...Array(30)].map((_, i) => { const z = ZF + ((i * 53) % 100) / 100 * (1 - ZF) * .8, [x, y] = fp(((i * 37) % 100) / 100 * 1.6 - .3, z), k = ZF / z;
      return `<path d="M${(x - 2 * k).toFixed(1)} ${y.toFixed(1)} l ${(2 * k).toFixed(2)} ${(-8 * k).toFixed(1)} l ${(2 * k).toFixed(2)} ${(8 * k).toFixed(1)}" fill="#6FB552"/>`; }).join('');
  }
  if (id === 'arena') s += [...Array(34 + Math.round(EX / 3))].map((_, i) => { const z = ZF + ((i * 53) % 100) / 100 * (1 - ZF), [x, y] = fp(((i * 37) % 100) / 100 * (1.8 + EX / 50) - .4 - EX / 100, z); return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${(1.3 * ZF / z * 2).toFixed(2)}" fill="#D9B97E"/>`; }).join('');
  if (id === 'marmol') s += `<path d="M${P(fp(-.4, .7))} Q${P(fp(.3, .62))} ${P(fp(.7, .78))} T${P(fp(1.4, .7))} M${P(fp(-.2, .5))} Q${P(fp(.4, .44))} ${P(fp(1.2, .52))}" stroke="#D9D2C7" stroke-width="1.4" fill="none"/>`;
  // Sombra: más oscuro al fondo, y la línea donde se junta con la pared
  s += `<defs><linearGradient id="${g}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2B1E2E" stop-opacity=".22"/><stop offset=".55" stop-color="#2B1E2E" stop-opacity=".05"/><stop offset="1" stop-color="#2B1E2E" stop-opacity="0"/></linearGradient></defs>`;
  return s + `<rect x="${-EX}" y="${FB - 1}" width="${200 + 2 * EX}" height="${201 - FB}" fill="url(#${g})"/>`;
}
// Techo y paredes de los lados (color de la pared del fondo, con sombra hacia la esquina); band = [altura en la pared, color] (zócalo)
function sideWalls(c, band) {
  const g = 'sw' + (++uidN), L = WX - EX, R = 200 - WX + EX, O = 200 + EX, hi = `<defs><linearGradient id="${g}l" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#2B1E2E" stop-opacity=".05"/><stop offset="1" stop-color="#2B1E2E" stop-opacity=".2"/></linearGradient>
    <linearGradient id="${g}r" x1="1" y1="0" x2="0" y2="0"><stop offset="0" stop-color="#2B1E2E" stop-opacity=".02"/><stop offset="1" stop-color="#2B1E2E" stop-opacity=".14"/></linearGradient>
    <linearGradient id="${g}c" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".35"/><stop offset="1" stop-color="#2B1E2E" stop-opacity=".12"/></linearGradient></defs>`;
  const ceil = `${L},${WY} ${R},${WY} ${O},${ext(WY).toFixed(1)} ${-EX},${ext(WY).toFixed(1)}`;
  let s = hi + `<polygon points="${ceil}" fill="${c}"/><polygon points="${ceil}" fill="url(#${g}c)"/>`;
  for (const r of [0, 1]) {
    s += `<polygon points="${sidePts(WY, FB, r)}" fill="${c}"/>`;
    if (band) s += `<polygon points="${sidePts(WY + band[0] * K3, FB, r)}" fill="${band[1]}"/>`;
    s += `<polygon points="${sidePts(WY, FB, r)}" fill="url(#${g}${r ? 'r' : 'l'})"/>`;
  }
  // Aristas: techo, esquinas y zócalo
  return s + `<path d="M${L} ${WY} L${-EX} ${ext(WY).toFixed(1)} M${R} ${WY} L${O} ${ext(WY).toFixed(1)} M${L} ${WY} V${FB.toFixed(1)} M${R} ${WY} V${FB.toFixed(1)}" stroke="#2B1E2E" stroke-opacity=".14" stroke-width="1.2"/>
    <path d="M${L} ${FB.toFixed(1)} L${-EX} ${ext(FB).toFixed(1)} M${R} ${FB.toFixed(1)} L${O} ${ext(FB).toFixed(1)}" stroke="#fff" stroke-opacity=".55" stroke-width="2.2"/>`;
}
// Sombra de la pared del fondo: un poco más oscura arriba y donde se junta con el piso y las esquinas
function wallShade() {
  const g = 'ws' + (++uidN);
  return `<defs><linearGradient id="${g}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2B1E2E" stop-opacity=".1"/><stop offset=".3" stop-color="#2B1E2E" stop-opacity="0"/><stop offset=".85" stop-color="#2B1E2E" stop-opacity="0"/><stop offset="1" stop-color="#2B1E2E" stop-opacity=".12"/></linearGradient>
    <linearGradient id="${g}h" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#2B1E2E" stop-opacity=".1"/><stop offset=".08" stop-color="#2B1E2E" stop-opacity="0"/><stop offset=".92" stop-color="#2B1E2E" stop-opacity="0"/><stop offset="1" stop-color="#2B1E2E" stop-opacity=".1"/></linearGradient></defs>
    <rect x="${WA()}" width="${WB() - WA()}" height="152" fill="url(#${g})" pointer-events="none"/><rect x="${WA()}" width="${WB() - WA()}" height="152" fill="url(#${g}h)" pointer-events="none"/><rect x="${WA()}" y="147" width="${WB() - WA()}" height="5" fill="#fff" opacity=".5"/>`;
}
// Luz de la ventana sobre el piso (de día y en la tarde)
const windowLight = time => time === 'noche' ? '' : `<path d="${quad(.6, .95, .96, .6)}" fill="${time === 'tarde' ? '#FFD69A' : '#FFFFFF'}" opacity="${time === 'tarde' ? .22 : .18}" pointer-events="none"/>`;
// Pared del fondo de cada cuarto (en sus coordenadas de siempre, 200 × 152) y color de sus paredes de los lados
function roomWall(room, { pared, time, weather, xmas }) {
  if (room === 'jardin') {
    // Afuera: el cielo, las lomas y la cerca quedan al fondo; se dibujan más anchos para llenar todo el ancho al achicarlos
    const k = skyOf(time, weather), id = 'sk' + (++uidN);
    let s = `<defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${k.top}"/><stop offset="1" stop-color="${k.bottom}"/></linearGradient></defs><rect x="${WA() - 42}" y="-12" width="${WB() - WA() + 84}" height="166" fill="url(#${id})"/>`;
    // rep: lo que se repite a lo ancho si el Jardín está ampliado (estrellas, nubes, lluvia, lomas y cerca); la luna o el sol, una vez
    let rep = '';
    if (time === 'noche') s += `<circle cx="150" cy="34" r="12" fill="#FFF3C4"/><circle cx="156" cy="30" r="11" fill="#2A1F58"/>`, rep += [[30, 20], [70, 40], [110, 18], [180, 60], [50, 70], [130, 66], [-20, 30], [220, 14]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1.3" fill="#fff"/>`).join('');
    else if (!k.gray) s += `<circle cx="160" cy="${time === 'tarde' ? 70 : 34}" r="14" fill="#FFE07A"/>`;
    if (k.gray || k.w === 'nubes') rep += [[40, 34], [110, 24], [80, 60], [-24, 50], [210, 40]].map(([x, y]) => `<g fill="#fff" opacity=".9"><ellipse cx="${x}" cy="${y}" rx="18" ry="7"/><ellipse cx="${x + 10}" cy="${y - 5}" rx="11" ry="8"/></g>`).join('');
    if (k.w === 'lluvia' || k.w === 'tormenta') rep += `<g class="pa-rain">${[...Array(18)].map((_, i) => `<path d="M${(i * 31) % 270 - 30} ${20 + (i * 23) % 100} l -3 8" stroke="#5B8CC9" stroke-width="1.6" stroke-linecap="round"/>`).join('')}</g>`;
    if (k.w === 'nieve' || xmas) rep += `<g class="pa-snowfall">${[...Array(20)].map((_, i) => `<circle cx="${(i * 37) % 270 - 30}" cy="${16 + (i * 29) % 120}" r="1.8" fill="#fff"/>`).join('')}</g>`;
    rep += `<path d="M-42 116 q 40 -26 80 -8 q 50 -30 100 -2 t 104 -10 V152 H-42 Z" fill="#B9E3A0"/><path d="M-42 118 q 50 -34 142 -8 t 142 -12 V152 H-42 Z" fill="#A8DC8E"/><path d="M-42 132 q 80 -16 162 -2 t 122 -6 V152 H-42 Z" fill="#8FCF6E"/>`;
    rep += [...Array(15)].map((_, i) => `<path d="M${i * 20 - 36} 152 V124 l 4 -5 l 4 5 V152" fill="#FFF8EC" stroke="#D8C8B4" stroke-width="1"/>`).join('') + `<path d="M-42 132 H242 M-42 144 H242" stroke="#FFF8EC" stroke-width="3"/>`;
    return { s: s + tile(rep), c: null };
  }
  if (room === 'sala' || pared) return { s: tile(wallSVG(pared)) + (room === 'cuarto' ? windowSVG({ time, weather, wear: {}, xmas }) : ''), c: (WALL[pared] || WALL[''])[0], band: null };
  let s = '', c, band = null;
  if (room === 'bano') { c = '#E4F4F8'; band = [74, '#CFEAF2']; s += tile(`<rect width="200" height="152" fill="#E4F4F8"/><rect y="74" width="200" height="78" fill="#CFEAF2"/>` + [...Array(13)].map((_, i) => `<path d="M${i * 16} 74 V152" stroke="#fff" stroke-width="1.2"/>`).join('') + [0, 1, 2, 3, 4].map(i => `<path d="M0 ${74 + i * 16} H200" stroke="#fff" stroke-width="1.2"/>`).join('') + `<rect y="70" width="200" height="5" fill="#9FD3E3"/>`); }
  else if (room === 'cuarto') { c = '#EEE6FF'; band = [110, '#DCCFF7']; s += tile(`<rect width="200" height="152" fill="#EEE6FF"/>` + [...Array(24)].map((_, i) => `<circle cx="${(i % 6) * 34 + 14 + (Math.floor(i / 6) % 2) * 17}" cy="${Math.floor(i / 6) * 26 + 14}" r="1.6" fill="#D6C7FA"/>`).join('') + `<rect y="112" width="200" height="40" fill="#DCCFF7"/><rect y="110" width="200" height="4" fill="#C8B6F2"/>`); }
  if (room === 'cuarto') s += windowSVG({ time, weather, wear: {}, xmas });
  return { s, c, band };
}
// Lo que va pegado a la pared del Baño (ventana redonda, espejo y lavamanos) y la tina, que está en el piso
function bathWall(time, weather) {
  const k = skyOf(time, weather);
  return `<circle cx="158" cy="40" r="17" fill="${k.top}"/><circle cx="158" cy="40" r="17" fill="#fff" opacity=".35"/><circle cx="158" cy="40" r="17" fill="none" stroke="#fff" stroke-width="4"/><path d="M141 40 H175 M158 23 V57" stroke="#fff" stroke-width="2.5"/>`
    + `<ellipse cx="42" cy="48" rx="15" ry="19" fill="#D7F0FF" stroke="#B48A64" stroke-width="3"/><path d="M34 40 l 6 -5" stroke="#fff" stroke-width="2" stroke-linecap="round"/>`
    + `<rect x="36" y="112" width="12" height="40" fill="#fff" stroke="#9DB4C8" stroke-width="1.6"/><path d="M20 98 h 44 q 0 16 -22 16 q -22 0 -22 -16 z" fill="#fff" stroke="#9DB4C8" stroke-width="2"/><path d="M42 98 v -8 h 8" stroke="#9AA4B8" stroke-width="2.6" fill="none" stroke-linecap="round"/>`;
}
// Caminito de piedras del Jardín, que se aleja hacia la cerca
const gardenPath = () => [.97, .86, .76, .67, .59, .52, .46].map((z, i) => { const [x, y] = fp(.53 + i * .012 + (i % 2 ? .05 : -.05), z), k = ZF / z;
  return `<ellipse cx="${x.toFixed(1)}" cy="${(y + 1.5 * k).toFixed(1)}" rx="${(13 * k).toFixed(1)}" ry="${(4.6 * k).toFixed(1)}" fill="#5E9C48" opacity=".5"/><ellipse cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" rx="${(13 * k).toFixed(1)}" ry="${(4.6 * k).toFixed(1)}" fill="#E3DACB"/>`; }).join('');
const bathTub = () => `<ellipse cx="162" cy="190" rx="40" ry="5" fill="#000" opacity=".12"/><rect x="126" y="150" width="72" height="34" rx="10" fill="#fff" stroke="#9DB4C8" stroke-width="2"/><path d="M130 160 h 64" stroke="#E4EEF6" stroke-width="6" stroke-linecap="round"/><rect x="122" y="146" width="80" height="8" rx="4" fill="#F4FAFF" stroke="#9DB4C8" stroke-width="2"/><path d="M134 184 v 6 M190 184 v 6" stroke="#E0A000" stroke-width="3" stroke-linecap="round"/><path d="M190 146 v -18 h -10" stroke="#9AA4B8" stroke-width="2.6" fill="none" stroke-linecap="round"/>`;
// Huerto del Jardín (1.34.0): 3 parcelas junto a la cerca. garden = [{ stage: 0 vacía | 1 brote | 2 hojas | 3 lista, e: emoji, state }]
export function plotSVG({ stage = 0, e = '', state = 'ok' } = {}, x = 0, y = 0, k = 1) {
  // state: ok (regada hoy) · agua (le toca hoy) · sed (marchita: ayer no la regaron) · seca (se perdió)
  const leaf = state === 'seca' ? '#B59A6A' : state === 'sed' ? '#B8B45A' : '#5DBB6A';
  let s = `<ellipse cx="0" cy="0" rx="17" ry="5" fill="#8A5A2B"/><ellipse cx="0" cy="-1.5" rx="14" ry="3.5" fill="#A0703F"/>`;
  if (stage >= 1) s += `<path d="M0 -2 V${-8 - stage * 4}" stroke="${leaf}" stroke-width="2"/><ellipse cx="-4" cy="${-6 - stage * 2}" rx="4" ry="2.2" fill="${leaf}" transform="rotate(-25 -4 ${-6 - stage * 2})"/><ellipse cx="4" cy="${-8 - stage * 2}" rx="4" ry="2.2" fill="${leaf}" transform="rotate(25 4 ${-8 - stage * 2})"/>`;
  if (stage >= 2) s += `<ellipse cx="-6" cy="${-14 - stage}" rx="4.6" ry="2.4" fill="${leaf}" transform="rotate(-35 -6 ${-14 - stage})"/><ellipse cx="6" cy="${-16 - stage}" rx="4.6" ry="2.4" fill="${leaf}" transform="rotate(35 6 ${-16 - stage})"/>`;
  if (stage >= 3 && state !== 'seca') s += `<text x="0" y="-22" text-anchor="middle" font-size="13">${e}</text>`;
  if (stage && (state === 'sed' || state === 'agua')) s += `<text x="12" y="-14" font-size="8">💧</text>`;
  return `<g transform="translate(${x} ${y}) scale(${k})">${s}</g>`;
}
const gardenSVG = g => [24, 58, 178].map((x, i) => plotSVG(g[i] || {}, x, 152, .9)).join('');
// Cama grande del Cuarto: el respaldo va detrás de la mascota y la cobija delante (le tapa las patitas)
const bigBedBack = () => `<rect x="30" y="118" width="140" height="46" rx="16" fill="#C99A6E" stroke="#4A3346" stroke-width="2"/><rect x="40" y="126" width="120" height="30" rx="10" fill="#B48A64"/>${HEART(100, 134, .8, '#FF8FA8')}<rect x="28" y="158" width="144" height="16" rx="8" fill="#fff" stroke="#4A3346" stroke-width="2"/><ellipse cx="62" cy="158" rx="20" ry="7" fill="#FFF0F4" stroke="#4A3346" stroke-width="1.6"/>`;
const bigBedFront = () => `<path d="M28 172 h 144 v 10 q 0 8 -8 8 H36 q -8 0 -8 -8 z" fill="#7FB5EA" stroke="#4A3346" stroke-width="2"/><path d="M36 178 h 128" stroke="#fff" stroke-width="2" stroke-dasharray="6 5" opacity=".8"/><path d="M34 190 v 6 M166 190 v 6" stroke="#8A5A2B" stroke-width="3.4" stroke-linecap="round"/>`;
// Cosas acomodadas: [{ id, dx, dy, f }] · front = las que van delante de la mascota (las que se corrieron hacia adelante en el piso)
const ITEM_BY = Object.fromEntries(ITEMS.map(i => [i.id, i]));
const decoBottom = d => (BOTTOM[ITEM_BY[d.id]?.slot] ?? 0) + (d.dy || 0);
// layer: wall (cuadros y techo, dentro de la pared del fondo) · back (piso, detrás de la mascota) · front (piso, delante)
const SHADOW_R = { izq: 15, der: 20, juguete: 17 }, NO_SHADOW = new Set(['alfbano']);
// 1.38.0: lo del piso sale como lista [{ b, s }] para ordenarlo junto con la mascota, la cama y el plato (b = dónde toca el piso)
function decoSVG(list, species, layer, sel) {
  const out = list.filter(d => { const it = ITEM_BY[d.id]; if (!it || !ROOM[d.id]) return false; return isWallSlot(it.slot) === (layer === 'wall'); }).map(d => {
    const it = ITEM_BY[d.id], m = MOVE[it.slot] || MOVE.juguete, b = BOTTOM[it.slot], r = SHADOW_R[it.slot], bb = decoBottom(d);
    const sh = b != null && r && !NO_SHADOW.has(d.id) ? `<ellipse cx="${m.cx}" cy="${b + 1}" rx="${r}" ry="${(r * .26).toFixed(1)}" fill="#2B1E2E" opacity=".14"/>` : '';
    return { b: bb, s: `<g data-deco="${d.id}"${layer === 'wall' ? '' : ` data-b="${bb}"`}${sel === d.id ? ' class="pa-sel"' : ''} transform="${decoTransform(d)}">${sh}${ROOM[d.id](species)}</g>` };
  });
  return layer === 'wall' ? out.map(x => x.s).join('') : out;
}
// time: dia | tarde | noche · weather: { code, temp } · food: 0..100 (cómo está el platito) · away: salió de paseo
// room (1.33.0): sala | bano | cuarto | jardin · roomWear: { pared, piso } de ese cuarto (la Sala usa wear) · deco: lo acomodado
// (si no viene, la Sala se dibuja como siempre con wear) · edit: modo Acomodar (sel = la cosa elegida; la mascota no se toca)
// 1.38.0: fix = { cama|camagrande|plato: [dx, dy] } de ese cuarto · pos = { x, y, f, bed } dónde está la mascota (pet.js la hace caminar)
export function sceneSVG({ species, mood, stage, wear = {}, egg, ready, fed = false, food = null, time = timeOfDay(), weather = null, xmas = false, label = 'Su mascota', away = false, holding = null, party = false,
  room = 'sala', roomWear = {}, deco = null, edit = false, sel = null, dirty = 0, shine = false, garden = null, fix = {}, pos = null, big = 0, cam = 0 } = {}) {
  const w = { ...wear }; if (w.room && LEGACY_ROOM[w.room] && !w[LEGACY_ROOM[w.room]]) w[LEGACY_ROOM[w.room]] = w.room;
  const sala = room === 'sala', out = room === 'jardin';
  // Sin lista de lo acomodado (huevo): lo puesto en wear, cada cosa en su lugar de siempre
  const list = deco || DECO_SLOTS.map(k => w[k]).filter(id => ROOM[id]).map(id => ({ id, dx: 0, dy: 0, f: false }));
  // 1.37.0: piso en perspectiva, paredes de los lados y techo, y la pared del fondo (con lo que tiene pegado) más atrás
  EX = BIG_EXT[big] || 0; // 1.39.0: cuarto ampliado (se vuelve a 0 al terminar)
  const wall = sala ? { s: tile(wallSVG(w.pared)) + windowSVG({ time, weather, wear: w, xmas }), c: (WALL[w.pared] || WALL[''])[0] } : roomWall(room, { ...roomWear, time, weather, xmas });
  let s = floor3D(out ? 'cesped' : sala ? w.piso || '' : roomWear.piso || (room === 'bano' ? 'banoTiles' : ''));
  s += out ? gardenPath() : sideWalls(wall.c, wall.band) + windowLight(time);
  s += wallG(wall.s + (room === 'bano' ? bathWall(time, weather) : '') + (out ? '' : wallShade()) + decoSVG(list, species, 'wall', sel));
  if (time === 'noche') s += `<rect x="${-EX}" width="${200 + 2 * EX}" height="200" fill="#1B1338" opacity=".28"/>`;
  if (room === 'jardin' && garden) s += gardenSVG(garden);
  // 1.38.0: todo lo del piso (adornos, cama, plato, pastel y la mascota) se ordena por dónde toca el piso (data-b): así la
  // mascota puede caminar por delante o por detrás de las cosas. La cama y el plato se mueven con «Acomodar» (fix).
  const z = petZones(room, w, fix, EX), fixG = (k, inner, b) => `<g data-fix="${k}" data-b="${b}"${sel === 'fix:' + k ? ' class="pa-sel"' : ''} transform="${moveTransform(k, ...(fix[k] || [0, 0]).map(Number))}">${inner}</g>`;
  const items = decoSVG(list, species, 'floor', sel), fy = k => BOTTOM[k] + (Number(fix[k]?.[1]) || 0);
  if (sala) s += rugSVG(w.alfombra);
  if (room === 'bano') items.push({ b: 190, s: `<g data-b="190"${edit ? ' pointer-events="none"' : ''}>${bathTub()}</g>` });
  if (sala && w.cama) items.push({ b: fy('cama'), s: fixG('cama', bedSVG(w.cama), fy('cama')) });
  if (room === 'cuarto') { s += fixG('camagrande', bigBedBack(), 0).replace(' data-b="0"', ''); items.push({ b: fy('camagrande'), s: fixG('camagrande', bigBedFront(), fy('camagrande')) }); }
  if (!egg && sala) items.push({ b: fy('plato'), s: fixG('plato', bowlSVG(food != null ? food : fed ? 100 : 0), fy('plato')) });
  if (party) items.push({ b: 184, s: `<g data-b="184"><rect x="52" y="168" width="26" height="16" rx="3" fill="#FFF0F4" stroke="#4A3346" stroke-width="2"/><rect x="52" y="168" width="26" height="5" fill="#FF8FA8"/><rect x="64" y="158" width="3" height="10" fill="#7FB5EA"/><path class="pa-twinkle" d="M65.5 152 q 3 3 0 6 q -3 -3 0 -6 z" fill="#FFB547"/></g>` });
  const petAttr = edit ? ' opacity=".5" pointer-events="none"' : '';
  if (away) s += `<g transform="translate(100 172)"${petAttr}><rect x="-16" y="-10" width="32" height="20" rx="3" fill="#FFF8EC" stroke="#4A3346" stroke-width="2"/><path d="M-12 -3 h 24 M-12 3 h 16" stroke="#B9A6F5" stroke-width="2"/></g><text x="100" y="146" text-anchor="middle" font-family="Sora, sans-serif" font-weight="700" font-size="11" fill="#4A3346"${petAttr}>🎒 De paseo</text>`;
  else {
    // Dónde está: la que manda pet.js (camina), o si no, encima de la cama si hay (como siempre) o al centro
    const ps = egg ? { x: 0, y: 0 } : pos || (z.bed ? { x: z.bed.x, y: z.bed.y, bed: true } : { x: 0, y: 0 }), pl = petPlace(ps, z);
    let inner = `<g transform="translate(20 32)"><g class="pa-pet">${petSVG({ species, mood, stage, wear: w, egg, ready, holding, party })}</g></g>`;
    // 1.34.0: sucio (manchitas y moscas) o recién bañado (brillitos); crecen con su tamaño
    const k = SCALE[stage] || 1, by = 178, around = x => `<g transform="translate(100 ${by}) scale(${k}) translate(-100 ${-by})" pointer-events="none">${x}</g>`;
    if (!egg && dirty > 0) inner += around(`<g opacity="${(.35 + .65 * Math.min(1, dirty)).toFixed(2)}">${[[84, 122, 6], [114, 134, 5], [96, 158, 7], [120, 112, 4], [78, 150, 5], [106, 100, 4]].slice(0, 2 + Math.ceil(Math.min(1, dirty) * 4))
      .map(([x, y, r]) => `<ellipse cx="${x}" cy="${y}" rx="${r}" ry="${r * .7}" fill="#8B6A4A" opacity=".6"/>`).join('')}</g>`
      + (dirty > .5 ? [[66, 96, 0], [134, 88, 1.2]].map(([x, y, d]) => `<g class="pa-float" style="animation-delay:${d}s;animation-duration:1.4s"><ellipse cx="${x - 2}" cy="${y - 3}" rx="2.6" ry="1.6" fill="#fff" opacity=".8"/><ellipse cx="${x + 2}" cy="${y - 3}" rx="2.6" ry="1.6" fill="#fff" opacity=".8"/><circle cx="${x}" cy="${y}" r="2.2" fill="#2B1E2E"/></g>`).join('') : ''));
    if (!egg && shine) inner += around([[70, 100, 6], [130, 92, 5], [138, 140, 4], [64, 148, 4], [100, 76, 5]].map(([x, y, r], i) => `<g class="pa-twinkle" style="animation-delay:${i * .3}s">${STAR(x, y, r, '#FFF6B0')}</g>`).join(''));
    items.push({ b: pl.b, pet: true, s: `<g class="pa-walk" data-b="${pl.b}" style="transform:${pl.tf}"${petAttr}><g class="pa-face" style="transform:scaleX(${ps.f ? -1 : 1})"><g class="pa-bob">${inner}</g></g></g>` });
  }
  s += items.sort((a, b) => a.b - b.b || (a.pet ? 1 : 0) - (b.pet ? 1 : 0)).map(x => x.s).join('');
  // El piso, el techo y el cielo en perspectiva se dibujan más grandes que el cuadro: se recortan aquí
  // 1.39.0: en un cuarto ampliado se ve un pedazo de 200 de ancho (cam = desde dónde, entre −EX y EX) y se desliza
  const clip = 'sc' + (++uidN), ex = EX, c = Math.max(-ex, Math.min(ex, Number(cam) || 0));
  EX = 0;
  return `<svg viewBox="${c.toFixed(1)} 0 200 200" data-ex="${ex}" role="img" aria-label="${label}"><defs><clipPath id="${clip}"><rect x="${-ex}" width="${200 + 2 * ex}" height="200"/></clipPath></defs><g clip-path="url(#${clip})">${s}</g></svg>`;
}
// La mascota sola como imagen (para los juegos, que la dibujan en un canvas)
export function petImage(opts, size = 160) {
  const img = new Image(size, size);
  img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 160" width="${size}" height="${size}">${petSVG(opts)}</svg>`);
  return img;
}
// Miniatura de una cosa de la tienda (la ropa puesta en la mascota; los muebles, en un pedacito de casita)
export function itemSVG(species, it) {
  if (CLOTH_SLOTS.some(([k]) => k === it.slot)) return `<svg class="pet-thumb" viewBox="10 0 140 160" role="img" aria-label="${it.name}">${petSVG({ species, mood: 'feliz', stage: 4, wear: { [it.slot]: it.id } })}</svg>`;
  const vb = { pared: '0 0 200 150', piso: '0 140 200 60', ventana: '118 14 76 92', cama: '30 140 140 56', alfombra: '30 160 140 40', izq: '0 96 60 96', der: '140 80 60 112', cuadro: '14 26 54 48', techo: '0 0 200 80', juguete: '26 168 48 30' }[it.slot] || '0 0 200 200';
  const w = { [it.slot]: it.id };
  let s = it.slot === 'pared' ? wallSVG(it.id) : it.slot === 'piso' ? floorSVG(it.id) : it.slot === 'ventana' ? `<rect x="110" y="10" width="90" height="100" fill="#FBEFE6"/>${windowSVG({ time: 'dia', wear: w })}`
    : it.slot === 'alfombra' ? `<rect x="20" y="150" width="160" height="50" fill="#D9A877"/>${rugSVG(it.id)}` : it.slot === 'cama' ? `<rect x="20" y="130" width="160" height="70" fill="#D9A877"/>${bedSVG(it.id)}`
    : `<rect width="200" height="200" fill="#FBEFE6"/>${ROOM[it.id]?.(species) || ''}`;
  return `<svg class="pet-thumb" viewBox="${vb}" preserveAspectRatio="xMidYMid meet" role="img" aria-label="${it.name}">${s}</svg>`;
}
