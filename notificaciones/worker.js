// Futari · servicio de notificaciones (Cloudflare Worker).
// Recibe de la app "avísale a estos teléfonos" y entrega la notificación con Web Push estándar (VAPID + cifrado
// aes128gcm, RFC 8291/8292). No guarda nada: los teléfonos a los que avisar los manda la app en cada pedido.
// Solo acepta pedidos con una sesión válida de Firebase de una de las cuentas en ALLOWED_UIDS.
//
// Variables del Worker (Cloudflare → Worker → Settings → Variables and Secrets):
//   VAPID_PUBLIC_KEY   (texto)   llave pública, la misma que usa la app (push-config.js)
//   VAPID_PRIVATE_KEY  (secreto) llave privada; se genera con notificaciones/llaves.html
//   FIREBASE_PROJECT_ID (texto)  id del proyecto de Firebase (está en firebase-config.js)
//   ALLOWED_UIDS       (texto)   los dos uid de la pareja, separados por coma
//   ALLOWED_ORIGINS    (texto, opcional) por defecto https://sebaschaves.github.io
//   VAPID_SUBJECT      (texto, opcional) por defecto https://sebaschaves.github.io/nosotros/
// Avisos programados (Cron Trigger "* * * * *", cada minuto):
//   FIREBASE_SA        (secreto) el JSON de una cuenta de servicio de SOLO LECTURA (rol "Cloud Datastore Viewer")
//   TIME_ZONE          (texto, opcional) por defecto America/Costa_Rica
//   COUPLE_ID          (texto, opcional) por defecto nosotros
// Respaldo automático (v11): un espacio KV conectado con el nombre RESPALDOS (Settings → Bindings → KV namespace).
//   Cada noche de 3:00 a 6:00 copia la base (una colección por minuto) y las fotos nuevas. Ver docs/NOTIFICACIONES.md.
// Ver docs/NOTIFICACIONES.md. Sin dependencias: se pega tal cual en el editor de Cloudflare.

// v15: bitácora en KV (avisos programados «nlog:<día>», respaldo «blog:<día>», errores «elog:<día>») y POST /bitacora.
// v16: calendario de adviento (aviso de la casilla del día a las 8:00, del 1 al 24 de diciembre) y «advent» en el respaldo.
// v26: Mi plata (plata.js): 9:00 aviso de pagos personales que se acercan, leyendo private/<uid>/plata/sched.
// v27: Postulaciones (empleo.js): 9:00 aviso de sus recordatorios (private/<uid>/empleo/sched) y POST /oferta (leer una oferta con IA).
const WORKER_VERSION = 28; // súbelo al cambiar este archivo (la app lo muestra en el diagnóstico)
const enc = new TextEncoder();
const b64u = buf => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64u = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4)), c => c.charCodeAt(0));
const concat = (...parts) => { const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0)); let o = 0; for (const p of parts) { out.set(p, o); o += p.length; } return out; };

export default {
  async fetch(req, env) {
    const origins = (env.ALLOWED_ORIGINS || 'https://sebaschaves.github.io').split(',').map(s => s.trim());
    const origin = req.headers.get('Origin') || '';
    const cors = { 'Access-Control-Allow-Origin': origins.includes(origin) ? origin : origins[0], 'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Authorization, Content-Type', 'Access-Control-Max-Age': '86400', Vary: 'Origin' };
    const json = (obj, status = 200) => new Response(JSON.stringify(obj), { status, headers: { ...cors, 'Content-Type': 'application/json' } });
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    const url = new URL(req.url);
    if (req.method === 'GET') return json({ ok: true, service: 'futari-push', version: WORKER_VERSION, ready: !!(env.VAPID_PUBLIC_KEY && env.VAPID_PRIVATE_KEY && env.FIREBASE_PROJECT_ID && env.ALLOWED_UIDS), scheduled: !!env.FIREBASE_SA });
    if (req.method !== 'POST' || !['/notify', '/diagnostico', '/link', '/chef', '/oferta', '/respaldo', '/bitacora'].includes(url.pathname)) return json({ error: 'not-found' }, 404);

    // 1. ¿Quién pide? Sesión de Firebase válida y de la pareja
    let who;
    try { who = await verifyFirebaseToken((req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, ''), env); }
    catch (e) { return json({ error: 'auth', detail: String(e.message || e) }, 401); }
    const allowed = (env.ALLOWED_UIDS || '').split(',').map(s => s.trim()).filter(Boolean);
    if (!allowed.includes(who)) return json({ error: 'forbidden' }, 403);
    if (url.pathname === '/diagnostico') return json(await diagnose(env, who));
    if (url.pathname === '/bitacora') { // Administración → Bitácoras: avisos programados, respaldos y errores del Worker
      if (!env.RESPALDOS) return json({ error: 'no-kv' }, 501);
      let b5; try { b5 = await req.json(); } catch { return json({ error: 'bad-json' }, 400); }
      try { return json(await logRead(env, String(b5.from || ''))); }
      catch (e) { return json({ error: 'fail', detail: String(e.message || e).slice(0, 200) }, 500); }
    }
    if (url.pathname === '/respaldo') { // respaldos automáticos (lista o descargar uno)
      if (!env.RESPALDOS) return json({ error: 'no-kv' }, 501);
      let b4; try { b4 = await req.json(); } catch { return json({ error: 'bad-json' }, 400); }
      try { // si algo falla, responder con el motivo (y con CORS) para que la app lo muestre
        if (b4.action === 'get') return backupDownload(env, String(b4.day || ''), !!b4.photos, cors);
        if (b4.action === 'start') return json(await backupStart(env)); // «Respaldar ahora» (Ajustes): la app pide los pasos uno por uno
        if (b4.action === 'step') return json(await backupStep(env, Date.now(), { manual: true }) || { phase: 'done' });
        return json(await backupList(env));
      } catch (e) { console.error('respaldo', e); return json({ error: 'fail', detail: String(e.message || e).slice(0, 200) }, 500); }
    }
    if (url.pathname === '/chef') { // «Pregúntale al chef» (recipes.js): arma una receta con IA
      let b3; try { b3 = await req.json(); } catch { return json({ error: 'bad-json' }, 400); }
      try { return json(await chef(env, b3)); }
      catch (e) { const m = String(e.message || e); return json({ error: m.startsWith('no-ai') ? 'no-ai' : /limit|429|quota|neurons/i.test(m) ? 'limit' : 'ai', detail: m.slice(0, 300) }, m.startsWith('no-ai') ? 501 : 502); }
    }
    if (url.pathname === '/oferta') { // Postulaciones (empleo.js): «Llenar con IA» lee el texto de una oferta de trabajo
      let b6; try { b6 = await req.json(); } catch { return json({ error: 'bad-json' }, 400); }
      try { return json(await readJob(env, String(b6.text || ''))); }
      catch (e) { const m = String(e.message || e); return json({ error: m.startsWith('no-ai') ? 'no-ai' : /limit|429|quota|neurons/i.test(m) ? 'limit' : 'ai', detail: m.slice(0, 300) }, m.startsWith('no-ai') ? 501 : 502); }
    }
    if (url.pathname === '/link') { // abre un enlace corto de Google Maps (maps.app.goo.gl) y devuelve a dónde lleva
      let b2; try { b2 = await req.json(); } catch { return json({ error: 'bad-json' }, 400); }
      return json({ url: await resolveMapLink(String(b2.url || '')) });
    }

    // 2. Qué avisar y a qué teléfonos
    let body;
    try { body = await req.json(); } catch { return json({ error: 'bad-json' }, 400); }
    const subs = Array.isArray(body.subs) ? body.subs.slice(0, 10) : [];
    const msg = { title: String(body.title || 'Futari').slice(0, 120), body: String(body.body || '').slice(0, 300),
      url: String(body.url || './').slice(0, 200), tag: String(body.tag || '').slice(0, 60) };
    const payload = enc.encode(JSON.stringify(msg));

    // 3. Entregar a cada teléfono
    const results = await Promise.all(subs.map(async s => {
      try {
        if (!s?.endpoint || !/^https:\/\//.test(s.endpoint) || !s.keys?.p256dh || !s.keys?.auth) return { endpoint: s?.endpoint, status: 0, error: 'bad-sub' };
        const res = await sendPush(s, payload, env, body.urgency === 'normal' ? 'normal' : 'high');
        return { endpoint: s.endpoint, status: res.status };
      } catch (e) { return { endpoint: s?.endpoint, status: 0, error: String(e.message || e) }; }
    }));
    return json({ results });
  },
  // Avisos programados: racha en peligro / mascota con hambre, recordatorios y fechas especiales
  async scheduled(event, env, ctx) {
    ctx.waitUntil(runSchedule(env, event.scheduledTime).catch(e => { console.error('programados', e); return logErr(env, 'programados', e); }));
    if (env.RESPALDOS && env.FIREBASE_SA) ctx.waitUntil(backupStep(env, event.scheduledTime).catch(e => { console.error('respaldo', e); return logErr(env, 'respaldo', e); }));
  },
};

/* ---------- Bitácora (v15) ----------
   En KV, una clave por día y por tipo (se borran solas a los 40 días). Son pocas escrituras: una por minuto en que se mandan
   avisos, dos por noche del respaldo y como máximo una por hora por cada error distinto (el límite gratis es 1000 al día).
   nlog:<día> = [{ at, type, to, n (teléfonos), ok (entregados), r (códigos) }] · blog:<día> = [{ at, kind datos|fotos, ... }]
   elog:<día> = [{ at, where, msg, n }] */
const LOG_TTL = 40 * 864e5 / 1000;
const localDay = (env, when = Date.now()) => { const L = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: env.TIME_ZONE || 'America/Costa_Rica', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date(when)).map(p => [p.type, p.value])); return `${L.year}-${L.month}-${L.day}`; };
async function logPush(env, prefix, items, when = Date.now()) {
  if (!env.RESPALDOS || !items.length) return;
  const k = `${prefix}:${localDay(env, when)}`, list = await kvJSON(env, k, []);
  list.push(...items);
  await kvPut(env, k, JSON.stringify(list.slice(-500)), { expirationTtl: LOG_TTL });
}
// Errores: si es el mismo que el último y pasó menos de una hora, no se escribe (un error de cada minuto agotaría el límite)
async function logErr(env, where, e) {
  try {
    if (!env.RESPALDOS) return;
    const k = `elog:${localDay(env)}`, list = await kvJSON(env, k, []), msg = String(e?.message || e).slice(0, 300), last = list[list.length - 1];
    if (last && last.where === where && last.msg === msg && Date.now() - last.at < 3600e3) return;
    list.push({ at: Date.now(), where, msg });
    await kvPut(env, k, JSON.stringify(list.slice(-200)), { expirationTtl: LOG_TTL });
  } catch (x) { console.error('bitácora', x); }
}
async function logRead(env, from) {
  const today = localDay(env), days = [];
  let d = /^\d{4}-\d{2}-\d{2}$/.test(from) ? from : today;
  for (let i = 0; d <= today && i < 31; i++) { days.push(d); const [y, m, dd] = d.split('-').map(Number); d = new Date(Date.UTC(y, m - 1, dd + 1)).toISOString().slice(0, 10); }
  const out = {};
  for (const day of days) {
    const [n, b, e] = await Promise.all(['nlog', 'blog', 'elog'].map(p => kvJSON(env, `${p}:${day}`, [])));
    if (n.length || b.length || e.length) out[day] = { notifs: n, backup: b, errors: e };
  }
  return { ok: true, version: WORKER_VERSION, days: out, backup: await backupList(env) };
}

/* ---------- Respaldo automático (KV «RESPALDOS») ----------
   Cada minuto entre las 3:00 y las 5:59 (hora local) se hace un paso chico (el plan gratis da 10 ms de CPU por vez):
   1. Una colección por minuto → KV «d:<día>:<colección>» (JSON). Al terminar: «d:<día>:_meta» y se borran los días viejos
      (quedan los últimos 7 y los domingos del último mes).
   2. Después, fotos nuevas: se listan los ids (sin bajar las fotos) y se copian las que falten, ~8 por minuto y hasta
      600 por noche (límite de escrituras de KV: 1000 al día). «p:<id>» = {"id","data"}; «photos-index» = ids ya copiados.
   No se respaldan: «push» (direcciones de los teléfonos), lo privado de cada uno ni las cartas «Solo nosotros». */
const BACKUP_COLS = ['bucket', 'ideas', 'notes', 'coupons', 'dates', 'moments', 'lists', 'answers', 'moods', 'challenges', 'groceries', 'expenses', 'places',
  'trips', 'quiz', 'profiles', 'shows', 'events', 'cards', 'games', 'thinks', 'daily', 'pins', 'recipes', 'recipefav', 'menu', 'songs', 'reminders', 'snaps',
  'activity', 'pet', 'guess', 'cravings', 'arrows', 'bus', 'money', 'cooked', 'dreams', 'vacations', 'fruta', 'advent', 'sorpresa', 'diary', 'liga', 'mejengas', 'myqs', 'car'];
// Momento sorpresa: la misma cuenta que surpriseMins en core.js (minutos del día entre las 10:00 y las 20:59; 1 a 3 al
// día, v21) y spCount en sorpresa.js (couples/nosotros.features.sorpresa = { n, prev, from })
function surpriseMins(day, n = 1) {
  n = Math.max(1, Math.min(3, Math.floor(n) || 1));
  const len = Math.floor(660 / n), out = [];
  for (let i = 0; i < n; i++) {
    let h = 2166136261;
    for (const c of 'futari-sorpresa-' + day + (i ? '-' + i : '')) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); }
    out.push(600 + i * len + ((h >>> 0) % (n > 1 ? len - 10 : 660)));
  }
  return out;
}
const spCount = (couple, day) => { const f = couple?.features?.sorpresa; return !f?.n ? 1 : Math.max(1, Math.min(3, (f.from && day < f.from ? f.prev : f.n) || 1)); };
const spDid = (d, u) => !!(d && (d[u] || d.m2?.[u] || d.m3?.[u]));
const kvJSON = async (env, k, d = null) => { const v = await env.RESPALDOS.get(k); return v ? JSON.parse(v) : d; };
// KV deja escribir la misma clave como máximo una vez por segundo: si choca (429), espera y reintenta
const kvPut = async (env, k, v, o) => { for (let i = 0; ; i++) { try { return await env.RESPALDOS.put(k, v, o); } catch (e) { if (i >= 3 || !/429|too many/i.test(String(e.message || e))) throw e; await new Promise(r => setTimeout(r, 1100)); } } };
async function listAll(env, db, col, mask) {
  const out = []; let token = '';
  const base = db.base;
  do {
    const r = await fetch(`${base}/${col}?pageSize=300${mask ? '&mask.fieldPaths=__nada' : ''}${token ? '&pageToken=' + encodeURIComponent(token) : ''}`, { headers: db.auth });
    if (!r.ok) throw new Error('list ' + col + ' ' + r.status);
    const j = await r.json();
    for (const d of j.documents || []) out.push(mask ? d.name.split('/').pop() : { id: d.name.split('/').pop(), ...fields(d.fields || {}) });
    token = j.nextPageToken || '';
  } while (token);
  return out;
}
export async function backupStep(env, when = Date.now(), { manual = false } = {}) {
  const tz = env.TIME_ZONE || 'America/Costa_Rica';
  const L = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(when)).map(p => [p.type, p.value]));
  const hour = Number(L.hour), day = `${L.year}-${L.month}-${L.day}`;
  if (!manual && !env.BACKUP_ANYTIME && (hour < 3 || hour > 5)) return null;
  const st = await kvJSON(env, 'state', {});
  const db = await firestoreReader(env);
  if (st.day !== day) { st.day = day; st.idx = 0; st.dataDone = false; st.nightPhotos = 0; }
  if (!st.dataDone) {
    if (st.idx === 0) { const c = await db.get(''); await kvPut(env, `d:${day}:_couple`, JSON.stringify({ start: c?.start || '', currency: c?.currency || '', members: c?.members || {} })); }
    const col = BACKUP_COLS[st.idx];
    let docs = await listAll(env, db, col);
    if (col === 'cards') docs = docs.filter(x => x.level !== 'ours');
    await kvPut(env, `d:${day}:${col}`, JSON.stringify(docs));
    (st.counts ||= {})[col] = docs.length;
    st.idx++;
    if (st.idx >= BACKUP_COLS.length) {
      st.dataDone = true; st.lastAt = Date.now();
      await kvPut(env, `d:${day}:_meta`, JSON.stringify({ day, at: st.lastAt, counts: st.counts }));
      const days = [...new Set([...(await kvJSON(env, 'days', [])), day])].sort();
      const keep = days.filter((d, i) => i >= days.length - 7 || (new Date(d + 'T12:00').getDay() === 0 && (Date.parse(day) - Date.parse(d)) < 31 * 864e5));
      for (const old of days.filter(d => !keep.includes(d))) for (const c of ['_couple', '_meta', ...BACKUP_COLS]) await env.RESPALDOS.delete(`d:${old}:${c}`);
      await kvPut(env, 'days', JSON.stringify(keep));
      await logPush(env, 'blog', [{ at: st.lastAt, kind: 'datos', manual, cols: Object.keys(st.counts).length, docs: Object.values(st.counts).reduce((a, b) => a + b, 0) }]).catch(e => console.error('bitácora', e));
      st.counts = {};
    }
    await kvPut(env, 'state', JSON.stringify(st));
    return { phase: 'data', step: col, idx: st.idx, total: BACKUP_COLS.length };
  }
  // Fotos: se copian solo las nuevas (las que ya están en KV no se vuelven a leer)
  if (st.nightPhotos >= 600 || st.photosDoneDay === day) return null; // ya se revisaron las fotos esta noche
  if (manual && st.manualPhotos >= 120) return null; // con el botón, pocas fotos: las demás siguen en la noche
  const index = new Set(await kvJSON(env, 'photos-index', []));
  let ids = await kvJSON(env, 'photo-todo', null);
  if (!ids) ids = (await listAll(env, db, 'photos', true)).filter(id => !index.has(id));
  if (!ids.length) {
    if (st.photosDoneDay !== day) {
      st.photosDoneDay = day; await kvPut(env, 'state', JSON.stringify(st));
      await logPush(env, 'blog', [{ at: Date.now(), kind: 'fotos', manual, copied: st.nightPhotos || 0, total: index.size }]).catch(e => console.error('bitácora', e));
    }
    return null;
  }
  const batch = ids.splice(0, 8);
  for (const id of batch) {
    const d = await db.get('photos/' + id); if (!d?.data) continue;
    await kvPut(env, 'p:' + id, JSON.stringify({ id, data: d.data })); index.add(id); st.nightPhotos++;
  }
  await kvPut(env, 'photos-index', JSON.stringify([...index]));
  await kvPut(env, 'photo-todo', JSON.stringify(ids.length ? ids : []));
  if (!ids.length) await env.RESPALDOS.delete('photo-todo');
  if (manual) st.manualPhotos = (st.manualPhotos || 0) + batch.length;
  await kvPut(env, 'state', JSON.stringify(st));
  return { phase: 'photos', copied: batch.length, left: ids.length };
}
// «Respaldar ahora»: vuelve a empezar el respaldo de hoy (como máximo 4 veces al día, por el límite gratis de escrituras)
export async function backupStart(env) {
  const tz = env.TIME_ZONE || 'America/Costa_Rica';
  const L = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date()).map(p => [p.type, p.value]));
  const day = `${L.year}-${L.month}-${L.day}`, st = await kvJSON(env, 'state', {});
  const manualToday = st.day === day ? (st.manualRuns || 0) : 0;
  if (manualToday >= 4) return { error: 'limit' };
  const next = { day, idx: 0, dataDone: false, counts: {}, nightPhotos: st.day === day ? st.nightPhotos || 0 : 0, photosDoneDay: null, manualRuns: manualToday + 1, manualPhotos: 0, lastAt: st.lastAt };
  await kvPut(env, 'state', JSON.stringify(next));
  return { ok: true, total: BACKUP_COLS.length };
}
async function backupList(env) {
  const days = await kvJSON(env, 'days', []), st = await kvJSON(env, 'state', {}), metas = [];
  for (const d of [...days].reverse()) { const m = await kvJSON(env, `d:${d}:_meta`); if (m) metas.push(m); }
  return { ok: true, days: metas, photos: (await kvJSON(env, 'photos-index', [])).length, pendingPhotos: (await kvJSON(env, 'photo-todo', [])).length, state: { day: st.day, idx: st.idx, total: BACKUP_COLS.length, dataDone: st.dataDone } };
}
// Descarga en el mismo formato que «Descargar» de Ajustes (versión 5), armado sin volver a leer Firebase y en partes
export function backupDownload(env, day, withPhotos, cors) {
  const { readable, writable } = new TransformStream(), w = writable.getWriter(), put = s => w.write(enc.encode(s));
  (async () => {
    try {
      const c = await kvJSON(env, `d:${day}:_couple`, {});
      await put(`{"version":5,"auto":${JSON.stringify(day)},"start":${JSON.stringify(c.start || '')},"currency":${JSON.stringify(c.currency || '')},"members":${JSON.stringify(c.members || {})}`);
      for (const col of BACKUP_COLS) { const v = await env.RESPALDOS.get(`d:${day}:${col}`); await put(`,${JSON.stringify(col)}:${v || '[]'}`); }
      if (withPhotos) {
        await put(',"photos":[');
        const ids = await kvJSON(env, 'photos-index', []); let first = true;
        for (const id of ids) { const v = await env.RESPALDOS.get('p:' + id); if (!v) continue; await put((first ? '' : ',') + v); first = false; }
        await put(']');
      }
      await put('}');
    } catch (e) { console.error('descarga', e); }
    await w.close();
  })();
  return new Response(readable, { headers: { ...cors, 'Content-Type': 'application/json', 'Content-Disposition': `attachment; filename="futari-respaldo-${day}.json"` } });
}

/* ---------- Chef con IA ----------
   Usa Claude si hay un secreto ANTHROPIC_API_KEY; si no, Workers AI (binding «AI», gratis con límite diario).
   Devuelve { recipe: { name, emoji, min, servings, ingredients[], steps[], tips }, engine }. No guarda nada. */
const RECIPE_SCHEMA = { type: 'object', additionalProperties: false, required: ['name', 'emoji', 'min', 'servings', 'ingredients', 'steps', 'tips'],
  properties: { name: { type: 'string' }, emoji: { type: 'string' }, min: { type: 'integer' }, servings: { type: 'integer' },
    ingredients: { type: 'array', items: { type: 'string' } }, steps: { type: 'array', items: { type: 'string' } }, tips: { type: 'string' } } };
const CHEF_SYSTEM = `Eres un chef de cocina casera para una pareja en Costa Rica. Escribe en español claro de Costa Rica.
Devuelve una sola receta realista y que funcione, con:
- name: nombre corto del plato
- emoji: un emoji de comida
- min: minutos totales aproximados
- servings: porciones
- ingredients: cada ingrediente con su cantidad en unidades caseras o métricas (ej. «250 g de pasta», «1 taza de leche», «2 dientes de ajo»)
- steps: pasos cortos en orden, con tiempos y temperaturas concretos cuando importan (ej. «Sella el ribeye 3 minutos por lado a fuego alto»)
- tips: un consejo corto (o cadena vacía)
Usa ingredientes que se consiguen en un supermercado de Costa Rica. Si piden algo peligroso o que no es comida, devuelve una receta sencilla de lo más cercano que sí sea comida.`;
function chefPrompt(b) {
  const ask = String(b.ask || '').slice(0, 400), parts = [];
  if (b.base && b.change) parts.push(`Esta es la receta actual (JSON): ${JSON.stringify(b.base).slice(0, 4000)}\nCámbiala así: ${String(b.change).slice(0, 300)}`);
  else parts.push(`Quiero cocinar: ${ask}`);
  if (b.pantry) parts.push(`En la casa tenemos: ${String(b.pantry).slice(0, 400)}. Úsalo si sirve.`);
  if (b.servings) parts.push(`Para ${Number(b.servings) || 2} porciones.`);
  return parts.join('\n');
}
function cleanRecipe(r) {
  if (!r || typeof r !== 'object') throw new Error('bad-recipe');
  const list = (a, n) => (Array.isArray(a) ? a : []).map(x => String(x).trim()).filter(Boolean).slice(0, n);
  const out = { name: String(r.name || 'Receta').slice(0, 80), emoji: String(r.emoji || '🍽️').slice(0, 4), min: Math.min(600, Math.max(1, parseInt(r.min) || 30)),
    servings: Math.min(20, Math.max(1, parseInt(r.servings) || 2)), ingredients: list(r.ingredients, 30), steps: list(r.steps, 25), tips: String(r.tips || '').slice(0, 300) };
  if (!out.ingredients.length || !out.steps.length) throw new Error('bad-recipe');
  return out;
}
const firstJson = t => { const s = String(t || ''), a = s.indexOf('{'), z = s.lastIndexOf('}'); if (a < 0 || z <= a) throw new Error('bad-recipe'); return JSON.parse(s.slice(a, z + 1)); };
async function chef(env, b) {
  const user = chefPrompt(b);
  if (env.ANTHROPIC_API_KEY) {
    // Claude (raw HTTP: el editor de Cloudflare no instala paquetes). Salida estructurada con el esquema de la receta.
    const r = await fetch('https://api.anthropic.com/v1/messages', { method: 'POST',
      headers: { 'content-type': 'application/json', 'x-api-key': env.ANTHROPIC_API_KEY, 'anthropic-version': '2026-10-21', 'anthropic-beta': 'server-side-fallback-2026-07-01' },
      body: JSON.stringify({ model: env.CHEF_MODEL || 'claude-opus-5-5', max_tokens: 8000, fallbacks: 'default', system: CHEF_SYSTEM,
        output_config: { effort: 'low', format: { type: 'json_schema', schema: RECIPE_SCHEMA } }, messages: [{ role: 'user', content: user }] }) });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(`claude ${r.status} ${d?.error?.message || ''}`);
    if (d.stop_reason === 'refusal') throw new Error('refusal');
    const text = (d.content || []).filter(c => c.type === 'text').map(c => c.text).join('');
    return { recipe: cleanRecipe(firstJson(text)), engine: 'claude' };
  }
  if (!env.AI) throw new Error('no-ai: falta el binding «AI» (Workers AI) en Cloudflare');
  const model = env.CHEF_CF_MODEL || '@cf/meta/llama-3.3-70b-instruct-fp8-fast';
  const res = await env.AI.run(model, { max_tokens: 1800,
    messages: [{ role: 'system', content: CHEF_SYSTEM + '\nResponde SOLO con un objeto JSON con las claves name, emoji, min, servings, ingredients, steps, tips. Sin texto antes ni después.' }, { role: 'user', content: user }] });
  const raw = res?.response ?? res;
  return { recipe: cleanRecipe(typeof raw === 'object' ? raw : firstJson(raw)), engine: 'workers-ai' };
}

/* ---------- Leer una oferta de trabajo (Postulaciones, v27) ----------
   Mismo motor que el chef: Claude si hay ANTHROPIC_API_KEY, si no Workers AI. Devuelve { job: { company, role, mode, place,
   salary, src, contact, email, link, summary, reqs[] }, engine }. No guarda nada. */
const JOB_SCHEMA = { type: 'object', additionalProperties: false, required: ['company', 'role', 'mode', 'place', 'salary', 'src', 'contact', 'email', 'link', 'summary', 'reqs'],
  properties: { company: { type: 'string' }, role: { type: 'string' }, mode: { type: 'string' }, place: { type: 'string' }, salary: { type: 'string' }, src: { type: 'string' },
    contact: { type: 'string' }, email: { type: 'string' }, link: { type: 'string' }, summary: { type: 'string' }, reqs: { type: 'array', items: { type: 'string' } } } };
const JOB_SYSTEM = `Lees ofertas de trabajo pegadas por una persona en Costa Rica y sacas los datos para anotar su postulación. Escribe en español.
Devuelve:
- company: nombre de la empresa que contrata (si es una agencia de reclutamiento y se sabe el cliente, el cliente; si no, la agencia). Cadena vacía si no aparece.
- role: el puesto, corto (ej. «Desarrollador backend semi-senior»)
- mode: exactamente «Remoto», «Híbrido», «Presencial» o cadena vacía si no lo dice
- place: ciudad o provincia, corto (cadena vacía si no lo dice)
- salary: el salario o rango tal como lo dice, con moneda (cadena vacía si no lo dice; no lo inventes)
- src: exactamente una de «LinkedIn», «Correo», «Referido», «Página de la empresa», «Bolsa de empleo», «Reclutador» si se nota de dónde viene; si no, cadena vacía
- contact: nombre de la persona de contacto o reclutador (cadena vacía si no hay)
- email: correo para postularse (cadena vacía si no hay)
- link: enlace para postularse si aparece en el texto (cadena vacía si no hay)
- summary: 1 o 2 frases sobre el puesto y la empresa
- reqs: hasta 8 requisitos principales, cortos
No inventes datos que no estén en el texto.`;
function cleanJob(j) {
  if (!j || typeof j !== 'object') throw new Error('bad-job');
  const s = (v, n) => String(v ?? '').trim().slice(0, n);
  const out = { company: s(j.company, 60), role: s(j.role, 80), mode: ['Remoto', 'Híbrido', 'Presencial'].includes(s(j.mode, 20)) ? s(j.mode, 20) : '', place: s(j.place, 60), salary: s(j.salary, 60),
    src: s(j.src, 30), contact: s(j.contact, 60), email: /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s(j.email, 80)) ? s(j.email, 80) : '', link: /^https?:\/\//i.test(s(j.link, 400)) ? s(j.link, 400) : '',
    summary: s(j.summary, 400), reqs: (Array.isArray(j.reqs) ? j.reqs : []).map(x => s(x, 120)).filter(Boolean).slice(0, 8) };
  if (!out.company && !out.role) throw new Error('bad-job');
  return out;
}
async function readJob(env, text) {
  const user = `Oferta de trabajo:\n${text.slice(0, 12000)}`;
  if (text.trim().length < 40) throw new Error('bad-job');
  if (env.ANTHROPIC_API_KEY) {
    const r = await fetch('https://api.anthropic.com/v1/messages', { method: 'POST',
      headers: { 'content-type': 'application/json', 'x-api-key': env.ANTHROPIC_API_KEY, 'anthropic-version': '2026-10-21', 'anthropic-beta': 'server-side-fallback-2026-07-01' },
      body: JSON.stringify({ model: env.CHEF_MODEL || 'claude-opus-5-5', max_tokens: 4000, fallbacks: 'default', system: JOB_SYSTEM,
        output_config: { effort: 'low', format: { type: 'json_schema', schema: JOB_SCHEMA } }, messages: [{ role: 'user', content: user }] }) });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(`claude ${r.status} ${d?.error?.message || ''}`);
    if (d.stop_reason === 'refusal') throw new Error('refusal');
    const t = (d.content || []).filter(c => c.type === 'text').map(c => c.text).join('');
    return { job: cleanJob(firstJson(t)), engine: 'claude' };
  }
  if (!env.AI) throw new Error('no-ai: falta el binding «AI» (Workers AI) en Cloudflare');
  const res = await env.AI.run(env.CHEF_CF_MODEL || '@cf/meta/llama-3.3-70b-instruct-fp8-fast', { max_tokens: 1200,
    messages: [{ role: 'system', content: JOB_SYSTEM + '\nResponde SOLO con un objeto JSON con las claves company, role, mode, place, salary, src, contact, email, link, summary, reqs. Sin texto antes ni después.' }, { role: 'user', content: user }] });
  const raw = res?.response ?? res;
  return { job: cleanJob(typeof raw === 'object' ? raw : firstJson(raw)), engine: 'workers-ai' };
}

/* ---------- Enlaces de mapas ---------- */
// Solo sigue redirecciones de dominios de Google Maps / Waze (no es un abridor de enlaces cualquiera).
const MAP_HOSTS = /^(maps\.app\.goo\.gl|goo\.gl|g\.co|maps\.google\.[a-z.]+|(www\.)?google\.[a-z.]+|consent\.google\.[a-z.]+|(www\.|ul\.)?waze\.com)$/i;
async function resolveMapLink(raw) {
  let u; try { u = new URL(raw); } catch { return null; }
  for (let i = 0; i < 6; i++) {
    if (!MAP_HOSTS.test(u.hostname) || u.protocol !== 'https:') return null;
    if (/^consent\./i.test(u.hostname) && u.searchParams.get('continue')) { u = new URL(u.searchParams.get('continue')); continue; }
    if (/[@!]3d|@-?\d+\.\d+,-?\d+\.\d+|[?&](q|ll|query)=-?\d/.test(decodeURIComponent(u.href))) return u.href;
    const r = await fetch(u.href, { redirect: 'manual', headers: { 'User-Agent': 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/124 Mobile Safari/537.36', 'Accept-Language': 'es' } });
    const loc = r.headers.get('Location');
    if (!loc) return u.href;
    u = new URL(loc, u);
  }
  return u.href;
}

/* ---------- Sesión de Firebase (token de identidad, RS256) ---------- */
let jwksCache = null, jwksUntil = 0;
async function googleKeys(env) {
  if (env.JWKS_OVERRIDE) return JSON.parse(env.JWKS_OVERRIDE).keys; // solo para pruebas locales
  if (jwksCache && Date.now() < jwksUntil) return jwksCache;
  const r = await fetch('https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com');
  if (!r.ok) throw new Error('jwks ' + r.status);
  jwksCache = (await r.json()).keys; jwksUntil = Date.now() + 3600e3;
  return jwksCache;
}
async function verifyFirebaseToken(token, env) {
  const parts = token.split('.');
  if (parts.length !== 3) throw new Error('token');
  const head = JSON.parse(new TextDecoder().decode(unb64u(parts[0])));
  const claims = JSON.parse(new TextDecoder().decode(unb64u(parts[1])));
  if (head.alg !== 'RS256') throw new Error('alg');
  const jwk = (await googleKeys(env)).find(k => k.kid === head.kid);
  if (!jwk) throw new Error('kid');
  const key = await crypto.subtle.importKey('jwk', { kty: jwk.kty, n: jwk.n, e: jwk.e, alg: 'RS256', ext: true }, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
  const ok = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, unb64u(parts[2]), enc.encode(parts[0] + '.' + parts[1]));
  if (!ok) throw new Error('firma');
  const now = Math.floor(Date.now() / 1000), pid = env.FIREBASE_PROJECT_ID;
  if (claims.aud !== pid || claims.iss !== 'https://securetoken.google.com/' + pid) throw new Error('proyecto');
  if (!(claims.exp > now - 60) || !(claims.iat < now + 300) || !claims.sub) throw new Error('vencido');
  return claims.sub;
}

/* ---------- Web Push ---------- */
async function sendPush(sub, payload, env, urgency) {
  const body = await encryptPayload(sub, payload);
  const aud = new URL(sub.endpoint).origin;
  const jwt = await vapidJwt(aud, env);
  return fetch(sub.endpoint, { method: 'POST', body, headers: {
    TTL: '86400', Urgency: urgency, 'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream',
    Authorization: `vapid t=${jwt}, k=${env.VAPID_PUBLIC_KEY}` } });
}
// Firma VAPID (RFC 8292): JWT ES256 con la llave privada del servicio
async function vapidJwt(aud, env) {
  const pub = unb64u(env.VAPID_PUBLIC_KEY);
  const key = await crypto.subtle.importKey('jwk', { kty: 'EC', crv: 'P-256', x: b64u(pub.slice(1, 33)), y: b64u(pub.slice(33, 65)), d: env.VAPID_PRIVATE_KEY, ext: true },
    { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const head = b64u(enc.encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' })));
  const claims = b64u(enc.encode(JSON.stringify({ aud, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: env.VAPID_SUBJECT || 'https://sebaschaves.github.io/nosotros/' })));
  const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, enc.encode(head + '.' + claims));
  return `${head}.${claims}.${b64u(sig)}`;
}
async function hkdf(salt, ikm, info, len) {
  const key = await crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, key, len * 8));
}
// Cifrado del contenido (RFC 8291, aes128gcm). `fixed` solo se usa en pruebas para reproducir resultados.
export async function encryptPayload(sub, payload, fixed = {}) {
  const uaPub = unb64u(sub.keys.p256dh), authSecret = unb64u(sub.keys.auth);
  const local = fixed.keyPair || await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  const asPub = new Uint8Array(await crypto.subtle.exportKey('raw', local.publicKey));
  const uaKey = await crypto.subtle.importKey('raw', uaPub, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: uaKey }, local.privateKey, 256));
  const ikm = await hkdf(authSecret, shared, concat(enc.encode('WebPush: info\0'), uaPub, asPub), 32);
  const salt = fixed.salt || crypto.getRandomValues(new Uint8Array(16));
  const cek = await hkdf(salt, ikm, enc.encode('Content-Encoding: aes128gcm\0'), 16);
  const nonce = await hkdf(salt, ikm, enc.encode('Content-Encoding: nonce\0'), 12);
  const aes = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt']);
  const cipher = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, aes, concat(payload, new Uint8Array([2]))));
  const rs = new Uint8Array(4); new DataView(rs.buffer).setUint32(0, 4096);
  return concat(salt, rs, new Uint8Array([asPub.length]), asPub, cipher);
}

/* ---------- Avisos programados ---------- */
// Minutos «locales» (fecha y hora de Costa Rica tratadas como UTC): sirven para restar y comparar
const localMin = (key, t) => { const [y, m, d] = key.split('-').map(Number), [h, mi] = String(t).slice(0, 5).split(':').map(Number); return Date.UTC(y, m - 1, d, h || 0, mi || 0) / 60000; };
// Igual que occursOn de calendar.js: ¿el plan (o una de sus repeticiones) cae ese día?
export function evOccurs(ev, key) {
  if (ev.date === key) return true;
  if (!ev.repeat || ev.repeat === 'none' || key < ev.date || (ev.until && key > ev.until)) return false;
  const a = new Date(ev.date + 'T12:00Z'), d = new Date(key + 'T12:00Z');
  if (ev.repeat === 'weekly') return a.getUTCDay() === d.getUTCDay();
  if (ev.repeat === 'biweekly') return Math.round((d - a) / 864e5) % 14 === 0;
  if (ev.repeat === 'monthly') return a.getUTCDate() === d.getUTCDate();
  if (ev.repeat === 'yearly') return a.getUTCMonth() === d.getUTCMonth() && a.getUTCDate() === d.getUTCDate();
  return false;
}
// Corre cada minuto. Lee Firestore con una cuenta de servicio de solo lectura y decide qué avisar según la hora local:
//   al minuto exacto del recordatorio (o 8:00 si no tiene hora) los recordatorios de hoy
//   planes del calendario: X minutos antes (remind), o 8:00 / la víspera 9:00 si no tienen hora
//   20:00 racha en peligro / mascota con hambre (a quien todavía no ha hecho nada hoy) o, si ya hizo algo, lo que le falta
//         de «Para hoy» (pregunta, ¿Qué respondería?, foto; v28). Un solo aviso por persona
//   8:00 «Hoy es…» y 9:00 «Mañana es…» para fechas especiales, aniversarios y mesiversarios
//   domingo 19:00 resumen de la semana (lunes a domingo), como el de week.js en la app
//   al minuto exacto las notas del frasco programadas (showDay/showTime)
//   domingo 19:30 resumen de gastos de la semana (gustos vs. presupuesto y vs. la semana pasada), como el de money.js
// Para gastar pocas lecturas: cada minuto solo consulta los recordatorios de hoy; el resto se lee solo si hay algo que mandar.
// Devuelve la lista de avisos (sirve para las pruebas). La app usa la misma regla de racha que home.js.
export async function runSchedule(env, when = Date.now(), { dryRun = false } = {}) {
  if (!env.FIREBASE_SA) return [];
  const tz = env.TIME_ZONE || 'America/Costa_Rica';
  const local = d => Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
    .formatToParts(d).map(p => [p.type, p.value]));
  const L = local(new Date(when)), hour = Number(L.hour), onTheHour = L.minute === '00', hhmm = `${L.hour}:${L.minute}`;
  const today = `${L.year}-${L.month}-${L.day}`;
  const shift = (key, n) => { const [y, m, d] = key.split('-').map(Number); const x = new Date(Date.UTC(y, m - 1, d + n)); return x.toISOString().slice(0, 10); };
  const yesterday = shift(today, -1), tomorrow = shift(today, 1);
  const STREAK_HOUR = 20, TODAY_HOUR = 8, TOMORROW_HOUR = 9, WEEK_HOUR = 19;
  const weekday = new Date(Date.UTC(...today.split('-').map((x, i) => i === 1 ? x - 1 : +x))).getUTCDay(); // 0 = domingo

  const db = await firestoreReader(env);
  // v23: cada cuarto de hora se mira si a alguien le toca un aviso a «su hora» (aprende.js: profiles.learn = { am, pm, diary })
  const quarter = Number(L.minute) % 15 === 0;
  // Recordatorios de hoy que tocan en este minuto; los que no tienen hora, a la hora de la mañana de cada uno (8:00 si no)
  const rems = await db.query('reminders', 'date', today);
  const due = rems.filter(r => !r.done && r.time && String(r.time).slice(0, 5) === hhmm);
  const dueAm = quarter ? rems.filter(r => !r.done && !r.time) : [];
  const moneyTime = weekday === 0 && hour === WEEK_HOUR && L.minute === '30';
  // Notas del frasco programadas para este minuto (love.js: showDay / showTime)
  const notesDue = (await db.query('notes', 'showDay', today)).filter(n => !n.readAt && String(n.showTime || '08:00').slice(0, 5) === hhmm);
  // Planes del calendario (calendar.js, campo remind = minutos antes, 'none' o nada = 60). Para no leer `events` cada minuto,
  // en punto se calcula qué avisos caen en la próxima hora y se guardan en KV (cal:<día>T<hora>); cada minuto se lee esa
  // lista (KV, gratis) y se manda lo de ese minuto. Sin KV, se mandan todos en punto (hasta 59 minutos antes de tiempo).
  const calKey = `cal:${today}T${L.hour}`, kv = !!env.RESPALDOS;
  let calDue = [];
  if (onTheHour) {
    const nowMin = localMin(today, hhmm), plan = [];
    for (const ev of await db.list('events')) {
      if (ev.remind === 'none' || !ev.date || !ev.title) continue;
      for (const k of [today, tomorrow, shift(today, 2)]) {
        if (!evOccurs(ev, k)) continue;
        const at = ev.time ? localMin(k, ev.time) - Number(ev.remind ?? 60) : ev.remind === '1440' ? localMin(shift(k, -1), '09:00') : localMin(k, '08:00');
        if (at >= nowMin && at < nowMin + 60) plan.push({ m: at - nowMin, id: ev.id, day: k, title: ev.title, time: ev.time || '', who: ev.who || 'ambos', note: ev.note || '', remind: ev.remind ?? '60' });
      }
    }
    if (kv && plan.some(p => p.m > 0)) await kvPut(env, calKey, JSON.stringify(plan), { expirationTtl: 7200 });
    calDue = kv ? plan.filter(p => p.m === 0) : plan;
  } else if (kv) calDue = (await kvJSON(env, calKey, [])).filter(p => p.m === Number(L.minute));
  // Momento sorpresa y diario (1.19.0)
  const curMin = hour * 60 + Number(L.minute), spTime = [1, 2, 3].some(n => surpriseMins(today, n).includes(curMin));
  if (!due.length && !notesDue.length && !quarter && !moneyTime && !calDue.length && !spTime) return [];
  const couple = await db.get('');
  if (!couple) return [];
  const members = Object.keys(couple.members || {}).filter(u => (env.ALLOWED_UIDS || '').split(',').map(x => x.trim()).includes(u));
  if (!members.length) return [];
  const [push, profiles] = await Promise.all([db.list('push'), db.list('profiles')]);
  const subsOf = u => Object.values(push.find(d => d.id === u)?.subs || {});
  const wants = (u, type) => profiles.find(d => d.id === u)?.prefs?.notif?.[type] !== false;
  const nameFor = (to, who) => profiles.find(d => d.id === to)?.prefs?.partnerNick || couple.members[who]?.name || 'Tu pareja';
  const out = [];
  const add = (to, type, msg) => { if (subsOf(to).length && wants(to, type)) out.push({ to, type, ...msg }); };
  // Horas de cada uno (v23, app 1.45.0): las aprendidas si prendió «Avisos a mi hora»; si no, las de siempre
  const learnOf = u => { const p = profiles.find(d => d.id === u); return p?.prefs?.learn?.notif && p.learn ? p.learn : {}; };
  const amOf = u => learnOf(u).am ?? TODAY_HOUR * 60, pmOf = u => learnOf(u).pm ?? STREAK_HOUR * 60, diaryOf = u => learnOf(u).diary ?? 21 * 60 + 30;
  const amNow = u => curMin === amOf(u);

  // 1. Racha en peligro / mascota con hambre (a la hora de la noche de cada uno)
  if (members.length === 2 && members.some(u => curMin === pmOf(u))) {
    // Los docs de cada día tienen como id la fecha: se piden por bloques de 30 días hacia atrás mientras siga la racha
    const COLS = ['moods', 'answers', 'thinks', 'daily', 'activity', 'sorpresa', 'diary'], days = {};
    const load = async keys => {
      const docs = await db.getMany(keys.flatMap(k => COLS.map(c => `${c}/${k}`)));
      for (const [path, d] of Object.entries(docs)) { const [c, k] = path.split('/'); (days[k] ||= {})[c] = d; }
    };
    const did = (k, u) => { const x = days[k] || {}; return !!(x.moods?.[u] || x.answers?.answers?.[u] || x.thinks?.[u] || x.daily?.[u] || x.activity?.[u] || spDid(x.sorpresa, u) || x.diary?.[u]); };
    const both = k => members.every(u => did(k, u));
    await load([today, ...Array.from({ length: 30 }, (_, i) => shift(yesterday, -i))]);
    let streak = 0, k = yesterday;
    while (streak < 3660) {
      if (!(k in days) && !days[k]) { await load(Array.from({ length: 30 }, (_, i) => shift(k, -i))); days[k] ||= {}; }
      if (!both(k)) break;
      streak++; k = shift(k, -1);
    }
    // Lo que le falta a cada uno de «Para hoy» (v28, app 1.79.0). Lo que escondió en Tu Inicio no se le pide
    const guess = (await db.getMany([`guess/${today}`]))[`guess/${today}`], D = days[today] || {};
    const DAILY = [['question', 'la pregunta', 'respondió la pregunta', u => D.answers?.answers?.[u]], ['guess', '«¿Qué respondería?»', 'respondió «¿Qué respondería?»', u => guess?.[u]], ['question', 'la foto', 'subió su foto', u => D.daily?.[u]]];
    const shows = (u, card) => !(profiles.find(d => d.id === u)?.prefs?.home || []).some(c => c.id === card && c.on === false);
    const list = a => a.length > 1 ? `${a.slice(0, -1).join(', ')} y ${a[a.length - 1]}` : a[0] || '';
    const pet = await db.get('pet/main');
    const species = { '🐱': 'gatito', '🐶': 'perrito', '🐰': 'conejito', '🦊': 'zorrito', '🐼': 'panda', '🐧': 'pingüino', '🐻': 'osito', '🐨': 'koala', '🐹': 'hámster', '🦦': 'nutria' };
    const petName = pet ? (!pet.hatchedAt ? 'El huevo' : pet.name || `Su ${species[pet.species] || 'mascota'}`) : '';
    for (const u of members) {
      if (curMin !== pmOf(u)) continue;
      const other = members.find(x => x !== u), otherDid = did(today, other);
      const miss = DAILY.filter(([card, , , done]) => shows(u, card) && !done(u));
      if (did(today, u) || (!streak && !pet) || !wants(u, 'streak')) { // la racha no peligra (o no quiere ese aviso): solo lo que falta
        if (!miss.length) continue;
        const theirs = miss.filter(([, , , done]) => done(other)).map(x => x[2]);
        add(u, 'hoy', { title: `📌 ${miss.length > 1 ? 'Te faltan' : 'Te falta'} ${list(miss.map(x => x[1]))} de hoy`, body: theirs.length ? `${nameFor(u, other)} ya ${list(theirs)}. Hazlo tú para verlo 👀` : 'Un minuto y quedas al día 💞', url: './?open=hoy', tag: 'hoy' });
        continue;
      }
      const title = pet ? `${pet.hatchedAt ? pet.species : '🥚'} ${petName} tiene hambre` : `🔥 Su racha de ${streak} ${streak === 1 ? 'día' : 'días'} se acaba hoy`;
      const parts = [];
      if (pet && streak) parts.push(`Llevan ${streak} ${streak === 1 ? 'día' : 'días'} seguidos.`);
      parts.push(otherDid ? `${nameFor(u, other)} ya hizo lo suyo; solo faltas tú.` : 'Hagan algo hoy en Futari: un corazón, su ánimo o una historia.');
      if (miss.length) parts.push(`${miss.length > 1 ? 'Te faltan' : 'Te falta'} ${list(miss.map(x => x[1]))}.`);
      add(u, 'streak', { title, body: parts.join(' '), url: miss.length ? './?open=hoy&n=streak' : './?open=pet', tag: 'streak' });
    }
  }

  // 2. Recordatorios de hoy, al minuto exacto
  for (const r of due) {
    const to = !r.for || r.for === 'ambos' ? members : members.filter(u => u === r.for);
    for (const u of to) add(u, 'reminders', { title: `${r.urgent ? '🔴' : '🔔'} ${r.text}`, body: [r.time, r.note].filter(Boolean).join(' · ') || 'Recordatorio de hoy', url: './?open=reminders', tag: 'rem-' + r.id });
  }
  for (const r of dueAm) {
    const to = (!r.for || r.for === 'ambos' ? members : members.filter(u => u === r.for)).filter(amNow);
    for (const u of to) add(u, 'reminders', { title: `${r.urgent ? '🔴' : '🔔'} ${r.text}`, body: r.note || 'Recordatorio de hoy', url: './?open=reminders', tag: 'rem-' + r.id });
  }

  // 2a. Planes del calendario: a quien es el plan (los dos, o solo uno)
  for (const p of calDue) {
    const to = p.who === 'ambos' ? members : members.filter(u => u === p.who), r = String(p.remind);
    const title = !p.time ? `📅 ${p.day === today ? 'Hoy' : 'Mañana'}: ${p.title}` : `📅 ${p.title}`;
    const when = !p.time ? (p.who === 'ambos' ? 'Tienen este plan' : 'Tienes este plan') : r === '0' ? `Ahora · ${p.time}` : r === '1440' ? `Mañana a las ${p.time}` : `En ${r === '60' ? '1 hora' : r + ' minutos'} · a las ${p.time}`;
    for (const u of to) add(u, 'events', { title, body: [when, p.note].filter(Boolean).join(' · '), url: './?open=cal', tag: `ev-${p.id}-${p.day}` });
  }

  // 2b. Notas programadas: le llegan a la pareja a su hora
  for (const n of notesDue) for (const u of members.filter(x => x !== n.fromUid)) add(u, 'notes', { title: `💌 ${n.fromName || couple.members[n.fromUid]?.name || 'Tu pareja'} te dejó una nota para hoy`, body: 'Sácala del frasco 🫙', url: './?open=notes', tag: 'note-' + n.id });

  // 2c. Viajes: 30 días, 7 días y 1 día antes (a las 10:00), con lo que falta de «Antes de salir»
  if (onTheHour && hour === 10) {
    for (const n of [30, 7, 1]) for (const t of await db.query('trips', 'start', shift(today, n))) {
      const left = (t.todo || []).filter(x => !x.done);
      for (const u of members) {
        const mine = left.filter(x => !x.who || x.who === 'ambos' || x.who === u);
        const title = n === 1 ? `✈️ ¡Mañana se van a ${t.dest || t.name}!` : `✈️ Faltan ${n} días para «${t.name}»`;
        const body = mine.length ? `Te falta: ${mine.slice(0, 3).map(x => x.text).join(', ')}${mine.length > 3 ? ` y ${mine.length - 3} más` : ''}` : n === 1 ? 'Revisen la maleta y las reservas 🧳' : 'Todo listo en «Antes de salir» ✅';
        add(u, 'trips', { title, body, url: './?open=trips', tag: 'trip-' + t.id });
      }
    }
  }

  // 2d. Series (shows.js, v24, app 1.53.0): a las 18:00, si hoy sale un capítulo de una serie que están viendo o que ya
  //     vieron (vuelve). nextEp lo actualiza la app con TMDB (una vez al día y al abrir el detalle). 1 consulta al día.
  if (onTheHour && hour === 18) {
    for (const s of await db.query('shows', 'nextEp', today)) {
      if (s.type !== 'tv' || !['watching', 'seen'].includes(s.status) || !s.title) continue;
      const back = s.status === 'seen';
      for (const u of members) add(u, 'shows', { title: back ? `📺 Volvió «${s.title}»` : `📺 Hoy sale capítulo de «${s.title}»`,
        body: back ? (s.newSeason ? `Empieza la temporada ${s.newSeason} 🍿` : 'Hoy sale un capítulo nuevo 🍿') : '¿Lo ven hoy? 🍿', url: './?open=shows', tag: `ep-${s.id}-${today}` });
    }
  }

  // 2e. Carro (car.js, v25, app 1.55.0): a las 9:00, al dueño del carro (car/cfg.owner). Vencimientos (marchamo, RTV,
  //     seguro, licencia) 30, 15, 7, 3 y 1 días antes, el mismo día y el día después; cuota del préstamo (car/loan) 3 y 1
  //     días antes, el día y mientras siga atrasada (hasta 5 días). 2 lecturas al día. Misma cuenta que loanNext() de car.js.
  if (onTheHour && hour === 9) {
    const cfg = await db.get('car/cfg');
    const owner = cfg && (cfg.owner || cfg.by);
    if (owner && members.includes(owner)) {
      const dist = k => { const [y, m, d] = k.split('-').map(Number), [ty, tm, td] = today.split('-').map(Number); return Math.round((Date.UTC(y, m - 1, d) - Date.UTC(ty, tm - 1, td)) / 864e5); };
      const when = n => n === 0 ? 'hoy' : n === 1 ? 'mañana' : n === -1 ? 'ayer' : n < 0 ? `hace ${-n} días` : `en ${n} días`;
      const DUES = { marchamo: ['🧾', 'El marchamo'], rtv: ['🔧', 'La revisión técnica (RTV)'], seguro: ['🛡️', 'El seguro del carro'], licencia: ['🪪', 'Tu licencia de conducir'] };
      for (const [k, [e, name]] of Object.entries(DUES)) {
        const d = cfg.due?.[k]; if (!d) continue;
        const n = dist(d); if (![30, 15, 7, 3, 1, 0, -1].includes(n)) continue;
        add(owner, 'car', { title: `${e} ${name} ${n < 0 ? 'venció' : 'vence'} ${when(n)}`, body: n < 0 ? 'Si ya está al día, márcalo en Carro' : 'Cuando esté listo, márcalo en Carro: el pago queda en Gastos', url: './?open=car', tag: `car-${k}-${d}` });
      }
      const loan = await db.get('car/loan');
      if (loan?.cuota && loan.total && (loan.paid || 0) < loan.total) {
        const ym = (y, m) => { const x = new Date(Date.UTC(y, m - 1, 1)); return `${x.getUTCFullYear()}-${String(x.getUTCMonth() + 1).padStart(2, '0')}`; };
        const [ty, tm] = today.split('-').map(Number), last = loan.lastPaid || ym(ty, tm - 1), [ly, lm] = last.split('-').map(Number), m = ym(ly, lm + 1);
        const [my, mm] = m.split('-').map(Number), dim = new Date(Date.UTC(my, mm, 0)).getUTCDate(), date = `${m}-${String(Math.min(Number(loan.day) || 1, dim)).padStart(2, '0')}`;
        const n = dist(date);
        if ([3, 1, 0].includes(n) || (n < 0 && n >= -5)) add(owner, 'car', { title: n < 0 ? '🚗 La cuota del carro está atrasada' : `🚗 Cuota del carro ${when(n)}`, body: `Cuota ${(loan.paid || 0) + 1} de ${loan.total}. Cuando la pagues, toca «Ya pagué» en Carro`, url: './?open=car', tag: `car-cuota-${m}` });
      }
    }
  }

  // 3. Fechas especiales, aniversarios y mesiversarios: hoy (a la hora de la mañana de cada uno, 8:00 si no) y mañana (9:00)
  const dateRuns = [...(members.some(amNow) ? [[today, 'Hoy', members.filter(amNow)]] : []), ...(onTheHour && hour === TOMORROW_HOUR ? [[tomorrow, 'Mañana', members]] : [])];
  for (const [day, word, toList] of dateRuns) {
    const [y, m, d] = day.split('-').map(Number);
    const items = [];
    for (const f of await db.list('dates')) {
      if (!f.date) continue;
      const [fy, fm, fd] = f.date.split('-').map(Number);
      const hit = f.yearly ? fm === m && fd === d && y >= fy : f.date === day;
      if (!hit) continue;
      const years = y - fy;
      const extra = f.yearly && years > 0 ? (f.emoji === '🎂' ? ` (cumple ${years})` : f.emoji === '💍' ? ` (${years} ${years === 1 ? 'año' : 'años'})` : '') : '';
      items.push(`${f.emoji || '📌'} ${f.title}${extra}`);
    }
    if (couple.start) {
      const [sy, sm, sd] = couple.start.split('-').map(Number);
      const months = (y - sy) * 12 + (m - sm);
      const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
      if (months > 0 && Math.min(sd, lastDay) === d) items.push(months % 12 === 0 ? `💍 su aniversario #${months / 12}` : `🗓️ su mesiversario #${months}`);
    }
    for (const it of items) for (const u of toList) add(u, 'dates', { title: `${word} es ${it}`, body: word === 'Mañana' ? '¿Ya tienen algo preparado? 💝' : '¡Que sea un gran día! 🎉', url: './?open=cal', tag: `date-${day}-${it}`.slice(0, 60) });
  }

  // 3b. Calendario de adviento (advent.js): del 1 al 24 de diciembre a las 8:00, la casilla del día. Si la pareja la llenó
  // (advent/f-<año>-<uid de la pareja>-<dd>) se dice que hay algo de ella, sin decir qué.
  if (members.some(amNow) && L.month === '12' && Number(L.day) <= 24 && members.length === 2) {
    const dd = L.day, fills = await db.getMany(members.map(u => `advent/f-${L.year}-${u}-${dd}`));
    for (const u of members.filter(amNow)) {
      const other = members.find(x => x !== u), mine = fills[`advent/f-${L.year}-${other}-${dd}`];
      add(u, 'advent', { title: `🎄 Tu casilla ${Number(dd)} está lista`, body: mine ? `${nameFor(u, other)} te dejó algo adentro 💝` : 'Ábrela en Futari 🎁', url: './?open=advent', tag: `advent-${today}` });
    }
  }

  // 3c. Momento sorpresa (sorpresa.js, 1.19.0): a la hora del día (surpriseMin), a los dos
  //     (v21: 1 a 3 al día; solo se manda si este minuto es de uno de los momentos que de verdad tocan hoy)
  const spN = spCount(couple, today), spI = surpriseMins(today, spN).indexOf(curMin);
  if (spTime && spI >= 0 && members.length === 2) {
    for (const u of members) add(u, 'sorpresa', { title: spN > 1 ? `⚡ ¡Momento sorpresa ${spI + 1} de ${spN}!` : '⚡ ¡Momento sorpresa!', body: 'Tienen 10 minutos: foto de lo que estás haciendo ahora mismo 📸', url: './?open=sorpresa', tag: `sorpresa-${today}${spI ? '-' + (spI + 1) : ''}` });
  }
  // 3d. Diario de los dos (diary.js, 1.19.0): a las 21:30 (o a la hora de cada uno), a quien todavía no escribió su línea de hoy
  if (members.length === 2 && members.some(u => curMin === diaryOf(u))) {
    const d = (await db.getMany([`diary/${today}`]))[`diary/${today}`] || {};
    for (const u of members) if (!d[u] && curMin === diaryOf(u)) {
      const other = members.find(x => x !== u);
      add(u, 'diary', { title: '📖 ¿Cómo estuvo tu día?', body: d[other] ? `${nameFor(u, other)} ya escribió: escribe tu línea para leerla` : 'Escribe tu línea en el diario de los dos', url: './?open=diary', tag: `diary-${today}` });
    }
  }

  // 3e. Regalitos del adviento (advent-gifts.js, 1.21.0), sobre el regalito de MAÑANA (2 al 24 de diciembre):
  //   9:00 a quien lo regala, si todavía está en «idea» · 19:00 a quien lo recibe, la pista de la noche anterior
  //   (teaser) · 21:00 a quien lo regala, si todavía no está envuelto ni escondido. Lee 4 docs.
  const tmKey = tomorrow, tmDay = Number(tmKey.slice(8)), rgHour = onTheHour && [9, 19, 21].includes(hour);
  if (rgHour && tmKey.slice(5, 7) === '12' && tmDay <= 24 && members.length === 2) {
    const dd = String(tmDay).padStart(2, '0'), yr = tmKey.slice(0, 4);
    const mineDocs = hour === 19 ? {} : await db.getRoot(members.map(u => `private/${u}/regalitos/r-${yr}-${dd}`));
    const shared = hour === 19 ? await db.getMany(members.map(u => `advent/g-${yr}-${u}-${dd}`)) : {};
    for (const u of members) {
      const other = members.find(x => x !== u), r = mineDocs[`private/${u}/regalitos/r-${yr}-${dd}`];
      if (hour === 9 && r?.text && (r.status || 'idea') === 'idea')
        add(u, 'advent', { title: `🛒 Mañana toca el regalito ${tmDay}`, body: `${r.emoji || '🎁'} ${r.text}: todavía no está comprado`, url: './?open=advent', tag: `rg-buy-${tmKey}` });
      if (hour === 21 && r?.text && !['envuelto', 'escondido', 'entregado'].includes(r.status))
        add(u, 'advent', { title: `🎀 Prepara el regalito de mañana`, body: `${r.emoji || '🎁'} ${r.text}: envuélvelo, escóndelo y pon la pista`, url: './?open=advent', tag: `rg-wrap-${tmKey}` });
      const t = shared[`advent/g-${yr}-${other}-${dd}`]?.teaser;
      if (hour === 19 && t) add(u, 'advent', { title: `🔮 Pista de ${nameFor(u, other)} para mañana`, body: `«${t}»`, url: './?open=advent', tag: `rg-teaser-${tmKey}` });
    }
  }

  // 3f. Mi plata (plata.js, v26): a las 9:00, a quien tenga pagos sin hacer que vencen hoy, mañana o en «warn» días
  //   (lo que eligió en Mi plata → Ajustes → Avisos). La app mantiene al día private/<uid>/plata/sched = { warn, items: [{ n, e, d }] }
  //   (solo los pagos que faltan). El aviso no lleva montos. Lee 2 docs.
  if (onTheHour && hour === 9) {
    const sch = await db.getRoot(members.map(u => `private/${u}/plata/sched`));
    const inDays = d => Math.round((Date.parse(d + 'T12:00Z') - Date.parse(today + 'T12:00Z')) / 864e5);
    for (const u of members) {
      const s = sch[`private/${u}/plata/sched`], w = Number(s?.warn ?? 3);
      const due = (s?.items || []).filter(i => i?.d && [0, 1, w].includes(inDays(i.d)));
      if (!due.length) continue;
      const when = n => n === 0 ? 'hoy' : n === 1 ? 'mañana' : `en ${n} días`;
      add(u, 'plata', { title: due.length === 1 ? '💼 Se acerca un pago' : `💼 Se acercan ${due.length} pagos`, body: due.map(i => `${i.e || '💳'} ${i.n} ${when(inDays(i.d))}`).join(' · '), url: './?open=plata', tag: `plata-${today}` });
    }
  }

  // 3g. Postulaciones (empleo.js, v27): a las 9:00, a quien tenga recordatorios que empiezan hoy (entrevista mañana u hoy,
  //   seguimiento, días sin postular, meta de la semana, próximo paso o uno propio). La app mantiene al día
  //   private/<uid>/empleo/sched = { items: [{ d, l, n? }] }: l es un texto neutro; n (con la empresa) solo si lo prendió. Lee 2 docs.
  if (onTheHour && hour === 9) {
    const sch = await db.getRoot(members.map(u => `private/${u}/empleo/sched`));
    for (const u of members) {
      const due = (sch[`private/${u}/empleo/sched`]?.items || []).filter(i => i?.d === today && (i.l || i.n));
      if (!due.length) continue;
      const txt = [...new Set(due.map(i => String(i.n || i.l).slice(0, 60)))];
      add(u, 'empleo', { title: due.length === 1 ? '🧭 Postulaciones: tienes algo pendiente' : `🧭 Postulaciones: ${due.length} pendientes`, body: txt.join(' · '), url: './?open=empleo', tag: `empleo-${today}` });
    }
  }

  // 4. Resumen de la semana (domingo 19:00)
  if (onTheHour && hour === WEEK_HOUR && weekday === 0 && members.length === 2) {
    const keys = Array.from({ length: 7 }, (_, i) => shift(today, i - 6));
    const COLS = ['moods', 'answers', 'thinks', 'daily', 'activity', 'stats', 'guess'], days = {};
    const docs = await db.getMany(keys.flatMap(k => COLS.map(c => `${c}/${k}`)));
    for (const [path, d] of Object.entries(docs)) { const [c, k] = path.split('/'); (days[k] ||= {})[c] = d; }
    const did = (k, u) => { const x = days[k] || {}; return !!(x.moods?.[u] || x.answers?.answers?.[u] || x.thinks?.[u] || x.daily?.[u] || x.activity?.[u] || x.sorpresa?.[u] || x.diary?.[u]); };
    const together = keys.filter(k => members.every(u => did(k, u))).length;
    const hearts = keys.reduce((s, k) => s + members.reduce((a, u) => a + (Number(days[k]?.thinks?.[u]) || 0), 0), 0);
    const snaps = keys.reduce((s, k) => s + members.reduce((a, u) => a + (Number(days[k]?.stats?.acts?.[u]?.snap) || 0), 0), 0);
    const answers = keys.filter(k => members.every(u => days[k]?.answers?.answers?.[u])).length;
    const parts = [`🔥 ${together} de 7 días juntos`, `❤️ ${hearts} ${hearts === 1 ? 'corazón' : 'corazones'}`];
    if (snaps) parts.push(`📸 ${snaps} ${snaps === 1 ? 'historia' : 'historias'}`); else parts.push(`💬 ${answers} ${answers === 1 ? 'pregunta' : 'preguntas'}`);
    const title = together >= 6 ? '🏆 ¡Qué semana! Su resumen en Futari' : '📊 Su semana en Futari';
    for (const u of members) add(u, 'week', { title, body: parts.join(' · ') + '. Toquen para ver el resumen completo.', url: './?open=week', tag: 'week-' + today });
  }

  // 5. Resumen de gastos de la semana (domingo 19:30): lee solo los gastos de las últimas dos semanas
  if (L.minute === '30' && hour === WEEK_HOUR && weekday === 0 && members.length) {
    const from = shift(today, -13), mid = shift(today, -6);
    const cfg = (await db.get('money/cfg')) || {}, cats = cfg.weekCats?.length ? cfg.weekCats : ['🍽️', '🎬', '🎉'];
    const ex = (await db.query('expenses', 'date', from, 'GREATER_THAN_OR_EQUAL')).filter(e => e.type !== 'settle' && e.date <= today);
    const sum = (a, b, all) => ex.filter(e => e.date >= a && e.date <= b && (all || cats.includes(e.cat))).reduce((s, e) => s + (Number(e.amount) || 0), 0);
    const now = sum(mid, today), prev = sum(from, shift(mid, -1)), all = sum(mid, today, true);
    if (ex.length) {
      const cur = couple.currency || 'USD', fm = n => { try { return new Intl.NumberFormat('es', { style: 'currency', currency: cur, currencyDisplay: 'narrowSymbol', maximumFractionDigits: 0 }).format(n); } catch { return String(Math.round(n)); } };
      const budget = Number(cfg.week) || 0, parts = [`Gustos: ${fm(now)}${budget ? ` de ${fm(budget)}` : ''}`];
      if (prev) parts.push(now <= prev ? `▼ ${Math.round((1 - now / prev) * 100)}% menos que la semana pasada` : `▲ ${Math.round((now / prev - 1) * 100)}% más que la semana pasada`);
      parts.push(`Todo: ${fm(all)}`);
      const title = budget && now <= budget ? `🐷 ¡Les sobraron ${fm(budget - now)} esta semana!` : budget ? `💸 Se pasaron ${fm(now - budget)} esta semana` : '💸 Sus gastos de la semana';
      for (const u of members) add(u, 'money', { title, body: parts.join(' · ') + (budget && now <= budget ? '. Mañana pasan a su alcancía.' : ''), url: './?open=money', tag: 'money-' + today });
    }
  }

  if (!dryRun) {
    const log = await Promise.all(out.map(async n => {
      const payload = enc.encode(JSON.stringify({ title: n.title.slice(0, 120), body: n.body.slice(0, 300), url: n.url, tag: n.tag.slice(0, 60) }));
      // Prioridad alta: con 'normal' el iPhone y Android se guardan el aviso para ahorrar batería hasta que se usa el teléfono
      const st = await Promise.all(subsOf(n.to).map(s => sendPush(s, payload, env, 'high').then(r => r.status).catch(e => { console.error('push', e); return 0; })));
      return { at: when, type: n.type, to: n.to, n: st.length, ok: st.filter(x => x >= 200 && x < 300).length, r: st.join(',') };
    }));
    // Bitácora: tipo, para quién y resultado (sin el texto del aviso)
    await logPush(env, 'nlog', log, when).catch(e => console.error('bitácora', e));
  }
  return out;
}

// Diagnóstico (Ajustes → Notificaciones → «Revisar avisos programados»): hace lo mismo que el Cron —leer la base con la
// cuenta de servicio y mandar un aviso a los teléfonos guardados— y cuenta qué vio, para encontrar qué falla.
async function diagnose(env, who) {
  const tz = env.TIME_ZONE || 'America/Costa_Rica';
  const L = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
    .formatToParts(new Date()).map(p => [p.type, p.value]));
  const today = `${L.year}-${L.month}-${L.day}`;
  const r = { version: WORKER_VERSION, zone: tz, now: `${today} ${L.hour}:${L.minute}`, hasSA: !!env.FIREBASE_SA, steps: {} };
  if (!env.FIREBASE_SA) return r;
  let db;
  try { db = await firestoreReader(env); r.steps.token = 'ok'; } catch (e) { r.steps.token = String(e.message || e).slice(0, 300); return r; }
  try {
    const couple = await db.get('');
    r.steps.read = couple ? 'ok' : 'sin datos de la pareja';
    r.members = Object.keys(couple?.members || {}).map(u => ({ allowed: (env.ALLOWED_UIDS || '').split(',').map(x => x.trim()).includes(u), me: u === who }));
  } catch (e) { r.steps.read = String(e.message || e).slice(0, 300); return r; }
  try {
    const rem = await db.query('reminders', 'date', today);
    r.steps.query = 'ok';
    r.remindersToday = rem.map(x => ({ text: String(x.text || '').slice(0, 40), time: x.time || '', for: !x.for || x.for === 'ambos' ? 'ambos' : x.for === who ? 'yo' : 'pareja', done: !!x.done }));
  } catch (e) { r.steps.query = String(e.message || e).slice(0, 300); }
  try {
    const mine = Object.values((await db.get('push/' + who))?.subs || {});
    r.devices = mine.length;
    const payload = enc.encode(JSON.stringify({ title: 'Futari ⏰', body: 'Prueba de avisos programados: si ves esto, los recordatorios pueden llegarte.', url: './', tag: 'prueba-programados' }));
    const sent = await Promise.all(mine.map(s => sendPush(s, payload, env, 'high').then(x => x.status).catch(e => String(e.message || e).slice(0, 80))));
    r.steps.push = sent.length ? sent.join(', ') : 'sin teléfonos';
  } catch (e) { r.steps.push = String(e.message || e).slice(0, 300); }
  return r;
}

// Lector de Firestore con la cuenta de servicio (token OAuth de Google firmado con su llave privada)
let saToken = null, saTokenUntil = 0;
async function firestoreReader(env) {
  if (env.TEST_FIRESTORE) return restReader(`${env.TEST_FIRESTORE}/v1/projects/${env.FIREBASE_PROJECT_ID}/databases/(default)/documents/couples/${env.COUPLE_ID || 'nosotros'}`, { Authorization: 'Bearer owner' }); // solo pruebas con el emulador
  const sa = typeof env.FIREBASE_SA === 'string' ? JSON.parse(env.FIREBASE_SA) : env.FIREBASE_SA;
  const reader = token => restReader(`https://firestore.googleapis.com/v1/projects/${env.FIREBASE_PROJECT_ID || sa.project_id}/databases/(default)/documents/couples/${env.COUPLE_ID || 'nosotros'}`,
    { Authorization: 'Bearer ' + token });
  if (saToken && Date.now() < saTokenUntil) return reader(saToken); // el token de Google dura 1 hora
  const now = Math.floor(Date.now() / 1000);
  const head = b64u(enc.encode(JSON.stringify({ alg: 'RS256', typ: 'JWT' })));
  const claims = b64u(enc.encode(JSON.stringify({ iss: sa.client_email, scope: 'https://www.googleapis.com/auth/datastore', aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600 })));
  const pem = sa.private_key.replace(/-----[^-]+-----/g, '').replace(/\s+/g, '');
  const key = await crypto.subtle.importKey('pkcs8', Uint8Array.from(atob(pem), c => c.charCodeAt(0)), { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
  const sig = b64u(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, enc.encode(head + '.' + claims)));
  const tr = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: `grant_type=${encodeURIComponent('urn:ietf:params:oauth:grant-type:jwt-bearer')}&assertion=${head}.${claims}.${sig}` });
  if (!tr.ok) throw new Error('token ' + tr.status + ' ' + await tr.text());
  const { access_token } = await tr.json();
  saToken = access_token; saTokenUntil = Date.now() + 50 * 60e3;
  return reader(access_token);
}
function restReader(base, auth) {
  const docOf = d => ({ id: d.name.split('/').pop(), ...fields(d.fields || {}) });
  const root = base.slice(0, base.indexOf('/documents/') + '/documents'.length), prefix = base.slice(base.indexOf('/projects/') + 1);
  return {
    base, auth,
    // Documentos de una colección con campo == valor (solo se cobran los que coinciden)
    async query(col, field, eq, op = 'EQUAL') {
      const r = await fetch(base + ':runQuery', { method: 'POST', headers: { ...auth, 'Content-Type': 'application/json' },
        body: JSON.stringify({ structuredQuery: { from: [{ collectionId: col }], where: { fieldFilter: { field: { fieldPath: field }, op, value: { stringValue: eq } } } } }) });
      if (!r.ok) throw new Error('query ' + col + ' ' + r.status + ' ' + await r.text());
      return (await r.json()).filter(x => x.document).map(x => docOf(x.document));
    },
    // Varios documentos de una vez: { 'moods/2026-11-12': {...} } (los que no existen no aparecen)
    async getMany(paths) {
      const out = {};
      for (let i = 0; i < paths.length; i += 300) {
        const r = await fetch(root + ':batchGet', { method: 'POST', headers: { ...auth, 'Content-Type': 'application/json' },
          body: JSON.stringify({ documents: paths.slice(i, i + 300).map(p => `${prefix}/${p}`) }) });
        if (!r.ok) throw new Error('batchGet ' + r.status + ' ' + await r.text());
        for (const x of await r.json()) if (x.found) out[x.found.name.slice(x.found.name.indexOf(prefix) + prefix.length + 1)] = fields(x.found.fields || {});
      }
      return out;
    },
    // Como getMany, pero con rutas desde la raíz de la base (p. ej. private/<uid>/regalitos/r-2026-03)
    async getRoot(paths) {
      const out = {}, rp = prefix.slice(0, prefix.indexOf('/couples/'));
      for (let i = 0; i < paths.length; i += 300) {
        const r = await fetch(root + ':batchGet', { method: 'POST', headers: { ...auth, 'Content-Type': 'application/json' },
          body: JSON.stringify({ documents: paths.slice(i, i + 300).map(p => `${rp}/${p}`) }) });
        if (!r.ok) throw new Error('batchGet ' + r.status + ' ' + await r.text());
        for (const x of await r.json()) if (x.found) out[x.found.name.slice(x.found.name.indexOf(rp) + rp.length + 1)] = fields(x.found.fields || {});
      }
      return out;
    },
    async get(path) {
      const r = await fetch(base + (path ? '/' + path : ''), { headers: auth });
      if (r.status === 404) return null;
      if (!r.ok) throw new Error('get ' + path + ' ' + r.status);
      return docOf(await r.json());
    },
    async list(col, { pageSize = 300 } = {}) {
      const r = await fetch(`${base}/${col}?pageSize=${pageSize}`, { headers: auth });
      if (!r.ok) throw new Error('list ' + col + ' ' + r.status);
      return ((await r.json()).documents || []).map(docOf);
    },
  };
}
// Valores de Firestore (REST) → objetos normales
function value(v) {
  if ('stringValue' in v) return v.stringValue;
  if ('integerValue' in v) return Number(v.integerValue);
  if ('doubleValue' in v) return v.doubleValue;
  if ('booleanValue' in v) return v.booleanValue;
  if ('nullValue' in v) return null;
  if ('timestampValue' in v) return v.timestampValue;
  if ('mapValue' in v) return fields(v.mapValue.fields || {});
  if ('arrayValue' in v) return (v.arrayValue.values || []).map(value);
  return null;
}
function fields(f) { return Object.fromEntries(Object.entries(f).map(([k, v]) => [k, value(v)])); }
