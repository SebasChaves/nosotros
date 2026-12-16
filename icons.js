// Iconos propios de Futari, estilo «App» (1.26.1; en 1.26.0 eran «peluche»): cada sección tiene su color; en Más va un
// cuadrito de ese color con el dibujo en blanco, y en la barra el dibujo es de línea y se colorea al estar activo.
// Varios llevan el corazoncito del logo escondido. Se meten como <symbol id="p-NOMBRE"> en el sprite de index.html.
// Uso: picon('cal') (icono suelto) o pbadge('cal') (cuadrito de color). Si no hay versión propia, sale la de línea (#i-).
// Los iconos chicos de interfaz (volver, enviar, ajustes…) siguen siendo de línea (icon() en core.js).
// Cada icono: partes [tipo, path] en 24×24 (ver part() abajo)
const H = (x, y, s) => `M${x} ${y + 2.4 * s} c${-2.2 * s} ${-1.6 * s} ${-2.6 * s} ${-3.2 * s} ${-1.3 * s} ${-3.8 * s} c${.6 * s} ${-.3 * s} ${1.3 * s} 0 ${1.3 * s} ${.6 * s} c0 ${-.6 * s} ${.7 * s} ${-.9 * s} ${1.3 * s} ${-.6 * s} c${1.3 * s} ${.6 * s} ${.9 * s} ${2.2 * s} ${-1.3 * s} ${3.8 * s}Z`;
const C = (x, y, r) => `M${x - r} ${y} a${r} ${r} 0 1 0 ${2 * r} 0 a${r} ${r} 0 1 0 ${-2 * r} 0Z`;
const STAR = (x, y, s) => `M${x} ${y - 4 * s}l${1.1 * s} ${2.3 * s} ${2.5 * s} ${.4 * s}-${1.8 * s} ${1.8 * s}.4 ${2.5 * s}-${2.2 * s}-${1.2 * s}-${2.2 * s} ${1.2 * s}.4-${2.5 * s}-${1.8 * s}-${1.8 * s} ${2.5 * s}-${.4 * s}Z`;
export const PICONS = {
  heart: [['l', 'M11.4 7.2C11.4 4.6 9.5 3 7.4 3 4.9 3 3 5 3 8c0 5 4.8 9 8.4 13Z'], ['r', 'M12.6 7.2C12.6 4.6 14.5 3 16.6 3 19.1 3 21 5 21 8c0 5-4.8 9-8.4 13Z']], // las dos mitades del logo
  photo: [['m', 'M4 8h3l1.5-2h7L17 8h3a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1Z'], ['d', C(12, 13.2, 3.6)], ['a', H(12, 11.6, 1)]],
  gift: [['m', 'M4.5 11h15v9h-15Z'], ['a', 'M3 8h18v3H3Z'], ['d', 'M12 8v12M12 8C10.5 4.5 6.5 4.8 8.2 8M12 8c1.5-3.5 5.5-3.2 3.8 0']],
  book: [['m', 'M5 4h11a2 2 0 0 1 2 2v14H7a2 2 0 0 1-2-2Z'], ['d', 'M5 18a2 2 0 0 1 2-2h11'], ['a', H(11.5, 8.4, 1.1)]],
  paw: [['m', 'M7.6 16.4c0-2.6 2-4.4 4.4-4.4s4.4 1.8 4.4 4.4c0 2-1.9 3.2-4.4 3.2s-4.4-1.2-4.4-3.2Z'], ['a', C(6.6, 10.6, 1.7) + C(9.8, 7.2, 1.8) + C(14.2, 7.2, 1.8) + C(17.4, 10.6, 1.7)]],
  flame: [['m', 'M12 2.8c2 4 6 6 6 11a6 6 0 0 1-12 0c0-3 2-4.2 3-6 0 2 1 3.2 2 3.2 0-3-.8-5-.8-8.2Z'], ['a', 'M12 13.2c1.6 1.4 2.6 2.6 2.6 4a2.6 2.6 0 0 1-5.2 0c0-1.4 1-2.6 2.6-4Z']],
  coin: [['m', C(12, 12, 9)], ['d', C(12, 12, 6.2)], ['a', H(12, 10.4, 1.3)]],
  cal: [['m', 'M4 6.5h16v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1Z'], ['a', 'M4 6.5h16v4H4Z'], ['d', 'M8 4v4.5M16 4v4.5'], ['a', H(12, 13.6, 1.1)]],
  map: [['m', 'M12 21c-4-5-7-8-7-11.5a7 7 0 0 1 14 0c0 3.5-3 6.5-7 11.5Z'], ['a', H(12, 7.8, 1.2)]],
  crave: [['m', 'M12 21c-5-2-7-6-7-10 0-2 2-3 4-3h6c2 0 4 1 4 3 0 4-2 8-7 10Z'], ['a', 'M8 8.4 9 5l3 2.2L15 5l1 3.4Z'], ['d', 'M9.5 12h.01M14.5 12h.01M12 15h.01M10 17.5h.01M14 17.5h.01']],
  wallet: [['m', 'M4 7.5h14a2 2 0 0 1 2 2v8.5a2 2 0 0 1-2 2H4Z'], ['a', 'M4 7.5 14 4.2l1.2 3.3Z'], ['d', 'M15 12h5v4h-5a2 2 0 0 1 0-4Z']],
  film: [['m', 'M4 11h16v8a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1Z'], ['a', 'M3.6 10.4 19 5.8l.9 2.6L4.5 13Z'], ['d', 'M8.3 9.1 9.6 11.6M12.6 7.8l1.3 2.5M16.9 6.5l1.3 2.5']],
  toque: [['m', 'M12 20.5C5.5 15.5 3 12.5 3 9a4.5 4.5 0 0 1 9-1.2A4.5 4.5 0 0 1 21 9c0 3.5-2.5 6.5-9 11.5Z'], ['d', 'M5 12h3.2l1.5-2.6 2.6 5 1.6-2.4H19']],
  letter: [['m', 'M3 6h18v12H3Z'], ['d', 'M3 6.3l9 6.7 9-6.7'], ['a', H(12, 13.4, 1.15)]],
  trophy: [['m', 'M7 4h10v5a5 5 0 0 1-10 0Z'], ['d', 'M7 6H4.5a3 3 0 0 0 3 4.2M17 6h2.5a3 3 0 0 1-3 4.2M12 14v4.5M8.5 19.5h7'], ['a', STAR(12, 8.6, .9)]],
  ball: [['m', C(12, 12, 9)], ['a', 'M12 8.2l3 2.2-1.1 3.6H10.1L9 10.4Z'], ['d', 'M12 8.2V3.4M15 10.4l4.5-1.5M13.9 14l2.8 3.9M10.1 14l-2.8 3.9M9 10.4 4.5 8.9']],
  dice: [['m', 'M6 4h12a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Z'], ['a', C(8.6, 8.6, 1.5) + C(12, 12, 1.5) + C(15.4, 15.4, 1.5)]],
  cart: [['m', 'M5.5 8h15l-2 7.5h-11Z'], ['d', 'M2.5 4.5H5l2.5 11'], ['a', C(9, 19, 1.7) + C(16.5, 19, 1.7)]],
  plane: [['m', 'M21 3 3 10.5l7 2.6 2.6 7.4Z'], ['d', 'M10 13.1 21 3']],
  fork: [['m', C(12, 12.5, 8.5)], ['d', C(12, 12.5, 5.4)], ['a', H(12, 10.9, 1.2)]],
  beach: [['m', 'M3 11.5a9 7.5 0 0 1 18 0Z'], ['d', 'M12 11.5V21M9 11.5c0-3.6 1.3-6 3-7.4M15 11.5c0-3.6-1.3-6-3-7.4'], ['a', 'M3 21c1.5-1.2 3-1.2 4.5 0s3 1.2 4.5 0 3-1.2 4.5 0 3 1.2 4.5 0v1H3Z']],
  bell: [['m', 'M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 2h-15Z'], ['a', C(12, 20.6, 1.8)], ['d', 'M12 3.4v1.8M9.2 9.6a3 3 0 0 1 2.2-2.2']],
  pot: [['m', 'M4 11h16v5a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4Z'], ['a', 'M5 11a7 3.4 0 0 1 14 0Z'], ['d', 'M4 13H2M20 13h2M9 6.5c-.8-1 .8-2 0-3M15 6.5c-.8-1 .8-2 0-3']],
  music: [['m', C(7, 17.5, 2.7) + C(17, 15.5, 2.7)], ['a', 'M9.7 6.2 19.7 4v3l-10 2.2Z'], ['d', 'M9.7 17.5V6.2l10-2.2v11.5']],
  medal: [['d', 'M8 2.5l3 6.5M16 2.5 13 9'], ['m', C(12, 15, 6)], ['a', STAR(12, 15.4, .85)]],
  user: [['m', C(12, 8, 4) + 'M4 21a8 7 0 0 1 16 0Z'], ['a', H(18.6, 3.2, 1)]],
  brain: [['m', 'M4 4.5h16a1 1 0 0 1 1 1V16a1 1 0 0 1-1 1h-8l-5 4v-4H4a1 1 0 0 1-1-1V5.5a1 1 0 0 1 1-1Z'], ['d', 'M9.6 8.8a2.4 2.4 0 1 1 3.6 2c-.8.5-1.2.9-1.2 1.8M12 14.8h.01']],
  list: [['m', 'M6 4.5h12v16.5H6Z'], ['a', 'M9 3h6v3.2H9Z'], ['d', 'M8.6 10.2l1.2 1.2 2-2.2M8.6 15.2l1.2 1.2 2-2.2M13.6 10.8h2.4M13.6 15.8h2.4']],
  spark: [['m', 'M11 2c.9 5.2 2.2 6.6 7.4 7.4-5.2.9-6.5 2.2-7.4 7.4-.9-5.2-2.2-6.5-7.4-7.4C8.8 8.6 10.1 7.2 11 2Z'], ['a', 'M18.5 14.5c.3 2.1.9 2.7 2.9 3-2 .3-2.6.9-2.9 3-.3-2.1-.9-2.7-2.9-3 2-.3 2.6-.9 2.9-3Z']],
  arrow: [['m', 'M3 10h11V6l7 6-7 6v-4H3Z'], ['a', 'M3 10 1.2 8.2V15.8L3 14Z']],
  bus: [['m', 'M5 3.5h14a1 1 0 0 1 1 1v13H4v-13a1 1 0 0 1 1-1Z'], ['d', 'M6.2 6h11.6v5H6.2Z'], ['a', C(7.6, 19.2, 1.7) + C(16.4, 19.2, 1.7)]],
  fruit: [['m', 'M12 21c-4 0-6-3-6-7s2-6 6-6 6 2 6 6-2 7-6 7Z'], ['a', 'M12 8 8.5 3.5 12 5.6l3.5-2.1Z'], ['d', 'M8.7 11.8l6.6 5M15.3 11.8l-6.6 5']],
  admin: [['m', 'M12 3l7 3v6c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6Z'], ['a', H(12, 10.6, 1.5)]],
  grid: [['m', 'M4 4h7v7H4ZM13 4h7v7h-7ZM4 13h7v7H4Z'], ['a', 'M13 13h7v7h-7Z']],
  tree: [['m', 'M12 2.5 5.5 11.5h3L4.5 17.5h15l-4-6h3Z'], ['a', 'M10.5 17.5h3V21h-3Z'], ['d', 'M10 10h.01M14 12.8h.01M9 15h.01M15 15.6h.01']],
  chat: [['m', 'M4 5h16a1 1 0 0 1 1 1v9.5a1 1 0 0 1-1 1h-9l-4.5 3.5v-3.5H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1Z'], ['d', 'M8.5 11h.01M12 11h.01M15.5 11h.01']],
  star: [['m', STAR(12, 12.6, 2.1)]],
  // 1.26.2: para los títulos de las tarjetas y las filas de avisos
  bank: [['m', 'M3.5 9.5 12 4l8.5 5.5Z'], ['m', 'M5.5 18h13v2.5h-13Z'], ['d', 'M7 11v5.5M10.3 11v5.5M13.7 11v5.5M17 11v5.5'], ['a', H(12, 7.1, .8)]], // Mi plata
  chart: [['m', 'M4 20v-9h4v9ZM10 20V5.5h4V20ZM16 20v-7h4v7Z'], ['d', 'M3 20.5h18']],
  bag: [['m', 'M5 9a3 3 0 0 1 3-3h8a3 3 0 0 1 3 3v10a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 5 19Z'], ['d', 'M9 6V4.5A1.5 1.5 0 0 1 10.5 3h3A1.5 1.5 0 0 1 15 4.5V6M5 11.5h14'], ['a', 'M9 14h6v3.2H9Z']],
  piggy: [['m', 'M5 11.5C5 8 8 6 12 6s7 2 7 5.5c0 2-1 3.3-2 4.2V19h-2.5v-2h-5v2H7v-3.3c-1-.9-2-2.2-2-4.2Z'], ['d', 'M10 8.8h4M15.6 10.6h.01'], ['a', C(19.6, 12.2, 1.3)]],
  crystal: [['m', C(12, 10.5, 7)], ['a', 'M7 20.5h10l-1.6-3.6H8.6Z'], ['d', 'M9.2 8.6c.6-1.3 1.5-2.1 2.8-2.4']],
  bulb: [['m', 'M12 2.8a6 6 0 0 1 3.6 10.8c-.8.6-1.1 1.4-1.1 2.2v1H9.5v-1c0-.8-.3-1.6-1.1-2.2A6 6 0 0 1 12 2.8Z'], ['a', 'M9.5 18.5h5v1.3a1.7 1.7 0 0 1-1.7 1.7h-1.6a1.7 1.7 0 0 1-1.7-1.7Z'], ['d', 'M10.4 11.6 12 9.6l1.6 2']],
  food: [['m', 'M3 12h18a9 7.5 0 0 1-18 0Z'], ['a', 'M7 12c0-3 2.2-5 5-5s5 2 5 5Z'], ['d', 'M9 4.8c-.6-.8.6-1.5 0-2.3M15 4.8c-.6-.8.6-1.5 0-2.3']],
  house: [['m', 'M4.5 11 12 4.5l7.5 6.5v8.5a1 1 0 0 1-1 1h-13a1 1 0 0 1-1-1Z'], ['d', 'M2.5 12.3 12 4l9.5 8.3'], ['a', H(12, 13, 1.4)]],
  party: [['m', 'M4 20.5 9 7l8.5 8.5Z'], ['d', 'M14 4.2l1 2M18.2 7l2-1M17.4 11.2l2 1M12 2.4V4'], ['a', C(19.6, 3.6, 1.2) + C(13.4, 9.6, 1)]],
  gamepad: [['m', 'M7 8h10a4 4 0 0 1 4 4v3a3 3 0 0 1-5.2 2l-1.3-1.5h-5L8.2 17A3 3 0 0 1 3 15v-3a4 4 0 0 1 4-4Z'], ['d', 'M7 10.8v3.4M5.3 12.5h3.4'], ['a', C(16, 11.4, 1) + C(17.8, 13.6, 1)]],
  lock: [['m', 'M5 11h14v9.5H5Z'], ['d', 'M8 11V8a4 4 0 0 1 8 0v3'], ['a', H(12, 14.4, 1.2)]],
  check: [['m', C(12, 12, 9)], ['d', 'M8 12.3l2.7 2.7L16 9.5']],
  ticket: [['m', 'M3 8a1 1 0 0 1 1-1h16a1 1 0 0 1 1 1v2a2 2 0 0 0 0 4v2a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1v-2a2 2 0 0 0 0-4Z'], ['d', 'M15 7v10'], ['a', H(9.5, 10.4, 1.2)]],
  egg: [['m', 'M12 3c3.5 0 6 5.5 6 10a6 6 0 0 1-12 0c0-4.5 2.5-10 6-10Z'], ['a', C(10, 12, 1.2) + C(14.2, 15, 1.4)]],
  smile: [['m', C(12, 12, 9)], ['d', 'M8.5 14.3a4.5 4.5 0 0 0 7 0M9 9.6h.01M15 9.6h.01']],
  bolt: [['m', 'M13.5 2 5 13.5h6L10 22l9-12h-6Z']],
  // 1.26.3
  target: [['m', C(12, 12, 9)], ['d', C(12, 12, 5.4) + 'M12 12 19 5M16.5 4.5 19 5l.5 2.5'], ['a', C(12, 12, 2.2)]],
  box: [['m', 'M3.5 8 12 4l8.5 4v9L12 21l-8.5-4Z'], ['d', 'M3.5 8 12 12l8.5-4M12 12v9'], ['a', 'M7.6 5.9l8.6 4.1v2.8l-1.8.8v-2.6L5.8 6.8Z']],
  phone: [['m', 'M7 2.5h10a1.5 1.5 0 0 1 1.5 1.5v16a1.5 1.5 0 0 1-1.5 1.5H7A1.5 1.5 0 0 1 5.5 20V4A1.5 1.5 0 0 1 7 2.5Z'], ['d', 'M10.5 5h3M11.5 18.5h1'], ['a', H(12, 10.4, 1.3)]],
  clock: [['m', C(12, 12, 9)], ['d', 'M12 7v5l3.2 2']],
  cake: [['m', 'M4.5 12h15v8.5h-15Z'], ['a', 'M4.5 12h15v3c-1.9 1.2-3.8 1.2-5 0-1.2 1.2-3.8 1.2-5 0-1.2 1.2-3.1 1.2-5 0Z'], ['d', 'M8 12V8.6M12 12V8.6M16 12V8.6'], ['a', 'M8 7c-.9-.9 0-2.1 0-2.7.9.8 1.3 1.7 0 2.7ZM12 7c-.9-.9 0-2.1 0-2.7.9.8 1.3 1.7 0 2.7ZM16 7c-.9-.9 0-2.1 0-2.7.9.8 1.3 1.7 0 2.7Z']],
  shirt: [['m', 'M8.5 3.5 4 6l1.8 4 2.2-1v11.5h8V9l2.2 1L20 6l-4.5-2.5a3.5 3.5 0 0 1-7 0Z'], ['a', H(12, 12, 1.2)]],
  sprout: [['d', 'M12 21v-9'], ['m', 'M12 12C12 7.5 9 5 4.5 5c0 4.5 3 7 7.5 7ZM12 10c0-3.5 2.5-6 7-6 0 3.8-2.6 6-7 6Z'], ['a', 'M8 19h8l-1 2.5H9Z']],
  crown: [['m', 'M3.5 8l4.2 3.5L12 5l4.3 6.5L20.5 8l-1.8 10.5H5.3Z'], ['a', C(12, 14.4, 1.4)]],
  flask: [['m', 'M10.5 3.5h3V9l5.5 9.5a1.5 1.5 0 0 1-1.3 2.5H6.3A1.5 1.5 0 0 1 5 18.5L10.5 9Z'], ['a', 'M7.2 15h9.6l2.2 3.5a1.5 1.5 0 0 1-1.3 2.5H6.3A1.5 1.5 0 0 1 5 18.5Z'], ['d', 'M9 3.5h6']],
  repeat: [['d', 'M4 11V9a3 3 0 0 1 3-3h12M16 3l3 3-3 3M20 13v2a3 3 0 0 1-3 3H5M8 21l-3-3 3-3']],
  link: [['d', 'M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1']],
  eye: [['m', 'M2.5 12C5 7.5 8.3 5.5 12 5.5s7 2 9.5 6.5C19 16.5 15.7 18.5 12 18.5S5 16.5 2.5 12Z'], ['a', C(12, 12, 3.2)]],
  pencil: [['m', 'M4 20l1-4.5L16 4.5a2.1 2.1 0 0 1 3 3L8 18.5Z'], ['a', 'M4 20l1-4.5 3.5 3.5Z'], ['d', 'M14 6.5l3 3']],
  sun: [['m', C(12, 12, 4.5)], ['d', 'M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M5.3 18.7l1.6-1.6M17.1 6.9l1.6-1.6']],
  moon: [['m', 'M20 14.5A8.5 8.5 0 1 1 9.5 4a7 7 0 0 0 10.5 10.5Z'], ['a', STAR(17, 6, .5)]],
  car: [['m', 'M3.5 16.5v-3.3c0-.8.5-1.5 1.2-1.8l1.8-4a2 2 0 0 1 1.8-1.2h7.4a2 2 0 0 1 1.8 1.2l1.8 4c.7.3 1.2 1 1.2 1.8v3.3Z'], ['d', 'M7.3 11.2l1.1-2.8h7.2l1.1 2.8Z'], ['a', C(7.5, 17.4, 1.9) + C(16.5, 17.4, 1.9)]],
  swords: [['m', 'M3.5 3.5 6 3l8 8-1.5 1.5-8-8ZM20.5 3.5 18 3l-8 8 1.5 1.5 8-8Z'], ['d', 'M12.5 12.5 16 16M11.5 12.5 8 16M7 14.4l2.6 2.6M17 14.4 14.4 17'], ['a', C(5, 19, 1.5) + C(19, 19, 1.5)]],
};

// Color de cada sección (estilo «App», 1.26.1): el cuadrito de Más y el icono activo de la barra
const COLOR = { heart: '#FF5C8A', dice: '#9B6BF2', photo: '#3CA3F5', gift: '#FF8A3D', grid: '#2EB872', tree: '#2EB872', book: '#9B6BF2', trophy: '#F2A900',
  ball: '#3CA3F5', crave: '#FF5C8A', cart: '#22B5A8', wallet: '#FF8A3D', bank: '#1D6AE5', plane: '#3CA3F5', fork: '#FF6F61', film: '#9B6BF2', cal: '#FF5C8A', beach: '#22B5A8',
  bell: '#F2A900', pot: '#FF8A3D', map: '#2EB872', music: '#E2559F', paw: '#FF8A3D', medal: '#F2A900', flame: '#FF6F61', user: '#E2559F', brain: '#9B6BF2',
  list: '#22B5A8', spark: '#F2A900', arrow: '#3CA3F5', bus: '#F2A900', fruit: '#2EB872', admin: '#7A869A', coin: '#F2A900', toque: '#FF5C8A', letter: '#FF5C8A',
  chat: '#3CA3F5', star: '#F2A900', chart: '#3CA3F5', bag: '#FF8A3D', piggy: '#FF5C8A', crystal: '#9B6BF2', bulb: '#F2A900', food: '#FF8A3D', house: '#2EB872',
  party: '#E2559F', gamepad: '#9B6BF2', lock: '#7A869A', check: '#2EB872', ticket: '#E2559F', egg: '#F2A900', smile: '#F2A900', bolt: '#F2A900', swords: '#FF6F61',
  target: '#FF6F61', box: '#FF8A3D', phone: '#3CA3F5', clock: '#9B6BF2', cake: '#E2559F', shirt: '#E2559F', sprout: '#2EB872', crown: '#F2A900', flask: '#22B5A8', repeat: '#3CA3F5',
  link: '#3CA3F5', car: '#22B5A8', eye: '#9B6BF2', pencil: '#FF8A3D', sun: '#F2A900', moon: '#9B6BF2' };
export const picolor = n => COLOR[n] || '#FF5C8A';
// Los símbolos son de línea (currentColor); los rellenos salen de variables CSS, así el mismo dibujo sirve en blanco
// sobre el cuadrito de color (Más) y de color en la barra o dentro de un texto (ver «iconos propios» en styles.css).
//   m / l / r = forma principal (--pi-fill, un poco transparente) · a = acento (--pi-acc, lleno) · d = solo trazo
const part = (k, d) => `<path d="${d}" style="fill:${k === 'd' ? 'none' : k === 'a' ? 'var(--pi-acc, none)' : 'var(--pi-fill, none)'};fill-opacity:${k === 'a' ? .95 : .3}" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"/>`;
export const hasPicon = n => !!PICONS[n];
export const picon = (name, cls = 'pi') => `<svg class="${cls}" style="--sec:${picolor(name)}" aria-hidden="true"><use href="#${PICONS[name] ? 'p' : 'i'}-${name}"/></svg>`;
// Cuadrito de color con el dibujo en blanco (mosaicos de Más, editor del menú)
export const pbadge = (name, cls = '') => `<span class="badge-ic pi-badge ${cls}" style="--sec:${picolor(name)}">${picon(name, 'ic pi')}</span>`;
/* ---------- Decorador (1.26.2, toda la app desde 1.26.3): los emojis de la interfaz pasan a iconos propios ----------
   Un observador revisa todo lo que se pinta y cambia por su icono cada emoji de la tabla EMOJI_ICON, esté donde esté
   (títulos, hojas, botones, chips, pastillas, avisos, mensajes, la guía…), también en medio de una frase.
   No se toca lo que es de ustedes (SKIP): lo que escriben (notas, chat de las historias, respuestas, diario, recados,
   casillas del calendario) y donde el emoji ES lo que eligieron (ánimos, Toque, reacciones, despensa, álbum, emojis
   de cada regalito o antojo). Tampoco los campos de texto. Para que algo no se decore: data-pi="no".
   Formas especiales: emoji solo en una fila de aviso o misión → cuadrito de color; título con icono de línea viejo → el nuevo. */
export const EMOJI_ICON = { '📸': 'photo', '📷': 'photo', '🎁': 'gift', '🎀': 'gift', '💌': 'letter', '📮': 'letter', '✉': 'letter', '⭐': 'star', '🌟': 'star', '🗓': 'cal', '📅': 'cal', '📆': 'cal',
  '📊': 'chart', '📈': 'chart', '🎒': 'bag', '🧳': 'bag', '🔔': 'bell', '🚨': 'bell', '📣': 'bell', '📖': 'book', '📝': 'book', '📒': 'book', '🗒': 'book', '🐷': 'piggy', '🏦': 'piggy',
  '💸': 'wallet', '💰': 'wallet', '💳': 'wallet', '🧾': 'wallet', '🔮': 'crystal', '🪙': 'coin', '🎄': 'tree', '🛒': 'cart', '🛍': 'cart', '💡': 'bulb', '🗺': 'map', '📌': 'map',
  '📍': 'map', '🧭': 'map', '🍿': 'film', '🎬': 'film', '🍖': 'food', '🍕': 'food', '🍽': 'fork', '🏖': 'beach', '🏠': 'house', '🏡': 'house', '🏹': 'arrow', '🎉': 'party',
  '🎊': 'party', '🎮': 'gamepad', '💬': 'chat', '🔒': 'lock', '🔐': 'lock', '✨': 'spark', '🏅': 'medal', '🏆': 'trophy', '✅': 'check', '💯': 'check', '🤝': 'check',
  '🎟': 'ticket', '🔥': 'flame', '🐾': 'paw', '🍓': 'crave', '🎵': 'music', '🎶': 'music', '⚽': 'ball', '🥚': 'egg', '🐣': 'egg', '✈': 'plane', '🛫': 'plane', '🙂': 'smile',
  '⚡': 'bolt', '⚔': 'swords', '💓': 'toque', '🚏': 'bus', '🍍': 'fruit', '🍳': 'pot', '🎲': 'dice', '🎯': 'target', '📦': 'box', '🗂': 'box', '📱': 'phone', '⏱': 'clock',
  '⏳': 'clock', '⌛': 'clock', '⏰': 'clock', '🎂': 'cake', '👗': 'shirt', '👕': 'shirt', '🌱': 'sprout', '👑': 'crown', '🧪': 'flask', '🔁': 'repeat', '🔀': 'repeat', '🔄': 'repeat',
  '📋': 'list', '🖼': 'photo', '🔗': 'link', '👀': 'eye', '✏': 'pencil', '🤲': 'paw', '🤔': 'bulb', '🌦': 'sun', '🌤': 'sun', '☀': 'sun', '⛅': 'sun', '🌙': 'moon', '🌛': 'moon', '🚗': 'car' };
// Corazones y globo: solo cuando van al principio de un título o en las barras de la mascota (en una frase suelen ser cariño)
const LEAD_ONLY = { '💕': 'heart', '💞': 'heart', '❤': 'heart', '🎈': 'party' };
const SKIP = '[data-pi="no"], input, textarea, select, [contenteditable], svg, .moods, .toque-row, .rg-reacts, .reacts, .pet-pantry, .pet-album, .pf-e, .pet-loot, .pet-postcard, .pl-paper, .pet-diary p, ' +
  '.answer, .adv-text, .snap-text, .snap-chat, .sv-note, .sv-msg, .sv-chat, .cam-msg, .gift-msg, .note, .note-paper, .emoji, .emo, .adv-box, .pet-scene, .sp-snow';
const EMO = /(\p{Extended_Pictographic})\uFE0F?/gu;
const svgNode = html => { const t = document.createElement('template'); t.innerHTML = html; return t.content.firstChild; };
// Un texto: cada emoji de la tabla pasa a icono
function textNode(tn) {
  const s = tn.nodeValue; if (!s || !EMO.test(s)) return; EMO.lastIndex = 0;
  const el = tn.parentElement; if (!el || el.closest(SKIP)) return;
  const first = !tn.previousSibling || (tn.previousSibling.nodeType === 3 && !tn.previousSibling.nodeValue.trim());
  const lead = first && el.matches('.label, .pet-needs .pn > span');
  // Fila de aviso o misión con solo el emoji: cuadrito de color
  if (el.matches('.result-row > .e, .pm > .e') && s.trim().replace(/\uFE0F/g, '').length <= 2) {
    const n = EMOJI_ICON[s.trim().replace(/\uFE0F/g, '')]; if (n) tn.replaceWith(svgNode(pbadge(n, 'row-ic')));
    return;
  }
  let last = 0, out = null, i = 0;
  s.replace(EMO, (m, e, at) => {
    const n = EMOJI_ICON[e] || (lead && at === s.search(/\S/) ? LEAD_ONLY[e] : null);
    if (n) { (out ||= []).push(s.slice(last, at), picon(n, `pi em${lead && i === 0 && at === s.search(/\S/) ? ' lbl' : ''}`)); last = at + m.length; }
    i++; return m;
  });
  if (!out) return;
  out.push(s.slice(last));
  const frag = document.createDocumentFragment();
  out.forEach((p, k) => { if (k % 2) frag.append(svgNode(p)); else if (p) frag.append(document.createTextNode(p)); });
  tn.replaceWith(frag);
}
function oldLine(el) {
  // Títulos que ya traían un icono de línea del sprite viejo (#i-cal…): el nuevo, con color
  const sv = el.firstElementChild, name = sv?.matches('svg') && sv.querySelector('use')?.getAttribute('href')?.match(/^#i-(.+)$/)?.[1];
  if (name && PICONS[name] && !el.firstChild.nodeValue?.trim()) sv.replaceWith(svgNode(picon(name, 'pi em lbl')));
}
export function decorate(root = document.body) {
  if (!root) return;
  if (root.nodeType === 3) return textNode(root);
  if (root.nodeType !== 1 || root.closest(SKIP)) return;
  if (root.matches('.label')) oldLine(root);
  root.querySelectorAll('.label').forEach(oldLine);
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT), list = [];
  while (w.nextNode()) list.push(w.currentNode);
  list.forEach(textNode);
}
// Se corre antes de que el navegador pinte (los observadores van en microtarea), así no se alcanza a ver el emoji
new MutationObserver(list => {
  for (const r of list) {
    if (r.type === 'characterData') { textNode(r.target); continue; }
    for (const n of r.addedNodes) if (n.isConnected) decorate(n);
  }
}).observe(document.documentElement, { childList: true, subtree: true, characterData: true });

// Mete los símbolos en el sprite (una vez, al cargar el módulo)
(function inject() {
  const defs = document.querySelector('svg defs'); if (!defs || document.getElementById('p-heart')) return;
  const tmp = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  tmp.innerHTML = Object.entries(PICONS).map(([n, parts]) => `<symbol id="p-${n}" viewBox="0 0 24 24" overflow="visible">${parts.map(([k, d]) => part(k, d)).join('')}</symbol>`).join('');
  defs.append(...tmp.childNodes);
})();
