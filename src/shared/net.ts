import { createClient, type SupabaseClient, type RealtimeChannel } from '@supabase/supabase-js';
import type { Net, Room } from './types';
import { uuid } from './util';

declare global { interface Window { SAT_LOCAL?: boolean; SAT_SUPABASE?: { url: string; key: string }; SAT_RITMO_NUBE?: boolean } }
export const IS_LOCAL = !!window.SAT_LOCAL || new URLSearchParams(location.search).has('local');
/**
 * ¿Hay que ahorrar mensajes? El plan gratis de Supabase permite 100 por segundo y cada pantalla que recibe uno cuenta.
 * En local no hay límite; `SAT_RITMO_NUBE` (herramienta de carga y pruebas) pide el mismo ritmo para poder medirlo.
 */
export const AHORRO = !IS_LOCAL || !!window.SAT_RITMO_NUBE;

/** `?as=Ana` separa la identidad de cada pestaña: varios «celulares» en un mismo navegador (pruebas y video). */
export const AS = new URLSearchParams(location.search).get('as') ?? '';
// `SAT_SUPABASE` solo lo definen las pruebas, para apuntar a un Supabase de mentira.
const URL_ = window.SAT_SUPABASE?.url ?? import.meta.env.VITE_SUPABASE_URL as string, KEY = window.SAT_SUPABASE?.key ?? import.meta.env.VITE_SUPABASE_KEY as string;
let sb: SupabaseClient | null = null;
const db = () => (sb ||= createClient(URL_, KEY, { auth: { persistSession: true, autoRefreshToken: true, ...(AS ? { storageKey: `sat-auth-${AS}` } : {}) }, realtime: { params: { eventsPerSecond: 40 } } }));

/** Fallo pasajero (sin red, servidor ocupado, límite de intentos): vale la pena reintentar solo. */
export class Pasajero extends Error {
  ocupado: boolean;
  constructor(message: string, ocupado = false) { super(message); this.ocupado = ocupado; }
}
const pasajero = (status = 0) =>
  status === 429 ? new Pasajero('Muchas personas están entrando desde esta red.', true)
  : !status || status >= 500 ? new Pasajero('No hay conexión en este momento.')
  : null;

export type Aviso = (fallo: Pasajero, segundos: number) => void;
/** Repite la tarea mientras el fallo sea pasajero, con espera creciente y aleatoria (para no llegar todos a la vez). */
export async function insist<T>(task: () => Promise<T>, aviso?: Aviso): Promise<T> {
  for (let n = 0; ; n++) {
    try { return await task(); } catch (e) {
      if (!(e instanceof Pasajero)) throw e;
      const ms = Math.min(e.ocupado ? 30_000 : 5_000, 2000 * 2 ** n) * (0.5 + Math.random() / 2);
      aviso?.(e, Math.ceil(ms / 1000));
      await new Promise<void>((done) => {
        const go = () => { clearTimeout(t); removeEventListener('online', go); done(); };
        const t = setTimeout(go, ms);
        addEventListener('online', go);
      });
    }
  }
}

/** supabase-js recuerda 60 s un fallo al renovar la sesión: se olvida para reintentar en cuanto vuelva la red. */
const retryRefresh = () => { (db().auth as unknown as { lastRefreshFailure: unknown }).lastRefreshFailure = null; };

/** Identidad: sesión anónima de Supabase (RLS la usa) o un id local aleatorio. */
export async function whoAmI(): Promise<string> {
  if (IS_LOCAL) {
    let id = localStorage.getItem('sat-local-id' + AS);
    if (!id) { id = uuid(); localStorage.setItem('sat-local-id' + AS, id); }
    return id;
  }
  const c = db();
  const { data, error } = await c.auth.getSession();
  if (data.session) return data.session.user.id;
  // Si solo falló renovar la sesión guardada (celular recién despierto, aún sin red), no se crea otra identidad: perdería sus puntos.
  const renovar = error && pasajero(error.status);
  if (renovar) { retryRefresh(); throw renovar; }
  const r = await c.auth.signInAnonymously();
  if (r.error) throw pasajero(r.error.status) ?? new Error('No se pudo iniciar sesión anónima: ' + r.error.message);
  if (!r.data.user) throw new Error('No se pudo iniciar sesión anónima.');
  return r.data.user.id;
}

const CODE_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ';
const newCode = () => Array.from({ length: 4 }, () => CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)]).join('');

export type Rol = 'host' | 'tv' | 'player';
/**
 * La sala se reparte en canales para que nadie reciba (y gaste) lo que no usa:
 * `up` lo escucha solo la consola, `down` los celulares y la TV, y `draw` (trazos) la consola y la TV.
 */
type Canal = 'up' | 'down' | 'draw';
const ESCUCHA: Record<Rol, Canal[]> = { host: ['up', 'draw'], tv: ['down', 'draw'], player: ['down'] };
const destino = (rol: Rol, tipo: string): Canal => (rol === 'host' ? (tipo === 'photo-tv' ? 'draw' : 'down') : tipo === 'stroke' || tipo === 'clear' ? 'draw' : 'up');

/** Conexión con la sala: el WebSocket local o los canales de Supabase Realtime. */
interface Link {
  up(): boolean;
  post(m: any): void;
  /** ¿Contesta el servidor ahora mismo? Un socket muerto puede seguir pareciendo abierto. */
  ping(): Promise<boolean>;
  /** Tira la conexión y abre una nueva (nunca quedan dos). */
  reset(): void;
}
type Deliver = (m: any) => void;
type Status = (ok: boolean) => void;

/** Pregunta algo y espera la respuesta (quien la reciba llama a los de `waiting`). */
const answers = (waiting: Set<() => void>, ask: () => void) => new Promise<boolean>((res) => {
  const end = (ok: boolean) => { clearTimeout(t); waiting.delete(yes); res(ok); };
  const yes = () => end(true);
  const t = setTimeout(end, 2500, false);
  waiting.add(yes);
  ask();
});

function localLink(code: string, rol: Rol, deliver: Deliver, status: Status): Link {
  let ws: WebSocket | undefined, retry = 0, opening = 0;
  const waiting = new Set<() => void>();
  const reset = () => {
    clearTimeout(retry); clearTimeout(opening);
    const old = ws; ws = undefined;
    if (old) { old.close(); status(false); }
    const s = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws?room=${code}&sub=${ESCUCHA[rol]}`);
    ws = s;
    opening = window.setTimeout(reset, 4000);          // intento colgado: empezar otro
    s.onopen = () => { if (ws !== s) return; clearTimeout(opening); status(true); };
    s.onmessage = (e) => {
      if (ws !== s) return;
      waiting.forEach((f) => f());
      try { const m = JSON.parse(e.data); if (m.t !== '__pong') deliver(m); } catch { /* ignorar */ }
    };
    s.onclose = () => { if (ws !== s) return; ws = undefined; clearTimeout(opening); status(false); retry = window.setTimeout(reset, 800 + Math.random() * 700); };
  };
  const up = () => ws?.readyState === 1;
  const ping = () => up() ? answers(waiting, () => ws!.send('{"t":"__ping"}')) : Promise.resolve(false);
  // Si el Wi-Fi se cae sin avisar, el navegador tarda minutos en enterarse: se pregunta cada pocos segundos.
  setInterval(async () => {
    const s = ws;
    if (document.visibilityState === 'hidden' || !up()) return;
    if (!(await ping()) && ws === s) reset();
  }, 3500);
  reset();
  return { up, ping, reset, post: (m) => ws!.send(JSON.stringify({ ...m, _ch: destino(rol, m.t) })) };
}

let sinHttpSend = false;
/** Envía a un canal sin estar suscrito (por HTTP). Falla si el servidor no lo aceptó. */
async function publicar(ch: RealtimeChannel, m: unknown) {
  if (!sinHttpSend) {
    try { await ch.httpSend('m', m, { timeout: 5000 }); return; }
    catch (e) { if (!String(e).includes('returned 404')) throw e; sinHttpSend = true; }
  }
  // Servidores anteriores a httpSend(): send() en un canal sin suscribir usa el envío HTTP clásico.
  if (await ch.send({ type: 'broadcast', event: 'm', payload: m }, { timeout: 5000 }) !== 'ok') throw new Error('No se pudo enviar');
}

function cloudLink(code: string, rol: Rol, deliver: Deliver, status: Status): Link {
  const c = db();
  // La consola envía por el WebSocket, así que también se une a `down` (solo ella escribe ahí: no recibe nada).
  const unirse: Canal[] = rol === 'host' ? [...ESCUCHA.host, 'down'] : ESCUCHA[rol];
  const canal = (n: Canal) => c.channel(`sat:${code}:${n}`, { config: { broadcast: { self: false, ack: false } } });
  let canales = new Map<Canal, RealtimeChannel>(), joined = false, closing = false, retry = 0, tries = 0;
  const waiting = new Set<() => void>();
  c.realtime.onHeartbeat((s) => { if (s === 'ok') waiting.forEach((f) => f()); });
  const open = () => {
    const mine = new Map(unirse.map((n) => [n, canal(n)]));
    const listos = new Set<Canal>();
    canales = mine;
    for (const [n, ch] of mine) {
      ch.on('broadcast', { event: 'm' }, (p) => { if (canales === mine) deliver(p.payload); });
      ch.subscribe((s) => {
        if (canales !== mine) return;                  // aviso de un canal ya descartado
        const ok = s === 'SUBSCRIBED';
        if (ok) listos.add(n); else listos.delete(n);
        joined = listos.size === mine.size;
        if (joined) { clearTimeout(retry); retry = 0; tries = 0; }
        // CHANNEL_ERROR, TIMED_OUT o CLOSED: canales nuevos (tras CLOSED la librería no lo intenta sola).
        else if (!ok) retry ||= window.setTimeout(reset, Math.min(1500, 500 * 2 ** tries++) * (0.5 + Math.random() / 2));
        if (joined || !ok) status(joined);
      }, 4000);
    }
  };
  const reset = async () => {
    if (closing) return;
    closing = true; joined = false;
    clearTimeout(retry); retry = 0;
    const old = [...canales.values()]; canales = new Map();
    status(false);
    try {
      await c.realtime.disconnect();                   // el socket puede estar muerto aunque parezca abierto
      await Promise.all(old.map((ch) => c.removeChannel(ch)));   // sin esto, channel() devolvería los canales viejos
    } catch (e) { console.warn('No se pudo cerrar la conexión anterior', e); }
    retryRefresh();                                    // si la sesión venció mientras no había red
    closing = false;
    open();
  };
  const up = () => joined && c.realtime.isConnected();
  open();

  // Celulares y TV no se suscriben a donde escriben (recibirían, y se cobraría, lo de los 30): envían por HTTP.
  const salidas = new Map<Canal, RealtimeChannel>(), filas = new Map<Canal, Promise<void>>();
  async function entregar(n: Canal, m: any) {
    if (!salidas.has(n)) salidas.set(n, canal(n));
    for (let intento = 0; ; intento++) {
      try { return await publicar(salidas.get(n)!, m); }
      catch (e) {
        if (m.t === 'hb') return;                      // un latido atrasado no sirve
        if (intento === 4) return console.warn(`[supabase] no se pudo enviar «${m.t}»`, e);
        await new Promise((done) => setTimeout(done, 500 * 2 ** intento * (0.5 + Math.random() / 2)));
      }
    }
  }
  const post = (m: any) => {
    const n = destino(rol, m.t);
    if (rol === 'host') return void canales.get(n)!.send({ type: 'broadcast', event: 'm', payload: m });
    filas.set(n, (filas.get(n) ?? Promise.resolve()).then(() => entregar(n, m)));   // en fila: no se adelantan entre sí
  };
  return {
    up,
    reset: () => void reset(),
    ping: () => up() ? answers(waiting, () => { if (!c.realtime.pendingHeartbeatRef) void c.realtime.sendHeartbeat(); }) : Promise.resolve(false),
    post,
  };
}

/** Retraso para no hablar todos a la vez al reconectar: en Supabase cada mensaje cuenta una vez por pantalla. */
export const spread = () => (AHORRO ? Math.random() * 5000 : 0);

/** Mensajes de la sala (Supabase Realtime broadcast, o WebSocket local). Se recupera solo. */
export async function openChannel(code: string, rol: Rol, aviso?: Aviso): Promise<Net> {
  const id = await insist(whoAmI, aviso);
  const subs: Deliver[] = [], stat: Status[] = [];
  let outbox: any[] = [];                              // lo que se quiso enviar sin conexión
  const status: Status = (ok) => {
    stat.forEach((f) => f(ok));
    if (ok) outbox.splice(0).forEach((m) => link.post(m));
  };
  const link = (IS_LOCAL ? localLink : cloudLink)(code, rol, (m) => subs.forEach((f) => f(m)), status);
  const send = (m: any) => {
    if (link.up()) return link.post(m);
    if (m.t === 'hb') return;                          // un latido atrasado no sirve
    if (m.t === 'state' || m.t === 'join') outbox = outbox.filter((x) => x.t !== m.t);   // solo importa el último
    outbox.push(m);
    if (outbox.length > 200) outbox.shift();
  };

  // Al desbloquear el celular, volver a la app o recuperar la red.
  let checking = false;
  const check = async () => {
    if (checking || document.visibilityState === 'hidden') return;
    checking = true;
    if (await link.ping()) status(true);               // sigue viva, pero pudimos perdernos algo: volver a pedir el estado
    else link.reset();
    checking = false;
  };
  document.addEventListener('visibilitychange', () => void check());
  addEventListener('pageshow', (e) => { if (e.persisted) link.reset(); });   // Safari devuelve la página guardada
  addEventListener('online', () => link.reset());

  return { id, code, send, onMsg: (f) => subs.push(f), onStatus: (f) => stat.push(f) };
}

// ---------- Persistencia (solo Supabase; en modo local se usa localStorage) ----------
let roomId = '';
/** Las consultas de supabase-js solo se envían al hacer .then(): sin esto «void query» no guarda nada. */
const fire = (q: PromiseLike<{ error: { message: string } | null }>, what: string) => { void q.then(({ error }) => { if (error) console.warn(`[supabase] ${what}: ${error.message}`); }); };
const lsKey = 'sat-room';

/** Consola: abre la sala guardada (recupera todo tras recargar) o crea una nueva. */
export async function hostOpenRoom(fresh: () => Room): Promise<Room> {
  const uid = await whoAmI();
  const saved = localStorage.getItem(lsKey);
  if (IS_LOCAL) {
    const st = localStorage.getItem('sat-local-state');
    if (st) { try { return JSON.parse(st) as Room; } catch { /* nueva */ } }
    const room = fresh(); room.code = newCode(); return room;
  }
  const c = db();
  if (saved) {
    const { data, error } = await c.from('rooms').select('id,code,state,host_id').eq('code', saved).maybeSingle();
    if (error) throw new Error('No se pudo recuperar la sala. Revisa la conexión y recarga la consola.');
    if (data && data.host_id === uid) {
      roomId = data.id;
      let state = data.state as Room;
      const snapshot = sessionStorage.getItem('sat-pending-' + roomId);
      if (snapshot) {
        try {
          const pending = JSON.parse(snapshot) as Room;
          if (pending.code === data.code && (pending.savedAt ?? 0) > (state?.savedAt ?? 0)) state = pending;
        } catch { /* recuperar la copia del servidor */ }
      }
      return { ...fresh(), ...state, code: data.code };
    }
  }
  for (let i = 0; i < 5; i++) {
    const room = fresh(); room.code = newCode();
    const { data, error } = await c.from('rooms').insert({ code: room.code, state: room }).select('id').single();
    if (!error && data) { roomId = data.id; localStorage.setItem(lsKey, room.code); return room; }
  }
  throw new Error('No se pudo crear la sala');
}
let saveT = 0, writing = false;
let pendingRoom: Room | undefined;
async function flushRoom() {
  saveT = 0;
  if (writing || !pendingRoom) return;
  const state = pendingRoom, revision = state.savedAt, id = roomId;
  writing = true;
  let failed = true;
  try {
    // Sin permiso sobre la fila (otra sesión, sala borrada) la respuesta es «bien» pero vacía: no se guardó nada.
    const { data, error } = await db().from('rooms').update({ state }).eq('id', id).select('id');
    failed = !!error || !data?.length;
    if (failed) console.warn('No se pudo guardar la sala:', error?.message ?? 'no se actualizó ninguna fila');
    else if (pendingRoom?.savedAt === revision) {
      pendingRoom = undefined;
      sessionStorage.removeItem('sat-pending-' + id);
    }
  } catch (error) {
    console.warn('No se pudo guardar la sala', error);
  } finally {
    writing = false;
    if (pendingRoom) saveT = window.setTimeout(flushRoom, failed ? 4000 : 1200);
  }
}
export function hostSave(room: Room) {
  localStorage.setItem(lsKey, room.code);
  if (IS_LOCAL) { localStorage.setItem('sat-local-state', JSON.stringify(room)); return; }
  room.savedAt = Math.max(Date.now(), (room.savedAt ?? 0) + 1);
  pendingRoom = room;
  if (!saveT && !writing) saveT = window.setTimeout(flushRoom, 1200);
}
export function checkpointRoom(room: Room, changed: boolean) {
  if (!localStorage.getItem(lsKey) || (!changed && !pendingRoom)) return;
  if (changed) hostSave(room);
  if (!IS_LOCAL && pendingRoom) sessionStorage.setItem('sat-pending-' + roomId, JSON.stringify(room));
}
export function hostNewRoom() { localStorage.removeItem(lsKey); localStorage.removeItem('sat-local-state'); }
export function hostLedger(pid: string, pts: number, game: string, why: string) {
  if (IS_LOCAL || !roomId) return;
  fire(db().from('scores').insert({ room_id: roomId, player_id: pid, points: pts, game, reason: why }), 'registrar puntos');
}

/** Invitado: registra su fila en players (RLS: solo la suya). */
export async function playerJoin(code: string, name: string, cat: string): Promise<boolean> {
  if (IS_LOCAL) return true;
  const uid = await whoAmI(), c = db();
  // Por función y no leyendo `rooms`: la fila de la sala lleva toda la partida y el celular solo necesita su id.
  const found = await c.rpc('sala_por_codigo', { p_code: code });
  const sinSala = found.error && pasajero(found.status);
  if (sinSala) throw sinSala;
  if (!found.data) return false;
  roomId = found.data as string;
  const saved = await c.from('players').upsert({ id: uid, room_id: roomId, name, cat });
  const sinGuardar = saved.error && pasajero(saved.status);
  if (sinGuardar) throw sinGuardar;
  return !saved.error;
}
/** Guarda una respuesta en la tabla answers (RLS: solo como uno mismo). */
export function saveAnswer(game: string, round: number, payload: unknown) {
  if (IS_LOCAL || !roomId) return;
  fire(db().from('answers').insert({ room_id: roomId, game, round, payload }), 'guardar respuesta');
}

// ---------- Dirección para los invitados (QR) ----------
export interface JoinOpt { label: string; base: string; kind: 'here' | 'lan' | 'vpn' | 'other' | 'public' }
/** Sitio público de la app (funciona desde cualquier red cuando se usa Supabase). */
export const PUBLIC_URL = 'https://saturnalia-live.vercel.app';
export const isLoopback = () => ['localhost', '127.0.0.1', '[::1]', '::1'].includes(location.hostname) || location.hostname.endsWith('.localhost');
/**
 * Direcciones por las que un celular puede entrar. Si la consola se abrió con «localhost», el QR no serviría en los celulares:
 * se le pregunta al servidor por las IP de la laptop (/__net) y se ofrece, además, el sitio público si se usa Supabase.
 */
export async function joinOptions(): Promise<JoinOpt[]> {
  if (!isLoopback()) return [{ label: `Esta dirección · ${location.host}`, base: location.origin, kind: 'here' }];
  const out: JoinOpt[] = [];
  try {
    const j = await (await fetch('/__net', { cache: 'no-store' })).json() as { ips: { ip: string; label: string; kind: JoinOpt['kind'] }[] };
    for (const n of j.ips) out.push({ label: `${n.label} · ${n.ip}`, base: `${location.protocol}//${n.ip}${location.port ? ':' + location.port : ''}`, kind: n.kind });
  } catch { /* servidor sin /__net: se avisa en la consola */ }
  if (!IS_LOCAL) out.push({ label: 'Internet · ' + PUBLIC_URL.replace('https://', ''), base: PUBLIC_URL, kind: 'public' });
  return out;
}
/** ¿Se puede abrir esa dirección desde esta laptop? (no-cors: basta con que responda). */
export async function reachable(base: string): Promise<boolean> {
  const c = new AbortController(), t = setTimeout(() => c.abort(), 5000);
  try { await fetch(base + '/?ping=' + Date.now(), { mode: 'no-cors', cache: 'no-store', signal: c.signal }); return true; } catch { return false; } finally { clearTimeout(t); }
}
