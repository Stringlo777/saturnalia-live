use crate::tuner::Tuner;
use hound::{SampleFormat, WavReader, WavSpec, WavWriter};
use std::{
    error::Error,
    fs::OpenOptions,
    io::{self, BufWriter},
    path::{Path, PathBuf},
};

pub fn render(
    path: &Path,
    scale: usize,
    root: usize,
    strength: f32,
    response: u32,
) -> Result<PathBuf, Box<dyn Error>> {
    let mut input = WavReader::open(path)?;
    let spec = input.spec();
    if spec.channels != 1 || !(8000..=192000).contains(&spec.sample_rate) || input.duration() == 0 {
        return Err("Elige un WAV mono con audio entre 8 y 192 kHz.".into());
    }
    if u64::from(input.duration()) * 4 + 4096 >= u32::MAX as u64 {
        return Err("El resultado superaría el tamaño máximo de un WAV.".into());
    }
    let stem = path
        .file_stem()
        .ok_or("Nombre de archivo no válido")?
        .to_string_lossy();
    let (destination, file) = (1u32..)
        .find_map(|n| {
            let p = path.with_file_name(format!("{stem}-afinacion-{n:03}.wav"));
            match OpenOptions::new().write(true).create_new(true).open(&p) {
                Ok(file) => Some(Ok((p, file))),
                Err(e) if e.kind() == io::ErrorKind::AlreadyExists => None,
                Err(e) => Some(Err(e)),
            }
        })
        .ok_or("No hay un nombre disponible")??;
    let process = || -> Result<(), Box<dyn Error>> {
        let mut output = WavWriter::new(
            BufWriter::new(file),
            WavSpec {
                sample_format: SampleFormat::Float,
                bits_per_sample: 32,
                ..spec
            },
        )?;
        let mut tuner = Tuner::new(spec.sample_rate, scale, root, strength);
        tuner.configure(strength, response);
        let delay = Tuner::latency_samples(spec.sample_rate);
        let mut skip = delay;
        let mut sample = |x: f32| -> Result<(), hound::Error> {
            let y = tuner.sample(x);
            if skip > 0 {
                skip -= 1;
            } else {
                output.write_sample(y)?;
            }
            Ok(())
        };
        match spec.sample_format {
            SampleFormat::Float => {
                for x in input.samples::<f32>() {
                    let x = x?;
                    if !x.is_finite() {
                        return Err("El WAV contiene muestras inválidas.".into());
                    }
                    sample(x)?;
                }
            }
            SampleFormat::Int => {
                let divisor = 2f32.powi(i32::from(spec.bits_per_sample) - 1);
                for x in input.samples::<i32>() {
                    sample(x? as f32 / divisor)?;
                }
            }
        }
        for _ in 0..delay {
            sample(0.)?;
        }
        output.finalize()?;
        Ok(())
    };
    if let Err(e) = process() {
        std::fs::remove_file(&destination)?;
        return Err(e);
    }
    Ok(destination)
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn offline_bypass_preserves_pcm_timing_and_original() {
        let p = std::env::temp_dir().join(format!("sat-render-{}.wav", std::process::id()));
        let mut w = WavWriter::new(
            BufWriter::new(std::fs::File::create_new(&p).unwrap()),
            WavSpec {
                channels: 1,
                sample_rate: 48000,
                sample_format: SampleFormat::Int,
                bits_per_sample: 16,
            },
        )
        .unwrap();
        for i in 0..9600i16 {
            w.write_sample(i).unwrap();
        }
        w.finalize().unwrap();
        let dest = render(&p, 0, 0, 0., 50).unwrap();
        let mut r = WavReader::open(&dest).unwrap();
        assert_eq!(r.duration(), 9600);
        for (i, y) in r.samples::<f32>().enumerate() {
            assert!((y.unwrap() - i as f32 / 32768.).abs() < 1e-6);
        }
        drop(r);
        std::fs::remove_file(dest).unwrap();
        std::fs::remove_file(p).unwrap();
    }
}
