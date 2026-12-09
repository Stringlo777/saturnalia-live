use hound::{SampleFormat, WavSpec, WavWriter};
use rtrb::{Consumer, Producer, RingBuffer};
use std::{
    fs::{self, File},
    io::{self, BufWriter},
    path::{Path, PathBuf},
    sync::{
        atomic::{AtomicBool, Ordering},
        Arc,
    },
    thread::{self, JoinHandle},
    time::Duration,
};

type Writer = WavWriter<BufWriter<File>>;
pub struct Feed {
    queue: Producer<[f32; 2]>,
    overrun: Arc<AtomicBool>,
    stopped: bool,
}
impl Feed {
    pub fn push(&mut self, dry: f32, wet: f32) {
        if !self.stopped && self.queue.push([dry, wet]).is_err() {
            self.stopped = true;
            self.overrun.store(true, Ordering::Release);
        }
    }
}
pub struct Take {
    pub path: PathBuf,
    worker: JoinHandle<Result<u64, String>>,
}
impl Take {
    pub fn start(base: &Path, rate: u32) -> Result<(Feed, Self), Box<dyn std::error::Error>> {
        fs::create_dir_all(base)?;
        let mut index = 1u64;
        let path = loop {
            let path = base.join(format!("Toma-{index:04}"));
            match fs::create_dir(&path) {
                Ok(()) => break path,
                Err(e) if e.kind() == io::ErrorKind::AlreadyExists => index += 1,
                Err(e) => return Err(e.into()),
            }
        };
        let spec = WavSpec {
            channels: 1,
            sample_rate: rate,
            bits_per_sample: 32,
            sample_format: SampleFormat::Float,
        };
        let dry = WavWriter::create(path.join("Original.wav"), spec)?;
        let wet = WavWriter::create(path.join("Afinada.wav"), spec)?;
        let (queue, reader) = RingBuffer::new(rate as usize * 2);
        let overrun = Arc::new(AtomicBool::new(false));
        let signal = overrun.clone();
        let worker = thread::Builder::new()
            .name("escritura-wav".into())
            .spawn(move || write(reader, dry, wet, signal, rate))?;
        Ok((
            Feed {
                queue,
                overrun,
                stopped: false,
            },
            Self { path, worker },
        ))
    }
    pub fn ended(&self) -> bool {
        self.worker.is_finished()
    }
    pub fn finish(self) -> String {
        let folder = self.path.display();
        match self.worker.join() {
            Ok(Ok(n)) if n > 0 => format!("Toma guardada en {folder}"),
            Ok(Ok(_)) => format!("Toma sin muestras en {folder}. Comprueba el micrófono."),
            Ok(Err(e)) => format!("Toma interrumpida en {folder}. {e}"),
            Err(_) => format!("Se interrumpió la escritura en {folder}. Revisa los WAV."),
        }
    }
}

fn write(
    mut queue: Consumer<[f32; 2]>,
    mut dry: Writer,
    mut wet: Writer,
    overrun: Arc<AtomicBool>,
    rate: u32,
) -> Result<u64, String> {
    let mut frames = 0u64;
    // Observe producer shutdown before draining, so the last callback cannot be lost.
    let reason = 'record: loop {
        let overflow = overrun.load(Ordering::Acquire);
        let finished = queue.is_abandoned();
        while let Ok([x, y]) = queue.pop() {
            if frames >= (u32::MAX as u64 - 4096) / 4 {
                break 'record Some("Se alcanzó el límite de tamaño WAV. Inicia otra toma.");
            }
            dry.write_sample(x)
                .and_then(|_| wet.write_sample(y))
                .map_err(|e| e.to_string())?;
            frames += 1;
            if frames % u64::from(rate) == 0 {
                dry.flush()
                    .and_then(|_| wet.flush())
                    .map_err(|e| e.to_string())?;
            }
        }
        if overflow {
            break Some("El disco no siguió el ritmo. Se conservó el audio hasta el primer corte.");
        }
        if finished {
            break None;
        }
        thread::sleep(Duration::from_millis(4));
    };
    let a = dry.finalize();
    let b = wet.finalize();
    a.and(b).map_err(|e| e.to_string())?;
    if let Some(e) = reason {
        return Err(e.into());
    }
    Ok(frames)
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn overflow_preserves_the_contiguous_prefix_and_reports_the_cut() {
        let root = std::env::temp_dir().join(format!("sat-voz-overrun-{}", std::process::id()));
        fs::create_dir(&root).unwrap();
        let spec = WavSpec {
            channels: 1,
            sample_rate: 8000,
            bits_per_sample: 32,
            sample_format: SampleFormat::Float,
        };
        let dry = WavWriter::create(root.join("dry.wav"), spec).unwrap();
        let wet = WavWriter::create(root.join("wet.wav"), spec).unwrap();
        let (queue, reader) = RingBuffer::new(4);
        let overrun = Arc::new(AtomicBool::new(false));
        let mut feed = Feed {
            queue,
            overrun: overrun.clone(),
            stopped: false,
        };
        for i in 0..8 {
            feed.push(i as f32, -(i as f32));
        }
        assert!(write(reader, dry, wet, overrun, 8000)
            .unwrap_err()
            .contains("primer corte"));
        for (name, sign) in [("dry.wav", 1.), ("wet.wav", -1.)] {
            let mut r = hound::WavReader::open(root.join(name)).unwrap();
            assert_eq!(r.duration(), 4);
            assert!(r
                .samples::<f32>()
                .enumerate()
                .all(|(i, x)| x.unwrap() == sign * i as f32));
        }
        fs::remove_dir_all(root).unwrap();
    }
    #[test]
    fn takes_preserve_independent_tracks_and_never_overwrite() {
        let root = std::env::temp_dir().join(format!(
            "sat-voz-test-{}-{}",
            std::process::id(),
            std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .unwrap()
                .as_nanos()
        ));
        let (mut feed, take) = Take::start(&root, 44100).unwrap();
        let (second, next) = Take::start(&root, 48000).unwrap();
        assert_ne!(take.path, next.path);
        let path = take.path.clone();
        for _ in 0..8192 {
            feed.push(0.125, -0.25);
        }
        drop(feed);
        assert!(take.finish().starts_with("Toma guardada"));
        for (name, expected) in [("Original.wav", 0.125), ("Afinada.wav", -0.25)] {
            let mut reader = hound::WavReader::open(path.join(name)).unwrap();
            assert_eq!(reader.spec().sample_rate, 44100);
            assert_eq!(reader.duration(), 8192);
            assert!(reader.samples::<f32>().all(|x| x.unwrap() == expected));
        }
        drop(second);
        assert!(next.finish().contains("sin muestras"));
        fs::remove_dir_all(root).unwrap();
    }
}
