# Arquitectura

Una sola página (`index.html`) con todas las pantallas como `<section class="screen">`. Solo una tiene la clase
`active`. Cada módulo JS se encarga de una sección: pinta su HTML, escucha sus colecciones de Firestore y
expone las funciones que usan sus botones.

```
index.html      cascarón: pantallas de carga / login / config, <main> con las <section>, barra de pestañas,
                hoja de abajo (#sheet), visor de fotos (#viewer), toast, y el sprite de íconos SVG (<symbol id="i-...">)
styles.css      todo el diseño ("Aurora": fondo oscuro con luces de color, tarjetas de vidrio). Tema claro con body[data-theme="light"]; diseño «Scrapbook» con body[data-skin="album-scrap"] (al final; toda la app, claro y oscuro)
core.js         núcleo: Firebase, estado S, render, navegación, hojas, diálogos, fotos, fechas, gestos
app.js          arranque: sesión, listeners de Firestore, puntitos de la barra, versión/novedades, cambio de contraseña
sw.js           service worker (caché para funcionar sin internet)
version.json    versión publicada + notas de novedades (ver PUBLICAR.md)
manifest.json   PWA (nombre, íconos, colores)
```

## Módulos

| Archivo | Sección / función |
|---|---|
| `home.js` | Inicio: contador de días, tarjeta urgente, tarjeta **Hoy** (resumen de pendientes), ánimo, reto semanal, próximas fechas, rachas, "Pensando en ti". Desde 1.46.0, por zonas: franja de historias (`snapsStrip` de snaps.js) · avisos del momento (`ZONE_ALERT`) · contador con la mascota (`heroCard` + `petMini` de pet.js) · accesos rápidos · **Para hoy** (`hubCard`: lo de Hoy + lo de cada día, `ZONE_DAILY`. Desde 1.79.0 **una cosa a la vez**: lo primero que falta de `HUB_AUTO` sale abierto con su tarjeta de siempre y al hacerlo pasa a lo siguiente (`syncHub`); lo hecho se junta en «✅ N listas». `window.hubOpen(id)` abre una desde avisos y `hubPending()` lo primero que falta, `?open=hoy`) · carrusel «Más para ustedes» (`ZONE_CAROUSEL`). Ajustes → Tu Inicio sigue prendiendo y ordenando dentro de cada zona. Ojo: `.hc` es `display: contents` |
| `pregunta.js` (+ `preguntas-data.js`) | **Pregunta del día** (1.42.0): cuál sale (`pickQuestion`: la de hace un año, una de las que se escriben ustedes en `myqs`, o una del banco sin responder), responder y editar 10 min, «Otra pregunta», reacciones, comentarios, «Anteriores» con buscar y favoritas, racha. Banco: `QUESTIONS` (data.js) + `MORE_QUESTIONS`, menos las quitadas y más las agregadas en `myqs/_cfg` (`allQuestions()`) |
| `admin-pregunta.js` | Administración → 💬 Pregunta (1.43.0, solo el dueño): la de hoy y de dónde salió, cambiarla, elegirla a mano o reiniciar el día; números; banco (buscar, quitar, agregar) |
| `decide.js` (+ `data.js`) | ¿Qué hacemos?: listas con modos al azar / por turnos / match, y ruleta de ideas de citas |
| `moments.js`, `daily.js` | Momentos (línea de tiempo con fotos, galería) y Foto del día (la de la pareja se revela al subir la tuya) |
| `toque.js` | 💓 Toque (1.23.0): «Pensando en ti» con tipos (`TOQUES`: corazón, latido, abrazo, beso, te extraño), vibración y animación propias, «🔥 al mismo tiempo» si los dos mandan uno en menos de un minuto; lo que llega con la app abierta. La vibración del aviso en Android sale de la etiqueta `toque-<tipo>` en `sw.js` |
| `lejos.js` | 🛫 Modo lejos (1.23.0): tarjeta `lejos` de Inicio con cuenta regresiva, hora de cada uno, buenos días/noches y la foto del día de los dos; se activa desde esa tarjeta y se apaga sola |
| `sorpresa.js` | ⚡ Momento sorpresa (1.19.0): hora al azar del día (`surpriseMin` en core.js, igual en el Worker v17), 10 minutos para subir una foto; tarjeta de Inicio (sale a su hora), avisos y álbum abajo de «Foto del día». `?emu&sorpHora=HH:MM` pone la hora en el emulador |
| `racha.js` | 🔥 Hitos de la racha (3, 7, 14, 30… días): monedas para la mascota una vez (`liga/racha`, transacción), celebración una vez por persona (`prefs.hitoSeen`) y hoja «Su racha» (`openRacha`, al tocar la racha en «Hoy») |
| `tree.js` | 🌳 Árbol de recuerdos (`s-tree`, botón en Momentos): SVG que crece con los meses juntos y los momentos (hoja / flor si tiene foto); no guarda nada |
| `diary.js` | 📖 Diario de los dos (`s-diary`): una línea por día de cada uno, la del otro se ve al escribir la tuya; avisos desde las 19:00 |
| `liga.js` | 🏆 Liga del mes (`s-liga` y tarjeta de Inicio): puntos calculados de los retos del día (Flechas, Pura fruta), momento sorpresa y diario; al empezar el mes cierra el anterior y le da un cupón al ganador |
| `mejengas.js` | ⚽ Mejengas (`s-mejengas`, 1.20.0): partidos del que juega (`cfg.player`, por defecto el dueño) con marcador en vivo (cronómetro, +1, gol del jugador, momentos, deshacer, pitazo final) que se ve en los dos teléfonos; animaciones a pantalla completa (`fx`) cuando llega un evento nuevo; agendar crea un plan en `events` (`mejenga: id`); resumen con calificación, jugada, foto (+ Momentos) y cancha → Gastos (`quickSpend`); estadísticas y logros; canchas en el mapa |
| `photo-save.js` | Guardar fotos en el teléfono: botón «Guardar» del visor y «Bajar fotos» de la Galería (.zip hecho a mano, sin librerías) |
| `love.js` | Detalles: frasco de notas y cupones canjeables |
| `season.js` | Estilo navideño (1.14.0): del 15 de noviembre al 6 de enero pone `body.xmas` (acento rojo y dorado que pisa el elegido, fondo con verde, nieve en un canvas `#snowfx`, guirnalda y gorrito en Inicio, saludo de Navidad y Año Nuevo). Cada uno lo apaga en Ajustes → Apariencia (`prefs.season === false`). Copia en localStorage `futari-xmas` para que el script del inicio de `index.html` lo pinte sin parpadeo. Con `?emu&advHoy=AAAA-MM-DD` se simula otro día |
| `vacations.js` | Vacaciones del trabajo (`s-vac`): saldo, acreditación, solicitudes con estado (se guardan en `vacations` con `work: true` y salen en el calendario), historial, feriados de Costa Rica y puentes. Solo el dueño la ve hasta compartirla en Administración (`features.vac`). Ver docs/VACACIONES.md |
| `plata.js` (+ `plata.css`, `plata-intro.js`) | 💼 Mi plata (`s-plata`, 1.63.0; look «fintech oscuro» y configuración guiada `plata-intro.js` desde 1.64.0): mini-app de finanzas personales **aparte de todo Futari**, con estilos propios (todo con `#s-plata` y prefijo `.mp-`, sin las clases ni hojas de Futari), pantalla fija a pantalla completa con su propia barra y hoja, datos en `private/<uid>/plata` (`PRIVATE`). Solo el dueño hasta dársela a la pareja (`features.plata`). Ver docs/MIPLATA.md |
| `empleo.js` (+ `empleo.css`) | 🧭 Postulaciones (`s-empleo`, 1.71.0): mini-app de búsqueda de trabajo, aparte como Mi plata, con look propio «tablero de trabajo» (`#s-empleo`, prefijo `.ep-`), campana propia (Agenda), plantillas de correo, CV en archivo (`empleocv`), preguntas, ofertas, estadísticas, CSV e IA para leer ofertas (Worker `/oferta`). Datos en `private/<uid>/empleo`. Solo el dueño hasta dársela a la pareja (`features.empleo`). Ver docs/POSTULACIONES.md |
| `advent-gifts.js` | Regalitos del adviento: pestaña «🎁 Regalitos» (lista privada en `private/<uid>/regalitos`, rango, ideas, compras), pista/reacción/foto/favorito en la casilla y sus avisos. Ver docs/ADVIENTO.md |
| `advent.js` | Calendario de adviento (`s-advent`, 15 nov – 31 dic): casillas del 1 al 24 de diciembre, llenarle casillas a la pareja, tarjeta de Inicio. Ver docs/ADVIENTO.md |
| `snaps.js` | **Historias** (antes «instantáneas»; el código sigue diciendo `snaps`): fotos de 24 h con texto, reacciones, **chat** (`chat[]` en el doc), respuesta con foto y «Guardar en Momentos» (la conversación queda en la nota); tarjeta de Inicio y pestaña en Momentos |
| `icons.js` | Iconos propios estilo «App» (1.26.1; en 1.26.0 fueron «peluche»): `PICONS` (24×24; partes m/l/r = forma principal, a = acento, d = solo trazo) se meten como `<symbol id="p-…">` de línea (`currentColor`; los rellenos salen de `--pi-fill` / `--pi-acc`). Cada sección tiene su color (`COLOR`, `picolor()`): `pbadge(nombre)` da el cuadrito de color con el dibujo blanco (Más, editor del menú) y `picon(nombre)` el icono suelto (barra: gris y de su color al estar activo; `.pi.sm` dentro de un texto). Los dos los exporta core.js. Los iconos chicos de interfaz siguen con `icon()` (línea). Desde 1.26.2 un **decorador** (MutationObserver en icons.js; desde 1.26.3 en todo el texto que se pinta, también a media frase) cambia cada emoji de la tabla `EMOJI_ICON` por su icono (clase `.pi.em`, del tamaño de la letra; en filas de avisos y misiones, cuadrito de color) y pasa los iconos de línea de los títulos al nuevo. `LEAD_ONLY` (corazones, globo) solo al principio de un título. `SKIP` excluye lo que escriben ellos (notas, chat, respuestas, diario, recados, casillas) y donde el emoji es lo que eligieron (ánimos, Toque, reacciones, despensa, álbum); `data-pi="no"` lo evita en cualquier elemento. Para agregar uno: entrada en `PICONS`, su color en `COLOR` y, si viene de un emoji, en `EMOJI_ICON` |
| `admin-pet.js` | Administración → 🐾 Mascota (1.25.0, solo el dueño): estado actual y ajustes en `pet.cfg` (ritmo de las necesidades o pausa, dormir de noche, aviso de hambre, monedas por día/misión/juegos, duración de paseos, días extra de crecimiento) y acciones (llenar, monedas, despensa, terminar paseo, regalar cualquier cosa, cambiar de animal) |
| `pet.js`, `pet-art.js`, `pet-data.js`, `pet-games.js` | Mascota (renovada en 1.24.0): huevo que nace a los 3 días en que los dos hacen algo y crece por etapas (3, 7, 15, 30, 60 días). Se cuida a mano: necesidades comida/cariño/diversión que bajan con las horas (`need()`), despensa con favorita semanal, acariciar pasando el dedo en `s-pet`, 💌 recados, 🎒 paseos con premio decidido al salir (monedas, postal, sticker, comida o algo raro), ⭐ misiones del día y 🎂 cumplemes. Pantalla `s-pet`: Casita (ropa y muebles; desde 1.33.0 la casa tiene cuartos —Sala, y Baño, Cuarto y Jardín que se compran (`HOUSE` en pet-art.js, `sceneSVG({ room, roomWear, deco })`)— y «✋ Acomodar» (`petArrange`): las cosas de cuadro/techo/rincón/esquina/juguete se mueven con el dedo dentro de los límites de `MOVE`, se voltean y hay hasta 16 por cuarto (`place`; 12 hasta 1.36); 1.37.0: el cuarto se dibuja **en perspectiva** (pet-art.js: la pared del fondo de siempre achicada con `wallG`/`K3`, `floor3D` con el piso y sus dibujos que se juntan en el punto de fuga, `sideWalls` con techo y paredes de los lados, luz de la ventana, sombras; el Jardín, cielo y cerca al fondo con caminito de piedras). Cuadros y techo van dentro de la pared (al arrastrarlos el dedo se divide entre `WALL_K`); lo del piso se puede llevar al fondo y se achica (`decoTransform`), sin salirse del piso (`clampDeco`). Las coordenadas de lo acomodado no cambiaron; 1.38.0: la cama, la cama grande y el plato también se mueven en «Acomodar» (`pet.fix`, `FIXED`), y la mascota **camina** (pet.js `walkTick`/`walkTo`: a la cama si duerme, al plato si tiene hambre o come, si no pasea; transición de CSS en `.pa-walk` y los muebles se reordenan por `data-b`, que es dónde tocan el piso; `petZones`/`clampPet`/`petPlace` en pet-art.js); 1.39.0: **ampliaciones** (`pet.big.<cuarto>` 1–4, `BIG_PRICE` en pet.js, `BIG_EXT` en pet-art.js): el cuarto crece `EX` hacia cada lado (pared repetida con `tile`, piso, techo y lados más anchos), se ve un pedazo de 200 de ancho (`viewBox` desde `cam`) que se desliza con el dedo fuera de la mascota (`bindPetting`, `camDrag`) y sigue a la mascota al caminar (`camTo`); caben 16 + 4 por nivel (`roomMax`); de noche, si tienen Cuarto, ahí duerme; 1.34.0: con Baño hay una cuarta necesidad, limpieza (baja 2,5/h, más con paseos y juegos; sucio = manchitas y moscas en `sceneSVG({ dirty })`) y se baña en `petBath` (tallar, enjuagar y secar con el dedo sobre un canvas encima de la escena); el Jardín tiene huerto de 3 parcelas (`gardenPlots`, `SEEDS` en pet-data.js, `plotSVG`): se riega una vez al día, un día sin agua la marchita y dos la secan; la cosecha va a la despensa), Tienda (comida, ropa, casa), Juegos, Recuerdos (postales, álbum, recados) y Diario. `pet-games.js`: 8 juegos cortos (Atrapa la comida, Memoria, Salta obstáculos, Toca a tiempo y, desde 1.32.0, Globos, ¿Dónde está? (vasos), Repite conmigo (secuencia con sonido de Web Audio) y Torre de pastel); para agregar uno basta con sumarlo a `GAMES` y a `RUN` (récord en `pet.best.<id>.<uid>`, monedas con el tope diario de `gameCap`). `pet-art.js` dibuja en SVG (estilo peluche, 10 animales, 7 ánimos, 123 cosas desde 1.24.1 (ropa en `CLOTH`/`BACK`/`FRONT`, muebles en `ROOM`, que recibe la especie para «Su retrato»), casita con ventana y clima de Open-Meteo); `pet-data.js` tiene comidas, paseos, stickers y misiones; `petAlerts()` va a la campana |
| `cravings.js` | Antojos (`s-cravings`): pedir (😌 normal / 🔥 urgente con aviso llamativo y diálogo al abrir la app), «Algún día» → calendario, Cumplidos (foto, ❤️ gracias, Momentos) y Ruleta con favoritos; tarjeta de urgentes y filas en Hoy |
| `arrows.js` | Flechas (`s-arrows`): rompecabezas de sacar flechas: líneas con curvas que avanzan como serpiente; generador con solución garantizada (orden de salida, ver comentario) y semilla por nivel/día; 90 niveles en una escalera (`levelSpec`: 1–5 de ~30 flechas, desde el 6 de 300 a ~700, jefe 👑 cada 10, obstáculos que se estrenan por nivel según `MOD_FROM` y luego salen en ~1 de cada 3-4, máximo 2 + piedras), 🧊 figuras 3D de cubitos (`generateShape` + `SHAPES`: cubo, caja, cajón, torre, L, escalera, cruz, dona y al azar; cada cara de cubito al aire es un panel de N×N; el camino de una flecha sigue derecho por paneles planos hasta una arista (sale) o un rincón (pared: nunca sale por ahí); los cuerpos doblan aristas y rincones; tres modos: 📄 Plano (escalera de 90, solo plana: `CUBES_IN_LADDER` vacío), 🧊 Figuras BETA (`cubeSpec`, 30 niveles según `FIG_PLAN`) y 🔀 Mixto BETA (`mixSpec`, 30 niveles, uno de cada 3 es figura); dibujo con una SVG por panel en `matrix3d`, se gira arrastrando, el toque se calcula con geometría (`cubePick`: proyecta las casillas igual que el CSS y elige la del panel más cercano); botón 👁️ para ver a través), modo infinito después del 90 y reto del día (crece en la semana); tablero SVG con zoom de dos dedos; 3 vidas que se recuperan cada 50 flechas o con 15 🪙. Obstáculos (`MODS_INFO`, aparecen por nivel difícil y por día de la semana): piedras, hielo, candados/llaves, numeradas, bombas, encadenadas, giratorias (mantener para girar), portales y niebla; todos se reparten con el orden de solución, así que siempre hay salida. Modos: 💀 experto, ⏱️ contrarreloj y ⚔️ duelo en vivo (doc `arrows/duel`). El dueño tiene una «🧪 Zona de pruebas» en la pantalla (`testSpec`, `playArrows('t:<obstáculo|all|xp|tt|duel>')`): tableros chicos que no guardan nada ni mandan avisos; el duelo de prueba es contra un rival simulado. **Ojo:** un doc no puede tener un campo `id` (lo pisa `S.data`). Es una **sorpresa**: `gates` (core.js) lo esconde a la pareja hasta que el dueño lo regala desde Administración → Pruebas (`features.arrows` en el doc de la pareja); entonces le sale envuelto (Inicio, Más, juegos de la mascota) hasta que lo abre |
| `arrows.js` (detalle) | Ver docs/FLECHAS.md |
| `bus.js` | La parada (`s-bus`): ver docs/PARADA.md |
| `gifts.js` | Juegos sorpresa: quién los ve (`isOwner`, `gates`), regalo envuelto en Inicio/Más/mascota y tarjeta de Administración para cada juego de `GIFTS` |
| `menu.js` | Tu menú: secciones en la barra de abajo (1 a 4), orden y ocultas de Más (`prefs.menu`), grupos de Más (`MORE_GROUPS`) y palabras para buscar cada sección (`WORDS`, `sectionMatches`), editor de Ajustes (los puntitos por sección vienen de `alerts.js`) |
| `alerts.js` | **Avisos**: lista única `alertItems()` de lo que espera a cada uno (`{ key, sec, e, text, short, n, run }`). De ahí salen la campana 🔔 de Inicio (hoja «Avisos»), los puntitos de la barra/Inicio/Más (`updateBadges` en app.js), los mosaicos de Más (suben al principio y dicen qué es) y las filas de avisos de la tarjeta «Hoy». Desde 1.47.0 también los comentarios y reacciones nuevas de la pareja en la pregunta del día y ¿Qué respondería? (`talk-q`/`talk-g`; lo visto queda en el teléfono, `futari-talk-seen`, al abrir esa fila de «Para hoy»; `window.updateBadges` repinta los puntitos) |
| `guess.js` (+ `guess-data.js`) | «¿Qué respondería tu pareja?»: pregunta diaria con opciones, tarjeta en Inicio, historial de aciertos. Desde 1.44.0 igual que la pregunta del día: cuál sale (`pickGuess`: hace un año, de ustedes en `myqs` con `kind: 'g'`, o del banco `GUESS_BANK` = `GUESS_QS` + `MORE_GUESS` sin repetir), «Otra pregunta», cambiar la respuesta 10 min mientras el otro no responde, reacciones, comentarios, buscar y favoritas, racha. `MORE_GUESS` solo crece al final (los días viejos guardan el índice) |
| `admin-guess.js` | Administración → 💬 Pregunta → 🔮 ¿Qué respondería? (1.44.0): la de hoy (sin mostrar qué eligió cada uno), cambiarla, a mano o reiniciar; números; banco con quitar y agregar en `myqs/_gcfg` |
| `week.js` | Resumen de la semana (lunes a domingo): tarjeta en Inicio domingo y lunes, hoja con números, comparación y mosaico de fotos |
| `tour.js` | Guía de bienvenida. `TOUR_VERSION`: si alguien ya vio una versión anterior le sale una vez «Lo nuevo» (`NEW_STEPS`). Al agregar algo grande, súmalo a los pasos y sube la versión |
| `push.js` (+ `push-config.js`) | Notificaciones: activar en el teléfono, `notify()` a la pareja, preferencias y `?open=` al tocar un aviso (docs/NOTIFICACIONES.md) |
| `uso.js` | **Se acomoda solo** (1.41.0): cada teléfono anota qué secciones abre su dueño y en qué franja del día (`futari-uso-<uid>` en localStorage, no se sube; lo viejo pesa la mitad cada 14 días). `byUse()` ordena Más (`prefs.auto.more`) y los accesos rápidos «⚡ Lo que más usas» de Inicio (tarjeta `quick` de `home.js`, apagada por defecto; `prefs.auto.hora` = según la hora). Se entera de cada pantalla por `screenHooks` de `core.js` |
| `aprende.js` | **Lo que Futari aprende** (1.45.0): horarios de cada uno (en el teléfono; con «Avisos a mi hora» sube `profiles.learn = {am, pm, diary}` para el Worker v23), tarjeta «✨ Para ustedes» de Inicio (`tipsCard`: restaurantes, recetas, pelis y «hace N días que no salen»), y la pantalla Ajustes → 🧠 Lo que Futari sabe (`aprendeHTML`). Inicio por toques vive en `home.js` (`byTaps`, `prefs.auto.home`) y las preguntas a su gusto en `pregunta.js` (`typeScores`, `myqs/_cfg.learn`; tipos en `preguntas-data.js` `Q_GROUPS`) |
| `settings.js` | Pantalla **Más** (mosaico de secciones) y **Ajustes** por apartados (1.41.0): la lista `SECS()` (Ustedes, Tu estilo, Tu Inicio, Tu menú, Notificaciones, PIN, Respaldo, Ideas de la ruleta, Privacidad, Ayuda) y cada uno abre su pantalla (`setSec`); `openSettings('menu')` abre directo un apartado. Un apartado nuevo se agrega a `SECS()` con su resumen de una línea |
| `lists.js` | Bucket list, súper y la función `backBar()` (barra superior con botón Volver) |
| `money.js` | Gastos: anotar rápido, salida en curso, presupuesto semanal, alcancías, aviso del banco y balance (ver docs/GASTOS.md) |
| `car.js` | 🚗 Carro (`s-car`, 1.55.0): ficha, tanqueadas, préstamo, vencimientos y (1.56.0) mantenimiento, servicios del taller y citas (planes de `events` con `car`); sus pagos son gastos de `expenses` (`car: {...}`), sus fechas salen en el calendario (`carItemsFor`) y en los avisos del dueño (`carAlerts`). Ver docs/CARRO.md |
| `car-report.js` | 📊 Reportes del carro (1.57.0): vista a pantalla completa con costo real mes a mes, en qué se va, rendimiento km/L, ₡/km, tanqueadas del año y préstamo; usa las barras de `money-charts.js`. Ver docs/CARRO.md |
| `places.js` | Restaurantes (ubicación, cerca de mí, Google Maps/Waze, calificaciones, visitas) |
| `trips.js`, `booking.js`, `trips-extra.js`, `trips-dreams.js` | Viajes: lista con «Sus viajes» y «Por conocer» (`trips-dreams.js`: destinos soñados con votos, filtros, ruleta y pines en el mapa). Cada viaje: Plan (con clima de Open-Meteo), Ideas, Antes de salir, Estadía y Vuelos (`booking.js`; varias estadías con sus fechas, noches sin hospedaje, y «Reservamos esta» crea el gasto y la reserva; `stay-parse.js` lee el correo de confirmación o el enlace de Airbnb que se pega o se comparte a Futari en Android), Reservas, Maleta (sugerencias por clima), Dinero (alcancía del viaje, gastos en otra moneda) y Diario con resumen → Momentos (`trips-extra.js`). Desde 1.62.0: `openTrip(id, día?)` abre el Plan en ese día (de viaje, en hoy; si ya terminó, el Diario); el Plan junta las actividades con lo de 🎫 Reservas de ese día (`bookingsOn`, sin copiarlo) y el clima por día (`wxDay`); actividades editables (`editPlan`) con `place`; maleta por persona (`who`, filtro `packF`); borrar el viaje con `softDelete` (fotos del diario incluidas). Conexiones: Anotar rápido suma al viaje en curso (`tripNow` en money.js) y fila de gasto del viaje en «Hoy» (`moneyTodayRows`); el día del viaje en el calendario y en «Hoy» abre el Plan de ese día (`itemsFor` trae `trip` y `sub`); viajes con `geo` en Nuestro mapa (cuentan sus países); buscador con ideas, reservas y diario |
| `calendar.js` | Calendario compartido: vista Mes/Semana (arrastrar planes a otro día), planes que se repiten, **vacaciones y días libres** (rango de fechas, color, «días que coinciden», cuenta regresiva en Hoy; las de la pareja en modo lectura) y exportar al calendario del teléfono (.ics / Google) |
| `location.js` | Buscador de lugares de toda la app (`placeField`): lo guardado primero, Photon al escribir, Nominatim al buscar, enlaces de Google Maps/Waze (`placeFromLink`), «Estoy aquí» (Overpass), pin arrastrable (`pickPoint`) y lugares compartidos a Futari (`shareShortcut`, `share_target` del manifest, Android) |
| `shows.js` | Pelis y series con TMDB (póster, dónde verla, tráiler, duración, sugerencias); buscar/ordenar/filtrar por plataforma, 🔥 ganas de verla, nota a ciegas y comentario, editar las manuales. Exporta `avgRating` (lo usa summary.js) |
| `shows-finder.js` | «¿Qué vemos?»: buscador por tipo, estilos (géneros), plataformas de su país y extras, usando sus calificaciones (4-5 ★ suben, 1-2 ★ bajan); 20 por tanda con «Cargar más». Prefs por persona en `prefs.watch` |
| `music.js` | Playlist: búsqueda en iTunes (portada + adelanto), nuestra canción, dedicatorias, botones a Spotify/YT Music/Apple |
| `reminders.js` | Recordatorios (normales en Hoy desde su fecha; urgentes arriba en Inicio) y alarma vía .ics |
| `recipes.js` (+ `recipes-data.js`) | Recetario (46 incluidas + propias), favoritas, menú semanal → súper, modo cocina, «Pregúntale al chef» (IA en el Worker) y **«Las que hicimos»** (colección `cooked`, con foto; la foto pasa a ser la imagen de la receta) |
| `map.js`, `location.js` | Mapa (Leaflet + OpenStreetMap) con pines, fotos con ubicación y restaurantes; `location.js` = campo de ubicación reutilizable, lectura de GPS de la foto (EXIF), distancias |
| `games.js` (+ `games-data.js`) | Juego de retos en un teléfono (verdad o reto, etc.) |
| `quiz.js`, `us.js`, `summary.js`, `badges.js` | Quiz de pareja, gustos + ideas de regalo privadas, resumen del año, logros |
| `search.js`, `tour.js` | Buscador global y guía de bienvenida |
| `lock.js` | PIN opcional por teléfono (hash SHA-256 en localStorage) |
| `tracking.js`, `admin.js`, `testing.js`, `reportar.js` | Registro de ingresos, errores, tiempo por sección y bitácoras (acciones, avisos, rendimiento; ver DATOS.md); Administración (solo `TESTERS`) con pestañas Ingresos, Estadísticas (uso, 🧩 uso de cada función y ✍️ lo que hacen por tipo desde 1.49.0 —tiempo por pantalla de `usage` y contadores `n` de `actions`, `funcHTML`—, notificaciones, quién hace más), 📒 Bitácoras (Acciones, Pasos, Sesiones, Errores, Reportes, Avisos, Respaldos, Rendimiento) y Pruebas. **Reportar un problema (1.35.2, `reportar.js`):** `openReport({ where, shot, data })` abre la ventana (texto + captura de la galería) y `saveReport()` la guarda en `adminlogs/…/reports` con los últimos pasos; un juego puede pasar una foto de su tablero (`boardShot()` de fruta.js). **Bitácoras para encontrar errores (1.35.1):** cada toque, mensaje (`toast`), pregunta (`ask`) y hoja (`openSheet`) queda como «paso» (`logHooks.trail`); los últimos 15 van con cada error. Se anotan solos: errores de código y promesas, `console.error`, botones que no hicieron nada en 0,9 s («toque sin efecto») y toques que agarró algo encima de un botón («toque tapado»). Para lo que la app no deja hacer, usa `warn(mensaje, dónde)` de core.js (sale como «Aviso» en Errores); úsalo en los `return` silenciosos de funciones nuevas (mascota de pruebas con todo desbloqueado y sin guardar nada, avisos, herramientas, zona de pruebas) |

| `fruta.js`, `fruta-engine.js` | Juego **Pura fruta** (combinar 3, `s-fruta`): ver docs/FRUTA.md |
| `admin-juegos.js` | Administración → 🎮 Juegos (solo el dueño) para Pura fruta, Flechas y La parada: panel, editor de niveles (también niveles nuevos después del último), probar 200 veces, estadísticas, reto programado, mensajes sorpresa, economía y ayuda disimulada. También aplica «ocultar juego» (`gates`) para los dos |

## El núcleo (`core.js`)

**Estado:** `S = { me, settings, data: {colección: [docs]}, priv: {gifts: [...]}}`. `app.js` mantiene `S.data` al día con
un `onSnapshot` por cada nombre en `COLLECTIONS`. Cada doc trae su `id`.

**Repintar cuando cambian los datos:**
```js
on('songs places', render);          // se llama al cambiar esas colecciones ('*' = cualquiera)
onShow('s-music', render);           // se llama al entrar a la pantalla
```
Patrón habitual para no pintar pantallas ocultas:
`on('songs', () => { if ($('s-music').classList.contains('active')) render(); });`

**Pintar sin perder lo que el usuario escribe:** `paint(idOElemento, html)` conserva valores y foco de los inputs
con `id`. Si una pantalla tiene un formulario y una lista que se actualiza, separa encabezado y cuerpo en dos
contenedores (ver `decide.js`: `decideHead` / `decideBody`). `data-fresh` en un input = no conservar su valor.

**Botones:** el HTML usa `onclick="miFuncion('id')"`; al final del módulo `expose({ miFuncion })` las pone en `window`.
Ojo con nombres repetidos entre módulos (todas viven en `window`). Para textos dentro de atributos usa `esc()`; para
pasar textos libres a un `onclick` mejor pasa un índice o un id (un apóstrofo rompe el JS).

**Escribir en Firestore:** `write(promesa)` muestra un toast si falla y no espera al servidor (funciona sin internet).
Referencias: `ref('col', id)`, `newRef('col')`, `col('col')`, `privRef/privCol` (privado por usuario), `coupleRef` (doc de la pareja).

**Interfaz:**
- `openSheet(html)` / `closeSheet()`: hoja que sube desde abajo (formularios). Se cierra arrastrándola hacia abajo.
- `ask(mensaje, {ok, cancel, danger})` → `Promise<boolean>`: confirmación propia. Si el texto empieza con
  "¿Borrar…", "¿Quitar…" o "¿Cerrar sesión…" el botón sale en rojo automáticamente. **No usar `confirm()`/`alert()`.**
- `toast(texto)`, `celebrate('confetti' | 'hearts')`, `animatePick(items, mostrar, fin)` (sorteo animado).
- `icon('nombre')` → `<svg><use href="#i-nombre">`. Los íconos están en el sprite de `index.html`.
- `backBar(título, pantallaDestino, botonesExtra)` (en `lists.js`) para subpantallas: incluye el botón con
  `aria-label="Volver"`, que el botón atrás de Android usa para saber a dónde ir.

**Navegación:** `go('s-xxx')` con animación de deslizar según la dirección. La barra de abajo la arma cada uno
(Ajustes → Tu menú, `menu.js`): siempre `s-home` y `s-more`, y en medio de 1 a 4 secciones de `SECTIONS` (`core.js`;
por defecto Decidir, Momentos y Detalles). `setBar()` la dibuja (copia en localStorage `futari-bar`), `barIds()`/`inBar(id)`
dicen qué hay. Se puede deslizar el dedo entre las pestañas de la barra. La pestaña marcada de una pantalla se deduce de su
botón Volver (`tabOf`): por eso toda subpantalla usa `backBar(título, pantallaPadre)`. Una sección puesta en la barra
esconde su Volver (`.screen.in-bar`, CSS). Decidir/Momentos/Detalles usan `mainTop(id, título)`, que les pone Volver
(a Más) solo cuando no están en la barra. Si agregas una sección nueva, súmala a `SECTIONS`, a `SUB` en `renderMore`, a un grupo de `MORE_GROUPS` y a `WORDS` (`menu.js`; si no está en ningún grupo cae en «Otras»). **Más por grupos** (1.61.0): arriba el buscador `#moreQ` (filtra secciones por nombre y `WORDS`, también las de la barra y las ocultas; «Buscar en…» pasa lo escrito a la búsqueda general con `searchFor`), «🕘 Recientes» (`recentIds()` de `uso.js`, si hay 2 o más), «🔔 Con pendientes» y los grupos, que se cierran tocando el título (`futari-more-closed` en localStorage). El orden dentro de cada grupo es el de cada uno (a mano o por uso). Administración (`s-admin`) también es una sección de `SECTIONS` con `gates['s-admin'] = isTester` (testing.js):
solo los TESTERS la ven en Más y pueden ponerla en la barra. Para esconder una sección o un tipo de aviso a
alguien, registra `gates['s-xxx']` / `gates['notif:tipo']` (ver `arrows.js`): la barra, Más, el buscador y Ajustes lo respetan.

**Atrás (Android):** `syncBack()` deja una entrada en el historial mientras haya algo que cerrar o una pantalla a la
que volver; el gesto atrás la consume y `goBack()` cierra diálogo → visor → hoja, o pulsa el "Volver" de la pantalla,
o vuelve a Inicio. Si agregas otro tipo de ventana superpuesta, inclúyela en `overlayOpen()` y `goBack()`.

**Fotos:** ver docs/DATOS.md. Helpers: `compressImage(file, lado)`, `makeThumb`, `loadPhotos(contenedor)` (carga
perezosa de `<img data-photo="id">` / `<img data-thumb="id">`), `viewPhoto(img)`, `photoError(e)`.
En Android y iPhone, al tocar cualquier `<input type=file accept="image/*">` se pregunta "📷 Cámara de Futari / 📱 Cámara del
teléfono / 🖼️ Galería" (la elegida se recuerda en localStorage `futari-cam-src` y las instantáneas la usan directo con
`takePhoto`; dentro de la cámara de Futari hay un botón para pasar a la del teléfono). La de Futari es la **cámara propia** (`openCamera` en `core.js`: `getUserMedia`, dispara al instante, botón ⇋ Espejo
y 🔄 Girar; si no hay permiso ofrece la cámara del teléfono). El archivo resultante llega al `<input>` original con su
evento `change`, así que no hace falta hacer nada extra.

**Fechas:** siempre como texto `'AAAA-MM-DD'` (`todayKey()`, `dayKey(d)`, `parseDate(s)`), en hora local.

### Borrar, deslizar, cargar (v74–v75)

- **Borrar con «Deshacer»**: `softDelete(colección, id, 'el nombre', { photos, after, private })` borra al instante y
  deja la barra `undoBar` unos segundos; si la tocan, se vuelve a escribir igual. Las fotos (`photos`) se borran solo
  si no se deshace. No uses `ask('¿Borrar…?')` para cosas del día a día.
- **Deslizar filas**: `<li data-swr="fn|id" data-swl="fn|id">` → a la derecha llama `window.fn(id)` (marcar) y a la
  izquierda borra. `swipeHint()` muestra la pista hasta el primer deslizamiento.
- **Esqueleto**: `paint()` de una `.screen` pinta un esqueleto gris hasta que `dataReady()` (app.js, cuando llega la
  primera foto de todas las colecciones o a los 4 s). Juegos, mapa, ajustes y buscador no lo usan (`SKEL_SKIP`).
- **Tamaño de letra**: `prefs.textSize` n/g/xg → `--tz` y `html[data-ts]`; zoom de CSS en pantallas, hojas y
  ventanas, menos juegos y mapa (styles.css, «Tamaño de letra»).
- **Diseño «Mosaico»** (1.80.0): `prefs.skin` = `mosaico`. Bloques de color en Inicio, Más y Calendario, y listas sin tarjeta en Gastos,
  Momentos y Súper (bloque al final de `styles.css`). **Solo lo tiene el dueño** hasta dárselo a la pareja en Administración → Pruebas
  (`features.mosaico`, `canSkin()` en settings.js); si se quita, quien lo tenía vuelve a «El de siempre». Respeta el acento: los
  bloques usan `--tile` (fondo) y `--on` (letra), con `--on1/--on2/--on3` calculadas por contraste en `applyAccent` (`inkOn`). El segundo color es `--m2` (tono suave de `--g1`), no `--g2`: el amarillo con rojo parecía McDonald's.
  Dentro de un bloque se redefinen `--text`, `--muted`, `--soft`…, así que lo de adentro se adapta solo. En Momentos usa `.m-date`,
  que en los otros diseños no se ve. Cada diseño descarga su letra (`SKIN_FONTS`); uno nuevo va también en la lista de `index.html`.
- **Diseño «Scrapbook»** (1.35.0): `prefs.skin` `album-scrap` | `clasico` (el de siempre, predeterminado) →
  `body[data-skin="album-scrap"]` (`applySkin`/`putSkin` en settings.js; `futari-skin` en el teléfono para pintarlo antes de
  cargar, script de index.html; `themeColor` cambia la barra de estado). Es el bloque al final de styles.css y cambia
  **toda la app**: redefine las variables de siempre (`--bg`, `--glass`, `--text`…) en `body`, con un juego para claro y otro
  para oscuro (`:not([data-theme="light"])`), así que cada pantalla se adapta sola. Encima: kraft en `#bgfx` (el `body` va
  transparente), tarjetas `.glass`/`.tile` de papel con cartulina de color detrás (`--paper` rosa / `--paper2` menta,
  alternando), washi tape (`::before`) en las tarjetas de arriba de cada pantalla, títulos a mano (Caveat en `.label`, `h1`
  y el saludo) y Fredoka para el resto (se descargan solo con este diseño), botones/chips/pestañas/campos de papel, barra
  de abajo, hojas y ventanas. **Dos colores fijos**: `--p1` rosa y `--p2` menta (= `--g1`/`--g2` con `!important`, por encima
  del acento de Ajustes y del estilo navideño); en Ajustes, con Scrapbook no se muestran los colores de acento. Inicio tiene
  además las tarjetas un poco torcidas, el contador mitad y mitad con puntitos y la calcomanía ♥. Administración → Pruebas
  dice qué diseño tiene cada uno (`skinAdminCard`).
  Historia: pruebas solo en Inicio y solo para el dueño (1.27.0–1.30.0): «Noche suave», «Arcilla», «Álbum», «Carta de
  amor», «Sakura», «Cuaderno», «Fotos colgadas», «Fotomatón» y «Scrapbook»; la pareja eligió Scrapbook. Los valores viejos
  de `prefs.skin` cuentan como el de siempre.

## Cómo agregar una pantalla nueva (lista de pasos)

1. `index.html`: `<section class="screen" id="s-nueva" data-tab="more"></section>` (y un `<symbol id="i-...">` si necesita ícono).
2. Crear `nueva.js` con `render()` que use `paint('s-nueva', backBar('Título', 's-more', ...) + ...)`,
   `onShow('s-nueva', render)`, `on('coleccion', ...)` y `expose({...})`.
3. Importarlo en `app.js` (`import './nueva.js';`).
4. Si guarda datos nuevos: agregar la colección a `COLLECTIONS` en `core.js` (las reglas ya cubren `couples/nosotros/*`).
5. Agregarla a `SECTIONS` en `core.js` ([pantalla, ícono, nombre]) y su subtítulo a `SUB` en `renderMore` (`settings.js`):
   así sale en Más, en el buscador y se puede poner en la barra. Si tiene avisos, agrégalos con una línea `add(...)` en `alertItems()` (`alerts.js`): así salen en la campana, en «Hoy» y en su puntito.
6. Agregar el archivo a `FILES` en `sw.js`.
7. Opcional: avisos en la tarjeta Hoy (`todayCard()` en `home.js`, y sumar la colección a su `on(...)`), buscador
   (`search.js`), logros (`badges.js`), guía (`tour.js`), respaldo (lo hace solo por `COLLECTIONS`).
8. Probar con el emulador en tamaño teléfono, luego publicar (docs/PUBLICAR.md) con una nota de novedades.

## Estilos (`styles.css`)

- Variables: `--bg --panel --glass --line --text --muted --g1 --g2 --g3 --grad --on-grad --soft --field`.
  Los colores de acento están en `ACCENTS` (`data.js`, 16 opciones) y `applyAccent()` (`settings.js`) los pone como
  variables en `<body>`; "custom" arma la paleta desde un color con `accentFromColor()`. Se copian a localStorage para
  pintarlos antes de que cargue la app (script al inicio de `index.html`). **No uses colores fijos
  para cosas que deben contrastar con el acento** salvo a propósito (ej. el calendario usa `--c-plan/--c-date/--c-trip`).
- Clases base: `.glass` (tarjeta), `.stack`, `.row`, `.grid2`, `.btn` (+ `.ghost .small .danger`), `.chip`/`.chips`
  (`.scroll` = fila deslizable), `.seg` (pestañas internas), `.list` con `li`, `.check-btn`, `.del` (botón ícono
  pequeño), `.icon-btn`, `.label`, `.pill`, `.tiny .small .muted`, `.empty`, `.result-row`.
- Las casillas `input[type=checkbox]` tienen estilo propio (el check del sistema salía negro).
- Siempre respetar `env(safe-area-inset-*)` (iPhone con notch, app instalada con barra translúcida).
