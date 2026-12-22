// ⚽ Mejengas dentro de Gastos (1.75.0): cuánto se va en la cancha y lo demás.
//   - Tarjeta en Gastos (mejengasCard): este mes, este año, promedio por partido, en qué se va, y las canchas de
//     partidos terminados con costo que todavía no se han anotado («Anotar» / «Ya está»).
//   - Anotar (mjSpend): qué fue (cancha, comida, equipo, torneo, otro), monto y, si quieren, de cuál partido.
//   - Detalle (mjMoney): mes a mes, por tipo y todos los gastos.
// Datos: son gastos normales de `expenses` con cat ⚽ y mj: { k: cancha|comida|equipo|torneo|otro, m? (id del partido) }.
// Por defecto los paga el que juega y no se dividen. Una cancha está anotada si algún gasto tiene su partido
// (o costDone en el partido: las anotadas antes de 1.75.0 y las marcadas «Ya está»).
import { setDoc, updateDoc, deleteDoc } from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-firestore.js';
import { $, S, esc, icon, expose, toast, openSheet, closeSheet, write, ref, newRef, parseDate, fmtShort, todayKey, fmtMoney, nameOf, partnerUid, uid,
         plural, markActive, undoBar } from './core.js';
import { parseAmount, outing, weekState, afterSpend } from './money.js';
import { matches, playerUid } from './mejengas.js';

const KINDS = [['cancha', '🏟️', 'Cancha'], ['comida', '🍻', 'Comer y tomar'], ['equipo', '👕', 'Tacos y uniforme'], ['torneo', '🏆', 'Torneo'], ['otro', '⚽', 'Otro']];
const kind = k => KINDS.find(x => x[0] === k) || KINDS[KINDS.length - 1];
// Las canchas anotadas antes de que existiera la categoría quedaron como «Cancha ⚽ …» en otra categoría
const legacy = e => !e.mj && /^Cancha ⚽/.test(e.desc || '');
const mjSpends = () => S.data.expenses.filter(e => e.type !== 'settle' && (e.cat === '⚽' || legacy(e)))
  .sort((a, b) => (b.date || '').localeCompare(a.date || '') || b.createdAt - a.createdAt);
const kindOf = e => e.mj?.k || (legacy(e) ? 'cancha' : 'otro');
const sum = l => l.reduce((s, e) => s + e.amount, 0);
const paid = m => m.costDone || S.data.expenses.some(e => e.mj?.m === m.id && e.mj.k === 'cancha');
const pending = () => matches().filter(m => m.status === 'final' && m.cost > 0 && !paid(m)).sort((a, b) => b.date.localeCompare(a.date));
const matchTxt = m => `${fmtShort(parseDate(m.date))} · ${m.teamB || 'Rivales'}${m.place?.name ? ` · ${m.place.name}` : ''}`;
const byKind = l => KINDS.map(([k, e, n]) => [`${e} ${n}`, sum(l.filter(x => kindOf(x) === k))]).filter(x => x[1] > 0).sort((a, b) => b[1] - a[1]);
const bars = (rows, max) => `<div class="bars">${rows.map(([l, v]) => `<div class="bar"><span>${l}</span><div class="progress"><i style="width:${Math.round(v / (max || 1) * 100)}%"></i></div><span class="num">${fmtMoney(v)}</span></div>`).join('')}</div>`;

/* ---------- Tarjeta en Gastos ---------- */
export function mejengasCard() {
  const all = mjSpends(), y = todayKey().slice(0, 4), year = all.filter(e => e.date?.startsWith(y)), month = sum(all.filter(e => e.date?.startsWith(todayKey().slice(0, 7))));
  const total = sum(year), pj = matches().filter(m => m.status === 'final' && m.date?.startsWith(y)).length, pend = pending(), rows = byKind(year);
  return `<div class="glass stack" style="gap:8px"><div class="row"><span class="label">⚽ Mejengas</span>${all.length ? '<button class="link" onclick="mjMoney()">Ver detalle</button>' : ''}</div>
    ${all.length ? `<div class="row small"><span>Este mes</span><b class="num">${fmtMoney(month)}</b></div>
      <div class="row small"><span>En ${y}</span><span><b class="num">${fmtMoney(total)}</b>${pj && total ? ` <span class="muted">· ${fmtMoney(Math.round(total / pj))} por partido</span>` : ''}</span></div>
      ${rows.length > 1 ? bars(rows, total) : ''}`
      : '<p class="small muted" style="margin:0">Anoten la cancha, lo de después del partido y los tacos, y aquí verán cuánto se va en mejengas.</p>'}
    ${pend.slice(0, 3).map(m => `<div class="row small" style="border-top:1px solid var(--line);padding-top:8px;gap:8px"><span>🏟️ Falta anotar la cancha: <b class="num">${fmtMoney(m.cost)}</b><span class="tiny muted" style="display:block">${esc(matchTxt(m))}</span></span>
      <span class="row" style="gap:10px;flex:none"><button class="link" onclick="mjSpendSkip('${m.id}')">Ya está</button><button class="btn small" onclick="mjSpend('${m.id}')">Anotar</button></span></div>`).join('')}
    ${pend.length > 3 ? `<span class="tiny muted">y ${pend.length - 3} más</span>` : ''}
    <button class="btn ghost" onclick="mjSpend()">${icon('plus')} Gasto de mejenga</button></div>`;
}

/* ---------- Anotar ---------- */
let K = 'cancha', auto = ''; // auto: monto que puso Futari (se cambia solo si no lo tocaron)
function mjSpend(matchId = '') {
  const p = partnerUid(), me = uid(), t = todayKey(), sel = matches().find(m => m.id === matchId);
  const list = matches().filter(m => m.date && m.date <= t).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 15);
  if (sel && !list.includes(sel)) list.unshift(sel);
  K = 'cancha'; auto = '';
  openSheet(`<div class="stack"><h2>⚽ Gasto de mejenga</h2>
    <div class="qs-chips" id="msKinds">${KINDS.map(([k, e, n]) => `<button class="chip ${k === K ? 'on' : ''}" data-k="${k}" onclick="mjSpendKind('${k}')">${e} ${n}</button>`).join('')}</div>
    <div><label class="f" for="msAmt">Monto</label><input id="msAmt" inputmode="decimal" placeholder="¿Cuánto fue?"></div>
    ${list.length ? `<div><label class="f" for="msMatch">¿De cuál partido? (opcional)</label><select id="msMatch" onchange="mjSpendMatch()"><option value="">Ninguno en especial</option>${list.map(m => `<option value="${m.id}" ${m.id === matchId ? 'selected' : ''}>${esc(matchTxt(m))}</option>`).join('')}</select></div>` : ''}
    <input id="msDesc" maxlength="60" placeholder="Detalle (opcional)" aria-label="Detalle">
    <div class="grid2"><div><label class="f" for="msDate">Fecha</label><input type="date" id="msDate" value="${t}"></div>
      <div><label class="f" for="msPaid">Pagó</label><select id="msPaid"><option value="${me}">Yo</option>${p ? `<option value="${p}">${esc(nameOf(p))}</option>` : ''}</select></div></div>
    <div><label class="f" for="msSplit">Se divide</label><select id="msSplit"><option value="none">No, nadie debe nada</option><option value="half">A medias: el otro debe la mitad</option><option value="full">El otro debe todo</option></select></div>
    <button class="btn" onclick="mjSpendSave()">Guardar</button></div>`);
  if ([me, p].includes(playerUid())) $('msPaid').value = playerUid();
  if (sel) mjSpendMatch();
}
function fillCost() {
  const m = matches().find(x => x.id === $('msMatch')?.value), i = $('msAmt');
  if (i.value && i.value !== auto) return; // ya escribieron un monto
  i.value = auto = K === 'cancha' && m?.cost > 0 && !paid(m) ? String(m.cost) : '';
}
function mjSpendKind(k) {
  K = k; document.querySelectorAll('#msKinds .chip').forEach(b => b.classList.toggle('on', b.dataset.k === k));
  fillCost();
}
function mjSpendMatch() {
  const m = matches().find(x => x.id === $('msMatch').value);
  if (m) $('msDate').value = m.date;
  fillCost();
}
function mjSpendSave() {
  // parseAmount lee «3.500» como tres mil quinientos; el costo que puso Futari ya es un número
  const raw = $('msAmt').value.trim(), amount = Math.round((raw && raw === auto ? Number(raw) : parseAmount(raw)) * 100) / 100;
  if (!(amount > 0)) return toast('Escribe un monto válido');
  const m = matches().find(x => x.id === $('msMatch')?.value), o = outing(), before = weekState(), r = newRef('expenses');
  const data = { desc: $('msDesc').value.trim() || (K === 'cancha' && m?.place?.name ? (/^cancha/i.test(m.place.name) ? m.place.name : `Cancha · ${m.place.name}`) : kind(K)[2]).slice(0, 60), amount, paidBy: $('msPaid').value, split: $('msSplit').value, cat: '⚽',
    date: $('msDate').value || todayKey(), tripId: null, createdAt: Date.now(), by: uid(), mj: { k: K, ...(m ? { m: m.id } : {}) }, ...(o ? { outing: o.oid, outName: o.name } : {}) };
  write(setDoc(r, data)); markActive(); closeSheet();
  undoBar(`⚽ Anotado ${fmtMoney(amount)} en ${kind(K)[2]}`, () => write(deleteDoc(r)), { undoneMsg: 'Listo, no se anotó' });
  setTimeout(() => afterSpend(data, before), 600);
}
function mjSpendSkip(id) {
  write(updateDoc(ref('mejengas', id), { costDone: true }));
  undoBar('Listo, no se vuelve a pedir', () => write(updateDoc(ref('mejengas', id), { costDone: false })));
}

/* ---------- Detalle ---------- */
function mjMoney() {
  const all = mjSpends(), d = new Date(), months = [...Array(6)].map((_, i) => { const x = new Date(d.getFullYear(), d.getMonth() - i, 1); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}`; });
  const ms = months.map(k => [parseDate(k + '-01').toLocaleDateString('es', { month: 'long' }), sum(all.filter(e => e.date?.startsWith(k)))]), total = sum(all);
  openSheet(`<div class="stack"><h2>⚽ Gastos de mejengas</h2>
    <span class="label">Mes a mes</span>${bars(ms, Math.max(...ms.map(x => x[1])))}
    <span class="label">En qué se va (desde siempre)</span>${bars(byKind(all), total)}
    <div class="row"><span class="label">Todos</span><span class="small">${plural(all.length, 'gasto', 'gastos')} · <b class="num">${fmtMoney(total)}</b></span></div>
    <ul class="list">${all.slice(0, 60).map(e => { const m = e.mj?.m && matches().find(x => x.id === e.mj.m);
      return `<li role="button" tabindex="0" style="cursor:pointer" onclick="openExpense({id:'${e.id}'})"><span style="font-size:22px">${kind(kindOf(e))[1]}</span><div class="txt">${esc(e.desc || kind(kindOf(e))[2])}<span class="sub">${fmtShort(parseDate(e.date))} · pagó ${esc(nameOf(e.paidBy))}${m ? ` · vs ${esc(m.teamB)}` : ''}</span></div><b class="num">${fmtMoney(e.amount)}</b></li>`; }).join('') || '<li class="empty">Todavía no hay gastos</li>'}</ul>
    <button class="btn" onclick="mjSpend()">${icon('plus')} Gasto de mejenga</button></div>`);
}
export { paid as canchaPaid };
expose({ mjSpend, mjSpendKind, mjSpendMatch, mjSpendSave, mjSpendSkip, mjMoney });
