// Contenido de los juegos. La respuesta correcta de la trivia es SIEMPRE el índice 0 (se baraja al usarla).
export const TRIVIA: { r: string; x2?: boolean; q: [string, string[]][] }[] = [
  { r: 'Ronda peques', q: [
    ['¿Cuántas uvas se comen a la medianoche?', ['12', '3', '20', '50']],
    ['¿Con qué mes empieza el año?', ['Enero', 'Marzo', 'Julio', 'Diciembre']],
    ['¿Qué truena en el cielo y brilla de colores?', ['Los fuegos artificiales', 'Las nubes', 'Los aviones', 'Las estrellas']],
    ['¿Qué gritamos después de «3, 2, 1»?', ['¡Feliz año!', '¡Buenas noches!', '¡A dormir!', '¡Provecho!']],
    ['¿Cuántos meses tiene un año?', ['12', '7', '10', '30']],
    ['¿Qué año sigue después de 2026?', ['2027', '2025', '2030', '2062']]] },
  { r: 'Año Nuevo en México', q: [
    ['¿Cuántas uvas se comen con las campanadas?', ['12', '10', '7', '24']],
    ['¿Qué se pide con cada uva?', ['Un deseo', 'Un regalo', 'Un abrazo', 'Un baile']],
    ['¿Qué se saca a pasear para atraer viajes?', ['Las maletas', 'Las sillas', 'Los zapatos', 'Las cobijas']],
    ['¿Qué color se usa en Año Nuevo para atraer el amor?', ['Rojo', 'Amarillo', 'Verde', 'Blanco']],
    ['¿Y qué color se usa para atraer el dinero?', ['Amarillo', 'Rojo', 'Rosa', 'Morado']],
    ['¿Qué se barre hacia la calle para sacar lo malo?', ['La casa', 'El patio del vecino', 'El techo', 'El coche']],
    ['¿Qué semilla se reparte para llamar a la abundancia?', ['Lentejas', 'Café', 'Cacahuates', 'Girasol']],
    ['¿Cómo se le dice a comer otra vez lo de la cena al día siguiente?', ['Recalentado', 'Sobremesa', 'Merienda', 'Itacate']],
    ['¿Qué platillo de fin de año lleva mole y tortitas de camarón?', ['Romeritos', 'Pozole', 'Chilaquiles', 'Tinga']],
    ['¿Qué bebida caliente de frutas se sirve en estas fiestas?', ['Ponche', 'Tepache', 'Horchata', 'Tejuino']],
    ['¿Qué día llegan los Reyes Magos?', ['6 de enero', '1 de enero', '2 de febrero', '14 de febrero']],
    ['¿Qué se esconde en la Rosca de Reyes?', ['Un muñequito', 'Una moneda', 'Un dulce', 'Una almendra']]] },
  { r: 'Saturnalia y el mundo', q: [
    ['¿A qué dios romano se dedicaba la Saturnalia?', ['Saturno', 'Júpiter', 'Marte', 'Neptuno']],
    ['¿Cuál era el saludo de la Saturnalia?', ['¡Io, Saturnalia!', '¡Ave, César!', '¡Carpe diem!', '¡Feliz Saturno!']],
    ['¿De qué país viene la tradición de las 12 uvas?', ['España', 'Italia', 'Francia', 'Alemania']],
    ['¿Qué baja en Times Square a la medianoche?', ['Una esfera luminosa', 'Una campana', 'Un globo', 'Una bandera']],
    ['¿Cómo se dice «Feliz año nuevo» en italiano?', ['Buon anno', 'Bonne année', 'Frohes neues Jahr', 'Feliz ano novo']]] },
  { r: 'Música y tradiciones (vale doble)', x2: true, q: [
    ['🐐 🫏 👵 ¿Qué canción de fin de año es?', ['El año viejo', 'Cielito lindo', 'La bamba', 'Las mañanitas']],
    ['¿Quién hizo famosa «El año viejo»?', ['Tony Camargo', 'Pedro Infante', 'José José', 'Juan Gabriel']],
    ['¿Qué grupo canta «Un año más»?', ['Mecano', 'Timbiriche', 'Menudo', 'Hombres G']],
    ['¿Qué grupo sueco canta «Happy New Year»?', ['ABBA', 'Roxette', 'Ace of Base', 'Europe']],
    ['¿Qué canción escocesa se canta a la medianoche en muchos países?', ['Auld Lang Syne', 'Yesterday', 'Imagine', 'Greensleeves']],
    ['¿Qué ciudad lanza fuegos artificiales junto a su Ópera y su puente?', ['Sídney', 'Roma', 'Tokio', 'Lima']],
    ['¿Cuál de estos países recibe primero el Año Nuevo?', ['Kiribati', 'México', 'España', 'Brasil']],
    ['¿Qué se quema en muchos pueblos para despedir el año?', ['Un muñeco de Año Viejo', 'Una maleta', 'Un sombrero', 'Una escoba']],
    ['¿Cuántos días tuvo el 2026?', ['365', '366', '360', '364']],
    ['¿En qué ciudad está la Puerta del Sol, donde suenan las 12 campanadas?', ['Madrid', 'Barcelona', 'Sevilla', 'Valencia']]] },
];

export const RETOS = [
  'Baila 20 segundos sin música', 'Canta tu canción favorita a todo pulmón', 'Haz la cuenta regresiva en cámara lenta', 'Di «Feliz año» en 3 idiomas',
  'Pon tu mejor cara de medianoche', 'Cuenta un chiste', 'Camina con una maleta invisible hasta la puerta', 'Abraza a 3 personas',
  'Imita fuegos artificiales con todo y sonido', 'Di un trabalenguas', 'Haz un brindis con rima', 'Actúa cómo comes 12 uvas en 12 segundos',
  'Cuenta tu mejor recuerdo de 2026', 'Baila como globo que se desinfla', 'Haz 10 sentadillas de propósito de año nuevo',
];
export const PROBABLE = [
  '¿Quién es más probable que se atragante con las uvas?', '¿Quién es más probable que se quede dormido antes de las 12?',
  '¿Quién es más probable que llore en el abrazo de Año Nuevo?', '¿Quién es más probable que rompa su propósito el 2 de enero?',
  '¿Quién es más probable que cante más fuerte?', '¿Quién es más probable que se acabe el recalentado?',
  '¿Quién es más probable que salga a correr con la maleta?', '¿Quién es más probable que repita el postre tres veces?',
  '¿Quién es más probable que baile hasta que amanezca?', '¿Quién es más probable que llegue tarde a la cena?',
  '¿Quién es más probable que mande un audio de 5 minutos a las 12?', '¿Quién es más probable que siga escribiendo 2026 en marzo?',
];
export const PALABRAS = [
  'uvas', 'brindis', 'maleta', 'reloj', 'fuegos artificiales', 'confeti', 'campana', 'globo', 'abrazo', 'gorro de fiesta',
  'escoba', 'pavo', 'corona', 'calendario', 'serpentina', 'vela', 'ponche', 'cohete', 'rosca de Reyes', 'bailarina', 'luces', 'lentejas',
];
export const SOPA = [
  ['BRINDIS', 'UVAS', 'ENERO', 'FIESTA', 'CONFETI', 'ABRAZO', 'DESEO', 'RELOJ'],
  ['CAMPANA', 'MALETA', 'COHETE', 'GLOBO', 'SIDRA', 'PONCHE', 'BAILE', 'MUSICA'],
  ['SATURNO', 'ROSCA', 'LUCES', 'LENTEJA', 'REYES', 'FAMILIA', 'CENA', 'SUERTE'],
];
export const MEMO = ['🥂', '🍇', '🎆', '⏰', '🧳', '🎉', '🔔', '🎁'];
/** Coplas tradicionales (dominio público). */
export const CANCIONES: { t: string; l: string[] }[] = [
  { t: 'Cielito lindo', l: ['Ay, ay, ay, ay,', 'canta y no llores,', 'porque cantando se alegran,', 'cielito lindo, los corazones.'] },
  { t: 'La bamba', l: ['Para bailar la bamba,', 'para bailar la bamba se necesita', 'una poca de gracia,', 'una poca de gracia y otra cosita.'] },
  { t: 'Las mañanitas', l: ['Estas son las mañanitas', 'que cantaba el rey David;', 'hoy, por ser día de tu santo,', 'te las cantamos a ti.'] },
  { t: 'La cucaracha', l: ['La cucaracha, la cucaracha', 'ya no puede caminar,', 'porque no tiene, porque le faltan', 'las dos patitas de atrás.'] },
  { t: 'De colores', l: ['De colores,', 'de colores se visten los campos', 'en la primavera.'] },
];
