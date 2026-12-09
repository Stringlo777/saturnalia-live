// Sonidos navideños con Web Audio (sin archivos). Se activan tras el primer toque en la página.
let ctx: AudioContext | null = null;
let muted = false;
const get = () => {
  if (muted) return null;
  try { ctx ||= new AudioContext(); if (ctx.state === 'suspended') void ctx.resume(); } catch { return null; }
  return ctx;
};
export const audioReady = () => !!ctx && ctx.state === 'running';
export const setMuted = (m: boolean) => { muted = m; };
addEventListener('pointerdown', () => { get(); }, { once: false, passive: true });

export function tone(f: number, dur = 0.15, type: OscillatorType = 'sine', vol = 0.15, delay = 0) {
  const c = get(); if (!c) return;
  const t = c.currentTime + delay, o = c.createOscillator(), g = c.createGain();
  o.type = type; o.frequency.value = f;
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(c.destination); o.start(t); o.stop(t + dur + 0.02);
}
const N: Record<string, number> = { C: 523.25, D: 587.33, E: 659.25, F: 698.46, G: 783.99, A: 880, B: 987.77, c: 1046.5 };
const play = (s: string, step = 0.18, type: OscillatorType = 'triangle') =>
  s.split('').forEach((k, i) => { if (N[k]) { tone(N[k], step * 0.9, type, 0.14, i * step); tone(N[k] * 2, step * 0.5, 'sine', 0.04, i * step); } });

export const sfx = {
  tone,
  jingle: () => play('EEEEEEEGCDE'),            // Jingle Bells
  win: () => play('CEGcGc', 0.14),
  tick: () => tone(880, 0.06, 'square', 0.08),
  count: (n: number) => (n > 0 ? tone(660, 0.18, 'square', 0.15) : play('Gc', 0.2)),
  good: () => play('EG', 0.1),
  bad: () => { tone(220, 0.25, 'sawtooth', 0.12); tone(165, 0.3, 'sawtooth', 0.12, 0.12); },
  pop: () => tone(1200, 0.07, 'sine', 0.12),
  bells: () => play('GEGEGc', 0.16, 'sine'),
  boom() {
    const c = get(); if (!c) return;
    const len = c.sampleRate * 0.5, b = c.createBuffer(1, len, c.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
    const s = c.createBufferSource(), g = c.createGain(); g.gain.value = 0.25; s.buffer = b; s.connect(g).connect(c.destination); s.start();
  },
};
