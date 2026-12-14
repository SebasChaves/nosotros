// Resumen del año: sus números juntos, al estilo de una historia.
import { $, S, esc, icon, paint, on, onShow, expose, loadPhotos, parseDate, today, daysBetween,
         fmtMoney, nameOf, partnerUid, partnerName, myName, plural, uid, gateOn } from './core.js';
import { backBar } from './lists.js';
import { spMoments } from './sorpresa.js';
import { avgRating } from './shows.js';
import { carSpends, fuelings, kmBetween, carCfg, carMine } from './car.js';

let year = new Date().getFullYear();
const inYear = (ms, y) => ms && new Date(ms).getFullYear() === y;
const dIn = (s, y) => s && s.startsWith(String(y));

function stats(y) {
  const D = S.data, me = uid(), p = partnerUid();
  const start = S.settings.start ? parseDate(S.settings.start) : null;
  const yStart = new Date(y, 0, 1), yEnd = y === today().getFullYear() ? today() : new Date(y, 11, 31);
  const from = start && start > yStart ? start : yStart;
  const together = start && start <= yEnd ? daysBetween(from, yEnd) + 1 : 0;
  const moments = D.moments.filter(m => dIn(m.date, y));
  const moodCount = who => { const c = {}; D.moods.filter(m => dIn(m.id, y)).forEach(m => { const e = m[who]?.e; if (e) c[e] = (c[e] || 0) + 1; }); return Object.entries(c).sort((a, b) => b[1] - a[1])[0]?.[0]; };
  const quizRounds = D.quiz.filter(r => inYear(r.createdAt, y) && Object.keys(r.guesses?.[me] || {}).length && Object.keys(r.guesses?.[p] || {}).length);
  return {
    together, moments: moments.length, photos: moments.filter(m => m.hasPhoto),
    notesMe: D.notes.filter(n => n.fromUid === me && inYear(n.createdAt, y)).length,
    notesThem: D.notes.filter(n => n.fromUid !== me && inYear(n.createdAt, y)).length,
    coupons: D.coupons.filter(c => inYear(c.redeemedAt, y)).length,
    answers: D.answers.filter(a => dIn(a.id, y) && a.answers?.[me] && p && a.answers?.[p]).length,
    challenges: D.challenges.filter(c => c.doneAt && inYear(c.doneAt, y)).length,
    bucket: D.bucket.filter(b => b.done && inYear(b.doneAt, y)).length,
    places: D.places.reduce((s, pl) => s + (pl.visits || []).filter(v => dIn(v.date, y)).length, 0),
    trips: D.trips.filter(t => dIn(t.start, y)),
    spent: D.expenses.filter(e => e.type !== 'settle' && dIn(e.date, y)).reduce((s, e) => s + e.amount, 0),
    moodMe: moodCount(me), moodThem: p && moodCount(p),
    quiz: quizRounds.length,
    shows: D.shows.filter(s => s.status === 'seen' && inYear(s.seenAt, y)),
    // 1.53.0: peli y serie del año (la de mejor nota entre los dos; si empatan, la que calificaron los dos) y horas de películas
    ...(() => {
      const seen = D.shows.filter(s => s.status === 'seen' && inYear(s.seenAt, y));
      const nr = s => Object.values(s.ratings || {}).filter(Boolean).length;
      const best = t => seen.filter(s => s.type === t && avgRating(s) >= 3.5).sort((a, b) => avgRating(b) - avgRating(a) || nr(b) - nr(a))[0] || null;
      return { bestMovie: best('movie'), bestTv: best('tv'), movieMin: seen.filter(s => s.type === 'movie').reduce((a, s) => a + (Number(s.runtime) || 0), 0) };
    })(),
    pins: D.pins.filter(x => dIn(x.date, y)),
    // 1.57.0: el carro en el año (lo que costó, tanqueadas y km recorridos)
    car: carCfg() ? { cost: carSpends().filter(e => dIn(e.date, y)).reduce((s, e) => s + e.amount, 0), fills: fuelings().filter(f => dIn(f.date, y)).length, km: kmBetween(`${y}-01-01`, `${y}-12-31`) } : null,
    cravings: D.cravings.filter(c => c.done && !c.fav && inYear(c.doneAt, y)).length,
    gustos: D.expenses.filter(e => e.type !== 'settle' && dIn(e.date, y) && ['🍽️', '🎬', '🎉'].includes(e.cat)).reduce((s, e) => s + e.amount, 0),
    saved: D.money.filter(g => g.kind === 'goal').reduce((s, g) => s + (g.log || []).filter(l => inYear(l.at, y)).reduce((a, l) => a + (Number(l.amount) || 0), 0), 0),
    topPlace: (() => { const c = {}; D.places.forEach(pl => { const n = (pl.visits || []).filter(v => dIn(v.date, y)).length; if (n) c[pl.name] = n; }); return Object.entries(c).sort((a, b) => b[1] - a[1])[0]; })(),
    // 1.47.0: lo que se fue agregando después
    ...(() => {
      const both = d => p && d?.[me] && d?.[p];
      const gd = (D.guess || []).filter(g => dIn(g.id, y) && both(g)), hits = (a, b) => gd.filter(g => g[a].guess === g[b].me).length;
      const lv = (col, who) => (D[col] || []).find(d => d.id === 'p-' + who)?.lv || 1;
      return {
        hearts: (D.thinks || []).filter(t => dIn(t.id, y)).reduce((s, t) => s + [me, p].reduce((a, u) => a + (Number(t[u]) || 0), 0), 0),
        guess: gd.length, hitsMe: p ? hits(me, p) : 0, hitsThem: p ? hits(p, me) : 0, perfect: gd.filter(g => g[me].guess === g[p].me && g[p].guess === g[me].me).length,
        diary: (D.diary || []).filter(d => dIn(d.id, y) && (d[me] || (p && d[p]))).length, diaryBoth: (D.diary || []).filter(d => dIn(d.id, y) && both(d)).length,
        sorpresa: (D.sorpresa || []).filter(d => dIn(d.id, y)).reduce((s, d) => s + spMoments(d).filter(([, x]) => p && x[me] && x[p]).length, 0),
        dailyBoth: (D.daily || []).filter(d => dIn(d.id, y) && both(d)).length,
        written: (D.answers || []).filter(a => dIn(a.id, y) && a.mq).length + (D.guess || []).filter(g => dIn(g.id, y) && g.mq).length,
        talk: [...(D.answers || []), ...(D.guess || [])].filter(x => dIn(x.id, y)).reduce((s, x) => s + (x.chat || []).length + Object.keys(x.react || {}).length, 0),
        ligaMe: (D.liga || []).filter(l => /^\d{4}-\d{2}$/.test(l.id) && dIn(l.id, y) && l.closed && (l.winners || []).includes(me)).length,
        ligaThem: p ? (D.liga || []).filter(l => /^\d{4}-\d{2}$/.test(l.id) && dIn(l.id, y) && l.closed && (l.winners || []).includes(p)).length : 0,
        mejengas: (D.mejengas || []).filter(m => m.status === 'final' && dIn(m.date, y)).length,
        games: [[gateOn('s-fruta'), '🍍 Pura fruta', 'fruta'], [gateOn('s-arrows'), '🏹 Flechas', 'arrows']].filter(([on]) => on).map(([, n, c]) => [n, lv(c, me) - 1, p ? lv(c, p) - 1 : 0]).filter(([, a, b]) => a + b > 0),
        pet: (D.pet || []).find(x => x.id === 'main' && x.hatchedAt),
        // 1.48.0: su canción del año = la que más se dedicaron (y si no, la que más eligieron como canción del día)
        song: (() => {
          const c = {};
          for (const s of D.songs || []) for (const d of s.deds?.length ? s.deds : s.dedication?.at ? [s.dedication] : []) if (inYear(d.at, y)) c[s.title + '\u0000' + (s.artist || '')] = (c[s.title + '\u0000' + (s.artist || '')] || [0, 0]).map((v, i) => v + (i === 0 ? 1 : 0));
          for (const m of (D.moods || []).filter(m => dIn(m.id, y))) for (const x of Object.values(m.songs || {})) if (x?.title) { const k = x.title + '\u0000' + (x.artist || ''); c[k] = (c[k] || [0, 0]); c[k][1]++; }
          const top = Object.entries(c).sort((a, b) => b[1][0] - a[1][0] || b[1][1] - a[1][1])[0];
          return top ? { title: top[0].split('\u0000')[0], artist: top[0].split('\u0000')[1], ded: top[1][0], day: top[1][1] } : null;
        })(),
      };
    })(),
  };
}

function render() {
  const years = new Set([today().getFullYear()]);
  if (S.settings.start) for (let y = parseDate(S.settings.start).getFullYear(); y <= today().getFullYear(); y++) years.add(y);
  const s = stats(year), pn = esc(partnerName()), mn = esc(myName() || 'Tú');
  const cover = s.photos.sort((a, b) => b.date.localeCompare(a.date))[0];
  const card = (big, text, extra = '') => `<div class="glass story"><div class="big grad-text">${big}</div><p class="muted" style="margin:6px 0 0">${text}</p>${extra}</div>`;
  const parts = [];
  parts.push(card(s.together.toLocaleString('es'), `días juntos en ${year}`));
  if (cover) parts.push(`<div class="glass story"><span class="label" style="justify-content:center">${icon('photo')} El momento del año</span>
    <img data-thumb="${cover.id}" alt=""><h2 style="margin-top:12px">${esc(cover.title)}</h2></div>`);
  if (s.moments) parts.push(card(s.moments, `${s.moments === 1 ? 'momento guardado' : 'momentos guardados'}, ${plural(s.photos.length, 'con foto', 'con foto')}`));
  if (s.notesMe + s.notesThem) parts.push(card(s.notesMe + s.notesThem, `notas de amor: ${mn} escribió ${s.notesMe} y ${pn} ${s.notesThem}`));
  if (s.answers) parts.push(card(s.answers, 'preguntas del día respondidas por los dos'));
  if (s.trips.length) parts.push(card(s.trips.length, `${s.trips.length === 1 ? 'viaje' : 'viajes'}: ${s.trips.map(t => esc(t.name)).join(', ')}`));
  if (s.places) parts.push(card(s.places, `salidas a comer registradas${s.topPlace ? `; su favorito: <b>${esc(s.topPlace[0])}</b> (${plural(s.topPlace[1], 'vez', 'veces')})` : ''}`));
  if (s.shows.length) parts.push(card(s.shows.length, `pelis y series vistas${s.shows.length <= 4 ? ': ' + s.shows.map(x => esc(x.title)).join(', ') : ''}${s.movieMin >= 60 ? ` · unas ${plural(Math.round(s.movieMin / 60), 'hora', 'horas')} de películas 🍿` : ''}`));
  for (const [x, label] of [[s.bestMovie, 'su peli del año'], [s.bestTv, 'su serie del año']]) if (x)
    parts.push(card(`${x.type === 'tv' ? '📺' : '🎬'} ${esc(x.title)}`, `${label} · ★ ${avgRating(x).toFixed(1).replace('.0', '')}${Object.values(x.ratings || {}).filter(Boolean).length > 1 ? ' entre los dos' : ''}`));
  if (s.pins.length) { const cs = new Set(s.pins.map(x => x.country).filter(Boolean)); parts.push(card(s.pins.length, `lugares nuevos en el mapa${cs.size ? ` en ${plural(cs.size, 'país', 'países')}` : ''}`)); }
  if (s.saved > 0) parts.push(card(fmtMoney(s.saved), 'ahorrados en sus alcancías 🐷'));
  if (s.song) parts.push(card(`🎵 ${esc(s.song.title)}`, `su canción del año${s.song.artist ? ` · ${esc(s.song.artist)}` : ''}${s.song.ded ? ` · se la dedicaron ${plural(s.song.ded, 'vez', 'veces')}` : ''}${s.song.day ? ` · ${plural(s.song.day, 'vez', 'veces')} canción del día` : ''}`));
  if (s.hearts) parts.push(card(s.hearts.toLocaleString('es'), 'corazones «Pensando en ti» entre los dos ❤️'));
  if (s.guess) parts.push(card(`${s.hitsMe} · ${s.hitsThem}`, `aciertos en ¿Qué respondería? (${mn} · ${pn}) en ${plural(s.guess, 'día', 'días')}${s.perfect ? `; ${plural(s.perfect, 'día perfecto', 'días perfectos')} 💞` : ''}`));
  if (s.diary) parts.push(card(s.diary, `días con algo en su diario${s.diaryBoth ? `, ${s.diaryBoth} escritos por los dos` : ''} 📖`));
  if (s.sorpresa) parts.push(card(s.sorpresa, 'momentos sorpresa con foto de los dos ⚡'));
  if (s.ligaMe + s.ligaThem) parts.push(card(`${s.ligaMe} · ${s.ligaThem}`, `meses ganados en la Liga (${mn} · ${pn}) 🏆`));
  if (s.games.length) parts.push(`<div class="glass story"><span class="label" style="justify-content:center">🎮 Sus juegos</span>
    ${s.games.map(([n, a, b]) => `<p class="small" style="margin:8px 0 0">${n}: ${mn} pasó ${plural(a, 'nivel', 'niveles')} · ${pn} ${plural(b, 'nivel', 'niveles')}</p>`).join('')}</div>`);
  if (s.pet) { const born = new Date(s.pet.hatchedAt), days = Math.max(0, Math.floor((Date.now() - s.pet.hatchedAt) / 864e5));
    parts.push(card(`${s.pet.species || '🐾'} ${esc(s.pet.name || 'Su mascota')}`, born.getFullYear() === year ? `nació este año, el ${born.toLocaleDateString('es', { day: 'numeric', month: 'long' })}` : `los acompaña desde hace ${plural(days, 'día', 'días')}`)); }
  const small = [
    [s.cravings, 'antojos cumplidos'], [s.challenges, 'retos cumplidos'], [s.bucket, 'sueños de la bucket list cumplidos'], [s.coupons, 'cupones canjeados'], [s.quiz, 'rondas del quiz'],
    [s.dailyBoth, 'días con foto del día de los dos'], [s.written, 'preguntas que se escribieron'], [s.talk, 'reacciones y comentarios a sus respuestas'], [s.mejengas, 'mejengas jugadas ⚽'],
  ].filter(x => x[0]);
  if (small.length) parts.push(`<div class="grid2">${small.map(([n, t]) => `<div class="glass center"><div class="money grad-text">${n}</div><div class="small muted">${t}</div></div>`).join('')}</div>`);
  if (s.moodMe || s.moodThem) parts.push(`<div class="glass story"><span class="label" style="justify-content:center">Su ánimo más frecuente</span>
    <div class="grid2" style="margin-top:12px"><div><div style="font-size:46px">${s.moodMe || '·'}</div><div class="small muted">${mn}</div></div>
    <div><div style="font-size:46px">${s.moodThem || '·'}</div><div class="small muted">${pn}</div></div></div></div>`);
  // El monto solo lo ve el dueño del carro (1.59.0); la pareja ve los km y las tanqueadas
  if (s.car?.cost && carMine()) parts.push(card(`🚗 ${fmtMoney(s.car.cost)}`, `lo que les costó el carro${s.car.fills ? ` · ${plural(s.car.fills, 'tanqueada', 'tanqueadas')}` : ''}${s.car.km ? ` · ${Math.round(s.car.km).toLocaleString('es')} km recorridos` : ''}`));
  else if (s.car?.km) parts.push(card(`🚗 ${Math.round(s.car.km).toLocaleString('es')} km`, `recorridos en el carro${s.car.fills ? ` · ${plural(s.car.fills, 'tanqueada', 'tanqueadas')}` : ''}`));
  if (s.spent) parts.push(card(fmtMoney(s.spent), `gastados juntos (según Gastos)${s.gustos ? `, ${fmtMoney(s.gustos)} en comida, salidas y fiestas` : ''}`));
  paint('s-summary', `${backBar(`Su ${year}`)}
    <div class="chips scroll">${[...years].sort((a, b) => b - a).map(y => `<button class="chip ${y === year ? 'on' : ''}" onclick="setYear(${y})">${y}</button>`).join('')}</div>
    ${parts.join('')}
    <p class="small muted center" style="margin:0">Mientras más usen la app, más completo queda su resumen.</p>`);
  loadPhotos($('s-summary'));
}
function setYear(y) { year = y; render(); }

on('moments notes coupons answers challenges bucket places trips expenses moods quiz shows pins cravings money guess diary sorpresa thinks daily liga mejengas fruta arrows pet songs car', () => { if ($('s-summary').classList.contains('active')) render(); });
onShow('s-summary', render);
expose({ setYear });
