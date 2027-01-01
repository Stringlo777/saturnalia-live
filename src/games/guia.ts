// Los 20 juegos de la GUÍA FINAL v6 (battle royale navideño). Fuente: Drive · «Saturnalia 2 · GUÍA FINAL v6 (20 juegos)».
// Cada juego: formato, duración, tira de 3 pasos para la TV, cómo se gana y ajustes para peques y mayores.

export type Metric = 'time' | 'count' | 'score' | 'order' | 'elim';
export interface Def {
  n: number; name: string; icon: string; theme: string;
  block: string; fmt: string; mins: number;
  /** Cómo se anota: time = menor tiempo · count = más cuenta · score = más puntos · order = orden de llegada · elim = orden de eliminación */
  met: Metric; unit: string;
  timer?: number;                 // segundos del cronómetro por turno
  group?: number;                 // tamaño de las rondas (se arman mezclando edades)
  vote?: number;                  // el público vota (valor = puntos extra a los 3 más votados)
  steps: [string, string][];      // tira de 3 pasos (emoji + frase corta)
  full: string[];                 // reglas completas para el MC
  mat: string[];                  // materiales
  win: string;                    // cómo se gana
  peques: string; mayores: string; tip: string;
}
export const PTS = [10, 7, 5, 3, 3];
export const PTS_FINAL = [20, 14, 10, 6, 6];
export const pad2 = (n: number) => String(n).padStart(2, '0');

export const DEFS: Def[] = [
  { n: 1, name: 'Concurso de casitas navideñas', icon: '🏠', theme: 'galeria', block: 'Estación abierta', fmt: 'Estación abierta', mins: 20, met: 'score', unit: 'pts del jurado', vote: 0,
    steps: [['🖍️', 'Toma tu hoja y escribe tu nombre'], ['🎨', 'Colorea y decora tu casita'], ['📌', 'Cuélgala en el tendedero']],
    full: ['Al llegar, cada quien toma su hoja y escribe nombre y edad.', 'Colorea, dibuja y decora: nieve, luces, dulces, pingüinos… todo vale.', 'Hasta 20 minutos; la estación cierra antes del bloque de Mente.', 'Cuelga su casita en el tendedero: se vuelve la galería de la fiesta.', 'Jurado de 3 (peque, adulto y abuelo/a) califica de 1 a 5: creatividad, color y espíritu navideño.'],
    mat: ['Hoja «Decora tu casita»', 'Colores y marcadores', 'Tendedero con pinzas'],
    win: 'Suma del jurado: las 5 mejores ganan 10·7·5·3·3.', peques: 'Pueden pegar recortables en vez de dibujar.', mayores: 'Mesa con silla y buena luz; se valen lentes y calma.', tip: 'Pongan música y una mesa con buena luz: es el rincón tranquilo de la noche.' },
  { n: 2, name: 'Duelo del puzzle de metal', icon: '🧩', theme: 'luces', block: 'Estación abierta', fmt: 'Estación abierta', mins: 5, met: 'time', unit: 's', timer: 90,
    steps: [['🧩', 'El juez te da el puzzle armado'], ['⏱️', 'Sepáralo en menos de 90 s'], ['🤫', 'Sin pistas ni enseñar la solución']],
    full: ['Clasificatoria: la estación abre toda la noche con un juez.', 'El juez entrega el puzzle siempre armado en la misma posición y arranca el reloj.', 'Un intento por persona, máximo 90 s. Prohibido dar pistas.', 'Se anota el tiempo en que lo separa; quien no lo logra queda con 90 s.', 'Gran final: los 4 mejores tiempos compiten frente a todos.'],
    mat: ['Puzzle metálico de 2 piezas', 'Cronómetro'],
    win: 'Final: 10·7·5·3. El más rápido gana.', peques: 'Menores de 6 juegan con un adulto y fuera de la final.', mayores: 'Se sientan a la mesa con calma.', tip: 'Quien espera turno se pone de espaldas: así nadie copia la solución.' },
  { n: 3, name: 'Que no caiga el pingüino', icon: '🐧', theme: 'ventisca', block: 'Estación abierta', fmt: 'Eliminatorias + final', mins: 25, met: 'elim', unit: '', group: 5,
    steps: [['🧊', 'Golpea un bloque por turno'], ['🐧', 'Quien tumba al pingüino, sale'], ['🏆', 'Gana el último en pie']],
    full: ['Clasificatorias durante la noche: mesas de 5, una partida cada una.', 'Cada jugador golpea con cuidado un bloque por turno. Quien tumba al pingüino queda fuera.', 'Gana la mesa quien dio el último golpe antes de la caída y pasa a la final.', 'Gran final con los ganadores de cada mesa: partidas seguidas; en cada una sale quien lo tumba.', 'Sigue hasta que quede una sola persona en pie.'],
    mat: ['Juego de romper hielo con pingüino', 'Mesa visible', 'Un juez'],
    win: 'Orden de eliminación de la final: 10·7·5·3·3.', peques: 'Tienen su propia mesa; su ganador también va a la final.', mayores: 'Pueden elegir el bloque y pedir a alguien que golpee por ellos.', tip: 'Quienes miran cuentan 10 segundos en voz alta: nadie puede tardar más.' },
  { n: 4, name: 'Bingo humano de Año Nuevo', icon: '🥂', theme: 'anonuevo', block: 'Rompehielos', fmt: 'Todos contra todos', mins: 10, met: 'order', unit: '',
    steps: [['🔎', 'Busca a quien cumpla la casilla'], ['⚡', 'O hagan juntos el mini reto'], ['🥂', '4 en línea: ¡toca FELIZ AÑO!']],
    full: ['Cada quien recibe su tarjeta de 16 casillas en el celular.', 'Las casillas 🔎 son de buscar: encuentra a alguien que cumpla lo que dice.', 'Las casillas ⚡ son mini retos: háganlo juntos, ahí mismo.', 'Cada casilla es con una persona distinta. Al terminar, tócala para marcarla.', 'Al completar 4 en línea, toca «¡FELIZ AÑO!» y ve con el juez.', 'Para validar, presenta a una de las personas de tu línea y repitan un reto frente al juez.'],
    mat: ['Celulares', 'Moños para las fotos', 'Vasos desechables para brindar'],
    win: 'Los 5 primeros bingos válidos ganan 10·7·5·3·3.', peques: 'Van con un adulto que les lee; el adulto no gana por ellos.', mayores: 'Juegan sentados: los demás van a buscarlos.', tip: 'Cada línea mezcla casillas de buscar y mini retos: empieza por quien tengas más cerca.' },
  { n: 5, name: 'Baile congelado del pingüino', icon: '🧊', theme: 'ventisca', block: 'Rompehielos', fmt: 'Todos contra todos', mins: 8, met: 'elim', unit: '',
    steps: [['🎶', 'Baila como pingüino con la música'], ['❄️', 'Cuando la pantalla se congele, ni te muevas'], ['😶', 'Quien se mueva, se ríe o habla, sale']],
    full: ['Todos bailan como pingüinos: brazos pegados y pasitos cortos.', 'Cuando la música se detiene, todos se congelan.', 'Quien se mueva, hable o se ría queda fuera y se vuelve juez ayudante.', 'Cada ronda agrega un reto: en un pie, pose de árbol o cara de Grinch.', 'Siguen hasta que queden 5.'],
    mat: ['Bocina y lista navideña', '2 o 3 jueces'],
    win: 'Los últimos en pie: 10·7·5·3·3.', peques: 'Tienen una vida extra.', mayores: 'Juegan sentados: se congela la parte de arriba.', tip: 'Paren la música en momentos inesperados para más risas.' },
  { n: 6, name: 'Carrera de esferas', icon: '🥄', theme: 'ventisca', block: 'Destreza y carreritas', fmt: 'Eliminatorias + final', mins: 15, met: 'order', unit: '', group: 6,
    steps: [['🥄', 'Esfera en la cuchara, una mano atrás'], ['🚶', 'Solo caminar rápido: ¡prohibido correr!'], ['📦', 'Deja tu esfera en la caja primero']],
    full: ['Rondas de 5 a 6 personas. Regla de oro: prohibido correr, solo caminar rápido.', 'Cada quien lleva su esfera en la cuchara con una mano; la otra va en la espalda.', 'Si la esfera cae, la recoges y das 3 pasos atrás.', 'Gana la ronda quien deja primero su esfera en la caja.', 'Final: ganadores de cada ronda, ida y vuelta en zigzag.'],
    mat: ['6 cucharas grandes', '6 esferas de plástico', 'Masking (6 m)', '6 cajas'],
    win: 'Final: 10·7·5·3·3.', peques: 'Salen 2 metros adelante y usan cucharón.', mayores: 'Salen 2 metros adelante; pueden usar bastón.', tip: 'Ármenlas mezclando edades para que cada ronda sea pareja.' },
  { n: 7, name: 'Torre relámpago', icon: '🥤', theme: 'luces', block: 'Destreza y carreritas', fmt: 'Eliminatorias + final', mins: 10, met: 'count', unit: 'vasos', timer: 45, group: 6,
    steps: [['⏱️', '45 segundos para tu torre más alta'], ['🔴', 'La esfera va en la punta'], ['🙌', 'Manos arriba: debe aguantar 5 s']],
    full: ['Rondas de 6 personas, cada una con su lugar en la mesa.', 'Al «¡ya!», 45 segundos para la torre más alta.', 'La torre debe terminar con la esfera en la punta.', 'Al sonar el tiempo, manos arriba: debe aguantar 5 segundos.', 'Los 2 mejores de cada ronda pasan a la final.'],
    mat: ['10 vasos por jugador', '1 esfera por jugador', 'Mesa larga'],
    win: 'Torre más alta: 10·7·5·3·3. Empate: gana quien terminó primero.', peques: 'Tienen 15 segundos extra.', mayores: 'Sentados y con 15 segundos extra.', tip: 'La pirámide (4-3-2-1) es la más estable; pocos lo saben.' },
  { n: 8, name: 'Chimeneas de Santa', icon: '🏭', theme: 'fogata', block: 'Destreza y carreritas', fmt: 'Contrarreloj por turnos', mins: 12, met: 'score', unit: 'pts',
    steps: [['🎯', '3 pelotitas, 3 chimeneas'], ['🔢', 'Grande 1 · mediana 2 · chica 3'], ['🏁', 'Los 6 mejores van a la final']],
    full: ['Pasan de uno en uno.', 'Cada quien lanza 3 pelotitas a las chimeneas.', 'Se suman los puntos de las chimeneas donde entraron.', 'Los 6 mejores pasan a la final, lanzando desde 3 metros.', 'Empate: un tiro más a la chimenea chica.'],
    mat: ['3 cajas con aberturas', '3 pelotitas', 'Masking (2 m)'],
    win: 'Final: 10·7·5·3·3.', peques: 'Lanzan desde 1 metro.', mayores: 'Lanzan sentados.', tip: 'Pinten ladrillos de papel rojo en las cajas: se ven increíbles.' },
  { n: 9, name: 'Decora el árbol a ciegas', icon: '🎄', theme: 'luces', block: 'Destreza y carreritas', fmt: 'Contrarreloj por turnos', mins: 15, met: 'score', unit: 'pts', timer: 30,
    steps: [['🗣️', 'Tu copiloto: «jo» izq · «jo jo» der · «¡jou!» pega'], ['🙈', 'Con los ojos vendados, 2 vueltas'], ['🎯', '30 s para pegar tu esfera']],
    full: ['Pega el cartel a la altura de los ojos y marca la salida a 3 pasos.', 'Cada jugador elige un copiloto que lo guía con «jo», «jo jo» y «¡jou!».', 'Se le vendan los ojos y da 2 vueltas suaves.', 'Tiene 30 segundos para pegar su esfera.', 'Puntos del círculo donde quedó el centro: 10, 5 o 3; dentro del árbol, 1.'],
    mat: ['Cartel del árbol', 'Esferas de cartulina con masking', 'Bufanda o antifaz'],
    win: 'Ranking por puntos del cartel: 10·7·5·3·3. Empate: tiro de desempate.', peques: 'Sin venda, con los ojos cerrados y sin vueltas.', mayores: 'Sin vueltas; pueden sentarse al guiar.', tip: 'Es la evolución del «ponle la nariz al reno» del año pasado.' },
  { n: 10, name: 'Tesoro bajo la nieve', icon: '🍚', theme: 'ventisca', block: 'Nieve de arroz y sentidos', fmt: 'Eliminatorias + final', mins: 10, met: 'count', unit: 'tesoros', timer: 30, group: 4,
    steps: [['🥄', 'Una sola mano y una cuchara'], ['💎', 'Saca tesoros del arroz en 30 s'], ['🥛', 'Cada uno va a tu vaso, sin tirar arroz']],
    full: ['Rondas de 4 personas, cada una frente a su recipiente.', '30 segundos para sacar tesoros con la cuchara, una sola mano.', 'Cada tesoro va a su vaso sin tirar arroz.', 'Un juez cuenta y anota; vuelven a esconder 8 tesoros.', 'Los 5 con más tesoros juegan una final de 20 segundos.'],
    mat: ['Arroz en 4 recipientes', '8 tesoros por recipiente', '4 cucharas y 4 vasos'],
    win: 'Final: 10·7·5·3·3.', peques: 'Usan la mano, solo con tesoros grandes y un adulto al lado.', mayores: 'Tienen 45 segundos.', tip: 'No usen este arroz para cocinar después.' },
  { n: 11, name: 'Trivia · Navidad en México', icon: '🧠', theme: 'aurora', block: 'Mente y trivia', fmt: 'Trivia en vivo', mins: 10, met: 'score', unit: 'pts',
    steps: [['📱', 'Entra desde tu celular, ya estás dentro'], ['⚡', 'Entre más rápido aciertas, más puntos'], ['🏅', 'El top 5 del marcador gana puntos']],
    full: ['La trivia corre dentro de la app (no necesitan Kahoot).', '12 preguntas: entre más rápido aciertas, más puntos.', 'Al final se muestra el podio de la trivia.', 'El top 5 gana 10·7·5·3·3; todos los que juegan, +1.'],
    mat: ['TV y celulares'],
    win: 'Top 5 de la trivia: 10·7·5·3·3. Todos los que juegan, +1.', peques: 'Un adulto les lee y ellos eligen el color.', mayores: 'Se sientan cerca de la pantalla; pueden jugar con un ayudante.', tip: 'Pidan silencio entre preguntas y lean en voz alta para quien no ve bien.' },
  { n: 12, name: 'Código del Grinch', icon: '🔐', theme: 'teatro', block: 'Mente y trivia', fmt: 'Todos contra todos', mins: 12, met: 'order', unit: '',
    steps: [['🧐', '4 pruebas en tu celular, cada una da un dígito'], ['🔢', 'Junta los 4 dígitos en orden'], ['🔓', 'Abre la caja fuerte del Grinch']],
    full: ['Todos reciben las 4 pruebas a la vez.', 'Al «¡ya!», resuelven las 4: cada una da un dígito.', 'Con los 4 dígitos en orden se forma el código de la caja fuerte.', 'El primero en abrirla gana el 1.er lugar.', 'Si el código no es correcto, hay una pausa antes de volver a intentar.'],
    mat: ['Celulares'],
    win: 'Orden de apertura de la caja fuerte: 10·7·5·3·3.', peques: 'Un adulto les lee; resuelven el intruso y la adivinanza.', mayores: 'Letra grande en el celular; mesa con buena luz.', tip: 'La solución solo está en la consola del moderador.' },
  { n: 13, name: 'Atínale a la canción', icon: '🎵', theme: 'teatro', block: 'Mente y trivia', fmt: 'Todos contra todos', mins: 10, met: 'count', unit: 'fichas',
    steps: [['🎧', 'El DJ pone 5 segundos de una canción'], ['🔔', '¡Toca tu botón IO! lo más rápido'], ['🎤', 'Di el título: si aciertas, ganas una ficha']],
    full: ['El DJ pone los primeros 5 segundos de una canción navideña.', 'Quien la reconozca toca «¡IO!» en su celular.', 'El primero en tocar dice el título: si acierta, gana una ficha.', 'Si falla, no puede contestar esa canción y suena 5 segundos más.', 'Se juegan 12 canciones.'],
    mat: ['Bocina', 'Celulares'],
    win: 'Más fichas: 10·7·5·3·3.', peques: 'Pueden tararear la canción en vez de decir el título.', mayores: 'Juegan sentados en primera fila.', tip: 'Mezclen villancicos clásicos con pop navideño para que todas las edades tengan su momento.' },
  { n: 14, name: 'Gran final · Villancicos y películas', icon: '👑', theme: 'luces', block: 'Gran final', fmt: 'Trivia en vivo', mins: 12, met: 'score', unit: 'pts',
    steps: [['🌙', 'Apaga las luces, sube el volumen'], ['🎬', 'Villancicos en emojis y películas'], ['✨', 'Esta ronda vale doble']],
    full: ['Mismo procedimiento que la ronda anterior, dentro de la app.', 'Villancicos en emojis y películas navideñas.', 'Esta ronda vale doble.', 'Top 5: 20·14·10·6·6. Todos los que juegan, +2.'],
    mat: ['TV y celulares'],
    win: 'Top 5: 20·14·10·6·6 (doble). Todos los que juegan, +2.', peques: 'Un adulto les lee y ellos eligen.', mayores: 'Igual que en la ronda anterior.', tip: 'Apaguen las luces y suban el volumen: es el momento épico.' },
  { n: 15, name: 'Apaga la vela con el plato', icon: '🕯️', theme: 'fogata', block: 'Destreza y carreritas', fmt: 'Contrarreloj por turnos', mins: 12, met: 'time', unit: 's', timer: 30,
    steps: [['🍽️', 'Plato de papel sujeto con los dientes'], ['💨', 'Abanica con la cabeza, sin tocar la vela'], ['⏱️', 'Máximo 30 s; si tocas, +5 s']],
    full: ['Un adulto enciende la vela y marca la línea de juego a unos 40 cm.', 'Cabello recogido, sin bufandas, manos atrás.', 'Toma un plato de papel con los dientes por la orilla.', 'Al «¡ya!», abanica moviendo la cabeza hasta apagar la vela, sin cruzar la línea.', 'Máximo 30 s. Si toca la vela o la mesa con el plato, +5 s.'],
    mat: ['Vela de pilar en plato de cerámica', 'Encendedor y vaso de agua', 'Platos de papel'],
    win: 'Mejor tiempo: 10·7·5·3·3. Empate: duelo.', peques: 'Menores de 6: vela LED o una bolita de papel que deben tirar.', mayores: 'Pueden sostener el plato con la mano y abanicar sentados.', tip: 'Seguridad primero: cabello recogido y un adulto siempre junto a la vela.' },
  { n: 16, name: 'Dibujo sobre la cabeza', icon: '🎨', theme: 'galeria', block: 'Risas y creatividad', fmt: 'Todos contra todos', mins: 10, met: 'score', unit: 'partes', vote: 2,
    steps: [['🍽️', 'Plato sobre tu cabeza, plumón en mano'], ['⛄', 'Dibuja lo que dicta el juez (8 s por parte)'], ['🗳️', 'Después, el público vota los más chistosos']],
    full: ['Todos se sientan con un plato de papel y un plumón.', 'Ponen el plato sobre la cabeza, con la parte de abajo hacia arriba.', 'Ronda 1, muñeco de nieve: cuerpo, cabeza, ojos, nariz de zanahoria, bufanda, sombrero y 3 botones.', 'Ronda 2, reno: cabeza, orejas, astas, ojos, nariz roja y sonrisa.', 'Nadie puede bajar el plato hasta que termine la ronda.'],
    mat: ['Platos de papel', 'Plumones gruesos', 'Cronómetro'],
    win: '1 punto por parte en su lugar y +2 a los 3 dibujos más chistosos votados por todos.', peques: 'Pueden dibujar con el plato en las piernas y los ojos cerrados.', mayores: 'Con el plato apoyado en la cabeza sin estirar el brazo.', tip: 'Muestren los dibujos en el tendedero junto a las casitas.' },
  { n: 17, name: 'Moños al tazón a ciegas', icon: '🎀', theme: 'luces', block: 'Destreza y carreritas', fmt: 'Contrarreloj por turnos', mins: 12, met: 'count', unit: 'moños', timer: 30,
    steps: [['👀', 'Mira la mesa 5 segundos'], ['🙈', 'Con los ojos vendados, 30 s'], ['🎀', 'Mete moños al tazón sin tocarlo']],
    full: ['Pon el tazón en la mesa y la bandeja con 20 moños a un lado; marca dónde se para el jugador (50 cm).', 'El jugador ve la mesa 5 segundos y luego se le vendan los ojos.', 'Tiene 30 segundos para tomar moños, uno por uno, y dejarlos dentro del tazón.', 'No puede tocar ni mover el tazón; si lo toca, se acaba su turno.', 'El juez cuenta los moños dentro del tazón.'],
    mat: ['1 tazón grande', '20 moños', 'Bufanda o antifaz'],
    win: 'Más moños dentro: 10·7·5·3·3.', peques: 'Sin venda, con los ojos cerrados y el tazón más cerca.', mayores: 'Sentados y con 15 segundos extra.', tip: 'El público grita «¡frío!» o «¡caliente!» solo en la ronda final.' },
  { n: 18, name: 'Suéter con globo', icon: '🎈', theme: 'fogata', block: 'Destreza y carreritas', fmt: 'Eliminatorias + final', mins: 12, met: 'order', unit: '', group: 3,
    steps: [['🎈', 'Mantén el globo en el aire'], ['🧥', 'Mientras tanto, ponte el suéter completo'], ['⬇️', 'Si el globo cae, te lo quitas y empiezas']],
    full: ['Rondas de 3 personas, cada una con un suéter en el piso y un globo.', 'Al «¡ya!», lanzan su globo y lo mantienen en el aire con toquecitos.', 'Mientras tanto, se ponen el suéter completo: cabeza y los dos brazos.', 'Si el globo toca el piso, se quitan el suéter y empiezan de nuevo.', 'Gana la ronda quien termine con el suéter puesto y el globo en la mano.'],
    mat: ['3 suéteres grandes', 'Globos inflados + repuestos'],
    win: 'Los ganadores de ronda pasan a la final: 10·7·5·3·3.', peques: 'Usan una sudadera abierta y pueden atrapar el globo.', mayores: 'Lo juegan sentados con un globo grande, o como jueces.', tip: 'Usen suéteres feos navideños: las fotos son las mejores de la noche.' },
  { n: 19, name: 'Galleta del Grinch', icon: '🍪', theme: 'teatro', block: 'Destreza y carreritas', fmt: 'Eliminatorias + final', mins: 10, met: 'order', unit: '', timer: 60, group: 6,
    steps: [['🍪', 'Galleta en la frente, cabeza hacia atrás'], ['😬', 'Llévala a la boca solo con la cara'], ['🥇', 'El primero en morderla gana']],
    full: ['Antes de empezar, pregunta si alguien tiene alergia al trigo o al gluten.', 'Rondas de 6 personas sentadas, con la cabeza hacia atrás.', 'El juez pone una galleta en la frente de cada jugador.', 'Al «¡ya!», la llevan a la boca solo moviendo la cara, sin manos.', 'Gana la ronda el primero en morderla; los ganadores van a la final.'],
    mat: ['Galletas Marías (2 por persona)', 'Servilletas'],
    win: 'Final: 10·7·5·3·3.', peques: 'Pueden empezar con la galleta en la nariz.', mayores: 'Sentados y con 30 segundos extra.', tip: 'Tiempo máximo de 60 segundos por ronda.' },
  { n: 20, name: 'Trineos soplados', icon: '🛷', theme: 'ventisca', block: 'Destreza y carreritas', fmt: 'Eliminatorias + final', mins: 10, met: 'order', unit: '', group: 4,
    steps: [['🎐', 'Tu pompón es el trineo, en la salida'], ['💨', 'Sopla por el popote, sin tocarlo'], ['🏁', 'Si se sale del carril, vuelve a empezar']],
    full: ['Marca 4 carriles en la mesa con masking, con salida y meta.', 'Rondas de 4: cada jugador pone su pompón en la salida.', 'Al «¡ya!», soplan por el popote para llevarlo a la meta sin tocarlo.', 'Si el pompón se sale del carril, regresa a la salida.', 'Gana la ronda el primero en cruzar la meta; los ganadores van a la final.'],
    mat: ['Popotes', '4 pompones', 'Masking (4 carriles de 1.5 m)'],
    win: 'Final: 10·7·5·3·3.', peques: 'Carril más corto.', mayores: 'Carril más corto y pueden jugar sentados.', tip: 'Cada quien usa su propio popote.' },
];

/** Programa de la noche según la guía v6 (orden de la cola). */
export const PROGRAMA_IDS = ['g04', 'g05', 'g16', 'g06', 'g07', 'g08', 'g15', 'g09', 'copa', 'descanso', 'g10', 'g17', 'g18', 'g11', 'g19', 'g12', 'g20', 'g13', 'g03', 'g02', 'g14', 'podium'];

/** Cada cuántos juegos hay un bloque nuevo (para el aviso «Bono de espíritu máx. 3 por bloque»). */
export const BONO_ESPIRITU = 3;

// ---------- Contenido de los juegos digitales ----------
/** Bingo de Año Nuevo: cada tarjeta lleva 8 casillas de buscar y 8 mini retos, sacados de estos bancos. */
export const BINGO_BUSCAR = [
  'Se come las 12 uvas a tiempo', 'Ya rompió un propósito de este año', 'Trae algo rojo o amarillo para la suerte', 'Ha salido con maletas a dar la vuelta',
  'Quiere viajar en 2027', 'Ya tiene su propósito para 2027', 'Aprendió algo nuevo este año', 'Conoció un lugar nuevo este año',
  'Pasó un Año Nuevo lejos de casa', 'Se ha dormido antes de las 12', 'Barre la casa para sacar lo malo', 'Cocinó algo para hoy',
  'Estrenó algo hoy', 'Hizo un amigo nuevo este año', 'Llora con los abrazos de las 12', 'Baila hasta que se acaba la música',
];
export const BINGO_RETOS = [
  'Cuenten del 10 al 1 gritando', 'Brinden con vasos vacíos', 'Pónganse un moño y hagan pose', '5 segundos de su mejor baile',
  'Dense un abrazo de Año Nuevo', 'Digan los 12 meses de un jalón', 'Inventen un saludo secreto', 'Imiten fuegos artificiales',
  'Finjan comer 12 uvas rapidísimo', 'Canten algo a dúo', 'Choquen las palmas 12 veces', 'Cuéntense lo mejor de su 2026',
  'Hagan una porra para 2027', 'Caminen con maletas invisibles', 'Digan «feliz año» en otro idioma', 'Sean estatuas por 10 segundos',
];
/** Código del Grinch: 4 pruebas, cada una da un dígito. Código: 3-9-7-6. */
export const GRINCH = {
  code: '3976',
  tests: [
    { icon: '🕵️', t: 'El intruso', q: '1) Reno · 2) Estrella · 3) Calabaza · 4) Campana. ¿Cuál NO es navideño? Escribe su número.', hint: 'Dígito 1' },
    { icon: '🥳', t: 'Las posadas', q: '¿Cuántos días duran las posadas, del 16 al 24 de diciembre?', hint: 'Dígito 2' },
    { icon: '🪅', t: 'La piñata', q: '¿Cuántos picos tiene la piñata tradicional?', hint: 'Dígito 3' },
    { icon: '⛄', t: 'El muñeco', q: '3 bolas de nieve + 2 ojos + 1 nariz de zanahoria. ¿Cuántas piezas tiene el muñeco?', hint: 'Dígito 4' },
  ],
};
/** Atínale a la canción: solo títulos y una pista en emojis (sin letras de canciones). */
export const CANCIONES_G: { t: string; e: string }[] = [
  { t: 'Los peces en el río', e: '🐟🐟🏞️' }, { t: 'Campana sobre campana', e: '🔔⬆️🔔' }, { t: 'Noche de paz', e: '🌙🤫🕊️' },
  { t: 'Arre borriquito', e: '🫏➡️⭐' }, { t: 'Cascabel', e: '🔔🛷❄️' }, { t: 'Blanca Navidad', e: '⬜🎄🎶' },
  { t: 'Feliz Navidad', e: '🎅🎸💃' }, { t: 'Rodolfo el reno', e: '🦌🔴👃' }, { t: 'Jingle Bell Rock', e: '🔔🪨🕺' },
  { t: 'Last Christmas', e: '⏮️🎄💔' }, { t: 'All I Want for Christmas Is You', e: '🙋🎁❤️' }, { t: 'Ya llegó la Navidad', e: '🚪🎄🎉' },
];
export const RETOS_BAILE = ['En un pie', 'Pose de árbol de Navidad', 'Cara de Grinch', 'De puntitas', 'Brazos de reno', 'Estatua de muñeco de nieve'];
