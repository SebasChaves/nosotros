# Calendario de adviento (1.13.0)

Pantalla `s-advent` (`advent.js`), tarjeta «🎄 Calendario de adviento» en Inicio y mosaico en Más. Es para los dos desde
que se publicó (no es sorpresa del dueño).

## Cómo funciona

- **Temporada:** se ve del 15 de noviembre al 31 de diciembre (`gates['s-advent'] = adventSeason`). Fuera de esas fechas
  desaparece de Más, de la barra, del buscador y de Inicio.
- **Abrir:** del 1 al 24 de diciembre cada uno abre su casilla del día; las de días pasados también se pueden abrir, las
  futuras no (`canOpen`). Del 25 al 31 la tarjeta de Inicio solo sale si quedan casillas sin abrir.
- **Contenido:** si la pareja llenó esa casilla, trae lo suyo (nota, cupón, foto o plan). Si no, trae la sorpresa del día
  de `ADVENT_DEFAULTS` (`data.js`: 24 retos, preguntas y planes navideños, iguales para los dos).
- **Al abrir:** confeti, +5 🪙 a la mascota (`ADV_COINS`, si ya nació), cuenta para la racha (`markActive`) y, si era algo
  de la pareja, le llega el aviso «abrió la casilla N». Un **cupón** se crea en `coupons` como regalado por quien lo llenó
  (`fromAdvent: día`). Una **foto** se puede guardar en Momentos.
- **Llenar:** pestaña «Para <pareja>», del 15 de noviembre al 24 de diciembre (`canFill`). Se puede cambiar o vaciar
  hasta que la pareja la abra; después queda en modo lectura con «👀 la abrió el…». Al llenar una casilla nueva le llega
  a la pareja un aviso sin el contenido (como mucho uno cada 15 minutos).
- **Puntito:** solo la casilla de **hoy** sin abrir (`adventToday()`, en la lista de avisos de `alerts.js`). `adventReady()` (todas las que ya se pueden abrir y no has abierto) se usa en la tarjeta de Inicio y en el subtítulo de Más.

## Datos (colección `advent`, en `COLLECTIONS` y en `BACKUP_COLS` del Worker)

| Doc | Campos |
|---|---|
| `f-<año>-<uid de quien llena>-<dd>` | `year, day, by, to, type nota/cupon/foto/plan, text, emoji, photo, at, savedMoment?` — foto en `photos/adv-<año>-<uid>-<dd>` (+ miniatura `t-…`) |
| `o-<año>` | `{ <uid>: { <dd>: ms } }` — casillas que abrió cada uno |

El año va en el id: el próximo diciembre empieza limpio y lo de este año queda guardado. Lo que deja uno lo podría leer
el otro desde la consola de Firebase (como las notas programadas); en la app no se ve antes de tiempo.

## Regalitos (1.17.0, `advent-gifts.js`)

Tercera pestaña «🎁 Regalitos» (`view = 'gifts'`). Los dos se dan un regalito físico por día, del 1 al 24 de diciembre.

- **Mi lista** (privada, la pareja no la puede leer ni con las reglas):
  `private/<uid>/regalitos/r-<año>-<dd> = { year, day, text, emoji, price, store, status: idea|comprado|envuelto, at }`.
  «✅ Lo abrió» no se guarda: sale de `o-<año>` (que la pareja abrió esa casilla).
- **Lo compartido**: `advent/g-<año>-<uid de quien regala>-<dd> = { year, day, by, to, hint, at, react?, thanks?, reactAt?, reactSeen?, fav?, moment? }`.
  - Se crea al guardar el regalito, así que la pareja ve 🎀 en esa casilla.
  - La pista (`hint`) solo se muestra al abrir la casilla (`regalitoBlock`, cuando `canOpen(d)`).
  - Quien recibe escribe `react`, `thanks`, `fav` (solo uno por año), y `moment` (la foto se guarda en Momentos).
  - `reactSeen: false` = aviso en la campana de quien regaló; pasa a `true` al ver la pestaña.
- **Rango de precio** de los dos: `couples/nosotros.adv.range = { min, max }` (por defecto ₡1.000 – ₡2.000). Un precio fuera del rango
  avisa, pero no se bloquea.
- **Ideas** (`IDEAS`, ~50 con precio aproximado): se filtran por el rango y salen tenues las que ya usaste.
  «Sorpréndeme» elige una que no hayas usado.
- **Por comprar**: lo que está en «Idea», agrupado por tienda.
- **Recibidos** (en diciembre) y, desde el 24, **Resumen**: los que regalaste, lo gastado, lo recibido y el favorito de cada uno.
- **Avisos** en la campana (`regalitoAlerts`, sección `s-advent`):
  - el regalito de hoy o de mañana sin comprar;
  - después de las 6 p. m., «envuelve el de mañana» (si está comprado);
  - las reacciones de la pareja.
  - Al teléfono llegan las reacciones, los agradecimientos, los cambios del rango, las adivinanzas y «lo encontró» (tipo `advent`), y desde el Worker v19 los recordatorios programados (ver abajo).
- **Tarjeta de Inicio**: una línea «🎁 X de 24 regalitos listos» (en noviembre), o con el de mañana (en diciembre).
- Cada casilla muestra el **día de la semana** (`wdShort`); las hojas dicen «martes, 1 de diciembre» (`dayLong`).

### Más funciones (1.21.0)

- **Los 24 de un vistazo** (`gridHTML`): cuadrícula con el estado de cada día (💡 🛒 🎀 📍 ✅ 🎉, ⭐ especial, borde rojo si ya pasó sin regalito).
- **Escondido**: cuarto estado (`status: 'escondido'`) y `spot` = dónde lo escondí (privado).
- **El estado no depende de la casilla del calendario** (1.21.1): que la pareja abra la casilla del día (reto, pista) no
  cambia el regalito; solo sale «👀 vio la pista». Pasa a **🎉 Lo encontró** cuando ella toca «¡Lo encontré!» o sube
  foto (desde 1.22.1 una reacción o un «gracias» ya no cuentan: con la versión vieja se escribían al abrir la casilla) y a **🤝 Entregado** cuando quien regala toca «Se lo di en la mano» (`status: 'entregado'`, se puede deshacer).
- **Quien regala también lo marca** (1.21.2): en la hoja del regalito de hoy o de un día pasado sale «¿… ya lo encontró?»
  con «🎉 Ya lo encontró» (`rgFoundBy`: escribe `found = { at, ms, by }` en el doc compartido, así a la pareja le sale
  para reaccionar o subir la foto; se deshace solo si lo marcó quien regala) y «🤝 Se lo di en la mano».
- **Cambiar de día** (`rgMoveAsk` / `rgMove`, botón arriba en la hoja): si el otro día ya tiene regalito, se intercambian con sus pistas. Solo hoy o días que vienen, que no estén encontrados, entregados ni juntados.
- **Juntar días** (1.22.0, `rgJoinAsk` / `rgJoin` / `rgUnjoin`): «🔗 Dárselo junto con otro» guarda `joinTo: t` en el doc
  compartido del día d (t > d, t ≥ hoy, con regalito). Quien regala lo ve como 🔗 Junto. En la casilla d la pareja ve «viene
  después, el …» (sin pista ni botones, y sin la pista de la noche anterior). En la casilla t le salen juntos, con las pistas
  de los dos. «¡Lo encontré!», «Ya lo encontró» y «Se lo di en la mano» en t marcan también los días juntados.
  En «Recibidos» (1.26.4) un día juntado sin encontrar sale como «Te lo da el …» y no cuenta como recibido en el resumen. El Worker
  no cambia: el aviso de las 21:00 de preparar el de mañana sale igual.
- **Juntar varios de una vez** (1.51.0, `rgBundleGo` / `rgBundle` / `rgBundleSave`): «atrasados» (`pendingDays`) = días
  antes de hoy con regalito, sin encontrar ni entregar y sin juntar. Salen arriba en «Los 24» (tarjeta ⏳), en la campana
  (`rg-late-…`) y en la línea de Inicio. Un toque abre una hoja con casillas: el día destino es hoy si tiene regalito (si
  no, se elige uno ≥ hoy con regalito) y los atrasados vienen marcados. Guardar escribe `joinTo` en todos de una vez (y
  quita los desmarcados); lo que venía a un día marcado se va con él. «🤝» en cada fila lo marca entregado sin salir de la
  hoja. En la hoja de un día que recibe otros sale «Cambiar», y en uno que puede recibir, «🧺 Darle con este los atrasados».
- **Presupuesto total** privado: `private/<uid>/regalitos/cfg-<año>.budget`, con barra de planeado.
- **Día especial** (`special` en el doc compartido): rango aparte `adv.special` (por defecto ₡3.000 – ₡6.000) y casilla dorada para la pareja.
- **Tipo** (`cat`: comida, detalle, hecho a mano, experiencia), **enlace** (`link`) y **foto del producto** (`pic`, miniatura en el doc privado, no va a `photos`).
- **Ideas desde los gustos**: arriba de las ideas, lo que la pareja anotó en Gustos y regalos (`profiles.likes`); las alergias salen como aviso.
- **Pista de la noche anterior** (`teaser`): la pareja la ve desde las 18:00 del día antes (casilla 🔮, campana, Inicio) y el Worker la manda a las 19:00.
- **Adivina** (`guess`, `guessOk`): al abrir la casilla, antes de buscarlo, la pareja apuesta qué es; quien regaló marca ✅/❌ (le llega aviso).
- **¡Lo encontré!** (`rgFound`): con foto o sin foto. Guarda `found = { at, ms }` (ms = desde que abrió la casilla), la foto va a Momentos (`moment`) y al **🖼️ Álbum** (pestaña nueva con las fotos de los dos). Los que ya tenían foto cuentan como encontrados; los que solo tenían reacción o gracias, no (1.22.1).
- **Resumen del 24**: también adivinanzas de cada uno, tiempo promedio en encontrarlos, el escondite más difícil y el tipo que más le gustó.
- **Avisos del Worker v19** (tipo `advent`): 9:00 si el de mañana sigue en «idea», 19:00 la pista de la noche anterior a quien recibe, 21:00 si el de mañana no está envuelto ni escondido. Lee los docs privados con `getRoot` (la cuenta de servicio no pasa por las reglas).

## Avisos (tipo `advent`, se apaga en Ajustes → Notificaciones)

- **8:00, del 1 al 24 de diciembre** (Worker v16, `runSchedule` → 3b): «🎄 Tu casilla N está lista», y si la pareja la
  llenó, «te dejó algo adentro 💝». Lee solo 2 docs (`getMany`).
- Desde la app (`push.js`): cuando la pareja llena una casilla y cuando abre una que le llenaste.
- `?open=advent` abre la pantalla.

## Probar

En el emulador, `?advHoy=AAAA-MM-DD` simula otro día (solo con `?emu`): por ejemplo
`http://localhost:5173/?emu=8081&advHoy=2026-12-07`. Ver docs/PRUEBAS.md.
