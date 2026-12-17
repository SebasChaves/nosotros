// Tu menú: cada uno elige qué secciones van en la barra de abajo (de 1 a 4, entre Inicio y Más), en qué orden
// salen y cuáles esconde de Más. Se guarda en profiles/<uid>.prefs.menu = { order: [pantallas], bar: [...], hidden: [...] }
// y solo cambia lo que ve esa persona. core.js (setBar) dibuja la barra; settings.js pinta Más y el editor.
import { setDoc } from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-firestore.js';
import { S, esc, icon, picon, pbadge, on, expose, toast, write, ref, profile, uid, SECTIONS, BAR_DEFAULT, BAR_MAX, setBar, inBar, rerenderAll, gateOn } from './core.js';

const prefs = () => profile(uid()).prefs?.menu || {};
const known = id => SECTIONS.some(([k]) => k === id) && gateOn(id);
// Orden elegido; las secciones nuevas que no estén guardadas entran detrás de la que tienen antes en SECTIONS
export function menuOrder() {
  const out = (prefs().order || []).filter(known);
  SECTIONS.forEach(([id], k) => {
    if (out.includes(id) || !gateOn(id)) return;
    const prev = k > 0 ? out.indexOf(SECTIONS[k - 1][0]) : -1;
    out.splice(prev >= 0 ? prev + 1 : (k === 0 ? 0 : out.length), 0, id);
  });
  return out;
}
export const barChoice = () => { const b = (prefs().bar || BAR_DEFAULT).filter(known); return menuOrder().filter(id => b.includes(id)).slice(0, BAR_MAX); };
export const hiddenInMore = id => (prefs().hidden || []).includes(id);
export const sectionName = id => SECTIONS.find(([k]) => k === id)?.[2] || id;
export const sectionIcon = id => SECTIONS.find(([k]) => k === id)?.[1] || 'grid';

// Grupos de Más (1.61.0): fijos, iguales para los dos. Una sección nueva que no esté en ninguno cae en «Otras».
// Dentro de cada grupo se respeta el orden de cada uno (a mano o por uso).
export const MORE_GROUPS = [
  ['nosotros', '💞', 'Nosotros', ['s-love', 's-diary', 's-us', 's-quiz', 's-bucket', 's-badges', 's-summary']],
  ['planes', '📅', 'Planes', ['s-decide', 's-cal', 's-reminders', 's-trips', 's-places', 's-shows', 's-advent']],
  ['dia', '🏠', 'Día a día', ['s-money', 's-plata', 's-empleo', 's-grocery', 's-car', 's-recipes', 's-cravings', 's-vac']],
  ['recuerdos', '📸', 'Recuerdos', ['s-moments', 's-map', 's-music']],
  ['juegos', '🎮', 'Juegos y retos', ['s-game', 's-arrows', 's-fruta', 's-bus', 's-pet', 's-liga', 's-mejengas']],
  ['otras', '🧩', 'Otras', []],
];
export const groupOf = id => (MORE_GROUPS.find(g => g[3].includes(id)) || MORE_GROUPS[MORE_GROUPS.length - 1])[0];

// Palabras con que también se encuentra cada sección (buscador de Más y búsqueda general)
const WORDS = {
  's-decide': 'ruleta citas ideas salir decidir plan', 's-moments': 'fotos foto del dia historias album recuerdos',
  's-love': 'notas cupones cartas mensajes cariño', 's-diary': 'diario escribir dia como estuvo',
  's-liga': 'liga competencia puntos ganador mes', 's-mejengas': 'futbol fútbol partido mejenga goles cancha',
  's-advent': 'navidad adviento diciembre regalitos casillas', 's-cravings': 'antojos comida ganas pedir',
  's-grocery': 'super supermercado compras lista mandado', 's-money': 'plata dinero gastos presupuesto deuda alcancia ahorro banco cuentas',
  's-car': 'carro auto gasolina tanqueada marchamo rtv riteve seguro licencia prestamo taller aceite',
  's-trips': 'viajes vacaciones hotel airbnb maleta itinerario por conocer', 's-places': 'restaurantes comer comida lugares cafe',
  's-shows': 'peliculas pelis series netflix ver', 's-cal': 'calendario fechas cumpleaños aniversario eventos planes agenda',
  's-vac': 'vacaciones trabajo dias libres feriados solicitud', 's-plata': 'mi plata finanzas personales mis gastos salario ingresos tarjetas tarjeta credito prestamos deudas cuotas presupuesto', 's-empleo': 'postulaciones trabajo empleo cv curriculum entrevistas ofertas busqueda', 's-reminders': 'recordatorios pendientes alarma tareas',
  's-recipes': 'recetas cocinar comida menu semanal ingredientes', 's-map': 'mapa lugares pines paises',
  's-music': 'musica canciones playlist spotify', 's-pet': 'mascota huevo tienda monedas', 's-badges': 'logros medallas',
  's-game': 'juego retos verdad o reto atrevido cartas', 's-us': 'gustos regalos tallas ideas de regalo',
  's-quiz': 'quiz preguntas cuanto me conoces', 's-bucket': 'bucket list sueños metas pendientes',
  's-summary': 'resumen año numeros estadisticas', 's-arrows': 'flechas juego niveles', 's-bus': 'parada bus juego niveles',
  's-fruta': 'fruta frutas combinar juego niveles', 's-admin': 'administracion admin bitacoras',
};
export const norm = s => String(s ?? '').normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
export const sectionWords = id => `${sectionName(id)} ${WORDS[id] || ''}`;
// ¿La sección calza con lo que se escribió? Cada palabra escrita tiene que aparecer en su nombre o en sus palabras.
export const sectionMatches = (id, q) => { const t = norm(sectionWords(id)); return norm(q).split(/\s+/).filter(Boolean).every(w => t.includes(w)); };

// Avisos (puntitos) por sección: salen de la lista única de alerts.js. Van en su botón de la barra o, si no está en
// la barra, se suman en Más.
export { sectionAlerts } from './alerts.js';

const saveMenu = patch => write(setDoc(ref('profiles', uid()), { prefs: { menu: { order: menuOrder(), bar: barChoice(), hidden: prefs().hidden || [], ...patch } } }, { merge: true }));
function menuBar(id, on) {
  const bar = barChoice();
  if (on && bar.length >= BAR_MAX) return toast(`Caben ${BAR_MAX} en la barra: quita una primero`);
  if (!on && bar.length <= 1) return toast('Deja al menos una en la barra');
  saveMenu({ bar: on ? [...bar, id] : bar.filter(x => x !== id) });
}
function menuShow(id, show) { const h = (prefs().hidden || []).filter(x => x !== id); saveMenu({ hidden: show ? h : [...h, id] }); }
function menuMove(i, d) {
  const l = menuOrder(), j = i + d; if (j < 0 || j >= l.length) return;
  [l[i], l[j]] = [l[j], l[i]]; saveMenu({ order: l });
}
function menuReset() { saveMenu({ order: SECTIONS.map(([k]) => k), bar: BAR_DEFAULT, hidden: [] }); toast('Menú como al principio'); }

// Tarjeta de Ajustes → Tu menú
export function menuPrefsCard() {
  const order = menuOrder(), bar = barChoice();
  return `<div class="glass stack" id="menuCard"><span class="label">${icon('grid')} Tu menú</span>
    <p class="small muted" style="margin:0">Elige qué secciones van en la barra de abajo (hasta ${BAR_MAX}, entre Inicio y Más) y el orden de todo. Las demás quedan en Más. Solo cambia lo que ves tú.</p>
    <div class="menu-preview" aria-hidden="true">${['s-home', ...bar, 's-more'].map(id => `<span>${picon(id === 's-home' ? 'heart' : id === 's-more' ? 'grid' : sectionIcon(id), 'ic pi')}</span>`).join('')}</div>
    <ul class="list menu-list">${order.map((id, i) => {
      const b = bar.includes(id), h = !b && hiddenInMore(id);
      return `<li>${pbadge(sectionIcon(id), 'small-ic')}
        <span class="txt ${h ? 'muted' : ''}">${esc(sectionName(id))}<span class="sub">${b ? 'En la barra' : h ? 'Oculta (se encuentra con el buscador)' : 'En Más'}</span></span>
        <button class="chip ${b ? 'on' : ''}" aria-pressed="${b}" aria-label="${b ? 'Quitar de la barra' : 'Poner en la barra'}: ${esc(sectionName(id))}" onclick="menuBar('${id}', ${!b})">${b ? '📌 Barra' : '+ Barra'}</button>
        ${b ? '' : `<input type="checkbox" ${h ? '' : 'checked'} aria-label="Mostrar ${esc(sectionName(id))} en Más" onchange="menuShow('${id}', this.checked)">`}
        <button class="del" aria-label="Subir" ${i === 0 ? 'disabled' : ''} onclick="menuMove(${i},-1)">▲</button><button class="del" aria-label="Bajar" ${i === order.length - 1 ? 'disabled' : ''} onclick="menuMove(${i},1)">▼</button></li>`;
    }).join('')}</ul>
    <button class="link" onclick="menuReset()">Volver al menú original</button></div>`;
}

// Aplica la barra cuando cambia el perfil (y al arrancar). Si cambió, repinta las pantallas que muestran o no su botón Volver.
on('profiles', () => { if (S.me && setBar(barChoice())) setTimeout(rerenderAll); });
window.inBar = inBar;
expose({ menuBar, menuShow, menuMove, menuReset });
