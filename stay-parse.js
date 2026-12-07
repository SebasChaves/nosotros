// Lee el texto de una confirmación de hospedaje (correo de Airbnb, Booking…) o lo que manda «Compartir» de la app de
// Airbnb y saca lo que reconozca: nombre, enlace, llegada y salida, horas, total, moneda, código y dirección.
// Sin internet ni dependencias: solo busca patrones en el texto (español e inglés). Lo que no encuentra queda vacío.

const MONTHS = { enero: 0, ene: 0, january: 0, jan: 0, febrero: 1, feb: 1, february: 1, marzo: 2, mar: 2, march: 2,
  abril: 3, abr: 3, april: 3, apr: 3, mayo: 4, may: 4, junio: 5, jun: 5, june: 5, julio: 6, jul: 6, july: 6,
  agosto: 7, ago: 7, august: 7, aug: 7, septiembre: 8, setiembre: 8, september: 8, sept: 8, sep: 8, set: 8,
  octubre: 9, oct: 9, october: 9, noviembre: 10, nov: 10, november: 10, diciembre: 11, dic: 11, december: 11, dec: 11 };
const MON = `(${Object.keys(MONTHS).sort((a, b) => b.length - a.length).join('|')})\\.?`;
const YEAR = `(?:,?\\s+(?:de\\s+|del\\s+)?(\\d{4}))?`;
const pad = n => String(n).padStart(2, '0');
const key = (y, m, d) => `${y}-${pad(m + 1)}-${pad(d)}`;
const URL_RE = /https?:\/\/[^\s<>"']+/i;

// Fechas del texto con su posición. Sin año: el año que la deja más cerca de `ref` (la ida del viaje o hoy).
function findDates(text, ref) {
  const out = [], push = (i, len, d, m, y) => { if (d >= 1 && d <= 31 && m >= 0 && m <= 11) out.push({ i, end: i + len, d, m, y: y ? +y : null }); };
  const each = (re, fn) => { re.lastIndex = 0; let x; while ((x = re.exec(text))) fn(x); };
  // Rangos: «20–23 dic 2026», «Dec 20 – 23, 2026», «20 dic – 3 ene»
  each(new RegExp(`\\b(\\d{1,2})\\s*[–—-]\\s*(\\d{1,2})(?:\\s+de)?\\s+${MON}${YEAR}`, 'gi'), x => { const m = MONTHS[x[3].toLowerCase()]; push(x.index, 1, +x[1], m, x[4]); push(x.index + 1, x[0].length - 1, +x[2], m, x[4]); });
  each(new RegExp(`\\b${MON}\\s+(\\d{1,2})\\s*[–—-]\\s*(\\d{1,2})${YEAR}`, 'gi'), x => { const m = MONTHS[x[1].toLowerCase()]; push(x.index, 1, +x[2], m, x[4]); push(x.index + 1, x[0].length - 1, +x[3], m, x[4]); });
  // Sueltas: «sáb, 20 dic 2026», «20 de diciembre de 2026», «Sat, Dec 20, 2026», «2026-12-20», «20/12/2026»
  each(new RegExp(`\\b(\\d{1,2})(?:\\s+de)?\\s+${MON}${YEAR}`, 'gi'), x => push(x.index, x[0].length, +x[1], MONTHS[x[2].toLowerCase()], x[3]));
  each(new RegExp(`\\b${MON}\\s+(\\d{1,2})(?:st|nd|rd|th)?\\b${YEAR}`, 'gi'), x => push(x.index, x[0].length, +x[2], MONTHS[x[1].toLowerCase()], x[3]));
  each(/\b(\d{4})-(\d{2})-(\d{2})\b/g, x => push(x.index, x[0].length, +x[3], +x[2] - 1, x[1]));
  each(/\b(\d{1,2})\/(\d{1,2})\/(\d{4})\b/g, x => push(x.index, x[0].length, +x[1], +x[2] - 1, x[3]));
  // Si dos se enciman (p. ej. «mar 23 dic»: martes, no marzo), gana la que empezó primero en la lista de arriba
  const kept = [];
  for (const d of out) if (!kept.some(k => d.i < k.end && k.i < d.end)) kept.push(d);
  const r = ref || new Date();
  return kept.sort((a, b) => a.i - b.i).map(d => {
    let y = d.y;
    if (!y) { y = r.getFullYear(); if (new Date(y, d.m, d.d) < new Date(r.getFullYear(), r.getMonth(), r.getDate() - 60)) y++; }
    return { i: d.i, k: key(y, d.m, d.d), hasYear: !!d.y };
  });
}
// Horas: «15:00», «3:00 PM», «3 p. m.»
function findTimes(text) {
  const out = [], re = /\b(\d{1,2})(?::(\d{2}))?\s*([ap])\.?\s*m\b\.?|\b(\d{1,2}):(\d{2})\b/gi; let x;
  while ((x = re.exec(text))) {
    let h = +(x[1] || x[4]), m = +(x[2] || x[5] || 0);
    if (x[3]) { const pm = x[3].toLowerCase() === 'p'; if (h === 12) h = pm ? 12 : 0; else if (pm) h += 12; }
    if (h < 24 && m < 60) out.push({ i: x.index, v: `${pad(h)}:${pad(m)}` });
  }
  return out;
}
const CUR_SYM = { '₡': 'CRC', '€': 'EUR', '£': 'GBP', 'US$': 'USD', 'U$S': 'USD', 'MX$': 'MXN', 'COL$': 'COP', 'R$': 'BRL' };
const CODES = /\b(USD|CRC|EUR|MXN|COP|GBP|CAD|BRL|PEN|CLP|ARS|GTQ|PAB|DOP|JPY|CHF|AUD|NIO|HNL)\b/;
function money(s) {
  // «1,234.56», «1.234,56», «₡125 000», «$1234»
  let v = s.replace(/[^\d.,\s]/g, '').trim().replace(/\s(?=\d{3}\b)/g, '').replace(/\s/g, '');
  if (!v) return 0;
  if (/^\d{1,3}([.,]\d{3})+$/.test(v)) return Number(v.replace(/[.,]/g, ''));
  const last = Math.max(v.lastIndexOf('.'), v.lastIndexOf(','));
  return last < 0 ? Number(v) : Number(v.slice(0, last).replace(/[.,]/g, '') + '.' + v.slice(last + 1));
}
const AMOUNT = '((?:US\\$|U\\$S|MX\\$|COL\\$|R\\$|[$₡€£])?\\s?\\d[\\d.,\\s]*\\d|\\d)';
function findTotal(text) {
  // La última línea con «Total» (sin subtotal) o «Pagaste / Amount paid»: en los correos el total final va al final
  const lines = text.split('\n'); let best = null;
  lines.forEach((ln, n) => {
    if (!/\b(total|pagaste|monto pagado|amount paid|you paid|importe)\b/i.test(ln) || /subtotal|por noche|per night|\bx\s*\d+\s*noches?/i.test(ln)) return;
    // El monto puede estar en la misma línea o en la siguiente
    for (const s of [ln, lines[n + 1] || '']) {
      const m = new RegExp(AMOUNT, 'g'); let x, last = null;
      while ((x = m.exec(s))) { const v = money(x[1]); if (v > 0 && !/^20\d\d$/.test(x[1].trim())) last = { v, raw: x[1], line: s + ' ' + ln }; }
      if (last) { best = last; return; }
    }
  });
  if (!best) return null;
  const sym = Object.keys(CUR_SYM).find(k => best.raw.includes(k)), code = CODES.exec(best.line)?.[1];
  return { total: Math.round(best.v * 100) / 100, cur: code || (sym ? CUR_SYM[sym] : best.raw.includes('$') ? '$' : '') };
}
const LABEL_IN = /(llegada|check[\s-]?in|entrada|arrival)/i;
const LABEL_OUT = /(salida|check[\s-]?out|departure)/i;
const labelAt = (text, re) => { const m = re.exec(text); return m ? m.index : -1; };
function after(text, re) {
  // Lo que sigue a una etiqueta: el resto de la línea (después de «:») o la línea siguiente
  const lines = text.split('\n');
  for (let n = 0; n < lines.length; n++) {
    const m = re.exec(lines[n]); if (!m) continue;
    const rest = lines[n].slice(m.index + m[0].length).replace(/^[\s:·\-–]+/, '').trim();
    if (rest.length > 2) return rest;
    const next = lines.slice(n + 1).map(s => s.trim()).find(Boolean);
    if (next) return next;
  }
  return '';
}

export function parseStay(raw, ref) {
  const text = String(raw || '').replace(/\r/g, '').replace(/[ \t ]+/g, ' ');
  const out = {};
  // Enlace: el de Airbnb puede traer las fechas y las personas (check_in, check_out, adults)
  const u = URL_RE.exec(text)?.[0]?.replace(/[).,;]+$/, '');
  if (u) {
    out.url = u;
    try {
      const q = new URL(u).searchParams, ci = q.get('check_in') || q.get('checkin'), co = q.get('check_out') || q.get('checkout');
      if (/^\d{4}-\d{2}-\d{2}$/.test(ci || '')) out.checkIn = ci;
      if (/^\d{4}-\d{2}-\d{2}$/.test(co || '')) out.checkOut = co;
    } catch {}
  }
  const body = u ? text.replace(u, ' ') : text;
  // Fechas: las dos primeras después de «Llegada / Check-in» (o del principio); la menor es la llegada
  if (!out.checkIn) {
    const at = labelAt(body, LABEL_IN), all = findDates(body, ref);
    const pool = at >= 0 && all.some(d => d.i > at) ? all.filter(d => d.i > at) : all;
    const two = [...new Set(pool.map(d => d.k))].slice(0, 2).sort();
    if (two.length === 2) {
      let [a, b] = two;
      // «20 dic – 3 ene» sin año: la salida es del año siguiente
      out.checkIn = a; out.checkOut = b;
      const p0 = pool.find(d => d.k === a), p1 = pool.find(d => d.k === b);
      if (p1.i < p0.i && !p1.hasYear) { out.checkIn = b; out.checkOut = `${+a.slice(0, 4) + 1}${a.slice(4)}`; }
      if (out.checkOut > out.checkIn && (new Date(out.checkOut) - new Date(out.checkIn)) / 864e5 > 60) { delete out.checkIn; delete out.checkOut; }
    } else if (two.length === 1) out.checkIn = two[0];
  }
  // Horas: después de cada etiqueta (o las dos primeras después de la llegada)
  const times = findTimes(body), ai = labelAt(body, LABEL_IN), ao = labelAt(body, LABEL_OUT);
  if (ai >= 0) {
    const t = times.filter(x => x.i > ai);
    if (t[0]) out.inTime = t[0].v;
    const to = ao > ai ? times.filter(x => x.i > ao && x.i !== t[0]?.i) : t.slice(1);
    if (to[0] && to[0].v !== out.inTime) out.outTime = to[0].v;
  }
  // Código: los de Airbnb empiezan con HM; si no, lo que siga a «código / número de confirmación»
  const hm = /\bHM[A-Z0-9]{8}\b/.exec(body)?.[0];
  if (hm) out.code = hm;
  else {
    const re = /(c[oó]digo|n[uú]mero|confirmation|reservation|booking|reserva)\s*(de\s+)?(confirmaci[oó]n|reserva(ci[oó]n)?|code|number|n[uú]mero)?\s*[:#]?\s*\n?\s*([A-Z0-9][A-Z0-9.\-]{4,19})\b/gi; let m;
    while ((m = re.exec(body))) if (/\d/.test(m[5])) { out.code = m[5]; break; }
  }
  const tot = findTotal(body); if (tot) { out.total = tot.total; if (tot.cur) out.cur = tot.cur; }
  const addr = after(body, /\b(direcci[oó]n|address|ubicaci[oó]n)\b\s*:?/i);
  if (addr && addr.length > 6 && !/^(c[oó]mo llegar|getting there|ver|show|get directions)/i.test(addr)) out.address = addr.slice(0, 140);
  // Nombre: lo que comparte la app de Airbnb («Echa un vistazo a … en Airbnb: Casa X - Casas en alquiler en …»),
  // una etiqueta «Alojamiento:», o la línea antes de «Anfitrión / Hosted by / Casa entera»
  let name = '';
  const sh = /(?:airbnb|alojamiento|home|place|listing)[^:\n]{0,30}:\s*([^\n]+)/i.exec(body);
  if (sh && /vistazo|check out|mira|look at|echa/i.test(body.slice(Math.max(0, sh.index - 40), sh.index + 10))) name = sh[1];
  if (!name) name = after(body, /\b(alojamiento|propiedad|listing|property|hotel)\s*:/i);
  if (!name) {
    const lines = body.split('\n').map(s => s.trim()), n = lines.findIndex(l => /anfitri[oó]n|hosted by|^(casa|habitaci[oó]n|departamento|apartamento|alojamiento|cabaña|villa|loft|suite)\b.*\b(entera|entire|privada|private)|^(entire|private room)\b/i.test(l));
    if (n > 0) name = lines.slice(0, n).reverse().find(l => l.length > 3 && !URL_RE.test(l)) || '';
  }
  // Compartido con título aparte (Android): una o dos líneas y el enlace
  if (!name && u) { const ls = body.split('\n').map(s => s.trim()).filter(Boolean); if (ls.length <= 2) name = ls[0] || ''; }
  const star = /★\s?(\d[.,]\d{1,2})/.exec(body); if (star) out.rating = +star[1].replace(',', '.');
  name = name.replace(URL_RE, '').split(/\s[-–|·]\s/)[0].replace(/[\s,.:;-]+$/, '').trim();
  if (name && name.length > 2 && !LABEL_IN.test(name.slice(0, 12))) out.name = name.slice(0, 70);
  return out;
}

// ¿Lo que compartieron a Futari parece un alojamiento? (enlace de Airbnb, Booking, Vrbo…)
export const looksLikeStay = text => /(airbnb\.[a-z.]+|abnb\.me|booking\.com|vrbo\.com|expedia\.|hotels\.com|agoda\.)/i.test(text || '');
