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

La cuota que sigue = el mes después de `lastPaid` (`loanNext`), en el día `day` (o el último del mes). La misma cuenta está
en el Worker: si se cambia, cambiarla en los dos lados.

## Pendientes (tandas que vienen)

- **Tanda 2:** plan de mantenimiento por km o tiempo (aceite, filtros, llantas, alineamiento, frenos, batería), citas al
  taller como planes del calendario (`events` con `carId`) e historial con taller, costo y nota.
- **Tanda 3:** pantalla «📊 Reportes» propia (mes, año, costo real por mes con marchamo/RTV repartidos entre 12, ₡/km,
  préstamo), rendimiento km/L, fecha aproximada de la próxima tanqueada (promedio de días entre tanqueadas), línea en el
  resumen del año y aviso si el rendimiento baja.
- **Carga inicial:** el dueño tiene su historial en otra app sin exportar. Plan acordado: «📥 Importar historial» (pegar
  texto que Claude arma desde capturas, vista previa editable, cada registro marcado como importado y «deshacer toda la
  importación»). Lo guarda la sesión del dueño, nunca Claude. Hacerlo después de la tanda 2.

## Probado (emulador, 14 dic 2026)

Ficha, tanqueada (km de la ficha se actualiza), «Ya pagué» con Deshacer, «Pagado» del marchamo (gasto + fecha al año
siguiente), avisos en la campana solo para el dueño, calendario (mes, día y semana), ⛽ rápido desde Gastos con la
pareja (queda pagado por el dueño, nadie debe), diseño de siempre y Scrapbook claro/oscuro en 390×844. Worker v25 con
`runSchedule(..., { dryRun: true })` del 11 dic al 22 ene: avisa los días esperados y solo al dueño.

## Falta probar en el teléfono

Que el aviso de las 9:00 llegue (hay que **pegar el Worker v25 en Cloudflare**), y el teclado numérico de la hoja de
tanqueada en iPhone y Samsung.
