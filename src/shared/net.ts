import { createClient, type SupabaseClient, type RealtimeChannel } from '@supabase/supabase-js';
import type { Net, Room } from './types';
import { uuid } from './util';

declare global { interface Window { SAT_LOCAL?: boolean } }
export const IS_LOCAL = !!window.SAT_LOCAL || new URLSearchParams(location.search).has('local');

/** `?as=Ana` separa la identidad de cada pestaña: varios «celulares» en un mismo navegador (pruebas y video). */
export const AS = new URLSearchParams(location.search).get('as') ?? '';
const URL_ = import.meta.env.VITE_SUPABASE_URL as string, KEY = import.meta.env.VITE_SUPABASE_KEY as string;
let sb: SupabaseClient | null = null;
const db = () => (sb ||= createClient(URL_, KEY, { auth: { persistSession: true, autoRefreshToken: true, ...(AS ? { storageKey: `sat-auth-${AS}` } : {}) }, realtime: { params: { eventsPerSecond: 40 } } }));

/** Identidad: sesión anónima de Supabase (RLS la usa) o un id local aleatorio. */
export async function whoAmI(): Promise<string> {
  if (IS_LOCAL) {
    let id = localStorage.getItem('sat-local-id' + AS);
    if (!id) { id = uuid(); localStorage.setItem('sat-local-id' + AS, id); }
    return id;
  }
  const c = db();
  const { data } = await c.auth.getSession();
  if (data.session) return data.session.user.id;
  const r = await c.auth.signInAnonymously();
  if (r.error?.status === 429) throw new Error('Muchas personas están entrando desde esta red. Espera unos minutos y vuelve a intentar con el mismo nombre.');
  if (r.error || !r.data.user) throw new Error('No se pudo iniciar sesión anónima: ' + (r.error?.message ?? ''));
  return r.data.user.id;
}

const CODE_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ';
const newCode = () => Array.from({ length: 4 }, () => CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)]).join('');

/** Canal de mensajes de la sala (Supabase Realtime broadcast, o WebSocket local). */
export async function openChannel(code: string): Promise<Net> {
  const id = await whoAmI();
  const subs: ((m: any) => void)[] = [], stat: ((ok: boolean) => void)[] = [];
  const net: Net = { id, code, send: () => {}, onMsg: (f) => subs.push(f), onStatus: (f) => stat.push(f) };
  if (IS_LOCAL) {
    let ws: WebSocket; const q: string[] = [];
    const go = () => {
      ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws?room=${code}`);
      ws.onopen = () => { stat.forEach((f) => f(true)); q.splice(0).forEach((s) => ws.send(s)); };
      ws.onmessage = (e) => { try { const m = JSON.parse(e.data); subs.forEach((f) => f(m)); } catch { /* ignorar */ } };
      ws.onclose = () => { stat.forEach((f) => f(false)); setTimeout(go, 1500); };
    };
    go();
    net.send = (m) => { const s = JSON.stringify(m); if (ws?.readyState === 1) ws.send(s); else q.push(s); };
    return net;
  }
  const ch: RealtimeChannel = db().channel('sat:' + code, { config: { broadcast: { self: false, ack: false } } });
  ch.on('broadcast', { event: 'm' }, (p) => subs.forEach((f) => f(p.payload)));
  ch.subscribe((s) => stat.forEach((f) => f(s === 'SUBSCRIBED')));
  net.send = (m) => { void ch.send({ type: 'broadcast', event: 'm', payload: m }); };
  return net;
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
    const { error } = await db().from('rooms').update({ state }).eq('id', id);
    failed = !!error;
    if (!error && pendingRoom?.savedAt === revision) {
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
  const c = db(), uid = await whoAmI();
  const { data: r } = await c.from('rooms').select('id').eq('code', code).maybeSingle();
  if (!r) return false;
  roomId = r.id;
  const { error } = await c.from('players').upsert({ id: uid, room_id: r.id, name, cat });
  return !error;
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
