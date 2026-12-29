# Datos (Firestore)

Proyecto Firebase: `nosotros-app-2e254` (config pública en `firebase-config.js`; no es secreta, lo que protege
los datos son las reglas). Plan gratuito **Spark**: sin Cloud Functions ni Storage de pago → **las fotos se guardan
como texto (dataURL) dentro de documentos de Firestore**.

## Estructura

```
couples/nosotros                     doc de la pareja (S.settings)
  { start: 'AAAA-MM-DD', currency: 'CRC'|'USD'|…, members: { <uid>: { name, joined } }, lastBackup }
couples/nosotros/<colección>/<id>    todo lo compartido (una colección por sección, ver tabla)
private/<uid>/gifts/<id>             ideas de regalo: solo las ve su dueño
private/<uid>/regalitos/r-<año>-<dd> regalitos del adviento que planea cada uno (1.17.0, ver docs/ADVIENTO.md)
private/<uid>/plata/<id>             💼 Mi plata (1.63.0): finanzas personales de cada uno (cfg, m-, l-, c-, f-, sched; ver docs/MIPLATA.md)
private/<uid>/empleo/<id>            🧭 Postulaciones (1.71.0): búsqueda de trabajo de cada uno (cfg, a-, t-, v-, r-, q-, st, sched; ver docs/POSTULACIONES.md)
private/<uid>/empleocv/<cv>-<n>      Archivos de los CV de Postulaciones en pedazos de base64 (no se escucha: se lee al abrirlos)
adminlogs/nosotros/<colección>/<id>  registros de Administración (1.12.1): los dos escriben, solo el dueño lee y borra
```

`COLLECTIONS` en `core.js` es la lista de colecciones que se escuchan en vivo y se incluyen en el respaldo.
Colecciones que **no** están en esa lista (se leen bajo demanda y no se respaldan, salvo `photos`): `photos`, `stats` y los
registros de `adminlogs/` (`visits`, `errors`, `usage`, `actions`, `perf`, `notiflog`, `reports`).

## Colecciones principales

Casi todos los docs llevan `by: uid` (quién lo creó) y `createdAt: ms`. Fechas como `'AAAA-MM-DD'`.

| Colección | Campos importantes |
|---|---|
| `notes` | `text, fromUid, fromName, readAt` |
| `coupons` | `text, emoji, fromUid, seenAt, redeemedAt, doneAt` |
| `moments` | `title, date, note, hasPhoto, place?{name,lat,lng,country}, song?` (id de su canción, 1.48.0; los viajes también tienen `song`) — la foto está en `photos/<id del momento>` |
| `daily` | id = día `'AAAA-MM-DD'`; `{ <uid>: { photo, caption, place?, at } }` |
| `answers` | id = día (pregunta.js): `q` (texto), `mq`/`qby` (si es una pregunta de `myqs` y quién la escribió), `again` (día de hace un año si se repite), `skip` (cuántas veces la cambiaron), `skipped[]` (las que cambiaron con «Otra pregunta», para aprender qué tipos no les gustan, 1.45.0), `manual` (puesta a mano en Administración, 1.43.0), `answers{uid: {text, at, ed?}}`, `react{uid: emoji}` (reacción de cada uno a la respuesta del otro), `chat[{by, t, at}]` (1.42.0). Los días de más de 40 quedan en el teléfono y no se actualizan |
| `myqs` | (1.42.0, pregunta.js) preguntas que uno le escribe al otro: `{t, by, at}`. Salen como pregunta del día; ya salió si algún `answers` tiene `mq` = su id. La bitácora no anota su texto. El documento `_cfg` = `{off[], add[], learn (preguntas a su gusto, para los dos, 1.45.0)}` guarda las preguntas del banco quitadas y agregadas desde Administración → 💬 Pregunta (1.43.0; no tiene `t`, así que no cuenta como pregunta de ustedes). Desde 1.44.0 también guarda las de «¿Qué respondería?»: `{kind: 'g', t, o[2 a 4], by, at}` y `_gcfg` = `{off[textos], add[{t, o}]}` |
| `presence` | 🟢 activo ahora (1.54.0, `presence.js`): `presence/<uid> = { at, on, off }`. Con la app abierta y a la vista se escribe al abrir, cada minuto y al salir (`on: false`); activo = `on` y `at` de hace menos de 2,5 min. `prefs.hidePresence` (Ajustes → Privacidad) guarda `{ off: true }` y esconde el de los dos. Se escucha aparte (no está en `COLLECTIONS`) y no va en el respaldo. No se anunció en Novedades ni en la guía (lo pidió el dueño) |
| `moods`, `thinks` | ánimo del día / contador de "Pensando en ti" por uid y día. `moods/<día>.songs.<uid>` = la canción del día de cada uno (`{title, artist, thumb, preview, apple, song?, at}`, 1.48.0). Desde 1.23.0 `thinks` también lleva `x` (un objeto, para que las sumas de corazones lo ignoren): `x.t.<uid> = { k, at }` (último toque: corazon, latido, abrazo, beso, extrano), `x.sync` (veces al mismo tiempo) y `x.syncAt`, y los saludos del modo lejos `x.gm.<uid>` / `x.gn.<uid>` (ms) |
| `couples/nosotros.away` | modo lejos (1.23.0, `lejos.js`): `away.<uid> = { place, until, from, tz, home, at }`; se borra solo 12 h después de `until` |
| `challenges` | reto de la semana cumplido (`doneAt`) |
| `lists` | listas de Decidir: `name, emoji, options[], votes: { <uid>: { opción: true/false } }, match?{by, at}, history[]`. `match` = invitación a votar (al empezar a votar primero o con «Elegir juntos» de Pelis): a la pareja le aparece por 7 días aunque quien invitó no termine. Avisos tipo `decide` (te toca votar / en qué coincidieron) |
| `ideas` | ideas de cita propias: `t, place: 'casa'|'afuera', cost: 0-3, e` |
| `bucket`, `groceries` | `text, done, doneAt` |
| `expenses` | gastos (`desc, amount, paidBy, split: half/full/none, cat, date, tripId?, orig?{cur, amount, rate}` (lo que se escribió en otra moneda; `amount` ya va convertido)`, pending?` (true = «Anotar después», solo tiene el monto, 1.78.0)`, outing?, outName?, quick?, items?[{t, a?}]` — lo que se compró; desde el Súper se llena con el carrito; `car?{k: gas|cuota|marchamo|rtv|seguro|licencia|otro, l?, km?, full?, n?, m?}` = gasto del carro, 1.55.0) y pagos de saldo (`type: 'settle'`) |
| `car` | 🚗 Carro (1.55.0, `car.js`): `cfg` `{brand, model, year, plate, color, fuel, tank, owner, km, kmAt, due{marchamo, rtv, seguro, licencia}, by, at}` (+ 1.59.0: `dueAmt{…}`, `ppl` último precio por litro, `logo` id en photos, `seg`, `official` km/L, `unit` kml/kmgal; en `expenses.car`: `p` precio por litro, `st` gasolinera) y `loan` `{cuota, day, total, paid, lastPaid 'AAAA-MM', bank, ins, saldo, saldoAt?, by, at}`; desde 1.56.0 `s-<ms>` `{kind: 'service', date, km, items[], other, shop, note, cost, expId, apptId}` (taller) y `cfg.plan`; desde 1.58.0 `hist` `{rows[{d, km, l, a, full}], n, at, by}` (tanqueadas importadas de otra app: cuentan en Carro, no en Gastos). Las citas al taller son `events` con `car{items, other, shop, done}`. Ver docs/CARRO.md |
| `notes` | notas del frasco `{ text, fromUid, fromName, createdAt, readAt, showAt?, showDay?, showTime? }` (programadas: no se ven antes de `showAt`) |
| `money` | `cfg` `{ week, weekCats[], goal, lastRoll }` (presupuesto semanal y alcancía donde cae lo que sobra), `out` `{ active, oid, name, limit, startAt, by, warned }` (salida en curso), `g-<ts>` `{ kind: 'goal', name, emoji, target, saved, log[], done? }` (alcancías). Ver docs/GASTOS.md |
| `places` | restaurantes: `name, kind, price 0-4, loc?{name,lat,lng}, status 'want'|'been', ratings{uid:1-5}, visits[{date,note,by}]` |
| `trips` | viajes con itinerario, maleta, presupuesto y opciones de hospedaje/vuelo (`stays`, `flights` con votos). Desde 1.3.0 además: `currency?, goalId?` (alcancía en `money`), `dreamId?, geo?{lat,lng,name,country}` (clima), `ideas[], todo[], bookings[], journal[]` (fotos `tj-<id>`), `savedMoment?`. Gastos en otra moneda: `expenses.orig {cur, amount, rate}` (el `amount` queda convertido). Desde 1.40.0 cada opción de `stays` puede llevar `checkIn?, checkOut?` (fechas de esa estadía; sin ellas cuenta todo el viaje), `inTime?, outTime?, code?, address?, orig?{cur,amount,rate}` y `bookingId?` (la entrada de `bookings[]` que se crea al reservarla, con `stayId`). Desde 1.62.0 cada actividad de `plan[]` puede llevar `place?` (texto o enlace de Maps) y cada cosa de `packing[]` lleva `who` (`'ambos'` o el uid de quien la lleva; sin él = de los dos). Desde 1.67.0 `budgetPlan[] {id, e, name, amount, note, by}`: el desglose del presupuesto (solo el plan, no se liga a `expenses`; 🏨 y ✈️ muestran al lado lo reservado en `stays`/`flights`) |
| `events` | planes: `title, date, time, who 'ambos'|uid, note, repeat none/weekly/biweekly/monthly/yearly, until, remind` (minutos antes del aviso: `'60'`, `'15'`, `'0'`, `'1440'` o `'none'`; sin campo = 60) |
| `snaps` | historias (antes «instantáneas»): `by, at (ms), text, replyTo?, seen{uid: ms}, reacts{uid: {e, at}}, reactSeen?, saved?(id del momento), chat?[{by, t, at}], chatSeen?{uid: ms}` — foto en `photos/snap-<id>` (+ miniatura). Duran 24 h: al abrir la app, `snaps.js` borra las vencidas y sus fotos. «Guardar en Momentos» copia la foto a un momento (`fromSnap: true`); chat [{by, t, at}] y chatSeen.<uid> (1.2.0) |
| `activity` | id = día: `{ <uid>: true }` — ese día hizo algo que no queda guardado en otro lado (historia, nota, cupón, canción); `markActive()` en `core.js`. Cuenta para la racha |
| `pet` | doc `main`: `start (día de adopción), createdAt, by, species? (emoji), name?, hatchedAt?, hatchedBy?, namedBy?, bonus, spent, owned{prenda:true}, wear{head,face,neck,body,pared,piso,ventana,cama,alfombra,izq,der,cuadro,techo,juguete}, best{juego:{uid:récord}}, gameDay{uid:{day,n}}, lastBuy?` y desde 1.24.0 `v2, needs{food,love,fun:{v,at}}, pantry{comida:n}, fedLog{day,n}, favFound{semana:uid}, petDay{uid:día}, msgs{uidQueRecibe:{text,by,at,readAt?}}, msgLog[{text,by,to,at}] (40), walk?{by,start,end,place,name,reward}, walkDay, postcards[] (60), stickers{s<i>:n}, missions{day,done{id:uid}}, city?{name,lat,lng}` y desde 1.25.0 `cfg?{decay,noSleep,alertAt,coinsDay,missionCoins,gameCap,walkMult,growBonus}` (Administración → 🐾 Mascota) y el disfraz en `wear.disfraz` (`dz-<animal>`, ver `DISFRAZ` en pet-art.js) (el viejo `wear.room` se pasa solo a su lugar de la casita); desde 1.33.0 la casa: `house{bano|cuarto|jardin: cuándo se compró}`, `rooms{<cuarto>:{pared,piso}}` (la Sala sigue en `wear`) y `place{<cuarto>:{<cosa>:[dx,dy,volteada]}}` (lo acomodado: cuadros, techo, rincón, esquina y juguetes; la Sala, mientras nadie la acomode, sale de `wear`); desde 1.38.0 `fix{sala:{cama,plato},cuarto:{camagrande}:[dx,dy]}` (la cama y el plato movidos con «Acomodar»; la mascota camina sola por el cuarto sin guardar nada); desde 1.39.0 `big{<cuarto>: 1..4}` (ampliaciones compradas); desde 1.34.0 `needs.clean` (limpieza, solo cuenta si tienen Baño), `bath{at,by}` (último baño: brilla una hora), `garden{g0..g2:{s,at,w,last,by}}` (huerto del Jardín: semilla de `SEEDS`, días regada, último día regado) y `harvests` (cuántas cosechas) — el crecimiento se calcula con los días de racha desde `start`; monedas = 10 × días comidos + `bonus` − `spent` (`pet.js`) |
| `usage` | id = `<día>_<uid>`: `uid, day, total, secs{pantalla: segundos}` — tiempo con la app a la vista por sección (`tracking.js`). Solo para Administración |
| `stats` | id = día: `day, sent{uid:{tipo:n}}, opened{uid:{tipo:n}}, acts{uid:{snap,react}}` — avisos mandados/abiertos y acciones que no quedan guardadas (`countStat` en `core.js`). Solo para Administración |
| `cravings` | antojos: `text, emoji, note, kind now|someday, urgent, photo, by, at, seen{uid:at}, done, doneBy, doneAt, donePhoto, doneSeen?, thanks?, savedMoment?, plan?{date,time,eventId}`. Favoritos de la ruleta en la misma colección: `{ fav: true, emoji, text, by, at }`. Fotos: `photos/crave-<id>` (pedido) y `photos/craved-<id>` (cumplido), con miniatura `t-…`. Cumplir el de tu pareja da 10 🪙 a la mascota (`cravings.js`) |
| `arrows` | juego Flechas: `p-<uid>` `{ lv (siguiente nivel, 91 = terminó), ls{nivel: 1..3 estrellas}, lx{nivel: experto}, inf (tablero infinito), cv (siguiente figura 1–81), cs{n: estrellas de figuras}, mv (siguiente mixto 1–31), ms{n: estrellas de mixto}, tt (récord contrarreloj), dw (duelos ganados) }`, `duel` (duelo en vivo: `did, seed, size, from, to, state, at, startAt, p{uid:{n,total,e,done,ms,gaveUp}}, winner, counted`) y `d-<día>` `{ <uid>: { ms, errors, hints, arrows, at } }`; la partida a medias vive solo en el teléfono (localStorage `futari-arrows-<n5|h3|d2026-11-13>`) (reto del día, igual para los dos) (`arrows.js`) |
| `bus` | La parada: `p-<uid>` `{ lv, ls{nivel}, lx{nivel}, dw }`, `d-<día>` `{ <uid>: { ms, moves, help, fails, at } }`, `duel` (ver docs/PARADA.md) |
| `guess` | id = día: `q` (índice en `GUESS_BANK` = `GUESS_QS` + `MORE_GUESS`; los días viejos solo tienen esto), `qt`/`qo` (texto y opciones, desde 1.44.0), `mq`/`qby` (pregunta de ustedes), `again`, `skip`, `manual`, `<uid>: { me, guess, at, ed? }`, `paid?`, `react{uid: emoji}`, `chat[{by, t, at}]` — «¿Qué respondería tu pareja?»; cada acierto da 5 🪙 a la mascota (`guess.js`) |
| `push` | id = uid: `subs { <llave>: { endpoint, keys{p256dh,auth}, device, at } }` — un teléfono por elemento (docs/NOTIFICACIONES.md) |
| `dates` | fechas especiales: `title, date, emoji, yearly, by, createdAt, editedBy?, editedAt?` — tipos en `DATE_KINDS` (`data.js`); se crean/editan con `openFecha` (`calendar.js`), desde el Calendario o Inicio → Fechas |
| `cooked` | recetas que hicieron (1.1.0): `rid` (receta o null si era del chef sin guardar), `name, emoji, date, at, by, note?, photo?` (foto `cook-<id>` + miniatura `t-cook-<id>` en `photos`) |
| `dreams` | Viajes → Por conocer (1.3.0): `name, place?{name,lat,lng,country}, url?, kind, abroad, cost?, days?, season?, note?, by, at, votes{uid: 1/-1/0}, photo?` (foto `dream-<id>`), `tripId?` (se volvió viaje), `went?` (ya fueron). Salen en Nuestro mapa como ✨ |
| `vacations` | Calendario → vacaciones y días libres (1.4.0): `title, emoji, kind, color, who ('ambos' o uid), start, end, note?, by, at`. Solo quien las tiene las edita o borra (las «de los dos», cualquiera); la otra persona las ve en modo lectura. Es solo en la app: las reglas de Firestore no lo impiden. Barras en el mes, «días que coinciden» (calendar.js `freeTogether`) y cuenta regresiva en Hoy. Desde 1.16.0 también las del trabajo (`vacations.js`): `work: true, status (pendiente|aprobada|rechazada), days, half, statusAt`; las rechazadas no salen en el calendario. Configuración en `couples/nosotros.vac` (ver docs/VACACIONES.md) |
| `advent` | calendario de adviento (1.13.0): `f-<año>-<uid>-<dd>` (casilla que uno le llena al otro: `type, text, emoji, photo`; foto `adv-<año>-<uid>-<dd>`) y `o-<año>` (`{uid: {dd: ms}}` casillas abiertas). Ver docs/ADVIENTO.md |
| `sorpresa` | momento sorpresa (1.19.0, `sorpresa.js`): id = día, `{uid: {photo, at, late, caption?}}`; foto `sp-<día>-<uid>` (+ `t-…`). Con varios al día (1.31.0) el 2.º y 3.º van en `m2: {uid: {…}}` / `m3`, fotos `sp-<día>-m2-<uid>`; cuántos hay: `couples/nosotros.features.sorpresa = {n, prev, from}` (Administración → Juegos; desde `from` hay `n`, antes `prev`). La hora no se guarda: `surpriseMins(día, n)` en core.js (y la misma función en el Worker). Día viejo guardado en el teléfono (`DAY_COLS`) |
| `diary` | diario de los dos (1.19.0, `diary.js`): id = día, `{uid: {text (≤280), e (emoji), at}}`. `DAY_COLS` |
| `mejengas` | (1.20.0, `mejengas.js`) `cfg` = `{player, nick, teamA, teamB, colorA, colorB}` y cada partido `{date, time, place, teamA, teamB, colorA, colorB, cost, status agendada/envivo/final, a, b, events[{t goal/card/save/hurt/funny/wow, team?, mine?, min, at, by}], clock{start, acc, half, running}, eventId (plan del calendario), keeper, rating 1-10, play, photo (mj-<id>), costDone, startedAt, endedAt}`. El marcador (`a`, `b`) se recalcula de `events` |
| `liga` | (1.19.0) `racha` = `{hitos: {n: ms}}` (hitos de la racha ya premiados con monedas, `racha.js`) y `<AAAA-MM>` = `{closed, pts{uid}, winners[], at}` (meses cerrados de la Liga, `liga.js`; `adj-<AAAA-MM>` = `{uid: n, fake_<uid>: [{day, n, why}], hide_<uid>: [{k: 'día|motivo', n}], at}` es el ajuste escondido del dueño desde Administración → Juegos (1.31.0; desde 1.61.1 la lista cuadra: al sumar se inventan filas con motivos normales en días del mes hasta hoy, al restar se quitan esas o se esconden filas reales; lo que no cuadre solo cambia el total); el cupón del premio es `coupons/liga-<AAAA-MM>-<uid>` con `fromLiga`) |
| `shows` | `title, type movie|tv, year, tmdbId, poster, overview, providers[], status want|watching|seen, progress{s,e}, apart? (cada uno a su ritmo), progressBy.<uid>{s,e,at}, ratings, seenAt`; desde 1.53.0: `trailer` (clave de YouTube), `genres[]`, `runtime` (min, pelis) / `epRuntime` (min por capítulo), `nextEp`, `provAt` (última vez que se bajaron plataformas de TMDB; se refrescan al abrir si pasó una semana), `hype.<uid>` (🔥 «me muero por verla»), `reviews.<uid>` (comentario, 200 letras; el del otro y su nota se ven solo después de poner la tuya) |
| `songs` | `title, artist, url, thumb, preview, apple, cover?(id en photos), why, date, ours, dedication?{by,to,msg,at,seen}` (la última, la muestra Inicio). 1.48.0: `deds[{id, by, to, msg, at, re?{song, id}}]` (todas las dedicatorias), `dedReact{<id>: emoji}`, `noPreview` (Apple no tiene adelanto; no se vuelve a buscar) |
| `reminders` | `text, date, time, for 'ambos'|uid, note, urgent, done, doneAt, doneBy` |
| `pins` | lugares del mapa: `title, kind (emoji), lat, lng, place, country, date, note` |
| `recipes`, `recipefav`, `menu` | recetas propias; favoritas (id = id de receta); menú: id = lunes de la semana, `{ days: { fecha: { almuerzo|cena: {id}|{text} } } }` |
| `quiz`, `games`, `cards` | rondas del quiz; partidas del juego; cartas propias del juego |
| `profiles` | id = uid: `avatar` (id en photos), `learn{am, pm, diary, at}` (minutos del día en que el Worker le manda los avisos de la mañana, la racha y el diario; solo con `prefs.learn.notif`, ver aprende.js, 1.45.0), `prefs { accent, theme, skin (album-scrap = Scrapbook | clasico, 1.35.0; los valores de las pruebas viejas cuentan como clasico), bg, myNick, partnerNick, counter{unit days|weeks|months|hours, from start|custom, date, label}, home[{id,on}], menu{order[pantallas], bar[hasta 4], hidden[]}, auto{more (orden de Más por uso), hora (accesos rápidos según la hora), home (Inicio por toques, 1.45.0)}, learn{notif (avisos a mi hora, 1.45.0)} (1.41.0; lo aprendido queda solo en el teléfono, ver uso.js), watch{type, styles[], providers[ids TMDB], extras[], gustos} (buscador de pelis), moneyTour (ya vio la guía de Gastos), qfav[días] (respuestas favoritas de la pregunta del día, 1.42.0), gfav[días] (favoritos de «¿Qué respondería?», 1.44.0) }`, `songGame{best, last, day}` (Adivina la canción, 1.48.0), `prefs.bgPos{x, y, z, o}` (ajuste de la foto del contador: qué parte se ve, acercar e intensidad, 1.50.0), `prefs.bgLayout` (diseño del contador con foto: fondo/vertical/polaroid/lado/circulo, 1.52.0; la intensidad solo aplica en fondo). La sugerencia de canción del día (1.50.0) se guarda solo en el teléfono (`futari-sug-<uid>`) — todo es personal de quien lo configura; `partnerNick` cambia `nameOf()` de la pareja solo en su teléfono |

## Lecturas: días viejos guardados en el teléfono (v73)

`moods`, `answers`, `thinks`, `daily` y `activity` tienen un documento por día (id `AAAA-MM-DD`) y crecen para siempre.
`app.js` solo los escucha en vivo desde hace 40 días (`where(documentId(), '>=', corte)`). Lo anterior se baja **una vez**
por teléfono con `getDocs` y queda en localStorage (`futari-old-<colección>`, `{v, upTo, docs}`); cada día solo se baja
el tramo nuevo. `S.data.<colección>` junta las dos partes, así el resto del código no cambia. Restaurar un respaldo borra
ese guardado para que se vuelva a bajar. Si alguna vez se edita un día de hace más de 40 días desde la consola, el
teléfono no lo ve hasta borrar esas claves.

## Fotos (colección `photos`)

- Doc `{ data: 'data:image/jpeg;base64,...' }`. Límite de Firestore: **1 MB por documento**, por eso
  `compressImage()` deja cada foto en ≤ ~700 KB (lado máximo 1080–1280 px, JPEG).
- Cada foto de momento/foto del día tiene una **miniatura** `t-<id>` (~30 KB, 480 px) para listas y galería.
  `loadPhotos()` usa `data-thumb` y crea la miniatura si falta.
- Ids: momento = id del momento; foto del día = `d-<día>-<uid>`; avatar = `avatar-<uid>-<ms>`; fondo = `bg-<uid>`;
  portada de canción = `song-<id>-<ms>`; historia = `snap-<id>`; receta hecha = `cook-<id>`; lugar por conocer = `dream-<id>`; diario de viaje = `tj-<id>`. Al borrar el dueño, borra también su foto (y miniatura).
- **Bajarlas al teléfono** (`photo-save.js`): el visor tiene «⬇️ Guardar» (una foto; iPhone = menú compartir, Android =
  Descargas) y la Galería «⬇️ Bajar fotos» (las de Momentos en un .zip armado en el teléfono, todas o por año; lee cada
  `photos/<id>` una vez, sin guardarlas en la caché). Son las fotos reducidas de Futari, no el original.
- **🙈 Borrosa** (1.60.0): `blur: true` en `photos/<id>` y en su miniatura `t-<id>`. `getPhoto()` guarda la marca e
  `isBlurred(id)` la lee; `loadPhotos()` pinta una copia desenfocada con 🙈 (`blurredSrc`, hecha en el teléfono) y
  `img.dataset.blur = '1'`. El visor y las historias muestran «👁️ Ver» (solo hasta cerrar); el visor tiene «🙈 Poner
  borrosa / Quitar borroso» para cualquier foto (escribe con merge en la foto y en la miniatura si existe). Se marca al
  subir en Momentos, Foto del día e Historias (`setPhotoBlur` al editar). Al bajar fotos se bajan normales. Si la pareja
  cambia la marca, el otro teléfono la ve al volver a abrir la app (la foto queda en la caché de la sesión).
- Espacio gratis: 1 GB. El panel de administración muestra una estimación del uso.

## Registro de uso y bitácoras (`visits`, `errors`, `actions`, `perf`, `notiflog`)

`tracking.js` guarda un ingreso al abrir la app o al volver tras 20 min: `uid, at, day, hour, min, os, osVersion,
model, browser, installed, app (versión), newDev?` (`newDev` = primera vez de esa cuenta en ese teléfono o navegador,
por `localStorage`). Desde 1.18.0 el mismo doc es la **sesión**: `end, secs, path[]` (hasta cuándo, segundos a la vista y
pantallas en orden, máx. 40), se actualiza cada 5 min y al salir. Desde 1.12.1 todos estos registros (y `usage`) viven en
`adminlogs/nosotros/<colección>` (`logCol` / `logRef` / `newLogRef` en core.js): las reglas dejan escribir a los dos y
leer o borrar solo al uid del dueño. `stats` se quedó en `couples/` porque el Worker lo lee para el resumen del domingo.
Lo de antes se mueve con la tarjeta «🔒 Mover registros viejos» de Administración → Ingresos. Hay un aviso en Ajustes
(«Futari guarda…»); si agregas campos, actualízalo. Bitácoras (1.12.0, Administración → 📒 Bitácoras):

| Colección | Campos |
|---|---|
| `errors` | `uid, at, message, where, screen, os, browser, model, app, kind (js/promesa/guardar/escuchar/foto; desde 1.35.1 también aviso = la app no dejó hacer algo, `warn()` de core.js; consola = `console.error`; toque = «toque sin efecto» o «toque tapado»), code, stack, trail[] (últimas pantallas), taps[] (últimos 15 pasos, como `actions.steps`), online, count, lastAt?` — máx. 30 distintos por sesión; si el mismo se repite suma `count`. `write()`, `photoError()` y los listeners de `app.js` también los anotan (`logHooks.error` en core.js) |
| `actions` | id = `<día>_<uid>`: `uid, day, n{colección:{a,e,d}}` (sin lo automático), `log[{at, c, o, id, d (teléfono), v (versión), t?, f?, auto?}]`, y desde 1.35.1 `steps[{at, s (pantalla), k, a, w?}]` (Administración → Bitácoras → Pasos; hasta 500 por sesión): k = toque (el onclick o el nombre del botón, nunca lo escrito), aviso (mensaje de abajo), pregunta (la confirmación y qué contestó), hoja (título); w = hoja o ventana. `o`: a agregó, e cambió, d borró, u deshizo un borrado, x cerró sesión (`c: '_auth'`). `f[{p (ruta del campo), b (antes), a (ahora)}]` o `{p, ph: puso/quitó/cambió}` para fotos (no se copian); textos cortados a 80 caracteres, máx. 8 campos. `t` = título corto al agregar o borrar. `auto: 1` = solo cambiaron campos que la app guarda sola (`AUTO` en tracking.js: guía vista, regalos abiertos…). `c: '_couple'` = el doc de la pareja (nombres, rango de regalitos, vacaciones). Desde 1.18.0. Se detecta en `logActions` (tracking.js, llamado desde app.js): los cambios con `hasPendingWrites` son del dueño del teléfono y se comparan con el último contenido conocido (`prev`). Los borrados los anota `softDelete`; un `deleteDoc` directo no se anota. El mismo doc en el mismo minuto se junta en una fila. Fuera: `push`, `activity` y lo privado (`private/`) |
| `reports` | (1.35.2, reportar.js) `uid, at, text, where, auto, screen, os, browser, model, app, taps[] (últimos 25 pasos), img (captura adjunta, JPEG base64 ≤700 KB), shot (foto del tablero que dibuja el juego, PNG), data (estado del juego en texto)`. Los manda «🐞 Reportar un problema» (Ajustes o dentro de Pura fruta); `auto: true` = Pura fruta lo mandó sola al notar que la pantalla no coincidía con el tablero (máx. 3 por sesión). Administración → Bitácoras → Reportes (últimos 30, se borran uno por uno) |
| `perf` | `uid, at, day, os…app (como visits), online, conn (solo Android), sw, dom, t{auth, cache, server, ready} (ms desde que empezó a cargar), photos{n, avg, max, fail}` — uno por cada vez que se abre la app desde cero, a los 30 s |
| `notiflog` | id = día: `day, list[{at, by, to, type, src 'app', r, n?, ok?, gone?, d?}]` — cada aviso que manda la app (`notify` en push.js), sin el texto. `src: 'tap'` (1.18.0) = alguien tocó un aviso y entró a la app (`by` = quien lo tocó, `type`). Los programados los anota el Worker en su KV (NOTIFICACIONES.md) |

«🧹 Registros de +90 días» (Administración → Pruebas) borra `visits`, `perf`, `usage`, `stats`, `actions` y `notiflog` viejos.

## Reglas de seguridad

`firestore.rules` (el del repo tiene correos y uid de ejemplo; **las reales están solo en la consola de Firebase**):
- `couples/{couple}/{document=**}`: leer/escribir si el correo de la sesión está en la lista de la pareja.
- `private/{owner}/{document=**}`: además, solo si `request.auth.uid == owner`.
- `adminlogs/{couple}/{document=**}`: crear y actualizar la pareja; leer y borrar solo el uid del dueño (1.12.1).

Authentication (consola → Configuración → Acciones del usuario, 24 nov 2026): **registro de cuentas nuevas apagado** desde
la app (nadie puede crear una cuenta con la API pública) y protección de enumeración de correos encendida. Una cuenta nueva
se crea a mano en Authentication → Usuarios → Agregar usuario. El emulador no se ve afectado (las cuentas de prueba siguen
creándose con `accounts:signUp`).

Cualquier colección nueva bajo `couples/nosotros/` queda cubierta sin tocar reglas. Un cambio de reglas lo hace el
dueño en la consola: dale el texto, no lo publiques tú.

## Datos locales del teléfono (localStorage)

`nosotros-accent`, `nosotros-theme` (tema antes de cargar), `futari-skin` (diseño antes de cargar), `futari-xmas` (estilo navideño encendido, season.js), `futari-pin-<uid>` (huella del PIN), `futari-badges-<uid>`
(logros ya avisados), `futari-version` (última versión vista, para las novedades), `futari-resume` (pantalla para
volver rápido), `futari-last-visit-<uid>`. Firestore además usa su caché persistente (IndexedDB) para funcionar sin internet.

## Juegos: datos de Administración (1.6.0+)

En las colecciones `fruta`, `arrows` y `bus` (además del progreso `p-<uid>`, reto `d-<día>` y `duel`):
`cfg` (economía, `off` para ocultar, BETA de Flechas, `assist` en Pura fruta), `lv-<n>` (nivel editado o nivel nuevo
después del último), `day-<día> { num }` (reto programado), `msg-<n>` (mensaje sorpresa) y `stats { a{n}, w{n} }`
(intentos y ganados). En Pura fruta `p-<uid>.fl{n}` = derrotas seguidas en ese nivel (ayuda disimulada). Ver docs/FRUTA.md.

## Respaldo automático (Worker v11)

No vive en Firestore: el Worker copia cada noche la base a Cloudflare KV (`RESPALDOS`). Ver docs/NOTIFICACIONES.md.
Quedan fuera `push`, lo privado de cada uno (`private/…`) y las cartas «Solo nosotros».
