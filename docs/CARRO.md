# Carro (`car.js`, pantalla `s-car`, desde 1.55.0)

Un solo carro de la pareja. Lo ven los dos. Solo el dueño tiene licencia. La idea principal: **no duplicar nada**. Lo que
se paga es un gasto normal en Gastos, los vencimientos salen en el calendario sin copiarse y los avisos usan la lista
única de `alerts.js`.

## Qué tiene (tanda 1)

- **Ficha:** marca, modelo, año, placa, color, combustible, litros del tanque, kilometraje (con su fecha) y **quién paga
  el carro** (`cfg.owner`, por defecto quien la crea). El dueño sale como «pagó» en cada gasto del carro y recibe los avisos.
- **Tanqueada** (`carFuel`): monto, litros y km opcionales, «Llené el tanque», quién pagó (el dueño), se divide (no,
  por defecto) y fecha. Se guarda en `expenses` con `cat: '⛽'`. Si el km es mayor que el de la ficha, la actualiza.
  Tiene Deshacer. Tocar una tanqueada abre el formulario de Gastos (`openExpense`); «Ver todas» abre Gastos filtrado por ⛽.
- **Préstamo** (`carLoan`): cuota, día de pago, cuotas en total y pagadas, «la de este mes ya está pagada», banco,
  saldo según el banco (opcional, solo se muestra) y «la cuota trae el seguro». **No calcula intereses** (lo decidió el
  dueño: el saldo exacto es el del estado de cuenta). «✅ Ya pagué la de <mes>» (`carPay`) crea el gasto (🚗, «Cuota del
  carro (N de M)») y suma la cuota, con Deshacer. Con la última, celebra.
- **Fechas que no se pueden olvidar:** marchamo (al crear la ficha se pone el 31 de diciembre), RTV, seguro y licencia.
  Desde 60 días antes sale «Pagado»/«Renovada» (`carDuePaid`): anota el monto (opcional) como gasto 🚗 y mueve la fecha al
  próximo vencimiento (+1 año, menos la licencia, que se pone a mano). No calculamos el mes de la RTV por la placa: se pone a mano.
- **El carro este mes:** total del mes partido en gasolina, cuota y lo demás (los reportes completos son la tanda 3).

## Mantenimiento (tanda 2, 1.56.0)

- **Plan** (`MAINT` en car.js): aceite y filtro (5.000 km / 6 meses), filtro de aire (15.000 / 12), rotación de llantas
  (10.000 / 6), alineamiento y balanceo (10.000 / 12), frenos (20.000 / 12), refrigerante (40.000 / 24), batería (36 meses)
  y cambio de llantas (50.000 / 60). Son valores típicos: tocar cada uno (`carMaint`) deja cambiar km y meses (0 = no se usa)
  o marcarlo «no aplica» (`cfg.plan.<clave> = { km, mo, off }`). Las claves están guardadas en los servicios: no cambiarlas.
- **Cuándo toca** (`maintState`): desde el último servicio que incluye esa cosa, lo que llegue primero entre km
  (`último km + intervalo − cfg.km`) y fecha (`fecha + meses`). `due` = ya toca, `soon` = ≤ 1.000 km o ≤ 30 días, `unknown`
  = sin registro (para que cuente, hay que anotar la última vez, aunque sea sin costo). Depende del km de la ficha: si no
  lo actualizan, el cálculo por km se atrasa.
- **Servicios** (`car/s-<ms>`, `carService`): qué se hizo (varias cosas del plan + «otra cosa»), fecha, km, taller (con
  los usados antes), costo, quién pagó y nota. El costo crea, cambia o borra su gasto (🚗, `car: { k: 'taller', sid }`,
  sin dividir); borrar el servicio borra el gasto, con Deshacer para los dos. El costo que se muestra es el del gasto
  (si lo editan en Gastos, se ve aquí).
- **Citas al taller** (`carAppt`): un plan de `events` para el dueño (`who`), título «🔧 Taller: <taller>», aviso 1 día
  antes por defecto, con `car: { items, other, shop, done }`. El Worker lo avisa como cualquier plan (no hubo que cambiar
  el Worker). Se edita desde el calendario. Cuando pasa la fecha, la tarjeta y la campana piden «anotar cómo fue» y el
  servicio sale con lo de la cita; al guardarlo, la cita queda con `car.done = <id del servicio>`.
- **Avisos** (campana, solo el dueño): lo que ya toca (si no hay una cita futura para eso) y las citas pasadas sin anotar.
  No van al teléfono (el Worker no lo calcula): si hace falta, sería otra tanda.

## Reportes y rendimiento (tanda 3, 1.57.0)

- **📊 Reportes** (`car-report.js`, `carReport()`, botón «Ver reportes» en «El carro este mes»): vista a pantalla
  completa como los gráficos de Gastos (usa `columns`, `table` y `MES` exportados de money-charts.js, colores `--viz-1`
  gasolina / `--viz-2` lo demás). No guarda nada.
  - Frases arriba: costo promedio al mes (costo real), rendimiento de las últimas 3 llenas y la próxima tanqueada.
  - **Mes a mes** (12 meses): «Costo real» reparte marchamo, RTV, seguro y licencia (`repKind` = `anual`) en los 12 meses
    desde que se pagan; «Lo que pagaron» los deja en su mes. Tocar una barra da el detalle por tipo.
  - **¿En qué se va?**: este mes / este año (con el costo por día) / desde el inicio, por tipo (gasolina, cuota, taller,
    anual, otros).
  - **Rendimiento**: km/L de cada tramo de tanque lleno a tanque lleno (`efficiency()`: km entre dos llenas ÷ litros
    echados después de la primera, las parciales cuentan; si a una del medio le faltan los litros, ese tramo se salta) y
    ₡ por km de los últimos 12 meses (`kmBetween`: lecturas del tablero de tanqueadas, servicios y ficha).
  - Tanqueadas del año (litros, precio promedio del litro) y préstamo (cuotas × monto: lo pagado y lo que falta; no es
    el saldo del banco).
- **Ojo:** una tanqueada sin litros ni km (por ejemplo la de «Anotar rápido» en Gastos) corta la cadena: el tramo
  siguiente no se calcula, porque no se sabe cuánta gasolina entró. Para el rendimiento, anotar desde Carro.
- **En Carro**: «Rinde X km/L · próxima aprox. el …» en Tanqueadas (`nextFuel()`: promedio de días entre las últimas 7
  fechas; hacen falta 3).
- **Aviso** (campana, dueño): si la última llena rindió 15 % menos que el promedio de las 5 anteriores (hacen falta 4
  tramos). Se quita solo con la siguiente llena.
- **Resumen del año** (summary.js): tarjeta «🚗 lo que les costó el carro · tanqueadas · km recorridos».
- Android: el botón atrás cierra los reportes (y desde ahora también los gráficos de Gastos: les faltaba `data-v="0"`).

## Conexiones

| Con | Cómo |
|---|---|
| Gastos | `expenses` con `car: { k, l?, km?, full?, n?, m? }`. `⛽ Gasolina` es categoría nueva de `EXPENSE_CATS` (no entra en el presupuesto de gustos). En «Anotar rápido», tocar ⛽ con el carro configurado pone de pagador al dueño y «nadie debe», salvo que lo cambiaran en esa hoja (`Q.setPaid` / `Q.setSplit`) |
| Calendario | `carItemsFor(día)` (kind `car`, puntito `--c-car`): vencimientos y la cuota de cada mes que falta pagar. Tocar lleva a Carro. En «Hoy» de Inicio no se repiten (ya salen como aviso) |
| Avisos | `carAlerts()` → `alerts.js`, solo para el dueño: vencimientos desde 30 días antes, cuota desde 3 días antes o atrasada |
| Teléfono | Worker v25 (`runSchedule`, 9:00, tipo `car`, `?open=car`): vencimientos 30/15/7/3/1/0 días antes y el día después; cuota 3/1/0 días antes y hasta 5 días atrasada. Lee `car/cfg` y `car/loan` (2 lecturas al día) |
| Respaldo | `car` en `COLLECTIONS` y en `BACKUP_COLS` del Worker |

## Datos

Colección `car`:
- `cfg` `{ brand, model, year, plate, color, fuel (super|regular|diesel|hibrido|electrico), tank, owner, km, kmAt, due: { marchamo, rtv, seguro, licencia }, by, at }`
- `loan` `{ cuota, day, total, paid, lastPaid ('AAAA-MM' de la última pagada), bank, ins, saldo, saldoAt?, by, at }`
- `s-<ms>` `{ kind: 'service', date, km, items[], other, shop, note, cost, expId, apptId, by, at }` (historial del taller)
- En `cfg`: `plan.<clave> { km, mo, off }`. En `events`: `car { items, other, shop, done }` (citas al taller).

La cuota que sigue = el mes después de `lastPaid` (`loanNext`), en el día `day` (o el último del mes). La misma cuenta está
en el Worker: si se cambia, cambiarla en los dos lados.

## Pendientes (tandas que vienen)

- **Carga inicial:** el dueño tiene su historial en otra app sin exportar. Plan acordado: «📥 Importar historial» (pegar
  texto que Claude arma desde capturas, vista previa editable, cada registro marcado como importado y «deshacer toda la
  importación»). Lo guarda la sesión del dueño, nunca Claude. Hacerlo después de la tanda 2.

## Probado (emulador, 14 dic 2026)

Ficha, tanqueada (km de la ficha se actualiza), «Ya pagué» con Deshacer, «Pagado» del marchamo (gasto + fecha al año
siguiente), avisos en la campana solo para el dueño, calendario (mes, día y semana), ⛽ rápido desde Gastos con la
pareja (queda pagado por el dueño, nadie debe), diseño de siempre y Scrapbook claro/oscuro en 390×844. Worker v25 con
`runSchedule(..., { dryRun: true })` del 11 dic al 22 ene: avisa los días esperados y solo al dueño.

Tanda 2 (1.56.0, emulador, 14 dic 2026): servicio con dos cosas, taller, costo y nota (gasto 🚗 sin dividir; «ya toca»
por km y por fecha bien calculado), cita futura (plan de Ana, aviso 1 día antes, sale en el calendario) y pasada («anotar
cómo fue» con lo de la cita; la cita queda cerrada), costo a 0 borra el gasto, borrar servicio + Deshacer restaura los dos,
apagar una cosa del plan, campana sin aviso de lo que ya tiene cita, Beto ve todo sin avisos. Diseño de siempre oscuro y
Scrapbook claro en 390×844.

Tanda 3 (1.57.0, emulador, 14 dic 2026): con 8 tanqueadas de prueba (sep–dic) el rendimiento de cada tramo coincide con
la cuenta a mano (480 km / 33 L = 14,55), próxima tanqueada (cada 17 días → 31 dic), km del año (5.320), seguro de 600
repartido en 50/mes en «Costo real» y completo en octubre en «Lo que pagaron», aviso de rendimiento bajo (y se quita),
detalle al tocar barras, atrás de Android cierra los reportes, Resumen del año, Scrapbook claro y el de siempre oscuro.

## Falta probar en el teléfono

Que el aviso de las 9:00 llegue (hay que **pegar el Worker v25 en Cloudflare**), y el teclado numérico de la hoja de
tanqueada en iPhone y Samsung.
