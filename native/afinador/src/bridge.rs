// El puente entre micrófono y bocina: cada uno tiene su reloj, su frecuencia y su
// número de canales.
use rtrb::{Consumer, Producer, RingBuffer};
use std::sync::{
    atomic::{AtomicUsize, Ordering},
    Arc,
};

/// Tope de salida (−3 dBFS). Nada pasa de aquí, ni un acople ni un golpe al micrófono.
pub const CEILING: f32 = 0.7;

/// Mezcla los canales del micrófono a uno. Promedia solo los que traen señal: un
/// receptor estéreo con un único transmisor no pierde la mitad del volumen.
pub struct Downmix {
    level: Vec<f32>,
    weight: Vec<f32>,
    decay: f32,
    glide: f32,
}
impl Downmix {
    pub fn new(channels: usize, rate: u32) -> Self {
        Self {
            level: vec![0.; channels],
            weight: vec![1.; channels],
            decay: 1. - 1. / (0.3 * rate as f32),
            glide: 1. / (0.05 * rate as f32),
        }
    }
    pub fn mix(&mut self, frame: impl Iterator<Item = f32>) -> f32 {
        let mut loudest = 0f32;
        let (mut sum, mut total) = (0., 0.);
        for ((x, level), weight) in frame.zip(&mut self.level).zip(&self.weight) {
            let x = if x.is_finite() { x } else { 0. };
            *level = x.abs().max(*level * self.decay);
            loudest = loudest.max(*level);
            sum += x * weight;
            total += weight;
        }
        for (level, weight) in self.level.iter().zip(&mut self.weight) {
            let active = if *level >= loudest * 0.1 { 1. } else { 0. };
            *weight += (active - *weight) * self.glide;
        }
        sum / f32::max(total, 1.)
    }
}

/// Lado del micrófono: convierte a la frecuencia de la bocina.
pub struct Sender {
    queue: Producer<f32>,
    target: Arc<AtomicUsize>,
    ratio: f64,
    step: f64,
    previous: f32,
    phase: f64,
}
impl Sender {
    /// Llamar una vez por bloque. Los dos relojes se separan aunque digan la misma
    /// frecuencia, así que se corrige poco a poco según lo llena que esté la cola.
    pub fn start_block(&mut self) {
        let target = self.target.load(Ordering::Relaxed) as f64;
        let fill = (self.queue.buffer().capacity() - self.queue.slots()) as f64;
        let drift = ((fill - target) / target * 0.002).clamp(-0.004, 0.004);
        self.step = self.ratio * (1. + drift);
    }
    pub fn send(&mut self, current: f32) {
        while self.phase < 1. {
            let sample = self.previous + (current - self.previous) * self.phase as f32;
            let _ = self.queue.push(sample);
            self.phase += self.step;
        }
        self.phase -= 1.;
        self.previous = current;
    }
}

/// Lado de la bocina.
pub struct Receiver {
    queue: Consumer<f32>,
    target: Arc<AtomicUsize>,
    step: usize,
    limit: usize,
    filling: bool,
    pub underruns: u32,
}
impl Receiver {
    pub fn next(&mut self) -> f32 {
        let target = self.target.load(Ordering::Relaxed);
        let available = self.queue.slots();
        if self.filling {
            if available < target {
                return 0.;
            }
            self.filling = false;
        }
        // La bocina tardó en arrancar: saltar lo viejo para no arrastrar retraso.
        if available > target * 3 {
            for _ in target..available {
                let _ = self.queue.pop();
            }
        }
        self.queue.pop().unwrap_or_else(|_| {
            // Se vació: esperar a juntar reserva (y pedir un poco más) en vez de chasquear.
            self.filling = true;
            self.underruns += 1;
            self.target
                .store((target + self.step).min(self.limit), Ordering::Relaxed);
            0.
        })
    }
}

pub fn bridge(input_rate: u32, output_rate: u32) -> (Sender, Receiver) {
    let ms = output_rate as usize / 1000;
    let target = Arc::new(AtomicUsize::new(ms * 40));
    let limit = ms * 120;
    let (queue, reader) = RingBuffer::new(limit * 4);
    let ratio = input_rate as f64 / output_rate as f64;
    (
        Sender {
            queue,
            target: target.clone(),
            ratio,
            step: ratio,
            previous: 0.,
            phase: 0.,
        },
        Receiver {
            queue: reader,
            target,
            step: ms * 10,
            limit,
            filling: true,
            underruns: 0,
        },
    )
}

/// Atenúa los graves del retorno a la bocina.
pub struct MonitorHighPass {
    pole: f32,
    input: f32,
    output: f32,
}

impl MonitorHighPass {
    pub fn new(rate: u32) -> Self {
        Self { pole: (-std::f32::consts::TAU * 70. / rate as f32).exp(), input: 0., output: 0. }
    }
    pub fn sample(&mut self, x: f32) -> f32 {
        let x = if x.is_finite() { x } else { 0. };
        self.output = (1. + self.pole) * 0.5 * (x - self.input) + self.pole * self.output;
        self.input = x;
        self.output
    }
}

#[test]
fn monitor_rejects_dc_and_preserves_voice_band() {
    for rate in [44100, 48000, 96000] {
        let mut filter = MonitorHighPass::new(rate);
        for _ in 0..rate { filter.sample(0.8); }
        assert!(filter.sample(0.8).abs() < 0.001);
        let mut energy = 0.;
        for n in 0..rate {
            let x = (std::f32::consts::TAU * 440. * n as f32 / rate as f32).sin();
            energy += filter.sample(x).powi(2);
        }
        assert!((energy / rate as f32 - 0.5).abs() < 0.025);
    }
}

/// Limitador de pico con recuperación suave.
pub struct Limiter {
    gain: f32,
    release: f32,
}
impl Limiter {
    pub fn new(rate: u32) -> Self {
        Self {
            gain: 1.,
            release: 1. / (0.15 * rate as f32),
        }
    }
    /// Devuelve la muestra y si hubo que frenarla de forma apreciable.
    pub fn sample(&mut self, x: f32) -> (f32, bool) {
        let x = if x.is_finite() { x } else { 0. };
        self.gain += (1. - self.gain) * self.release;
        if x.abs() * self.gain > CEILING {
            self.gain = CEILING / x.abs();
        }
        ((x * self.gain).clamp(-CEILING, CEILING), self.gain < 0.8)
    }
}

/// Dos notas suaves para probar la bocina. `None` cuando termina.
pub fn chime(frame: u64, rate: u32) -> Option<f32> {
    let t = frame as f32 / rate as f32;
    let (hz, start) = match t {
        t if t < 0.35 => (660., 0.),
        t if t < 0.8 => (880., 0.35),
        _ => return None,
    };
    let into = t - start;
    let length = if start == 0. { 0.35 } else { 0.45 };
    let envelope = (into / 0.02).min((length - into) / 0.12).clamp(0., 1.);
    Some((std::f32::consts::TAU * hz * into).sin() * 0.18 * envelope)
}

#[cfg(test)]
mod tests {
    use super::*;

    /// Simula los dos dispositivos con bloques de 10 ms y mide lo que sale por la bocina
    /// una vez estable. `clock` es cuánto se adelanta el reloj del micrófono.
    fn run(input_rate: u32, output_rate: u32, clock: f64, seconds: u32) -> (f32, u32, f32) {
        let (mut tx, mut rx) = bridge(input_rate, output_rate);
        let block = (input_rate as f64 / 100. * clock).round() as usize;
        let hz = 440.;
        let mut n = 0u64;
        let mut out = Vec::new();
        let mut settled_underruns = 0;
        for tick in 0..seconds * 100 {
            tx.start_block();
            for _ in 0..block {
                let t = n as f64 / (input_rate as f64 * clock);
                tx.send((std::f64::consts::TAU * hz * t).sin() as f32 * 0.4);
                n += 1;
            }
            for _ in 0..output_rate / 100 {
                let y = rx.next();
                if tick >= (seconds - 4) * 100 {
                    out.push(y);
                }
            }
            if tick == 200 {
                settled_underruns = rx.underruns;
            }
        }
        let crossings = out.windows(2).filter(|w| w[0] < 0. && w[1] >= 0.).count();
        let peak = out.iter().fold(0f32, |m, x| m.max(x.abs()));
        (
            crossings as f32 / 4.,
            rx.underruns - settled_underruns,
            peak,
        )
    }

    #[test]
    fn keeps_pitch_without_gaps_across_sample_rates() {
        for (input, output) in [
            (48000, 44100),
            (44100, 48000),
            (48000, 48000),
            (48000, 96000),
            (16000, 44100),
            (96000, 44100),
        ] {
            let (hz, gaps, peak) = run(input, output, 1., 10);
            assert!((hz - 440.).abs() < 2.5, "{input}->{output}: {hz} Hz");
            assert_eq!(gaps, 0, "{input}->{output}");
            assert!(peak > 0.35, "{input}->{output}: pico {peak}");
        }
    }

    #[test]
    fn absorbs_clock_drift_for_a_long_night() {
        // ±0.1 %: bastante más de lo que se separan dos relojes reales.
        for clock in [1.001, 0.999] {
            let (hz, gaps, _) = run(48000, 44100, clock, 600);
            assert!((hz - 440.).abs() < 3., "reloj {clock}: {hz} Hz");
            assert_eq!(gaps, 0, "reloj {clock}");
        }
    }

    #[test]
    fn a_stalled_speaker_does_not_leave_a_long_delay_behind() {
        let (mut tx, mut rx) = bridge(48000, 48000);
        for _ in 0..100 {
            tx.start_block();
            (0..480).for_each(|_| tx.send(0.1));
        }
        rx.next();
        assert!(rx.queue.slots() <= 48 * 40, "quedan {}", rx.queue.slots());
    }

    #[test]
    fn one_silent_channel_does_not_halve_the_voice() {
        let mut one = Downmix::new(2, 48000);
        let mut both = Downmix::new(2, 48000);
        let mut quad = Downmix::new(4, 48000);
        let (mut a, mut b, mut c) = (0., 0., 0.);
        for i in 0..48000 {
            let x = (i as f32 * 0.06).sin() * 0.5;
            if i > 24000 {
                a = f32::max(a, one.mix([x, 0.].into_iter()));
                b = f32::max(b, both.mix([x, x].into_iter()));
                c = f32::max(c, quad.mix([x, x, x, x].into_iter()));
            } else {
                one.mix([x, 0.].into_iter());
                both.mix([x, x].into_iter());
                quad.mix([x, x, x, x].into_iter());
            }
        }
        for peak in [a, b, c] {
            assert!((peak - 0.5).abs() < 0.01, "{a} {b} {c}");
        }
        assert_eq!(Downmix::new(1, 48000).mix([0.25].into_iter()), 0.25);
    }

    #[test]
    fn the_limiter_never_lets_anything_past_the_ceiling() {
        let mut limiter = Limiter::new(48000);
        let mut hit = false;
        for i in 0..48000 {
            let x = (i as f32 * 0.1).sin() * if i % 1000 < 500 { 8. } else { 0.2 };
            let (y, limited) = limiter.sample(x);
            assert!(y.abs() <= CEILING);
            hit |= limited;
        }
        assert!(hit);
        assert_eq!(limiter.sample(f32::NAN).0, 0.);
        // La voz normal pasa sin tocarse.
        let mut calm = Limiter::new(48000);
        assert_eq!(calm.sample(0.3), (0.3, false));
    }

    #[test]
    fn the_test_chime_is_soft_and_ends() {
        let samples: Vec<_> = (0..).map_while(|i| chime(i, 44100)).collect();
        assert!((samples.len() as f32 / 44100. - 0.8).abs() < 0.001);
        let peak = samples.iter().fold(0f32, |m, x| m.max(x.abs()));
        assert!(peak > 0.1 && peak <= 0.18, "{peak}");
    }
}
