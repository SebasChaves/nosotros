// 💼 Mi plata → configuración guiada (1.64.0): la primera vez (sin datos) se abre sola y lleva de la mano, paso a paso,
// con barra de avance: ingresos, cuentas, tarjetas, préstamos, gastos fijos, presupuesto sugerido y resumen. Cada paso se
// puede saltar. No guarda nada hasta «Guardar y empezar» (un solo lote); mientras tanto el borrador queda en el teléfono
// (localStorage futari-plata-intro-<uid>) por si se cierra la app. Se vuelve a abrir desde Mi plata → Ajustes; ahí lo que
// ya existe se muestra como «ya lo tienes» y solo se agrega lo nuevo. Ver docs/MIPLATA.md.
import { writeBatch } from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-firestore.js';
import { $, S, db, esc, paint, expose, write, privRef, todayKey } from './core.js';
import { cfg, loans, cards, fixes, crc, grp, num, newId, nextFrom, cardCut, mpToast, GRADS } from './plata.js';

const STEPS = [['hola', 'Hola'], ['ingresos', 'Ingresos'], ['cuentas', 'Cuentas'], ['tarjetas', 'Tarjetas'], ['prestamos', 'Préstamos'], ['fijos', 'Fijos'], ['presupuesto', 'Presupuesto'], ['listo', 'Listo']];
const ACC_OPTS = [['💵', 'Efectivo'], ['🏧', 'Débito'], ['🐷', 'Ahorros'], ['📲', 'SINPE Móvil'], ['💼', 'Cuenta de planilla'], ['💲', 'Cuenta en dólares']];
const FIX0 = [['alq', '🏠', 'Alquiler o hipoteca', 'casa', 1], ['luz', '💡', 'Luz', 'serv', 10], ['agua', '🚰', 'Agua', 'serv', 10], ['inet', '🌐', 'Internet', 'serv', 15],
  ['tel', '📱', 'Teléfono', 'serv', 15], ['strm', '📺', 'Streaming', 'subs', 5], ['gym', '🏋️', 'Gimnasio', 'salud', 1], ['seg', '🛡️', 'Seguro', 'otros', 1], ['bus', '🚌', 'Transporte', 'transp', 1]];
// Reparto sugerido de lo que queda libre (suma 1)
const SPLIT = { comida: .25, super: .2, transp: .12, gustos: .13, salud: .05, ropa: .05, regalos: .05, otros: .15 };
const KEY = () => `futari-plata-intro-${S.me?.uid}`;
let I = null, open = false, hideT = null;
// Al cerrar: se desvanece y luego se saca del todo (display: none), para que nunca quede encima a medio transparentar
const hide = () => { const el = $('mpIntro'); if (!el) return; el.classList.remove('show'); clearTimeout(hideT); hideT = setTimeout(() => { if (!open) el.classList.add('off'); }, 400); };

const fresh = () => {
  const c = cfg(), hasInc = fixes().some(f => f.t === 'i');
  return { step: 0, mode: hasInc ? 'ya' : 'm', amt: 0, day: 30, extra: [], accs: c.accs.map(a => a.n), accNew: [], cards: [], loans: [], fix: {}, fixNew: [], budget: Object.fromEntries(c.cats.filter(x => x.b).map(x => [x.id, x.b])), budTouched: false };
};
const saveDraft = () => { try { localStorage.setItem(KEY(), JSON.stringify(I)); } catch {} };
const loadDraft = () => { try { return JSON.parse(localStorage.getItem(KEY()) || 'null'); } catch { return null; } };
export const introOpen = () => open;
export const introSkipped = () => { try { return localStorage.getItem(KEY() + '-skip') === '1'; } catch { return false; } };

export function openIntro(restart = false) {
  I = (!restart && loadDraft()) || fresh();
  open = true; draw(true);
}
function closeIntro(skip) {
  open = false; hide();
  if (skip) try { localStorage.setItem(KEY() + '-skip', '1'); } catch {}
}
export function introBack() { if (!I) return closeIntro(); grab(); if (I.step > 0) { I.step--; saveDraft(); draw(true); } else closeIntro(true); }

/* ---------- Números del borrador ---------- */
const incMonth = () => (I.mode === 'm' ? I.amt : I.mode === 'q' ? I.amt * 2 : I.mode === 'v' ? I.amt : fixes().filter(f => f.t === 'i').reduce((s, f) => s + (f.amt || 0), 0))
  + I.extra.reduce((s, x) => s + x.amt, 0);
const fixedMonth = () => Object.values(I.fix).filter(f => f.on).reduce((s, f) => s + (f.amt || 0), 0) + I.fixNew.reduce((s, f) => s + f.amt, 0)
  + fixes().filter(f => f.t !== 'i').reduce((s, f) => s + (f.amt || 0), 0);
const loanMonth = () => I.loans.reduce((s, l) => s + l.cuota, 0) + loans().filter(l => l.bal > 0).reduce((s, l) => s + (l.cuota || 0), 0);
const freeMonth = () => incMonth() - fixedMonth() - loanMonth();
const round1k = n => Math.max(0, Math.round(n / 1000) * 1000);
function suggest() {
  const free = Math.max(0, freeMonth()), cats = cfg().cats.map(c => c.id), out = {};
  for (const [id, p] of Object.entries(SPLIT)) if (cats.includes(id)) out[id] = round1k(free * p * .9); // deja ~10 % sin repartir (imprevistos/ahorro)
  return out;
}

/* ---------- Leer lo escrito antes de repintar o cambiar de paso ---------- */
const v = id => $(id)?.value ?? '';
function grab() {
  if (!I) return;
  const st = STEPS[I.step][0];
  if (st === 'ingresos') { if ($('piAmt')) I.amt = num(v('piAmt')); if ($('piDay')) I.day = Number(v('piDay')) || 30; }
  if (st === 'fijos') for (const [k] of FIX0) if (I.fix[k]?.on) { I.fix[k].amt = num(v('piF-' + k)); I.fix[k].day = Number(v('piD-' + k)) || I.fix[k].day; }
  if (st === 'presupuesto') for (const c of cfg().cats) if ($('piB-' + c.id)) { const n = num(v('piB-' + c.id)); if (n !== (I.budget[c.id] || 0)) I.budTouched = true; I.budget[c.id] = n; }
}

/* ---------- Pintar ---------- */
const amtIn = (id, val, ph = '0') => `<div class="mp-amtin"><span>₡</span><input id="${id}" inputmode="numeric" autocomplete="off" placeholder="${ph}" value="${val ? grp(val) : ''}" oninput="mpFmt(this)"></div>`;
const dayOpts = (val, last = false) => Array.from({ length: 31 }, (_, i) => `<option value="${i + 1}" ${Number(val) === i + 1 ? 'selected' : ''}>${last && i === 30 ? 'Último día' : i + 1}</option>`).join('');
const f = (label, inner, hint = '') => `<label class="mp-f"><span>${label}</span>${inner}${hint ? `<small class="mp-hint">${hint}</small>` : ''}</label>`;
const had = list => list.length ? `<div class="pi-had"><span>Ya tienes</span>${list.map(t => `<i>${esc(t)}</i>`).join('')}</div>` : '';

function draw(reset) {
  const el = $('mpIntro'); if (!el || !I) return;
  const [st] = STEPS[I.step], last = I.step === STEPS.length - 1, pct = Math.round(I.step / (STEPS.length - 1) * 100);
  if (reset) $('mpIntroBody').innerHTML = '';
  $('mpIntroTop').innerHTML = `<button class="pi-x" onclick="piClose()" aria-label="Cerrar">✕</button>
    <div class="pi-prog"><i style="width:${pct}%"></i></div><span class="pi-count">${I.step ? `Paso ${I.step} de ${STEPS.length - 1}` : ''}</span>`;
  paint('mpIntroBody', `<div class="pi-step ${reset ? 'pi-in' : ''}">${({ hola, ingresos, cuentas, tarjetas, prestamos, fijos, presupuesto, listo }[st])()}</div>`);
  $('mpIntroFoot').innerHTML = st === 'hola' ? `<button class="mp-btn pi-go" onclick="piNext()">Empezar</button><button class="mp-btn ghost" onclick="piClose(true)">Ahora no, lo hago a mano</button>`
    : last ? `<button class="mp-btn pi-go" onclick="piSave()">Guardar y empezar</button><button class="mp-btn ghost" onclick="piPrev()">Atrás</button>`
    : `<div class="pi-nav"><button class="mp-btn ghost" onclick="piPrev()">Atrás</button><button class="mp-btn pi-go" onclick="piNext()">${skipLabel(st)}</button></div>`;
  clearTimeout(hideT); el.classList.remove('off'); el.classList.add('show');
  if (reset) el.querySelector('.pi-body').scrollTop = 0;
  // Al escribir, «Saltar este paso» pasa a «Siguiente»
  $('mpIntroBody').oninput = () => { grab(); const b = document.querySelector('#mpIntroFoot .pi-nav .pi-go'); if (b) b.textContent = skipLabel(STEPS[I.step][0]); };
}
// «Siguiente» o «Saltar» según si el paso tiene algo
function skipLabel(st) {
  const empty = { ingresos: I.mode !== 'ya' && !I.amt && !I.extra.length, tarjetas: !I.cards.length, prestamos: !I.loans.length, fijos: !Object.values(I.fix).some(x => x.on) && !I.fixNew.length }[st];
  return empty ? 'Saltar este paso' : 'Siguiente';
}
function hola() {
  return `<div class="pi-hero"><div class="pi-orb"><span>₡</span></div>
    <h3 class="pi-h">Pongamos tu plata en orden</h3>
    <p class="pi-p">En unos 3 minutos dejamos listo lo importante. Cada paso se puede saltar y todo se cambia después.</p></div>
    <ul class="pi-list">
      <li><b>💼 Lo que te entra</b><span>Salario e ingresos fijos</span></li>
      <li><b>💳 Tus tarjetas</b><span>Corte, pago y lo que debes</span></li>
      <li><b>🏦 Tus préstamos</b><span>Saldo, cuota y cuántas faltan</span></li>
      <li><b>🧾 Lo fijo del mes</b><span>Alquiler, luz, internet…</span></li>
      <li><b>🎯 Un presupuesto</b><span>Sugerido con lo que te queda libre</span></li>
    </ul>
    <p class="pi-lock">🔒 Solo tú lo ves. No se mezcla con Gastos de Futari.</p>`;
}
function ingresos() {
  const ex = fixes().filter(x => x.t === 'i');
  const modes = [...(ex.length ? [['ya', 'Ya lo tengo']] : []), ['m', 'Una vez al mes'], ['q', 'Por quincena'], ['v', 'Varía']];
  return `<h3 class="pi-h">¿Cómo te pagan?</h3><p class="pi-p">Con esto Mi plata sabe con cuánto cuentas cada mes y te avisa cuando entra.</p>
    ${had(ex.map(x => `${x.n} · ${crc(x.amt)} el ${x.day}`))}
    <div class="pi-seg">${modes.map(([k, t]) => `<button class="${I.mode === k ? 'on' : ''}" onclick="piMode('${k}')">${t}</button>`).join('')}</div>
    ${I.mode === 'm' ? `<div class="mp-row gap">${f('Salario (lo que te cae)', amtIn('piAmt', I.amt))}${f('Día', `<select class="mp-sel" id="piDay">${dayOpts(I.day, true)}</select>`)}</div>`
      : I.mode === 'q' ? `${f('Lo que te cae cada quincena', amtIn('piAmt', I.amt), 'Se anotan dos: el 15 y el último día del mes.')}`
      : I.mode === 'v' ? `${f('Más o menos, ¿cuánto te entra al mes?', amtIn('piAmt', I.amt), 'Solo para sugerirte un presupuesto; los ingresos los anotas cuando lleguen.')}` : ''}
    <div class="pi-sub"><b>Otros ingresos fijos</b><span>Alquiler que cobras, pensión, un trabajo extra…</span></div>
    ${I.extra.map((x, i) => `<div class="pi-item"><span>✨ ${esc(x.n)} · ${crc(x.amt)} el ${x.day}</span><button onclick="piDel('extra',${i})" aria-label="Quitar">✕</button></div>`).join('')}
    <div class="pi-mini"><input class="mp-in" id="piXN" placeholder="Nombre" maxlength="40" data-fresh>${amtIn('piXA', null)}<select class="mp-sel" id="piXD" data-fresh>${dayOpts(1, true)}</select><button class="mp-chip pri" onclick="piAddExtra()">＋ Agregar</button></div>`;
}
function cuentas() {
  const names = new Set(I.accs), all = [...ACC_OPTS, ...I.accNew.map(n => ['🏦', n]), ...cfg().accs.filter(a => !ACC_OPTS.some(o => o[1] === a.n)).map(a => [a.e, a.n])];
  const seen = new Set(), list = all.filter(([, n]) => !seen.has(n) && seen.add(n));
  return `<h3 class="pi-h">¿De dónde sale tu plata?</h3><p class="pi-p">Marca las cuentas que usas. Al anotar un gasto eliges con cuál pagaste, y puedes ver los movimientos de cada una.</p>
    <div class="pi-tiles">${list.map(([e, n], i) => `<button class="pi-tile ${names.has(n) ? 'on' : ''}" onclick="piAcc(${i})"><span>${e}</span>${esc(n)}<i>✓</i></button>`).join('')}</div>
    <div class="pi-mini two"><input class="mp-in" id="piAN" placeholder="Otra cuenta (ej.: Ahorros BCR)" maxlength="30" data-fresh><button class="mp-chip pri" onclick="piAddAcc()">＋ Agregar</button></div>
    <p class="mp-note">Las tarjetas de crédito van en el paso siguiente.</p>`;
}
function tarjetas() {
  const keys = Object.keys(GRADS);
  return `<h3 class="pi-h">Tus tarjetas de crédito</h3><p class="pi-p">Con el día de corte y el de pago, Mi plata te dice cuánto pagar y te avisa antes. Lo que compres con la tarjeta se suma solo.</p>
    ${had(cards().map(c => c.n))}
    ${I.cards.map((c, i) => { const [a, b] = GRADS[c.color] || GRADS.indigo; return `<div class="mp-cc sm" style="--g1:${a};--g2:${b}"><div class="mp-cc-top"><b>${esc(c.n)}</b><button class="pi-ccx" onclick="piDel('cards',${i})" aria-label="Quitar">✕</button></div>
      <div class="mp-cc-mid"><small>Debes</small><div>${crc(c.bal0 + c.cyc0)}</div></div><div class="mp-cc-bot"><span><small>Corte</small>${c.cut}</span><span><small>Pago</small>${c.due}</span>${c.limit ? `<span><small>Límite</small>${crc(c.limit)}</span>` : ''}</div></div>`; }).join('')}
    <div class="pi-form"><b>${I.cards.length ? 'Agregar otra' : 'Agregar una tarjeta'}</b>
      ${f('Nombre', '<input class="mp-in" id="piCN" maxlength="40" placeholder="Ej.: Visa BAC" data-fresh>')}
      <div class="mp-row gap">${f('Día de corte', `<select class="mp-sel" id="piCC" data-fresh>${dayOpts(15)}</select>`)}${f('Día de pago', `<select class="mp-sel" id="piCP" data-fresh>${dayOpts(2)}</select>`)}</div>
      ${f('Lo que debes del último corte', amtIn('piCB', null), 'Lo que dice tu estado de cuenta que tienes que pagar (0 si ya lo pagaste).')}
      ${f('Lo que llevas gastado desde el corte', amtIn('piCY', null))}
      ${f('Límite (opcional)', amtIn('piCL', null))}
      <div class="pi-colors" id="piCols">${keys.map((k, i) => `<button class="${(I.cardColor || 'indigo') === k ? 'on' : ''}" style="--g1:${GRADS[k][0]};--g2:${GRADS[k][1]}" onclick="piColor('${k}')" aria-label="Color ${i + 1}"></button>`).join('')}</div>
      <button class="mp-btn soft" onclick="piAddCard()">＋ Agregar tarjeta</button></div>`;
}
function prestamos() {
  return `<h3 class="pi-h">Tus préstamos</h3><p class="pi-p">Cada vez que pagues una cuota el saldo baja solo, y ves cuántas cuotas te faltan y cuándo terminas.</p>
    ${had(loans().filter(l => l.bal > 0).map(l => l.n))}
    ${I.loans.map((l, i) => `<div class="pi-item big"><span><b>🏦 ${esc(l.n)}</b><small>Saldo ${crc(l.bal)} · cuota ${crc(l.cuota)} el ${l.day}${l.abono ? ` · baja ${crc(l.abono)}` : ''}</small></span><button onclick="piDel('loans',${i})" aria-label="Quitar">✕</button></div>`).join('')}
    <div class="pi-form"><b>${I.loans.length ? 'Agregar otro' : 'Agregar un préstamo'}</b>
      ${f('Nombre', '<input class="mp-in" id="piLN" maxlength="40" placeholder="Ej.: Préstamo personal BN" data-fresh>')}
      ${f('Saldo que debes hoy', amtIn('piLB', null))}
      <div class="mp-row gap">${f('Cuota mensual', amtIn('piLC', null))}${f('Día de pago', `<select class="mp-sel" id="piLD" data-fresh>${dayOpts(1)}</select>`)}</div>
      ${f('De la cuota, cuánto baja el saldo (opcional)', amtIn('piLA', null, 'Igual a la cuota'), 'Si la cuota trae intereses o seguros, pon solo lo que amortiza (sale en el estado del préstamo).')}
      <button class="mp-btn soft" onclick="piAddLoan()">＋ Agregar préstamo</button></div>`;
}
function fijos() {
  return `<h3 class="pi-h">Lo fijo de cada mes</h3><p class="pi-p">Toca lo que pagas todos los meses y pon cuánto y qué día. Salen solos en Pagos, con su aviso.</p>
    ${had(fixes().filter(x => x.t !== 'i').map(x => x.n))}
    <div class="pi-fix">${FIX0.map(([k, e, n, , d]) => { const x = I.fix[k]; return `<div class="pi-fx ${x?.on ? 'on' : ''}"><button class="pi-fxh" onclick="piFix('${k}')"><span>${e}</span><b>${n}</b><i>${x?.on ? '✓' : '＋'}</i></button>
      ${x?.on ? `<div class="mp-row gap">${amtIn('piF-' + k, x.amt)}<select class="mp-sel" id="piD-${k}" aria-label="Día">${dayOpts(x.day || d)}</select></div>` : ''}</div>`; }).join('')}</div>
    ${I.fixNew.map((x, i) => `<div class="pi-item"><span>🧾 ${esc(x.n)} · ${crc(x.amt)} el ${x.day}</span><button onclick="piDel('fixNew',${i})" aria-label="Quitar">✕</button></div>`).join('')}
    <div class="pi-mini"><input class="mp-in" id="piON" placeholder="Otro (ej.: Colegio)" maxlength="40" data-fresh>${amtIn('piOA', null)}<select class="mp-sel" id="piOD" data-fresh>${dayOpts(1)}</select><button class="mp-chip pri" onclick="piAddFix()">＋</button></div>`;
}
function presupuesto() {
  const inc = incMonth(), fx = fixedMonth(), ln = loanMonth(), free = inc - fx - ln, cats = cfg().cats.filter(c => c.id !== 'prest');
  if (!I.budTouched && !Object.keys(I.budget).length) I.budget = suggest();
  const tot = cats.reduce((s, c) => s + (I.budget[c.id] || 0), 0), left = free - tot;
  return `<h3 class="pi-h">Tu presupuesto del mes</h3>
    ${inc ? `<div class="pi-flow"><div><span>Te entra</span><b class="pos">${crc(inc)}</b></div><div><span>Fijos</span><b>−${crc(fx)}</b></div><div><span>Préstamos</span><b>−${crc(ln)}</b></div><div class="tot"><span>Libre</span><b class="${free < 0 ? 'neg' : ''}">${crc(free)}</b></div></div>
      <p class="pi-p">${free > 0 ? 'Te sugiero cómo repartir lo libre (dejando un poco para imprevistos o ahorro). Cámbialo a tu gusto: es lo máximo que quieres gastar al mes en cada cosa.' : 'Lo fijo y los préstamos se comen todo lo que te entra: ojo ahí. Puedes poner topes igual.'}</p>`
      : '<p class="pi-p">Sin ingresos no puedo sugerirte montos, pero puedes poner topes a mano (o saltar este paso).</p>'}
    <div class="pi-bud">${cats.map(c => `<label class="pi-b"><span>${c.e} ${esc(c.n)}</span>${amtIn('piB-' + c.id, I.budget[c.id] || null, 'Sin tope')}</label>`).join('')}</div>
    ${inc ? `<div class="pi-left ${left < 0 ? 'neg' : ''}">${left >= 0 ? `Te quedan sin repartir <b>${crc(left)}</b> al mes` : `Te pasas por <b>${crc(-left)}</b> de lo libre`}</div>
      <button class="mp-btn ghost" onclick="piSuggest()">↺ Volver a la sugerencia</button>` : ''}`;
}
function listo() {
  const inc = incMonth(), cats = cfg().cats, budN = cats.filter(c => I.budget[c.id]).length;
  const row = (e, t, s) => `<li><span>${e}</span><b>${t}</b><small>${s}</small></li>`;
  const fixOn = FIX0.filter(([k]) => I.fix[k]?.on).map(([, , n]) => n).concat(I.fixNew.map(x => x.n));
  return `<div class="pi-hero"><div class="pi-orb ok"><span>✓</span></div><h3 class="pi-h">¡Casi listo!</h3><p class="pi-p">Esto es lo que vamos a guardar:</p></div>
    <ul class="pi-sum">
      ${row('💼', 'Ingresos', I.mode === 'ya' ? 'Los que ya tenías' + (I.extra.length ? ` + ${I.extra.length} más` : '') : inc ? `${crc(inc)} al mes${I.mode === 'v' ? ' (aprox.)' : ''}` : 'Sin ingresos fijos')}
      ${row('🏧', 'Cuentas', I.accs.join(', ') || '—')}
      ${row('💳', 'Tarjetas', I.cards.length ? I.cards.map(c => c.n).join(', ') : 'Ninguna nueva')}
      ${row('🏦', 'Préstamos', I.loans.length ? I.loans.map(l => l.n).join(', ') : 'Ninguno nuevo')}
      ${row('🧾', 'Gastos fijos', fixOn.length ? fixOn.join(', ') : 'Ninguno nuevo')}
      ${row('🎯', 'Presupuesto', budN ? `${budN} ${budN === 1 ? 'categoría' : 'categorías'} con tope` : 'Sin topes')}
    </ul>
    <p class="mp-note">Todo se puede cambiar después en Deudas, Pagos y Ajustes.</p>`;
}

/* ---------- Acciones ---------- */
const piNext = () => { grab(); if (I.step < STEPS.length - 1) { I.step++; saveDraft(); draw(true); } };
const piPrev = () => introBack();
const piClose = skip => { grab(); saveDraft(); closeIntro(skip === true); if (skip === true) mpToast('Cuando quieras: Ajustes → Configuración guiada'); };
const redraw = () => { saveDraft(); draw(false); };
// Vacía el formulario de «agregar» después de agregar (paint conserva lo escrito)
const clear = (...ids) => ids.forEach(id => { const e = $(id); if (e) e.value = ''; });
function piMode(k) { grab(); I.mode = k; redraw(); }
function piDel(list, i) { grab(); I[list].splice(i, 1); redraw(); }
function piAddExtra() {
  grab(); const n = v('piXN').trim(), amt = num(v('piXA'));
  if (!n || !amt) return mpToast('Pon el nombre y el monto');
  I.extra.push({ n: n.slice(0, 40), amt, day: Number(v('piXD')) || 1 }); redraw(); clear('piXN', 'piXA');
}
function piAcc(i) {
  grab();
  const all = [...ACC_OPTS, ...I.accNew.map(n => ['🏦', n]), ...cfg().accs.filter(a => !ACC_OPTS.some(o => o[1] === a.n)).map(a => [a.e, a.n])];
  const seen = new Set(), list = all.filter(([, n]) => !seen.has(n) && seen.add(n)), n = list[i]?.[1]; if (!n) return;
  I.accs = I.accs.includes(n) ? I.accs.filter(x => x !== n) : [...I.accs, n]; redraw();
}
function piAddAcc() { grab(); const n = v('piAN').trim(); if (!n) return mpToast('Escribe el nombre'); if (!I.accNew.includes(n)) I.accNew.push(n.slice(0, 30)); if (!I.accs.includes(n)) I.accs.push(n.slice(0, 30)); redraw(); clear('piAN'); }
function piColor(k) { I.cardColor = k; document.querySelectorAll('#piCols button').forEach((b, i) => b.classList.toggle('on', Object.keys(GRADS)[i] === k)); }
function piAddCard() {
  grab(); const n = v('piCN').trim(); if (!n) return mpToast('Ponle un nombre a la tarjeta');
  I.cards.push({ n: n.slice(0, 40), cut: Number(v('piCC')) || 15, due: Number(v('piCP')) || 2, bal0: num(v('piCB')), cyc0: num(v('piCY')), limit: num(v('piCL')) || null, color: I.cardColor || 'indigo' });
  I.cardColor = Object.keys(GRADS)[I.cards.length % 6]; redraw(); clear('piCN', 'piCB', 'piCY', 'piCL'); mpToast('Tarjeta agregada ✓');
}
function piAddLoan() {
  grab(); const n = v('piLN').trim(), bal = num(v('piLB')), cuota = num(v('piLC'));
  if (!n) return mpToast('Ponle un nombre al préstamo'); if (!cuota) return mpToast('Escribe la cuota');
  I.loans.push({ n: n.slice(0, 40), bal, cuota, day: Number(v('piLD')) || 1, abono: num(v('piLA')) || null }); redraw(); clear('piLN', 'piLB', 'piLC', 'piLA'); mpToast('Préstamo agregado ✓');
}
function piFix(k) { grab(); const d = FIX0.find(x => x[0] === k); const x = I.fix[k] || { amt: 0, day: d[4] }; x.on = !x.on; I.fix[k] = x; redraw(); if (x.on) setTimeout(() => $('piF-' + k)?.focus(), 60); }
function piAddFix() {
  grab(); const n = v('piON').trim(), amt = num(v('piOA'));
  if (!n || !amt) return mpToast('Pon el nombre y el monto');
  I.fixNew.push({ n: n.slice(0, 40), amt, day: Number(v('piOD')) || 1 }); redraw(); clear('piON', 'piOA');
}
function piSuggest() { grab(); I.budget = suggest(); I.budTouched = false; redraw(); }

function piSave() {
  grab();
  const c = cfg(), b = writeBatch(db), now = Date.now(), ref = id => privRef('plata', id);
  // Cuentas: las marcadas (las que ya existían conservan su id; las demás se crean)
  const accs = I.accs.map((n, i) => c.accs.find(a => a.n === n) || { id: 'a' + now.toString(36) + i, e: (ACC_OPTS.find(o => o[1] === n) || ['🏦'])[0], n });
  const accsF = accs.length ? accs : c.accs, acc0 = (accsF.find(a => /débito|planilla/i.test(a.n)) || accsF[0])?.id || null;
  const cats = c.cats.map(x => ({ ...x, b: I.budget[x.id] || 0 }));
  b.set(ref('cfg'), { cats, incs: c.incs, accs: accsF, warn: c.warn, car: c.car, carAcc: c.carAcc, avgInc: I.mode === 'v' ? I.amt : null, setupAt: now, at: now }, { merge: true });
  let k = 0; const id = p => `${p}-${(now + k++).toString(36)}${Math.random().toString(36).slice(2, 5)}`;
  const fix = (t, n, amt, day, cat, e) => b.set(ref(id('f')), { t, n, e, amt, day, cat, acc: acc0, from: nextFrom(day), at: now });
  if (I.mode === 'm' && I.amt) fix('i', 'Salario', I.amt, I.day, 'salario', '💼');
  if (I.mode === 'q' && I.amt) { fix('i', 'Salario (1.ª quincena)', I.amt, 15, 'salario', '💼'); fix('i', 'Salario (2.ª quincena)', I.amt, 31, 'salario', '💼'); }
  for (const x of I.extra) fix('i', x.n, x.amt, x.day, 'extra', '✨');
  for (const [key, e, n, cat, d] of FIX0) { const x = I.fix[key]; if (x?.on && x.amt) fix('g', n, x.amt, x.day || d, c.cats.some(y => y.id === cat) ? cat : 'otros', e); }
  for (const x of I.fixNew) fix('g', x.n, x.amt, x.day, 'otros', '🧾');
  for (const x of I.cards) b.set(ref(id('c')), { n: x.n, e: '💳', cut: x.cut, due: x.due, limit: x.limit, color: x.color, bal0: x.bal0, cyc0: x.cyc0, balTs: now, cutAt: cardCut({ cut: x.cut }), from: todayKey().slice(0, 7), at: now });
  for (const x of I.loans) b.set(ref(id('l')), { n: x.n, e: '🏦', bal: x.bal, orig: x.bal, cuota: x.cuota, abono: x.abono, day: x.day, from: nextFrom(x.day), at: now });
  write(b.commit());
  try { localStorage.removeItem(KEY()); localStorage.setItem(KEY() + '-skip', '1'); } catch {}
  open = false; $('mpIntro')?.classList.add('done');
  setTimeout(() => { hide(); $('mpIntro')?.classList.remove('done'); window.mpTab?.('home'); mpToast('¡Listo! Tu plata ya está en orden 🎉'); }, 650);
}

expose({ piNext, piPrev, piClose, piMode, piDel, piAddExtra, piAcc, piAddAcc, piColor, piAddCard, piAddLoan, piFix, piAddFix, piSuggest, piSave });
