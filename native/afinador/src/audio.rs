use crate::take::{Feed, Take};
use crate::tuner::Tuner;
use cpal::{
    traits::{DeviceTrait, StreamTrait},
    Device, FromSample, Sample, SampleFormat, SizedSample, Stream, StreamConfig,
    SupportedStreamConfig,
};
use rtrb::{Consumer, Producer, RingBuffer};
use std::path::Path;
use std::{
    error::Error,
    sync::{
        atomic::{AtomicU32, Ordering},
        mpsc, Arc,
    },
};

type Result<T> = std::result::Result<T, Box<dyn Error>>;
pub struct Session {
    _capture: Stream,
    _playback: Option<Stream>,
    pub errors: mpsc::Receiver<String>,
    pub peak: Arc<AtomicU32>,
    pub levels: Arc<Levels>,
    pub take: Option<Take>,
}
pub struct Levels {
    pub strength: AtomicU32,
    pub response_ms: AtomicU32,
    pub monitor: AtomicU32,
}
impl Session {
    pub fn finish(self) -> String {
        drop(self._capture);
        drop(self._playback);
        self.take
            .map(Take::finish)
            .unwrap_or_else(|| "Escucha detenida.".into())
    }
}

struct Capture {
    queue: Producer<f32>,
    tuner: Tuner,
    peak: Arc<AtomicU32>,
    ratio: f64,
    previous: f32,
    phase: f64,
    target_fill: usize,
    levels: Arc<Levels>,
    feed: Option<Feed>,
    dry_delay: std::collections::VecDeque<f32>,
    latency: usize,
    monitoring: bool,
}
impl Capture {
    fn write<T: Sample>(&mut self, data: &[T], channels: usize)
    where
        f32: FromSample<T>,
    {
        // Independent device clocks drift even at nominally identical sample rates.
        let fill = self.queue.buffer().capacity() - self.queue.slots();
        let drift = ((fill as f64 - self.target_fill as f64) / self.target_fill as f64 * 0.002)
            .clamp(-0.004, 0.004);
        let step = self.ratio * (1. + drift);
        let mut peak = 0f32;
        self.tuner.configure(
            self.levels.strength.load(Ordering::Relaxed) as f32 / 100.,
            self.levels.response_ms.load(Ordering::Relaxed),
        );
        for frame in data.chunks_exact(channels) {
            let mono = frame.iter().map(|s| s.to_sample::<f32>()).sum::<f32>() / channels as f32;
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
            if !self.monitoring {
                continue;
            }
            while self.phase < 1. {
                let sample = self.previous + (current - self.previous) * self.phase as f32;
                let _ = self.queue.push(sample);
                self.phase += step;
            }
            self.phase -= 1.;
            self.previous = current;
        }
        self.peak.fetch_max(peak.to_bits(), Ordering::Relaxed);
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
    Ok(d.build_input_stream(
        &cfg,
        move |samples: &[T], _| capture.write(samples, channels),
        move |e| {
            let _ = err.send(e.to_string());
        },
        None,
    )?)
}
fn output_stream<T: SizedSample + FromSample<f32>>(
    d: &Device,
    cfg: StreamConfig,
    mut queue: Consumer<f32>,
    levels: Arc<Levels>,
    err: mpsc::Sender<String>,
) -> Result<Stream> {
    let channels = cfg.channels as usize;
    let mut gain = 0.;
    let ramp = 1. / (0.005 * cfg.sample_rate.0 as f32);
    Ok(d.build_output_stream(
        &cfg,
        move |samples: &mut [T], _| {
            let target = levels.monitor.load(Ordering::Relaxed) as f32 / 100.;
            for frame in samples.chunks_exact_mut(channels) {
                gain += (target - gain) * ramp;
                let x = queue.pop().unwrap_or(0.) * gain;
                frame.fill(T::from_sample(x.clamp(-0.96, 0.96)));
            }
        },
        move |e| {
            let _ = err.send(e.to_string());
        },
        None,
    )?)
}
pub fn connect(
    input: &Device,
    output: Option<&Device>,
    scale: usize,
    root: usize,
    levels: Arc<Levels>,
    folder: Option<&Path>,
) -> Result<Session> {
    let inc = input.default_input_config()?;
    let out = output.map(DeviceTrait::default_output_config).transpose()?;
    fn rate(cfg: &SupportedStreamConfig) -> Result<u32> {
        let hz = cfg.sample_rate().0;
        if !(8000..=192000).contains(&hz) {
            return Err(format!("Frecuencia no compatible: {hz} Hz").into());
        }
        Ok(hz)
    }
    let ir = rate(&inc)?;
    let or = out.as_ref().map(rate).transpose()?.unwrap_or(ir);
    let target_fill = or as usize / 40;
    let (mut queue, reader) = RingBuffer::new(target_fill * 6);
    for _ in 0..target_fill {
        let _ = queue.push(0.);
    }
    let peak = Arc::new(AtomicU32::new(0));
    let (feed, take) = match folder {
        Some(base) => {
            let (f, t) = Take::start(base, ir)?;
            (Some(f), Some(t))
        }
        None => (None, None),
    };
    let capture = Capture {
        queue,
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
        monitoring: output.is_some(),
        peak: peak.clone(),
        ratio: ir as f64 / or as f64,
        previous: 0.,
        phase: 0.,
        target_fill,
    };
    let (tx, errors) = mpsc::channel();
    macro_rules! dispatch {
        ($cfg:expr, $func:ident, $($arg:expr),+) => { match $cfg.sample_format() {
            SampleFormat::F32 => $func::<f32>($($arg),+),
            SampleFormat::I16 => $func::<i16>($($arg),+),
            SampleFormat::I32 => $func::<i32>($($arg),+),
            SampleFormat::U16 => $func::<u16>($($arg),+),
            other => Err(format!("Formato de audio no compatible: {other}").into()),
        } };
    }
    let playback = if let (Some(output), Some(out)) = (output, out) {
        Some(dispatch!(
            out,
            output_stream,
            output,
            out.config(),
            reader,
            levels.clone(),
            tx.clone()
        )?)
    } else {
        None
    };
    let recording = dispatch!(inc, input_stream, input, inc.config(), capture, tx)?;
    recording.play()?;
    if let Some(stream) = &playback {
        stream.play()?;
    }
    Ok(Session {
        _capture: recording,
        _playback: playback,
        errors,
        peak,
        levels,
        take,
    })
}
