// Su playlist: canciones que les recuerdan momentos, con portada, adelanto de 30 s, "nuestra canción" y dedicatorias.
// Las portadas y los adelantos vienen de la búsqueda pública de Apple (iTunes Search, sin clave).
import { setDoc, updateDoc, deleteDoc, writeBatch, arrayUnion, increment } from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-firestore.js';
import { $, S, db, esc, icon, paint, on, onShow, expose, toast, openSheet, closeSheet, write, ref, newRef, ask, pick, celebrate, go, markActive,
         loadPhotos, cachePhoto, compressImage, photoError, todayKey, parseDate, fmtShort, nameOf, partnerUid, partnerName, uid, softDelete,
         profile, today, dayKey, plural } from './core.js';
import { backBar } from './lists.js';
import { notify, meForPartner } from './push.js';

let who = 'all', editing = null, results = [], newCover = null, audio = null, playing = null;
const service = url => /spotify/.test(url) ? ['Spotify', '#1DB954'] : /youtu/.test(url) ? ['YouTube', '#FF0033'] : /apple/.test(url) ? ['Apple Music', '#FA2D48'] : /deezer/.test(url) ? ['Deezer', '#A238FF'] : url ? ['Escuchar', 'var(--g1)'] : null;
const safe = u => /^https?:\/\//i.test(u || '') ? u : '';
// Botones para abrir la canción en cada app. Si guardaron un enlace de ese servicio se usa; si no, se abre la búsqueda (abre la app si está instalada).
// Íconos simples (blancos) para cada servicio.
const SVC_ICON = {
  'Spotify': '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10" fill="currentColor"/><g fill="none" stroke="#1DB954" stroke-width="1.9" stroke-linecap="round"><path d="M6.6 9.2c3.6-1.1 7.6-.8 10.9 1"/><path d="M7.2 12.4c2.9-.8 6.1-.5 8.7.9"/><path d="M7.8 15.4c2.2-.6 4.5-.4 6.5.7"/></g></svg>',
  'YouTube Music': '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10" fill="currentColor"/><circle cx="12" cy="12" r="5.6" fill="none" stroke="#FF0033" stroke-width="1.5"/><path d="M10.4 9.4v5.2l4.3-2.6z" fill="#FF0033"/></svg>',
  'Apple Music': '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M18 3.5v11.6a2.9 2.9 0 1 1-1.8-2.7V7.6l-7 1.5v8a2.9 2.9 0 1 1-1.8-2.7V5.6z"/></svg>',
};
const services = s => {
  const q = encodeURIComponent(`${s.title} ${s.artist || ''}`.trim()), u = safe(s.url);
  return [
    ['Spotify', '#1DB954', /spotify\./.test(u) ? u : `https://open.spotify.com/search/${q}`],
    ['YouTube Music', '#FF0033', /youtu/.test(u) ? u : `https://music.youtube.com/search?q=${q}`],
    ['Apple Music', '#FA2D48', /apple\.com/.test(u) ? u : safe(s.apple) || `https://music.apple.com/search?term=${q}`],
  ];
};
const country = () => ({ CRC: 'CR', MXN: 'MX', COP: 'CO', USD: 'US', EUR: 'ES' }[S.settings.currency] || 'CR');

// Dedicatoria pendiente para mí (la muestra la tarjeta Hoy)
export const songDedication = () => S.data.songs.find(s => s.dedication?.to === uid() && !s.dedication.seen);

function render() {
  const p = partnerUid(); replyTo = null;
  const ours = S.data.songs.find(s => s.ours);
  const list = S.data.songs.filter(s => (who === 'all' || s.by === who) && s !== ours).sort((a, b) => (b.date || '').localeCompare(a.date || '') || b.createdAt - a.createdAt);
  paint('s-music', `${backBar('Su playlist', 's-more', `<button class="btn small" onclick="addSong()">${icon('plus')} Canción</button>`)}
    ${ours ? `<div class="label">💞 Nuestra canción</div>${songCard(ours, true)}` : ''}
    <div class="chips"><button class="chip ${who === 'all' ? 'on' : ''}" onclick="songWho('all')">Todas · ${S.data.songs.length}</button>
      <button class="chip ${who === uid() ? 'on' : ''}" onclick="songWho('${uid()}')">Las que agregué</button>
      ${p ? `<button class="chip ${who === p ? 'on' : ''}" onclick="songWho('${p}')">Las de ${esc(partnerName())}</button>` : ''}</div>
    ${playerBar()}
    ${S.data.songs.length > 1 ? `<div class="grid2"><button class="btn ghost small" style="width:100%" onclick="playAll()">▶ Escuchar todas</button><button class="btn ghost small" style="width:100%" onclick="randomSong()">${icon('dice')} Una al azar</button></div>` : ''}
    ${S.data.songs.length ? `<div class="grid2"><button class="btn ghost small" style="width:100%" onclick="openDedics()">💌 Dedicatorias${dedCount() ? ` · ${dedCount()}` : ''}</button><button class="btn ghost small" style="width:100%" onclick="songGame()">🎮 Adivina la canción</button></div>` : ''}
    ${gameRecords()}
    ${S.data.songs.length ? `<div class="glass stack" style="gap:8px"><span class="label">💡 Sugerencia de hoy</span>${suggestionHTML(!songOfDay(uid()))}</div>` : ''}
    ${songDaysHTML()}
    ${list.length ? list.map(s => songCard(s)).join('') : !S.data.songs.length ? `<div class="glass center stack"><div style="font-size:44px">🎵</div><h2>La banda sonora de ustedes</h2>
      <p class="muted" style="margin:0">Agreguen las canciones que les recuerdan momentos: su primera cita, un viaje, la que bailaron…</p>
      <button class="btn" onclick="addSong()">Agregar la primera</button></div>` : ''}`);
  loadPhotos($('s-music'));
}
const cover = (s, size = 56) => s.cover
  ? `<img data-photo="${esc(s.cover)}" alt="" style="width:${size}px;height:${size}px;border-radius:12px;object-fit:cover;flex-shrink:0">`
  : s.thumb ? `<img src="${esc(s.thumb)}" alt="" style="width:${size}px;height:${size}px;border-radius:12px;object-fit:cover;flex-shrink:0">`
  : `<span class="e" style="width:${size}px;height:${size}px;border-radius:12px;display:grid;place-items:center;background:var(--soft);font-size:${Math.round(size / 2.2)}px;flex-shrink:0">🎵</span>`;
const songCard = (s, big = false) => {
  const sv = service(s.url), d = s.dedication;
  return `<div class="glass stack ${big ? 'song-ours' : ''}" style="gap:8px"><div class="row start" style="gap:12px">
    ${cover(s, big ? 76 : 56)}
    <div class="grow" style="min-width:0"><b style="display:block">${esc(s.title)}</b><span class="small muted">${esc(s.artist || '')}</span></div>
    ${s.preview ? `<button class="icon-btn play-btn" aria-label="Escuchar adelanto" onclick="playSong('${s.id}')">${playing === s.id ? '❚❚' : '▶'}</button>` : ''}</div>
    ${s.why ? `<p style="margin:0;font-style:italic;line-height:1.45">“${esc(s.why)}”</p>` : ''}
    ${d ? `<div class="dedic">💌 <b>${esc(nameOf(d.by))}</b> se la dedicó a ${d.to === uid() ? 'ti' : esc(nameOf(d.to))}${d.msg ? `: “${esc(d.msg)}”` : ''}</div>` : ''}
    <div class="svc">${services(s).map(([n, col, url]) => `<a href="${esc(url)}" target="_blank" rel="noopener" style="background:${col}" aria-label="Abrir en ${n}">${SVC_ICON[n]}<span>${{ 'YouTube Music': 'YT Music', 'Apple Music': 'Apple' }[n] || n}</span></a>`).join('')}</div>
    <div class="row"><span class="tiny muted">${esc(nameOf(s.by))}${s.date ? ' · ' + fmtShort(parseDate(s.date)) : ''}</span>
      <div class="row" style="gap:4px">${sv && safe(s.url) && !/spotify\.|youtu|apple\.com/.test(s.url) ? `<a class="btn small" style="text-decoration:none;background:${sv[1]};color:#fff" href="${esc(s.url)}" target="_blank" rel="noopener">${sv[0]}</a>` : ''}
      ${partnerUid() ? `<button class="song-act" aria-label="Dedicar canción" onclick="dedicateSong('${s.id}')">${icon('send')}</button>` : ''}
      <button class="song-act" aria-label="Editar canción" onclick="addSong('${s.id}')">${icon('edit')}</button></div></div></div>`;
};
function songWho(w) { who = w; render(); }
function randomSong() { const s = pick(S.data.songs); openSheet(`<div class="stack"><span class="label">Hoy suena…</span>${songCard(s)}</div>`); loadPhotos($('sheetBody')); }

/* ---------- Adelanto de 30 segundos (1.48.0: también seguidas, desde Momentos y Viajes, y se buscan solas) ----------
   playSong(id) suena o pausa una; playAll() las pone todas seguidas (al azar). Lo que suena se ve en la barrita de la
   playlist y en los botones 🎵 de Momentos y Viajes (data-song-chip). */
let queue = [];
const refreshPlaying = () => {
  if ($('s-music')?.classList.contains('active')) render();
  document.querySelectorAll('[data-song-chip]').forEach(b => { const on = b.dataset.songChip === playing; b.classList.toggle('on', on); b.querySelector('i').textContent = on ? '❚❚' : '▶'; });
};
function startAudio(s) {
  audio?.pause(); audio = new Audio(s.preview); playing = s.id;
  audio.onended = () => { playing = null; if (queue.length) nextSong(); else refreshPlaying(); };
  audio.play().catch(() => { playing = null; queue = []; toast('No se pudo reproducir'); refreshPlaying(); });
  refreshPlaying();
}
function playSong(id) {
  const s = S.data.songs.find(x => x.id === id);
  if (!s?.preview) return toast(s ? 'Esta canción no tiene adelanto: ábranla en su app' : 'No encontré esa canción');
  if (playing === id) { audio?.pause(); playing = null; queue = []; return refreshPlaying(); }
  queue = []; startAudio(s);
}
function playAll() {
  const list = S.data.songs.filter(s => s.preview);
  if (!list.length) return toast('Ninguna canción tiene adelanto todavía');
  queue = list.map(s => s.id).sort(() => Math.random() - 0.5); nextSong();
}
function nextSong() { const id = queue.shift(), s = S.data.songs.find(x => x.id === id); if (s?.preview) startAudio(s); else if (queue.length) nextSong(); else { playing = null; refreshPlaying(); } }
function stopSongs() { audio?.pause(); playing = null; queue = []; refreshPlaying(); }
const playerBar = () => { const s = playing && S.data.songs.find(x => x.id === playing); if (!s) return '';
  return `<div class="glass song-bar">${cover(s, 40)}<div class="grow" style="min-width:0"><b class="small" style="display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(s.title)}</b><span class="tiny muted">${esc(s.artist || '')}${queue.length ? ` · quedan ${queue.length}` : ''}</span></div>
    ${queue.length ? '<button class="icon-btn" aria-label="Siguiente" onclick="nextSong()">⏭</button>' : ''}<button class="icon-btn" aria-label="Parar" onclick="stopSongs()">⏹</button></div>`; };
// Botón para Momentos y Viajes (la canción de ese recuerdo)
export function songChip(id) {
  const s = id && S.data.songs.find(x => x.id === id); if (!s) return '';
  return `<button class="song-chip ${playing === id ? 'on' : ''}" data-song-chip="${id}" onclick="playSong('${id}')" aria-label="Escuchar ${esc(s.title)}">🎵 <span>${esc(s.title)}</span> <i>${playing === id ? '❚❚' : '▶'}</i></button>`;
}
export const songOptions = cur => `<option value="">— Ninguna —</option>${[...S.data.songs].sort((a, b) => a.title.localeCompare(b.title)).map(s => `<option value="${s.id}" ${cur === s.id ? 'selected' : ''}>${esc(s.title)}${s.artist ? ' · ' + esc(s.artist) : ''}</option>`).join('')}`;
// Las canciones sin adelanto (agregadas a mano o antes) se buscan solas en Apple, de a 4 cada vez que se abre la playlist
let looking = false;
async function findPreviews() {
  if (looking) return; looking = true;
  try {
    for (const s of S.data.songs.filter(x => !x.preview && !x.noPreview && x.title).slice(0, 4)) {
      const r = await (await fetch(`https://itunes.apple.com/search?term=${encodeURIComponent(`${s.title} ${s.artist || ''}`.trim())}&entity=song&limit=1&country=${country()}`)).json().catch(() => null);
      if (!r) break; // sin internet: se intenta la próxima vez
      const x = r.results?.[0];
      write(updateDoc(ref('songs', s.id), x?.previewUrl ? { preview: safe(x.previewUrl), ...(s.thumb || s.cover ? {} : { thumb: safe((x.artworkUrl100 || '').replace('100x100bb', '600x600bb')) }), ...(s.apple ? {} : { apple: safe(x.trackViewUrl) }) } : { noPreview: true }));
    }
  } finally { looking = false; }
}

/* ---------- Agregar / editar ---------- */
function addSong(id) {
  const s = id ? S.data.songs.find(x => x.id === id) : null;
  editing = s ? s.id : null; newCover = null; results = [];
  openSheet(`<div class="stack"><h2>${s ? 'Editar canción' : 'Agregar canción'}</h2>
    <div class="add-row"><input id="songQ" placeholder="Busca la canción o el artista" aria-label="Buscar canción" value="${esc(s ? `${s.title} ${s.artist || ''}`.trim() : '')}" onkeydown="if(event.key==='Enter')songSearch()">
      <button class="btn" aria-label="Buscar" onclick="songSearch()">${icon('search')}</button></div>
    <div id="songRes" class="stack" style="gap:2px"></div>
    <div class="row start" style="gap:12px"><label class="song-cover" id="songCoverBox" aria-label="Cambiar portada">${s ? cover(s, 72) : cover({}, 72)}
        <input type="file" accept="image/*" hidden onchange="songCoverPick(this)"></label>
      <div class="stack grow" style="gap:8px"><input id="songTitle" placeholder="Nombre de la canción" maxlength="80" aria-label="Canción" value="${esc(s?.title || '')}">
        <input id="songArtist" placeholder="Artista" maxlength="60" aria-label="Artista" value="${esc(s?.artist || '')}"></div></div>
    <p class="tiny muted" style="margin:-4px 0 0">Toca la portada para poner una foto suya.</p>
    <input id="songUrl" type="url" placeholder="Enlace de la canción (opcional): Spotify, YouTube Music…" aria-label="Enlace" value="${esc(s?.url || '')}">
    <textarea id="songWhy" placeholder="¿Por qué es especial? Ej: la bailamos en nuestra primera cita" maxlength="200" style="min-height:70px" aria-label="Por qué es especial">${esc(s?.why || '')}</textarea>
    <div><label class="f" for="songDate">¿De qué fecha es el recuerdo?</label><input type="date" id="songDate" value="${s?.date || todayKey()}"></div>
    <label class="check"><input type="checkbox" id="songOurs" ${s?.ours ? 'checked' : ''}> 💞 Es nuestra canción</label>
    <input type="hidden" id="songThumb" value="${esc(s?.thumb || '')}"><input type="hidden" id="songPreview" value="${esc(s?.preview || '')}"><input type="hidden" id="songApple" value="${esc(s?.apple || '')}">
    <button class="btn" id="songSave" onclick="saveSong()">Guardar</button>
    ${s ? `<button class="btn ghost danger" onclick="delSong('${s.id}')">${icon('trash')} Quitar canción</button>` : ''}</div>`);
  loadPhotos($('sheetBody'));
  if (!s) setTimeout(() => $('songQ')?.focus(), 50);
}
async function songSearch() {
  const q = $('songQ').value.trim(); if (q.length < 2) return;
  const box = $('songRes'); box.innerHTML = '<p class="small muted center" style="margin:0">Buscando…</p>';
  try {
    const r = await (await fetch(`https://itunes.apple.com/search?term=${encodeURIComponent(q)}&entity=song&limit=6&country=${country()}`)).json();
    results = r.results || [];
    box.innerHTML = results.length ? results.map((x, i) => `<button class="result-row" onclick="songChoose(${i})"><img src="${esc(x.artworkUrl60)}" alt="" style="width:40px;height:40px;border-radius:8px">
      <span class="grow" style="min-width:0"><b class="small" style="display:block">${esc(x.trackName)}</b><span class="tiny muted">${esc(x.artistName)}</span></span></button>`).join('')
      : '<p class="small muted center" style="margin:0">Sin resultados. Escríbela a mano abajo.</p>';
  } catch { box.innerHTML = '<p class="small muted center" style="margin:0">No se pudo buscar. Escríbela a mano abajo.</p>'; }
}
function songChoose(i) {
  const x = results[i]; if (!x) return;
  $('songTitle').value = (x.trackName || '').slice(0, 80); $('songArtist').value = (x.artistName || '').slice(0, 60);
  const art = (x.artworkUrl100 || '').replace('100x100bb', '600x600bb');
  $('songThumb').value = art; $('songPreview').value = x.previewUrl || '';
  $('songApple').value = x.trackViewUrl || '';
  if (!newCover) $('songCoverBox').querySelector('img,span')?.replaceWith(Object.assign(document.createElement('img'), { src: art, alt: '', style: 'width:72px;height:72px;border-radius:12px;object-fit:cover' }));
  $('songRes').innerHTML = '';
}
async function songCoverPick(input) {
  const f = input.files[0]; input.value = ''; if (!f) return;
  try { newCover = await compressImage(f, 500); } catch (e) { return photoError(e); }
  $('songCoverBox').querySelector('img,span')?.replaceWith(Object.assign(document.createElement('img'), { src: newCover, alt: '', style: 'width:72px;height:72px;border-radius:12px;object-fit:cover' }));
}
function saveSong() {
  const title = $('songTitle').value.trim(); if (!title) return toast('Pon el nombre de la canción');
  const old = editing ? S.data.songs.find(x => x.id === editing) : null;
  const r = old ? ref('songs', old.id) : newRef('songs');
  const data = { title, artist: $('songArtist').value.trim(), url: safe($('songUrl').value.trim()), thumb: safe($('songThumb').value), preview: safe($('songPreview').value), apple: safe($('songApple').value),
    why: $('songWhy').value.trim(), date: $('songDate').value || todayKey(), ours: $('songOurs').checked };
  const batch = writeBatch(db);
  if (newCover) { const pid = `song-${r.id}-${Date.now()}`; batch.set(ref('photos', pid), { data: newCover }); cachePhoto(pid, newCover); data.cover = pid; if (old?.cover) batch.delete(ref('photos', old.cover)); }
  // Solo puede haber una "nuestra canción"
  if (data.ours) for (const s of S.data.songs) if (s.ours && s.id !== r.id) batch.update(ref('songs', s.id), { ours: false });
  if (old) batch.update(r, data); else batch.set(r, { ...data, by: uid(), createdAt: Date.now() });
  write(batch.commit());
  closeSheet(); toast(old ? 'Cambios guardados' : 'Canción agregada'); if (!old) celebrate('hearts');
  editing = null; newCover = null;
}
function delSong(id) {
  const s = S.data.songs.find(x => x.id === id);
  softDelete('songs', id, 'la canción', { photos: [s?.cover], after: closeSheet });
}

/* ---------- Dedicar ---------- */
function dedicateSong(id) {
  const s = S.data.songs.find(x => x.id === id); if (!s) return;
  openSheet(`<div class="stack"><h2>💌 Dedicar canción</h2><div class="row start" style="gap:12px">${cover(s)}<div><b>${esc(s.title)}</b><div class="small muted">${esc(s.artist || '')}</div></div></div>
    <textarea id="dedMsg" placeholder="Un mensajito para ${esc(partnerName())} (opcional)" maxlength="160" style="min-height:70px" aria-label="Mensaje"></textarea>
    <button class="btn" onclick="saveDedication('${id}')">Dedicársela a ${esc(partnerName())}</button></div>`);
  loadPhotos($('sheetBody'));
}
let replyTo = null; // { song, id } cuando se responde una dedicatoria con otra canción
function saveDedication(id) {
  const msg = $('dedMsg').value.trim(), s = S.data.songs.find(x => x.id === id), at = Date.now();
  // dedication = la última (la muestra Inicio); deds = todas (1.48.0, historial)
  const entry = { id: String(at), by: uid(), to: partnerUid(), msg, at, ...(replyTo ? { re: replyTo } : {}) };
  write(updateDoc(ref('songs', id), { dedication: { by: uid(), to: partnerUid(), msg, at, seen: false }, deds: arrayUnion(entry) }));
  replyTo = null;
  markActive();
  notify('songs', { title: `🎵 ${meForPartner()} te dedicó una canción`, body: `${s?.title || ''}${s?.artist ? ' · ' + s.artist : ''}${msg ? ' — ' + msg : ''}`, url: './?open=songs', tag: 'songs' });
  closeSheet(); toast(`Le llegará en su pantalla de inicio`); celebrate('hearts');
}
// Desde la tarjeta Hoy: abre la playlist y marca la dedicatoria como vista.
function openDedication() {
  const s = songDedication(); go('s-music');
  if (s) { write(updateDoc(ref('songs', s.id), { 'dedication.seen': true })); setTimeout(() => { openSheet(`<div class="stack"><span class="label">💌 ${esc(nameOf(s.dedication.by))} te dedicó</span>${songCard(s)}</div>`); loadPhotos($('sheetBody')); }, 350); celebrate('hearts'); }
}

/* ---------- 💌 Historial de dedicatorias (1.48.0) ----------
   songs/<id>.deds = [{ id, by, to, msg, at, re?: { song, id } }] (todas; antes solo quedaba la última en «dedication»)
   y dedReact.<id> = emoji (la reacción de quien la recibió). Las viejas (solo «dedication») salen también. */
const allDeds = () => S.data.songs.flatMap(s => {
  const list = (s.deds || []).map(d => ({ ...d, song: s.id }));
  if (!list.length && s.dedication?.at) list.push({ ...s.dedication, id: 'old', song: s.id });
  return list.map(d => ({ ...d, react: s.dedReact?.[d.id] }));
}).sort((a, b) => b.at - a.at);
const dedCount = () => allDeds().length;
const DED_REACTS = ['❤️', '🥹', '😍', '💃', '🔥'];
function openDedics() {
  const list = allDeds(), pn = esc(partnerName());
  openSheet(`<div class="stack"><h2>💌 Dedicatorias</h2>
    ${list.length ? list.map(d => { const s = S.data.songs.find(x => x.id === d.song), toMe = d.to === uid(), re = d.re && S.data.songs.find(x => x.id === d.re.song);
      return `<div class="glass stack ded-item" style="gap:8px"><div class="row start" style="gap:10px">${s ? cover(s, 44) : ''}<div class="grow" style="min-width:0">
          <span class="tiny muted">${toMe ? `${pn} → tú` : `Tú → ${pn}`} · ${fmtShort(new Date(d.at))}</span><b class="small" style="display:block">${esc(s?.title || '')}</b>
          ${re ? `<span class="tiny muted">↩️ en respuesta a «${esc(re.title)}»</span>` : ''}</div>
          ${s?.preview ? `<button class="icon-btn play-btn" aria-label="Escuchar" onclick="playSong('${s.id}')">${playing === s.id ? '❚❚' : '▶'}</button>` : ''}</div>
        ${d.msg ? `<p style="margin:0;font-style:italic">“${esc(d.msg)}”</p>` : ''}
        ${toMe ? `<div class="q-reacts">${DED_REACTS.map(e => `<button class="${d.react === e ? 'on' : ''}" aria-label="Reaccionar ${e}" onclick="dedReact('${d.song}','${d.id}','${e}')">${e}</button>`).join('')}</div>
          <button class="link" style="align-self:flex-start" onclick="dedReply('${d.song}','${d.id}')">🎵 Responder con otra canción</button>`
        : d.react ? `<span class="small">${d.react} ${pn} reaccionó</span>` : ''}</div>`; }).join('')
      : '<p class="empty">Todavía no se han dedicado canciones. Toca ✈️ en una canción para dedicársela.</p>'}
    <button class="btn ghost" onclick="closeSheet()">Cerrar</button></div>`);
  loadPhotos($('sheetBody'));
}
function dedReact(song, id, e) {
  const s = S.data.songs.find(x => x.id === song), same = s?.dedReact?.[id] === e;
  write(updateDoc(ref('songs', song), { [`dedReact.${id}`]: same ? null : e }));
  if (!same) notify('songs', { title: `${e} ${meForPartner()} reaccionó a tu dedicatoria`, body: s?.title || '', url: './?open=songs', tag: 'songs-react' });
  setTimeout(openDedics, 300);
}
// Responder: elegir otra canción de la playlist y dedicarla (queda marcada como respuesta)
function dedReply(song, id) {
  replyTo = { song, id };
  openSheet(`<div class="stack"><h2>🎵 Responder con otra canción</h2><p class="small muted" style="margin:0">Elige una de su playlist para dedicársela a ${esc(partnerName())}.</p>
    <div class="alert-list">${S.data.songs.filter(s => s.id !== song).map(s => `<button class="result-row" onclick="dedicateSong('${s.id}')">${cover(s, 40)}<span class="grow" style="min-width:0"><b class="small" style="display:block">${esc(s.title)}</b><span class="tiny muted">${esc(s.artist || '')}</span></span></button>`).join('')}</div>
    <button class="btn ghost" onclick="addSong()">${icon('plus')} Agregar otra canción</button></div>`);
  loadPhotos($('sheetBody'));
}

/* ---------- 🎵 La canción del día (1.48.0) ----------
   Cada uno elige la canción que le suena hoy. Va en el ánimo del día: moods/<día>.songs.<uid> = { title, artist, thumb,
   preview, apple, at } (moods ya es «un documento por día»; no cuenta para la racha por sí sola). En Inicio es una fila de
   «Para hoy» (songDayCard) y en la playlist queda el historial de los últimos días. */
const dayDoc = (k = todayKey()) => S.data.moods.find(m => m.id === k) || {};
export const songOfDay = (who, k) => dayDoc(k).songs?.[who];
let sdResults = [];
const miniSong = (x, who) => `<div class="row start" style="gap:10px">${x.thumb ? `<img src="${esc(x.thumb)}" alt="" style="width:44px;height:44px;border-radius:10px;object-fit:cover">` : '<span class="e" style="width:44px;height:44px;border-radius:10px;display:grid;place-items:center;background:var(--soft)">🎵</span>'}
  <div class="grow" style="min-width:0"><span class="tiny muted">${who}</span><b class="small" style="display:block">${esc(x.title)}</b><span class="tiny muted">${esc(x.artist || '')}</span></div>
  ${x.preview ? `<button class="icon-btn play-btn" aria-label="Escuchar" onclick="playUrl('${esc(x.preview)}')">▶</button>` : ''}</div>`;
export function songDayCard() {
  const p = partnerUid(), mine = songOfDay(uid()), theirs = p && songOfDay(p), pn = esc(partnerName());
  return `<div class="glass stack" style="gap:10px"><div class="row"><span class="label">🎵 Canción del día</span><button class="link" onclick="go('s-music')">Su playlist</button></div>
    ${mine ? miniSong(mine, 'Tu canción de hoy') : `${suggestionHTML(true)}<p class="small muted" style="margin:0">¿O cuál te suena hoy?</p>
      <div class="add-row"><input id="sdQ" placeholder="Busca una canción" aria-label="Buscar canción" onkeydown="if(event.key==='Enter')songDaySearch()"><button class="btn" aria-label="Buscar" onclick="songDaySearch()">${icon('search')}</button></div>
      <div id="sdRes" class="stack" style="gap:2px"></div>
      ${S.data.songs.length ? `<div class="chips scroll">${S.data.songs.slice(0, 8).map(s => `<button class="chip" onclick="songDayPick('${s.id}')">${esc(s.title)}</button>`).join('')}</div>` : ''}`}
    ${p ? theirs ? miniSong(theirs, `La de ${pn}`) : `<p class="tiny muted" style="margin:0">${pn} todavía no elige la suya.</p>` : ''}
    ${mine ? '<button class="link" style="align-self:flex-start" onclick="songDayPick(null)">Cambiar la mía</button>' : ''}</div>`;
}
async function songDaySearch() {
  const q = $('sdQ')?.value.trim(); if (!q || q.length < 2) return;
  const box = $('sdRes'); box.innerHTML = '<p class="small muted center" style="margin:0">Buscando…</p>';
  try {
    sdResults = (await (await fetch(`https://itunes.apple.com/search?term=${encodeURIComponent(q)}&entity=song&limit=5&country=${country()}`)).json()).results || [];
    box.innerHTML = sdResults.length ? sdResults.map((x, i) => `<button class="result-row" onclick="songDayChoose(${i})"><img src="${esc(x.artworkUrl60)}" alt="" style="width:36px;height:36px;border-radius:8px"><span class="grow" style="min-width:0"><b class="small" style="display:block">${esc(x.trackName)}</b><span class="tiny muted">${esc(x.artistName)}</span></span></button>`).join('') : '<p class="small muted center" style="margin:0">Sin resultados</p>';
  } catch { box.innerHTML = '<p class="small muted center" style="margin:0">No se pudo buscar</p>'; }
}
const saveSongDay = x => { write(setDoc(ref('moods', todayKey()), { songs: { [uid()]: x ? { ...x, at: Date.now() } : null } }, { merge: true })); if (x) toast('Tu canción de hoy 🎵'); window.rerenderHome?.(); };
function songDayChoose(i) { const x = sdResults[i]; if (!x) return; saveSongDay({ title: (x.trackName || '').slice(0, 80), artist: (x.artistName || '').slice(0, 60), thumb: safe((x.artworkUrl100 || '').replace('100x100bb', '300x300bb')), preview: safe(x.previewUrl), apple: safe(x.trackViewUrl) }); }
function songDayPick(id) {
  if (id === null) return saveSongDay(null);
  const s = S.data.songs.find(x => x.id === id); if (!s) return;
  saveSongDay({ title: s.title, artist: s.artist || '', thumb: s.thumb || '', preview: s.preview || '', apple: s.apple || '', song: s.id });
}
function playUrl(u) { audio?.pause(); queue = []; playing = null; audio = new Audio(u); audio.play().catch(() => toast('No se pudo reproducir')); }

/* ---------- 💡 Sugerencia de canción (1.50.0) ----------
   Sale de lo que ya guardaron: los artistas de su playlist (pesan 2), de sus dedicatorias y de sus canciones del día.
   Cada día se toma uno de los 3 que más les gustan (rota por día) y se busca en Apple una canción suya que no esté en la
   playlist ni haya sido canción del día. Si no hay internet o todavía no hay gustos: una de su playlist, primero la de un
   aniversario (misma fecha de otro año), después «nuestra canción» y si no, una que no ha sido canción del día en 30 días.
   Se guarda en el teléfono la del día (futari-sug-<uid>) para no buscar cada vez que se abre Inicio. */
const nrm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s*\(.*?\)\s*/g, ' ').trim();
function tasteArtists() {
  const c = {}, add = (a, n) => { const k = nrm(a); if (!k) return; (c[k] ||= { name: a, n: 0 }).n += n; };
  for (const s of S.data.songs) { add(s.artist, 2 + (s.deds?.length || (s.dedication ? 1 : 0))); }
  for (const m of S.data.moods) for (const x of Object.values(m.songs || {})) if (x) add(x.artist, 1);
  return Object.values(c).sort((a, b) => b.n - a.n);
}
const knownTitles = () => new Set([...S.data.songs.map(s => nrm(s.title)), ...S.data.moods.flatMap(m => Object.values(m.songs || {}).filter(Boolean).map(x => nrm(x.title)))]);
const SUG_KEY = () => 'futari-sug-' + uid();
let sugLoading = false, sugSkip = 0, sugMem = null;
const dayNum = () => Math.floor(today().getTime() / 864e5);
export function songSuggestion() {
  if (sugMem?.day === todayKey()) return sugMem.x;
  try { const d = JSON.parse(localStorage.getItem(SUG_KEY()) || 'null'); if (d?.day === todayKey() && d.x) return d.x; } catch {}
  if (!sugLoading) loadSuggestion();
  return null;
}
function fromPlaylist(skip) {
  const md = todayKey().slice(5), yr = today().getFullYear(), songs = S.data.songs;
  if (!songs.length) return null;
  const recent = new Set(S.data.moods.filter(m => (today() - parseDate(m.id)) / 864e5 <= 30).flatMap(m => Object.values(m.songs || {}).filter(Boolean).map(x => nrm(x.title))));
  const anniv = songs.filter(s => s.date?.slice(5) === md && Number(s.date.slice(0, 4)) < yr);
  const ours = songs.filter(s => s.ours), rest = songs.filter(s => !recent.has(nrm(s.title)));
  const [list, why] = anniv.length && !skip ? [anniv, s => `Hace ${yr - Number(s.date.slice(0, 4)) === 1 ? 'un año' : `${yr - Number(s.date.slice(0, 4))} años`} la guardaron`]
    : ours.length && skip === 1 ? [ours, () => 'Es «nuestra canción» 💞'] : [rest.length ? rest : songs, () => 'De su playlist; hace rato no suena'];
  const s = list[(dayNum() + skip) % list.length];
  return { title: s.title, artist: s.artist || '', thumb: s.thumb || '', preview: s.preview || '', apple: s.apple || '', song: s.id, why: why(s) };
}
async function loadSuggestion() {
  sugLoading = true;
  let x = null;
  try {
    const arts = tasteArtists().slice(0, 3);
    if (arts.length && navigator.onLine !== false) {
      const a = arts[(dayNum() + sugSkip) % arts.length];
      const r = await (await fetch(`https://itunes.apple.com/search?term=${encodeURIComponent(a.name)}&entity=song&attribute=artistTerm&limit=30&country=${country()}`)).json();
      const kn = knownTitles(), first = nrm(a.name).split(' ')[0];
      const pool = (r.results || []).filter(t => t.previewUrl && nrm(t.artistName).includes(first) && !kn.has(nrm(t.trackName)));
      if (pool.length) { const t = pool[(dayNum() * 7 + sugSkip) % pool.length];
        x = { title: (t.trackName || '').slice(0, 80), artist: (t.artistName || '').slice(0, 60), thumb: safe((t.artworkUrl100 || '').replace('100x100bb', '300x300bb')), preview: safe(t.previewUrl), apple: safe(t.trackViewUrl), why: `Porque les gusta ${a.name}`, fresh: true }; }
    }
  } catch {}
  if (!x) x = fromPlaylist(sugSkip);
  sugMem = { day: todayKey(), x };
  try { localStorage.setItem(SUG_KEY(), JSON.stringify({ day: todayKey(), x })); } catch {}
  sugLoading = false;
  window.rerenderHome?.(); if ($('s-music')?.classList.contains('active')) render();
}
// Bloque para la canción del día (Inicio) y la playlist
export function suggestionHTML(forDay = true) {
  const x = songSuggestion();
  if (!x) return sugLoading ? '<p class="tiny muted" style="margin:0">💡 Buscando una sugerencia…</p>' : '';
  return `<div class="sug">${miniSong(x, `💡 ${esc(x.why || 'Sugerencia de hoy')}`)}
    <div class="row" style="gap:6px;flex-wrap:wrap;justify-content:flex-start">${forDay ? '<button class="btn small" onclick="sugUse()">🎵 Es mi canción de hoy</button>' : ''}
      ${x.fresh ? '<button class="btn ghost small" onclick="sugAdd()">＋ A la playlist</button>' : ''}<button class="btn ghost small" onclick="sugNext()">🔄 Otra</button></div></div>`;
}
function sugUse() { const x = songSuggestion(); if (!x) return; const { why, fresh, ...song } = x; saveSongDay(song); }
function sugAdd() {
  const x = songSuggestion(); if (!x) return;
  if (S.data.songs.some(s => nrm(s.title) === nrm(x.title))) return toast('Ya está en su playlist');
  write(setDoc(newRef('songs'), { title: x.title, artist: x.artist, url: '', thumb: x.thumb, preview: x.preview, apple: x.apple, why: '', date: todayKey(), ours: false, by: uid(), createdAt: Date.now() }));
  toast('Agregada a su playlist 🎵');
}
function sugNext() { sugSkip++; sugMem = null; try { localStorage.removeItem(SUG_KEY()); } catch {} loadSuggestion(); }
// Historial en la playlist: los últimos 14 días con canción
function songDaysHTML() {
  const p = partnerUid(), days = S.data.moods.filter(m => m.songs && Object.values(m.songs).some(Boolean)).sort((a, b) => b.id.localeCompare(a.id)).slice(0, 14);
  if (!days.length) return '';
  return `<div class="glass stack" style="gap:6px"><span class="label">🎵 Canciones del día</span>
    ${days.map(d => `<div class="row" style="align-items:flex-start;gap:10px"><span class="tiny muted" style="min-width:52px">${fmtShort(parseDate(d.id))}</span><div class="grow small" style="min-width:0">
      ${[uid(), p].filter(Boolean).map(u => d.songs[u] ? `<div>${u === uid() ? 'Tú' : esc(nameOf(u))}: <b>${esc(d.songs[u].title)}</b>${d.songs[u].preview ? ` <button class="link" onclick="playUrl('${esc(d.songs[u].preview)}')">▶</button>` : ''}</div>` : '').join('')}</div></div>`).join('')}</div>`;
}

/* ---------- 🎮 Adivina la canción (1.48.0) ----------
   5 rondas con su propia playlist: suenan 5 segundos (se pueden pedir 5 más) y eligen cuál es entre 4. Necesita 4
   canciones con adelanto. El récord de cada uno va en su perfil (songGame = { best, last, day }); una vez al día, cada
   acierto le da 1 🪙 a la mascota (si ya nació). */
const ROUNDS = 5;
let sg = null;
const sgPool = () => S.data.songs.filter(s => s.preview);
function gameRecords() {
  const p = partnerUid(), rec = u => profile(u).songGame?.best;
  if (rec(uid()) === undefined && (!p || rec(p) === undefined)) return '';
  return `<p class="tiny muted center" style="margin:-4px 0 0">🎮 Récord en Adivina la canción: tú ${rec(uid()) ?? '–'}${p ? ` · ${esc(partnerName())} ${rec(p) ?? '–'}` : ''} de ${ROUNDS}</p>`;
}
function songGame() {
  const pool = sgPool();
  if (pool.length < 4) return toast(`Necesitan 4 canciones con adelanto (tienen ${pool.length}). Agreguen más con el buscador`);
  stopSongs();
  const order = [...pool].sort(() => Math.random() - 0.5).slice(0, ROUNDS);
  sg = { order, i: 0, ok: 0, done: false };
  sgRound();
}
function sgRound() {
  const ans = sg.order[sg.i], pool = sgPool().filter(s => s.id !== ans.id).sort(() => Math.random() - 0.5).slice(0, 3);
  sg.opts = [ans, ...pool].sort(() => Math.random() - 0.5); sg.extra = 0; sg.picked = null;
  sgPaint(); sgPlay(5);
}
function sgPlay(secs) {
  audio?.pause(); clearTimeout(sg.t);
  audio = new Audio(sg.order[sg.i].preview); audio.play().catch(() => toast('No se pudo reproducir'));
  sg.t = setTimeout(() => audio?.pause(), secs * 1000);
}
function sgReplay() { if (!sg || sg.picked) return; sg.extra++; sgPlay(5 + 5 * sg.extra); sgPaint(); }
function sgPaint() {
  const ans = sg.order[sg.i];
  openSheet(`<div class="stack"><h2>🎮 Adivina la canción</h2><div class="row"><span class="small muted">Ronda ${sg.i + 1} de ${sg.order.length}</span><b class="small">✅ ${sg.ok}</b></div>
    <button class="btn ghost" onclick="sgReplay()" ${sg.picked ? 'disabled' : ''}>🔊 Oír otra vez${sg.extra ? ` (+${5 * sg.extra} s)` : ' (+5 s)'}</button>
    <div class="guess-opts">${sg.opts.map(s => `<button class="chip ${sg.picked ? s.id === ans.id ? 'on' : s.id === sg.picked ? 'bad' : '' : ''}" onclick="sgAnswer('${s.id}')">${esc(s.title)}</button>`).join('')}</div>
    ${sg.picked ? `<p class="small center" style="margin:0">${sg.picked === ans.id ? '🎉 ¡Esa era!' : `Era <b>${esc(ans.title)}</b>${ans.artist ? ' · ' + esc(ans.artist) : ''}`}</p>
      <button class="btn" onclick="sgAnswer(null)">${sg.i + 1 < sg.order.length ? 'Siguiente' : 'Ver resultado'}</button>` : ''}</div>`);
}
function sgAnswer(id) {
  if (!sg) return;
  if (id !== null) { if (sg.picked) return; sg.picked = id; if (id === sg.order[sg.i].id) { sg.ok++; celebrate('hearts'); } clearTimeout(sg.t); audio?.play().catch(() => {}); return sgPaint(); }
  audio?.pause();
  if (++sg.i < sg.order.length) return sgRound();
  sgEnd();
}
function sgEnd() {
  const prev = profile(uid()).songGame || {}, tk = todayKey(), best = Math.max(prev.best || 0, sg.ok);
  const pet = S.data.pet?.find(x => x.id === 'main'), pay = pet?.hatchedAt && prev.day !== tk && sg.ok > 0;
  write(setDoc(ref('profiles', uid()), { songGame: { best, last: sg.ok, day: tk } }, { merge: true }));
  if (pay) write(updateDoc(ref('pet', 'main'), { bonus: increment(sg.ok) }));
  markActive();
  openSheet(`<div class="stack center"><div style="font-size:46px">${sg.ok === sg.order.length ? '🏆' : sg.ok >= 3 ? '🎶' : '🎵'}</div>
    <h2>${sg.ok} de ${sg.order.length}</h2><p class="small muted" style="margin:0">${sg.ok > (prev.best || 0) ? '¡Nuevo récord!' : `Tu récord: ${best}`}${pay ? ` · +${sg.ok} 🪙 para la mascota` : ''}</p>
    <div class="grid2"><button class="btn ghost" onclick="closeSheet()">Listo</button><button class="btn" onclick="songGame()">Otra vez</button></div></div>`);
  if (sg.ok > (prev.best || 0) && partnerUid()) notify('songs', { title: `🎮 ${meForPartner()} hizo ${sg.ok} de ${sg.order.length} en Adivina la canción`, body: '¿Le ganas?', url: './?open=songs', tag: 'songs-game' });
  sg = null;
}

on('songs moods profiles', () => { if ($('s-music').classList.contains('active')) render(); });
onShow('s-music', () => { render(); setTimeout(findPreviews, 1500); });
expose({ sugUse, sugAdd, sugNext, playUrl, playAll, nextSong, stopSongs, openDedics, dedReact, dedReply, songDayPick, songDaySearch, songDayChoose, songGame, sgAnswer, sgReplay, addSong, songSearch, songChoose, songCoverPick, saveSong, delSong, songWho, randomSong, playSong, dedicateSong, saveDedication, openDedication });
