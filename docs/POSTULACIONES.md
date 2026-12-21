# 🧭 Postulaciones (búsqueda de trabajo)

Pantalla `s-empleo` (`empleo.js` + `empleo.css`, desde 1.71.0), en Más → Día a día → Postulaciones. Es una **mini-app
aparte** dentro de Futari, como Mi plata, para que el dueño lleve el control de a dónde mandó su CV y cómo va cada proceso.

## Lo que pidió el dueño (diciembre 2026)

- «Llevar el control de mi CV, a dónde he mandado y cómo va el proceso», como la app de Billetera (Mi plata).
- Plantillas de correo; varios recordatorios (por ejemplo, si pasa mucho tiempo entre postulaciones) que **también queden
  en la app**, no solo en la notificación («por si las elimino sin ver»); su **propia campana**.
- **Diseño distinto** a Futari y a Mi plata: eligió la opción 1, «tablero de trabajo».
- Nombre «Postulaciones». El **CV se guarda como archivo**. Pidió todo de una vez: base, avisos, ícono y extras.

## Quién la ve y privacidad

- `gates['s-empleo'] = isOwner() || features.empleo.on` (también `gates['notif:empleo']`). Administración → Pruebas →
  🧭 Postulaciones («Que <pareja> también tenga la suya») guarda `couples/nosotros.features.empleo = { on, at, by }` y le
  avisa (tipo `surprise`, `./?open=postulaciones`). A ella le sale vacía, con sus propios datos.
- Datos en `private/<uid>/empleo` (`PRIVATE` en core.js; las reglas `match /private/{owner}/{document=**}` ya dejan solo al
  dueño). Probado: con la otra cuenta, leer `private/<dueño>/empleo` y `empleocv` da 403.
- **No sale** en Inicio, «Hoy», la campana de Futari, Calendario, el buscador (solo el nombre de la sección), Novedades ni
  la guía. No se menciona en `version.json` (sale «Mejoras y arreglos»).
- Bitácoras: la raíz lleva `data-nolog="Postulaciones"`; `tracking.js` anota solo el nombre de la función de cada toque.
  Está en el aviso de Ajustes («Futari guarda…»).

## Look «tablero de trabajo» (empleo.css)

- Siempre claro: fondo gris cálido `#F4F3EF`, tarjetas blancas con borde fino, tinta casi negra para botones y lo
  principal, **un solo acento naranja** `#E8590C`. Letra **Geist** y **Geist Mono** (números, etiquetas y fechas); las baja
  `loadFont()` al abrir. Todo colgado de `#s-empleo` con prefijo `.ep-` (Scrapbook no la toca). `data-pi="no"`.
- Pantalla fija a pantalla completa (tapa la barra de Futari), encabezado blanco («‹ Futari», título, **campana propia** con
  el número de pendientes), barra de abajo pegada: Inicio · Postulaciones · **+** · Agenda · Más. Hoja propia (`#epSheet`),
  mensaje con Deshacer (`#epToast`) y confirmación propia (`confirmEp`). Atrás de Android: hoja → pantalla madre → Inicio →
  Más de Futari (`epBack`, botón escondido `.topbar.ep-ghost`).

## Pantallas

- **Inicio:** cifras (activas, entrevistas, esta semana contra la meta), pendientes (los 3 primeros), próximas entrevistas,
  «Cómo van» (barra por etapa que filtra la lista), «Tu ritmo» (8 semanas con la línea de la meta) y lo último que se movió.
  Sin postulaciones: bienvenida con «Poner plantillas y preguntas de ejemplo».
- **Postulaciones:** buscador, filtros (En proceso, Por postular, Cerradas, Todas o una etapa) y **tablero** por etapas
  (columnas que se deslizan). Para mover una se abre y se toca su etapa.
- **Detalle:** empresa, puesto, etapa (hoja para cambiarla con fecha y nota), interés ★, enlace a la oferta; botones
  Correo · Entrevista · Próximo paso · Nota; entrevistas; la oferta (en etapa Oferta o Aceptada); datos; historial.
- **Agenda** (la campana): pendientes con su acción, «Listo» y «Después» (mañana, 3 días, una semana), «Lo que viene» (30
  días) y los recordatorios propios hechos.
- **Más:** Plantillas de correo, Tus CV, Preguntas de entrevista, Comparar ofertas, Estadísticas, Ajustes y Exportar a CSV.

## Datos (`private/<uid>/empleo/<id>`)

| id | Qué es |
|---|---|
| `cfg` | `{ stages: [{id,n,c,k}], gap, goal, fu, cold, detail, me: { name, tel, web } }`. Sin `cfg`: etapas de fábrica (`STAGES0`), 5 días sin postular, meta 3 por semana, seguimiento a los 10 días, «se enfrió» a los 30, avisos sin detalle |
| `a-…` | Postulación `{ co, role, stage, sent, src, mode, place, sal, link, cn, cm, ct, cv, stars, notes, log[], ints[], next, offer, at, upd }`. `log`: `{ s? (etapa), d, t?, k?: 'mail'|'note'|'int', at }`. `ints`: `{ id, d, h, kind, with, notes, how (1-3) }`. `next`: `{ t, d }`. `offer`: `{ sal, mode, ben, start, limit, notes }` |
| `t-…` | Plantilla `{ n, e, kind, subj, body }` (kind: postular, seguimiento, gracias, oferta, otro) |
| `v-…` | Versión del CV `{ n, lang, note, link, file: { name, size, type, parts, at } }` |
| `r-…` | Recordatorio propio `{ t, d, app, done, doneAt }` |
| `q-…` | Pregunta de entrevista `{ q, a, tag }` (tag: yo, tec, sit, ellos) |
| `st` | Recordatorios automáticos pospuestos o hechos `{ snooze: { clave: día }, done: { clave: ms } }` (se limpia lo viejo al escribir) |
| `sched` | Para el Worker `{ items: [{ d, l, n? }], at }` |

**Archivos del CV:** en `private/<uid>/empleocv/<id del CV>-<n>` = `{ d (base64), i, n, at }`, pedazos de 900 000 caracteres
(Firestore admite 1 MB por documento). Máximo 4 MB por archivo. Esta colección **no** está en `PRIVATE` (no se escucha ni se
baja con lo demás): se lee con `getDoc` solo al abrir o compartir, y queda en la caché del teléfono. Probado con un PDF de
1,5 MB (3 pedazos): sale idéntico byte a byte.

Etapas de fábrica (`k`): Por postular (`pre`) · Enviada, En revisión, Entrevista, Prueba técnica, Oferta (`act`) · Aceptada
(`win`) · Rechazada, Sin respuesta, La descarté (`end`). Se les cambia nombre y color; las nuevas son `act` y van antes de
Oferta; solo las nuevas se borran, y solo si no tienen postulaciones.

## Recordatorios (`allRems` / `pendings`)

No se guardan: salen de los datos. Cada uno tiene clave, día desde el que se muestra y hasta cuándo.

| Clave | Cuándo |
|---|---|
| `gap-<último envío>` | Pasan `gap` días desde la última postulación enviada |
| `goal-<lunes>` | Desde el jueves, si la semana va por debajo de `goal` (hasta el domingo) |
| `fu-<id>-<último movimiento>` | En proceso (no Oferta), sin entrevista ni próximo paso por venir, `fu` días sin moverse. Botón «Escribir correo» (plantilla de seguimiento) |
| `cold-<id>-<último movimiento>` | Igual, a los `cold` días: «¿La pasas a Sin respuesta?» |
| `int-<id>-<entrevista>-<día>` | El día antes y el mismo día de una entrevista |
| `post-<id>-<entrevista>` | Del día siguiente a 6 días después, si no anotó cómo le fue |
| `nx-<id>-<día>` | Próximo paso: desde el día antes, hasta que lo marque hecho |
| `r-<id>` | Los propios, desde su día hasta que los marque |

«Último movimiento» = el día más reciente del historial (etapa, correo, nota, entrevista agendada): anotar un correo o una
nota reinicia el seguimiento. «Listo» guarda `st.done[clave]`, «Después» `st.snooze[clave]` (los propios cambian su doc).

## Plantillas, CV, preguntas, ofertas, estadísticas

- **Correo:** elige la plantilla, se llena con `{empresa} {puesto} {contacto} {fecha} {nombre} {firma}` (firma = nombre,
  teléfono y enlace de Ajustes). Botones: Copiar texto, Compartir (con el CV adjunto si el teléfono deja), Abrir en el correo
  (`mailto:`, sin adjunto) y «Ya lo mandé: anotarlo» (queda en el historial; si era «Postular» y estaba en Por postular, pasa
  a Enviada). 4 plantillas de ejemplo.
- **CV:** subir (PDF o Word, hasta 4 MB), Abrir (lo baja), Compartir (`navigator.share` con el archivo), enlace opcional.
  Cada postulación anota qué CV llevó; en Tus CV y en Estadísticas se ve cuál responde más.
- **Preguntas:** banco con tipo (Sobre mí, Técnicas, Situaciones, Para preguntarles), buscador y «🎲 Repasar» (una al azar,
  sin repetir hasta pasar todas, con «Ver mi respuesta»). 14 de ejemplo.
- **Ofertas:** al pasar a Oferta se abre la hoja de la oferta. «Responder antes del» queda como próximo paso. Comparar:
  tabla con una columna por oferta (salario pedido y ofrecido, modalidad, beneficios, inicio, límite, notas).
- **Estadísticas:** enviadas, % de respuesta («te respondieron» = pasó de Enviada o tuvo entrevista), embudo, tiempo
  promedio de respuesta, por fuente, por CV y ritmo de 12 semanas.
- **CSV:** separado por `;` con BOM (abre bien en Excel en español). En teléfono se comparte; en computadora se baja.
- **✨ Llenar con IA:** pega el texto de la oferta → Worker `POST /oferta` (v27) → llena empresa, puesto, modalidad, lugar,
  salario, fuente, contacto, correo, enlace y en Notas un resumen y los requisitos. Mismo motor que el chef (Claude si hay
  `ANTHROPIC_API_KEY`, si no Workers AI). No se guarda en el Worker.
- Al escribir la empresa avisa si ya hay una parecida («⚠️ Ya tienes…»).

## Avisos al teléfono (Worker v27)

- La app escribe `sched` (`syncSched`, solo si cambió): los próximos 45 días, cada recordatorio con el día en que empieza.
  `l` es un texto neutro («Tienes una entrevista», «Toca escribir un seguimiento»…); `n` lleva la empresa solo si prendió
  «Avisos al teléfono con el nombre de la empresa» en Ajustes.
- A las 9:00 el Worker lee `private/<uid>/empleo/sched` de cada uno (2 lecturas) y manda **un** aviso con lo que empieza ese
  día, tipo `empleo`, `?open=empleo` (abre Agenda), etiqueta `empleo-<día>`. Se apaga en Ajustes → Notificaciones.
- Probado en seco (`runSchedule(..., { dryRun: true })` con `TEST_FIRESTORE` contra el emulador): 17, 18 y 19 de diciembre
  le llega a la dueña lo que toca y a la otra cuenta nada. **Hay que pegar el Worker v27 en Cloudflare** (trae también la
  v26 de Mi plata); mientras tanto, los pendientes salen en la campana de la app y «Llenar con IA» dice que falta.

## Ícono propio en el iPhone

- `postulaciones.html` + `postulaciones.webmanifest` + `icon-empleo-180.png` (una tarjeta con lista, sin texto). El ícono se
  llama **«Agenda»** (decisión de Claude, como «Billetera»: no dice de qué es). Abierto desde el ícono salta a
  `./?open=postulaciones` (Inicio de Postulaciones).
- Enlace: https://sebaschaves.github.io/nosotros/postulaciones.html (no sale en ningún menú; `noindex`).

## Respaldo

- Entra en el respaldo **a mano** (`PRIVATE`), sin los archivos del CV (`empleocv`). No entra en el de cada noche.

## Probado (1.71.0, emulador, 390×844)

- Bienvenida, ejemplos (4 plantillas y 14 preguntas), nueva postulación (se queda escrito al tocar chips), aviso de
  duplicada, detalle recién creado, entrevista que pasa la etapa a Entrevista, campana con 3 pendientes, correo de
  seguimiento con los datos llenos y «Ya lo mandé» (reinicia el seguimiento), Listo, Después y Deshacer, recordatorio
  propio, `sched`, oferta y comparación, estadísticas, repasar preguntas, CSV, etapa nueva, meta, CV de 1,5 MB (sube,
  se lee igual y se comparte), Atrás de Android, permisos con la otra cuenta. Consola sin errores nuevos.
- **Solo en el teléfono:** abrir y compartir el CV (iPhone y Android), «Abrir en el correo», compartir con adjunto, el
  aviso de las 9:00 (necesita el Worker v27), el ícono «Agenda» del iPhone, la letra Geist sin internet, «Llenar con IA»
  con el Worker real.

## CV principal y filtro por idioma (1.72.0, lo pidió el dueño)

- `cfg.mainCv` = id del CV principal (botón «☆ Hacer principal» en Tus CV, con Deshacer). Si no hay ninguno marcado y solo
  existe un CV, ese cuenta como principal. Sale primero con la etiqueta «★ Principal», va primero (con ★) en «CV que
  mandaste» y queda elegido solo en cada postulación nueva (también al «Llenar con IA»). Si se borra, no queda ninguno.
- Filtro por idioma en Tus CV (Todos · Español · Inglés · Otro, con cuántos hay): solo aparece si hay CV en más de un idioma.
- Probado en el emulador con tres CV (dos en español y uno en inglés): marcar el principal, el filtro y la postulación nueva.

## Arreglo «se queda en Abriendo…» (1.73.0, lo reportó el dueño en iPhone)

- Causa: el archivo del CV se bajaba de Firestore **después** del toque. En iPhone, abrir o compartir tienen que pasar dentro
  del toque (si hay una espera antes, se pierde el permiso), y al volver de ver un PDF la conexión de Firebase podía quedar
  dormida y la lectura (`getDoc`) esperaba para siempre.
- Arreglo: los archivos se bajan **antes** (`prefetchCvs` al pintar Tus CV, el detalle de una postulación y la hoja de
  correo) y quedan en memoria; cada pedazo se lee primero de la caché del teléfono y, si no está, del servidor con un máximo
  de 15 s. Abrir y compartir ya no esperan nada. Si el archivo no estaba listo, sale «Preparando el archivo…» y luego
  «Tu CV está listo» con el botón Abrir o Compartir (un toque nuevo). Abrir ya no usa `target=_blank` (en la app instalada
  del iPhone abría una ventana que no podía leer el archivo). No se deja compartir otro mientras el anterior sigue abierto.
- Probado en el emulador: abrir y compartir dos CV seguidos, y el caso sin el archivo listo. **Falta confirmarlo en el iPhone.**

- **1.74.0:** al reemplazar el archivo de un CV, los pedazos se llaman igual (`<id>-0`…) y el teléfono seguía abriendo la copia
  vieja de su caché (lo reportó el dueño). Ahora cada pedazo de la caché solo sirve si su `at` coincide con `file.at`; si no,
  se pide al servidor (y sin internet avisa en vez de abrir el viejo). Probado en el emulador cambiando el archivo desde
  «otro dispositivo».

## Actualización sola (1.73.0, lo pidió el dueño)

- Dentro de Mi plata y Postulaciones no salen la barra «Hay una versión nueva» ni Novedades: la app se recarga sola cuando
  hay versión nueva y no se está usando (sin hojas abiertas, sin escribir y 15 s sin tocar, o en segundo plano) y vuelve a
  la misma sección. Novedades salen al volver a Futari. En el resto de Futari todo sigue igual. Ver app.js (`APART`).

## Enviar postulaciones con Claude (desde diciembre 2026)

El dueño trabaja con Claude desde este repositorio para buscar ofertas, adaptar el CV y postularse; la app es donde queda
el control.

- **El CV adaptado se arma fuera del repositorio**, en una carpeta privada del dueño, que tiene su propio `LEEME.md` con el
  proceso: CV maestro, plantilla HTML, exportación a PDF y una carpeta por oferta. **Nada de eso entra al repo** (es público,
  regla 3): ni el CV, ni el teléfono o el correo, ni las ofertas.
- Claude llena los formularios de postulación y **se detiene antes de enviar**: el dueño revisa y da el visto bueno.
  Aceptar términos y condiciones y enviar solo van con su visto bueno.
- **Cada postulación enviada se anota en la app.** El dueño inicia sesión en la app real y Claude crea la postulación:
  etapa, fecha, fuente, modalidad, enlace y, en Notas, lo que piden, lo que le falta y las preguntas pendientes. Es uso
  normal pedido por el dueño, no una prueba. Los cambios de código se siguen probando en el emulador (regla 2).
- «CV que mandaste» solo apunta a un CV de «Tus CV». Si la versión adaptada no está subida, va «Ninguno» y la nota dice
  cuál fue.

## Pendiente / ideas

- Mover tarjetas arrastrándolas en el tablero.
- Adjuntar archivos a una postulación (la prueba técnica, la carta).
- Guardar las preguntas que le hicieron en una entrevista directo al banco.
