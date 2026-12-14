// 📊 Reportes del carro (1.57.0): pantalla completa (como los gráficos de Gastos, mismas barras y colores) desde Carro.
// Solo lee lo que ya está guardado: los gastos del carro (expenses con car o ⛽), los servicios y la ficha. No guarda nada.
// - Mes a mes (12): gasolina vs. lo demás. «Lo que pagaron» o «Costo real»: marchamo, RTV, seguro y licencia repartidos
//   en los 12 meses desde que se pagan (así diciembre no se ve carísimo y el promedio dice la verdad).
// - ¿En qué se va? (este mes / este año / todo), rendimiento km/L (de tanque lleno a tanque lleno), ₡ por km, préstamo y
//   tanqueadas del año. Arriba, frases con lo importante. Ver docs/CARRO.md.
import { $, S, esc, expose, syncBack, fmtMoney, todayKey, dayKey, parseDate, plural } from './core.js';
import { columns, table, MES } from './money-charts.js';
import { carSpends, repKind, efficiency, nextFuel, kmBetween, fuelings, loanInfo, carName, carCfg } from './car.js';

const KINDS = [['gas', '⛽ Gasolina'], ['cuota', '🏦 Cuota'], ['taller', '🔧 Taller'], ['anual', '🧾 Pagos anuales'], ['otro', '🚗 Otros']];
const kName = k => KINDS.find(x => x[0] === k)?.[1] || k;
const monthKey = (k, n = 0) => { const d = parseDate(k.slice(0, 7) + '-01'); d.setMonth(d.getMonth() + n); return dayKey(d).slice(0, 7); };
const mLabel = mk => `${MES[Number(mk.slice(5)) - 1]} ${mk.slice(0, 4)}`;
const num1 = n => (Math.round(n * 10) / 10).toLocaleString('es', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const kmTxt = n => `${Math.round(n).toLocaleString('es')} km`;
const fDay = k => { const d = parseDate(k); return `${d.getDate()} ${MES[d.getMonth()]}`; };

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
  const total = list.reduce((s, e) => s + e.amount, 0), sums = {};
  for (const e of list) sums[repKind(e)] = (sums[repKind(e)] || 0) + e.amount;
  return { total, rows: KINDS.map(([k]) => ({ k, v: sums[k] || 0 })).filter(r => r.v > 0).sort((a, b) => b.v - a.v) };
}
const yearFrom = () => monthKey(todayKey(), -11) + '-01';

/* ---------- Frases con lo importante ---------- */
function insights(ms, eff) {
  const out = [], cur = ms[ms.length - 1], prevAvg = ms.slice(0, -1).filter(m => m.v.total > 0);
  const avg = prevAvg.length ? prevAvg.reduce((s, m) => s + m.v.total, 0) / prevAvg.length : 0;
  if (avg >= 1) out.push(`🚗 En promedio el carro les cuesta <b>${fmtMoney(avg)}</b> al mes (contando marchamo, RTV y seguro repartidos). Este mes van ${fmtMoney(cur.v.total)}.`);
  if (eff.length) { const last3 = eff.slice(-3), a = last3.reduce((s, x) => s + x.km, 0) / last3.reduce((s, x) => s + x.l, 0); out.push(`⛽ Rinde <b>${num1(a)} km/L</b> (últimas ${plural(last3.length, 'tanqueada', 'tanqueadas')} con tanque lleno).`); }
  else out.push('⛽ Para saber cuánto rinde, anoten litros y kilometraje cuando llenen el tanque (hacen falta dos llenas seguidas).');
  const nf = nextFuel(); if (nf) out.push(`⏳ Tanquean cada ${plural(nf.every, 'día', 'días')} más o menos: la próxima sería alrededor del <b>${fDay(nf.date)}</b>.`);
  return out.slice(0, 3);
}

/* ---------- Pantalla ---------- */
let view = null, real = true, period = 'anio';
const TIPS = {};
function render() {
  if (!view) return;
  const any = carSpends().length, now = todayKey();
  const ms = Array.from({ length: 12 }, (_, i) => { const mk = monthKey(now, i - 11); return { mk, v: monthData(mk, real), cur: i === 11 }; });
  const eff = efficiency(), bk = byKind(period), from = yearFrom();
  // ₡ por km en los últimos 12 meses (todo el carro y solo gasolina, con el costo real)
  const km12 = kmBetween(from, now), cost12 = ms.reduce((s, m) => s + m.v.total, 0), gas12 = ms.reduce((s, m) => s + m.v.gas, 0);
  const y = now.slice(0, 4), fy = fuelings().filter(f => f.date.startsWith(y)), litY = fy.reduce((s, f) => s + (Number(f.car?.l) || 0), 0);
  const priced = fuelings().filter(f => Number(f.car?.l) > 0), lastPpl = priced.length ? priced[priced.length - 1].amount / priced[priced.length - 1].car.l : 0;
  const pplY = fy.filter(f => Number(f.car?.l) > 0), avgPplY = pplY.length ? pplY.reduce((s, f) => s + f.amount, 0) / pplY.reduce((s, f) => s + Number(f.car.l), 0) : 0;
  const L = loanInfo(), ins = insights(ms, eff), effShow = eff.slice(-10);
  const effAvg = eff.length ? eff.reduce((s, x) => s + x.km, 0) / eff.reduce((s, x) => s + x.l, 0) : 0;
  TIPS.m = ms.map(m => `<b>${mLabel(m.mk)}${m.cur ? ' (va)' : ''}</b>: ${fmtMoney(m.v.total)}${KINDS.filter(([k]) => m.v[k] > 0).map(([k, l]) => ` · ${l.split(' ').slice(1).join(' ')} ${fmtMoney(m.v[k])}`).join('')}${real && m.v.anual ? ' (lo anual, repartido)' : ''}`);
  TIPS.e = effShow.map(x => `<b>${fDay(x.date)}</b>: ${num1(x.kmpl)} km/L · ${kmTxt(x.km)} con ${num1(x.l)} L · ${fmtMoney(x.cost / x.km)} por km`);
  view.innerHTML = `<div class="mt-top"><b>📊 Reportes · ${esc(carName(carCfg()))}</b><button class="link" data-v="0" onclick="closeCarReport()">Cerrar</button></div>
    <div class="mt-body vz-body">
    ${!any ? '<p class="empty">Cuando anoten tanqueadas, la cuota o el taller, aquí verán cuánto les cuesta el carro 📊</p>' : `
    ${ins.length ? `<div class="vz-ins">${ins.map(t => `<p>${t}</p>`).join('')}</div>` : ''}
    <section class="vz-card"><h3>Mes a mes</h3>
      <div class="seg vz-seg"><button class="${real ? 'on' : ''}" onclick="carRepReal(true)">Costo real</button><button class="${real ? '' : 'on'}" onclick="carRepReal(false)">Lo que pagaron</button></div>
      <p class="vz-sub">${real ? 'Marchamo, RTV, seguro y licencia repartidos en los 12 meses desde que se pagan' : 'Cada pago en el mes en que se hizo'} · últimos 12 meses</p>
      <div class="vz-legend"><span><i class="vz-k1"></i>Gasolina</span><span><i class="vz-k2"></i>Lo demás (cuota, taller, impuestos)</span></div>
      ${columns('crM', ms.map(m => ({ label: MES[Number(m.mk.slice(5)) - 1], segs: [m.v.gas, m.v.total - m.v.gas], cur: m.cur })), { stacked: true })}
      <p class="vz-tip" id="crM-tip">Toca una barra para ver el detalle</p>
      ${table(['Mes', 'Gasolina', 'Lo demás', 'Total'], ms.map(m => [mLabel(m.mk), fmtMoney(m.v.gas), fmtMoney(m.v.total - m.v.gas), fmtMoney(m.v.total)]))}</section>
    <section class="vz-card"><h3>¿En qué se va?</h3>
      <div class="seg vz-seg">${[['mes', 'Este mes'], ['anio', `Este año`], ['todo', 'Desde el inicio']].map(([k, l]) => `<button class="${period === k ? 'on' : ''}" onclick="carRepPeriod('${k}')">${l}</button>`).join('')}</div>
      <p class="vz-sub">Pagos anuales = marchamo, RTV, seguro y licencia · Total: <b>${fmtMoney(bk.total)}</b>${period === 'anio' && bk.total ? ` · unos ${fmtMoney(bk.total / Math.max(1, Math.round((parseDate(now) - parseDate(y + '-01-01')) / 864e5) + 1))} por día` : ''}</p>
      ${bk.rows.length ? `<div class="vz-hbars">${bk.rows.map(r => `<div class="vz-hrow"><span class="vz-hl">${esc(kName(r.k))}</span><div class="vz-htrack"><i style="width:${Math.max(1.5, r.v / bk.rows[0].v * 100)}%"></i></div><span class="vz-hv"><b>${fmtMoney(r.v)}</b> <span class="muted">${Math.round(r.v / bk.total * 100)} %</span></span></div>`).join('')}</div>` : '<p class="small muted">Nada anotado en este periodo</p>'}</section>
    <section class="vz-card"><h3>Rendimiento</h3>
      ${eff.length ? `<p class="vz-sub">Promedio: <b>${num1(effAvg)} km/L</b> · mejor ${num1(Math.max(...eff.map(x => x.kmpl)))} · peor ${num1(Math.min(...eff.map(x => x.kmpl)))} · de tanque lleno a tanque lleno</p>
        ${columns('crE', effShow.map((x, i) => ({ label: fDay(x.date), segs: [x.kmpl], cur: i === effShow.length - 1 })))}
        <p class="vz-tip" id="crE-tip">km por litro en cada tramo · toca una barra</p>
        ${table(['Llenó el', 'km/L', 'Km', 'Litros'], effShow.map(x => [fDay(x.date), num1(x.kmpl), kmTxt(x.km), num1(x.l)]))}`
        : '<p class="small muted" style="margin:0">Todavía no hay cómo calcularlo: anoten litros y kilometraje cada vez que llenen el tanque. Con dos llenas seguidas sale el primero.</p>'}
      ${km12 ? `<p class="small" style="margin:10px 0 0">📍 Últimos 12 meses: <b>${kmTxt(km12)}</b> recorridos · cada km les costó <b>${fmtMoney(cost12 / km12)}</b> en total (${fmtMoney(gas12 / km12)} de gasolina).</p>` : ''}</section>
    ${fy.length ? `<section class="vz-card"><h3>Tanqueadas de ${y}</h3>
      <p class="vz-sub">${plural(fy.length, 'tanqueada', 'tanqueadas')} · ${fmtMoney(fy.reduce((s, f) => s + f.amount, 0))}${litY ? ` · ${num1(litY)} litros` : ''}</p>
      ${avgPplY ? `<p class="small" style="margin:0">El litro les salió en promedio a <b>${fmtMoney(avgPplY)}</b>${lastPpl ? ` (la última vez, ${fmtMoney(lastPpl)})` : ''}.</p>` : ''}</section>` : ''}
    ${L ? (() => { const paid = L.paid || 0, left = (L.total || 0) - paid, pc = L.total ? Math.round(paid / L.total * 100) : 0; return `<section class="vz-card"><h3>Préstamo${L.bank ? ' · ' + esc(L.bank) : ''}</h3>
      <p class="vz-sub"><b>${paid} de ${L.total}</b> cuotas · ${pc} %${L.next ? ` · terminan en ${MES[Number(L.next.last.slice(5)) - 1]} ${L.next.last.slice(0, 4)}` : ' · ¡pagado! 🎉'}</p>
      <div class="vz-htrack vz-goal"><i style="width:${Math.max(1.5, pc)}%"></i></div>
      <p class="small" style="margin:8px 0 0">Han pagado unos <b>${fmtMoney(paid * L.cuota)}</b> y faltan unos <b>${fmtMoney(left * L.cuota)}</b> (cuotas × ${fmtMoney(L.cuota)}).${L.saldo ? ` El banco dice que el saldo es ${fmtMoney(L.saldo)}.` : ''}</p>
      <p class="tiny muted" style="margin:4px 0 0">Es la cuenta de las cuotas, no el saldo exacto: ese siempre es el del estado de cuenta.</p></section>`; })() : ''}`}
    </div>`;
  [['crM', 'm'], ['crE', 'e']].forEach(([id, k]) => {
    const svg = $(id); if (!svg) return;
    svg.addEventListener('click', e => {
      const h = e.target.closest('.vz-hit'); if (!h) return;
      svg.querySelectorAll('.vz-hit').forEach(x => x.classList.toggle('on', x === h));
      $(id + '-tip').innerHTML = TIPS[k][Number(h.dataset.i)];
    });
  });
}
export function carReport() {
  if (!view) { view = document.createElement('div'); view.className = 'dialog mt-view vz-view'; view.setAttribute('role', 'dialog'); view.setAttribute('aria-modal', 'true'); view.setAttribute('aria-label', 'Reportes del carro'); document.body.appendChild(view); syncBack(); }
  render();
}
function closeCarReport() { const el = view; view = null; if (!el) return; el.classList.add('out'); setTimeout(() => { el.remove(); syncBack(); }, 160); }
function carRepReal(v) { real = v; render(); }
function carRepPeriod(k) { period = k; render(); }
expose({ carReport, closeCarReport, carRepReal, carRepPeriod });
