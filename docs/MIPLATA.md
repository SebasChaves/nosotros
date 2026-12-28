# 💼 Mi plata (finanzas personales)

Pantalla `s-plata` (`plata.js` + `plata.css`, desde 1.63.0), en Más → Día a día → 💼 Mi plata. Es una **mini-app aparte**
dentro de Futari, para que el dueño lleve **sus** finanzas personales: ingresos, gastos, presupuesto por categoría,
gastos e ingresos fijos, préstamos, tarjetas de crédito y un calendario de pagos. Nada de esto se mezcla con Gastos de
la pareja (`money.js`, docs/GASTOS.md).

## Lo que pidió el dueño (diciembre 2026)

- «Algo aparte totalmente, como una app dentro de esta app, con sus propios estilos y todo. Ajeno a todo.»
- Privado: **solo él** por ahora, con la opción de dársela después a su pareja (cada uno con sus datos).
- Llevar: gastos con categorías, ingresos y saldo del mes, presupuesto por categoría, gastos fijos y cuentas.
- Le hace «mucho desorden» el pago de los **préstamos y las tarjetas**: préstamos con saldo, tarjetas con corte y pago,
  calendario de pagos y avisos antes de pagar.
- Solo colones. Look «banca limpia». El préstamo del carro **no** se lee de Carro: si quiere, lo agrega a mano.
- Entrada: un botón en Más. Sin mención en Novedades ni en la guía mientras sea solo de él.

## Quién la ve

- `gates['s-plata'] = isOwner() || features.plata.on` (también `gates['notif:plata']`). La pareja no la ve en Más, la
  barra, el buscador, la campana ni en Ajustes → Notificaciones.
- **Administración → Pruebas → 💼 Mi plata** («Que <pareja> también tenga la suya»): guarda
  `couples/nosotros.features.plata = { on, at, by }` y le avisa (tipo `surprise`, `./?open=plata`). Le sale **vacía**, con
  sus propios datos. Ninguno ve los del otro.
- Los datos viven en `private/<uid>/plata` (`PRIVATE` en core.js): las reglas (`match /private/{owner}`) dejan leer y
  escribir solo a su dueño. No hizo falta tocar `firestore.rules`. Ni la cuenta de administración los lee.

## Aparte de Futari

- **No sale** en Inicio, la tarjeta «Hoy» (home.js filtra `sec === 's-plata'`), Calendario, Buscador (solo el nombre de la
  sección, para quien la ve), Liga, Resumen del año, logros ni estadísticas de lo que hacen (las colecciones privadas no
  se anotan en Acciones).
- Sí sale: el mosaico de Más (con su subtítulo «Puedes gastar ₡…», o «Diciembre: te quedan ₡…» si ninguna cuenta tiene
  saldo) y **una fila en la campana** cuando un pago se
  acerca (`plataAlerts`, aprobado por el dueño). El aviso al teléfono no lleva montos.
- **Bitácoras:** la raíz de la mini-app lleva `data-nolog`; `tracking.js` anota de sus toques solo el nombre de la función
  (`mpPay()`), nunca montos ni textos. El tiempo en la pantalla sí se cuenta (`plata` en Estadísticas). Está en el aviso de
  Ajustes («Futari guarda…»).
- **Estilos propios** (`plata.css`): todo colgado de `#s-plata` con prefijo `.mp-` y variables `--mp-*`; no usa `.glass`,
  `.btn`, `h1`/`h2`, `openSheet`, `ask`, `toast` ni `undoBar` de Futari. Tiene su hoja (`#mpSheet`), su mensaje con
  Deshacer (`#mpToast`), su encabezado («‹ Futari» para salir) y su barra de abajo (Resumen · Movimientos · + · Pagos ·
  Deudas; Ajustes en el ícono de arriba). Scrapbook no la toca (el selector con `#s-plata` gana). `data-pi="no"`: el
  decorador de iconos no cambia sus emojis. **Ojo con los nombres de clase:** Futari ya usa `.dot` (puntito de avisos,
  absoluto); por eso aquí es `.mp-dot`. Toda clase nueva lleva `mp-` o `pi-`.
- **Look «fintech oscuro» (1.64.0, lo eligió el dueño):** siempre oscuro (ya no sigue el tema claro de Futari), fondo casi
  negro con brillos morado y turquesa, tarjetas de vidrio (`backdrop-filter`), letra **Inter** (la baja `loadFont()` solo
  al abrir Mi plata; sin internet usa la del sistema), degradado morado→turquesa en botones y en el +, barra de abajo
  flotante. Resumen: el número del mes **cuenta desde 0** (`count()` + `runCounts()`, solo al cambiar de pestaña, no con
  cada cambio de datos) y un **anillo** con el % gastado (`ring()`); próximos pagos en **fichas deslizables** con la fecha
  grande (`payTile`); «¿En qué se va?» en una barra apilada con colores (`CATCOL`) y leyenda que filtra Movimientos.
  Préstamos con anillo de % pagado. **Tarjetas dibujadas como tarjetas reales** (`.mp-cc`, degradado de `GRADS`; cada
  tarjeta guarda `color`, se elige al crearla o editarla). Entrada escalonada de las tarjetas al cambiar de pestaña
  (`.mp-enter`). Todo respeta `prefers-reduced-motion`.
- El dueño preguntó por Node.js para hacerla «más moderna»: no se usa (regla 1: sin build ni npm; GitHub Pages publica
  los archivos tal cual). Todo es CSS y JavaScript nativo.
- La sección es `position: fixed` a pantalla completa (tapa la barra de Futari y el botón de «Salimos»). El «Tamaño de
  letra» de Futari se aplica al cuerpo y a la hoja, no al contenedor fijo.
- **Atrás de Android:** hay un botón Volver escondido (`.topbar.mp-ghost`, `mpBack()`): cierra la hoja, luego vuelve a
  Resumen y luego sale a Más.

## Ícono propio en el iPhone (1.69.0, lo pidió el dueño)

- `plata.html` + `plata.webmanifest` + `icon-plata-180.png` (₡ con el degradado de Mi plata). Abierta en Safari explica cómo
  ponerla en la pantalla de inicio (Compartir → Agregar a inicio) y tiene «Abrir Mi plata ahora». Abierta desde el ícono
  (`navigator.standalone` / `display-mode: standalone`) salta a `./?open=miplata`, que abre Mi plata en **Resumen**
  (`OPEN.miplata` de push.js; `?open=plata` de los avisos sigue abriendo Pagos).
- Enlace para el dueño: https://sebaschaves.github.io/nosotros/plata.html (no sale en ningún menú de Futari; `noindex`).
- El ícono se llama **«Billetera»** (1.70.0, lo eligió el dueño: no dice de qué es si alguien ve la pantalla). Dentro de
  Futari la sección sigue siendo «💼 Mi plata». Un ícono ya agregado no cambia de nombre solo: se borra y se vuelve a agregar.
- En iPhone cada ícono de la pantalla de inicio guarda su sesión aparte: la primera vez puede pedir entrar con correo y
  contraseña. No se usó un atajo del manifest de Futari (`shortcuts`) porque el iPhone no los muestra y en Android los
  vería también la pareja.
- No probado en un iPhone real: que «Agregar a inicio» tome el nombre y el ícono de Mi plata y que al abrirlo salte bien.

## Del Carro de Futari (1.65.0, lo pidió el dueño)

- La única conexión con Futari: los gastos de `expenses` que son **del carro** (`car: { k }`: gasolina, cuota, marchamo, RTV,
  seguro, licencia, taller, otro) o de **gasolina** anotada en Gastos (`cat: '⛽'` sin `car`), y que **pagó uno mismo**
  (`paidBy` = su uid), salen en Mi plata **por el monto completo** (aunque se hayan dividido a medias). Los que pagó la
  pareja no salen. Las tanqueadas importadas del historial del carro (doc aparte, no son gastos) tampoco.
- No se copian: son movimientos virtuales (`extMovs()`, id `x-<id del gasto>`, `ext: true`) que se calculan de
  `S.data.expenses`. Si se editan o borran en Futari, en Mi plata cambian solos. Categoría: `gas` (⛽ Gasolina) o `carro`
  (🚗 Carro); las dos se agregan solas a las categorías (`CAR_CATS`), así se les puede poner tope.
- Se ven en Movimientos con la etiqueta «Futari». Al tocarlos, hoja de solo lectura: se puede cambiar **con qué se pagó** y
  «No contarlo en Mi plata». Eso es lo único que se guarda: `private/<uid>/plata/x-<id>` = `{ acc, hide }`.
- Ajustes → «Del Carro de Futari»: prender/apagar (`cfg.car`, prendido por defecto) y la cuenta o tarjeta por defecto
  (`cfg.carAcc`; si no, la primera cuenta con saldo). Si es una tarjeta, suben lo que se debe y el ciclo, como cualquier compra (solo los
  gastos creados después de poner el saldo de la tarjeta, por `createdAt`).
- Como la cuota del carro ya llega sola, **no** se agrega el préstamo del carro en Mi plata ni se anota la gasolina a mano
  (se contaría dos veces). Lo dice la nota de Ajustes.

## Configuración guiada (`plata-intro.js`, 1.64.0)

- La primera vez que se abre Mi plata **sin nada guardado**, se abre sola (a menos que haya tocado «Ahora no»:
  localStorage `futari-plata-intro-<uid>-skip`). También desde el botón del inicio vacío y desde Ajustes →
  «Configuración guiada».
- Pantalla completa propia (`#mpIntro`, clases `.pi-`) con barra de avance y «Paso N de 7». Pasos: **Hola** →
  **Ingresos** (una vez al mes / por quincena: dos fijos, el 15 y el último día / varía: solo un promedio para sugerir
  presupuesto, se guarda en `cfg.avgInc`; y otros ingresos fijos) → **Cuentas** (Efectivo, Débito, Ahorros, SINPE Móvil,
  Cuenta de planilla, Cuenta en dólares y las propias) → **Tarjetas** (corte, pago, lo que debe del último corte, lo gastado
  desde el corte, límite y color; se ven como tarjeta) → **Préstamos** (saldo, cuota, día, lo que amortiza) → **Fijos**
  (Alquiler, Luz, Agua, Internet, Teléfono, Streaming, Gimnasio, Seguro, Transporte y otros, con monto y día) →
  **Presupuesto** (libre = ingresos − fijos − cuotas; sugiere repartir el 90 % de lo libre según `SPLIT`: comida 25 %,
  súper 20 %, transporte 12 %, gustos 13 %, salud/ropa/regalos 5 %, otros 15 %, redondeado a miles; se puede cambiar o
  volver a la sugerencia) → **Listo** (resumen y «Guardar y empezar»).
- Cada paso se puede saltar (el botón dice «Saltar este paso» hasta que escribe algo). Atrás de Android y «Atrás» vuelven
  un paso; la ✕ cierra y guarda el borrador.
- **No escribe nada hasta guardar** (un solo `writeBatch`: `cfg` con cuentas y topes, y los `f-`, `c-`, `l-` nuevos). Mientras
  tanto el borrador vive en el teléfono (localStorage `futari-plata-intro-<uid>`) por si se cierra la app; se borra al guardar.
- Si ya tiene datos, cada paso muestra «Ya tienes…» y solo **agrega** lo nuevo (no borra ni cambia lo que existe; las
  cuentas marcadas reemplazan la lista de cuentas, conservando los ids de las que ya estaban).
- Al terminar, la intro se esconde del todo (`.off`, `display: none`) para que nunca quede encima a medio desvanecer.

## Datos (`private/<uid>/plata/<id>`)

| id | Qué es |
|---|---|
| `cfg` | `{ cats: [{id,e,n,b}], incs: [{id,e,n}], accs: [{id,e,n,bal?,balTs?}], warn, car, carAcc?, avgInc?, setupAt? }` — categorías de gasto (b = tope del mes), de ingreso, cuentas (con saldo opcional, 1.68.0) y días de aviso. Si no existe, valen las de fábrica (`CATS0`, `INCS0`, `ACCS0`, 3 días). `mej`: ya se le agregó ⚽ Mejengas (1.75.1) |
| `m-…` | Movimiento `{ t, amt, cat, acc, date, note, pay?, abono?, at, editedAt? }`. `t`: `g` gasto, `i` ingreso, `p` pago de tarjeta. `acc`: id de una cuenta de `cfg.accs` o de una tarjeta (`c-…`). `pay = { k: 'l'|'c'|'f', id, per: 'AAAA-MM' }` si salió de «Pagar» |
| `l-…` | Préstamo `{ n, e, bal, orig, cuota, abono, day, from, at }`. `bal` = saldo hoy; `abono` = lo que baja el saldo cada cuota (sin intereses ni seguros; vacío = la cuota) |
| `c-…` | Tarjeta `{ n, e, cut, due, limit, color, bal0, cyc0, cutAt, balTs, from, at }` (`color` = clave de `GRADS`) |
| `f-…` | Fijo `{ t: 'g'|'i', n, e, amt, day, cat, acc, from, at }` (salario, alquiler, internet…) |
| `s-…` | Ahorro (1.66.0) `{ n, e, bal, acc?, log: [{ d, a, at }], at }`: plata apartada. «Meter»/«Sacar» cambian `bal` y dejan una línea en `log` (últimas 60); **no** cuentan como ingreso ni gasto del mes ni en «Puedes gastar». `acc` (1.68.0) = cuenta donde vive (como los «sobres» del BCR): meter resta de esa cuenta y sacar le devuelve. Sale en Resumen («Tus ahorros», con el total) y en Ajustes → Ahorros. Ojo: `sched` empieza con «s» pero sin guion, `savs()` filtra por `s-` |
| `x-…` | Ajuste de un gasto del Carro de Futari (`x-<id del gasto>`): `{ acc, hide }` |
| `sched` | Para el Worker: `{ warn, items: [{ n, e, d }], at }` = pagos que faltan (hasta 45 días). Lo reescribe la app solo si cambió (`syncSched`) |

`from` (`AAAA-MM`) = desde qué mes cuenta (no salen pagos de meses anteriores a cuando se agregó).

## Cálculos

- **Mes** (Resumen): ingresos (`t: 'i'`) − gastos (`t: 'g'`). Los pagos de tarjeta (`t: 'p'`) **no son gasto**: las compras
  con tarjeta ya cuentan el día de la compra; si no, se contarían dos veces. Se muestran aparte.
- «Te quedarían»: lo de arriba + ingresos fijos por recibir − préstamos y gastos fijos por pagar de este mes. Las tarjetas
  no se restan (sus compras ya están en los gastos).
- **«Puedes gastar» (1.68.0, lo pidió el dueño):** el número grande de Resumen, en cuanto alguna cuenta tiene saldo
  (`spendHero`). Antes el «te queda» del mes (ingresos − gastos) parecía plata disponible aunque fuera el ahorro. Ahora es
  saldo de las cuentas + **crédito libre** de las tarjetas con límite (`limit − deuda`, nunca negativo; el dueño pidió que
  sume), con una fila por cada una para ver cuánto se puede pasar por SINPE y cuánto solo con tarjeta («lo que uses lo pagas
  el …» = pago del corte que sigue). Los ahorros salen en una fila con candado, «No lo cuento para gastar». Debajo, lo
  que entró y se gastó en el mes, y «Si pagas lo que falta… podrías gastar» (Puedes gastar + ingresos fijos por recibir −
  préstamos y fijos por pagar). Sin saldo en ninguna cuenta sigue el resumen de antes con un botón para ponerlo.
- **Saldo de una cuenta** (`accBal`): `bal` (lo que tenía libre al ponerlo, `balTs`) + ingresos a esa cuenta − gastos y pagos
  de tarjeta con esa cuenta (movimientos con `at > balTs`, también los del Carro por `createdAt`) − lo metido + lo sacado de
  los ahorros con esa `acc` (líneas de `log` con `at > balTs`). Se pone o ajusta en la hoja de la cuenta (tocar la fila en
  Resumen o Ajustes → Cuentas): «lo que dice el banco como disponible, sin lo de los sobres». Si se guarda sin cambiar el
  número no se reinicia `balTs`. Vacío = sin saldo (no cuenta). Pagar la tarjeta con la cuenta baja la cuenta y sube el
  crédito libre: «Puedes gastar» no cambia.
- **Préstamo:** «Pagar» crea un gasto (categoría Préstamos) con `pay` y `abono`, y baja `bal` en el mismo lote. Borrar ese
  movimiento (o Deshacer) devuelve el `abono` al saldo. Faltan `ceil(bal / abono)` cuotas; si se termina, «🎉 ¡Terminaste…!»
  y pasa a «Pagados».
- **Tarjeta** (`cardState`): `cutK` = último corte (≤ hoy); deuda = `bal0 + cyc0` + compras con la tarjeta después de `balTs`
  − pagos después de `balTs`; ciclo = `cyc0` (si sigue el mismo corte que `cutAt`) + compras con fecha después de `cutK`;
  **del corte** (`stmt`) = deuda − ciclo (en 0, Deudas dice «✓ El último estado de cuenta ya está pagado · ₡… se cobran el
  <próximo corte>», 1.70.0; antes «Nada pendiente del corte», que confundía con lo del ciclo); fecha de pago `payK` = el día `due` del mes del corte si `due > cut`, si no el del
  mes siguiente. Al editar la tarjeta y cambiar «lo que debes del último corte» o «lo gastado desde el corte», se vuelve a
  empezar desde ese momento (`balTs`, `cutAt`).
- **Pagos de un mes** (`itemsFor(ym)`): préstamos con saldo (o pagados ese mes), fijos, y la tarjeta cuyo `payK` cae en ese
  mes (meses pasados: solo si hubo pago; meses futuros: «se sabe al corte»). Hecho = hay un movimiento con
  `pay.per === ym` (tarjeta: cuando ya no queda nada del corte).
- **Pendientes** (`pending`): del mes pasado, este y el siguiente, sin hacer, sin ingresos.

## Avisos

- **Campana** (`plataAlerts`, `alerts.js`): un aviso por pago que vence en `cfg.warn` días o menos (o vencido hace hasta 10),
  clave `plata-<k>-<id>-<mes>`, abre Mi plata → Pagos en ese mes. No sale en «Hoy».
- **Teléfono** (Worker **v26**, tipo `plata`, `?open=plata`): a las 9:00 lee `private/<uid>/plata/sched` de cada uno y avisa
  los pagos que vencen hoy, mañana o en `warn` días: «💼 Se acercan 2 pagos · 💳 Visa mañana · 💡 Internet en 3 días».
  Sin montos. Probado con `runSchedule(..., { dryRun: true })` contra el emulador. **Hay que pegar el Worker v26 en
  Cloudflare**; mientras tanto solo avisa la campana. `sched` lo pone al día la app cuando se abre: si pasa más de un mes
  sin abrir Futari, los pagos del mes siguiente al último que conoce no avisan.

## Respaldo

- Entra en el respaldo **a mano** (Ajustes → Respaldo: exporta e importa `PRIVATE`).
- **No** entra en el respaldo automático de cada noche (el Worker solo copia `couples/nosotros`, como los regalitos).
  `BACKUP_COLS` no cambió.

## Probado (1.63.0, emulador, 390×844)

- Primera vez (pasos para empezar), ingreso y gasto fijo, préstamo, tarjeta, gastos en efectivo y con tarjeta, formato
  de miles al escribir, pagar cuota (baja el saldo), Deshacer y borrar el pago (lo devuelve), pagar el corte de la
  tarjeta, presupuesto por categoría, días de aviso, Movimientos y su total por día, Deudas, tema claro + Scrapbook +
  letra grande, atrás de Android (`history.back()`), fila de la campana y que no salga en «Hoy».
- Con la segunda cuenta: no la ve en Más, sin avisos, y leer `private/<dueño>/plata` da `permission-denied`. Al dársela
  desde Administración le sale vacía.
- Solo en el teléfono: alto de pantalla y zonas seguras de iPhone con la pantalla fija, teclado numérico al escribir
  montos, el aviso de las 9:00 (necesita el Worker v26).

## Probado (1.64.0, emulador, 390×844)

- Cuenta nueva: la intro se abre sola; los 7 pasos con ingreso mensual + otro ingreso, cuentas (marcar y agregar), dos
  tarjetas con color (el formulario se vacía al agregar), préstamo, tres fijos, presupuesto sugerido (cuadra con lo libre)
  y guardar: crea `cfg`, 5 fijos, 2 tarjetas y 1 préstamo. Volver a abrirla desde Ajustes muestra «Ya tienes…». Atrás de
  Android retrocede un paso. Resumen con anillo y número que cuenta, fichas de pagos, barra apilada, tarjetas dibujadas y
  la hoja de Anotar. Consola sin errores.
- En el navegador de pruebas las transiciones iban muy lentas (se veían pantallas a medio pasar en las capturas); en el
  teléfono hay que confirmar que se ve fluido. También el desenfoque de vidrio y la letra Inter en iPhone.

## Probado (1.65.0, emulador)

- Con gastos de prueba: salen la tanqueada y la cuota que pagó Ana (completas, aunque una era a medias) y la gasolina rápida
  de Gastos; no salen la tanqueada que pagó Beto ni un almuerzo. Cambiar la cuenta de uno, ponerle la tarjeta por defecto
  (una tanqueada nueva sube la deuda de la tarjeta de ₡249.000 a ₡274.000; las de antes del saldo no), quitar uno y volver a
  contarlo, y apagar/prender (0 → 4 movimientos). Consola sin errores nuevos.

## Probado (1.66.0, emulador)

- Ahorros: crear uno con ₡440.000, sacar ₡60.000 (queda 380.000 y una línea en el historial), Deshacer (vuelve a 440.000),
  no deja sacar más de lo que hay, y sale en Resumen con el total.

## Probado (1.68.0, emulador, 390×844)

- Cuenta con ₡30.000, tarjeta de ₡250.000 debiendo ₡249.000 y Fondo de ₡440.000 en esa cuenta: Puedes gastar ₡31.000
  (₡30.000 + ₡1.000), el Fondo en la fila con candado. Gasto con débito de ₡5.000 → ₡26.000; meter ₡10.000 al Fondo →
  cuenta ₡15.000 y Fondo ₡450.000 («salió de Débito»); sacar ₡4.000 y Deshacer; compra de ₡800 con tarjeta → crédito
  ₡200; guardar la cuenta sin cambiar el número no la mueve; ajustar a ₡20.000; se puede escribir saldo 0. El subtítulo de
  Más dice «Puedes gastar ₡…». Consola sin errores nuevos.
- Ojo: Futari tiene una clase global `.lock` (fija a pantalla completa); por eso las filas usan `.mp-lk` y `.mp-cr`.

## Actualización sola (1.73.0, lo pidió el dueño)

- Dentro de Mi plata (y de Postulaciones) no salen la barra «Hay una versión nueva» ni Novedades: se recarga sola cuando
  hay versión nueva y no se está usando (sin la hoja ni la configuración guiada abiertas, sin escribir y 15 s sin tocar, o
  en segundo plano) y vuelve a Mi plata. Una sola vez por versión (`sessionStorage futari-silent`). Ver app.js (`APART`) y
  docs/POSTULACIONES.md.

## Pasar plata a la tarjeta y «con qué suelo pagar» (1.76.0, lo pidió el dueño)

- **Abonar cualquier monto** (`mpAbonar(id, add)`, usa `paySheet` con `draft.ab`): desde + → «A la tarjeta», el botón de
  Resumen «💳 Pasar plata a la tarjeta» (si se debe algo) y «Abonar» en cada tarjeta de Deudas. Montos rápidos: del corte,
  toda la deuda y «lo que tengo en <cuenta>»; `abPrev()` dice cómo van a quedar la cuenta y la tarjeta (avisa si no alcanza,
  no lo impide). Si queda algo del corte cuenta para ese pago; si no, para el que sigue (`abPer`). Es un movimiento `t: 'p'`
  de siempre.
- **Arreglo:** lo que se abona de más después de cubrir el corte baja lo del ciclo (`cycle` nunca pasa de la deuda). Antes
  decía «₡117.100 se cobran el…» debiendo ₡89.800.
- **Cuenta sugerida** (`usualAcc`): se aprende de los movimientos (no se guarda nada): la de ese mismo pago, la de esa
  categoría o la de todos los días; lo reciente pesa más. Una cuenta **sin saldo** cuando otras sí tienen casi no cuenta
  (`weakAcc`): era Efectivo, que salía elegido solo por ser la primera. Al elegir categoría cambia la cuenta, salvo que ya
  la haya tocado (`draft.accSet`) o esté editando. Las cuentas salen ordenadas por uso (`byUse`).
- **«Lo de siempre»** (`usualMovs`): gastos anotados 2 veces o más en 4 meses (misma nota, o misma categoría sin nota; sin
  los pagos fijos ni los «Ajuste»), hasta 6; un toque llena monto (el último), categoría, cuenta y nota.
- **Lo del carro** sin cuenta elegida sale con la primera cuenta con saldo (`mainAcc`), ya no con Efectivo.
- Probado en el emulador (390×844): los tres accesos, abono mayor que el corte, Deshacer, segundo abono, pasarse del saldo,
  dos tarjetas, sin tarjetas, sugerencias por categoría y en fijos, y editar sin que cambie la cuenta. Sin errores en consola.

## También (o solo) en Gastos de Futari (1.77.0, lo pidió el dueño)

- Al anotar un gasto: **¿Dónde lo anoto?** Solo aquí · En los dos · Solo Futari (`whereHTML`, `saveFut`). Siempre empieza en
  «Solo aquí» y no recuerda la última: lo de Mi plata es privado y no debe pasar a Futari sin querer.
- En Futari queda un gasto normal de `expenses` que pagó uno mismo (`spendFromPlata` de money.js, en el mismo lote): con su
  categoría de Futari (sugerida por `FUT_CAT`), cómo se divide (`debtTxt`) y sumado al viaje o la salida en curso. La hoja
  avisa que la pareja lo ve. El movimiento de aquí guarda `fut` = id del gasto; editar o borrar uno no cambia el otro
  (lo dice la hoja). Deshacer sí quita los dos.
- **Gasolina (⛽):** ya vuelve sola de Futari (`extMovs`), así que «En los dos» no crea otro movimiento: guarda la cuenta en
  `x-<id>`. «Solo Futari» la guarda con `hide: true`.
- Solo sale si la moneda de Futari es CRC (Mi plata es solo en colones).

## Pendiente / ideas

- Transferencias entre cuentas (de cuenta a tarjeta ya está, 1.76.0; entre cuentas, por ahora ajustar el saldo de cada una).
- Gráficos mes contra mes (como `money-charts.js`, pero con sus propios estilos).
- Pago mínimo de la tarjeta, intereses del préstamo calculados con la tasa.
- Importar el estado de cuenta o el aviso del banco (como el atajo de Gastos).
- Guía propia la primera vez y mencionarla en Novedades cuando se le dé a la pareja.
