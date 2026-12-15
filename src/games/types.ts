import type { Pub, Room } from '../shared/types';

/** Lo que ve un juego al dibujar su pantalla (TV o celular). */
export interface View {
  pub: Pub;
  me: string;                       // id del jugador ('' en TV)
  role: 'tv' | 'player';
  send(m: any): void;               // mensaje al anfitrión
  now(): number;                    // reloj sincronizado con la consola
  local: Record<string, any>;       // estado local, se reinicia con cada ronda (rk)
  rerender(): void;
  saveLocal(): void;
}
/** Lo que puede hacer un juego desde la consola (autoridad del juego). */
export interface HostCtx {
  room: Room;
  ids(): string[];
  nm(id: string): string;
  /** `game` permite acreditar puntos a otro juego (p. ej. 'bono'). */
  award(id: string, pts: number, why?: string, game?: string): void;
  revokeEntry(id: number): void;
  push(): void;
  to(id: string, msg: any): void;     // mensaje privado a un celular
  bcast(msg: any): void;              // mensaje efímero a todos
  newRound(): void;                   // sube rk: los celulares reinician su estado local
  now(): number;
}
/** Qué sigue en la consola: alimenta la tarjeta «Ahora → Siguiente» y el botón principal. */
export interface Paso {
  /** Etiqueta de «Ahora», p. ej. «Pregunta 4 de 12». */
  ahora: string;
  /** El botón principal: uno del panel (se busca por data-a y data-v) o pasar al siguiente juego. */
  accion?: { a: string; v?: string; label?: string } | 'next';
  /** Si no hay acción posible, lo que se espera (el botón principal aparece apagado). */
  espera?: string;
  /** «Siguiente»: título, qué pasa al tocar y la frase corta para decir en voz alta. */
  sigue?: string; texto?: string; di?: string;
  /** «Después: …» */
  luego?: string;
  /** Aviso bajo el botón principal. */
  auto?: string;
  /** Reloj de «Ahora» (hora de fin, en ms). */
  reloj?: number;
  /** Avance: paso actual (1 a n) de n. */
  avance?: [number, number];
}
export interface Game {
  id: string; name: string; icon: string; theme: string; blurb: string;
  paso?(c: HostCtx, g: any): Paso;
  /** Juego extra digital: sus puntos no cuentan para el campeonato de la guía. */
  extra?: boolean;
  /** Número en la guía (1-20) y minutos estimados para el programa. */
  n?: number; mins?: number;
  /** Conserva su estado al cambiar de juego (estaciones abiertas toda la noche). */
  keep?: boolean;
  init(): any;
  /** Mensaje de un celular (ya validado: jugador existe y rk coincide). */
  onMsg?(c: HostCtx, g: any, pid: string, m: any): void;
  panel(c: HostCtx, g: any): string;           // HTML de la consola; usa data-a="acción" data-v="valor"
  act(c: HostCtx, g: any, a: string, v: string): void;
  tick?(c: HostCtx, g: any): void;             // cada 250 ms en la consola
  tv(g: any, v: View): string;
  play(g: any, v: View): string;
  /** Tras dibujar (puede enganchar canvas, etc.). */
  mount?(root: HTMLElement, g: any, v: View): void;
  /** En cada estado nuevo SIN redibujar (barras de progreso, contadores). */
  live?(root: HTMLElement, g: any, v: View): void;
  /** Mensajes efímeros (trazos de dibujo…) que llegan directo a TV/celulares. */
  raw?(root: HTMLElement, m: any, v: View): void;
  /** Claves de g que no obligan a redibujar. */
  volatile?: string[];
  /** Mensajes que se guardan en la tabla answers. */
  persist?: string[];
}
