import { foto } from './foto';
import { reaccion } from './reaccion';
import { invitado } from './invitado';
import type { Game } from './types';
import { lobby } from './lobby';
import { podium, descanso } from './podium';
import { trivia } from './trivia';
import { ruleta } from './ruleta';
import { probable } from './probable';
import { pictionary } from './pictionary';
import { sopa } from './sopa';
import { memorama } from './memorama';
import { verdades } from './verdades';
import { renos } from './renos';
import { karaoke } from './karaoke';
import { plainStations } from './estacion';
import { bingo, congelado, grinch, cancion } from './digitales';
import { g11, g14 } from './triviaG';
import { PROGRAMA_IDS } from './guia';

/** Los 20 juegos de la guía v6, en su orden (01–20). Sus puntos cuentan para el campeonato. */
export const GUIA: Game[] = [...plainStations, bingo, congelado, grinch, cancion, g11, g14].sort((a, b) => a.n! - b.n!);

/** Juegos digitales extra: para el descanso o si sobra tiempo. Sus puntos van aparte y no cuentan para el campeonato. */
export const EXTRAS: Game[] = [trivia, ruleta, probable, pictionary, sopa, memorama, verdades, renos, karaoke, reaccion, invitado, foto]
  .map((g) => ({ ...g, extra: true, blurb: `Extra · ${g.blurb}`, mins: g.mins ?? 10 }));

export const GAMES: Game[] = [lobby, ...GUIA, descanso, ...EXTRAS, podium];
export const BY_ID: Record<string, Game> = Object.fromEntries(GAMES.map((g) => [g.id, g]));
/** Orden por defecto del programa de la fiesta (guía v6). Las estaciones 01 (casitas) abren desde la llegada. */
export const DEFAULT_QUEUE = [...PROGRAMA_IDS];
