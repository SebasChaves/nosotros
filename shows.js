// Películas y series: por ver, viendo y vistas. Con clave de TMDB busca títulos con póster, dónde verlos, tráiler y duración.
import { setDoc, updateDoc, increment } from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-firestore.js';
import { $, S, esc, icon, paint, on, expose, toast, openSheet, closeSheet, write, ref, newRef, go,
         nameOf, partnerUid, uid, softDelete } from './core.js';
import { TMDB_KEY } from './tmdb-config.js';
import { notify, meForPartner } from './push.js';
import { backBar } from './lists.js';
import { createList } from './decide.js';

export const HAS_TMDB = !!TMDB_KEY;
export const IMG = (path, w = 342) => path ? `https://image.tmdb.org/t/p/w${w}${path}` : '';
const STATUS = [['want', 'Por ver'], ['watching', 'Viendo'], ['seen', 'Vistas']];
const SORTS = { want: [['recent', 'Recientes'], ['hype', '🔥 Más ganas'], ['az', 'A–Z']], watching: [['recent', 'Recientes'], ['az', 'A–Z']],
  seen: [['recent', 'Recientes'], ['rating', '⭐ Mejor nota'], ['az', 'A–Z']] };
const REGION = { CRC: 'CR', MXN: 'MX', COP: 'CO', GTQ: 'GT', PEN: 'PE', ARS: 'AR', CLP: 'CL', EUR: 'ES', USD: 'US' };
export const region = () => REGION[S.settings.currency] || 'CR';
let tab = 'want', kind = 'all', openId = null, searchTimer = null, q = '', sortBy = 'recent', prov = '', editing = null;

export async function tmdb(path, params = {}) {
  const long = TMDB_KEY.length > 40; // token de lectura (v4) o clave corta (v3)
  const qs = new URLSearchParams({ language: 'es-MX', ...params, ...(long ? {} : { api_key: TMDB_KEY }) });
  const res = await fetch(`https://api.themoviedb.org/3/${path}?${qs}`, long ? { headers: { Authorization: `Bearer ${TMDB_KEY}` } } : {});
  if (!res.ok) throw new Error('TMDB ' + res.status);
  return res.json();
}

/* ---------- Ayudas ---------- */
export const avgRating = s => { const v = Object.values(s.ratings || {}).filter(Boolean); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : 0; };
const hypeN = s => Object.values(s.hype || {}).filter(Boolean).length;
const mins = m => m >= 60 ? `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}` : `${m} min`;
// Sin las variantes «with Ads» / «Amazon Channel» que repiten la misma plataforma (igual que el buscador)
const provNames = reg => [...new Set([...(reg.flatrate || []), ...(reg.free || []), ...(reg.ads || [])].map(p => p.provider_name)
  .filter(n => !/channel|with ads|con anuncios|basic/i.test(n)))].slice(0, 4);
// Lo que se guarda del detalle de TMDB: plataformas en su país, tráiler de YouTube, géneros, duración y próximo capítulo
function detailPatch(d, type) {
  const vids = (d.videos?.results || []).filter(v => v.site === 'YouTube' && /^[\w-]{6,20}$/.test(v.key || ''));
  const trailer = ['Trailer', 'Teaser'].flatMap(t => [...vids.filter(v => v.type === t && v.iso_639_1 === 'es'), ...vids.filter(v => v.type === t)])[0];
  const out = { providers: provNames(d['watch/providers']?.results?.[region()] || {}), trailer: trailer?.key || null,
    genres: (d.genres || []).map(g => g.name).slice(0, 3), provAt: Date.now() };
  if (type === 'movie') out.runtime = d.runtime || null;
  else { out.epRuntime = d.episode_run_time?.[0] || d.last_episode_to_air?.runtime || null; out.nextEp = d.next_episode_to_air?.air_date || null; }
  return out;
}
const detailOf = (type, id) => tmdb(`${type}/${id}`, { append_to_response: 'videos,watch/providers', include_video_language: 'es,en' });

/* ---------- Lista ---------- */
const inTab = () => S.data.shows.filter(s => (s.status || 'want') === tab && (kind === 'all' || s.type === kind));
function listHtml(items) {
  const n = q.trim().toLowerCase();
  const sort = { recent: (a, b) => tab === 'seen' ? (b.seenAt || 0) - (a.seenAt || 0) : b.createdAt - a.createdAt,
    hype: (a, b) => hypeN(b) - hypeN(a) || b.createdAt - a.createdAt, rating: (a, b) => avgRating(b) - avgRating(a) || (b.seenAt || 0) - (a.seenAt || 0),
    az: (a, b) => a.title.localeCompare(b.title, 'es') }[sortBy];
  const list = items.filter(s => (!n || s.title.toLowerCase().includes(n)) && (!prov || (s.providers || []).includes(prov))).sort(sort);
  const p = partnerUid(), both = s => s.ratings?.[uid()] && p && s.ratings?.[p];
  if (!list.length) return `<div class="glass center"><p class="muted" style="margin:0">${items.length ? 'Nada coincide con lo que buscan' : tab === 'want' ? 'Agreguen pelis y series que quieren ver' : tab === 'watching' ? 'Nada en curso' : 'Cuando terminen una, aparece aquí'}</p></div>`;
  return `<div class="posters">${list.map(s => `<button class="poster" onclick="openShow('${s.id}')">
      <span class="img">${s.poster ? `<img src="${IMG(s.poster, 342)}" alt="" loading="lazy">` : (s.type === 'tv' ? '📺' : '🎬')}
        ${s.status !== 'seen' && hypeN(s) ? `<span class="tag hype" aria-label="Ganas de verla">${'🔥'.repeat(hypeN(s))}</span>` : ''}
        ${s.newSeason ? `<span class="tag new">🆕 Temporada ${s.newSeason}</span>` : s.status === 'watching' && s.type === 'tv' && s.apart ? `<span class="tag">Tú E${myProg(s).e}${s.progressBy?.[partnerUid()] ? ` · ${esc(nameOf(partnerUid()).split(' ')[0])} E${s.progressBy[partnerUid()].e}` : ''}</span>` : s.status === 'watching' && s.type === 'tv' && s.progress ? `<span class="tag">T${s.progress.s} · E${s.progress.e}</span>` : ''}
        ${s.status === 'seen' && both(s) ? `<span class="tag rate">★ ${avgRating(s).toFixed(1).replace('.0', '')}</span>` : ''}</span>
      <b>${esc(s.title)}</b><small>${[s.year, s.type === 'tv' ? 'Serie' : 'Película'].filter(Boolean).join(' · ')}</small></button>`).join('')}</div>`;
}
function render() {
  const all = S.data.shows, items = inTab();
  const count = st => all.filter(s => (s.status || 'want') === st).length;
  const provs = [...new Set(items.flatMap(s => s.providers || []))].filter(n => !/channel|with ads|con anuncios|basic/i.test(n)).sort((a, b) => a.localeCompare(b, 'es'));
  if (prov && !provs.includes(prov)) prov = '';
  if (!SORTS[tab].some(([k]) => k === sortBy)) sortBy = 'recent';
  const tools = items.length > 5 || provs.length > 1;
  if (!tools) q = '';
  paint('s-shows', `${backBar('Pelis y series', 's-more', `<button class="btn small" onclick="openAddShow()">${icon('plus')} Agregar</button>`)}
    <div class="seg">${STATUS.map(([k, l]) => `<button class="${tab === k ? 'on' : ''}" onclick="showsTab('${k}')">${l} · ${count(k)}</button>`).join('')}</div>
    <div class="row"><div class="chips">${[['all', 'Todo'], ['movie', 'Películas'], ['tv', 'Series']].map(([k, l]) => `<button class="chip ${kind === k ? 'on' : ''}" onclick="showsKind('${k}')">${l}</button>`).join('')}</div></div>
    ${tab === 'want' && count('want') >= 2 ? `<button class="btn ghost" onclick="showsToDecide()">${icon('dice')} ¿Qué vemos hoy?</button>` : ''}
    ${HAS_TMDB ? `<div class="grid2"><button class="btn" onclick="openFinder()">🔎 Buscar qué ver</button><button class="btn ghost" onclick="openSuggestions()">✨ Sugerencias</button></div>` : ''}
    ${tools ? `<div class="sh-tools"><input type="search" id="shQ" placeholder="Buscar en la lista…" value="${esc(q)}" autocomplete="off" aria-label="Buscar en la lista" oninput="showsQ(this.value)">
      <div class="grid2"><select aria-label="Ordenar" onchange="showsSort(this.value)">${SORTS[tab].map(([k, l]) => `<option value="${k}" ${sortBy === k ? 'selected' : ''}>${l}</option>`).join('')}</select>
        <select aria-label="Plataforma" onchange="showsProv(this.value)"><option value="">Todas las plataformas</option>${provs.map(x => `<option value="${esc(x)}" ${prov === x ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select></div></div>` : ''}
    <div id="shList">${listHtml(items)}</div>
    ${HAS_TMDB ? '<p class="tiny muted center" style="margin:0">Datos de películas por TMDB. Este producto usa la API de TMDB pero no está avalado ni certificado por TMDB.</p>' : ''}`);
}
function showsTab(t) { tab = t; render(); }
function showsKind(k) { kind = k; render(); }
// La búsqueda solo repinta la lista (así no se pierde el teclado)
function showsQ(v) { q = v; const box = $('shList'); if (box) box.innerHTML = listHtml(inTab()); }
function showsSort(v) { sortBy = v; render(); }
function showsProv(v) { prov = v; render(); }

/* ---------- Temporadas nuevas ----------
   Una vez al día (por teléfono) revisa en TMDB las series que están viendo o vieron: si hay más temporadas que las
   guardadas, se marca 🆕 y se avisa (con la fecha del próximo capítulo si se sabe). El Worker usa nextEp para avisar
   al teléfono el día que sale un capítulo (docs/NOTIFICACIONES.md). */
async function checkSeasons() {
  if (!HAS_TMDB) return;
  try { if (localStorage.getItem('futari-seasons') === new Date().toDateString()) return; localStorage.setItem('futari-seasons', new Date().toDateString()); } catch {}
  const list = S.data.shows.filter(s => s.type === 'tv' && s.tmdbId && (s.status === 'watching' || s.status === 'seen')).slice(0, 20);
  for (const s of list) {
    const d = await tmdb(`tv/${s.tmdbId}`).catch(() => null); if (!d) continue;
    const n = d.number_of_seasons || 0, next = d.next_episode_to_air?.air_date || null;
    const patch = {};
    if (s.seasons && n > s.seasons && !s.newSeason) patch.newSeason = n;
    if (!s.seasons && n) patch.seasons = n;
    if ((s.nextEp || null) !== next) patch.nextEp = next;
    if (Object.keys(patch).length) write(updateDoc(ref('shows', s.id), patch));
    if (patch.newSeason) toast(`🆕 «${s.title}» tiene temporada ${n}`);
  }
}
function seenNewSeason(id) { const s = S.data.shows.find(x => x.id === id); if (s?.newSeason) write(updateDoc(ref('shows', id), { seasons: s.newSeason, newSeason: null })); }

/* ---------- Agregar ---------- */
function openAddShow() {
  openSheet(`<div class="stack"><h2>Agregar película o serie</h2>
    ${HAS_TMDB ? `<input id="shSearch" placeholder="Busca el nombre…" autocomplete="off" aria-label="Buscar" oninput="searchShows(this.value)">
      <div id="shResults" class="stack" style="gap:4px"></div>
      <button class="link" onclick="manualShow()">No la encuentro, agregar a mano</button>` : manualForm()}
  </div>`);
  setTimeout(() => $('shSearch')?.focus(), 50);
}
const manualForm = () => `<input id="shTitle" placeholder="Nombre" maxlength="80" aria-label="Nombre">
  <div class="grid2"><select id="shType" aria-label="Tipo"><option value="movie">Película</option><option value="tv">Serie</option></select>
    <input id="shWhere" placeholder="Dónde verla" maxlength="60" aria-label="Plataforma"></div>
  <button class="btn" onclick="saveManualShow()">Agregar</button>`;
const whereList = v => [...new Set(v.split(',').map(x => x.trim()).filter(Boolean))].slice(0, 4);
function manualShow() { $('sheetBody').querySelector('.stack').innerHTML = `<h2>Agregar a mano</h2>${manualForm()}`; }
function saveManualShow() {
  const title = $('shTitle').value.trim(); if (!title) return toast('Pon el nombre');
  write(setDoc(newRef('shows'), { title, type: $('shType').value, providers: whereList($('shWhere').value), status: 'want', ratings: {}, by: uid(), createdAt: Date.now() }));
  tab = 'want'; closeSheet(); toast('Agregada a la lista');
}
let lastResults = [];
function searchShows(v) {
  clearTimeout(searchTimer);
  if (v.trim().length < 2) { $('shResults').innerHTML = ''; return; }
  searchTimer = setTimeout(async () => {
    try {
      const data = await tmdb('search/multi', { query: v.trim(), include_adult: 'false' });
      lastResults = (data.results || []).filter(r => r.media_type === 'movie' || r.media_type === 'tv').slice(0, 8);
      const box = $('shResults'); if (!box) return;
      box.innerHTML = lastResults.length ? lastResults.map((r, i) => {
        const title = r.title || r.name, year = (r.release_date || r.first_air_date || '').slice(0, 4);
        const have = S.data.shows.some(s => s.tmdbId === r.id && s.type === r.media_type);
        return `<button class="result" onclick="pickShow(${i})" ${have ? 'disabled style="opacity:.5"' : ''}>
          ${r.poster_path ? `<img src="${IMG(r.poster_path, 92)}" alt="">` : `<span class="ph">${r.media_type === 'tv' ? '📺' : '🎬'}</span>`}
          <span class="grow"><b>${esc(title)}</b><span class="sub small muted" style="display:block">${[year, r.media_type === 'tv' ? 'Serie' : 'Película'].filter(Boolean).join(' · ')}${have ? ' · ya está en la lista' : ''}</span></span></button>`;
      }).join('') : '<p class="small muted center">Sin resultados</p>';
    } catch (e) { console.error(e); const box = $('shResults'); if (box) box.innerHTML = '<p class="small muted center">No se pudo buscar. Revisa la conexión o agrégala a mano.</p>'; }
  }, 350);
}
async function pickShow(i, keep = false) {
  const r = lastResults[i]; if (!r) return;
  if (keep) { const b = document.querySelector(`[data-sug="${i}"]`); if (b) { b.disabled = true; b.textContent = '✓'; } }
  await addFromTmdb(r);
  if (!keep) { tab = 'want'; closeSheet(); }
  toast('Agregada a Por ver');
}
// Agrega un resultado de TMDB a «Por ver» con sus plataformas (en la región de ustedes), tráiler, duración y temporadas
export async function addFromTmdb(r) {
  const type = r.media_type;
  let extra = { providers: [] }, seasons = null;
  try { const d = await detailOf(type, r.id); extra = detailPatch(d, type); seasons = type === 'tv' ? d.number_of_seasons || null : null; } catch {}
  write(setDoc(newRef('shows'), {
    title: r.title || r.name, type, year: (r.release_date || r.first_air_date || '').slice(0, 4), tmdbId: r.id,
    poster: r.poster_path || null, overview: (r.overview || '').slice(0, 600), seasons, ...extra,
    status: 'want', ratings: {}, by: uid(), createdAt: Date.now(),
  }));
}
// Al abrir el detalle: si los datos de TMDB tienen más de una semana (o nunca se bajaron), se actualizan.
// Así las plataformas no se quedan viejas (una peli que se pasa de Netflix a Disney+) y las viejas ganan tráiler y duración.
const refreshed = new Set();
async function refreshShow(s) {
  if (!HAS_TMDB || !s.tmdbId || refreshed.has(s.id) || (s.provAt && Date.now() - s.provAt < 7 * 864e5)) return;
  refreshed.add(s.id);
  const d = await detailOf(s.type, s.tmdbId).catch(() => null); if (!d) return;
  const patch = detailPatch(d, s.type);
  if (s.type === 'tv' && !s.seasons && d.number_of_seasons) patch.seasons = d.number_of_seasons;
  if (S.data.shows.some(x => x.id === s.id)) write(updateDoc(ref('shows', s.id), patch));
}

/* ---------- Sugerencias ---------- */
// Recomendaciones de TMDB a partir de lo que vieron y les gustó (o de lo que tienen por ver). Sin datos: lo más visto de la semana.
async function openSuggestions() {
  openSheet('<div class="stack" id="sugBox"><h2>✨ Sugerencias</h2><p class="small muted center">Buscando ideas…</p></div>');
  const withId = S.data.shows.filter(s => s.tmdbId);
  const liked = withId.filter(s => s.status === 'seen' && Object.values(s.ratings || {}).some(v => v >= 4));
  const seeds = (liked.length ? liked : withId.filter(s => s.status === 'seen').length ? withId.filter(s => s.status === 'seen') : withId)
    .sort((a, b) => (b.seenAt || b.createdAt || 0) - (a.seenAt || a.createdAt || 0)).slice(0, 6);
  const have = new Set(S.data.shows.map(s => `${s.type}-${s.tmdbId}`));
  const found = new Map();
  try {
    if (seeds.length) {
      const lists = await Promise.all(seeds.map(s => tmdb(`${s.type}/${s.tmdbId}/recommendations`).then(d => ({ s, d })).catch(() => null)));
      for (const x of lists.filter(Boolean)) for (const r of (x.d.results || []).slice(0, 12)) {
        const type = r.media_type || x.s.type, key = `${type}-${r.id}`;
        if (have.has(key) || r.adult) continue;
        const f = found.get(key) || { ...r, media_type: type, n: 0, because: [] };
        f.n++; if (f.because.length < 2) f.because.push(x.s.title); found.set(key, f);
      }
    }
    if (found.size < 6) {
      const t = await tmdb('trending/all/week').catch(() => ({}));
      for (const r of (t.results || [])) { const key = `${r.media_type}-${r.id}`; if ((r.media_type === 'movie' || r.media_type === 'tv') && !have.has(key) && !found.has(key)) found.set(key, { ...r, n: 0, because: [] }); }
    }
  } catch {}
  lastResults = [...found.values()].sort((a, b) => b.n - a.n || (b.vote_average || 0) - (a.vote_average || 0)).slice(0, 18);
  const box = $('sugBox'); if (!box) return;
  box.innerHTML = `<h2>✨ Sugerencias</h2>${seeds.length ? '<p class="small muted" style="margin:0">Según lo que han visto y agregado</p>' : '<p class="small muted" style="margin:0">Lo más visto esta semana. Mientras más agreguen y califiquen, mejores sugerencias.</p>'}
    ${lastResults.length ? lastResults.map((r, i) => `<div class="result" style="cursor:default">${r.poster_path ? `<img src="${IMG(r.poster_path, 92)}" alt="">` : `<span class="ph">${r.media_type === 'tv' ? '📺' : '🎬'}</span>`}
      <span class="grow"><b>${esc(r.title || r.name)}</b><span class="sub small muted" style="display:block">${[(r.release_date || r.first_air_date || '').slice(0, 4), r.media_type === 'tv' ? 'Serie' : 'Película', r.vote_average ? '★ ' + r.vote_average.toFixed(1) : ''].filter(Boolean).join(' · ')}</span>
        ${r.because.length ? `<span class="tiny muted" style="display:block">${seeds.every(s => s.status === 'seen') ? 'Porque vieron' : 'Parecida a'} ${r.because.map(esc).join(' y ')}</span>` : ''}</span>
      <button class="btn small" data-sug="${i}" aria-label="Agregar a Por ver" onclick="pickShow(${i},true)">${icon('plus')}</button></div>`).join('') : '<p class="small muted center">No se pudieron cargar sugerencias. Revisa la conexión.</p>'}`;
}

/* ---------- Detalle ---------- */
const VERDICT = d => d === 0 ? '💜 ¡Coincidieron!' : d === 1 ? '🤝 Casi lo mismo' : '😅 No se ponen de acuerdo';
function openShow(id) {
  const s = S.data.shows.find(x => x.id === id); if (!s) { closeSheet(); return; }
  if (s.newSeason) setTimeout(() => seenNewSeason(id), 4000);
  openId = id; editing = null;
  refreshShow(s);
  const p = partnerUid(), pn = p ? esc(nameOf(p).split(' ')[0]) : 'Tu pareja', mine = s.ratings?.[uid()] || 0, theirs = p ? s.ratings?.[p] || 0 : 0;
  const st = s.status || 'want', myRev = s.reviews?.[uid()] || '', theirRev = p ? s.reviews?.[p] || '' : '';
  const hypeMe = !!s.hype?.[uid()], hypeThem = !!(p && s.hype?.[p]);
  const len = s.type === 'movie' ? (s.runtime ? mins(s.runtime) : '') : s.epRuntime ? `${mins(s.epRuntime)} por capítulo` : '';
  openSheet(`<div class="stack" id="showDetail">
    <div class="show-head">${s.poster ? `<img src="${IMG(s.poster, 342)}" alt="">` : ''}
      <div class="stack" style="gap:6px"><h2>${esc(s.title)}</h2>
        <span class="small muted">${[s.year, s.type === 'tv' ? 'Serie' : 'Película', s.seasons ? `${s.seasons} temporadas` : '', len].filter(Boolean).join(' · ')}</span>
        ${s.genres?.length ? `<span class="tiny muted">${s.genres.map(esc).join(' · ')}</span>` : ''}
        ${s.newSeason ? `<span class="pill hot">🆕 Salió la temporada ${s.newSeason}</span>` : ''}${s.nextEp && s.nextEp >= new Date().toISOString().slice(0, 10) ? `<span class="tiny muted">Próximo capítulo: ${new Date(s.nextEp + 'T12:00').toLocaleDateString('es', { day: 'numeric', month: 'long' })}</span>` : ''}
        ${s.providers?.length ? `<div class="chips">${s.providers.map(x => `<span class="pill">${esc(x)}</span>`).join('')}</div>` : s.tmdbId ? '<span class="tiny muted">No está en streaming en su país</span>' : ''}
        <span class="tiny muted">La agregó ${esc(nameOf(s.by))}</span></div></div>
    ${s.overview ? `<p class="small" style="margin:0;line-height:1.5;color:color-mix(in srgb,var(--text) 85%,transparent)">${esc(s.overview)}</p>` : ''}
    <div class="sh-actions">${s.trailer ? `<a class="btn ghost small" style="text-decoration:none" href="https://www.youtube.com/watch?v=${esc(s.trailer)}" target="_blank" rel="noopener">▶️ Ver tráiler</a>` : ''}
      ${st !== 'seen' ? `<button class="btn ghost small ${hypeMe ? 'on' : ''}" aria-pressed="${hypeMe}" onclick="hypeShow('${id}')">🔥 ${hypeMe ? 'Te mueres por verla' : 'Me muero por verla'}</button>` : ''}
      <button class="btn ghost small" onclick="editShow('${id}')">✏️ Editar</button></div>
    ${st !== 'seen' && hypeThem ? `<p class="tiny muted" style="margin:0">🔥 ${pn} ${hypeMe ? 'también se muere' : 'se muere'} por verla</p>` : ''}
    <div class="seg">${STATUS.map(([k, l]) => `<button class="${st === k ? 'on' : ''}" onclick="setShowStatus('${id}','${k}')">${l.replace('Vistas', 'Vista')}</button>`).join('')}</div>
    ${s.type === 'tv' && st === 'watching' ? progressBox(s) : ''}
    ${st === 'seen' ? `<div class="glass tight stack" style="gap:8px"><div class="row"><span class="small muted">Tu nota</span><span class="stars">${[1, 2, 3, 4, 5].map(i =>
      `<button class="${i <= mine ? 'on' : ''}" aria-label="${i} estrellas" onclick="rateShow('${id}',${i})">${icon('star')}</button>`).join('')}</span></div>
      ${theirs && mine ? `<div class="row"><span class="small muted">Nota de ${pn}</span><span class="stars">${[1, 2, 3, 4, 5].map(i =>
        `<span style="color:${i <= theirs ? 'var(--g2)' : 'var(--line)'}">${icon('star')}</span>`).join('')}</span></div>
        <p class="small center" style="margin:0"><b>${VERDICT(Math.abs(mine - theirs))}</b></p>`
      : theirs ? `<p class="tiny muted" style="margin:0">🤫 ${pn} ya le puso nota. Pon la tuya para verla.</p>`
      : mine && p ? `<p class="tiny muted" style="margin:0">${pn} todavía no le pone nota. Cuando la ponga, la ven juntos.</p>` : ''}
      <textarea id="shRev" rows="2" maxlength="200" placeholder="¿Qué te pareció? (opcional)" aria-label="Tu comentario">${esc(myRev)}</textarea>
      <button class="btn small ghost" onclick="saveReview('${id}')">Guardar comentario</button>
      ${theirRev && mine ? `<p class="sh-rev">«${esc(theirRev)}» <span class="tiny muted">— ${pn}</span></p>` : theirRev ? `<p class="tiny muted" style="margin:0">💬 ${pn} dejó un comentario: lo ves cuando le pongas nota.</p>` : ''}</div>` : ''}
    <button class="btn danger" onclick="delShow('${id}')">${icon('trash')} Quitar de la lista</button></div>`);
}
/* ---------- Editar ----------
   El nombre se puede cambiar siempre; tipo y plataformas solo en las agregadas a mano (las de TMDB se actualizan solas). */
function editShow(id) {
  const s = S.data.shows.find(x => x.id === id), box = $('showDetail'); if (!s || !box) return;
  editing = id;
  box.innerHTML = `<h2>Editar</h2><label class="f" for="shTitle">Nombre</label><input id="shTitle" maxlength="80" value="${esc(s.title)}">
    ${s.tmdbId ? '<p class="tiny muted" style="margin:0">Las plataformas, la duración y el tráiler vienen de TMDB y se actualizan solos.</p>'
      : `<label class="f" for="shType">Tipo</label><select id="shType"><option value="movie" ${s.type === 'movie' ? 'selected' : ''}>Película</option><option value="tv" ${s.type === 'tv' ? 'selected' : ''}>Serie</option></select>
      <label class="f" for="shWhere">Dónde verla <span class="tiny muted">(si son varias, sepáralas con comas)</span></label><input id="shWhere" maxlength="60" value="${esc((s.providers || []).join(', '))}">`}
    <div class="grid2"><button class="btn ghost" onclick="openShow('${id}')">Cancelar</button><button class="btn" onclick="saveEditShow('${id}')">Guardar</button></div>`;
}
function saveEditShow(id) {
  const s = S.data.shows.find(x => x.id === id); if (!s) return;
  const title = $('shTitle').value.trim(); if (!title) return toast('Pon el nombre');
  const patch = { title };
  if (!s.tmdbId) { patch.type = $('shType').value; patch.providers = whereList($('shWhere').value); }
  write(updateDoc(ref('shows', id), patch)); editing = null; openShow(id); toast('Guardado');
}
function hypeShow(id) {
  const s = S.data.shows.find(x => x.id === id); if (!s) return;
  const on = !s.hype?.[uid()];
  write(updateDoc(ref('shows', id), { [`hype.${uid()}`]: on }));
  if (on) toast(s.hype?.[partnerUid()] ? '🔥🔥 ¡Los dos se mueren por verla! Va primero en «¿Qué vemos hoy?»' : '🔥 Anotado: sube en la lista');
}
function saveReview(id) {
  const v = ($('shRev')?.value || '').trim().slice(0, 200);
  write(updateDoc(ref('shows', id), { [`reviews.${uid()}`]: v })); toast(v ? 'Comentario guardado' : 'Comentario borrado');
}
/* ---------- En qué capítulo van ----------
   Juntos: progress {s, e} compartido. Cada uno (apart: true): progressBy.<uid> {s, e, at}; se ve en qué va el otro
   y si va adelante (sin spoilers). Al avanzar le llega un aviso (tipo «shows»), uno por serie que se reemplaza. */
const epN = p => p ? p.s * 1000 + p.e : 0;
const myProg = s => s.progressBy?.[uid()] || s.progress || { s: 1, e: 1 };
function stepper(id, p, who = '') {
  return `<div class="stepper"><button aria-label="Temporada anterior" onclick="stepShow('${id}','s',-1${who})">−</button><b>T${p.s}</b><button aria-label="Temporada siguiente" onclick="stepShow('${id}','s',1${who})">+</button></div>
    <div class="stepper"><button aria-label="Capítulo anterior" onclick="stepShow('${id}','e',-1${who})">−</button><b>E${p.e}</b><button aria-label="Capítulo siguiente" onclick="stepShow('${id}','e',1${who})">+</button></div>`;
}
function progressBox(s) {
  const id = s.id, p = partnerUid(), pn = p ? esc(nameOf(p)) : 'tu pareja';
  const seg = `<div class="seg" style="margin-bottom:8px"><button class="${s.apart ? '' : 'on'}" onclick="showApart('${id}',false)">👫 La vemos juntos</button><button class="${s.apart ? 'on' : ''}" onclick="showApart('${id}',true)">🙋 Cada uno a su ritmo</button></div>`;
  if (!s.apart) return `<div class="glass tight">${seg}<div class="row"><span class="small">Van en</span>${stepper(id, s.progress || { s: 1, e: 1 })}</div></div>`;
  const mine = myProg(s), theirs = p && s.progressBy?.[p], diff = epN(theirs) - epN(mine);
  return `<div class="glass tight">${seg}<p class="small" style="margin:0 0 6px">Tú vas en</p><div class="row" style="justify-content:flex-start;gap:12px">${stepper(id, mine, ",'me'")}</div>
    <p class="small" style="margin:8px 0 0">${theirs ? `${pn} va en <b>T${theirs.s} · E${theirs.e}</b>${diff > 0 ? ' · va adelante, ¡cuidado con los spoilers! 🤐' : diff < 0 ? ' · vas adelante tú 😏' : ' · van parejos 🤝'}` : `${pn} todavía no marca en qué va`}</p></div>`;
}
function showApart(id, on) {
  const s = S.data.shows.find(x => x.id === id); if (!s) return;
  const patch = { apart: on };
  if (on && !s.progressBy?.[uid()]) patch[`progressBy.${uid()}`] = { ...(s.progress || { s: 1, e: 1 }), at: Date.now() };
  write(updateDoc(ref('shows', id), patch));
}
const notifiedAt = {};
function setShowStatus(id, status) {
  const patch = { status };
  if (status === 'seen') patch.seenAt = Date.now();
  if (status === 'watching' && !S.data.shows.find(x => x.id === id)?.progress) patch.progress = { s: 1, e: 1 };
  const sh = S.data.shows.find(x => x.id === id), pt = S.data.pet.find(p => p.id === 'main');
  if (status === 'seen' && !sh?.coins && pt?.hatchedAt) { patch.coins = true; write(updateDoc(ref('pet', 'main'), { bonus: increment(3) })); }
  write(updateDoc(ref('shows', id), patch)); tab = status;
  if (status === 'seen') toast(patch.coins ? '¡Vista! Pónganle nota · +3 🪙 para su mascota' : '¡Vista! Pónganle nota');
}
function stepShow(id, k, d, who) {
  const s = S.data.shows.find(x => x.id === id); if (!s) return;
  const p = { ...(who === 'me' ? myProg(s) : s.progress || { s: 1, e: 1 }) };
  p[k] = Math.max(1, p[k] + d); if (k === 's' && d > 0) p.e = 1;
  if (who !== 'me') return write(updateDoc(ref('shows', id), { progress: { s: p.s, e: p.e } }));
  write(updateDoc(ref('shows', id), { [`progressBy.${uid()}`]: { s: p.s, e: p.e, at: Date.now() } }));
  // Aviso al otro solo al avanzar, y como mucho uno cada 20 minutos por serie (si marcan varios capítulos seguidos)
  if (d > 0 && Date.now() - (notifiedAt[id] || 0) > 20 * 60000) {
    notifiedAt[id] = Date.now();
    setTimeout(() => {
      const cur = myProg(S.data.shows.find(x => x.id === id) || s), theirs = S.data.shows.find(x => x.id === id)?.progressBy?.[partnerUid()];
      notify('shows', { title: `🎬 ${meForPartner()} va en «${s.title}» T${cur.s} · E${cur.e}`, body: theirs ? (epN(cur) > epN(theirs) ? 'Te lleva ventaja, ¡ojo con los spoilers!' : 'Todavía vas adelante 😏') : 'Marca en qué capítulo vas tú', url: './?open=shows', tag: 'show-' + id });
    }, 8000);
  }
}
function rateShow(id, n) { write(updateDoc(ref('shows', id), { [`ratings.${uid()}`]: n })); }
function delShow(id) { softDelete('shows', id, 'la peli o serie', { after: () => { openId = null; closeSheet(); } }); }

// Manda las pendientes a Decidir para elegir con match, al azar o por turnos. Las que tienen más 🔥 van primero.
function showsToDecide() {
  const opts = [...new Set(S.data.shows.filter(s => (s.status || 'want') === 'want' && (kind === 'all' || s.type === kind))
    .sort((a, b) => hypeN(b) - hypeN(a) || b.createdAt - a.createdAt).map(s => s.title))].slice(0, 30);
  if (opts.length < 2) return toast('Necesitan al menos 2 en "Por ver"');
  const name = 'Nuestra lista de pelis';
  const existing = S.data.lists.find(l => l.name === name);
  if (existing) { write(updateDoc(ref('lists', existing.id), { options: opts, votes: {} })); window.selectList(existing.id); }
  else createList(name, '🍿', opts);
  window.decideTab('lists'); go('s-decide'); toast('Lista lista en Decidir');
}

let seasonsChecked = false;
on('shows', () => {
  if (!seasonsChecked && S.data.shows.length) { seasonsChecked = true; setTimeout(checkSeasons, 3000); }
  // Repinta la lista sin perder lo que escriben en el buscador
  const typing = document.activeElement?.id === 'shQ';
  if (typing) showsQ(q); else render();
  // El detalle se repinta con los cambios del otro, salvo mientras editan o escriben un comentario
  const busy = editing || document.activeElement?.id === 'shRev';
  if (openId && !busy && $('showDetail') && $('sheet').classList.contains('show')) openShow(openId);
});
expose({ showApart, openSuggestions, showsTab, showsKind, showsQ, showsSort, showsProv, openAddShow, manualShow, saveManualShow, searchShows, pickShow, openShow,
  setShowStatus, stepShow, rateShow, delShow, showsToDecide, editShow, saveEditShow, hypeShow, saveReview });
