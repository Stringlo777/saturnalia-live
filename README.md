# Saturnalia Live 2

Fiesta navideña «battle royale» para ~30 personas, alineada con la **GUÍA FINAL v6 (20 juegos)** de Drive:
consola del anfitrión (`/host`), pantalla grande (`/tv`) y celulares (`/`).
Vite + TypeScript · Supabase Realtime (broadcast) y persistencia · respaldo local con WebSocket.

## Enlaces
| Qué | Dónde |
|---|---|
| **App publicada** | https://saturnalia-live.vercel.app (inicio con todos los links: `/inicio`) |
| Consola · TV · Invitados | `/host` · `/tv` · `/` (se entra escaneando el QR) |
| **Video de ejemplo** (3 min, la noche completa) | `/demo/saturnalia-demo.mp4` · archivo local `public/demo/saturnalia-demo.mp4` |
| Guía final v6 (20 juegos) | https://docs.google.com/document/d/1m7vCx-eCXjL5SWddAkLJIdbZhaFdpCyXticcxgror9s/edit |
| Hoja de puntos y presupuesto | https://docs.google.com/spreadsheets/d/1Sojhx9Lktrecxv6BZ3FYh8j6k6dc52xiLpybNp3cfG4/edit |
| Carpeta IMPRIMIBLES · kit | https://drive.google.com/drive/folders/1K_ILlzH1P9Rf8-9F8Lvpi3Dz9c-60122 · https://drive.google.com/drive/folders/1cN9ovNw_MgYCIct97ZKIMNHObl2Vr1S_ |
| Diplomas · gafetes (PDF) | https://drive.google.com/file/d/1GHCAk_yAHpG5l_n3GWTJzGcGa458U50U/view · https://drive.google.com/file/d/1BEoppmtxx7Z65eE2-pNB1FMUCqLnwuSj/view |
| Canva: cartel · invitación | https://canva.link/n5uxbpfpephh028 · https://canva.link/4652d7iaubgos4l |
| Supabase (proyecto `saturnalia-2`) | https://supabase.com/dashboard/project/vxaozndrcajpbgbtoucf |

## Cómo se juega
1. Abre `/host` para crear una sala con código de cuatro letras y mostrar el QR. La consola guarda la partida en Supabase. Si recargas la misma pestaña mientras un cambio sigue pendiente, lo recupera de la sesión y reintenta el guardado al reconectarse.
2. «📺 Abrir pantalla TV» abre una segunda ventana. Arrástrala al proyector y toca una vez para activar el sonido.
3. El **Programa** ya trae el orden de la noche de la guía, con la hora estimada de cada juego (cambia la hora de *Inicio*). «⏭ Siguiente juego» baja el telón, cuenta 3-2-1 y empieza.
4. Las **estaciones abiertas toda la noche** (01 casitas, 02 puzzle, 03 pingüino) se abren con sus botones sin tocar el programa y **conservan sus marcas** al salir y volver.

## Jugadores sin teléfono y correcciones en vivo

En **Consola → Jugadores → Registrar sin teléfono**, escribe el nombre y elige la categoría. La ficha propone **Peques**. Ciérrala para volver al tablero del anfitrión. Usa **Jugar aquí** en la fila de cada participante para abrir su pantalla individual y responder por turnos desde el mismo navegador. Conserva ese navegador y sus datos para volver a usar esas identidades.

**Editar** permite cambiar el nombre, la categoría y sumar o restar puntos de campeonato y de extras incluso durante la ceremonia. Cada ajuste queda en la bitácora y se puede deshacer. La tabla, los diplomas, el celular y el CSV toman los datos de la misma sala.

Desde **Cambiar el plan**, selecciona una estación guardada y pulsa **Volver a esta actividad**. En una estación con un podio registrado, **Reabrir para corregir** recupera la captura de marcas y retira los puntos de podio y participación de esa edición. Después de corregir, registra el podio y la participación otra vez. Los registros antiguos sin identificador de edición admiten ajustes individuales desde la bitácora.

## Puntos (según la guía)
- Cada juego: **1.º 10 · 2.º 7 · 3.º 5 · 4.º 3 · 5.º 3**. Gran final (juego 14): el doble. Quien juega y no queda en el podio: +1 (+2 en la final).
- **Bono de espíritu +3** por jugador desde la consola (máx. 3 por bloque, a criterio del jurado).
- Los juegos **extra** (trivia libre, memorama, sopa, ruleta, karaoke…) llevan sus puntos aparte y **no cuentan** para el campeonato.
- Categorías de edad: Peques ≤9 · Chavos 10–17 · Adultos 18–59 · Sabios 60+. La premiación reconoce al mejor de cada edad.

## Los 20 juegos
Todos usan el mismo motor de «estaciones» (`src/games/estacion.ts`): tira de 3 pasos en la TV, rondas armadas **mezclando edades**, cronómetro con anillo, captura de marcas / orden de llegada / eliminados, podio automático, votación del público, premio del juego y guion del MC. Cada juego muestra a los peques y a los mayores su ajuste propio.

En las estaciones con rondas, la consola muestra primero al grupo que aparece en la TV. Según el juego, indica cuántas marcas o llegadas registraste, o cuántos jugadores del turno siguen en pie. Un cero cuenta como marca. Si alguien llega durante una eliminatoria, «Dar turno a pendientes» lo incorpora a un grupo y lo deja en pie.

Al cerrar el último turno, revisa **Clasificados a la final**. En las carreras pasa el primero de cada grupo; en la torre pasan dos por grupo. En el pingüino el juez elige al ganador de cada mesa. Puzzle, chimeneas y tesoro usan las mejores marcas generales (4, 6 y 5 plazas). Puedes ajustar las plazas para resolver un desempate. **Llamar a la final** muestra los nombres en TV y avisa a los finalistas en sus celulares. La consola conserva las clasificatorias y abre una captura nueva para el podio.

En las trivias 11 y 14, responder al menos una pregunta da derecho a participación fuera del podio (+1 o +2). Durante una votación pública, la consola indica cuántos votos recibió. Al reabrirla puedes consultar otra preferencia sin repetir el bono.

Desde **En juego → Cambiar el plan** puedes volver al lobby conservando los puntos y el programa. Para descartar lo jugado, elige la actividad actual o una anterior y pulsa **Anular actividad**. La consola muestra cuántos movimientos se anularán. Los bonos manuales se conservan. Si repites un juego extra puedes elegir cada edición por separado. En salas guardadas antes de esta función, los movimientos antiguos del mismo juego aparecen juntos como «registro anterior».

Si solo quieres descartar una final en marcha, **Descartar esta final** recupera sus clasificatorias. Para terminar una estación antes de tiempo, **Cerrar con el ranking actual** muestra los nombres, el orden y los puntos antes de registrar el podio. En **Últimos puntos → Movimientos anteriores** puedes retirar un movimiento individual aunque ya hayan pasado otros ocho.

Si corriges una marca y una plaza queda vacía, la consola te pide elegir al reemplazo antes de llamar a la final. Cada finalista ocupa una sola plaza. En el pingüino, registra el podio cuando quede una persona en pie. En el baile congelado puedes premiar a los últimos cinco. Después de registrar el podio, la consola muestra el orden premiado y permite entregar el premio y registrar la participación.

| # | Juego | Parte digital |
|---|---|---|
| 01 | Concurso de casitas | marcas del jurado + votación del público |
| 02 | Duelo del puzzle de metal | cronómetro 90 s y ranking por tiempo |
| 03 | Que no caiga el pingüino | mesas de 5, orden de eliminación |
| 🏆 | **Copa de Medianoche** | 4 relevos en la cancha por equipos (2 a 4), marcador en vivo y 5·3·2·1 por integrante |
| 04 | **Bingo humano de Año Nuevo** | tarjeta de 4×4 con casillas de buscar y mini retos, «¡FELIZ AÑO!» y validación del juez |
| 05 | **Baile congelado** | el hielo llega a TV y celulares (manual o modo sorpresa) |
| 06–10 | Esferas, torre, chimeneas, árbol a ciegas, tesoro | rondas, cronómetro, marcas y podio |
| 11 | **Trivia · Navidad en México** | trivia en la app (12 preguntas) con podio de la guía |
| 12 | **Código del Grinch** | 4 pruebas en el celular, caja fuerte de 4 dígitos con pausa por error |
| 13 | **Atínale a la canción** | botón «¡IO!» en el celular, juez y fichas, pista en emojis |
| 14 | **Gran final** (doble) | trivia de villancicos y películas |
| 15–20 | Vela, dibujo, moños, suéter, galleta, trineos | rondas, cronómetro, marcas/orden, votación (16) |

También: **Descanso y cena** (temporizador + tabla en vivo) y **Premiación** (tabla final → mejor de cada edad → ceremonia de diplomas 3.º, 2.º, 1.º con fuegos artificiales).

## Supabase (proyecto `saturnalia-2`, us-west-1)
- Tablas `rooms`, `players`, `answers`, `scores` con RLS. Los invitados solo insertan **sus** respuestas y su fila de jugador; solo la consola escribe `rooms`/`scores`.
- Requiere **Authentication → Sign In / Providers → Allow anonymous sign-ins** activado (sin eso la consola se queda en blanco y el log de Auth dice `anonymous_provider_disabled`).
- `is_room_host()` vive en el esquema `private` (no se puede llamar por `/rest/v1/rpc`), las políticas usan `(select auth.uid())` y hay índices en `answers.player_id` y `scores.player_id`.
- Variables públicas en `.env` (`VITE_SUPABASE_URL`, `VITE_SUPABASE_KEY`): la seguridad la da RLS.
- Límite del plan gratis: ~100 mensajes/s en Realtime; los juegos mandan lotes para respetarlo.

## QR y red (cómo se asegura que los celulares entren)
- La consola nunca pone `localhost` en el QR: le pregunta al servidor sus IP (`/__net`) y arma el enlace con la del Wi-Fi (p. ej. `http://192.168.0.124:5173/?c=ABCD`). La TV usa el mismo enlace.
- Debajo del QR hay botones para cambiar de dirección (Wi-Fi, Tailscale, o **Internet** = sitio público si usas Supabase), **↻ Probar** y **📋 Copiar**. Al abrir, se usa la primera opción que responda.
- Si el celular no abre el enlace: deben estar en el **mismo Wi-Fi** (ojo con «red de invitados» con aislamiento de clientes) y el firewall debe permitir el puerto (en Fedora: `sudo firewall-cmd --add-port=5173/tcp`). Si no hay forma, usa la opción **Internet** o escribe el código de 4 letras en la página de inicio.
- Los celulares entran por `http://` sin HTTPS: nada del código puede depender de APIs «solo HTTPS» (ya cubierto: `uuid()` y `copyText()` en `src/shared/util.ts`). `tests/red.spec.ts` prueba justo eso entrando por la IP.

## Respaldo sin internet
```
npm run local            # compila y sirve en http://IP-de-la-laptop:5173
```
Abre `http://IP-de-la-laptop:5173/host` en la laptop (con la IP, para que el QR sirva en el Wi-Fi). Para exponerlo fuera de la red:
`cloudflared tunnel --url http://localhost:5173`

## Diseño y animaciones
Las fotos de la mesa, el salón y los premios acompañan cada fase. Los controles usan papel crema, verde abeto, vino y detalles de latón. La TV mantiene los turnos, la tabla y los diplomas sobre superficies opacas. El telón, la cuenta regresiva y las celebraciones respetan la preferencia de movimiento reducido. La dirección visual común está en `src/styles/arena.css`.

En la misma ronda, un cambio de marcador conserva el texto y el foco en los campos de los invitados. Por ejemplo, quien escribe en **Dos verdades y una mentira** conserva sus tres frases y la mentira elegida aunque el anfitrión reparta un bono. En iPhone, la pantalla de juego aprovecha la altura disponible al moverse la barra de Safari y deja espacio para la muesca.

## Comodidades para la noche

Para llamar a los participantes desde la laptop, abre [Micrófono y anuncios](https://saturnalia-live.vercel.app/host#announcements) y pulsa **Preparar audio**. Acepta el permiso de micrófono. En este equipo el receptor aparece como **Wireless Microphone** y la bocina como **Bose Mini SoundLink**. Habla para comprobar el medidor y pulsa **Probar bocina**. Mantén pulsado **Mantén pulsado para anunciar**, con el puntero o con la barra espaciadora si el botón tiene el foco. Al soltar se silencia la voz. **Desconectar audio** libera el micrófono. En modo local abre la consola desde `localhost` en la laptop.

El panel muestra la ruta activa y el pico de entrada en dBFS. Habla al volumen del anuncio y baja la ganancia en el receptor si aparece el aviso de nivel alto. El control de volumen de la consola ajusta la voz que llega a la bocina. Para el voceo, la señal pasa por un filtro de graves de 75 Hz y un compresor suave.

### Cantar con afinación en Windows

Abre [Saturnalia Voz](public/descargas/Saturnalia-Voz.exe) en Windows x64. También puedes descargarla desde **Micrófono y anuncios** en la consola local. Desconecta primero el audio de la consola para escuchar una sola copia de la voz.

1. Conecta el receptor y la salida. Pulsa **Actualizar dispositivos** y comprueba los dos nombres. Para escucharte mientras cantas, usa audífonos o altavoces por cable. Una bocina Bluetooth puede introducir retardo audible.
2. Empieza con **Cromática**, **Corrección al 50 %** y volumen bajo. Si conoces la tonalidad de la canción, elige la escala mayor o menor y la nota raíz. La corrección sigue una sola voz a la vez.
3. Pulsa **Iniciar escucha**. La aplicación envía la voz procesada directamente a la salida elegida. **Detener y silenciar** libera ambos dispositivos y permite cambiar la configuración. Al 0 % la voz conserva su afinación. Puedes cambiar la intensidad en pasos del 5 %, la respuesta (12, 50 o 120 ms) y el volumen de escucha durante la toma.

Para grabar, elige **Grabar toma**. Puedes usar **Sin monitoreo · solo grabación** si escuchas la voz directamente desde tu interfaz. **Finalizar toma** cierra dos WAV mono de 32 bits flotantes a la frecuencia del dispositivo. El volumen de escucha no afecta los archivos. Por defecto se guardan en **Música → Saturnalia Voz** en carpetas numeradas. **Elegir carpeta de tomas** cambia ese destino durante la sesión.

Para cambiar la afinación más tarde, ajusta escala, tonalidad, corrección y respuesta, pulsa **Aplicar estos ajustes a un WAV mono…** y abre **Original.wav**. Cada exportación crea una versión numerada junto al archivo elegido. La exportación compensa el retardo nominal del afinador y conserva la duración. El afinador está pensado para una voz aislada.

La aplicación usa CPAL para acceder a los dispositivos, rtrb para transferir muestras al hilo de escritura y Hound para los WAV. Actualiza las cabeceras cada segundo de audio. Si se llena la cola de escritura, interrumpe la toma y conserva el tramo anterior al corte. Ante un apagón, la recuperación depende también de lo que Windows y el disco hayan llegado a guardar.

El código está en `native/afinador`. En Windows, ejecuta `cargo test --release --locked --manifest-path native/afinador/Cargo.toml` para verificar la afinación y `cargo build --release --locked --manifest-path native/afinador/Cargo.toml` para compilar el ejecutable.

- **TV:** tecla **F** (o doble clic) = pantalla completa; el cursor se esconde solo. Al registrar un podio aparece el anuncio «🥇 Ana +10» con confeti.
- **Consola:** **N** = siguiente juego · **U** = deshacer el último punto (no actúan mientras escribes).
- **Pantalla siempre encendida** en TV, consola y celulares (Wake Lock; solo en HTTPS o `localhost`).
- **Reconexión:** si se cae el Wi-Fi aparece «Reconectando…» y todo vuelve solo.
- **Instalable como app** (manifiesto + íconos) y con vista previa bonita al compartir el link por WhatsApp (`public/og.png`). Los PNG se regeneran con `node tools/make-assets.mjs`.

## Video de ejemplo y demo
`/demo` es una página que junta consola, TV y 5 celulares en una sola pantalla (usa `?as=Nombre` para dar a cada pestaña su propia identidad). El video se graba con un guion de Playwright: levanta `npm run local` y corre el guion; se codifica a MP4.

## Pruebas
`npm test` — Playwright con 1 consola, 1 TV y 5 celulares: cada juego extra y los de la guía (modo local, sin gastar cuota de Supabase).

En la revisión del 5 de diciembre de 2026 pasaron 37 pruebas locales en Chromium. En Firefox pasaron ocho casos de consola, continuidad y reconexión. En WebKit se verificaron los flujos de registro compartido y reapertura de estaciones. Se comprobó también el alta durante una partida y el ancho de 320 px en inicio, consola y registro.

## Corregir trivia y recuperar una edición

En **Corregir respuestas reveladas**, abre la pregunta y cambia la opción del participante. El cálculo conserva el tiempo de su respuesta original. La corrección actualiza las rachas y la clasificación. En los juegos 11 y 14 también se ajustan los puntos de podio y participación ya entregados si cambia quién debe recibirlos.

Desde **Cambiar el plan**, elige el juego por su número de inicio y pulsa **Volver a esta actividad**. Puedes retomar una estación anterior o una edición de un extra, incluso si salió del programa sin repartir puntos. El cronómetro recupera el tiempo que le quedaba. Para recuperar avances individuales, como las cartas descubiertas del memorama, vuelve con el mismo navegador e identidad.

La recuperación histórica empieza al usar esta versión. En partidas antiguas siguen disponibles las estaciones y los movimientos que la consola ya había guardado. La legibilidad a distancia se comprueba en el proyector y con la iluminación del evento.

## Compatibilidad de versiones anteriores
| Navegador | Celular simulado | Resultado |
|---|---|---|
| Chrome (Chromium) | 390×800 · 320×568 · iPhone 14 | ✅ 26/26 |
| Firefox | 390×800 · Pixel 7 | ✅ 26/26 |
| Chrome real (consola + invitado por IP, local y Supabase, y por Internet/Vercel) | — | ✅ a mano |
| Safari / WebKit | — | ⚠️ no se pudo probar en esta Fedora (el WebKit de Playwright pide librerías de Ubuntu). Se revisaron a mano los prefijos `-webkit-` y las APIs que Safari no tiene. |

Para repetir: `npm test` · `PW_BROWSER=firefox npm test` · `PHONE=iphone|pixel|small npm test`.

## Estructura
`src/games/guia.ts` datos de los 20 juegos y del programa · `estacion.ts` motor de estaciones · `digitales.ts` bingo, congelado, Grinch y canción · `triviaG.ts` juegos 11 y 14 · `podium.ts` premiación y descanso · resto: juegos extra · `src/shared/` red, audio, efectos · `server/local.mjs` servidor local.


