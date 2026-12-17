// 🧭 Postulaciones (s-empleo, 1.71.0): mini-app aparte para que el dueño lleve su búsqueda de trabajo (ver docs/POSTULACIONES.md).
// - Como Mi plata: solo la ve el dueño (isOwner) hasta que se la da a su pareja en Administración → Pruebas
//   (features.empleo), y aun así cada uno ve solo lo suyo: los datos viven en private/<uid>/empleo (las reglas dejan leer
//   y escribir solo a su dueño). No sale en Inicio, «Hoy», Calendario, la campana de Futari, Novedades ni la guía.
// - Look propio «tablero de trabajo» (empleo.css, prefijo .ep-, todo colgado de #s-empleo): claro, gris cálido, tinta negra
//   y un solo acento naranja, letra Geist (y Geist Mono para números y etiquetas). No usa las clases ni las hojas de Futari.
// - Tiene su propia campana (arriba a la derecha): los recordatorios viven en la app (Agenda) hasta que se marcan como
//   hechos o se posponen, aunque se borre la notificación del teléfono.
// - Documentos de private/<uid>/empleo (un solo listener, S.priv.empleo):
//   cfg     { stages: [{id,n,c,k}], gap, goal, fu, cold, detail, me: { name, tel, web }, at }
//   a-…     postulación { co, role, stage, sent, src, mode, place, sal, link, cn, cm, ct, cv, stars, notes,
//           log: [{ s?, d, t?, k?: 'mail'|'note'|'int', at }], ints: [{ id, d, h, kind, with, notes, how }],
//           next: { t, d } | null, offer: { sal, mode, ben, start, limit, notes } | null, at, upd }
//   t-…     plantilla de correo { n, e, kind, subj, body, at }
//   v-…     versión del CV { n, lang, note, link, file: { name, size, type, parts, at } | null, at }
//           (el archivo va aparte, en private/<uid>/empleocv/<id>-<n>, en pedazos de base64: no lo baja el listener)
//   r-…     recordatorio propio { t, d, app, done, doneAt, at }
//   q-…     pregunta de entrevista { q, a, tag, at }
//   st      recordatorios automáticos pospuestos o hechos { snooze: { clave: 'AAAA-MM-DD' }, done: { clave: ms } }
//   sched   lo que lee el Worker a las 9:00: { items: [{ d, l, n? }], at }
import { setDoc, deleteDoc, writeBatch, getDoc, getDocFromCache } from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-firestore.js';
import { $, S, db, auth, esc, paint, on, onShow, expose, go, gates, gateOn, uid, privRef, todayKey, dayKey, parseDate, write, warn,
         partnerUid, nameOf, coupleRef, ask } from './core.js';
import { isOwner } from './gifts.js';
import { notify } from './push.js';
import { PUSH } from './push-config.js';

export const empleoShared = () => !!S.settings.features?.empleo?.on;
const empleoOn = () => !!S.me && (isOwner() || empleoShared());
gates['s-empleo'] = empleoOn;
gates['notif:empleo'] = empleoOn;

/* ---------- Datos ---------- */
const COLS = { slate: '#64748B', blue: '#2563EB', cyan: '#0891B2', violet: '#7C3AED', amber: '#D97706', green: '#16A34A', emerald: '#047857',
  red: '#DC2626', stone: '#78716C', pink: '#DB2777', orange: '#EA580C', teal: '#0D9488' };
// k: 'pre' (todavía no la mandas) · 'act' (en proceso) · 'win' (la aceptaste) · 'end' (cerrada)
const STAGES0 = [['por', 'Por postular', 'slate', 'pre'], ['env', 'Enviada', 'blue', 'act'], ['rev', 'En revisión', 'cyan', 'act'],
  ['ent', 'Entrevista', 'violet', 'act'], ['pru', 'Prueba técnica', 'amber', 'act'], ['ofe', 'Oferta', 'green', 'act'],
  ['ace', 'Aceptada', 'emerald', 'win'], ['rec', 'Rechazada', 'red', 'end'], ['sin', 'Sin respuesta', 'stone', 'end'], ['des', 'La descarté', 'stone', 'end']]
  .map(([id, n, c, k]) => ({ id, n, c, k }));
const BASE_IDS = new Set(STAGES0.map(s => s.id));
const SRCS = ['LinkedIn', 'Correo', 'Referido', 'Página de la empresa', 'Bolsa de empleo', 'Reclutador', 'Otra'];
const MODES = ['Remoto', 'Híbrido', 'Presencial'];
const KINDS = [['postular', '📨', 'Postular'], ['seguimiento', '🔁', 'Seguimiento'], ['gracias', '🙏', 'Agradecer'], ['oferta', '🤝', 'Responder oferta'], ['otro', '✉️', 'Otro']];
const INT_KINDS = ['Llamada', 'Videollamada', 'Presencial', 'Técnica', 'RR. HH.'];
const QTAGS = [['yo', 'Sobre mí'], ['tec', 'Técnicas'], ['sit', 'Situaciones'], ['ellos', 'Para preguntarles']];
const LANGS = ['Español', 'Inglés', 'Otro'];

const ALL = () => S.priv.empleo || [];
const byPre = p => ALL().filter(x => x.id.startsWith(p + '-'));
const apps = () => byPre('a');
const tpls = () => byPre('t');
const cvs = () => byPre('v');
// CV principal (1.72.0): cfg.mainCv; si no hay y solo existe uno, ese. Va primero en las listas y es el que se elige solo en una postulación nueva.
const mainCv = () => { const id = cfg().mainCv; return id && cvs().some(v => v.id === id) ? id : cvs().length === 1 ? cvs()[0].id : ''; };
const cvsSorted = () => { const m = mainCv(); return cvs().sort((x, y) => (y.id === m) - (x.id === m) || (y.at || 0) - (x.at || 0)); };
const rems = () => byPre('r');
const qs = () => byPre('q');
const appById = id => apps().find(a => a.id === id) || null;
const cvById = id => cvs().find(v => v.id === id) || null;
const st = () => ALL().find(x => x.id === 'st') || {};
const hasData = () => ALL().some(x => /^[atvrq]-/.test(x.id));
export const cfg = () => {
  const c = ALL().find(x => x.id === 'cfg') || {};
  return { stages: c.stages?.length ? c.stages : STAGES0, gap: c.gap ?? 5, goal: c.goal ?? 3, fu: c.fu ?? 10, cold: c.cold ?? 30, detail: !!c.detail, me: c.me || {}, mainCv: c.mainCv || '' };
};
const stages = () => cfg().stages;
const stageOf = id => stages().find(s => s.id === id) || STAGES0.find(s => s.id === id) || { id, n: 'Sin etapa', c: 'slate', k: 'act' };
const isOpen = a => ['pre', 'act'].includes(stageOf(a.stage).k);
const newId = p => `${p}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
const val = id => $(id)?.value ?? '';
const sel = s => document.querySelector(s);
const norm = s => String(s ?? '').normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().trim();

/* ---------- Fechas ---------- */
const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const DAYS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const isDay = k => /^\d{4}-\d{2}-\d{2}$/.test(k || '');
const addDays = (k, n) => { const d = parseDate(k); d.setDate(d.getDate() + n); return dayKey(d); };
const daysTo = k => Math.round((parseDate(k) - parseDate(todayKey())) / 864e5);
const weekStart = k => { const d = parseDate(k); d.setDate(d.getDate() - (d.getDay() + 6) % 7); return dayKey(d); };
const dShort = k => isDay(k) ? `${+k.slice(8)} ${MONTHS[+k.slice(5, 7) - 1].slice(0, 3)}` : '';
const dLong = k => isDay(k) ? `${+k.slice(8)} de ${MONTHS[+k.slice(5, 7) - 1]}${k.slice(0, 4) !== todayKey().slice(0, 4) ? ' de ' + k.slice(0, 4) : ''}` : '';
const dWeek = k => isDay(k) ? `${DAYS[parseDate(k).getDay()]} ${dShort(k)}` : '';
const ago = k => { if (!isDay(k)) return ''; const n = -daysTo(k); return n === 0 ? 'hoy' : n === 1 ? 'ayer' : n < 0 ? (n === -1 ? 'mañana' : `en ${-n} días`) : `hace ${n} días`; };
const when = n => n === 0 ? 'hoy' : n === 1 ? 'mañana' : n === -1 ? 'ayer' : n < 0 ? `hace ${-n} días` : `en ${n} días`;
const lastMove = a => [a.sent, ...(a.log || []).map(l => l.d)].filter(isDay).sort().pop() || dayKey(new Date(a.at || Date.now()));

// Letras del look (Geist y Geist Mono): se bajan solo al abrir Postulaciones; sin internet, las del sistema
function loadFont() {
  if (document.getElementById('epFont')) return;
  const l = document.createElement('link'); l.id = 'epFont'; l.rel = 'stylesheet';
  l.href = 'https://fonts.googleapis.com/css2?family=Geist:wght@400;500;600;700&family=Geist+Mono:wght@500;600&display=swap'; document.head.appendChild(l);
}

/* ---------- Recordatorios (la campana propia) ----------
   Cada uno sale de los datos (no se guarda): tiene una clave, un día desde el que se muestra (d) y hasta cuándo (until).
   «Después» guarda st.snooze[clave] = día; «Listo» guarda st.done[clave]. Los propios (r-…) se marcan en su documento. */
function allRems() {
  const c = cfg(), tk = todayKey(), out = [], A = apps();
  const add = o => out.push({ until: '9999-12-31', ...o });
  // 1. Ritmo: hace N días que no postulas
  const last = A.map(a => a.sent).filter(isDay).sort().pop();
  if (c.gap > 0 && last) add({ key: `gap-${last}`, k: 'gap', e: '⏳', d: addDays(last, c.gap), t: () => `Hace ${-daysTo(last)} días que no postulas`, s: `La última fue el ${dLong(last)}.`, l: 'Hace días que no postulas', act: [['Nueva postulación', 'epNew()']] });
  // 2. Meta de la semana (desde el jueves, si vas por debajo)
  if (c.goal > 0 && A.length) {
    const wk = weekStart(tk), n = A.filter(a => isDay(a.sent) && a.sent >= wk).length;
    if (n < c.goal) add({ key: `goal-${wk}`, k: 'goal', e: '🎯', d: addDays(wk, 3), until: addDays(wk, 6), t: () => `Esta semana llevas ${n} de ${c.goal}`, s: `Te ${c.goal - n === 1 ? 'falta 1' : `faltan ${c.goal - n}`} para tu meta de la semana.`, l: 'Vas por debajo de tu meta de la semana', act: [['Nueva postulación', 'epNew()']] });
  }
  for (const a of A) {
    const sg = stageOf(a.stage), lm = lastMove(a), name = `${a.co}`;
    const futInt = (a.ints || []).some(i => isDay(i.d) && i.d >= tk), futNext = a.next && isDay(a.next.d);
    // 3. Seguimiento y 4. se enfrió (solo en proceso, sin entrevista ni próximo paso pendiente)
    if (sg.k === 'act' && a.stage !== 'ofe' && !futInt && !futNext) {
      if (c.fu > 0) add({ key: `fu-${a.id}-${lm}`, k: 'fu', e: '✉️', app: a.id, d: addDays(lm, c.fu), until: c.cold > c.fu ? addDays(lm, c.cold - 1) : '9999-12-31', t: () => `Hace ${-daysTo(lm)} días sin noticias de ${esc(name)}`, s: `${esc(a.role)} · ¿Les escribes un seguimiento?`, l: 'Toca escribir un seguimiento', n: `Seguimiento a ${name}`, act: [['Escribir correo', `epMail('${a.id}','seguimiento')`]] });
      if (c.cold > 0) add({ key: `cold-${a.id}-${lm}`, k: 'cold', e: '🧊', app: a.id, d: addDays(lm, c.cold), t: () => `${esc(name)} se enfrió`, s: `${-daysTo(lm)} días sin moverse. ¿La pasas a «Sin respuesta»?`, l: 'Una postulación se enfrió', n: `${name} se enfrió`, act: [['Pasar a Sin respuesta', `epStageQuick('${a.id}','sin')`]] });
    }
    // 5. Entrevistas: el día antes y el mismo día; después, anotar cómo te fue
    for (const i of a.ints || []) {
      if (!isDay(i.d)) continue;
      add({ key: `int-${a.id}-${i.id}-${i.d}`, k: 'int', e: '📅', app: a.id, d: addDays(i.d, -1), until: i.d, also: [i.d], t: () => `Entrevista ${when(daysTo(i.d))}${i.h ? ' a las ' + esc(i.h) : ''}`, s: `${esc(name)} · ${esc(i.kind || 'Entrevista')}${i.with ? ' con ' + esc(i.with) : ''}`, l: 'Tienes una entrevista', ln: d => d === i.d ? 'Entrevista hoy' : 'Entrevista mañana', n: `Entrevista con ${name}`, act: [['Ver', `epOpen('${a.id}')`]] });
      if (!i.how) add({ key: `post-${a.id}-${i.id}`, k: 'post', e: '📝', app: a.id, d: addDays(i.d, 1), until: addDays(i.d, 6), t: () => `¿Cómo te fue con ${esc(name)}?`, s: 'Anota qué te preguntaron mientras lo tienes fresco.', l: 'Anota cómo te fue en la entrevista', act: [['Anotar', `epInt('${a.id}','${i.id}')`]] });
    }
    // 6. Próximo paso con fecha
    if (a.next && isDay(a.next.d) && isOpen(a)) add({ key: `nx-${a.id}-${a.next.d}`, k: 'nx', e: '➡️', app: a.id, d: addDays(a.next.d, -1), t: () => `${esc(a.next.t || 'Próximo paso')} · ${when(daysTo(a.next.d))}`, s: `${esc(name)} · ${esc(a.role)}`, l: 'Tienes un próximo paso', n: `${a.next.t || 'Próximo paso'} (${name})`, act: [['Hecho', `epNextDone('${a.id}')`]] });
  }
  // 7. Los tuyos
  for (const r of rems()) if (!r.done && isDay(r.d)) {
    const a = r.app ? appById(r.app) : null;
    add({ key: `r-${r.id}`, k: 'r', own: r.id, e: '🔔', app: a?.id, d: r.d, t: () => esc(r.t), s: a ? `${esc(a.co)} · ${esc(a.role)}` : 'Recordatorio tuyo', l: 'Un recordatorio tuyo', n: r.t, act: a ? [['Ver', `epOpen('${a.id}')`]] : [] });
  }
  const s0 = st(), sn = s0.snooze || {}, dn = s0.done || {};
  return out.filter(x => !dn[x.key]).map(x => ({ ...x, d: sn[x.key] && sn[x.key] > x.d ? sn[x.key] : x.d }));
}
// Los que tocan hoy (la campana y Agenda)
export function pendings() {
  if (!empleoOn()) return [];
  const tk = todayKey();
  return allRems().filter(x => x.d <= tk && tk <= x.until).sort((a, b) => a.d < b.d ? -1 : a.d > b.d ? 1 : 0);
}
export function empSub() {
  if (!hasData()) return 'Tu búsqueda de trabajo, aparte y solo tuya';
  const act = apps().filter(a => stageOf(a.stage).k === 'act').length, p = pendings().length;
  return `${act} ${act === 1 ? 'activa' : 'activas'}${p ? ` · ${p} ${p === 1 ? 'pendiente' : 'pendientes'}` : ''}`;
}

/* ---------- Lo que lee el Worker para avisar al teléfono (sched) ----------
   Un aviso a las 9:00 con lo que empieza ese día. Sin nombres de empresas, salvo que prenda «Con detalle» en Ajustes. */
let schedT = null;
function syncSched() {
  clearTimeout(schedT);
  schedT = setTimeout(() => {
    if (!empleoOn() || !S.priv.empleo || !hasData()) return;
    const tk = todayKey(), end = addDays(tk, 45), c = cfg(), items = [];
    for (const x of allRems()) for (const d of [x.d, ...(x.also || [])]) {
      if (d < tk || d > end || d > x.until) continue;
      const it = { d, l: x.ln ? x.ln(d) : x.l }; if (c.detail && x.n) it.n = String(x.n).slice(0, 60);
      if (!items.some(o => o.d === it.d && o.l === it.l && o.n === it.n)) items.push(it);
    }
    items.sort((a, b) => a.d < b.d ? -1 : 1);
    const next = { items: items.slice(0, 60) }, cur = ALL().find(x => x.id === 'sched');
    if (cur && JSON.stringify(cur.items || []) === JSON.stringify(next.items)) return;
    write(setDoc(privRef('empleo', 'sched'), { ...next, at: Date.now() }));
  }, 1500);
}

/* ---------- Estado de la pantalla ---------- */
let tab = 'home', cur = null, justMade = null, cvF = 'all', listF = 'act', listV = 'list', listQ = '', qF = 'all', draft = null, toastT = null, undoFn = null, confirmFn = null, enter = true;
const TITLES = { home: 'Inicio', apps: 'Postulaciones', agenda: 'Agenda', mas: 'Más', app: 'Postulación', tpl: 'Plantillas', cv: 'Tus CV', qs: 'Preguntas',
  ofe: 'Ofertas', stats: 'Estadísticas', ajustes: 'Ajustes' };
const PARENT = { app: 'apps', tpl: 'mas', cv: 'mas', qs: 'mas', ofe: 'mas', stats: 'mas', ajustes: 'mas' };
const ICO = {
  home: '<path d="M4 10.5 12 4l8 6.5V20H4Z"/><path d="M9.5 20v-5.5h5V20"/>',
  apps: '<rect x="4" y="4" width="16" height="16" rx="2.5"/><path d="M8 9h8M8 12.5h8M8 16h5"/>',
  agenda: '<rect x="4" y="5.5" width="16" height="14.5" rx="2.5"/><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4M9 14.5l2 2 4-4"/>',
  mas: '<rect x="4" y="4" width="6.5" height="6.5" rx="1.6"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.6"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.6"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.6"/>',
  bell: '<path d="M6.5 16.5V11a5.5 5.5 0 0 1 11 0v5.5l1.5 2H5Z"/><path d="M10 20.5a2.2 2.2 0 0 0 4 0"/>',
  back: '<path d="M14.5 5.5 8 12l6.5 6.5"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  board: '<rect x="3.5" y="4.5" width="5" height="15" rx="1.5"/><rect x="10" y="4.5" width="5" height="10" rx="1.5"/><rect x="16.5" y="4.5" width="4" height="7" rx="1.5"/>',
  list: '<path d="M8 7h12M8 12h12M8 17h12M4 7h.01M4 12h.01M4 17h.01"/>',
  link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
  search: '<circle cx="11" cy="11" r="6"/><path d="m20 20-4.5-4.5"/>',
};
const svg = k => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICO[k]}</svg>`;

function shell() {
  return `<div class="topbar ep-ghost"><button aria-label="Volver" onclick="epBack()"></button></div>
  <div class="ep-app" data-pi="no" data-nolog="Postulaciones">
    <header class="ep-head" id="epHead"></header>
    <div class="ep-body" id="epBody"></div>
    <nav class="ep-tabs" id="epTabs" aria-label="Postulaciones"></nav>
    <div class="ep-sheet" id="epSheet" onclick="if(event.target===this)epClose()"><div class="ep-panel" role="dialog" aria-modal="true"><div class="ep-grab"></div><div id="epSheetBody"></div></div></div>
    <div class="ep-toast" id="epToast" role="status"></div>
  </div>`;
}
function render() {
  const s = $('s-empleo'); if (!s || !S.me) return;
  if (!s.querySelector('.ep-app')) s.innerHTML = shell();
  loadFont();
  if (!gateOn('s-empleo')) { $('epHead').innerHTML = head(); $('epBody').innerHTML = '<p class="ep-empty">Esta sección todavía no está disponible.</p>'; $('epTabs').innerHTML = ''; return; }
  if (tab === 'app' && !appById(cur) && cur !== justMade) tab = 'apps'; // la recién creada puede tardar un instante en llegar del listener
  $('epHead').innerHTML = head();
  const body = $('epBody');
  body.classList.toggle('ep-enter', enter);
  paint('epBody', ({ home: homeHTML, apps: appsHTML, agenda: agendaHTML, mas: masHTML, app: detailHTML, tpl: tplHTML, cv: cvHTML, qs: qsHTML, ofe: ofeHTML, stats: statsHTML, ajustes: ajustesHTML }[tab] || homeHTML)());
  const t0 = PARENT[tab] || tab;
  $('epTabs').innerHTML = [['home', 'Inicio'], ['apps', 'Postulaciones'], null, ['agenda', 'Agenda'], ['mas', 'Más']].map(x => x
    ? `<button class="${t0 === x[0] ? 'on' : ''}" onclick="epTab('${x[0]}')" aria-label="${x[1]}">${svg(x[0])}<span>${x[1]}</span></button>`
    : `<button class="ep-add" onclick="epNew()" aria-label="Nueva postulación">${svg('plus')}</button>`).join('');
  if (enter) { enter = false; setTimeout(() => body.classList.remove('ep-enter'), 600); }
}
function head() {
  const n = gateOn('s-empleo') ? pendings().length : 0, sub = PARENT[tab];
  return `${sub ? `<button class="ep-hbtn" onclick="epBack()" aria-label="Volver">${svg('back')}</button>` : `<button class="ep-hbtn ep-exit" onclick="go('s-more')" aria-label="Salir a Futari">${svg('back')}<span>Futari</span></button>`}
    <div class="ep-htitle"><b>${sub ? esc(TITLES[tab]) : 'Postulaciones'}</b><span>${sub ? esc(TITLES[sub]) : esc(TITLES[tab])}</span></div>
    <button class="ep-hbtn ep-bell${n ? ' has' : ''}" onclick="epTab('agenda')" aria-label="${n ? `${n} ${n === 1 ? 'pendiente' : 'pendientes'}` : 'Sin pendientes'}">${svg('bell')}${n ? `<i>${n > 9 ? '9+' : n}</i>` : ''}</button>`;
}

/* ---------- Piezas ---------- */
const chip = (on, label, fn, cls = '') => `<button class="ep-chip ${on ? 'on' : ''} ${cls}" onclick="${fn}">${label}</button>`;
const stg = id => { const s = stageOf(id); return `<span class="ep-stg" style="--c:${COLS[s.c] || COLS.slate}">${esc(s.n)}</span>`; };
const HUES = ['#E8590C', '#2563EB', '#7C3AED', '#0D9488', '#DB2777', '#CA8A04', '#4F46E5', '#059669'];
const avatar = name => { let h = 0; for (const ch of norm(name)) h = (h * 31 + ch.charCodeAt(0)) | 0; const n = String(name || '?').trim();
  return `<span class="ep-av" style="--c:${HUES[Math.abs(h) % HUES.length]}">${esc((n.match(/\p{L}|\d/u)?.[0] || '?').toUpperCase())}</span>`; };
const stars = n => n ? `<span class="ep-stars" aria-label="Interés ${n} de 3">${'★'.repeat(n)}<s>${'★'.repeat(3 - n)}</s></span>` : '';
const sec = (title, extra = '') => `<div class="ep-sec"><b>${title}</b>${extra}</div>`;
const field = (label, inner) => `<label class="ep-f"><span>${label}</span>${inner}</label>`;
const inp = (id, v, ph = '', more = '', cls = '') => `<input class="ep-in ${cls}" id="${id}" value="${esc(v ?? '')}" placeholder="${esc(ph)}" ${more}>`;
const area = (id, v, ph = '', rows = 4) => `<textarea class="ep-in ep-ta" id="${id}" rows="${rows}" placeholder="${esc(ph)}">${esc(v ?? '')}</textarea>`;
const mono = v => `<span class="ep-mono">${v}</span>`;
const linkOf = u => { const s = String(u || '').trim(); if (!s) return ''; return /^https?:\/\//i.test(s) ? s : 'https://' + s; };

function appRow(a) {
  const lm = lastMove(a), nx = a.next && isDay(a.next.d) && isOpen(a) ? ` · ➡️ ${esc(a.next.t || 'Próximo paso')} ${esc(dShort(a.next.d))}` : '';
  return `<li class="ep-arow" onclick="epOpen('${a.id}')">${avatar(a.co)}<div class="ep-amain"><b>${esc(a.co)}</b><span>${esc(a.role)}</span><small>${stg(a.stage)}${stars(a.stars)}<em>${esc(ago(lm))}${nx}</em></small></div></li>`;
}

/* ---------- Inicio ---------- */
function homeHTML() {
  const A = apps();
  if (!A.length) return welcomeHTML();
  const c = cfg(), tk = todayKey(), wk = weekStart(tk), act = A.filter(a => stageOf(a.stage).k === 'act');
  const week = A.filter(a => isDay(a.sent) && a.sent >= wk).length;
  const ints = A.flatMap(a => (a.ints || []).filter(i => isDay(i.d) && i.d >= tk).map(i => ({ ...i, a }))).sort((x, y) => (x.d + (x.h || '')) < (y.d + (y.h || '')) ? -1 : 1);
  const P = pendings(), recent = [...A].sort((x, y) => (y.upd || y.at || 0) - (x.upd || x.at || 0)).slice(0, 4);
  // Embudo: cuántas hay en cada etapa en proceso
  const actSt = stages().filter(s => s.k === 'act' || s.k === 'pre'), tot = A.filter(isOpen).length || 1;
  const funnel = actSt.map(s => ({ s, n: A.filter(a => a.stage === s.id).length })).filter(x => x.n);
  return `<section class="ep-kpis">
      <button class="ep-kpi" onclick="epList('act')"><span>Activas</span>${mono(act.length)}</button>
      <button class="ep-kpi" onclick="epTab('agenda')"><span>Entrevistas</span>${mono(ints.length)}</button>
      <button class="ep-kpi${c.goal && week >= c.goal ? ' ok' : ''}" onclick="epTab('stats')"><span>Esta semana</span>${mono(c.goal ? `${week}<small>/${c.goal}</small>` : week)}</button>
    </section>
    ${P.length ? `${sec(`Pendientes <i class="ep-count">${P.length}</i>`, `<button class="ep-link" onclick="epTab('agenda')">Ver todo</button>`)}
      <ul class="ep-card ep-list">${P.slice(0, 3).map(remRow).join('')}</ul>`
      : `<section class="ep-card ep-calm"><span>✓</span><p>Nada pendiente por hoy. ${c.goal && week < c.goal ? `Llevas ${week} de ${c.goal} esta semana.` : 'Vas al día.'}</p></section>`}
    ${ints.length ? `${sec('Próximas entrevistas')}<ul class="ep-card ep-list">${ints.slice(0, 3).map(i => intRow(i.a, i)).join('')}</ul>` : ''}
    ${funnel.length ? `${sec('Cómo van', `<button class="ep-link" onclick="epTab('apps');epView('board')">Tablero</button>`)}
      <section class="ep-card"><div class="ep-stack">${funnel.map(x => `<i style="flex:${x.n};--c:${COLS[x.s.c] || COLS.slate}" title="${esc(x.s.n)}"></i>`).join('')}</div>
      <div class="ep-legend">${funnel.map(x => `<button onclick="epList('st:${x.s.id}')"><i style="--c:${COLS[x.s.c] || COLS.slate}"></i>${esc(x.s.n)} ${mono(x.n)}</button>`).join('')}</div>
      <p class="ep-note">${tot} en proceso en total.</p></section>` : ''}
    ${sec('Tu ritmo', `<button class="ep-link" onclick="epTab('stats')">Estadísticas</button>`)}
    <section class="ep-card">${weeksChart(8)}</section>
    ${sec('Lo último que se movió')}
    <ul class="ep-card ep-list">${recent.map(appRow).join('')}</ul>`;
}
function welcomeHTML() {
  const seeded = tpls().length || qs().length;
  return `<section class="ep-card ep-hello">
      <span class="ep-tag">Tu búsqueda de trabajo</span>
      <h2>Lleva el control de a dónde mandaste tu CV y cómo va cada proceso.</h2>
      <ul class="ep-bul"><li>Cada postulación con su etapa, su historial y sus entrevistas.</li><li>Plantillas de correo que se llenan solas con la empresa y el puesto.</li>
      <li>Recordatorios que se quedan aquí hasta que los marques: seguimientos, entrevistas, tu ritmo y tu meta de la semana.</li><li>Tus CV guardados para mandarlos desde el teléfono.</li></ul>
      <button class="ep-btn" onclick="epNew()">Agregar la primera postulación</button>
      ${seeded ? '' : '<button class="ep-btn ghost" onclick="epSeed()">Poner plantillas y preguntas de ejemplo</button>'}
    </section>
    <section class="ep-card ep-priv"><b>🔒 Solo tú</b><p>Se guarda en tu espacio privado: ${esc(nameOf(partnerUid()) || 'tu pareja')} no lo ve y no sale en ninguna otra parte de Futari.</p></section>`;
}
function weeksChart(n) {
  const c = cfg(), tk = todayKey(), w0 = weekStart(tk), A = apps(), weeks = [];
  for (let i = n - 1; i >= 0; i--) { const s = addDays(w0, -7 * i), e = addDays(s, 6); weeks.push({ s, n: A.filter(a => isDay(a.sent) && a.sent >= s && a.sent <= e).length }); }
  const max = Math.max(c.goal || 0, ...weeks.map(w => w.n), 1);
  return `<div class="ep-weeks${c.goal ? ' goal' : ''}" style="--goal:${c.goal ? (c.goal / max).toFixed(3) : 0}">${weeks.map((w, i) => `<div class="ep-wk${i === weeks.length - 1 ? ' now' : ''}${c.goal && w.n >= c.goal ? ' ok' : ''}"><i style="height:${(w.n / max * 100).toFixed(1)}%"><span>${w.n || ''}</span></i><small>${esc(dShort(w.s))}</small></div>`).join('')}</div>
    <p class="ep-note">${c.goal ? `La línea es tu meta: ${c.goal} por semana.` : 'Postulaciones enviadas por semana.'}</p>`;
}
function intRow(a, i) {
  const n = daysTo(i.d);
  return `<li class="ep-irow" onclick="epInt('${a.id}','${i.id}')"><div class="ep-date"><b>${+i.d.slice(8)}</b><span>${MONTHS[+i.d.slice(5, 7) - 1].slice(0, 3)}</span></div>
    <div class="ep-amain"><b>${esc(a.co)}</b><span>${esc(i.kind || 'Entrevista')}${i.with ? ' · ' + esc(i.with) : ''}</span><small><em>${esc(when(n))}${i.h ? ' · ' + esc(i.h) : ''}</em></small></div></li>`;
}

/* ---------- Postulaciones (lista y tablero) ---------- */
function filtered() {
  const q = norm(listQ);
  let A = apps();
  if (listF === 'act') A = A.filter(a => stageOf(a.stage).k === 'act');
  else if (listF === 'pre') A = A.filter(a => stageOf(a.stage).k === 'pre');
  else if (listF === 'end') A = A.filter(a => ['end', 'win'].includes(stageOf(a.stage).k));
  else if (listF.startsWith('st:')) A = A.filter(a => a.stage === listF.slice(3));
  if (q) A = A.filter(a => norm(`${a.co} ${a.role} ${a.src} ${a.place} ${a.cn}`).includes(q));
  return A.sort((x, y) => lastMove(y) < lastMove(x) ? -1 : lastMove(y) > lastMove(x) ? 1 : (y.upd || 0) - (x.upd || 0));
}
function appsHTML() {
  const A = apps();
  if (!A.length) return welcomeHTML();
  const cnt = k => A.filter(a => k === 'all' || (k === 'end' ? ['end', 'win'].includes(stageOf(a.stage).k) : stageOf(a.stage).k === k)).length;
  const F = [['act', 'En proceso'], ['pre', 'Por postular'], ['end', 'Cerradas'], ['all', 'Todas']];
  const stF = listF.startsWith('st:') ? stageOf(listF.slice(3)) : null;
  const top = `<div class="ep-tools"><div class="ep-search">${svg('search')}<input id="epQ" placeholder="Buscar empresa, puesto…" value="${esc(listQ)}" oninput="epQuery(this.value)" autocomplete="off"></div>
      <div class="ep-seg sm"><button class="${listV === 'list' ? 'on' : ''}" onclick="epView('list')" aria-label="Lista">${svg('list')}</button><button class="${listV === 'board' ? 'on' : ''}" onclick="epView('board')" aria-label="Tablero">${svg('board')}</button></div></div>`;
  if (listV === 'board') return top + boardHTML();
  const L = filtered();
  return `${top}<div class="ep-chips">${stF ? chip(true, `${esc(stF.n)} ✕`, `epList('act')`) : ''}${F.map(([k, n]) => chip(listF === k, `${n} ${mono(cnt(k))}`, `epList('${k}')`)).join('')}</div>
    ${L.length ? `<ul class="ep-card ep-list">${L.map(appRow).join('')}</ul>` : `<p class="ep-empty">${listQ ? 'Nada con esa búsqueda.' : 'No hay postulaciones aquí.'}</p>`}`;
}
function boardHTML() {
  const q = norm(listQ), A = apps().filter(a => !q || norm(`${a.co} ${a.role}`).includes(q));
  const cols = stages().filter(s => s.k === 'pre' || s.k === 'act');
  const closed = A.filter(a => ['end', 'win'].includes(stageOf(a.stage).k)).length;
  return `<div class="ep-board">${cols.map(s => { const L = A.filter(a => a.stage === s.id).sort((x, y) => lastMove(y) < lastMove(x) ? -1 : 1);
      return `<section class="ep-col" style="--c:${COLS[s.c] || COLS.slate}"><header><i></i><b>${esc(s.n)}</b>${mono(L.length)}</header>
        ${L.map(a => `<button class="ep-bcard" onclick="epOpen('${a.id}')"><b>${esc(a.co)}</b><span>${esc(a.role)}</span><small>${stars(a.stars)}<em>${esc(ago(lastMove(a)))}</em></small></button>`).join('') || '<p class="ep-note">Vacía</p>'}</section>`; }).join('')}</div>
    <p class="ep-note center">Desliza para ver todas las etapas. ${closed ? `${closed} cerradas en la lista («Cerradas»).` : ''} Para mover una, ábrela y toca su etapa.</p>`;
}

/* ---------- Detalle de una postulación ---------- */
function detailHTML() {
  const a = appById(cur); if (!a) return cur === justMade ? '' : '<p class="ep-empty">Esa postulación ya no está.</p>';
  const tk = todayKey(), v = a.cv ? cvById(a.cv) : null, sg = stageOf(a.stage);
  prefetchCvs([v]);
  const ints = [...(a.ints || [])].sort((x, y) => (x.d + (x.h || '')) < (y.d + (y.h || '')) ? -1 : 1);
  const log = [...(a.log || [])].sort((x, y) => (y.d || '') < (x.d || '') ? -1 : (y.d || '') > (x.d || '') ? 1 : (y.at || 0) - (x.at || 0));
  const showOffer = a.offer || ['ofe', 'ace'].includes(a.stage);
  const data = [['Fuente', esc(a.src)], ['Modalidad', esc(a.mode)], ['Lugar', esc(a.place)], ['Salario', esc(a.sal)],
    ['Enviada', a.sent ? `${esc(dLong(a.sent))} <em>(${esc(ago(a.sent))})</em>` : ''],
    ['CV', a.cv ? (v ? `<button class="ep-link" onclick="epCvOpen('${v.id}')">📄 ${esc(v.n)}</button>` : '<em>CV borrado</em>') : ''],
    ['Contacto', esc(a.cn)], ['Correo', a.cm ? `<a class="ep-link" href="mailto:${esc(a.cm)}">${esc(a.cm)}</a>` : ''], ['Teléfono', a.ct ? `<a class="ep-link" href="tel:${esc(a.ct.replace(/[^\d+]/g, ''))}">${esc(a.ct)}</a>` : '']].filter(x => x[1]);
  return `<section class="ep-card ep-dhead">
      <div class="ep-row start">${avatar(a.co)}<div class="ep-amain"><h2>${esc(a.co)}</h2><span>${esc(a.role)}</span></div></div>
      <div class="ep-row"><button class="ep-stgbtn" onclick="epStage('${a.id}')" style="--c:${COLS[sg.c] || COLS.slate}"><i></i>${esc(sg.n)}<span>Cambiar</span></button>
        <div class="ep-starpick">${[1, 2, 3].map(n => `<button class="${(a.stars || 0) >= n ? 'on' : ''}" onclick="epStar('${a.id}',${n})" aria-label="Interés ${n}">★</button>`).join('')}</div></div>
      ${a.link ? `<a class="ep-link" href="${esc(linkOf(a.link))}" target="_blank" rel="noopener">${svg('link')} Ver la oferta</a>` : ''}
    </section>
    <div class="ep-acts">
      <button onclick="epMail('${a.id}')"><span>✉️</span>Correo</button>
      <button onclick="epInt('${a.id}')"><span>📅</span>Entrevista</button>
      <button onclick="epNext('${a.id}')"><span>➡️</span>Próximo paso</button>
      <button onclick="epNote('${a.id}')"><span>📝</span>Nota</button>
    </div>
    ${a.next && isOpen(a) ? `<section class="ep-card ep-next"><div class="ep-row"><div><span class="ep-tag">Próximo paso</span><b>${esc(a.next.t || 'Próximo paso')}</b>${isDay(a.next.d) ? `<small class="${a.next.d < tk ? 'neg' : ''}">${esc(dWeek(a.next.d))} · ${esc(when(daysTo(a.next.d)))}</small>` : ''}</div>
      <div class="ep-row"><button class="ep-mini" onclick="epNext('${a.id}')">Editar</button><button class="ep-mini dark" onclick="epNextDone('${a.id}')">Hecho</button></div></div></section>` : ''}
    ${ints.length ? `${sec('Entrevistas', `<button class="ep-link" onclick="epInt('${a.id}')">+ Agregar</button>`)}<ul class="ep-card ep-list">${ints.map(i => `<li class="ep-irow" onclick="epInt('${a.id}','${i.id}')"><div class="ep-date${i.d < tk ? ' past' : ''}"><b>${isDay(i.d) ? +i.d.slice(8) : '?'}</b><span>${isDay(i.d) ? MONTHS[+i.d.slice(5, 7) - 1].slice(0, 3) : ''}</span></div>
      <div class="ep-amain"><b>${esc(i.kind || 'Entrevista')}${i.h ? ' · ' + esc(i.h) : ''}</b><span>${esc(i.with || '')}</span>${i.how ? `<small>${['', '😟 No muy bien', '😐 Más o menos', '😀 Bien'][i.how]}</small>` : i.d < tk ? '<small><em>¿Cómo te fue? Tócala para anotarlo</em></small>' : ''}</div></li>`).join('')}</ul>` : ''}
    ${showOffer ? `${sec('La oferta', `<button class="ep-link" onclick="epOffer('${a.id}')">${a.offer ? 'Editar' : 'Anotar'}</button>`)}
      <section class="ep-card ep-kv">${a.offer ? [['Salario', a.offer.sal], ['Modalidad', a.offer.mode], ['Beneficios', a.offer.ben], ['Inicio', a.offer.start ? dLong(a.offer.start) : ''], ['Responder antes del', a.offer.limit ? dLong(a.offer.limit) : ''], ['Notas', a.offer.notes]].filter(x => x[1]).map(([k, x]) => `<div><span>${k}</span><p>${esc(x)}</p></div>`).join('')
        : '<p class="ep-note">Anota el salario, los beneficios y hasta cuándo puedes responder, para compararla con otras.</p>'}</section>` : ''}
    ${sec('Datos', `<button class="ep-link" onclick="epEdit('${a.id}')">Editar</button>`)}
    <section class="ep-card ep-kv">${data.length ? data.map(([k, x]) => `<div><span>${k}</span><p>${x}</p></div>`).join('') : '<p class="ep-note">Sin más datos. Toca Editar para agregarlos.</p>'}
      ${a.notes ? `<div><span>Notas</span><p class="ep-pre">${esc(a.notes)}</p></div>` : ''}</section>
    ${sec('Historial')}
    <section class="ep-card"><ol class="ep-tl">${log.map(l => `<li class="${l.s ? 'st' : l.k || 'note'}"${l.s ? ` style="--c:${COLS[stageOf(l.s).c] || COLS.slate}"` : ''}><i></i><div><b>${l.s ? esc(stageOf(l.s).n) : l.k === 'mail' ? `✉️ ${esc(l.t || 'Correo')}` : l.k === 'int' ? `📅 ${esc(l.t || 'Entrevista')}` : esc(l.t || '')}</b>${l.s && l.t ? `<p>${esc(l.t)}</p>` : ''}<small>${esc(dLong(l.d))}</small></div>
      ${!l.s && l.k !== 'int' ? `<button class="ep-x" onclick="epLogDel('${a.id}',${Number(l.at) || 0})" aria-label="Borrar">✕</button>` : ''}</li>`).join('') || '<li><div><small>Sin movimientos</small></div></li>'}</ol></section>
    <button class="ep-btn danger" onclick="epDel('${a.id}')">Borrar postulación</button>`;
}

/* ---------- Agenda (la campana) ---------- */
function remRow(x) {
  const n = daysTo(x.d);
  return `<li class="ep-rem"><span class="ep-remi">${x.e}</span><div class="ep-amain"><b>${x.t()}</b><span>${x.s}</span>${n < 0 && x.k !== 'gap' && x.k !== 'goal' ? `<small><em>desde ${esc(dShort(x.d))}</em></small>` : ''}
    <div class="ep-remb">${(x.act || []).map(([l, f]) => `<button class="ep-mini dark" onclick="${f}">${esc(l)}</button>`).join('')}<button class="ep-mini" onclick="epRemDone('${x.key}')">Listo</button><button class="ep-mini" onclick="epSnooze('${x.key}')">Después</button></div></div></li>`;
}
function agendaHTML() {
  const P = pendings(), tk = todayKey(), end = addDays(tk, 30);
  const up = [];
  for (const a of apps()) {
    for (const i of a.ints || []) if (isDay(i.d) && i.d > addDays(tk, 1) && i.d <= end) up.push({ d: i.d, e: '📅', t: `${i.kind || 'Entrevista'}${i.h ? ' · ' + i.h : ''}`, s: a.co, fn: `epInt('${a.id}','${i.id}')` });
    if (a.next && isDay(a.next.d) && isOpen(a) && a.next.d > addDays(tk, 1) && a.next.d <= end) up.push({ d: a.next.d, e: '➡️', t: a.next.t || 'Próximo paso', s: a.co, fn: `epOpen('${a.id}')` });
  }
  for (const r of rems()) if (!r.done && isDay(r.d) && r.d > tk && r.d <= end) { const a = r.app ? appById(r.app) : null; up.push({ d: r.d, e: '🔔', t: r.t, s: a ? a.co : 'Recordatorio tuyo', fn: `epRem('${r.id}')` }); }
  up.sort((x, y) => x.d < y.d ? -1 : 1);
  const doneR = rems().filter(r => r.done).sort((x, y) => (y.doneAt || 0) - (x.doneAt || 0)).slice(0, 5);
  return `${sec(`Pendientes ${P.length ? `<i class="ep-count">${P.length}</i>` : ''}`, `<button class="ep-link" onclick="epRem()">+ Recordatorio</button>`)}
    ${P.length ? `<ul class="ep-card ep-list">${P.map(remRow).join('')}</ul>` : '<section class="ep-card ep-calm"><span>✓</span><p>Nada pendiente. Cuando toque escribir un seguimiento, prepararte para una entrevista o mandar otra postulación, sale aquí y se queda hasta que lo marques.</p></section>'}
    ${sec('Lo que viene (30 días)')}
    ${up.length ? `<ul class="ep-card ep-list">${up.map(u => `<li class="ep-irow" onclick="${u.fn}"><div class="ep-date"><b>${+u.d.slice(8)}</b><span>${MONTHS[+u.d.slice(5, 7) - 1].slice(0, 3)}</span></div><div class="ep-amain"><b>${u.e} ${esc(u.t)}</b><span>${esc(u.s)}</span><small><em>${esc(dWeek(u.d))} · ${esc(when(daysTo(u.d)))}</em></small></div></li>`).join('')}</ul>` : '<p class="ep-empty sm">Nada agendado todavía.</p>'}
    ${doneR.length ? `${sec('Tus recordatorios hechos')}<ul class="ep-card ep-list">${doneR.map(r => `<li class="ep-irow done" onclick="epRem('${r.id}')"><span class="ep-remi">✓</span><div class="ep-amain"><b>${esc(r.t)}</b><span>${esc(dLong(r.d))}</span></div></li>`).join('')}</ul>` : ''}
    <p class="ep-note center">Los avisos al teléfono llegan a las 9:00. Si borras la notificación, el pendiente sigue aquí.</p>`;
}

/* ---------- Más ---------- */
function masHTML() {
  const offers = apps().filter(a => a.offer || ['ofe', 'ace'].includes(a.stage)).length;
  const T = [['tpl', '✉️', 'Plantillas de correo', `${tpls().length} ${tpls().length === 1 ? 'plantilla' : 'plantillas'}`], ['cv', '📄', 'Tus CV', `${cvs().length} ${cvs().length === 1 ? 'versión' : 'versiones'}`],
    ['qs', '💬', 'Preguntas de entrevista', `${qs().length} en tu banco`], ['ofe', '⚖️', 'Comparar ofertas', offers ? `${offers} ${offers === 1 ? 'oferta' : 'ofertas'}` : 'Todavía ninguna'],
    ['stats', '📊', 'Estadísticas', 'Qué te funciona mejor'], ['ajustes', '⚙️', 'Ajustes', 'Recordatorios, etapas y tus datos']];
  return `<div class="ep-tiles">${T.map(([k, e, n, s]) => `<button class="ep-tile" onclick="epTab('${k}')"><span>${e}</span><b>${n}</b><small>${esc(s)}</small></button>`).join('')}</div>
    <section class="ep-card"><div class="ep-row"><div><b>Exportar a CSV</b><p class="ep-note">Todas tus postulaciones en una hoja de cálculo.</p></div><button class="ep-mini dark" onclick="epCsv()">Exportar</button></div></section>
    <button class="ep-btn ghost" onclick="go('s-more')">‹ Volver a Futari</button>`;
}

/* ---------- Plantillas de correo ---------- */
const TPL0 = [
  { n: 'Postular', e: '📨', kind: 'postular', subj: 'Postulación: {puesto}', body: 'Estimado/a {contacto}:\n\nLe escribo para postularme al puesto de {puesto} en {empresa}. Adjunto mi currículum.\n\nMe interesa mucho la posición y creo que mi experiencia puede aportar al equipo. Quedo atento/a a cualquier consulta y con gusto puedo conversar cuando les quede bien.\n\nSaludos cordiales,\n{firma}' },
  { n: 'Seguimiento', e: '🔁', kind: 'seguimiento', subj: 'Seguimiento: postulación a {puesto}', body: 'Estimado/a {contacto}:\n\nEl {fecha} envié mi postulación para el puesto de {puesto} en {empresa}. Quería saber si hay novedades sobre el proceso y reiterar mi interés en la posición.\n\nQuedo atento/a. Muchas gracias por su tiempo.\n\nSaludos cordiales,\n{firma}' },
  { n: 'Gracias por la entrevista', e: '🙏', kind: 'gracias', subj: 'Gracias por la entrevista: {puesto}', body: 'Estimado/a {contacto}:\n\nMuchas gracias por el espacio de hoy para conversar sobre el puesto de {puesto}. Me gustó mucho conocer más del equipo y de los retos de {empresa}, y me reafirmó el interés en la posición.\n\nSi necesitan algo más de mi parte, con gusto se lo envío.\n\nSaludos cordiales,\n{firma}' },
  { n: 'Responder la oferta', e: '🤝', kind: 'oferta', subj: 'Respuesta a la oferta: {puesto}', body: 'Estimado/a {contacto}:\n\nMuchas gracias por la oferta para el puesto de {puesto} en {empresa}. \n\n[Escribe aquí si la aceptas, si quieres conversar algún punto o si la declinas]\n\nSaludos cordiales,\n{firma}' },
];
const PH = [['{empresa}', 'Empresa'], ['{puesto}', 'Puesto'], ['{contacto}', 'Contacto'], ['{fecha}', 'Fecha de envío'], ['{nombre}', 'Tu nombre'], ['{firma}', 'Tu firma']];
function tplHTML() {
  const T = tpls().sort((x, y) => (x.at || 0) - (y.at || 0));
  return `${sec('Tus plantillas', `<button class="ep-link" onclick="epTpl()">+ Nueva</button>`)}
    ${T.length ? `<ul class="ep-card ep-list">${T.map(t => `<li class="ep-irow" onclick="epTpl('${t.id}')"><span class="ep-remi">${esc(t.e || '✉️')}</span><div class="ep-amain"><b>${esc(t.n)}</b><span>${esc(t.subj || '')}</span><small><em>${esc((KINDS.find(k => k[0] === t.kind) || KINDS[4])[2])}</em></small></div></li>`).join('')}</ul>`
      : `<section class="ep-card"><p class="ep-note">Todavía no tienes plantillas.</p><button class="ep-btn ghost" onclick="epSeedTpl()">Poner las 4 de ejemplo</button></section>`}
    <section class="ep-card"><b>Cómo funcionan</b><p class="ep-note">Escribe el correo una vez con comodines y, desde cada postulación, toca <b>✉️ Correo</b>: se llena solo. Comodines: ${PH.map(p => `<code>${p[0]}</code>`).join(' ')}. <code>{firma}</code> usa tu nombre, teléfono y enlace de Ajustes.</p></section>`;
}
function fillTpl(txt, a) {
  const c = cfg(), me = c.me || {};
  const firma = [me.name, me.tel, me.web].filter(Boolean).join('\n');
  const map = { '{empresa}': a?.co || '', '{puesto}': a?.role || '', '{contacto}': a?.cn || 'equipo de selección', '{fecha}': a?.sent ? dLong(a.sent) : dLong(todayKey()), '{nombre}': me.name || '', '{firma}': firma || me.name || '', '{fuente}': a?.src || '' };
  return String(txt || '').replace(/\{(empresa|puesto|contacto|fecha|nombre|firma|fuente)\}/g, m => map[m]);
}

/* ---------- Tus CV ---------- */
const MAXF = 4 * 1024 * 1024, CH = 900000;
const kb = n => n >= 1048576 ? `${(n / 1048576).toFixed(1).replace('.', ',')} MB` : `${Math.max(1, Math.round(n / 1024))} KB`;
function cvHTML() {
  const all = cvsSorted(), A = apps(), m = mainCv();
  // Filtro por idioma (1.72.0): solo si hay CV en más de un idioma
  const langs = LANGS.filter(l => all.some(v => (v.lang || 'Español') === l));
  if (cvF !== 'all' && !langs.includes(cvF)) cvF = 'all';
  const V = cvF === 'all' ? all : all.filter(v => (v.lang || 'Español') === cvF);
  prefetchCvs(all);
  return `${sec('Tus versiones', `<button class="ep-link" onclick="epCv()">+ Agregar</button>`)}
    ${langs.length > 1 ? `<div class="ep-chips">${chip(cvF === 'all', `Todos ${mono(all.length)}`, `epCvF('all')`)}${langs.map(l => chip(cvF === l, `${esc(l)} ${mono(all.filter(v => (v.lang || 'Español') === l).length)}`, `epCvF('${l}')`)).join('')}</div>` : ''}
    ${V.length ? V.map(v => { const used = A.filter(a => a.cv === v.id), resp = used.filter(responded).length, isMain = v.id === m;
      return `<section class="ep-card ep-cv${isMain ? ' main' : ''}">${isMain ? '<span class="ep-main">★ Principal</span>' : ''}<div class="ep-row start"><span class="ep-file">${v.file ? esc((v.file.name.split('.').pop() || 'pdf').slice(0, 4).toUpperCase()) : '🔗'}</span>
        <div class="ep-amain"><b>${esc(v.n)}</b><span>${esc([v.lang, v.file ? `${v.file.name} · ${kb(v.file.size)}` : 'Solo enlace'].filter(Boolean).join(' · '))}</span>${v.note ? `<small>${esc(v.note)}</small>` : ''}</div></div>
        <p class="ep-note">${used.length ? `La mandaste a ${used.length} ${used.length === 1 ? 'empresa' : 'empresas'} · te respondieron ${resp}` : 'Todavía no la mandas a ninguna.'}</p>
        <div class="ep-row gap">${v.file ? `<button class="ep-mini dark" onclick="epCvOpen('${v.id}')">Abrir</button><button class="ep-mini" onclick="epCvShare('${v.id}')">Compartir</button>` : ''}${v.link ? `<a class="ep-mini" href="${esc(linkOf(v.link))}" target="_blank" rel="noopener">Enlace</a>` : ''}<button class="ep-mini" onclick="epCv('${v.id}')">Editar</button>${isMain || all.length < 2 ? '' : `<button class="ep-mini" onclick="epCvMain('${v.id}')">☆ Hacer principal</button>`}</div></section>`; }).join('')
      : `<section class="ep-card"><p class="ep-note">Guarda aquí tu CV (PDF o Word, hasta 4 MB) y sus versiones (en inglés, para backend…). Desde el teléfono lo puedes compartir directo al correo o a WhatsApp, y en cada postulación anotas cuál mandaste para saber cuál te funciona mejor.</p><button class="ep-btn" onclick="epCv()">Agregar mi CV</button></section>`}
    <p class="ep-note center">Los archivos se guardan en tu espacio privado. No entran en el respaldo que bajas en Ajustes de Futari: guarda también tu original.</p>`;
}
const fileB64 = f => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).replace(/^data:[^,]*,/, '')); r.onerror = () => rej(r.error); r.readAsDataURL(f); });
/* Archivos de los CV (1.73.0, arreglo «se queda en Abriendo…» del iPhone):
   - Se bajan ANTES del toque (al pintar Tus CV o la hoja de correo) y quedan en memoria: así abrir y compartir pasan dentro
     del mismo toque. Si se bajaban después, el iPhone ya no dejaba abrir ni compartir (se pierde el permiso del toque).
   - Cada pedazo se lee primero de la caché del teléfono y, si no está, del servidor con un tiempo máximo: al volver de
     ver un PDF la conexión de Firebase puede quedar dormida y la lectura esperaba para siempre.
   - Si todavía no estaba listo, se baja y sale un mensaje con el botón para abrir o compartir (un toque nuevo). */
const blobs = new Map(), loading = new Map();
const blobKey = v => `${v.id}:${v.file?.at}`;
const cvReady = v => blobs.get(blobKey(v)) || null;
const withTimeout = (p, ms) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error('tardó')), ms))]);
// at = cuándo se subió el archivo (v.file.at). Al reemplazar un CV los pedazos se llaman igual (<id>-0, <id>-1…), así que la
// copia del teléfono puede ser del archivo viejo: solo sirve si su «at» coincide; si no, se pide al servidor (1.74.0).
async function readPart(id, at) {
  const r = privRef('empleocv', id);
  try { const c = await getDocFromCache(r); if (c.exists() && (!at || c.data()?.at === at)) return c; } catch {}
  const s = await withTimeout(getDoc(r), 15000);
  if (at && s.data()?.at !== at) throw new Error('archivo viejo'); // sin internet solo hay la copia vieja: mejor avisar que abrir otra
  return s;
}
function cvBlob(v) {
  const k = blobKey(v); if (blobs.has(k)) return Promise.resolve(blobs.get(k));
  if (loading.has(k)) return loading.get(k);
  const p = (async () => {
    const parts = await Promise.all(Array.from({ length: v.file.parts || 1 }, (_, i) => readPart(`${v.id}-${i}`, v.file.at)));
    const s = parts.map(x => x.data()?.d || '').join(''); if (!s) throw new Error('vacío');
    const bin = atob(s), u8 = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
    const b = new Blob([u8], { type: v.file.type || 'application/pdf' }); blobs.set(k, b); return b;
  })().finally(() => loading.delete(k));
  loading.set(k, p); return p;
}
// Baja en segundo plano los CV que se pueden abrir desde la pantalla actual
function prefetchCvs(list) { setTimeout(() => { for (const v of list) if (v?.file && !cvReady(v)) cvBlob(v).catch(() => {}); }, 300); }
const cvFile = (v, b) => new File([b], v.file.name, { type: v.file.type || 'application/pdf' });
function openBlob(v, b) {
  const url = URL.createObjectURL(b), x = document.createElement('a');
  x.href = url; x.download = v.file.name; document.body.appendChild(x); x.click(); x.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
const cvErr = () => epToast(navigator.onLine ? 'No se pudo bajar el archivo. Prueba de nuevo.' : 'Para abrirlo la primera vez necesitas internet');
// Prepara el archivo y deja el botón listo en el mensaje (para que el toque de abrir o compartir sea nuevo)
async function prepare(v, label, fn) {
  epToast('Preparando el archivo…', null, null, true);
  try { await cvBlob(v); epToast('Tu CV está listo', fn, label); }
  catch (e) { console.error(e); cvErr(); }
}
function epCvOpen(id) {
  const v = cvById(id); if (!v?.file) return epToast('Ese CV no tiene archivo');
  const b = cvReady(v); if (!b) return prepare(v, 'Abrir', () => epCvOpen(id));
  try { openBlob(v, b); } catch (e) { console.error(e); epToast('No se pudo abrir el archivo'); }
}
let sharing = false;
function epCvShare(id) {
  const v = cvById(id); if (!v?.file) return;
  const b = cvReady(v); if (!b) return prepare(v, 'Compartir', () => epCvShare(id));
  const f = cvFile(v, b);
  if (!navigator.canShare?.({ files: [f] })) return openBlob(v, b);
  if (sharing && Date.now() - sharing < 30000) return epToast('Termina primero de compartir el anterior');
  sharing = Date.now();
  navigator.share({ files: [f], title: v.file.name })
    .catch(e => { if (e?.name !== 'AbortError') { console.error(e); epToast(e?.name === 'NotAllowedError' ? 'Toca Compartir otra vez' : 'No se pudo compartir'); } })
    .finally(() => { sharing = false; });
}

/* ---------- Preguntas de entrevista ---------- */
const Q0 = [['yo', 'Háblame de ti.'], ['yo', '¿Por qué quieres trabajar aquí?'], ['yo', '¿Por qué estás buscando cambiar de trabajo?'], ['yo', '¿Cuáles son tus fortalezas y en qué estás mejorando?'],
  ['yo', '¿Dónde te ves en unos años?'], ['yo', '¿Cuál es tu expectativa salarial?'], ['sit', 'Cuéntame de un problema difícil que resolviste.'], ['sit', 'Cuéntame de un conflicto con un compañero y cómo lo manejaste.'],
  ['sit', 'Un proyecto del que estés orgulloso/a y cuál fue tu parte.'], ['tec', '¿Qué tecnologías dominas y cuál te gustaría aprender?'], ['ellos', '¿Cómo es un día normal en este puesto?'],
  ['ellos', '¿Cómo es el equipo y cómo trabajan?'], ['ellos', '¿Cuáles son los siguientes pasos del proceso?'], ['ellos', '¿Cómo se mide el éxito en este puesto los primeros meses?']];
function qsHTML() {
  const q0 = norm(listQ);
  const Q = qs().filter(q => (qF === 'all' || q.tag === qF) && (!q0 || norm(`${q.q} ${q.a}`).includes(q0))).sort((x, y) => (x.at || 0) - (y.at || 0));
  return `<div class="ep-tools"><div class="ep-search">${svg('search')}<input id="epQq" placeholder="Buscar en tus preguntas" value="${esc(listQ)}" oninput="epQuery(this.value)" autocomplete="off"></div>
      <button class="ep-mini dark" onclick="epPractice()" ${qs().length ? '' : 'disabled'}>🎲 Repasar</button></div>
    <div class="ep-chips">${chip(qF === 'all', 'Todas', `epQF('all')`)}${QTAGS.map(([k, n]) => chip(qF === k, n, `epQF('${k}')`)).join('')}</div>
    ${sec('Tu banco', `<button class="ep-link" onclick="epQ()">+ Pregunta</button>`)}
    ${Q.length ? `<ul class="ep-card ep-list">${Q.map(q => `<li class="ep-qrow" onclick="epQ('${q.id}')"><b>${esc(q.q)}</b>${q.a ? `<p>${esc(q.a)}</p>` : '<p><em>Sin tu respuesta todavía</em></p>'}<small>${esc((QTAGS.find(t => t[0] === q.tag) || ['', ''])[1])}</small></li>`).join('')}</ul>`
      : qs().length ? '<p class="ep-empty sm">Nada con ese filtro.</p>' : `<section class="ep-card"><p class="ep-note">Anota las preguntas que te hacen y tu mejor respuesta, y repásalas antes de cada entrevista.</p><button class="ep-btn ghost" onclick="epSeedQs()">Poner ${Q0.length} preguntas comunes</button></section>`}`;
}

/* ---------- Comparar ofertas ---------- */
function ofeHTML() {
  const O = apps().filter(a => a.offer || ['ofe', 'ace'].includes(a.stage)).sort((x, y) => (y.stars || 0) - (x.stars || 0));
  if (!O.length) return `<section class="ep-card ep-calm"><span>⚖️</span><p>Cuando una postulación llegue a «Oferta», anota sus datos (salario, beneficios, modalidad) y aquí las comparas lado a lado.</p></section>`;
  const rows = [['Etapa', a => stg(a.stage)], ['Interés', a => stars(a.stars) || '—'], ['Salario que pediste', a => esc(a.sal || '—')], ['Salario ofrecido', a => `<b>${esc(a.offer?.sal || '—')}</b>`],
    ['Modalidad', a => esc(a.offer?.mode || a.mode || '—')], ['Lugar', a => esc(a.place || '—')], ['Beneficios', a => `<span class="ep-pre">${esc(a.offer?.ben || '—')}</span>`],
    ['Inicio', a => esc(a.offer?.start ? dLong(a.offer.start) : '—')], ['Responder antes', a => a.offer?.limit ? `<span class="${daysTo(a.offer.limit) < 3 ? 'neg' : ''}">${esc(dLong(a.offer.limit))}</span>` : '—'],
    ['Notas', a => `<span class="ep-pre">${esc(a.offer?.notes || '—')}</span>`]];
  return `<div class="ep-cmp"><div class="ep-cmpg" style="--n:${O.length}"><div class="ep-cmph"><span></span>${O.map(a => `<button onclick="epOpen('${a.id}')">${avatar(a.co)}<b>${esc(a.co)}</b><small>${esc(a.role)}</small></button>`).join('')}</div>
    ${rows.map(([k, f]) => `<div class="ep-cmpr"><span>${k}</span>${O.map(a => `<div>${f(a)}</div>`).join('')}</div>`).join('')}</div></div>
    <p class="ep-note center">${O.length > 1 ? 'Desliza a los lados si no caben. ' : ''}Toca una empresa para abrirla y editar su oferta.</p>`;
}

/* ---------- Estadísticas ---------- */
const RESP = new Set(['por', 'env', 'sin']);
const responded = a => (a.log || []).some(l => l.s && !RESP.has(l.s)) || (a.ints || []).length > 0 || !RESP.has(a.stage) && a.stage !== 'des';
const reached = (a, ids) => ids.includes(a.stage) || (a.log || []).some(l => ids.includes(l.s));
function statsHTML() {
  const A = apps().filter(a => isDay(a.sent));
  if (!A.length) return `<section class="ep-card ep-calm"><span>📊</span><p>Cuando mandes tus primeras postulaciones, aquí ves cuántas te responden, por dónde te va mejor y qué CV funciona más.</p></section>`;
  const resp = A.filter(responded), ent = A.filter(a => reached(a, ['ent', 'pru']) || (a.ints || []).length), ofe = A.filter(a => reached(a, ['ofe', 'ace']) || a.offer), ace = A.filter(a => a.stage === 'ace');
  const pct = (n, d) => d ? Math.round(n / d * 100) : 0;
  const times = resp.map(a => { const f = (a.log || []).filter(l => l.s && !RESP.has(l.s) && isDay(l.d)).map(l => l.d).sort()[0]; return f ? Math.max(0, Math.round((parseDate(f) - parseDate(a.sent)) / 864e5)) : null; }).filter(x => x !== null);
  const avg = times.length ? Math.round(times.reduce((s, x) => s + x, 0) / times.length) : null;
  const group = (key, label) => { const m = {}; for (const a of A) { const k = key(a) || 'Sin dato'; (m[k] ||= []).push(a); }
    return Object.entries(m).sort((x, y) => y[1].length - x[1].length).map(([k, L]) => { const r = L.filter(responded).length;
      return `<div class="ep-brow"><div class="ep-row"><b>${esc(label(k))}</b>${mono(`${r}/${L.length} · ${pct(r, L.length)}%`)}</div><div class="ep-bar"><i style="width:${pct(r, L.length)}%"></i></div></div>`; }).join(''); };
  const funnel = [['Enviadas', A.length], ['Te respondieron', resp.length], ['Entrevista', ent.length], ['Oferta', ofe.length], ['Aceptada', ace.length]];
  return `<section class="ep-kpis four">
      <div class="ep-kpi"><span>Enviadas</span>${mono(A.length)}</div><div class="ep-kpi"><span>Respuesta</span>${mono(pct(resp.length, A.length) + '%')}</div>
      <div class="ep-kpi"><span>Entrevistas</span>${mono(ent.length)}</div><div class="ep-kpi"><span>Ofertas</span>${mono(ofe.length)}</div></section>
    ${sec('El embudo')}
    <section class="ep-card">${funnel.map(([k, n]) => `<div class="ep-brow"><div class="ep-row"><b>${k}</b>${mono(`${n} · ${pct(n, A.length)}%`)}</div><div class="ep-bar"><i style="width:${pct(n, A.length)}%"></i></div></div>`).join('')}
      <p class="ep-note">${avg !== null ? `Cuando te responden, tardan en promedio ${avg} ${avg === 1 ? 'día' : 'días'}.` : 'Todavía no hay respuestas para medir cuánto tardan.'} «Te respondieron» = pasó de Enviada o tuvo entrevista.</p></section>
    ${sec('Por dónde te va mejor')}<section class="ep-card">${group(a => a.src, k => k)}<p class="ep-note">Respuestas / enviadas por cada fuente.</p></section>
    ${sec('Qué CV funciona más')}<section class="ep-card">${group(a => a.cv, k => cvById(k)?.n || (k === 'Sin dato' ? 'Sin anotar' : 'CV borrado'))}</section>
    ${sec('Tu ritmo (12 semanas)')}<section class="ep-card">${weeksChart(12)}</section>`;
}

/* ---------- Ajustes ---------- */
function ajustesHTML() {
  const c = cfg(), me = c.me || {};
  const opt = (v, list, fmt) => list.map(n => `<option value="${n}" ${Number(v) === n ? 'selected' : ''}>${fmt(n)}</option>`).join('');
  return `${sec('Tus datos para las plantillas')}
    <section class="ep-card">${field('Tu nombre', inp('epMeN', me.name, 'Como firmas tus correos'))}${field('Teléfono', inp('epMeT', me.tel, 'Ej.: +506 8888 8888', 'inputmode="tel"'))}${field('LinkedIn o portafolio', inp('epMeW', me.web, 'linkedin.com/in/…'))}
      <button class="ep-btn" onclick="epMeSave()">Guardar</button></section>
    ${sec('Recordatorios')}
    <section class="ep-card ep-set">
      <label><span>Avisarme si pasan sin postular</span><select class="ep-in sm" onchange="epCfg('gap',this.value)">${opt(c.gap, [0, 3, 5, 7, 10, 14], n => n ? `${n} días` : 'Nunca')}</select></label>
      <label><span>Meta de postulaciones por semana</span><select class="ep-in sm" onchange="epCfg('goal',this.value)">${opt(c.goal, [0, 1, 2, 3, 4, 5, 7, 10, 15], n => n ? String(n) : 'Sin meta')}</select></label>
      <label><span>Sugerir seguimiento sin noticias después de</span><select class="ep-in sm" onchange="epCfg('fu',this.value)">${opt(c.fu, [0, 5, 7, 10, 14, 21], n => n ? `${n} días` : 'Nunca')}</select></label>
      <label><span>Sugerir «Sin respuesta» después de</span><select class="ep-in sm" onchange="epCfg('cold',this.value)">${opt(c.cold, [0, 21, 30, 45, 60, 90], n => n ? `${n} días` : 'Nunca')}</select></label>
      <label><span>Avisos al teléfono con el nombre de la empresa</span><input type="checkbox" ${c.detail ? 'checked' : ''} onchange="epCfg('detail',this.checked)"></label>
      <p class="ep-note">Llegan a las 9:00. Sin detalle dicen solo «Tienes una entrevista» o «Toca escribir un seguimiento», por si alguien ve tu pantalla. Se apagan en Ajustes de Futari → Notificaciones → 🧭 Postulaciones.</p></section>
    ${sec('Etapas', `<button class="ep-link" onclick="epStageEdit()">+ Agregar</button>`)}
    <ul class="ep-card ep-list">${stages().map(s => `<li class="ep-irow" onclick="epStageEdit('${s.id}')"><span class="ep-stg" style="--c:${COLS[s.c] || COLS.slate}">${esc(s.n)}</span><div class="ep-amain"><small><em>${({ pre: 'Antes de mandarla', act: 'En proceso', win: 'Ganada', end: 'Cerrada' })[s.k]}</em></small></div></li>`).join('')}</ul>
    ${sec('Ejemplos')}
    <section class="ep-card"><div class="ep-row gap"><button class="ep-mini" onclick="epSeedTpl()">Plantillas de ejemplo</button><button class="ep-mini" onclick="epSeedQs()">Preguntas comunes</button></div><p class="ep-note">Solo agrega las que no tengas con el mismo nombre.</p></section>
    <section class="ep-card ep-priv"><b>🔒 Solo tú</b><p>Todo se guarda en tu espacio privado: ${esc(nameOf(partnerUid()) || 'tu pareja')} no lo ve y no sale en Inicio, el calendario, el buscador ni la campana de Futari. Las postulaciones entran en el respaldo que bajas en Ajustes → Respaldo (los archivos de tus CV no). Si usas «Llenar con IA», el texto de la oferta se manda a una inteligencia artificial solo para leerlo; no se guarda ahí.</p></section>`;
}

/* ---------- Hoja propia, mensaje con Deshacer y confirmación ---------- */
const sheetOpen = () => !!sel('#epSheet.show');
function openEp(html, keep = false) { const sh = $('epSheet'); if (!sh) return; if (!keep) $('epSheetBody').innerHTML = ''; paint('epSheetBody', html); sh.classList.add('show'); if (!keep) sh.querySelector('.ep-panel').scrollTop = 0; }
function epClose() { $('epSheet')?.classList.remove('show'); draft = null; confirmFn = null; }
function epBack() { if (sheetOpen()) return epClose(); if (PARENT[tab]) return epTab(PARENT[tab]); if (tab !== 'home') return epTab('home'); go('s-more'); }
// undo = función del botón (por defecto «Deshacer»; label cambia el texto); sticky = no se esconde solo (hasta el siguiente)
function epToast(text, undo, label = 'Deshacer', sticky = false) {
  const t = $('epToast'); if (!t) return;
  clearTimeout(toastT); undoFn = undo || null;
  t.innerHTML = `<span>${esc(text)}</span>${undo ? `<button onclick="epUndo()">${esc(label || 'Deshacer')}</button>` : ''}`;
  t.classList.add('show');
  if (!sticky) toastT = setTimeout(() => { t.classList.remove('show'); undoFn = null; }, undo ? 6500 : 2600);
}
function epUndo() { const f = undoFn; undoFn = null; $('epToast')?.classList.remove('show'); f?.(); }
function confirmEp(text, ok, fn) {
  confirmFn = fn;
  openEp(`<div class="ep-sh"><b class="ep-shT">${esc(text)}</b><button class="ep-btn danger solid" onclick="epConfirmOk()">${esc(ok)}</button><button class="ep-btn ghost" onclick="epClose()">Cancelar</button></div>`);
}
function epConfirmOk() { const f = confirmFn; epClose(); f?.(); }
const saveApp = (id, patch) => write(setDoc(privRef('empleo', id), { ...patch, upd: Date.now() }, { merge: true }));

/* ---------- Postulación: nueva y editar ---------- */
function epNew(pre) {
  if (!gateOn('s-empleo')) return warn('Postulaciones sin permiso', 'empleo: epNew');
  draft = { id: null, stage: 'env', src: '', mode: '', cv: mainCv(), stars: 0, pre: pre || null };
  appSheet(true);
}
function epEdit(id) {
  const a = appById(id); if (!a) return epToast('Esa postulación ya no está');
  draft = { id, stage: a.stage, src: a.src || '', mode: a.mode || '', cv: a.cv || '', stars: a.stars || 0, pre: null };
  appSheet(true);
}
function appSheet(first) {
  const d = draft, a = d.id ? appById(d.id) : d.pre || {}, tk = todayKey(), V = cvsSorted(), m = mainCv();
  openEp(`<div class="ep-sh"><b class="ep-shT">${d.id ? 'Editar postulación' : 'Nueva postulación'}</b>
    ${d.id ? '' : `<button class="ep-ai" onclick="epAi()"><span>✨</span><div><b>Llenar con IA</b><small>Pega el texto de la oferta y se llenan la empresa, el puesto y lo demás</small></div></button>`}
    ${field('Empresa', `${inp('epCo', a.co, 'Ej.: Acme', 'autocomplete="off" oninput="epDup()" maxlength="60"')}<div id="epDupBox" class="ep-dup"></div>`)}
    ${field('Puesto', inp('epRole', a.role, 'Ej.: Desarrollador backend', 'maxlength="80"'))}
    ${field('Etapa', `<div class="ep-chips wrap">${stages().map(s => chip(d.stage === s.id, esc(s.n), `epPick('stage','${s.id}')`, 'stage" style="--c:' + (COLS[s.c] || COLS.slate))).join('')}</div>`)}
    ${d.stage === 'por' ? '' : field('Fecha de envío', `<input type="date" class="ep-in" id="epSent" value="${esc(a.sent || tk)}" max="${tk}">`)}
    ${field('Por dónde', `<div class="ep-chips wrap">${SRCS.map(s => chip(d.src === s, esc(s), `epPick('src','${s}')`)).join('')}</div>`)}
    ${field('Modalidad', `<div class="ep-chips">${MODES.map(m => chip(d.mode === m, m, `epPick('mode','${m}')`)).join('')}</div>`)}
    <div class="ep-row gap">${field('Lugar', inp('epPlace', a.place, 'Ej.: Heredia', 'maxlength="60"'))}${field('Salario', inp('epSal', a.sal, 'Ej.: ₡1.500.000', 'maxlength="40"'))}</div>
    ${field('Enlace de la oferta', inp('epLink', a.link, 'https://…', 'inputmode="url" autocomplete="off" maxlength="400"'))}
    ${field('CV que mandaste', V.length ? `<div class="ep-chips wrap">${chip(!d.cv, 'Ninguno', `epPick('cv','')`)}${V.map(v => chip(d.cv === v.id, `${v.id === m ? '★' : '📄'} ${esc(v.n)}`, `epPick('cv','${v.id}')`)).join('')}</div>` : `<p class="ep-note">Agrega tu CV en Más → Tus CV para anotar cuál mandaste.</p>`)}
    ${field('Qué tanto te interesa', `<div class="ep-starpick big">${[1, 2, 3].map(n => `<button class="${d.stars >= n ? 'on' : ''}" onclick="epPick('stars',${d.stars === n ? 0 : n})" aria-label="Interés ${n}">★</button>`).join('')}</div>`)}
    <details class="ep-more" ${a.cn || a.cm || a.ct ? 'open' : ''}><summary>Contacto (opcional)</summary>
      ${field('Nombre', inp('epCn', a.cn, 'Quién te atiende', 'maxlength="60"'))}<div class="ep-row gap">${field('Correo', inp('epCm', a.cm, 'correo@empresa.com', 'inputmode="email" autocomplete="off" maxlength="80"'))}${field('Teléfono', inp('epCt', a.ct, '', 'inputmode="tel" maxlength="30"'))}</div></details>
    ${field('Notas', area('epNotes', a.notes, 'Requisitos, qué te gustó, preguntas que tienes…', 3))}
    <button class="ep-btn" onclick="epSave()">${d.id ? 'Guardar' : 'Agregar'}</button></div>`, !first);
  if (first && !d.id && !d.pre) setTimeout(() => $('epCo')?.focus(), 250);
  if (first) setTimeout(epDup, 0);
}
function epPick(k, v) { if (!draft) return; draft[k] = v; if (draft.kind === 'int') return intSheet(false); if (draft.kind === 'tpl') return tplSheet(false); if (draft.kind === 'cv') return cvSheet(false); if (draft.kind === 'q') return qSheet(false); if (draft.kind === 'offer') return offerSheet(false); if (draft.kind === 'rem') return remSheet(false); if (draft.kind === 'stage') return stageEditSheet(false); appSheet(false); }
function epDup() {
  const box = $('epDupBox'); if (!box) return;
  const q = norm(val('epCo')); if (q.length < 3) { box.innerHTML = ''; return; }
  const m = apps().filter(a => a.id !== draft?.id && (norm(a.co) === q || norm(a.co).includes(q) || q.includes(norm(a.co)) && norm(a.co).length >= 3)).slice(0, 2);
  box.innerHTML = m.map(a => `⚠️ Ya tienes <b>${esc(a.co)}</b> · ${esc(a.role)} (${esc(stageOf(a.stage).n)}${a.sent ? ', ' + esc(dLong(a.sent)) : ''})`).join('<br>');
}
function epSave() {
  const d = draft; if (!d) return;
  const co = val('epCo').trim(), role = val('epRole').trim(), tk = todayKey();
  if (!co) return epToast('Escribe la empresa');
  if (!role) return epToast('Escribe el puesto');
  const old = d.id ? appById(d.id) : null, id = d.id || newId('a'), now = Date.now();
  let sent = d.stage === 'por' ? (old?.sent || null) : (isDay(val('epSent')) ? val('epSent') : old?.sent || tk);
  if (sent && sent > tk) sent = tk;
  const log = [...(old?.log || [])];
  if (!old) log.push({ s: d.stage, d: d.stage === 'por' ? tk : sent, at: now });
  else if (old.stage !== d.stage) log.push({ s: d.stage, d: tk, at: now });
  else if (old.sent !== sent) { const e = log.find(l => l.s === 'env'); if (e && sent) e.d = sent; }
  const doc = { co: co.slice(0, 60), role: role.slice(0, 80), stage: d.stage, sent, src: d.src || '', mode: d.mode || '', place: val('epPlace').trim().slice(0, 60),
    sal: val('epSal').trim().slice(0, 40), link: val('epLink').trim().slice(0, 400), cn: val('epCn').trim().slice(0, 60), cm: val('epCm').trim().slice(0, 80),
    ct: val('epCt').trim().slice(0, 30), cv: d.cv || '', stars: d.stars || 0, notes: val('epNotes').trim().slice(0, 3000), log,
    ints: old?.ints || [], next: old?.next || null, offer: old?.offer || null, at: old?.at || now, upd: now };
  write(setDoc(privRef('empleo', id), doc));
  epClose();
  if (old) return epToast('Guardado');
  cur = justMade = id; tab = 'app'; enter = true; render();
  epToast(`${co} agregada`, () => { write(deleteDoc(privRef('empleo', id))); epTab('apps'); });
}
function epDel(id) {
  const a = appById(id); if (!a) return;
  confirmEp(`¿Borrar la postulación a ${a.co}?`, 'Borrar', () => {
    const { id: _, ...rest } = a;
    write(deleteDoc(privRef('empleo', id))); epTab('apps');
    epToast('Postulación borrada', () => write(setDoc(privRef('empleo', id), rest)));
  });
}
function epOpen(id) { if (!appById(id)) return epToast('Esa postulación ya no está'); if (sheetOpen()) epClose(); cur = id; tab = 'app'; enter = true; render(); $('epBody').scrollTop = 0; }
function epStar(id, n) { const a = appById(id); if (!a) return; saveApp(id, { stars: a.stars === n ? 0 : n }); }

/* ---------- Cambiar de etapa ---------- */
function epStage(id) {
  const a = appById(id); if (!a) return;
  draft = { id, kind: 'stagepick' };
  openEp(`<div class="ep-sh"><b class="ep-shT">¿En qué va ${esc(a.co)}?</b>
    <div class="ep-stlist">${stages().map(s => `<button class="${a.stage === s.id ? 'on' : ''}" style="--c:${COLS[s.c] || COLS.slate}" onclick="epStageSet('${s.id}')"><i></i>${esc(s.n)}${a.stage === s.id ? '<span>Ahora</span>' : ''}</button>`).join('')}</div>
    <div class="ep-row gap">${field('Desde', `<input type="date" class="ep-in" id="epStD" value="${todayKey()}" max="${todayKey()}">`)}${field('Nota (opcional)', inp('epStN', '', 'Ej.: me llamó la reclutadora', 'maxlength="140"'))}</div></div>`);
}
function stageTo(a, sid, d, t) {
  const log = [...(a.log || []), { s: sid, d, ...(t ? { t } : {}), at: Date.now() }];
  const patch = { stage: sid, log };
  if (sid !== 'por' && !a.sent) patch.sent = d;
  if (['end', 'win'].includes(stageOf(sid).k) && a.next) patch.next = null;
  return patch;
}
function epStageSet(sid) {
  const a = appById(draft?.id); if (!a) return epClose();
  if (a.stage === sid && !val('epStN').trim()) return epClose();
  const d = isDay(val('epStD')) ? val('epStD') : todayKey(), before = { stage: a.stage, log: a.log || [], sent: a.sent || null, next: a.next || null };
  saveApp(a.id, stageTo(a, sid, d, val('epStN').trim().slice(0, 140)));
  epClose();
  epToast(`${a.co}: ${stageOf(sid).n}${sid === 'ofe' ? ' 🎉 Anota los datos de la oferta' : sid === 'ace' ? ' 🎉 ¡Felicidades!' : ''}`, () => saveApp(a.id, before));
  if (sid === 'ofe' && !a.offer) setTimeout(() => epOffer(a.id), 700);
}
function epStageQuick(id, sid) {
  const a = appById(id); if (!a) return;
  const before = { stage: a.stage, log: a.log || [], sent: a.sent || null, next: a.next || null };
  saveApp(id, stageTo(a, sid, todayKey()));
  epToast(`${a.co}: ${stageOf(sid).n}`, () => saveApp(id, before));
}

/* ---------- Entrevistas ---------- */
function epInt(appId, intId) {
  const a = appById(appId); if (!a) return;
  const i = intId ? (a.ints || []).find(x => x.id === intId) : null;
  draft = { kind: 'int', app: appId, iid: intId || null, kindI: i?.kind || 'Videollamada', how: i?.how || 0, src: i || {} };
  intSheet(true);
}
function intSheet(first) {
  const d = draft, a = appById(d.app), i = d.src;
  const past = d.iid && isDay(i.d) && i.d <= todayKey();
  openEp(`<div class="ep-sh"><b class="ep-shT">${d.iid ? 'Entrevista' : 'Nueva entrevista'} · ${esc(a?.co || '')}</b>
    <div class="ep-row gap">${field('Día', `<input type="date" class="ep-in" id="epID" value="${esc(i.d || todayKey())}">`)}${field('Hora', `<input type="time" class="ep-in" id="epIH" value="${esc(i.h || '')}">`)}</div>
    ${field('Tipo', `<div class="ep-chips wrap">${INT_KINDS.map(k => chip(d.kindI === k, k, `epPick('kindI','${k}')`)).join('')}</div>`)}
    ${field('Con quién', inp('epIW', i.with, 'Ej.: Laura, de RR. HH.', 'maxlength="80"'))}
    ${field(past ? 'Qué te preguntaron y cómo te fue' : 'Notas para prepararte', area('epIN', i.notes, past ? 'Las preguntas que recuerdes, qué respondiste, qué quedó pendiente…' : 'Enlace de la llamada, qué repasar, a quién preguntar por…', 4))}
    ${d.iid ? field('¿Cómo te fue?', `<div class="ep-chips">${[[3, '😀 Bien'], [2, '😐 Más o menos'], [1, '😟 No muy bien']].map(([n, l]) => chip(d.how === n, l, `epPick('how',${d.how === n ? 0 : n})`)).join('')}</div>`) : ''}
    <button class="ep-btn" onclick="epIntSave()">${d.iid ? 'Guardar' : 'Agendar'}</button>
    ${d.iid ? `<button class="ep-btn danger" onclick="epIntDel()">Borrar entrevista</button>` : ''}</div>`, !first);
}
function epIntSave() {
  const d = draft, a = appById(d?.app); if (!a) return epClose();
  const day = val('epID'); if (!isDay(day)) return epToast('Elige el día');
  const it = { id: d.iid || newId('i').slice(2), d: day, h: val('epIH'), kind: d.kindI, with: val('epIW').trim().slice(0, 80), notes: val('epIN').trim().slice(0, 3000), how: d.how || 0 };
  const ints = d.iid ? (a.ints || []).map(x => x.id === d.iid ? it : x) : [...(a.ints || []), it];
  const patch = { ints };
  if (!d.iid) {
    patch.log = [...(a.log || []), { k: 'int', t: `Entrevista agendada: ${dLong(day)}${it.h ? ' ' + it.h : ''}`, d: todayKey(), at: Date.now() }];
    // Si todavía estaba antes de «Entrevista», pasa sola a esa etapa
    const order = stages().map(s => s.id), ie = order.indexOf('ent');
    if (ie >= 0 && isOpen(a) && order.indexOf(a.stage) < ie) Object.assign(patch, stageTo({ ...a, log: patch.log }, 'ent', todayKey()));
  }
  saveApp(a.id, patch); epClose();
  epToast(d.iid ? 'Guardado' : `Entrevista ${when(daysTo(day))}${patch.stage ? ' · pasó a Entrevista' : ''}`);
}
function epIntDel() {
  const d = draft, a = appById(d?.app); if (!a || !d.iid) return epClose();
  const before = a.ints || [];
  saveApp(a.id, { ints: before.filter(x => x.id !== d.iid) }); epClose();
  epToast('Entrevista borrada', () => saveApp(a.id, { ints: before }));
}

/* ---------- Próximo paso y notas ---------- */
function epNext(id) {
  const a = appById(id); if (!a) return;
  draft = { kind: 'next', app: id };
  const n = a.next || {};
  openEp(`<div class="ep-sh"><b class="ep-shT">Próximo paso · ${esc(a.co)}</b>
    ${field('Qué toca', inp('epNT', n.t, 'Ej.: mandar la prueba técnica', 'maxlength="80"'))}
    ${field('Para cuándo', `<input type="date" class="ep-in" id="epND" value="${esc(n.d || '')}">`)}
    <div class="ep-chips">${[['Mañana', 1], ['En 3 días', 3], ['En una semana', 7]].map(([l, x]) => `<button class="ep-chip" onclick="document.getElementById('epND').value='${addDays(todayKey(), x)}'">${l}</button>`).join('')}</div>
    <p class="ep-note">Te lo recuerdo el día antes y se queda en Agenda hasta que lo marques como hecho.</p>
    <button class="ep-btn" onclick="epNextSave()">Guardar</button>
    ${a.next ? `<button class="ep-btn danger" onclick="epNextClear()">Quitar</button>` : ''}</div>`);
}
function epNextSave() {
  const a = appById(draft?.app); if (!a) return epClose();
  const t = val('epNT').trim(); if (!t) return epToast('Escribe qué toca');
  saveApp(a.id, { next: { t: t.slice(0, 80), d: isDay(val('epND')) ? val('epND') : '' } }); epClose(); epToast('Listo');
}
function epNextClear() { const a = appById(draft?.app); if (!a) return epClose(); const before = a.next; saveApp(a.id, { next: null }); epClose(); epToast('Quitado', () => saveApp(a.id, { next: before })); }
function epNextDone(id) {
  const a = appById(id); if (!a?.next) return;
  const before = { next: a.next, log: a.log || [] };
  saveApp(id, { next: null, log: [...(a.log || []), { k: 'note', t: `✓ ${a.next.t || 'Próximo paso'}`, d: todayKey(), at: Date.now() }] });
  if (sheetOpen()) epClose();
  epToast('¡Hecho!', () => saveApp(id, before));
}
function epNote(id) {
  const a = appById(id); if (!a) return;
  draft = { kind: 'note', app: id };
  openEp(`<div class="ep-sh"><b class="ep-shT">Nota en el historial · ${esc(a.co)}</b>
    ${field('Qué pasó', area('epNoteT', '', 'Ej.: me escribió el reclutador por LinkedIn', 3))}
    ${field('Día', `<input type="date" class="ep-in" id="epNoteD" value="${todayKey()}" max="${todayKey()}">`)}
    <p class="ep-note">Cuenta como movimiento: reinicia los días para el recordatorio de seguimiento.</p>
    <button class="ep-btn" onclick="epNoteSave()">Agregar</button></div>`);
  setTimeout(() => $('epNoteT')?.focus(), 250);
}
function epNoteSave() {
  const a = appById(draft?.app); if (!a) return epClose();
  const t = val('epNoteT').trim(); if (!t) return epToast('Escribe la nota');
  saveApp(a.id, { log: [...(a.log || []), { k: 'note', t: t.slice(0, 300), d: isDay(val('epNoteD')) ? val('epNoteD') : todayKey(), at: Date.now() }] }); epClose(); epToast('Nota agregada');
}
function epLogDel(id, at) {
  const a = appById(id); if (!a) return;
  const before = a.log || [];
  saveApp(id, { log: before.filter(l => (Number(l.at) || 0) !== at || l.s) });
  epToast('Borrado', () => saveApp(id, { log: before }));
}

/* ---------- Correo desde una plantilla ---------- */
function epMail(id, kind) {
  const a = appById(id); if (!a) return;
  const T = tpls().sort((x, y) => (x.at || 0) - (y.at || 0));
  if (!T.length) { draft = null; return openEp(`<div class="ep-sh"><b class="ep-shT">Todavía no tienes plantillas</b><p class="ep-note">Escribe tus correos una vez y se llenan solos con la empresa y el puesto.</p><button class="ep-btn" onclick="epSeedTpl();setTimeout(()=>epMail('${id}','${kind || ''}'),400)">Poner las 4 de ejemplo</button><button class="ep-btn ghost" onclick="epClose();epTab('tpl')">Escribir la mía</button></div>`); }
  const t = (kind && T.find(x => x.kind === kind)) || (a.stage === 'por' ? T.find(x => x.kind === 'postular') : null) || T[0];
  draft = { kind: 'mail', app: id, tpl: t.id, cv: !!(a.cv && cvById(a.cv)?.file) };
  mailSheet(true);
}
function mailSheet(first) {
  const d = draft, a = appById(d.app), t = tpls().find(x => x.id === d.tpl) || {}, v = a?.cv ? cvById(a.cv) : null;
  if (first) prefetchCvs([v]);
  openEp(`<div class="ep-sh"><b class="ep-shT">Correo · ${esc(a?.co || '')}</b>
    <div class="ep-chips">${tpls().sort((x, y) => (x.at || 0) - (y.at || 0)).map(x => chip(d.tpl === x.id, `${esc(x.e || '✉️')} ${esc(x.n)}`, `epMailTpl('${x.id}')`)).join('')}</div>
    ${field('Para', inp('epMTo', a?.cm, 'correo@empresa.com', 'inputmode="email" autocomplete="off" data-fresh'))}
    ${field('Asunto', inp('epMS', fillTpl(t.subj, a), '', 'data-fresh'))}
    ${field('Texto', `<textarea class="ep-in ep-ta" id="epMB" rows="10" data-fresh>${esc(fillTpl(t.body, a))}</textarea>`)}
    ${v?.file ? `<label class="ep-check"><input type="checkbox" ${d.cv ? 'checked' : ''} onchange="epMailCv(this.checked)"> Adjuntar «${esc(v.n)}» al compartir</label>` : ''}
    <div class="ep-row gap"><button class="ep-btn soft" onclick="epMailCopy()">Copiar texto</button><button class="ep-btn soft" onclick="epMailShare()">Compartir</button></div>
    <button class="ep-btn" onclick="epMailOpen()">Abrir en el correo</button>
    <button class="ep-btn ghost" onclick="epMailDone()">Ya lo mandé: anotarlo</button>
    <p class="ep-note">«Abrir en el correo» no adjunta archivos (los teléfonos no lo dejan): para mandar el CV usa Compartir y elige tu app de correo. Si no se llenó tu firma, ponla en Más → Ajustes.</p></div>`, !first);
}
function epMailCv(v) { if (draft) draft.cv = !!v; }
function epMailTpl(tid) {
  if (!draft) return;
  draft.tpl = tid; const a = appById(draft.app), t = tpls().find(x => x.id === tid) || {};
  const s = $('epMS'), b = $('epMB'); if (s) s.value = fillTpl(t.subj, a); if (b) b.value = fillTpl(t.body, a);
  document.querySelectorAll('#epSheet .ep-chips .ep-chip').forEach(x => x.classList.toggle('on', x.getAttribute('onclick') === `epMailTpl('${tid}')`));
}
async function epMailCopy() {
  const txt = `${val('epMS')}\n\n${val('epMB')}`;
  try { await navigator.clipboard.writeText(txt); epToast('Copiado'); }
  catch { const t = $('epMB'); t?.select(); epToast('Selecciona y copia el texto'); }
}
function epMailOpen() {
  const to = val('epMTo').trim();
  location.href = `mailto:${encodeURIComponent(to)}?subject=${encodeURIComponent(val('epMS'))}&body=${encodeURIComponent(val('epMB'))}`;
}
// Sin esperas antes de navigator.share (el iPhone exige que pase dentro del toque): el CV ya se bajó al abrir la hoja
function epMailShare() {
  const d = draft, a = appById(d?.app), v = a?.cv ? cvById(a.cv) : null, text = val('epMB'), title = val('epMS');
  if (!navigator.share) return epMailCopy();
  let data = { title, text };
  if (d?.cv && v?.file) {
    const b = cvReady(v); if (!b) return prepare(v, 'Compartir', epMailShare);
    const f = cvFile(v, b); if (navigator.canShare?.({ files: [f], text })) data = { files: [f], title, text };
  }
  if (sharing && Date.now() - sharing < 30000) return epToast('Termina primero de compartir el anterior');
  sharing = Date.now();
  navigator.share(data)
    .catch(e => { if (e?.name !== 'AbortError') { console.error(e); epToast(e?.name === 'NotAllowedError' ? 'Toca Compartir otra vez' : 'No se pudo compartir'); } })
    .finally(() => { sharing = false; });
}
function epMailDone() {
  const d = draft, a = appById(d?.app); if (!a) return epClose();
  const t = tpls().find(x => x.id === d.tpl);
  const patch = { log: [...(a.log || []), { k: 'mail', t: t?.n || 'Correo', d: todayKey(), at: Date.now() }] };
  if (a.stage === 'por' && t?.kind === 'postular') Object.assign(patch, stageTo({ ...a, log: patch.log }, 'env', todayKey()));
  const before = { log: a.log || [], stage: a.stage, sent: a.sent || null };
  saveApp(a.id, patch); epClose();
  epToast(patch.stage ? 'Anotado: pasó a Enviada' : 'Anotado en el historial', () => saveApp(a.id, before));
}

/* ---------- Editar plantillas ---------- */
function epTpl(id) {
  const t = id ? tpls().find(x => x.id === id) : null;
  draft = { kind: 'tpl', id: id || null, k: t?.kind || 'otro', src: t || {} };
  tplSheet(true);
}
function tplSheet(first) {
  const d = draft, t = d.src;
  openEp(`<div class="ep-sh"><b class="ep-shT">${d.id ? 'Editar plantilla' : 'Nueva plantilla'}</b>
    <div class="ep-row gap">${field('Emoji', inp('epTE', t.e || '✉️', '', 'maxlength="4"', 'emo'))}${field('Nombre', inp('epTN', t.n, 'Ej.: Seguimiento', 'maxlength="40"'))}</div>
    ${field('Para qué es', `<div class="ep-chips wrap">${KINDS.map(([k, e, n]) => chip(d.k === k, `${e} ${n}`, `epPick('k','${k}')`)).join('')}</div>`)}
    ${field('Asunto', inp('epTS', t.subj, 'Ej.: Postulación: {puesto}', 'maxlength="140"'))}
    ${field('Texto', `<textarea class="ep-in ep-ta" id="epTB" rows="11" placeholder="Estimado/a {contacto}:…">${esc(t.body || '')}</textarea>`)}
    <div class="ep-chips wrap">${PH.map(([p, n]) => `<button class="ep-chip ph" onclick="epIns('${p}')">${n}</button>`).join('')}</div>
    <p class="ep-note">Toca un comodín para ponerlo donde está el cursor.</p>
    <button class="ep-btn" onclick="epTplSave()">Guardar</button>
    ${d.id ? `<button class="ep-btn danger" onclick="epTplDel()">Borrar plantilla</button>` : ''}</div>`, !first);
}
let lastField = null;
document.addEventListener('focusin', e => { if (e.target?.id === 'epTB' || e.target?.id === 'epTS') lastField = e.target.id; });
function epIns(p) {
  const el = $(lastField || 'epTB') || $('epTB'); if (!el) return;
  const s = el.selectionStart ?? el.value.length, e = el.selectionEnd ?? s;
  el.value = el.value.slice(0, s) + p + el.value.slice(e); el.focus(); try { el.setSelectionRange(s + p.length, s + p.length); } catch {}
}
function epTplSave() {
  const d = draft; if (!d) return;
  const n = val('epTN').trim(), body = val('epTB').trim();
  if (!n) return epToast('Ponle un nombre'); if (!body) return epToast('Escribe el texto');
  const id = d.id || newId('t');
  write(setDoc(privRef('empleo', id), { n: n.slice(0, 40), e: val('epTE').trim().slice(0, 4) || '✉️', kind: d.k, subj: val('epTS').trim().slice(0, 140), body: body.slice(0, 5000), at: d.src.at || Date.now() }));
  epClose(); epToast('Plantilla guardada');
}
function epTplDel() {
  const d = draft, t = tpls().find(x => x.id === d?.id); if (!t) return epClose();
  const { id, ...rest } = t; write(deleteDoc(privRef('empleo', id))); epClose();
  epToast('Plantilla borrada', () => write(setDoc(privRef('empleo', id), rest)));
}
function epSeedTpl() {
  const have = new Set(tpls().map(t => norm(t.n))), b = writeBatch(db); let n = 0;
  TPL0.forEach((t, i) => { if (have.has(norm(t.n))) return; b.set(privRef('empleo', newId('t')), { ...t, at: Date.now() + i }); n++; });
  if (!n) return epToast('Ya tienes esas plantillas');
  write(b.commit()); epToast(`${n} plantillas agregadas`);
}
function epSeedQs() {
  const have = new Set(qs().map(q => norm(q.q))), b = writeBatch(db); let n = 0;
  Q0.forEach(([tag, q], i) => { if (have.has(norm(q))) return; b.set(privRef('empleo', newId('q')), { q, a: '', tag, at: Date.now() + i }); n++; });
  if (!n) return epToast('Ya tienes esas preguntas');
  write(b.commit()); epToast(`${n} preguntas agregadas`);
}
function epSeed() { epSeedTpl(); setTimeout(epSeedQs, 300); }

/* ---------- Editar CV ---------- */
function epCv(id) {
  const v = id ? cvById(id) : null;
  draft = { kind: 'cv', id: id || null, lang: v?.lang || 'Español', src: v || {}, busy: false };
  cvSheet(true);
}
function cvSheet(first) {
  const d = draft, v = d.src;
  openEp(`<div class="ep-sh"><b class="ep-shT">${d.id ? 'Editar CV' : 'Agregar CV'}</b>
    ${field('Nombre de esta versión', inp('epVN', v.n, 'Ej.: CV general, CV en inglés', 'maxlength="40"'))}
    ${field('Idioma', `<div class="ep-chips">${LANGS.map(l => chip(d.lang === l, l, `epPick('lang','${l}')`)).join('')}</div>`)}
    ${field(v.file ? `Archivo (ahora: ${esc(v.file.name)})` : 'Archivo (PDF o Word, hasta 4 MB)', `<input type="file" class="ep-in ep-file-in" id="epVF" accept=".pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document">`)}
    ${field('Enlace (opcional)', inp('epVL', v.link, 'Ej.: el de Google Drive', 'inputmode="url" autocomplete="off" maxlength="400"'))}
    ${field('Nota (opcional)', inp('epVNo', v.note, 'Ej.: enfocado en backend', 'maxlength="80"'))}
    <button class="ep-btn" id="epVSave" onclick="epCvSave()">${d.id ? 'Guardar' : 'Agregar'}</button>
    ${d.id ? `<button class="ep-btn danger" onclick="epCvDel()">Borrar este CV</button>` : ''}</div>`, !first);
}
async function epCvSave() {
  const d = draft; if (!d || d.busy) return;
  const n = val('epVN').trim(), f = $('epVF')?.files?.[0], link = val('epVL').trim(), old = d.id ? cvById(d.id) : null;
  if (!n) return epToast('Ponle un nombre');
  if (!f && !old?.file && !link) return epToast('Elige el archivo o pon un enlace');
  if (f && f.size > MAXF) return epToast(`Pesa ${kb(f.size)}: el máximo es 4 MB`);
  const id = d.id || newId('v'), b = writeBatch(db);
  let file = old?.file || null;
  if (f) {
    d.busy = true; const btn = $('epVSave'); if (btn) { btn.disabled = true; btn.textContent = 'Guardando el archivo…'; }
    let b64; try { b64 = await fileB64(f); } catch (e) { console.error(e); d.busy = false; if (btn) { btn.disabled = false; btn.textContent = 'Guardar'; } return epToast('No se pudo leer el archivo'); }
    const parts = Math.max(1, Math.ceil(b64.length / CH)), at = Date.now();
    for (let i = 0; i < parts; i++) b.set(privRef('empleocv', `${id}-${i}`), { d: b64.slice(i * CH, (i + 1) * CH), i, n: parts, at });
    for (let i = parts; i < (old?.file?.parts || 0); i++) b.delete(privRef('empleocv', `${id}-${i}`));
    file = { name: f.name.slice(0, 80), size: f.size, type: f.type || (/\.pdf$/i.test(f.name) ? 'application/pdf' : 'application/octet-stream'), parts, at };
  }
  b.set(privRef('empleo', id), { n: n.slice(0, 40), lang: d.lang, note: val('epVNo').trim().slice(0, 80), link: link.slice(0, 400), file, at: old?.at || Date.now() });
  write(b.commit());
  epClose(); epToast(f ? 'CV guardado' : 'Guardado');
}
function epCvMain(id) {
  const v = cvById(id); if (!v) return;
  const before = cfg().mainCv;
  saveCfg({ mainCv: id }); epToast(`«${v.n}» es tu CV principal`, () => saveCfg({ mainCv: before }));
}
function epCvF(l) { cvF = l; render(); }
function epCvDel() {
  const v = cvById(draft?.id); if (!v) return epClose();
  confirmEp(`¿Borrar «${v.n}»${v.file ? ' y su archivo' : ''}? No se puede deshacer.`, 'Borrar', () => {
    const b = writeBatch(db); b.delete(privRef('empleo', v.id));
    for (let i = 0; i < (v.file?.parts || 0); i++) b.delete(privRef('empleocv', `${v.id}-${i}`));
    write(b.commit()); epToast('CV borrado');
  });
}

/* ---------- Preguntas: editar y repasar ---------- */
function epQ(id) {
  const q = id ? qs().find(x => x.id === id) : null;
  draft = { kind: 'q', id: id || null, tag: q?.tag || (qF !== 'all' ? qF : 'yo'), src: q || {} };
  qSheet(true);
}
function qSheet(first) {
  const d = draft, q = d.src;
  openEp(`<div class="ep-sh"><b class="ep-shT">${d.id ? 'Pregunta' : 'Nueva pregunta'}</b>
    ${field('Pregunta', area('epQQ', q.q, 'Ej.: ¿Por qué deberíamos contratarte?', 2))}
    ${field('Tipo', `<div class="ep-chips wrap">${QTAGS.map(([k, n]) => chip(d.tag === k, n, `epPick('tag','${k}')`)).join('')}</div>`)}
    ${field(d.tag === 'ellos' ? 'Qué te respondieron / por qué preguntarla' : 'Tu respuesta', area('epQA', q.a, d.tag === 'sit' ? 'Situación, qué hiciste y qué resultado tuvo' : 'Lo que quieres decir, en corto', 7))}
    <button class="ep-btn" onclick="epQSave()">Guardar</button>
    ${d.id ? `<button class="ep-btn danger" onclick="epQDel()">Borrar pregunta</button>` : ''}</div>`, !first);
}
function epQSave() {
  const d = draft; if (!d) return;
  const q = val('epQQ').trim(); if (!q) return epToast('Escribe la pregunta');
  write(setDoc(privRef('empleo', d.id || newId('q')), { q: q.slice(0, 300), a: val('epQA').trim().slice(0, 3000), tag: d.tag, at: d.src.at || Date.now() }));
  epClose(); epToast('Guardada');
}
function epQDel() {
  const q = qs().find(x => x.id === draft?.id); if (!q) return epClose();
  const { id, ...rest } = q; write(deleteDoc(privRef('empleo', id))); epClose();
  epToast('Pregunta borrada', () => write(setDoc(privRef('empleo', id), rest)));
}
let practiced = [];
function epPractice(show) {
  const L = qs().filter(q => qF === 'all' || q.tag === qF); if (!L.length) return epToast('No hay preguntas con ese filtro');
  let q = show ? qs().find(x => x.id === show) : null;
  if (!q) { const left = L.filter(x => !practiced.includes(x.id)); if (!left.length) practiced = []; const pool = left.length ? left : L; q = pool[Math.floor(Math.random() * pool.length)]; practiced.push(q.id); }
  draft = { kind: 'practice' };
  openEp(`<div class="ep-sh ep-practice"><span class="ep-tag">${esc((QTAGS.find(t => t[0] === q.tag) || ['', 'Pregunta'])[1])}</span>
    <h3>${esc(q.q)}</h3><p class="ep-note">Respóndela en voz alta, como en la entrevista. Después mira lo que tenías anotado.</p>
    ${show ? `<div class="ep-answer">${q.a ? esc(q.a) : '<em>Todavía no anotas tu respuesta.</em>'}</div><button class="ep-btn ghost" onclick="epQ('${q.id}')">Editar mi respuesta</button>`
      : `<button class="ep-btn soft" onclick="epPractice('${q.id}')">Ver mi respuesta</button>`}
    <button class="ep-btn" onclick="epPractice()">Otra pregunta</button></div>`);
}

/* ---------- Oferta ---------- */
function epOffer(id) {
  const a = appById(id); if (!a) return;
  draft = { kind: 'offer', app: id, mode: a.offer?.mode || a.mode || '', src: a.offer || {} };
  offerSheet(true);
}
function offerSheet(first) {
  const d = draft, a = appById(d.app), o = d.src;
  openEp(`<div class="ep-sh"><b class="ep-shT">La oferta · ${esc(a?.co || '')}</b>
    ${field('Salario ofrecido', inp('epOS', o.sal, 'Ej.: ₡1.800.000 brutos', 'maxlength="60"'))}
    ${field('Modalidad', `<div class="ep-chips">${MODES.map(m => chip(d.mode === m, m, `epPick('mode','${m}')`)).join('')}</div>`)}
    ${field('Beneficios', area('epOB', o.ben, 'Aguinaldo, seguro médico, bonos, vacaciones, equipo…', 3))}
    <div class="ep-row gap">${field('Inicio', `<input type="date" class="ep-in" id="epOI" value="${esc(o.start || '')}">`)}${field('Responder antes del', `<input type="date" class="ep-in" id="epOL" value="${esc(o.limit || '')}">`)}</div>
    ${field('Notas', area('epON', o.notes, 'Lo bueno, lo que no te convence, qué negociar…', 3))}
    <p class="ep-note">Si pones hasta cuándo responder, queda como próximo paso con recordatorio.</p>
    <button class="ep-btn" onclick="epOfferSave()">Guardar</button></div>`, !first);
}
function epOfferSave() {
  const d = draft, a = appById(d?.app); if (!a) return epClose();
  const offer = { sal: val('epOS').trim().slice(0, 60), mode: d.mode || '', ben: val('epOB').trim().slice(0, 1000), start: isDay(val('epOI')) ? val('epOI') : '', limit: isDay(val('epOL')) ? val('epOL') : '', notes: val('epON').trim().slice(0, 1000) };
  const patch = { offer };
  if (offer.limit && (!a.next || a.next.t === 'Responder la oferta')) patch.next = { t: 'Responder la oferta', d: offer.limit };
  saveApp(a.id, patch); epClose(); epToast('Oferta guardada');
}

/* ---------- Recordatorios: hecho, después y los propios ---------- */
function stPatch(f) {
  const s = st(), tk = todayKey(), lim = Date.now() - 120 * 864e5;
  const snooze = Object.fromEntries(Object.entries(s.snooze || {}).filter(([, d]) => d >= addDays(tk, -60)));
  const done = Object.fromEntries(Object.entries(s.done || {}).filter(([, t]) => t > lim));
  f(snooze, done);
  write(setDoc(privRef('empleo', 'st'), { snooze, done, at: Date.now() }));
}
function epRemDone(key) {
  if (key.startsWith('r-')) {
    const r = rems().find(x => x.id === key.slice(2)); if (!r) return;
    write(setDoc(privRef('empleo', r.id), { done: true, doneAt: Date.now() }, { merge: true }));
    return epToast('¡Hecho!', () => write(setDoc(privRef('empleo', r.id), { done: false, doneAt: null }, { merge: true })));
  }
  stPatch((_, done) => { done[key] = Date.now(); });
  epToast('¡Hecho!', () => stPatch((_, done) => { delete done[key]; }));
}
function epSnooze(key) {
  draft = { kind: 'snooze', key };
  openEp(`<div class="ep-sh"><b class="ep-shT">¿Para cuándo lo dejas?</b>
    <div class="ep-stlist">${[[1, 'Mañana'], [3, 'En 3 días'], [7, 'En una semana']].map(([n, l]) => `<button onclick="epSnoozeSet(${n})"><i style="--c:#16161A"></i>${l}<span>${esc(dWeek(addDays(todayKey(), n)))}</span></button>`).join('')}</div></div>`);
}
function epSnoozeSet(n) {
  const key = draft?.key; if (!key) return epClose();
  const d = addDays(todayKey(), n); epClose();
  if (key.startsWith('r-')) { const r = rems().find(x => x.id === key.slice(2)); if (r) write(setDoc(privRef('empleo', r.id), { d }, { merge: true })); }
  else stPatch(snooze => { snooze[key] = d; });
  epToast(`Te lo recuerdo el ${dWeek(d)}`);
}
function epRem(id) {
  const r = id ? rems().find(x => x.id === id) : null;
  draft = { kind: 'rem', id: id || null, app: r?.app || (tab === 'app' ? cur : ''), src: r || {} };
  remSheet(true);
}
function remSheet(first) {
  const d = draft, r = d.src, act = apps().filter(isOpen).sort((x, y) => lastMove(y) < lastMove(x) ? -1 : 1).slice(0, 12);
  openEp(`<div class="ep-sh"><b class="ep-shT">${d.id ? 'Recordatorio' : 'Nuevo recordatorio'}</b>
    ${field('Qué', inp('epRT', r.t, 'Ej.: actualizar el LinkedIn', 'maxlength="100"'))}
    ${field('Cuándo', `<input type="date" class="ep-in" id="epRD" value="${esc(r.d || addDays(todayKey(), 1))}">`)}
    ${act.length ? field('De qué postulación (opcional)', `<div class="ep-chips wrap">${chip(!d.app, 'Ninguna', `epPick('app','')`)}${act.map(a => chip(d.app === a.id, esc(a.co), `epPick('app','${a.id}')`)).join('')}</div>`) : ''}
    <p class="ep-note">Sale en Agenda ese día y se queda hasta que lo marques como hecho. También te llega al teléfono a las 9:00.</p>
    <button class="ep-btn" onclick="epRemSave()">Guardar</button>
    ${d.id ? `${r.done ? `<button class="ep-btn ghost" onclick="epRemUndone()">Volver a pendiente</button>` : ''}<button class="ep-btn danger" onclick="epRemDel()">Borrar</button>` : ''}</div>`, !first);
  if (first && !d.id) setTimeout(() => $('epRT')?.focus(), 250);
}
function epRemSave() {
  const d = draft; if (!d) return;
  const t = val('epRT').trim(), day = val('epRD');
  if (!t) return epToast('Escribe qué'); if (!isDay(day)) return epToast('Elige el día');
  write(setDoc(privRef('empleo', d.id || newId('r')), { t: t.slice(0, 100), d: day, app: d.app || '', done: d.src.done || false, doneAt: d.src.doneAt || null, at: d.src.at || Date.now() }));
  epClose(); epToast(`Te lo recuerdo ${when(daysTo(day))}`);
}
function epRemUndone() { const d = draft; if (!d?.id) return; write(setDoc(privRef('empleo', d.id), { done: false, doneAt: null }, { merge: true })); epClose(); epToast('Vuelve a estar pendiente'); }
function epRemDel() {
  const r = rems().find(x => x.id === draft?.id); if (!r) return epClose();
  const { id, ...rest } = r; write(deleteDoc(privRef('empleo', id))); epClose();
  epToast('Recordatorio borrado', () => write(setDoc(privRef('empleo', id), rest)));
}

/* ---------- Ajustes: configuración y etapas ---------- */
const saveCfg = patch => { const c = cfg(); write(setDoc(privRef('empleo', 'cfg'), { stages: c.stages, gap: c.gap, goal: c.goal, fu: c.fu, cold: c.cold, detail: c.detail, me: c.me, mainCv: c.mainCv, ...patch, at: Date.now() }, { merge: true })); };
function epCfg(k, v) { saveCfg({ [k]: k === 'detail' ? !!v : Number(v) || 0 }); epToast('Listo'); }
function epMeSave() { saveCfg({ me: { name: val('epMeN').trim().slice(0, 60), tel: val('epMeT').trim().slice(0, 30), web: val('epMeW').trim().slice(0, 120) } }); epToast('Guardado'); }
function epStageEdit(id) {
  const s = id ? stages().find(x => x.id === id) : null;
  draft = { kind: 'stage', id: id || null, c: s?.c || 'teal', src: s || {} };
  stageEditSheet(true);
}
function stageEditSheet(first) {
  const d = draft, s = d.src, used = d.id ? apps().filter(a => a.stage === d.id).length : 0;
  openEp(`<div class="ep-sh"><b class="ep-shT">${d.id ? 'Etapa' : 'Nueva etapa'}</b>
    ${field('Nombre', inp('epSN', s.n, 'Ej.: Segunda entrevista', 'maxlength="30"'))}
    ${field('Color', `<div class="ep-colors">${Object.entries(COLS).map(([k, c]) => `<button class="${d.c === k ? 'on' : ''}" style="--c:${c}" onclick="epPick('c','${k}')" aria-label="${k}"></button>`).join('')}</div>`)}
    ${d.id ? '' : '<p class="ep-note">Las nuevas cuentan como «en proceso» y van antes de «Oferta».</p>'}
    <button class="ep-btn" onclick="epStageSave()">Guardar</button>
    ${d.id && !BASE_IDS.has(d.id) ? `<button class="ep-btn danger" onclick="epStageDel()" ${used ? 'disabled' : ''}>Borrar etapa</button>${used ? `<p class="ep-note">Tiene ${used} ${used === 1 ? 'postulación' : 'postulaciones'}: muévelas antes de borrarla.</p>` : ''}` : d.id ? '<p class="ep-note">Es de las que vienen de fábrica: puedes cambiarle el nombre y el color, no borrarla.</p>' : ''}</div>`, !first);
}
function epStageSave() {
  const d = draft; if (!d) return;
  const n = val('epSN').trim(); if (!n) return epToast('Ponle un nombre');
  let L = stages().map(x => ({ ...x }));
  if (d.id) L = L.map(x => x.id === d.id ? { ...x, n: n.slice(0, 30), c: d.c } : x);
  else { const i = L.findIndex(x => x.id === 'ofe'); L.splice(i < 0 ? L.length : i, 0, { id: newId('x'), n: n.slice(0, 30), c: d.c, k: 'act' }); }
  saveCfg({ stages: L }); epClose(); epToast('Etapa guardada');
}
function epStageDel() {
  const d = draft; if (!d?.id || BASE_IDS.has(d.id) || apps().some(a => a.stage === d.id)) return;
  saveCfg({ stages: stages().filter(x => x.id !== d.id) }); epClose(); epToast('Etapa borrada');
}

/* ---------- Llenar con IA (Worker /oferta) ---------- */
const AI_ERR = { 'old-worker': 'Falta pegar el servicio de avisos nuevo (versión 27) en Cloudflare.', 'no-ai': 'Falta activar la IA en Cloudflare (Workers AI con el nombre AI).', limit: 'Se acabó lo gratis de hoy. Mañana vuelve a funcionar.', 'no-worker': 'Falta configurar el servicio de avisos.', offline: 'Necesitas internet para esto.', ai: 'No pude leer esa oferta. Prueba pegando más texto.' };
function epAi() {
  const keep = draft ? { stage: draft.stage, src: draft.src, mode: draft.mode, cv: draft.cv, stars: draft.stars } : {};
  draft = { kind: 'ai', keep };
  openEp(`<div class="ep-sh"><b class="ep-shT">✨ Llenar con IA</b>
    <p class="ep-note">Copia el texto de la oferta (de LinkedIn, la página de la empresa o el correo) y pégalo aquí.</p>
    ${field('Texto de la oferta', `<textarea class="ep-in ep-ta" id="epAiT" rows="10" placeholder="Pega aquí la descripción del puesto…"></textarea>`)}
    ${field('Enlace (opcional)', inp('epAiL', '', 'https://…', 'inputmode="url" autocomplete="off"'))}
    <div id="epAiOut"></div>
    <button class="ep-btn" id="epAiGo" onclick="epAiGo()">Leer la oferta</button>
    <button class="ep-btn ghost" onclick="epNew()">Llenarla a mano</button>
    <p class="ep-note">El texto se manda a una inteligencia artificial solo para leerlo; no se guarda ahí. Revisa lo que llene.</p></div>`);
  setTimeout(() => $('epAiT')?.focus(), 250);
}
async function epAiGo() {
  const text = val('epAiT').trim(), link = val('epAiL').trim(), out = $('epAiOut'), btn = $('epAiGo');
  if (text.length < 40) return epToast('Pega más texto de la oferta');
  if (!navigator.onLine) return epToast(AI_ERR.offline);
  if (btn) { btn.disabled = true; btn.textContent = 'Leyendo…'; }
  if (out) out.innerHTML = '<p class="ep-note">Leyendo la oferta… puede tardar unos segundos.</p>';
  try {
    if (!PUSH?.url) throw new Error('no-worker');
    const r = await fetch(PUSH.url.replace(/\/$/, '') + '/oferta', { method: 'POST', headers: { Authorization: 'Bearer ' + await auth.currentUser.getIdToken(), 'Content-Type': 'application/json' }, body: JSON.stringify({ text: text.slice(0, 12000) }) });
    const d = await r.json().catch(() => ({}));
    if (r.status === 404) throw new Error('old-worker');
    if (!r.ok || !d.job) throw new Error(d.error || 'ai');
    const j = d.job, keep = draft?.keep || {};
    const notes = [j.summary, j.reqs?.length ? 'Requisitos:\n' + j.reqs.map(x => '• ' + x).join('\n') : ''].filter(Boolean).join('\n\n');
    const mode = MODES.find(m => norm(m) === norm(j.mode)) || '';
    const src = SRCS.find(s => norm(s) === norm(j.src)) || keep.src || '';
    draft = { id: null, stage: keep.stage || 'env', src, mode: mode || keep.mode || '', cv: keep.cv || mainCv(), stars: keep.stars || 0,
      pre: { co: j.company || '', role: j.role || '', place: j.place || '', sal: j.salary || '', link: link || j.link || '', cn: j.contact || '', cm: j.email || '', notes } };
    appSheet(true);
    epToast('Listo: revisa lo que llené');
  } catch (e) {
    console.error(e); warn('IA de ofertas falló', 'empleo: epAiGo', { msg: String(e.message || e).slice(0, 80) });
    if (out) out.innerHTML = `<p class="ep-note neg">😕 ${esc(AI_ERR[e.message] || AI_ERR.ai)}</p>`;
    if (btn) { btn.disabled = false; btn.textContent = 'Leer la oferta'; }
  }
}

/* ---------- Exportar a CSV ---------- */
function epCsv() {
  const A = apps(); if (!A.length) return epToast('Todavía no hay postulaciones');
  const q = v => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const head = ['Empresa', 'Puesto', 'Etapa', 'Enviada', 'Último movimiento', 'Por dónde', 'Modalidad', 'Lugar', 'Salario', 'Contacto', 'Correo', 'Teléfono', 'CV', 'Interés', 'Entrevistas', 'Próximo paso', 'Salario ofrecido', 'Enlace', 'Notas'];
  const rows = A.sort((x, y) => (y.sent || '') < (x.sent || '') ? -1 : 1).map(a => [a.co, a.role, stageOf(a.stage).n, a.sent || '', lastMove(a), a.src, a.mode, a.place, a.sal, a.cn, a.cm, a.ct, cvById(a.cv)?.n || '', a.stars || '',
    (a.ints || []).map(i => `${i.d}${i.h ? ' ' + i.h : ''} ${i.kind || ''}`.trim()).join(' | '), a.next ? `${a.next.t || ''} ${a.next.d || ''}`.trim() : '', a.offer?.sal || '', a.link, (a.notes || '').replace(/\r?\n/g, ' ')]);
  const csv = '﻿' + [head, ...rows].map(r => r.map(q).join(';')).join('\r\n');
  const name = `postulaciones-${todayKey()}.csv`, blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
  const f = new File([blob], name, { type: 'text/csv' });
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [f] })) return navigator.share({ files: [f], title: name }).catch(() => {});
  const x = document.createElement('a'); x.href = URL.createObjectURL(blob); x.download = name; document.body.appendChild(x); x.click(); x.remove();
  setTimeout(() => URL.revokeObjectURL(x.href), 2000); epToast('CSV descargado');
}

/* ---------- Navegación interna ---------- */
function epTab(t) { if (t !== tab) { enter = true; listQ = ''; } tab = t; if (sheetOpen()) epClose(); render(); const b = $('epBody'); if (b) b.scrollTop = 0; }
function epList(f) { listF = f; listV = 'list'; if (tab !== 'apps') epTab('apps'); else render(); }
function epView(v) { listV = v; render(); }
let qT = null;
function epQuery(v) { listQ = v; clearTimeout(qT); qT = setTimeout(render, 160); }
function epQF(f) { qF = f; render(); }
export function openEmpleo(t) { if (t) tab = t; enter = true; go('s-empleo'); }

onShow('s-empleo', () => { enter = true; render(); });
on('empleo settings', () => { syncSched(); if ($('s-empleo')?.classList.contains('active')) render(); });
// Al cambiar de día con la app abierta, los recordatorios cambian
document.addEventListener('visibilitychange', () => { if (!document.hidden && $('s-empleo')?.classList.contains('active')) { render(); syncSched(); } });

/* ---------- Administración → Pruebas: dársela a la pareja (con sus propios datos) ---------- */
export function empleoAdminCard() {
  if (!isOwner()) return '';
  const f = S.settings.features?.empleo || {}, pn = esc(nameOf(partnerUid()) || 'tu pareja');
  return `<div class="glass stack"><span class="label">🧭 Postulaciones</span>
    <label class="row" style="cursor:pointer"><span>Que ${pn} también tenga la suya</span><input type="checkbox" ${f.on ? 'checked' : ''} onchange="empleoShare(this.checked)" aria-label="Dar Postulaciones a tu pareja"></label>
    <p class="tiny muted" style="margin:0">${f.on ? `${pn} la tiene desde el ${esc(new Date(f.at).toLocaleDateString('es', { day: 'numeric', month: 'long' }))}. Cada uno ve solo lo suyo.`
      : `🔒 Ahora solo tú la tienes (Más → Postulaciones). Si se la das, ${pn} tendrá la suya vacía: no ve la tuya, ni tú la suya.`}</p>
    <button class="btn ghost small" onclick="go('s-empleo')">🧭 Abrir Postulaciones</button></div>`;
}
async function empleoShare(onv) {
  const pn = nameOf(partnerUid()) || 'tu pareja';
  if (!(await ask(onv ? `¿Darle Postulaciones a ${pn}? Le aparece en Más, vacía y con sus propios datos (no ve los tuyos).` : `¿Quitarle Postulaciones a ${pn}? Deja de verla en Más (no se borra nada).`, { ok: onv ? 'Dársela' : 'Quitarla' }))) return window.admRender?.();
  write(setDoc(coupleRef, { features: { empleo: { on: !!onv, at: Date.now(), by: uid() } } }, { merge: true }));
  if (onv && partnerUid()) notify('surprise', { title: '🧭 Nueva sección en Futari: Postulaciones', body: 'Lleva el control de tu búsqueda de trabajo (solo tú la ves)', url: './?open=postulaciones', tag: 'empleo-share' });
  setTimeout(() => window.admRender?.(), 150);
}

expose({ epTab, epBack, epClose, epUndo, epConfirmOk, epNew, epEdit, epSave, epDel, epOpen, epStar, epPick, epDup, epStage, epStageSet, epStageQuick,
  epInt, epIntSave, epIntDel, epNext, epNextSave, epNextClear, epNextDone, epNote, epNoteSave, epLogDel, epMail, epMailCv, epMailTpl, epMailCopy, epMailOpen, epMailShare, epMailDone,
  epTpl, epTplSave, epTplDel, epIns, epSeed, epSeedTpl, epSeedQs, epCv, epCvSave, epCvDel, epCvOpen, epCvShare, epCvMain, epCvF, epQ, epQSave, epQDel, epPractice, epOffer, epOfferSave,
  epRemDone, epSnooze, epSnoozeSet, epRem, epRemSave, epRemUndone, epRemDel, epCfg, epMeSave, epStageEdit, epStageSave, epStageDel, epAi, epAiGo, epCsv,
  epList, epView, epQuery, epQF, openEmpleo, empleoShare, empSub });
