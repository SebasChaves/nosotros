# Futari — guía para Claude

Futari (antes "Nosotros") es una app web personal para **una pareja**: dos cuentas, dos teléfonos
(uno **iPhone** y uno **Samsung Android**), instalada como PWA desde la pantalla de inicio.
Todo lo que ve el usuario está en **español**, con tono cercano ("tú" para cada uno, "ustedes" para los dos).

- Código: repositorio `SebasChaves/nosotros`, rama `main`.
- En vivo: https://sebaschaves.github.io/nosotros/ (GitHub Pages publica `main` tal cual, sin build).
- Datos: Firebase (Auth con correo y contraseña + Firestore), plan gratuito Spark.

Lee estos documentos antes de cambiar algo:

| Documento | Para qué |
|---|---|
| [docs/ARQUITECTURA.md](docs/ARQUITECTURA.md) | Cómo está armado el código, módulos y patrones; cómo agregar una pantalla |
| [docs/DATOS.md](docs/DATOS.md) | Firestore: colecciones, campos, fotos, reglas de seguridad |
| [docs/PRUEBAS.md](docs/PRUEBAS.md) | Emulador local con dos cuentas de prueba; qué solo se puede probar en el teléfono |
| [docs/PUBLICAR.md](docs/PUBLICAR.md) | Versiones, aviso de actualización, novedades y cómo publicar |
| [docs/RESPALDO.md](docs/RESPALDO.md) | Respaldos (deshacer, automático de cada noche, a mano), cómo recuperar algo borrado y qué hacer si algo falla |
| [docs/NOTIFICACIONES.md](docs/NOTIFICACIONES.md) | Avisos al teléfono y respaldo automático de cada noche: Worker de Cloudflare, cómo agregar un aviso, configuración |
| [docs/GASTOS.md](docs/GASTOS.md) | Gastos: anotar rápido, salidas, presupuesto, alcancías, aviso del banco y su tutorial |
| [docs/CARRO.md](docs/CARRO.md) | Carro: ficha, tanqueadas, préstamo, vencimientos (marchamo, RTV, seguro, licencia), conexión con Gastos y calendario, tandas pendientes |
| [docs/FLECHAS.md](docs/FLECHAS.md) | Juego Flechas (sorpresa del dueño): modos, regalo, generador, figuras 3D |
| [docs/FRUTA.md](docs/FRUTA.md) | Juego Pura fruta (combinar 3): motor, niveles, especiales, datos y calibración |
| [docs/PARADA.md](docs/PARADA.md) | Juego La parada (sorpresa del dueño, todavía sin regalar) |
| [docs/MIPLATA.md](docs/MIPLATA.md) | 💼 Mi plata: mini-app de finanzas personales del dueño (aparte de Gastos, con estilos y datos propios en `private/<uid>/plata`), préstamos, tarjetas, pagos y avisos |
| [docs/POSTULACIONES.md](docs/POSTULACIONES.md) | 🧭 Postulaciones: mini-app de búsqueda de trabajo del dueño (aparte, estilos propios «tablero de trabajo», datos en `private/<uid>/empleo`), recordatorios con campana propia, plantillas de correo, CV en archivo, IA para leer ofertas |
| [docs/VACACIONES.md](docs/VACACIONES.md) | Vacaciones del trabajo: saldo, acreditación, solicitudes, feriados; solo el dueño la ve hasta compartirla en Administración |
| [docs/ADVIENTO.md](docs/ADVIENTO.md) | Calendario de adviento (15 nov – 31 dic): casillas, llenarle casillas a la pareja, datos y avisos |
| [docs/PENDIENTES.md](docs/PENDIENTES.md) | Cosas pospuestas, ideas, servicios externos y trampas conocidas (iPhone/Android) |

## Flechas

Flechas ya **se regaló** (noviembre 2026): ya no es secreto y la pareja lo usa. Figuras y Mixto siguen en **BETA** hasta
que el dueño diga. Ver [docs/FLECHAS.md](docs/FLECHAS.md).

**Pura fruta** (1.5.0) es para los dos desde el principio (no es sorpresa). Su **ayuda disimulada** (1.7.2) no se
menciona en Novedades ni en la guía. Los tres juegos se administran en Administración → 🎮 Juegos (`admin-juegos.js`).

**La parada** (v56) es la nueva **sorpresa**: no la menciones en novedades ni en la guía hasta que el dueño la regale.
Los juegos sorpresa comparten `gifts.js` (regalo envuelto, `gates`). Ver [docs/PARADA.md](docs/PARADA.md).

**Vacaciones** (1.16.0) por ahora **solo la ve el dueño**: no la menciones en las notas de `version.json` hasta que se
comparta (Administración → Pruebas). Su paso de la guía ya filtra por `gate`. Ver [docs/VACACIONES.md](docs/VACACIONES.md).

**💼 Mi plata** (1.63.0, `plata.js` + `plata.css`) es una **app aparte** dentro de Futari para las finanzas personales del
dueño: **solo él la ve** (se le puede dar a la pareja en Administración → Pruebas, cada uno con sus datos) y sus datos son
privados (`private/<uid>/plata`). No la menciones en `version.json` ni en la guía, no la conectes con Inicio, «Hoy»,
Calendario, Buscador ni Gastos (excepciones, pedidas por el dueño en 1.65.0: lee los gastos del carro y la gasolina que
pagó él, sin copiarlos; y desde 1.77.0, también pedido por él, al anotar un gasto puede elegir guardarlo en los dos o solo en Gastos), y **no le apliques el look de Futari ni de Scrapbook**: tiene sus propios estilos (`.mp-`;
desde 1.64.0 «fintech oscuro», siempre oscuro, con letra Inter) y su configuración guiada (`plata-intro.js`).
Ver [docs/MIPLATA.md](docs/MIPLATA.md).

**🧭 Postulaciones** (1.71.0, `empleo.js` + `empleo.css`) es otra **app aparte**, como Mi plata, para la búsqueda de trabajo
del dueño: mismas reglas (solo él la ve hasta dársela en Administración → Pruebas; datos en `private/<uid>/empleo`, los
archivos del CV en `private/<uid>/empleocv`; sin mención en `version.json` ni en la guía; sin conexión con Inicio, «Hoy»,
la campana de Futari, Calendario ni Gastos). Tiene **su propia campana** (Agenda) y su look «tablero de trabajo» (claro,
`.ep-`, letra Geist): **no le apliques el de Futari, Scrapbook ni Mi plata**. Ver [docs/POSTULACIONES.md](docs/POSTULACIONES.md).

**Diseño «Scrapbook»** (1.35.0, Ajustes → Tu estilo → Diseño): el que eligió la pareja; cambia **toda la app**, con modo
claro y oscuro, y es para los dos. «El de siempre» sigue siendo el predeterminado y no se quita. **Pantallas nuevas:
revísalas también con Scrapbook** (claro y oscuro): usa las variables de siempre, así que casi todo se adapta solo. Ver
docs/ARQUITECTURA.md.

**Diseño «Mosaico»** (1.80.0): por ahora **solo lo ve el dueño** (se da a la pareja en Administración → Pruebas): no lo menciones en
`version.json` ni en la guía hasta que lo comparta. Pantallas nuevas: revísalas también con él (claro y oscuro). Ver docs/ARQUITECTURA.md.

**Bitácoras** (Administración → 📒 Bitácoras; antes de corregir un error que reporta el dueño, pídele que revise ahí Errores y Pasos, y en código nuevo usa `warn()` de core.js en los `return` que no hacen nada): sus mejoras no se anuncian en `version.json` ni en la guía (en
Novedades salen como «Mejoras y arreglos»). Lo que se guarda sí va siempre en el aviso de Ajustes (regla 7).

## Reglas que no se rompen

1. **Sin build ni dependencias.** HTML + CSS + JavaScript con módulos ES nativos. Firebase se carga del CDN
   `https://www.gstatic.com/firebasejs/11.0.2/...`. Nada de npm, bundlers ni frameworks en la app.
2. **Nunca pruebes contra los datos reales.** Usa el emulador (`?emu`, ver docs/PRUEBAS.md). La base real
   es de la pareja y la están usando a diario.
3. **Nunca pongas correos ni datos personales en el código**: el repositorio es público. Para identificar a
   alguien se usa su `uid` de Firebase (como `TESTERS` en `testing.js`). Las reglas reales con los correos
   viven solo en la consola de Firebase; `firestore.rules` del repo tiene correos de ejemplo.
4. **Cada publicación sube la versión** (`MAYOR.MENOR.ARREGLO`, p. ej. 1.0.1) en tres lugares (`app.js`, `sw.js`, `version.json`). Si no, los
   teléfonos no reciben el cambio ni el aviso. Ver docs/PUBLICAR.md.
4b. **Cosas nuevas visibles → también a la guía «✨ Lo nuevo en Futari»** (`tour.js`): agrega un paso en
   `NEW_BY_VERSION` con la siguiente versión de la guía y sube `TOUR_VERSION`, además de las notas de `version.json`.
   Las notas salen en «Novedades»; la guía lleva a cada pantalla y es lo que el dueño llama «el mensaje de lo nuevo».
   Arreglos chicos no necesitan paso. Ver docs/PUBLICAR.md.
4c. **Colección nueva** en `COLLECTIONS` (core.js) → agrégala también a `BACKUP_COLS` del Worker (respaldo automático).
5. **Todo módulo nuevo va en la lista `FILES` de `sw.js`** (si no, no funciona sin internet).
6. **Las funciones que se llaman desde `onclick="..."` deben exponerse** con `expose({ ... })`.
7. **Privacidad:** si se empieza a guardar un dato nuevo de uso (como en `tracking.js`), actualiza el aviso de
   Ajustes (`settings.js`, texto "Futari guarda…"). Los dos usuarios deben saber qué se registra.
8. **Contenido:** el juego de retos tiene un nivel atrevido pero **no se escribe contenido sexual explícito**;
   para eso existe el nivel "🔒 Solo nosotros", donde ellos escriben sus propias cartas.
9. **No escribas contraseñas ni crees cuentas reales** por el usuario. Las cuentas de prueba del emulador sí.
10. **Probar en tamaño de teléfono** (390×844 o el preset móvil) después de cada cambio visible, y revisar la
    consola del navegador.

## Cómo trabaja el dueño

- Pide cambios en lotes ("tandas"); proponle un plan corto antes de algo grande y luego hazlo completo.
- Prefiere que publiques al terminar (commit + push a `main`) y que confirmes que la versión ya está en vivo.
- Commits en español, con el correo noreply de GitHub del usuario
  (`git -c user.email="SebasChaves@users.noreply.github.com" commit ...`).
- Cuando algo solo se puede comprobar en un teléfono real (gestos de iOS, cámara de Android, etc.), dilo
  claramente en vez de darlo por probado.
