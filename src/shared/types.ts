export type Cat = 'Peques' | 'Chavos' | 'Adultos' | 'Sabios';
export interface Player { n: string; c: Cat; seen: number; seat?: string }
export interface Entry { id: number; pid: string; pts: number; game: string; why: string; rk: number; edition?: number; void?: boolean }
export interface Trans { id: string; until: number }
/** Estado completo de la sala (vive en la consola y se respalda en Supabase). */
export interface Room {
  savedAt?: number;
  code: string;
  game: string;          // id del juego activo (lobby, trivia, podium…)
  g: any;                // estado del juego activo (público)
  rk: number;            // cambia en cada juego/ronda: reinicia estado local de los celulares
  players: Record<string, Player>;
  ledger: Entry[];       // bitácora de puntos (permite deshacer)
  queue: string[];       // cola del programa
  trans: Trans | null;   // telón + cuenta regresiva en curso
  keep?: Record<string, any>;   // estado guardado de las estaciones (casitas, puzzle, pingüino…)
  archive?: Record<string, any>;
}
/** p = puntos del campeonato (juegos de la guía + bonos) · x = puntos de los juegos extra. */
export interface PubPlayer { n: string; c: Cat; p: number; last: number; x: number }
/** Lo que se transmite a TV y celulares. */
export interface Pub {
  game: string; g: any; rk: number; trans: Trans | null; now: number; code: string; join?: string;
  players: Record<string, PubPlayer>; top: string[];
}
export interface Net {
  id: string;
  code: string;
  send(m: any): void;
  onMsg(fn: (m: any) => void): void;
  onStatus(fn: (ok: boolean) => void): void;
}
