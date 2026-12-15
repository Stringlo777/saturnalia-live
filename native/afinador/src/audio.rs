use crate::bridge::{self, Downmix, Limiter, MonitorHighPass, Receiver, Sender};
use crate::take::{Feed, Take};
use crate::tuner::Tuner;
use cpal::{
    traits::{DeviceTrait, StreamTrait},
    Device, FromSample, Sample, SampleFormat, SizedSample, Stream, StreamConfig,
    SupportedStreamConfig,
};
use std::path::Path;
use std::{
    sync::{
        atomic::{AtomicBool, AtomicU32, Ordering},
        mpsc, Arc,
    },
    time::{Duration, Instant},
};

type Result<T> = std::result::Result<T, String>;

pub struct Session {
    _capture: Stream,
    _playback: Option<Stream>,
    pub errors: mpsc::Receiver<String>,
    pub peak: Arc<AtomicU32>,
    pub levels: Arc<Levels>,
    pub take: Option<Take>,
    /// Lo que se abrió, p. ej. «48 kHz, 2 canales → 44.1 kHz, 2 canales».
    pub formats: String,
    /// Bloques de audio recibidos, para notar un micrófono que se quedó mudo sin avisar.
    blocks: Arc<AtomicU32>,
    seen: (u32, Instant),
}
pub struct Levels {
    pub strength: AtomicU32,
    pub response_ms: AtomicU32,
    pub monitor: AtomicU32,
    /// El limitador tuvo que actuar desde la última vez que se miró.
    pub limited: AtomicBool,
}
impl Session {
    pub fn finish(self) -> String {
        drop(self._capture);
        drop(self._playback);
        self.take
            .map(Take::finish)
            .unwrap_or_else(|| "Escucha detenida.".into())
    }
    pub fn stalled(&mut self) -> bool {
        let now = self.blocks.load(Ordering::Relaxed);
        if now != self.seen.0 {
            self.seen = (now, Instant::now());
        }
        self.seen.1.elapsed() > Duration::from_secs(3)
    }
}

/// Convierte un error de Windows en algo que se pueda resolver en plena fiesta.
pub fn explain(error: &str) -> String {
    let e = error.to_lowercase();
    let has = |codes: &[&str]| codes.iter().any(|c| e.contains(c));
    if has(&["0x80070005", "-2147024891", "access is denied", "acceso denegado"]) {
        "Windows no deja usar el micrófono. Abre Configuración → Privacidad y seguridad → Micrófono y permite las aplicaciones de escritorio.".into()
    } else if has(&["0x8889000a", "-2004287478"]) {
        "Otro programa tiene ese dispositivo en exclusiva. Ciérralo y vuelve a intentar.".into()
    } else if has(&["no longer available", "0x88890004", "-2004287484"]) {
        "El dispositivo se desconectó.".into()
    } else {
        format!("Windows respondió: {error}")
    }
}

fn describe(cfg: &SupportedStreamConfig) -> String {
    let hz = cfg.sample_rate().0;
    let khz = if hz % 1000 == 0 {
        format!("{}", hz / 1000)
    } else {
        format!("{:.1}", hz as f32 / 1000.)
    };
    match cfg.channels() {
        1 => format!("{khz} kHz mono"),
        2 => format!("{khz} kHz estéreo"),
        n => format!("{khz} kHz, {n} canales"),
    }
}

struct Capture {
    mixer: Downmix,
    sender: Option<Sender>,
    tuner: Tuner,
    peak: Arc<AtomicU32>,
    blocks: Arc<AtomicU32>,
    levels: Arc<Levels>,
    feed: Option<Feed>,
    dry_delay: std::collections::VecDeque<f32>,
    latency: usize,
}
impl Capture {
    fn write<T: Sample>(&mut self, data: &[T], channels: usize)
    where
        f32: FromSample<T>,
    {
        if let Some(sender) = &mut self.sender {
            sender.start_block();
        }
        let mut peak = 0f32;
        self.tuner.configure(
            self.levels.strength.load(Ordering::Relaxed) as f32 / 100.,
            self.levels.response_ms.load(Ordering::Relaxed),
        );
        for frame in data.chunks_exact(channels) {
            let mono = self.mixer.mix(frame.iter().map(|s| s.to_sample::<f32>()));
            peak = peak.max(mono.abs());
            let current = self.tuner.sample(mono);
            if let Some(feed) = &mut self.feed {
                if self.dry_delay.len() == self.latency {
                    if let Some(original) = self.dry_delay.pop_front() {
                        feed.push(original, current);
                    }
                }
                self.dry_delay.push_back(mono);
            }
            if let Some(sender) = &mut self.sender {
                sender.send(current);
            }
        }
        self.peak.fetch_max(peak.to_bits(), Ordering::Relaxed);
        self.blocks.fetch_add(1, Ordering::Relaxed);
    }
}
impl Drop for Capture {
    fn drop(&mut self) {
        if let Some(feed) = &mut self.feed {
            for _ in self.dry_delay.len()..self.latency {
                self.tuner.sample(0.);
            }
            for original in self.dry_delay.drain(..) {
                feed.push(original, self.tuner.sample(0.));
            }
        }
    }
}
fn input_stream<T: SizedSample>(
    d: &Device,
    cfg: StreamConfig,
    mut capture: Capture,
    err: mpsc::Sender<String>,
) -> Result<Stream>
where
    f32: FromSample<T>,
{
    let channels = cfg.channels as usize;
    d.build_input_stream(
        &cfg,
        move |samples: &[T], _| capture.write(samples, channels),
        move |e| {
            let _ = err.send(explain(&e.to_string()));
        },
        None,
    )
    .map_err(|e| format!("Micrófono: {}", explain(&e.to_string())))
}

/// El mismo sonido por los dos altavoces delanteros; los demás canales en silencio.
fn spread<T: Sample + FromSample<f32>>(frame: &mut [T], x: f32) {
    for (i, sample) in frame.iter_mut().enumerate() {
        *sample = T::from_sample(if i < 2 { x } else { 0. });
    }
}

fn output_stream<T: SizedSample + FromSample<f32>>(
    d: &Device,
    cfg: StreamConfig,
    mut receiver: Receiver,
    levels: Arc<Levels>,
    err: mpsc::Sender<String>,
) -> Result<Stream> {
    let channels = cfg.channels as usize;
    let mut gain = 0.;
    let ramp = 1. / (0.05 * cfg.sample_rate.0 as f32);
    let mut high_pass = MonitorHighPass::new(cfg.sample_rate.0);
    let mut limiter = Limiter::new(cfg.sample_rate.0);
    d.build_output_stream(
        &cfg,
        move |samples: &mut [T], _| {
            let target = levels.monitor.load(Ordering::Relaxed) as f32 / 100.;
            let mut limited = false;
            for frame in samples.chunks_exact_mut(channels) {
                gain += (target - gain) * ramp;
                let (x, hit) = limiter.sample(high_pass.sample(receiver.next()) * gain);
                limited |= hit;
                spread(frame, x);
            }
            if limited {
                levels.limited.store(true, Ordering::Relaxed);
            }
        },
        move |e| {
            let _ = err.send(explain(&e.to_string()));
        },
        None,
    )
    .map_err(|e| format!("Bocina: {}", explain(&e.to_string())))
}

fn chime_stream<T: SizedSample + FromSample<f32>>(
    d: &Device,
    cfg: StreamConfig,
) -> Result<Stream> {
    let channels = cfg.channels as usize;
    let rate = cfg.sample_rate.0;
    // Un respiro antes de sonar: las bocinas Bluetooth se comen el principio.
    let lead = u64::from(rate) / 4;
    let mut n = 0u64;
    d.build_output_stream(
        &cfg,
        move |samples: &mut [T], _| {
            for frame in samples.chunks_exact_mut(channels) {
                let x = n.checked_sub(lead).and_then(|i| bridge::chime(i, rate));
                spread(frame, x.unwrap_or(0.));
                n += 1;
            }
        },
        |_| {},
        None,
    )
    .map_err(|e| format!("Bocina: {}", explain(&e.to_string())))
}

macro_rules! dispatch {
    ($cfg:expr, $func:ident, $($arg:expr),+) => { match $cfg.sample_format() {
        SampleFormat::F32 => $func::<f32>($($arg),+),
        SampleFormat::F64 => $func::<f64>($($arg),+),
        SampleFormat::I16 => $func::<i16>($($arg),+),
        SampleFormat::I32 => $func::<i32>($($arg),+),
        SampleFormat::U16 => $func::<u16>($($arg),+),
        SampleFormat::U8 => $func::<u8>($($arg),+),
        other => Err(format!("Formato de audio no compatible: {other}")),
    } };
}

fn checked(cfg: SupportedStreamConfig) -> Result<SupportedStreamConfig> {
    let hz = cfg.sample_rate().0;
    if !(8000..=192000).contains(&hz) || cfg.channels() == 0 {
        return Err(format!("Frecuencia no compatible: {hz} Hz"));
    }
    Ok(cfg)
}
fn output_config(output: &Device) -> Result<SupportedStreamConfig> {
    output
        .default_output_config()
        .map_err(|e| format!("Bocina: {}", explain(&e.to_string())))
        .and_then(checked)
}

/// Toca el aviso de prueba. Hay que conservar el `Stream` mientras suena.
pub fn test_speaker(output: &Device) -> Result<Stream> {
    let cfg = output_config(output)?;
    let stream = dispatch!(cfg, chime_stream, output, cfg.config())?;
    stream
        .play()
        .map_err(|e| format!("Bocina: {}", explain(&e.to_string())))?;
    Ok(stream)
}

pub fn connect(
    input: &Device,
    output: Option<&Device>,
    scale: usize,
    root: usize,
    levels: Arc<Levels>,
    folder: Option<&Path>,
) -> Result<Session> {
    let inc = input
        .default_input_config()
        .map_err(|e| format!("Micrófono: {}", explain(&e.to_string())))
        .and_then(checked)?;
    let out = output.map(output_config).transpose()?;
    let ir = inc.sample_rate().0;
    let formats = match &out {
        Some(out) => format!("Micrófono {} → bocina {}", describe(&inc), describe(out)),
        None => format!("Micrófono {} · sin escucha", describe(&inc)),
    };
    let (sender, receiver) = match &out {
        Some(out) => {
            let (s, r) = bridge::bridge(ir, out.sample_rate().0);
            (Some(s), Some(r))
        }
        None => (None, None),
    };
    let peak = Arc::new(AtomicU32::new(0));
    let blocks = Arc::new(AtomicU32::new(0));
    let (feed, take) = match folder {
        Some(base) => {
            let (f, t) = Take::start(base, ir)
                .map_err(|e| format!("No pude crear la toma en esa carpeta. {e}"))?;
            (Some(f), Some(t))
        }
        None => (None, None),
    };
    let capture = Capture {
        mixer: Downmix::new(inc.channels() as usize, ir),
        sender,
        tuner: Tuner::new(
            ir,
            scale,
            root,
            levels.strength.load(Ordering::Relaxed) as f32 / 100.,
        ),
        levels: levels.clone(),
        feed,
        dry_delay: std::collections::VecDeque::with_capacity(Tuner::latency_samples(ir)),
        latency: Tuner::latency_samples(ir),
        peak: peak.clone(),
        blocks: blocks.clone(),
    };
    let (tx, errors) = mpsc::channel();
    let playback = match (output, out, receiver) {
        (Some(output), Some(out), Some(receiver)) => Some(dispatch!(
            out,
            output_stream,
            output,
            out.config(),
            receiver,
            levels.clone(),
            tx.clone()
        )?),
        _ => None,
    };
    let recording = dispatch!(inc, input_stream, input, inc.config(), capture, tx)?;
    recording
        .play()
        .map_err(|e| format!("Micrófono: {}", explain(&e.to_string())))?;
    if let Some(stream) = &playback {
        stream
            .play()
            .map_err(|e| format!("Bocina: {}", explain(&e.to_string())))?;
    }
    Ok(Session {
        _capture: recording,
        _playback: playback,
        errors,
        peak,
        levels,
        take,
        formats,
        blocks,
        seen: (0, Instant::now()),
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use cpal::traits::HostTrait;

    #[test]
    fn windows_errors_become_instructions() {
        assert!(explain("Access is denied. (os error -2147024891)").contains("Privacidad"));
        assert!(explain("failed: 0x8889000A").contains("exclusiva"));
        assert!(explain("The requested device is no longer available.").contains("desconectó"));
        assert!(explain("algo raro").contains("algo raro"));
    }

    /// Con el equipo real: abre cada micrófono con la salida predeterminada, a volumen 0.
    /// `cargo test --release hardware -- --ignored --nocapture`
    #[test]
    #[ignore]
    fn hardware_opens_every_input_against_the_default_output() {
        let host = cpal::default_host();
        // La aplicación revisa esto cada 1.5 s en el hilo de la ventana: tiene que ser rápido.
        let clock = Instant::now();
        let seen = crate::devices::present().unwrap();
        println!("Revisar dispositivos: {:?}", clock.elapsed());
        assert!(clock.elapsed() < Duration::from_millis(50));
        let buses = seen.buses;
        let outputs: Vec<_> = host.output_devices().unwrap().collect();
        let inputs: Vec<_> = host.input_devices().unwrap().collect();
        let names = |list: &[Device]| list.iter().map(|d| d.name().unwrap()).collect::<Vec<_>>();
        // Las dos listas tienen que llamar igual a cada dispositivo.
        for (cpal, windows) in [(names(&inputs), seen.inputs), (names(&outputs), seen.outputs)] {
            assert!(cpal.iter().all(|n| windows.contains(n)), "{cpal:?} / {windows:?}");
        }
        for (title, list, input) in [("Entradas", &inputs, true), ("Salidas", &outputs, false)] {
            println!("{title}:");
            let chosen = crate::devices::pick(&names(list), &buses, None, input);
            for (i, name) in names(list).iter().enumerate() {
                let bus = buses.get(name).map(String::as_str);
                println!(
                    "  {} {name} [{}] {:?}",
                    if Some(i) == chosen { "*" } else { " " },
                    bus.unwrap_or("?"),
                    crate::devices::classify(name, bus)
                );
            }
        }
        let output = host.default_output_device().unwrap();
        for input in &inputs {
            let levels = Arc::new(Levels {
                strength: AtomicU32::new(50),
                response_ms: AtomicU32::new(50),
                monitor: AtomicU32::new(0),
                limited: AtomicBool::new(false),
            });
            let mut session = connect(input, Some(&output), 0, 0, levels, None).unwrap();
            std::thread::sleep(Duration::from_secs(2));
            let blocks = session.blocks.load(Ordering::Relaxed);
            println!(
                "{}: {} · {blocks} bloques",
                input.name().unwrap(),
                session.formats
            );
            assert!(blocks > 50);
            assert!(!session.stalled());
            assert_eq!(session.errors.try_recv().ok(), None);
            session.finish();
        }
        let tone = test_speaker(&output);
        assert!(tone.is_ok(), "{:?}", tone.err());
    }
}
