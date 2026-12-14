// 📊 Reportes del carro (1.57.0; ampliados en 1.59.0): pantalla completa (como los gráficos de Gastos, mismas barras y
// colores) desde Carro. Solo los ve el dueño del carro (carMine). Solo lee lo guardado: los gastos del carro (expenses
// con car o ⛽, más el historial importado), los servicios y la ficha. No guarda nada.
// - Cuánto cuesta tener el carro al mes: gasolina (promedio de 90 días), cuota, pagos anuales con su monto repartido en
//   12 (marchamo, RTV y seguro; el seguro no si viene en la cuota), taller y otros de los últimos 12 meses.
// - Mes a mes (12): «Costo real» reparte marchamo, RTV, seguro y licencia en los 12 meses desde que se pagan.
// - Combustible (este año / 12 meses / todo): costo, volumen, precio, rendimiento y costo por km con mínimos y máximos.
// - Rutina: km y días entre tanqueadas, autonomía estimada, proyección del mes y % de llenas.
// - ¿Qué tal rinde?: contra el consumo oficial (manual) y el rango APROXIMADO del tipo de carro (SEGMENTS en car.js).
// - Gráficos de línea del rendimiento y del precio del litro, gasolineras, préstamo y ¿en qué se va?. Ver docs/CARRO.md.
import { $, S, esc, expose, syncBack, fmtMoney, todayKey, dayKey, parseDate, plural, daysBetween, today, warn, toast, loadPhotos } from './core.js';
import { columns, table, MES } from './money-charts.js';
import { carSpends, repKind, efficiency, nextFuel, kmBetween, fuelings, loanInfo, carName, carCfg, carMine, effTxt, effVal, effUnit, SEGMENTS } from './car.js';

const KINDS = [['gas', '⛽ Gasolina'], ['cuota', '🏦 Cuota'], ['taller', '🔧 Taller'], ['anual', '🧾 Pagos anuales'], ['otro', '🚗 Otros']];
const kName = k => KINDS.find(x => x[0] === k)?.[1] || k;
const monthKey = (k, n = 0) => { const d = parseDate(k.slice(0, 7) + '-01'); d.setMonth(d.getMonth() + n); return dayKey(d).slice(0, 7); };
const shift = (k, n) => { const d = parseDate(k); d.setDate(d.getDate() + n); return dayKey(d); };
const mLabel = mk => `${MES[Number(mk.slice(5)) - 1]} ${mk.slice(0, 4)}`;
const num1 = n => (Math.round(n * 10) / 10).toLocaleString('es', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const kmTxt = n => `${Math.round(n).toLocaleString('es')} km`;
const fDay = k => { const d = parseDate(k); return `${d.getDate()} ${MES[d.getMonth()]}${d.getFullYear() !== today().getFullYear() ? ' ' + String(d.getFullYear()).slice(2) : ''}`; };
const sum = (list, f = e => e.amount) => list.reduce((s, e) => s + (Number(f(e)) || 0), 0);
const avgEff = list => list.length ? sum(list, x => x.km) / sum(list, x => x.l) : 0;

/* ---------- Datos ---------- */
// Lo de cada mes: { gas, cuota, taller, anual, otro, total }. real = el anual repartido en 12 meses desde su pago.
function monthData(mk, real) {
  const out = { gas: 0, cuota: 0, taller: 0, anual: 0, otro: 0 };
  for (const e of carSpends()) {
    const k = repKind(e), em = (e.date || '').slice(0, 7); if (!em) continue;
    if (k === 'anual' && real) { if (em <= mk && monthKey(em + '-01', 11) >= mk) out.anual += e.amount / 12; }
    else if (em === mk) out[k] += e.amount;
  }
  out.total = Object.values(out).reduce((a, b) => a + b, 0);
  return out;
}
function byKind(period) {
  const tk = todayKey(), y = tk.slice(0, 4), m = tk.slice(0, 7);
  const list = carSpends().filter(e => e.date && (period === 'mes' ? e.date.startsWith(m) : period === 'anio' ? e.date.startsWith(y) : true));
  const total = sum(list), sums = {};
  for (const e of list) sums[repKind(e)] = (sums[repKind(e)] || 0) + e.amount;
  return { total, rows: KINDS.map(([k]) => ({ k, v: sums[k] || 0 })).filter(r => r.v > 0).sort((a, b) => b.v - a.v) };
}
// Cuánto cuesta tener el carro un mes normal (no lo que pasó este mes)
function costModel() {
  const tk = todayKey(), c = carCfg() || {}, L = loanInfo(), y1 = shift(tk, -365), d90 = shift(tk, -90);
  const sp = carSpends().filter(e => e.date);
  const firstGas = fuelings()[0]?.date, gasDays = firstGas ? Math.min(90, Math.max(1, daysBetween(parseDate(firstGas > d90 ? firstGas : d90), today()) + 1)) : 0;
  const gas = gasDays ? sum(sp.filter(e => repKind(e) === 'gas' && e.date > d90)) / gasDays * 30.4 : 0;
  const cuota = L?.next ? L.cuota : 0;
  // Pagos anuales con su monto aproximado (la licencia no: dura varios años)
  const anual = ['marchamo', 'rtv', 'seguro'].filter(k => !(k === 'seguro' && L?.ins)).reduce((s, k) => s + (Number(c.dueAmt?.[k]) || 0), 0) / 12;
  const months12 = Math.max(1, Math.min(12, firstSpendMonths()));
  const taller = sum(sp.filter(e => repKind(e) === 'taller' && e.date > y1)) / months12, otro = sum(sp.filter(e => repKind(e) === 'otro' && e.date > y1)) / months12;
  const rows = [['⛽ Gasolina', gas, 'promedio de los últimos 90 días'], ['🏦 Cuota', cuota, L?.ins ? 'trae el seguro' : ''], ['🧾 Marchamo, RTV y seguro', anual, 'el monto de cada uno ÷ 12'],
    ['🔧 Taller', taller, 'promedio de 12 meses'], ['🚗 Otros', otro, 'promedio de 12 meses']].filter(r => r[1] > 0);
  const missing = ['marchamo', 'rtv', ...(L?.ins ? [] : ['seguro'])].filter(k => c.due?.[k] && !c.dueAmt?.[k]);
  return { rows, total: sum(rows, r => r[1]), missing };
}
// Cuántos meses hay de datos (para promediar el taller sin inventar meses vacíos al principio)
function firstSpendMonths() { const d = carSpends().map(e => e.date).filter(Boolean).sort()[0]; return d ? Math.ceil((daysBetween(parseDate(d), today()) + 1) / 30.4) : 1; }
// Resumen de combustible de un periodo
function fuelStats(period) {
  const tk = todayKey(), from = period === 'mes' ? tk.slice(0, 7) + '-01' : period === 'anio' ? tk.slice(0, 4) + '-01-01' : period === '12m' ? shift(tk, -365) : '0000';
  const fl = fuelings().filter(f => f.date >= from), eff = efficiency().filter(x => x.date >= from), priced = fl.filter(f => Number(f.car?.l) > 0);
  const lit = sum(fl, f => f.car?.l), cost = sum(fl), days = fl.length ? daysBetween(parseDate(fl[0].date), today()) + 1 : 0, km = kmBetween(from === '0000' ? '0000-01-01' : from, tk);
  const ppl = priced.map(f => f.amount / f.car.l), cpk = eff.map(x => x.cost / x.km);
  return { n: fl.length, cost, lit, days, km, perDay: days ? cost / days : 0, perKm: km ? cost / km : 0, litPer: fl.length ? lit / fl.length : 0, litDay: days ? lit / days : 0,
    ppl: priced.length ? sum(priced) / sum(priced, f => f.car.l) : 0, pplMin: ppl.length ? Math.min(...ppl) : 0, pplMax: ppl.length ? Math.max(...ppl) : 0,
    eff: avgEff(eff), effMin: eff.length ? Math.min(...eff.map(x => x.kmpl)) : 0, effMax: eff.length ? Math.max(...eff.map(x => x.kmpl)) : 0, effLast: eff.length ? eff[eff.length - 1].kmpl : 0,
    cpk: cpk.length ? sum(eff, x => x.cost) / sum(eff, x => x.km) : 0, cpkMin: cpk.length ? Math.min(...cpk) : 0, cpkMax: cpk.length ? Math.max(...cpk) : 0, cpkLast: cpk.length ? cpk[cpk.length - 1] : 0,
    full: fl.length ? fl.filter(f => f.car?.full !== false).length / fl.length : 0 };
}
// Rutina: km y días entre tanqueadas (últimas 10)
function routine() {
  const fl = fuelings(), withKm = fl.filter(f => f.car?.km).slice(-11), kmGaps = withKm.slice(1).map((f, i) => f.car.km - withKm[i].car.km).filter(x => x > 0);
  const nf = nextFuel(), eff = avgEff(efficiency().slice(-6)), tank = carCfg()?.tank || 0, d90 = shift(todayKey(), -90);
  const recent = fl.filter(f => f.date > d90), first = recent[0]?.date, days = first ? Math.max(1, daysBetween(parseDate(first), today()) + 1) : 0;
  return { kmEvery: kmGaps.length ? sum(kmGaps, x => x) / kmGaps.length : 0, every: nf?.every || 0, next: nf?.date, range: tank && eff ? tank * eff : 0, month: days ? sum(recent) / days * 30.4 : 0,
    full: fl.length ? fl.filter(f => f.car?.full !== false).length / fl.length : 0 }; // la rutina es de siempre, no del periodo de Combustible
}
const yearFrom = () => monthKey(todayKey(), -11) + '-01';

/* ---------- Gráfico de línea (rendimiento y precio): mismo estilo que las barras de Gastos ---------- */
const W = 340, H = 170, PL = 34, PR = 8, PT = 12, PB = 24;
function lineChart(id, pts, { avg = 0, fmt = v => num1(v) } = {}) {
  if (pts.length < 2) return '';
  const vs = pts.map(p => p.v), lo0 = Math.min(...vs, avg || Infinity), hi0 = Math.max(...vs, avg || 0), pad = (hi0 - lo0) * 0.12 || hi0 * 0.1 || 1;
  const lo = Math.max(0, lo0 - pad), hi = hi0 + pad, iw = W - PL - PR, ih = H - PT - PB;
  const x = i => PL + (pts.length === 1 ? iw / 2 : i / (pts.length - 1) * iw), y = v => PT + ih - (v - lo) / (hi - lo) * ih;
  const ticks = [lo, (lo + hi) / 2, hi].map(t => `<line x1="${PL}" x2="${W - PR}" y1="${y(t)}" y2="${y(t)}" class="vz-grid"/><text x="${PL - 5}" y="${y(t) + 3.5}" class="vz-ax" text-anchor="end">${fmt(t)}</text>`).join('');
  const path = pts.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.v).toFixed(1)}`).join('');
  const area = `${path}L${x(pts.length - 1).toFixed(1)},${PT + ih}L${x(0).toFixed(1)},${PT + ih}Z`;
  const every = Math.ceil(pts.length / 5), labels = pts.map((p, i) => (i % every === 0 || i === pts.length - 1) && (i === pts.length - 1 || pts.length - 1 - i >= every / 2) ? `<text x="${x(i)}" y="${H - 8}" class="vz-ax" text-anchor="${i === 0 ? 'start' : i === pts.length - 1 ? 'end' : 'middle'}">${esc(p.label)}</text>` : '').join('');
  const dots = pts.length <= 40 ? pts.map((p, i) => `<circle cx="${x(i).toFixed(1)}" cy="${y(p.v).toFixed(1)}" r="2.6" class="vz-dot"/>`).join('') : '';
  const slot = iw / Math.max(1, pts.length - 1), hits = pts.map((p, i) => `<rect x="${(x(i) - slot / 2).toFixed(1)}" y="${PT}" width="${slot.toFixed(1)}" height="${ih + PB}" class="vz-hit" data-i="${i}"/>`).join('');
  return `<svg viewBox="0 0 ${W} ${H}" class="vz-svg" id="${id}" role="img">${ticks}<path d="${area}" class="vz-area"/><path d="${path}" class="vz-line"/>${dots}${avg ? `<line x1="${PL}" x2="${W - PR}" y1="${y(avg)}" y2="${y(avg)}" class="vz-ref"/>` : ''}<line x1="${PL}" x2="${W - PR}" y1="${PT + ih}" y2="${PT + ih}" class="vz-base"/>${labels}${hits}</svg>`;
}
// Cuadritos de datos (Costo / Volumen / Precio / Rendimiento / Costo por km)
const stat = (title, big, rows) => `<div class="cr-stat"><span class="cr-t">${title}</span><b class="cr-b">${big}</b>${rows.map(([l, v, cls]) => `<span class="cr-r"><span>${l}</span><span class="${cls || ''}">${v}</span></span>`).join('')}</div>`;

/* ---------- Frases con lo importante ---------- */
function insights(cm, eff) {
  const out = [];
  if (cm.total >= 1) out.push(`🚗 Tener el carro les cuesta unos <b>${fmtMoney(cm.total)}</b> al mes (${fmtMoney(cm.total / 30.4)} por día), con todo incluido.`);
  if (eff.length) out.push(`⛽ Rinde <b>${effTxt(avgEff(eff.slice(-3)))}</b> en las últimas llenas${eff.length > 3 ? ` (promedio de siempre: ${effTxt(avgEff(eff))})` : ''}.`);
  else out.push('⛽ Para saber cuánto rinde, anoten litros y kilometraje cuando llenen el tanque (hacen falta dos llenas seguidas).');
  const nf = nextFuel(); if (nf) out.push(`⏳ Tanquean cada ${plural(nf.every, 'día', 'días')} más o menos: la próxima sería alrededor del <b>${fDay(nf.date)}</b>.`);
  return out.slice(0, 3);
}
// ¿Qué tal rinde? contra el consumo oficial y el rango aproximado de su tipo de carro
function compareCard(eff) {
  const c = carCfg() || {}, seg = SEGMENTS.find(s => s[0] === c.seg), avg = avgEff(eff), last = eff.length ? eff[eff.length - 1].kmpl : 0;
  if (!avg) return '';
  const rows = [];
  if (c.official) { const d = avg / c.official - 1; rows.push(`📘 Según el manual debería hacer <b>${effTxt(c.official)}</b>: el suyo rinde ${Math.abs(Math.round(d * 100))} % ${d >= 0 ? 'más' : 'menos'}${d < -0.15 ? '. Es normal que en ciudad y con presas rinda menos que el dato oficial' : ''}.`); }
  if (seg) { const [, name, lo, hi] = seg, pos = avg < lo ? 'por debajo de' : avg > hi ? 'por encima de' : 'dentro de';
    rows.push(`🚙 Un carro tipo «${esc(name)}» suele hacer entre <b>${effTxt(lo, false)} y ${effTxt(hi)}</b> (aproximado). El suyo está <b>${pos}</b> ese rango.`); }
  if (eff.length > 3) { const d = last / avg - 1; rows.push(`🕒 La última llena (${effTxt(last)}) fue ${Math.abs(Math.round(d * 100))} % ${d >= 0 ? 'mejor' : 'peor'} que su promedio.${d < -0.15 ? ' <button class="link" onclick="carTips()">¿Por qué?</button>' : ''}`); }
  if (!c.official && !seg) rows.push('Pongan el tipo de carro o el consumo del manual en la ficha (Carro → Editar) para compararlo.');
  return `<section class="vz-card"><h3>¿Qué tal rinde?</h3><p class="vz-sub">Promedio de tanque lleno a tanque lleno: <b>${effTxt(avg)}</b></p>
    ${rows.map(r => `<p class="small" style="margin:4px 0 0">${r}</p>`).join('')}
    <p class="tiny muted" style="margin:6px 0 0">Los rangos por tipo de carro son aproximados (uso mixto a gasolina), no datos oficiales de ningún modelo.</p></section>`;
}

/* ---------- Pantalla ---------- */
let view = null, real = true, period = 'anio', fper = 'anio';
const TIPS = {};
function render() {
  if (!view) return;
  const any = carSpends().length, now = todayKey(), c = carCfg() || {}, top = view.querySelector('.mt-body')?.scrollTop || 0; // al cambiar un periodo no se vuelve arriba
  const ms = Array.from({ length: 12 }, (_, i) => { const mk = monthKey(now, i - 11); return { mk, v: monthData(mk, real), cur: i === 11 }; });
  const eff = efficiency(), bk = byKind(period), cm = costModel(), fs = fuelStats(fper), rt = routine(), fAll = fuelings().length;
  const L = loanInfo(), ins = insights(cm, eff), effShow = eff.slice(-40), unit = effUnit();
  const priced = fuelings().filter(f => Number(f.car?.l) > 0).slice(-60), pplAvg = priced.length ? sum(priced) / sum(priced, f => f.car.l) : 0;
  // Gasolineras (las que tienen nombre)
  const st = {}; for (const f of fuelings().filter(f => f.car?.st)) { const s = (st[f.car.st] ||= { n: 0, a: 0, l: 0 }); s.n++; s.a += f.amount; s.l += Number(f.car?.l) || 0; }
  const stRows = Object.entries(st).sort((a, b) => b[1].n - a[1].n);
  TIPS.m = ms.map(m => `<b>${mLabel(m.mk)}${m.cur ? ' (va)' : ''}</b>: ${fmtMoney(m.v.total)}${KINDS.filter(([k]) => m.v[k] > 0).map(([k, l]) => ` · ${l.split(' ').slice(1).join(' ')} ${fmtMoney(m.v[k])}`).join('')}${real && m.v.anual ? ' (lo anual, repartido)' : ''}`);
  TIPS.e = effShow.map(x => `<b>${fDay(x.date)}</b>: ${effTxt(x.kmpl)} · ${kmTxt(x.km)} con ${num1(x.l)} L · ${fmtMoney(x.cost / x.km)} por km`);
  TIPS.p = priced.map(f => `<b>${fDay(f.date)}</b>: ${fmtMoney(f.amount / f.car.l)} el litro${f.car.st ? ' · ' + esc(f.car.st) : ''}`);
  const logo = c.logo ? `<img data-photo="${esc(c.logo)}" alt="" class="car-logo sm">` : '📊';
  view.innerHTML = `<div class="mt-top"><b>${logo} Reportes · ${esc(carName(c))}</b><button class="link" data-v="0" onclick="closeCarReport()">Cerrar</button></div>
    <div class="mt-body vz-body">
    ${!any ? '<p class="empty">Cuando anoten tanqueadas, la cuota o el taller, aquí verán cuánto les cuesta el carro 📊</p>' : `
    ${ins.length ? `<div class="vz-ins">${ins.map(t => `<p>${t}</p>`).join('')}</div>` : ''}
    ${cm.rows.length ? `<section class="vz-card"><h3>Cuánto cuesta tener el carro al mes</h3>
      <p class="vz-sub">Un mes normal, con todo incluido: <b>${fmtMoney(cm.total)}</b> · ${fmtMoney(cm.total / 30.4)} por día${fs.km && cm.total ? '' : ''}</p>
      <div class="vz-hbars">${cm.rows.map(([l, v, why]) => `<div class="vz-hrow"><span class="vz-hl">${l}</span><div class="vz-htrack"><i style="width:${Math.max(1.5, v / Math.max(...cm.rows.map(r => r[1])) * 100)}%"></i></div><span class="vz-hv"><b>${fmtMoney(v)}</b> <span class="muted">${Math.round(v / cm.total * 100)} %</span></span></div>${why ? `<span class="tiny muted" style="margin:-6px 0 0 4px">${esc(why)}</span>` : ''}`).join('')}</div>
      ${cm.missing.length ? `<p class="tiny muted" style="margin:4px 0 0">Falta el monto de: ${cm.missing.map(k => ({ marchamo: 'marchamo', rtv: 'RTV', seguro: 'seguro' })[k]).join(', ')}. Pónganlo en Carro → Fechas (toquen cada una) para que cuente.</p>` : ''}</section>` : ''}
    <section class="vz-card"><h3>Mes a mes</h3>
      <div class="seg vz-seg"><button class="${real ? 'on' : ''}" onclick="carRepReal(true)">Costo real</button><button class="${real ? '' : 'on'}" onclick="carRepReal(false)">Lo que pagaron</button></div>
      <p class="vz-sub">${real ? 'Marchamo, RTV, seguro y licencia repartidos en los 12 meses desde que se pagan' : 'Cada pago en el mes en que se hizo'} · últimos 12 meses</p>
      <div class="vz-legend"><span><i class="vz-k1"></i>Gasolina</span><span><i class="vz-k2"></i>Lo demás (cuota, taller, impuestos)</span></div>
      ${columns('crM', ms.map(m => ({ label: MES[Number(m.mk.slice(5)) - 1], segs: [m.v.gas, m.v.total - m.v.gas], cur: m.cur })), { stacked: true })}
      <p class="vz-tip" id="crM-tip">Toca una barra para ver el detalle</p>
      ${table(['Mes', 'Gasolina', 'Lo demás', 'Total'], ms.map(m => [mLabel(m.mk), fmtMoney(m.v.gas), fmtMoney(m.v.total - m.v.gas), fmtMoney(m.v.total)]))}</section>
    ${fAll ? `<section class="vz-card"><h3>Combustible</h3>
      <div class="seg vz-seg">${[['mes', 'Este mes'], ['anio', 'Este año'], ['12m', '12 meses'], ['todo', 'Todo']].map(([k, l]) => `<button class="${fper === k ? 'on' : ''}" onclick="carRepFuel('${k}')">${l}</button>`).join('')}</div>
      ${!fs.n ? '<p class="small muted">Ninguna tanqueada en este periodo</p>' : `<p class="vz-sub">${plural(fs.n, 'tanqueada', 'tanqueadas')}${fs.km ? ` · ${kmTxt(fs.km)} recorridos` : ''}</p>
      <div class="cr-stats">
        ${stat('Costo', fmtMoney(fs.cost), [['Por día', fmtMoney(fs.perDay)], ['Por km', fs.perKm ? fmtMoney(fs.perKm) : '—']])}
        ${stat('Volumen', `${num1(fs.lit)} L`, [['Por tanqueada', `${num1(fs.litPer)} L`], ['Por día', `${num1(fs.litDay)} L`]])}
        ${fs.ppl ? stat('Precio del litro', fmtMoney(fs.ppl), [['Más barato', fmtMoney(fs.pplMin), 'good'], ['Más caro', fmtMoney(fs.pplMax), 'bad']]) : ''}
        ${fs.eff ? stat(`Rendimiento (${unit})`, effTxt(fs.eff, false), [['Peor', effTxt(fs.effMin, false), 'bad'], ['Mejor', effTxt(fs.effMax, false), 'good'], ['Última', effTxt(fs.effLast, false)]]) : ''}
        ${fs.cpk ? stat('Costo por km', fmtMoney(fs.cpk), [['Más bajo', fmtMoney(fs.cpkMin), 'good'], ['Más alto', fmtMoney(fs.cpkMax), 'bad'], ['Última', fmtMoney(fs.cpkLast)]]) : ''}
      </div>`}</section>` : ''}
    ${fAll ? `<section class="vz-card"><h3>Rutina de tanqueo</h3>
      <div class="cr-stats">
        ${rt.kmEvery ? stat('Entre tanqueadas', kmTxt(rt.kmEvery), [['Cada', rt.every ? plural(rt.every, 'día', 'días') : '—']]) : ''}
        ${stat('Autonomía estimada', rt.range ? kmTxt(rt.range) : '—', [[rt.range ? `con ${num1(c.tank)} L` : 'pongan el tanque en la ficha', '']])}
        ${stat('Gasolina al mes', rt.month ? fmtMoney(rt.month) : '—', [['según los últimos 90 días', '']])}
        ${stat('Con tanque lleno', `${Math.round(rt.full * 100)} %`, [['de las tanqueadas', '']])}
      </div>
      ${rt.next ? `<p class="small" style="margin:6px 0 0">⏳ La próxima, más o menos el <b>${fDay(rt.next)}</b>.</p>` : ''}
      <p class="tiny muted" style="margin:4px 0 0">El rendimiento se mide de un tanque lleno al siguiente: entre más llenas anoten, más exacto.</p></section>` : ''}
    ${compareCard(eff)}
    ${effShow.length > 1 ? `<section class="vz-card"><h3>Rendimiento en el tiempo</h3><p class="vz-sub"><span class="vz-refk"></span> Promedio: ${effTxt(avgEff(eff))} · cada punto es una llena</p>
      ${lineChart('crE', effShow.map(x => ({ label: fDay(x.date), v: effVal(x.kmpl) })), { avg: effVal(avgEff(effShow)) })}
      <p class="vz-tip" id="crE-tip">Toca la gráfica para ver cada llena</p>
      ${table(['Llenó el', unit, 'Km', 'Litros'], effShow.slice().reverse().map(x => [fDay(x.date), effTxt(x.kmpl, false), kmTxt(x.km), num1(x.l)]))}</section>` : ''}
    ${priced.length > 1 ? `<section class="vz-card"><h3>Precio del litro</h3><p class="vz-sub"><span class="vz-refk"></span> Promedio: ${fmtMoney(pplAvg)}</p>
      ${lineChart('crP', priced.map(f => ({ label: fDay(f.date), v: f.amount / f.car.l })), { avg: pplAvg, fmt: v => Math.round(v).toLocaleString('es') })}
      <p class="vz-tip" id="crP-tip">Toca la gráfica para ver cada tanqueada</p></section>` : ''}
    ${stRows.length ? `<section class="vz-card"><h3>Gasolineras</h3><p class="vz-sub">Las que anotaron con nombre · precio promedio del litro</p>
      ${stRows.map(([n, s]) => { const p = s.l ? s.a / s.l : 0, d = p && pplAvg ? p / pplAvg - 1 : 0; return `<div class="row small" style="padding:6px 0;border-top:1px solid var(--line)"><span><b>${esc(n)}</b><span class="tiny muted" style="display:block">${plural(s.n, 'vez', 'veces')}${s.l ? ` · ${num1(s.l)} L` : ''}</span></span>
        <span style="text-align:right">${p ? `<b>${fmtMoney(p)}</b> <span class="${d > 0.005 ? 'bad' : d < -0.005 ? 'good' : 'muted'} tiny">${d > 0 ? '▲' : d < 0 ? '▼' : ''} ${num1(Math.abs(d * 100))} %</span>` : ''}<span class="tiny muted" style="display:block">${fmtMoney(s.a)}</span></span></div>`; }).join('')}</section>` : ''}
    <section class="vz-card"><h3>¿En qué se va?</h3>
      <div class="seg vz-seg">${[['mes', 'Este mes'], ['anio', 'Este año'], ['todo', 'Desde el inicio']].map(([k, l]) => `<button class="${period === k ? 'on' : ''}" onclick="carRepPeriod('${k}')">${l}</button>`).join('')}</div>
      <p class="vz-sub">Pagos anuales = marchamo, RTV, seguro y licencia · Total: <b>${fmtMoney(bk.total)}</b></p>
      ${bk.rows.length ? `<div class="vz-hbars">${bk.rows.map(r => `<div class="vz-hrow"><span class="vz-hl">${esc(kName(r.k))}</span><div class="vz-htrack"><i style="width:${Math.max(1.5, r.v / bk.rows[0].v * 100)}%"></i></div><span class="vz-hv"><b>${fmtMoney(r.v)}</b> <span class="muted">${Math.round(r.v / bk.total * 100)} %</span></span></div>`).join('')}</div>` : '<p class="small muted">Nada anotado en este periodo</p>'}</section>
    ${L ? (() => { const paid = L.paid || 0, left = (L.total || 0) - paid, pc = L.total ? Math.round(paid / L.total * 100) : 0; return `<section class="vz-card"><h3>Préstamo${L.bank ? ' · ' + esc(L.bank) : ''}</h3>
      <p class="vz-sub"><b>${paid} de ${L.total}</b> cuotas · ${pc} %${L.next ? ` · terminan en ${MES[Number(L.next.last.slice(5)) - 1]} ${L.next.last.slice(0, 4)}` : ' · ¡pagado! 🎉'}</p>
      <div class="vz-htrack vz-goal"><i style="width:${Math.max(1.5, pc)}%"></i></div>
      <p class="small" style="margin:8px 0 0">Han pagado unos <b>${fmtMoney(paid * L.cuota)}</b> y faltan unos <b>${fmtMoney(left * L.cuota)}</b> (cuotas × ${fmtMoney(L.cuota)}).${L.saldo ? ` El banco dice que el saldo es ${fmtMoney(L.saldo)}.` : ''}</p>
      <p class="tiny muted" style="margin:4px 0 0">Es la cuenta de las cuotas, no el saldo exacto: ese siempre es el del estado de cuenta.</p></section>`; })() : ''}`}
    </div>`;
  if (top) view.querySelector('.mt-body').scrollTop = top;
  loadPhotos(view);
  [['crM', 'm'], ['crE', 'e'], ['crP', 'p']].forEach(([id, k]) => {
    const svg = $(id); if (!svg) return;
    svg.addEventListener('click', e => {
      const h = e.target.closest('.vz-hit'); if (!h) return;
      svg.querySelectorAll('.vz-hit').forEach(x => x.classList.toggle('on', x === h));
      $(id + '-tip').innerHTML = TIPS[k][Number(h.dataset.i)];
    });
  });
}
export function carReport() {
  if (!carMine()) { warn('Reportes: solo el dueño del carro', 'carReport'); return toast('Los reportes del carro los ve quien lo paga'); }
  if (!view) { view = document.createElement('div'); view.className = 'dialog mt-view vz-view'; view.setAttribute('role', 'dialog'); view.setAttribute('aria-modal', 'true'); view.setAttribute('aria-label', 'Reportes del carro'); document.body.appendChild(view); syncBack(); }
  render();
}
function closeCarReport() { const el = view; view = null; if (!el) return; el.classList.add('out'); setTimeout(() => { el.remove(); syncBack(); }, 160); }
function carRepReal(v) { real = v; render(); }
function carRepPeriod(k) { period = k; render(); }
function carRepFuel(k) { fper = k; render(); }
expose({ carReport, closeCarReport, carRepReal, carRepPeriod, carRepFuel });
