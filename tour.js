// Guía de bienvenida: aparece la primera vez que cada uno entra (y se puede repetir desde Ajustes).
import { $, S, esc, icon, expose, go, write, ref, profile, myName, uid, gateOn } from './core.js';
import { setDoc } from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-firestore.js';

const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone;
const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent);

// Versión de la guía: si alguien ya vio una anterior, le sale una vez «Lo nuevo» (NEW_STEPS) en vez de la completa.
const TOUR_VERSION = 48;
const PET = { screen: 's-home', tab: 'home', emoji: '🐣', title: 'Su mascota',
  text: 'Adopten un huevo en Inicio. Come cada día que <b>los dos</b> hacen algo en Futari:', list: ['Nace a los 3 días y crece hasta leyenda 👑', 'Si un día no come se pone triste, pero no pierde lo que creció', 'Ganan monedas 🪙 para comprarle ropa y detalles', '4 juegos para competir por el récord'] };
const SNAPS = { screen: 's-home', tab: 'home', emoji: '📸', title: 'Historias',
  text: 'Fotos rápidas para tu pareja, con texto encima si quieres. Duran 24 horas.', list: ['Se toman con la cámara de Futari, al instante', 'Reaccionen con ❤️😂😍🥺🔥, escríbanse en el chat de abajo o respondan con otra foto', 'Guarden en Momentos las que quieran conservar (con la conversación)'] };
const GUESS = { screen: 's-home', tab: 'home', emoji: '🔮', title: '¿Qué respondería tu pareja?',
  text: 'Cada día una pregunta con 4 opciones: respondes por ti y adivinas qué eligió tu pareja. Cuando responden los dos, se ve quién acertó (y la mascota gana monedas).' };
const WEEK = { emoji: '📊', title: 'Su semana', text: 'Los domingos en la noche les llega el resumen de la semana: días juntos, corazones, fotos y cómo les fue comparado con la semana anterior.' };
const NOTIFS = { emoji: '🔔', title: 'Notificaciones',
  text: 'Actívalas en <b>Ajustes → Notificaciones</b> y Futari te avisa aunque esté cerrada:', list: ['Cuando tu pareja te manda algo', 'Tus recordatorios, a su hora', 'En la noche, si la racha o la mascota están en peligro', 'Tú eliges qué avisos recibir'] };
const GESTURES = { emoji: '👆', title: 'Atajos', text: 'Para moverte más rápido:', list: ['Desliza a los lados para cambiar de pestaña', 'Arrastra hacia abajo las ventanas para cerrarlas', 'En Android, el botón atrás cierra ventanas y regresa', 'Mantén presionado el ícono de Futari para mandar una historia o anotar un gasto (Android)'] };

const CRAVINGS = { screen: 's-cravings', emoji: '🍓', title: 'Antojos',
  text: '¿Se te antojó algo? Pídeselo a tu pareja en dos toques:', list: ['😌 Cuando se pueda o 🔥 ¡Ya! (le llega un aviso llamativo)', 'Quien lo cumple puede mandar una foto de prueba 📸 y gana monedas para la mascota', '«Algún día»: antojos sin prisa que pasan al calendario', 'Ruleta para cuando no saben qué comer'] };
const GASTOS = { emoji: '💸', title: 'Gastos, en 3 segundos',
  text: '¿Gastan mucho en comida, salidas y fiestas? Ahora anotar es el monto y un toque:', list: ['«+ Anotar gasto» en Inicio, o mantén presionado el ícono (Android)', '🎉 «Salimos»: todo lo de una salida junto, con límite', '📊 Presupuesto de la semana con termómetro y 🐷 alcancías', 'En Gastos → 📖 «Cómo funciona» está la guía con ejemplos'] };
const MENU = { screen: 's-more', tab: 'more', emoji: '🧩', title: 'Tu menú',
  text: 'Arma tu barra de abajo con lo que más usas: en <b>Ajustes → Tu menú</b> eliges hasta 4 secciones para la barra, el orden de todo y qué esconder de Más. Cada uno tiene el suyo.' };

// Lo nuevo de la guía 5 (noviembre 2026)
const EASIER = { emoji: '👉', title: 'Más fácil en el día a día', list: ['Deslicen una fila: a la derecha marca (Súper, Recordatorios, Bucket list) y a la izquierda borra', 'Al borrar ya no pregunta «¿Seguro?»: abajo sale «Deshacer» unos segundos', 'Momentos, notas sin leer y cupones ahora se pueden editar', 'En Ajustes → Apariencia: letra Normal, Grande o Más grande'],
  text: 'Pequeños cambios para hacer todo más rápido:' };
const CHAT = { screen: 's-moments', tab: 'moments', emoji: '💬', title: 'Historias con chat',
  text: 'Las instantáneas ahora se llaman <b>Historias</b>, y cada una tiene un chat abajo para contestarse. Al otro le llega un aviso y, si guardan la historia en Momentos, la conversación queda en la nota.' };
const COOKED = { screen: 's-recipes', emoji: '📸', title: 'Recetas que hicieron',
  text: 'En cada receta toquen <b>«📸 La hicimos»</b> (o terminen el modo cocina) y guárdenla con foto:', list: ['La foto pasa a ser la imagen de esa receta', 'En la pestaña «Las que hicimos» están todas, con fecha y nota', 'Y ven cuál es la que más repiten'] };
const TRAVEL = { screen: 's-trips', emoji: '🗺️', title: 'Viajes, de principio a fin',
  text: 'Arriba hay una vista nueva, <b>«Por conocer»</b>, para los lugares a los que quieren ir algún día (con votos, filtros y una ruleta). Y cada viaje ahora tiene:', list: ['💡 Ideas y ✅ Antes de salir (con aviso 30, 7 y 1 día antes)', '🎫 Reservas que se ven sin internet', '🌦️ Clima del destino y sugerencias para la maleta', '💱 Gastos en otra moneda y 🐷 su alcancía', '📔 Diario y resumen para guardar en Momentos'] };
const VACATIONS = { screen: 's-cal', emoji: '🏖️', title: 'Vacaciones en el calendario',
  text: 'En «+ Agregar» → <b>Vacaciones o días libres</b>: desde y hasta, de quién, color y nota.', list: ['Se ven como barras de color en el mes', 'Si los dos están libres a la vez, les dice cuántos días coinciden', 'Desde ahí arman un viaje con esas fechas', 'En Inicio, la cuenta regresiva'] };

const FRUTA = { screen: 's-fruta', emoji: '🍍', title: 'Pura fruta: juego nuevo',
  text: 'Junten 3 o más frutas tropicales iguales (toquen una y la de al lado, o deslicen el dedo). Está en Más y en los juegos de su mascota:', list: ['4 en línea → 🔪 machete · L o T → 🥥 coco explosivo · 5 en línea → 🌺 flor · cuadrito → 🦜 lapa', 'Junten dos especiales para un efecto gigante', '100 niveles con hojas, piedras, bejucos y piñas que bajar', 'Reto del día y duelos entre los dos; las monedas van para su mascota'] };

const CALNOTIF = { screen: 's-cal', emoji: '🔔', title: 'El calendario ya avisa',
  text: 'Al anotar un plan elijan <b>Avisar al teléfono</b>: 1 hora antes, 15 minutos, a la hora o 1 día antes.', list: ['Le llega a quien es el plan (los dos o solo uno)', 'Sin hora: avisa ese día a las 8 a. m.', 'Cuando uno anota o cambia un plan de los dos, al otro le llega un aviso', 'Se apaga en Ajustes → Notificaciones → 📅 Planes del calendario'] };

const PHOTOSAVE = { screen: 's-gallery', emoji: '⬇️', title: 'Bajar sus fotos al teléfono',
  text: 'En Momentos → <b>Galería</b> → «⬇️ Bajar fotos»: todas juntas o por año, en un archivo .zip con la fecha y el nombre de cada momento.', list: ['Para una sola: ábranla en grande y toquen «⬇️ Guardar»', 'En el iPhone sale el menú de compartir: «Guardar imagen» la manda a Fotos', 'En Android queda en Descargas'] };

const ADVENT = { screen: 's-advent', emoji: '🎄', title: 'Calendario de adviento',
  text: 'Del 1 al 24 de diciembre, cada uno abre una casilla por día hasta Nochebuena. Está en Inicio y en Más:', list: ['Desde ya, llénale casillas a tu pareja con una nota, un cupón, una foto o un plan', 'No lo verá hasta que abra ese día; solo sabrá que hay algo tuyo 💝', 'Las que nadie llene traen un reto, una pregunta o un plan navideño', 'Cada casilla abierta le da monedas a su mascota'] };

const ALERTS = { screen: 's-home', tab: 'home', emoji: '🔔', title: 'Campana de avisos',
  text: 'Arriba en Inicio está la <b>campana</b>: junta todo lo que te espera y dice de dónde viene cada cosa.', list: ['Notas, cupones, votos, historias, antojos, el quiz y los juegos', 'Toca un aviso y te lleva directo a donde está', 'En Más, las secciones con algo pendiente suben al principio y dicen qué es'] };

const REGALITOS = { screen: 's-advent', emoji: '🎁', title: 'Regalitos del adviento',
  text: 'En el calendario de adviento → <b>🎁 Regalitos</b>, cada uno planea un regalito físico por día para el otro:', list: ['Qué es, precio, dónde comprarlo y si ya está comprado o envuelto (solo lo ves tú)', 'Ideas dentro del rango que acuerden y lista de compras por tienda', 'Una pista de dónde lo escondiste, que tu pareja ve al abrir la casilla', 'Reacciones, foto del regalito y su favorito'] };

const SORPRESA = { screen: 's-home', tab: 'home', emoji: '⚡', title: 'Momento sorpresa y racha',
  text: 'Cada día, a una <b>hora sorpresa</b> entre las 10:00 y las 21:00, les llega un aviso a los dos:', list: ['Tienen 10 minutos para subir una foto de lo que están haciendo', 'La de tu pareja se ve cuando subes la tuya', 'Toca la 🔥 racha en «Hoy»: a los 3, 7, 14, 30… días seguidos su mascota gana monedas', 'En Momentos, el botón 🌳 abre su árbol de recuerdos: cada momento es una hoja o una flor'] };
const DIARIO = { screen: 's-diary', emoji: '📖', title: 'Diario y Liga del mes',
  text: 'En Más hay dos secciones nuevas:', list: ['📖 Diario de los dos: una línea cada noche sobre cómo estuvo tu día; la de tu pareja se lee cuando escribes la tuya', '🏆 Liga del mes: el reto del día de los juegos, el momento sorpresa y el diario dan puntos', 'Quien gane el mes recibe un cupón del otro para elegir el plan del fin de semana 🏆'] };

const MEJENGAS = { screen: 's-mejengas', emoji: '⚽', title: 'Mejengas',
  text: 'En Más → <b>Mejengas</b> están los partidos con marcador en vivo:', list: ['Agenden la mejenga: sale en el calendario y en «Hoy»', 'Durante el partido, quien está en la gradería lleva el marcador: +1 por equipo, cronómetro y momentos', 'Cada gol tiene su animación, y el golazo del jugador una especial', 'Al final: resultado, calificación, jugada de la noche, foto, estadísticas y logros'] };

const REGALITOS2 = { screen: 's-advent', emoji: '🎁', title: 'Regalitos: más funciones',
  text: 'En el calendario de adviento → <b>🎁 Regalitos</b>:', list: ['Los 24 días de un vistazo, el paso «📍 Escondido» con nota de dónde lo dejaste y pasar un regalito a otro día', 'Presupuesto total, días especiales ⭐ con su propio rango, tipo de regalito, enlace y foto del producto', 'Una pista para la noche anterior 🔮 y, al abrir la casilla, apostar qué crees que es', '«🎉 ¡Lo encontré!» con foto: dice cuánto tardaste y queda en el álbum'] };
const CONTADOR_DIS = { screen: 's-home', emoji: '📸', title: 'Diseños del contador',
  text: 'En Ajustes → Tu estilo → Foto del contador eligen cómo se ve su foto en Inicio:', list: ['📱 Vertical: la foto entera y alta, ideal para fotos verticales', '📸 Polaroid, ◧ Lado a lado o ⚪ Círculo (el más compacto)', '🖼️ Fondo sigue siendo el de siempre', '✂️ «Ajustar la foto» toma la forma del diseño que elijan'] };
const PELIS2 = { screen: 's-shows', emoji: '🍿', title: 'Pelis y series renovada',
  text: 'Todo lo nuevo en su lista de pelis:', list: ['▶️ Tráiler, duración y géneros en cada una (y las plataformas se actualizan solas)', '🔥 «Me muero por verla»: si la marcan los dos, va primero en «¿Qué vemos hoy?»', '🤫 Nota a ciegas: ves la nota y el comentario del otro cuando pones la tuya', '🔎 Busquen, ordenen y filtren por plataforma; ✨ Sugerencias según lo que han visto', '📺 Les avisa el día que sale un capítulo nuevo, y en el Resumen del año sale su peli y serie del año'] };
const CARRO = { screen: 's-car', emoji: '🚗', title: 'Su carro en Futari',
  text: 'En Más → <b>Carro</b>:', list: ['⛽ Anoten cada tanqueada (monto y, si quieren, litros y kilometraje)', '🏦 La cuota del préstamo: avisa antes del día de pago y cuenta cuántas faltan', '📅 Marchamo, revisión técnica, seguro y licencia: salen en el calendario y avisan antes de vencer', '💸 Todo queda también en Gastos, pagado por el dueño del carro y sin dividir (se puede cambiar en cada uno)'] };
const TALLER = { screen: 's-car', emoji: '🔧', title: 'Mantenimiento del carro',
  text: 'En Carro → <b>🔧 Mantenimiento</b>:', list: ['🛢️ Les dice cuándo toca el aceite, los filtros, las llantas, los frenos y la batería (por kilómetros o por tiempo, lo que llegue primero)', '📅 Agenden la cita al taller: sale en el calendario y avisa antes', '📋 Después de la cita anotan qué se hizo, el taller y el costo, y queda en el historial (y el costo en Gastos)', '✏️ Toquen cada cosa para ajustar cada cuánto se hace según el manual'] };
const CARREP = { screen: 's-car', emoji: '📊', title: 'Reportes del carro',
  text: 'En Carro → <b>📊 Ver reportes</b>:', list: ['🚗 Cuánto les cuesta el carro al mes de verdad (marchamo, RTV y seguro repartidos en el año)', '⛽ Cuánto rinde (km por litro) y cuánto les cuesta cada kilómetro', '⏳ Más o menos cuándo toca la próxima tanqueada', '🏦 Cuánto llevan pagado del préstamo y cuánto falta', '📖 Y en el Resumen del año sale lo que costó el carro'] };
const CARRO4 = { screen: 's-car', emoji: '🚗', title: 'El Carro, mejorado',
  text: 'Novedades en Carro:', list: ['⛽ En la tanqueada pongan el monto y el precio del litro: los litros salen solos (o al revés)', '📷 Pónganle el logo o una foto al carro', '📏 Comparen cuánto rinde con el manual y con carros del mismo tipo (y en km por galón si prefieren)', '💡 Si una llena rinde mucho menos, Futari les dice qué puede ser', '📊 Reportes más completos para quien paga el carro: cuánto cuesta al mes con todo, precio del litro, gasolineras y más'] };
const VIAJES2 = { screen: 's-trips', emoji: '✈️', title: 'Viajes, mejor armado',
  text: 'Mientras planean y cuando ya están allá:', list: ['📍 De viaje, el Plan se abre en el día de hoy, con el clima de cada día y las reservas (llegada al hotel, el carro, tours) en su hora', '✏️ Toquen una actividad para cambiarla de día, de hora o ponerle un lugar que se abre en el mapa', '🧳 La maleta puede ser de los dos o de cada uno, con filtro «Lo mío»', '💸 Lo que anotan rápido en Gastos se suma solo al viaje en curso', '🗺️ Sus viajes salen en Nuestro mapa y el calendario abre el plan de ese día'] };
const VIAJEPRESU = { screen: 's-trips', emoji: '🧾', title: 'Repartan el presupuesto del viaje',
  text: 'En cada viaje, en la pestaña 💸, anoten en qué piensan gastar:', list: ['🏨 Hospedaje, 🍽️ comida, 🚗 transporte, 🎟️ paseos… cada cosa con su monto y una nota', 'Ven cuánto les falta por repartir o si se pasan del presupuesto', 'Hospedaje y vuelos muestran al lado lo que ya reservaron', 'Si no tenían presupuesto, la suma puede ser el presupuesto'] };
const MASFACIL = { screen: 's-more', tab: 'more', emoji: '🧭', title: 'Más, más fácil',
  text: 'Encontrar una sección ahora es más rápido:', list: ['📂 Las secciones están por grupos: Nosotros, Planes, Día a día, Recuerdos y Juegos. Toquen el título para cerrar los que no usan', '🕘 Arriba salen las que abrieron hace poco', '🔎 El buscador de arriba entiende otras palabras: «gasolina» lleva a Carro, «plata» a Gastos', '🔔 Lo que tiene pendientes sigue saliendo primero'] };
const BORROSA = { screen: 's-moments', emoji: '🙈', title: 'Fotos borrosas',
  text: 'Para las fotos que no se tienen que ver tan fácil:', list: ['Al subir un momento, la foto del día o una historia, marquen «🙈 Foto borrosa»', 'Se ve desenfocada en toda la app; al abrirla, «👁️ Ver» la muestra (y al cerrarla vuelve a quedar borrosa)', 'Con cualquier foto ya subida: ábranla y toquen «🙈 Poner borrosa» (o «Quitar borroso»)'] };
const REGALITOS4 = { screen: 's-advent', emoji: '🧺', title: 'Regalitos atrasados',
  text: 'En <b>🎁 Regalitos</b>, si te quedó alguno sin dar:', list: ['⏳ Arriba salen los que te quedaron pendientes', '🔗 Con un toque se los das hoy, junto con el de hoy: los marcas todos de una vez', '🤝 Si alguno ya se lo diste en la mano, lo marcas ahí mismo'] };
const REGALITOS3 = { screen: 's-advent', emoji: '🔗', title: 'Regalitos: cambiar y juntar días',
  text: 'Al tocar un regalito en <b>🎁 Regalitos</b>:', list: ['«↔️ Cambiar de día»: si lo compraste para hoy y lo quieres dar mañana, se intercambian', '«🔗 Dárselo junto con otro»: si un día no se ven, le das los dos el día siguiente', 'Arriba te pregunta si tu pareja ya lo encontró: «🎉 Ya lo encontró» o «🤝 Se lo di en la mano»'] };
const TOQUE = { screen: 's-home', tab: 'home', emoji: '💓', title: 'Toque',
  text: 'En la tarjeta <b>Hoy</b>, debajo de «Pensando en ti»:', list: ['💓 Latido, 🤗 abrazo, 😘 beso y 🥺 te extraño, cada uno con su vibración y su animación', 'Si los dos se mandan uno en el mismo minuto: «🔥 ¡Se pensaron al mismo tiempo!»', 'En Android también vibra el aviso; en iPhone sale la animación'] };
const LEJOS = { screen: 's-home', tab: 'home', emoji: '🛫', title: 'Modo lejos',
  text: 'Cuando uno se va unos días, toca <b>«🛫 ¿Te vas unos días?»</b> en Inicio:', list: ['A los dos les sale cuánto falta para volver a verse', 'La hora de cada uno si está en otro país', '☀️ Buenos días y 🌙 buenas noches de un toque, y la foto del día de los dos', 'Se apaga sola cuando vuelves'] };
const PET2 = { screen: 's-pet', emoji: '🐾', title: 'Su mascota se renovó',
  text: 'Tiene dibujo nuevo y ahora la cuidan ustedes:', list: ['🍖 Denle de comer desde su despensa (cada semana tiene una favorita)', '🤲 Pásenle el dedo encima para acariciarla', '💌 Lleva recados entre ustedes', '🎒 Sáquenla de paseo: vuelve con postales, stickers y cosas raras', '🏠 Decoren su casita (más de 70 cosas) y cumplan las misiones del día'] };
const DISFRAZ = { screen: 's-pet', emoji: '🦖', title: 'Disfraces',
  text: 'En la tienda de su mascota → <b>Ropa → Disfraz</b>:', list: ['Con un disfraz parece otro animal: los 10 de siempre, unicornio y dinosaurio', 'La ropa se le sigue viendo encima', 'Se quita cuando quieran desde la Casita'] };
const SUGERENCIA = { screen: 's-home', emoji: '💡', title: 'Una canción para hoy',
  text: 'En «Para hoy» → Canción del día:', list: ['💡 Futari les sugiere una canción según lo que les gusta (sus artistas, dedicatorias y canciones del día)', '🎵 «Es mi canción de hoy», ＋ a la playlist u 🔄 otra', '✂️ Y en Ajustes → Tu estilo pueden acomodar la foto del contador: moverla, acercarla y cambiar su intensidad'] };
const MUSICA = { screen: 's-music', emoji: '🎵', title: 'Su playlist suena más',
  text: 'En Más → <b>Su playlist</b>:', list: ['▶ «Escuchar todas»: los adelantos seguidos, sin salir de Futari', '💌 Todas sus dedicatorias, con reacciones y «responder con otra canción»', '🎮 Adivina la canción: 5 segundos y eligen cuál es (da monedas a la mascota)', '🎵 La canción del día, en «Para hoy» de Inicio', '📸 Pónganle canción a un momento o a un viaje'] };
const INICIO2 = { screen: 's-home', emoji: '🏠', title: 'Inicio más ordenado',
  text: 'Menos scroll para lo de todos los días:', list: ['📸 Las historias son circulitos arriba', '💞 El contador y su mascota van juntos', '✅ «Para hoy»: ánimo, pregunta, ¿Qué respondería?, foto y reto en filas; toquen una para responder ahí mismo', '👉 Abajo, «Más para ustedes»: deslicen de lado para ver gastos, ideas, la liga y lo que viene', 'En Ajustes → Tu Inicio siguen eligiendo qué se ve'] };
const UNOAUNO = { screen: 's-home', tab: 'home', emoji: '📌', title: '«Para hoy», una cosa a la vez',
  text: 'Para que no se les olvide nada, en Inicio:', list: ['👉 Lo siguiente que te falta sale ya abierto: ánimo, pregunta, ¿Qué respondería? y foto', '⏭️ Al terminar una sale la otra, o toca «Dejar para después»', '✅ Lo que ya hiciste se junta en una línea; tócala para verlo', '🔔 En la noche, un aviso te dice qué te falta (se apaga en Ajustes → Notificaciones)'] };
const APRENDE = { screen: 's-settings', emoji: '🧠', title: 'Futari aprende de ustedes',
  text: 'En Ajustes → <b>🧠 Lo que Futari sabe</b>:', list: ['🔔 Avisos a tu hora: el adviento, la racha y el diario llegan cuando sueles usar la app', '💬 Que salgan más de las preguntas que más disfrutan', '🏠 Inicio ordenado por lo que más tocas', '✨ Nueva tarjeta «Para ustedes» con ideas de restaurantes, recetas, pelis y citas', 'Todo viene apagado (menos las ideas) y se puede borrar'] };
const ADIVINA = { screen: 's-home', emoji: '🔮', title: '«¿Qué respondería?» creció',
  text: 'En Inicio, en «¿Qué respondería tu pareja?»:', list: ['📚 230 preguntas que ya no se repiten', '😂 Reaccionen a lo que eligió el otro y coméntenlo', '✍️ Escríbanse preguntas con sus propias opciones', '🔄 «Otra pregunta» si no les gusta la de hoy, y pueden cambiar su respuesta 10 minutos mientras el otro no responde', '★ En «Aciertos» pueden buscar, guardar favoritas y ver sus días perfectos'] };
const PREGUNTA = { screen: 's-home', emoji: '💬', title: 'La pregunta del día creció',
  text: 'En Inicio, en la pregunta del día:', list: ['📚 Casi 300 preguntas: ya no se repiten hasta que respondan todas', '😂 Reaccionen a la respuesta del otro y coméntenla', '✍️ «Hazle una pregunta»: escríbanse preguntas; le saldrán al otro como pregunta del día', '🔄 «Otra pregunta» si no les gusta la de hoy', '🕰️ Al año, la misma pregunta vuelve con lo que dijeron aquella vez', '★ En «Anteriores» pueden buscar y guardar favoritas'] };
const AUTO = { screen: 's-settings', emoji: '✨', title: 'Futari se acomoda a ti',
  text: 'En Ajustes → <b>Tu menú → Se acomoda solo</b> (viene apagado):', list: ['📋 «Más» puede ordenarse solo por lo que más abres', '⚡ Una tarjeta en Inicio con accesos rápidos a lo que más usas', '🕐 Y que cambien según la hora: de mañana, de tarde y de noche', '🔒 Lo aprende tu teléfono y no se sube a ningún lado', '⚙️ Además, Ajustes ahora está por apartados: menos scroll'] };
const AIRBNB = { screen: 's-trips', emoji: '🏨', title: 'Agregar su Airbnb es más fácil',
  text: 'En cada viaje, <b>🏨 Estadía → Guardar opción</b>:', list: ['📋 Peguen el correo de confirmación o el enlace de Airbnb y se llenan solos el nombre, las fechas, el total, el código y la dirección', '📅 Cada estadía tiene sus fechas: un viaje puede tener dos o más Airbnb, y Futari les dice si les falta alguna noche', '💸 Al marcar «Reservamos esta», el total va al presupuesto del viaje y la reserva queda en 🎫 Reservas', '📲 En Android también pueden compartir el alojamiento desde la app de Airbnb a Futari'] };
const PETBIG = { screen: 's-pet', emoji: '📐', title: 'Agranden los cuartos',
  text: 'La casa de su mascota puede crecer mucho:', list: ['📐 Cada cuarto se puede agrandar hasta 4 veces (Tienda → Casa, o «📐 Agrandar» en Casita)', '👆 Un cuarto agrandado es más ancho que la pantalla: deslicen el dedo sobre el cuarto para recorrerlo', '🚶 Su mascota pasea por todo el cuarto y la vista la sigue', '📦 Cada ampliación deja poner 4 cosas más, y en «Acomodar» las pueden llevar a las partes nuevas'] };
const PETWALK = { screen: 's-pet', emoji: '🚶', title: 'Su mascota pasea por la casa',
  text: 'Ahora se mueve sola:', list: ['🚶 Camina por el cuarto, por delante y por detrás de las cosas', '🍖 Cuando tiene hambre o come, se va junto a su plato', '💤 De noche se acuesta en su cama', '✋ Con «Acomodar» ahora también mueven la cama y el plato', '🤲 Si la acarician, se queda quieta'] };
const PET3D = { screen: 's-pet', emoji: '🏠', title: 'Su casita ahora es en 3D',
  text: 'La casa de su mascota se ve con profundidad:', list: ['🛋️ Todos los cuartos tienen paredes a los lados, techo, piso en perspectiva, sombras y luz de la ventana', '🌳 El Jardín tiene un caminito de piedras que se pierde hacia la cerca', '✋ Con «Acomodar» pueden llevar las cosas del piso hasta el fondo (allá se ven más chiquitas)', '📦 Ahora caben hasta 16 cosas por cuarto', '📌 Lo que ya tenían acomodado sigue en su lugar'] };
const LAGUNA = { screen: 's-fruta', emoji: '🏝️', title: 'Pura fruta: La laguna',
  text: 'Novedades en Pura fruta:', list: ['👆 Toquen una fruta especial para explotarla (gasta un movimiento)', '🏝️ 50 niveles nuevos (101 al 150) en La laguna', '📦 Cajas sorpresa: rómpanlas jugando al lado y sueltan un especial o monedas', '🌊 El agua atrapa la fruta y sube con la marea: júntenla con otras para secarla', '🎄 En Navidad nieva en el juego, y el 24 y 25 el reto del día da el doble de monedas', '🐞 Si algo se ve raro, el botón 🐞 manda un reporte con una foto del tablero'] };
const SCRAP = { screen: 's-settings', emoji: '✂️', title: 'Diseño nuevo: Scrapbook',
  text: 'En Ajustes → Tu estilo → <b>Diseño</b>:', list: ['Toda la app como un álbum de recortes: papel kraft, washi tape y títulos escritos a mano', 'Un color para cada uno: rosa y menta', 'Tiene modo claro y oscuro (Apariencia)', 'El diseño de siempre sigue ahí: cada uno elige el suyo'] };
const PETBATH = { screen: 's-pet', emoji: '🫧', title: 'Bañarlo y su huerto',
  text: 'Si tienen Baño y Jardín:', list: ['🫧 Ahora también se ensucia (nueva barrita de limpieza): en el Baño, «Bañar» y lo tallan, lo enjuagan y lo secan con el dedo', '✨ Queda brillando un rato y le sube el cariño', '🌱 En el Jardín hay un huerto: siembren, riéguenlo una vez al día y cosechen comida para la despensa', '🥀 Si se olvidan de regar, se marchita'] };
const PETHOUSE = { screen: 's-pet', emoji: '🏠', title: 'La casa de su mascota creció',
  text: 'En su mascota, debajo de la casita:', list: ['🛁 🛏️ 🌳 Amplíen la casa con un Baño, un Cuarto y un Jardín (Tienda → Casa)', '✋ Con «Acomodar» (en Casita) mueven las cosas con el dedo, las voltean o las quitan', 'Pongan hasta 12 cosas por cuarto, y hay más de 20 cosas nuevas en la tienda', '💤 De noche, si tienen Cuarto, se va a dormir ahí'] };
const PETGAMES = { screen: 's-pet', emoji: '🎮', title: 'Cuatro juegos nuevos con su mascota',
  text: 'En su mascota → <b>🎮 Juegos</b>:', list: ['🎈 Globos: revienten los globos antes de que se escapen (¡sin tocar la bomba!)', '🥤 ¿Dónde está?: sigan el vaso donde se escondió', '🎵 Repite conmigo: repitan la secuencia, cada vez más larga', '🍰 Torre de pastel: apilen pisos; al final se la come', 'Dan monedas como los demás y cada uno tiene su récord: ¡compitan!'] };

// gate: el paso solo sale a quien ya ve esa sección (Vacaciones empieza solo para el dueño)
const VACWORK = { screen: 's-vac', gate: 's-vac', emoji: '💼', title: 'Vacaciones del trabajo',
  text: 'En Más → <b>Vacaciones</b> llevan la cuenta de sus días:', list: ['Pongan cuántos días tienen y cada cuánto se acreditan', 'Pidan vacaciones y márquenlas como aprobadas o no: salen solas en el calendario', 'Les dice cuántos días les quedarían, los feriados y los puentes que vienen', 'Historial de cada año'] };

const STEPS = () => [
  { emoji: '💞', title: `¡Bienvenido${myName() ? ', ' + myName() : ''}!`,
    text: 'Esta es Futari (二人, «los dos» en japonés), su app de pareja. Todo lo que hagan aquí lo ven los dos al instante. Te muestro lo principal en un minuto.' },
  { tab: 'home', screen: 's-home', emoji: '🏠', title: 'Inicio',
    text: 'Su día a día juntos:', list: ['El contador de días juntos y su mascota', 'Hoy: lo pendiente de los dos y su racha 🔥', '¿Cómo te sientes?, la pregunta del día y ¿Qué respondería tu pareja?', 'Historias, próximos momentos y fechas especiales'] },
  { tab: 'decide', screen: 's-decide', emoji: '🎲', title: 'Decidir',
    text: '¿No se ponen de acuerdo? Arman una lista y eligen:', list: ['Al azar', 'Eliminando por turnos', 'Match: cada uno vota en su teléfono y solo quedan las coincidencias', 'Además, más de 100 ideas de citas'] },
  { tab: 'moments', screen: 's-moments', emoji: '📸', title: 'Momentos',
    text: 'Su historia con fotos:', list: ['Línea de tiempo con los momentos importantes', 'Foto del día: cada uno sube una foto diaria; la de tu pareja se revela cuando subes la tuya', 'Historias de las últimas 24 horas', 'Galería con todas las fotos'] },
  { tab: 'love', screen: 's-love', emoji: '💌', title: 'Detalles',
    text: 'Para consentirse:', list: ['Frasco de notas: escribes para tu pareja y ella saca una cuando quiera', 'Cupones canjeables: "vale por un masaje"…'] },
  { tab: 'more', screen: 's-more', emoji: '✨', title: 'Más',
    text: 'Todo lo demás (y puedes ordenarlo o pasar lo que más usas a la barra de abajo):', list: ['Antojos, súper, gastos y viajes con búsqueda de hospedaje', 'Calendario con fechas especiales y recordatorios con aviso', 'Recetas, nuestro mapa, su playlist y pelis por ver', 'Juego de retos, quiz, gustos y regalos', 'Logros y el resumen del año'] },
  PET, SNAPS, GUESS, CRAVINGS, GASTOS, TRAVEL, VACATIONS, FRUTA, MENU, WEEK, NOTIFS, GESTURES,
  { emoji: '🔴', title: 'Los puntitos',
    text: `Cuando hay algo pendiente para ti (una nota nueva, una historia, un voto) aparece un puntito en la barra de abajo. Y con la lupa ${icon('search')} de arriba encuentras cualquier cosa.` },
  standalone()
    ? { emoji: '⚙️', title: '¡Listo!', text: 'Empieza poniendo tu nombre, la fecha en que empezaron y tu foto en Ajustes. Ahí también activas las notificaciones y un PIN para proteger la app.', final: true }
    : { emoji: '📲', title: 'Instálala en tu teléfono', final: true,
        text: isIOS() ? 'En Safari toca el botón Compartir y luego "Agregar a pantalla de inicio". Así se abre como una app, funciona sin internet y puede mandarte notificaciones.'
                      : 'En Chrome toca el menú ⋮ y luego "Instalar app" o "Agregar a pantalla principal". Así se abre como una app, funciona sin internet y puede mandarte notificaciones.' },
];
// Solo lo nuevo, para quien ya conocía la app
// Lo nuevo de cada versión de la guía; a quien se saltó varias le salen todas las que no vio
const NEW_BY_VERSION = { 2: [PET, SNAPS, GUESS, WEEK, NOTIFS, GESTURES], 3: [CRAVINGS, MENU], 4: [GASTOS], 5: [CHAT, COOKED, TRAVEL, VACATIONS, EASIER], 6: [FRUTA], 7: [CALNOTIF], 8: [PHOTOSAVE], 9: [ADVENT], 10: [ALERTS], 11: [VACWORK], 12: [REGALITOS], 13: [SORPRESA, DIARIO], 14: [MEJENGAS], 15: [REGALITOS2], 16: [REGALITOS3], 17: [TOQUE, LEJOS], 18: [PET2], 19: [DISFRAZ], 20: [PETGAMES], 21: [PETHOUSE], 22: [PETBATH], 23: [SCRAP], 24: [LAGUNA], 25: [PET3D], 26: [PETWALK], 27: [PETBIG], 28: [AIRBNB], 29: [AUTO], 30: [PREGUNTA], 31: [ADIVINA], 32: [APRENDE], 33: [INICIO2], 34: [MUSICA], 35: [SUGERENCIA], 36: [REGALITOS4], 37: [CONTADOR_DIS], 38: [PELIS2], 39: [CARRO], 40: [TALLER], 41: [CARREP], 42: [CARRO4], 43: [BORROSA], 44: [MASFACIL], 45: [VIAJES2], 46: [VIAJEPRESU], 47: [], 48: [UNOAUNO] }; // 47 salió en 1.75.0 y se quitó en 1.75.1
// Pasos con gate (secciones que no todos ven todavía): salen cuando la persona ya ve la sección y no lo ha visto
// (prefs.tourGates.<gate>), sin importar la versión. Los demás, por versión.
const gateSeen = g => !!profile(uid()).prefs?.tourGates?.[g];
const newSteps = seenV => Object.entries(NEW_BY_VERSION).flatMap(([v, s]) => s.map(x => [Number(v), x]))
  .filter(([v, s]) => s.gate ? gateOn(s.gate) && !gateSeen(s.gate) : v > seenV).map(([, s]) => s);
const NEW_STEPS = seenV => [
  { emoji: '✨', title: 'Lo nuevo en Futari', text: `${myName() ? esc(myName()) + ', a' : 'A'}gregamos ${seenV >= TOUR_VERSION - 1 ? 'algo' : 'varias cosas'}. Te ${seenV >= TOUR_VERSION - 1 ? 'lo' : 'las'} muestro en un minuto.` },
  ...newSteps(seenV),
  { emoji: '💞', title: '¡Eso es todo!', text: 'La guía completa siempre está en Ajustes → «Ver la guía otra vez».', final: true },
];

let i = 0, steps = [];
function show() {
  const s = steps[i];
  document.querySelectorAll('.tabbar button').forEach(b => b.classList.toggle('spot', !!s.screen && b.dataset.tab === s.screen));
  if (s.screen) go(s.screen);
  let el = $('tour');
  if (!el) { el = document.createElement('div'); el.id = 'tour'; el.className = 'tour'; document.body.appendChild(el); }
  el.innerHTML = `<div class="card" role="dialog" aria-modal="true" aria-labelledby="tourTitle">
    <div class="emoji">${s.emoji}</div><h2 id="tourTitle">${esc(s.title)}</h2><p>${s.text}</p>
    ${s.list ? `<ul>${s.list.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}
    <div class="steps">${steps.map((_, k) => `<i class="${k === i ? 'on' : ''}"></i>`).join('')}</div>
    <div class="grid2">${i === 0 ? `<button class="btn ghost" onclick="tourEnd()">Saltar</button>` : `<button class="btn ghost" onclick="tourGo(-1)">Atrás</button>`}
      <button class="btn" onclick="${s.final ? 'tourEnd(true)' : 'tourGo(1)'}">${s.final ? (myName() ? '¡A usarla!' : 'Ir a Ajustes') : 'Siguiente'}</button></div></div>`;
  el.querySelector('.card .btn:not(.ghost)').focus({ preventScroll: true });
}
export function startTour(onlyNew = false, seenV = 1) { steps = onlyNew === true ? NEW_STEPS(seenV) : STEPS(); i = 0; show(); }
function tourGo(d) { i = Math.max(0, Math.min(steps.length - 1, i + d)); show(); }
function tourEnd(finished) {
  $('tour')?.remove();
  document.querySelectorAll('.tabbar .spot').forEach(b => b.classList.remove('spot'));
  try { localStorage.setItem('nosotros-tour', '1'); localStorage.setItem('futari-tour-v', String(TOUR_VERSION)); } catch {}
  const tourGates = Object.fromEntries(steps.filter(s => s.gate).map(s => [s.gate, true]));
  write(setDoc(ref('profiles', uid()), { prefs: { tour: true, tourV: TOUR_VERSION, ...(Object.keys(tourGates).length ? { tourGates } : {}) } }, { merge: true }));
  go(finished && !myName() ? 's-settings' : 's-home');
}
// Se llama cuando ya cargó el perfil: si nunca vio la guía (ni en este ni en otro teléfono), la muestra.
let checked = false;
export function maybeStartTour() {
  if (checked || !S.me) return;
  checked = true;
  let seen = false, seenV = 0; try { seen = localStorage.getItem('nosotros-tour') === '1'; seenV = Number(localStorage.getItem('futari-tour-v')) || 0; } catch {}
  const prefs = profile(uid()).prefs || {};
  if (!seen && !prefs.tour) return setTimeout(startTour, 400);
  // Ya conocía la app: mostrar una vez lo nuevo, cuando no haya otra ventana abierta (por ejemplo las Novedades)
  const v = Math.max(seenV, prefs.tourV || 1);
  // (si todo lo nuevo es de una sección que todavía no ve, no se muestra ni se marca: le sale cuando la vea)
  if (newSteps(v).length) {
    let tries = 0;
    const later = () => { if ($('sheet')?.classList.contains('show') || $('lockScreen') || document.querySelector('.dialog')) { if (++tries < 120) setTimeout(later, 1000); return; } startTour(true, v); };
    setTimeout(later, 1500);
  }
}
export function resetTourCheck() { checked = false; }

expose({ startTour, tourGo, tourEnd });
