# Pendientes, servicios externos y trampas conocidas

## Pospuesto por el dueño (no lo hagas sin que lo pida)

- (Nada por ahora. Blindar los registros de administración se hizo en 1.12.1: `adminlogs/`, ver DATOS.md.)

## En curso

- **La parada (v57, 3D):** juego sorpresa todavía sin regalar. Probar en el teléfono la fluidez del 3D en los tableros
  grandes, los toques y abrir un lugar 🔒 con la cámara; luego decidir cuándo regalarlo (Administración → Pruebas).
  Ver docs/PARADA.md.
- **Flechas:** regalado. Figuras (80 niveles) y Mixto siguen en «BETA» por decisión del dueño; choques, toque y
  movimiento de las figuras arreglados en v52–v53 (confirmado en iPhone que se ve mejor). Detalle en docs/FLECHAS.md.
- **Casa de la mascota:** 1.33.0 (cuartos y Acomodar) y 1.34.0 (bañarlo y huerto) publicadas. Probar en el teléfono
  arrastrar en «Acomodar» y tallar/enjuagar/secar en el baño. Ideas por confirmar con el dueño: 💡 apagar la luz de
  noche en el Cuarto, 📸 foto de la casita a Recuerdos y misiones nuevas (bañarlo, regar, acomodar).

## Pendiente de confirmar

- **Cambio de contraseña dentro de la app:** `app.js` maneja `?mode=resetPassword&oobCode=…`. Funciona solo si en
  Firebase → Authentication → Templates → Restablecimiento de contraseña → "Personalizar URL de acción" está puesta la
  URL de la app. Confirmar con el dueño si ya lo hizo.
- Ventanas de confirmación en iPhone (eliminar canción, reiniciar votos): se rehicieron porque no respondían; falta
  que lo confirmen en el iPhone.
- Calendario de Samsung (compartir .ics), cámara y fotos pesadas en el Android de la pareja.
- Cámara propia (v31) en los dos teléfonos: permiso de cámara en la app instalada (iPhone puede volver a pedirlo),
  cambiar adelante/atrás, espejo, y que la foto salga derecha (no de lado).
- Historias (antes instantáneas, v32): acceso directo «Mandar historia» del ícono en Android (puede tardar hasta un día en aparecer en la
  app instalada); en iPhone no existen esos accesos directos.

- Avisos programados: confirmado en los dos teléfonos (recordatorios a su hora con la app cerrada y el teléfono bloqueado,
  desde el Worker v4 con prioridad alta). Worker v5 pegado en Cloudflare (resumen del domingo). **Falta pegar el Worker v16** (v15: bitácora de avisos programados, respaldos y errores en KV, `/bitacora`; v16: aviso del calendario de adviento a las 8:00 y `advent` en el respaldo) (KV `RESPALDOS` ya creado y conectado por el dueño) y activar Workers AI (binding `AI`, ver NOTIFICACIONES.md → Chef) (v6: resumen de gastos del domingo 19:30; v7: `/link` para enlaces cortos de Google Maps; v8: notas programadas del frasco; v9: `/chef` de Recetas; v10: avisos de viajes 30/7/1 días antes y textos «historia»; v11: respaldo automático cada noche a KV; v12: «Respaldar ahora»; v13: reintenta si KV dice 429 y responde el motivo del error; v14: avisos de los planes del calendario). Falta ver llegar el de las
  20:00 (racha/mascota), fechas especiales y el primer resumen del domingo.
  Ojo: un cambio en el Cron de Cloudflare puede tardar hasta 15 minutos en activarse.
- Mascota (v38): probar en los teléfonos los juegos con el dedo (Atrapa y Salta) y que se vea fluido.
- v40: que la guía «Lo nuevo» salga una sola vez en cada teléfono; aviso del resumen el domingo 19:00 (Worker v5).
- v41 Antojos: el aviso urgente 🔥 en el Samsung debe quedarse en pantalla hasta tocarlo y vibrar más (en iPhone se ve
  normal: iOS no lo permite); el diálogo «antojo urgente» al abrir la app; fotos de cumplido. «Tu menú»: barra con 4
  secciones en la pantalla más angosta, deslizar entre pestañas personalizadas y el gesto atrás de Android.
  El resumen semanal del Worker (domingo) todavía no cuenta antojos; solo la hoja de la app.
- v42 **Sorpresa Flechas** (no mencionarla en novedades ni a la pareja): escondida hasta que el dueño la regale desde
  Administración → Pruebas → 🎁 Sorpresa. Probar en el teléfono (v43, tableros de hasta 700 flechas): pellizcar para acercar/alejar,
  arrastrar sin sacar flechas por error, que tocar con el dedo atine a la flecha, fluidez con 700 flechas en el
  Samsung, que la partida siga guardada al cerrar la app, y la animación del regalo.
  v44: obstáculos (mantener presionado para girar en iPhone y Samsung, que no salga el menú del sistema), niebla,
  y un duelo en vivo real entre los dos teléfonos (la cuenta regresiva y la barrita del otro).
  v47 🧊 Cubo: confirmado en iPhone que se ve bien. v48 Figuras: probar en los teléfonos las figuras con rincones (L,
  escalera, dona) y que tocar elija la flecha de adelante; fluidez en la figura 30 (~580 flechas) y en el Samsung. Cuando se regale, se puede anotar aquí y en novedades si quieren.

- 1.x (nov 2026), confirmar en los teléfonos: Pura fruta (deslizar el dedo, fluidez, vibración); historias con chat
  (teclado del iPhone tapando la barrita); clima y tipo de cambio de Viajes; arrastrar planes en la vista de semana; las
  Novedades al actualizar; respaldo automático la primera noche después de pegar el Worker v11.
- Ayuda disimulada de Pura fruta: si funciona bien, hacer algo parecido en La parada y Flechas.

## Ideas conversadas, no hechas

- Pura fruta, segunda tanda: 🌊 marea (sube una fila cada tantos movimientos) y 📦 cajas sorpresa. Para recalibrar los
  movimientos de `fruta-engine.js` (`MOVES`): búsqueda binaria por nivel con `simulate(level, 36)` contra la tasa objetivo de
  docs/FRUTA.md (≈5 min en 4 procesos de Node).

- De la lista de mejoras (nov 2026), quedaron sin hacer: clima en el saludo, agrupar avisos
  que llegan seguidos, horas de silencio, cargar los módulos pesados solo al entrar y miniaturas en todas las listas.
  (El diario de la mascota y el tamaño de letra/botones se hicieron en v75–v76.) Falta revisar en los dos teléfonos
  reales: deslizar filas, arrastrar planes en la vista de semana y el zoom de «Más grande». Ya existían (no se rehicieron): filtros de citas por presupuesto y lugar, ingredientes al Súper, portada
  y adelanto en la playlist, instantáneas guardadas en Momentos, aciertos en «¿Qué respondería?», buscador global,
  presupuesto y gastos por viaje, preguntas que no se repiten hasta dar la vuelta.

- Mascota: más ropa y detalles en la tienda, más juegos, que el otro vea cuando la acariciaste, ropa por temporada
  (Navidad, San Valentín). Juego de a dos (récord en pareja).
- Cartas «Ábrelo cuando…» (algunas bloqueadas hasta una fecha) y cápsula del tiempo.

- Más accesos directos al mantener presionado el ícono (solo Android; `shortcuts` en `manifest.json`). Ya está
  «Mandar historia» (`./?snap`, v32). Hay maqueta (`accesos-directos-futari.html`). Widgets reales no son posibles en una app web.
- Ligar una canción a un momento. Actualizar la guía (`tour.js`) con lo nuevo (deslizar pestañas, recordatorios, urgentes).
- Panel de administración: secciones más usadas, tiempo por visita, quién agrega qué, velocidad de carga, aviso de
  errores nuevos, mensaje para la pareja.
- Otras: cartas "Ábrelo cuando…", tareas de la casa, metas de ahorro, check-in semanal, test de lenguajes del amor,
  cambiar la URL a /futari o dominio propio.

## Servicios externos (todos gratis, sin cuenta salvo TMDB)

- **Open-Meteo** (clima de Viajes: geocoding, pronóstico y archivo del año pasado) y **open.er-api.com** (tipo de cambio para gastos en otra moneda): gratis y sin clave. Se guardan un día en el teléfono.

| Servicio | Uso | Notas |
|---|---|---|
| TMDB | buscar pelis/series, pósters, dónde verlas, sugerencias | clave de solo lectura en `tmdb-config.js`; mostrar el aviso de atribución |
| OpenStreetMap tiles + Leaflet 1.9.4 (unpkg) | mapa | en modo oscuro se oscurece con un filtro CSS. CARTO pide clave: no usar |
| Nominatim | buscar lugares (al tocar 🔎) y nombre de un punto | priorizar el país con `countrycodes` (según la moneda); **no permite buscar letra por letra**: solo al tocar 🔎 / Enter |
| Photon (komoot) | buscar lugares mientras escriben (OpenStreetMap, tolera errores) | `bbox` de Costa Rica y cerca de la última posición conocida; sin clave |
| Overpass API | «Estoy aquí»: restaurantes, cafés, bares… a ~250 m | un pedido por toque; sin clave |
| Worker `/link` | abre enlaces cortos de Google Maps (`maps.app.goo.gl`) y devuelve a dónde llevan | solo dominios de Google Maps/Waze y con sesión de la pareja (Worker v7) |
| iTunes Search API | portada y adelanto de 30 s de canciones | CORS abierto; artwork `100x100bb` → `600x600bb` |
| noembed.com | (antes) datos de un enlace de canción | ya casi no se usa |
| Google Fonts | Sora (texto) y Pacifico (logo "Futari") | |
| Cloudflare Workers | entregar las notificaciones (`notificaciones/worker.js`) | cuenta gratis del dueño; ver docs/NOTIFICACIONES.md |
| Airbnb, Booking, Google Flights, etc. | enlaces con la búsqueda armada (`booking.js`); el hospedaje se llena pegando el correo o el enlace (`stay-parse.js`, solo patrones de texto en español e inglés) | no hay API, y sus páginas no se pueden leer desde el teléfono (CORS y bloqueo de robots) |

## Trampas conocidas (aprendidas a la mala)

- Un documento de Firestore **no puede tener un campo llamado `id`**: `app.js` arma `{ id: doc.id, ...datos }` y el campo
  pisa el nombre del documento (le pasó al duelo de Flechas).

**iPhone (app instalada, barra translúcida):**
- Si la página es más corta que la pantalla, iOS calcula mal el alto y sube la barra de pestañas dejando una
  franja abajo. Por eso `html`/`body` tienen `min-height` de 100% + `env(safe-area-inset-top)`. No lo quites.
- Estirar el fondo fijo (`#bgfx`) más allá del borde lo hizo verse como un cuadro: déjalo en `inset: 0`.
- Los toques en ventanas superpuestas fallaban escuchando el clic en el fondo: cada botón del diálogo tiene su propio `onclick`.

**Android (Samsung):**
- El selector de fotos nuevo no ofrece cámara → `core.js` pregunta cámara/galería (no pongas `capture` a mano).
- La cámara del teléfono tardaba en disparar y guardaba las selfies en espejo → Futari usa su cámara propia (v31).
- Fotos de 50–200 MP: decodificar reducidas con `createImageBitmap(file, { resizeWidth })`. HEIF no se puede abrir.
- Samsung cierra apps en segundo plano: al volver en <30 min se salta la animación y vuelve a la misma pantalla.
- La conexión de Firestore queda dormida al volver: se hace `disableNetwork` + `enableNetwork`.
- Samsung Internet vs Chrome: probar/recomendar Chrome (el panel de admin avisa).

**Código:**
- Todas las funciones expuestas comparten `window`: dos módulos con `delPlan` se pisaron. Usa nombres únicos.
- Repintar toda una pantalla borra lo que se está escribiendo si el input no tiene `id`, o si se repinta el contenedor
  del formulario: separa encabezado y cuerpo.
- Algo recién creado puede no estar en `S.data` hasta que llegue el snapshot (usa un "pendiente" como `pendingSel`).
- Semanas: usar `Math.floor` al calcular desplazamientos (con `Math.round` jueves a domingo caían en la semana siguiente).
- Montos: "20.000" es veinte mil en Costa Rica (`parseAmount`).
- Al editar desde PowerShell, plantillas JS con `${…}` y textos con tildes se rompen fácil: preferir la herramienta de
  edición de archivos y verificar que no queden `` `{ `` sueltos ni archivos con BOM.
