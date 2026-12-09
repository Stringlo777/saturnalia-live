// Contenido de los juegos. La respuesta correcta de la trivia es SIEMPRE el índice 0 (se baraja al usarla).
export const TRIVIA: { r: string; x2?: boolean; q: [string, string[]][] }[] = [
  { r: 'Ronda peques', q: [
    ['¿De qué color es la nariz de Rodolfo?', ['Roja', 'Azul', 'Verde', 'Amarilla']],
    ['¿Qué animales jalan el trineo de Santa?', ['Renos', 'Caballos', 'Perros', 'Pingüinos']],
    ['¿Qué se rompe con un palo en las posadas?', ['La piñata', 'Un globo', 'Una caja', 'Un plato']],
    ['¿Qué se pone hasta arriba del árbol?', ['Una estrella', 'Un zapato', 'Un gorro', 'Una taza']],
    ['¿Dónde vive Santa Claus?', ['En el Polo Norte', 'En la playa', 'En la luna', 'En el desierto']],
    ['¿De qué está hecho un muñeco de nieve?', ['De nieve', 'De arena', 'De papel', 'De queso']]] },
  { r: 'Navidad en México', q: [
    ['¿Cuántos días duran las posadas?', ['9', '7', '12', '24']],
    ['¿Qué día empiezan las posadas?', ['16 de diciembre', '1 de diciembre', '12 de diciembre', '20 de diciembre']],
    ['¿Cuántos picos tiene la piñata tradicional?', ['7', '5', '9', '12']],
    ['¿Qué fruta pequeña y anaranjada lleva el ponche?', ['Tejocote', 'Uva', 'Manzana', 'Ciruela pasa']],
    ['¿Qué bebida caliente de maíz no falta en una posada?', ['Atole', 'Tepache', 'Horchata', 'Tejuino']],
    ['¿Qué se esconde en la Rosca de Reyes?', ['Un muñequito', 'Una moneda', 'Un dulce', 'Una almendra']],
    ['Quien saca el muñequito invita tamales el…', ['2 de febrero', '6 de enero', '14 de febrero', '1 de marzo']],
    ['¿Qué flor roja es el símbolo navideño de México?', ['Nochebuena', 'Rosa', 'Girasol', 'Tulipán']],
    ['¿Qué fruta no falta en las bolsitas de aguinaldo?', ['Mandarina', 'Plátano', 'Sandía', 'Piña']],
    ['¿Qué canción se canta al pedir posada?', ['«Entren santos peregrinos»', '«Noche de paz»', '«Cascabel»', '«Jingle Bells»']],
    ['¿En qué fecha es la Nochebuena?', ['24 de diciembre', '25 de diciembre', '31 de diciembre', '6 de enero']],
    ['¿Qué ensalada roja y verde se come en Nochebuena?', ['Ensalada de Nochebuena', 'Ensalada César', 'Ensalada rusa', 'Ensalada de nopales']]] },
  { r: 'Saturnalia y el mundo', q: [
    ['¿A qué dios romano se dedicaba la Saturnalia?', ['Saturno', 'Júpiter', 'Marte', 'Neptuno']],
    ['¿Cuál era el saludo de la Saturnalia?', ['¡Io, Saturnalia!', '¡Ave, César!', '¡Carpe diem!', '¡Feliz Saturno!']],
    ['¿Dónde nació el árbol de Navidad moderno?', ['Alemania', 'Estados Unidos', 'Italia', 'México']],
    ['¿Dónde es tradición cenar pollo frito en Navidad?', ['Japón', 'Brasil', 'Canadá', 'Francia']],
    ['¿Cómo se dice «Feliz Navidad» en italiano?', ['Buon Natale', 'Joyeux Noël', 'Frohe Weihnachten', 'Feliz Natal']]] },
  { r: 'Villancicos y películas (vale doble)', x2: true, q: [
    ['🐟 🐟 🏞️ ¿Qué villancico es?', ['Los peces en el río', 'Noche de paz', 'Blanca Navidad', 'Ya llegó la Navidad']],
    ['🔔 ⬆️ 🔔 ¿Qué villancico es?', ['Campana sobre campana', 'Cascabel', 'Noche de paz', 'Los peces en el río']],
    ['🌙 🤫 🕊️ ¿Qué villancico es?', ['Noche de paz', 'Blanca Navidad', 'Campana sobre campana', 'Los peces en el río']],
    ['¿Cómo se llama el niño de «Mi pobre angelito»?', ['Kevin', 'Buddy', 'Charlie', 'Max']],
    ['¿Qué personaje verde odia la Navidad?', ['El Grinch', 'Shrek', 'Hulk', 'Kermit']],
    ['¿En qué película un humano criado por duendes busca a su papá?', ['Elf', 'Mi pobre angelito 2', 'Santa Cláusula', 'El expreso polar']],
    ['⬜ 🎄 🎶 ¿Qué villancico es?', ['Blanca Navidad', 'Noche de paz', 'Campana sobre campana', 'Cascabel']],
    ['🛷 🔔 ❄️ ¿Qué villancico es?', ['Cascabel', 'Noche de paz', 'Los peces en el río', 'Blanca Navidad']],
    ['¿Cómo se llama el reno de la nariz roja?', ['Rodolfo', 'Cometa', 'Trueno', 'Cupido']],
    ['¿Qué película tiene a Jack Skellington?', ['Pesadilla antes de Navidad', 'Elf', 'Klaus', 'Scrooged']]] },
];

export const RETOS = [
  'Baila 20 segundos sin música', 'Canta un villancico a todo pulmón', 'Imita a Santa Claus', 'Di «Feliz Navidad» en 3 idiomas',
  'Haz tu mejor cara de Grinch', 'Cuenta un chiste navideño', 'Camina como pingüino hasta la puerta', 'Abraza a 3 personas',
  'Imita a un reno enojado', 'Di un trabalenguas navideño', 'Haz un brindis con rima', 'Actúa una escena de «Mi pobre angelito»',
  'Cuenta tu mejor recuerdo de Navidad', 'Baila como muñeco de nieve derritiéndose', 'Haz 10 sentadillas de elfo',
];
export const PROBABLE = [
  '¿Quién es más probable que se coma todo el turrón?', '¿Quién es más probable que se quede dormido en la cena?',
  '¿Quién es más probable que llore con una película navideña?', '¿Quién es más probable que abra los regalos antes de tiempo?',
  '¿Quién es más probable que cante más fuerte los villancicos?', '¿Quién es más probable que se pierda en el recalentado?',
  '¿Quién es más probable que le toque romper la piñata y falle?', '¿Quién es más probable que repita el postre tres veces?',
  '¿Quién es más probable que se disfrace de Santa sin que se lo pidan?', '¿Quién es más probable que llegue tarde a la cena?',
  '¿Quién es más probable que regale calcetines?', '¿Quién es más probable que guarde el moño del regalo?',
];
export const PALABRAS = [
  'reno', 'piñata', 'regalo', 'estrella', 'muñeco de nieve', 'árbol de Navidad', 'campana', 'chimenea', 'trineo', 'bastón de dulce',
  'galleta', 'pavo', 'corona', 'calcetín', 'guirnalda', 'vela', 'ponche', 'pastor', 'Santa Claus', 'duende', 'luces', 'bola de nieve',
];
export const SOPA = [
  ['NAVIDAD', 'RENO', 'ESTRELLA', 'POSADA', 'PINATA', 'PONCHE', 'REGALO', 'NIEVE'],
  ['CAMPANA', 'TURRON', 'SANTA', 'TAMAL', 'TRINEO', 'DUENDE', 'ADORNO', 'BELEN'],
  ['SATURNO', 'ROSCA', 'LUCES', 'GALLETA', 'ANGEL', 'PASTOR', 'CENA', 'ARBOL'],
];
export const MEMO = ['🎄', '⭐', '🎅', '🦌', '🔔', '🎁', '⛄', '🍪'];
export const CANCIONES: { t: string; l: string[] }[] = [
  { t: 'Los peces en el río', l: ['Pero mira cómo beben los peces en el río,', 'pero mira cómo beben por ver a Dios nacido.', 'Beben y beben y vuelven a beber,', 'los peces en el río por ver a Dios nacer.'] },
  { t: 'Campana sobre campana', l: ['Campana sobre campana,', 'y sobre campana una,', 'asómate a la ventana,', 'verás al Niño en la cuna.'] },
  { t: 'Noche de paz', l: ['Noche de paz, noche de amor,', 'todo duerme en derredor,', 'entre los astros que esparcen su luz,', 'bella anunciando al niñito Jesús.'] },
  { t: 'Arre borriquito', l: ['Arre borriquito, vamos a Belén,', 'que mañana es fiesta y al otro también.', 'Arre borriquito, vamos a Belén,', 'que mañana es fiesta y al otro también.'] },
  { t: 'Cascabel (Jingle Bells)', l: ['Cascabel, cascabel,', 'hermoso cascabel,', 'llévame en tu trineo', 'por la nieve, por el bosque, ¡hey!'] },
];
