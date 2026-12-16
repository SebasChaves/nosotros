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
- Sí sale: el mosaico de Más (con su subtítulo «Diciembre: te quedan ₡…») y **una fila en la campana** cuando un pago se
  acerca (`plataAlerts`, aprobado por el dueño). El aviso al teléfono no lleva montos.
- **Bitácoras:** la raíz de la mini-app lleva `data-nolog`; `tracking.js` anota de sus toques solo el nombre de la función
  (`mpPay()`), nunca montos ni textos. El tiempo en la pantalla sí se cuenta (`plata` en Estadísticas). Está en el aviso de
  Ajustes («Futari guarda…»).
- **Estilos propios** (`plata.css`): todo colgado de `#s-plata` con prefijo `.mp-` y variables `--mp-*`; no usa `.glass`,
  `.btn`, `h1`/`h2`, `openSheet`, `ask`, `toast` ni `undoBar` de Futari. Tiene su hoja (`#mpSheet`), su mensaje con
  Deshacer (`#mpToast`), su encabezado («‹ Futari» para salir) y su barra de abajo (Resumen · Movimientos · + · Pagos ·
  Deudas; Ajustes en el ícono de arriba). Oscuro, o claro si Futari está en tema claro (`.mp-light`). Scrapbook no la toca
  (el selector con `#s-plata` gana). `data-pi="no"`: el decorador de iconos no cambia sus emojis.
- La sección es `position: fixed` a pantalla completa (tapa la barra de Futari y el botón de «Salimos»). El «Tamaño de
  letra» de Futari se aplica al cuerpo y a la hoja, no al contenedor fijo.
- **Atrás de Android:** hay un botón Volver escondido (`.topbar.mp-ghost`, `mpBack()`): cierra la hoja, luego vuelve a
  Resumen y luego sale a Más.

## Datos (`private/<uid>/plata/<id>`)

| id | Qué es |
|---|---|
| `cfg` | `{ cats: [{id,e,n,b}], incs: [{id,e,n}], accs: [{id,e,n}], warn }` — categorías de gasto (b = tope del mes), de ingreso, cuentas y días de aviso. Si no existe, valen las de fábrica (`CATS0`, `INCS0`, `ACCS0`, 3 días) |
| `m-…` | Movimiento `{ t, amt, cat, acc, date, note, pay?, abono?, at, editedAt? }`. `t`: `g` gasto, `i` ingreso, `p` pago de tarjeta. `acc`: id de una cuenta de `cfg.accs` o de una tarjeta (`c-…`). `pay = { k: 'l'|'c'|'f', id, per: 'AAAA-MM' }` si salió de «Pagar» |
| `l-…` | Préstamo `{ n, e, bal, orig, cuota, abono, day, from, at }`. `bal` = saldo hoy; `abono` = lo que baja el saldo cada cuota (sin intereses ni seguros; vacío = la cuota) |
| `c-…` | Tarjeta `{ n, e, cut, due, limit, bal0, cyc0, cutAt, balTs, from, at }` |
| `f-…` | Fijo `{ t: 'g'|'i', n, e, amt, day, cat, acc, from, at }` (salario, alquiler, internet…) |
| `sched` | Para el Worker: `{ warn, items: [{ n, e, d }], at }` = pagos que faltan (hasta 45 días). Lo reescribe la app solo si cambió (`syncSched`) |

`from` (`AAAA-MM`) = desde qué mes cuenta (no salen pagos de meses anteriores a cuando se agregó).

## Cálculos

- **Mes** (Resumen): ingresos (`t: 'i'`) − gastos (`t: 'g'`). Los pagos de tarjeta (`t: 'p'`) **no son gasto**: las compras
  con tarjeta ya cuentan el día de la compra; si no, se contarían dos veces. Se muestran aparte.
- «Te quedarían»: lo de arriba + ingresos fijos por recibir − préstamos y gastos fijos por pagar de este mes. Las tarjetas
  no se restan (sus compras ya están en los gastos).
- **Préstamo:** «Pagar» crea un gasto (categoría Préstamos) con `pay` y `abono`, y baja `bal` en el mismo lote. Borrar ese
  movimiento (o Deshacer) devuelve el `abono` al saldo. Faltan `ceil(bal / abono)` cuotas; si se termina, «🎉 ¡Terminaste…!»
  y pasa a «Pagados».
- **Tarjeta** (`cardState`): `cutK` = último corte (≤ hoy); deuda = `bal0 + cyc0` + compras con la tarjeta después de `balTs`
  − pagos después de `balTs`; ciclo = `cyc0` (si sigue el mismo corte que `cutAt`) + compras con fecha después de `cutK`;
  **del corte** (`stmt`) = deuda − ciclo; fecha de pago `payK` = el día `due` del mes del corte si `due > cut`, si no el del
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

## Pendiente / ideas

- Saldo por cuenta (cuánto hay en cada cuenta, transferencias entre cuentas).
- Gráficos mes contra mes (como `money-charts.js`, pero con sus propios estilos).
- Pago mínimo de la tarjeta, intereses del préstamo calculados con la tasa.
- Importar el estado de cuenta o el aviso del banco (como el atajo de Gastos).
- Guía propia la primera vez y mencionarla en Novedades cuando se le dé a la pareja.
