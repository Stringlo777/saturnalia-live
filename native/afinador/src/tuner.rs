// Monophonic pitch correction. Analyse at ~8 kHz; shift at the capture rate.
pub struct Tuner {
    rate: f32,
    history: Vec<f32>,
    write: usize,
    analysis: Vec<f32>,
    stride: usize,
    countdown: usize,
    ratio: f32,
    target: f32,
    period: f32,
    delay: f32,
    previous_delay: f32,
    fade: usize,
    scale: usize,
    root: usize,
    strength: f32,
    response: f32,
}

fn estimate(x: &[f32], rate: f32) -> Option<f32> {
    let max_lag = (rate / 70.0).ceil() as usize;
    let n = x.len() - max_lag;
    let energy: f32 = x[..n].iter().map(|v| v * v).sum();
    if energy < n as f32 * 0.000004 {
        return None;
    }
    let (mut before, mut last) = (f32::NAN, f32::NAN);
    for lag in ((rate / 1100.) as usize).max(2)..=max_lag {
        let (mut cross, mut other) = (0., 0.);
        for i in 0..n {
            cross += x[i] * x[i + lag];
            other += x[i + lag] * x[i + lag];
        }
        let score = cross / (energy * other).sqrt().max(1e-10);
        if last > 0.90 && last >= score && last > before {
            let offset = 0.5 * (before - score) / (before - 2. * last + score);
            return Some(rate / ((lag - 1) as f32 + offset.clamp(-0.5, 0.5)));
        }
        before = last;
        last = score;
    }
    None
}

impl Tuner {
    pub fn latency_samples(rate: u32) -> usize {
        (rate as f32 * 0.021).round() as usize - 1
    }
    pub fn new(rate: u32, scale: usize, root: usize, strength: f32) -> Self {
        let stride = (rate / 8000).max(1) as usize;
        Self {
            rate: rate as f32,
            history: vec![0.; rate as usize / 10],
            write: 0,
            analysis: vec![0.; rate as usize / stride / 25],
            stride,
            countdown: 1,
            ratio: 1.,
            target: 1.,
            period: rate as f32 / 220.,
            delay: rate as f32 * 0.021,
            previous_delay: 0.,
            fade: 0,
            scale,
            root,
            strength,
            response: 0.012,
        }
    }

    pub fn configure(&mut self, strength: f32, response_ms: u32) {
        self.strength = strength;
        self.response = response_ms.max(1) as f32 / 1000.;
    }

    fn analyse(&mut self) {
        let len = self.history.len();
        let start = self.write + len - self.analysis.len() * self.stride;
        for (k, value) in self.analysis.iter_mut().enumerate() {
            *value = (0..self.stride)
                .map(|j| self.history[(start + k * self.stride + j) % len])
                .sum::<f32>()
                / self.stride as f32;
        }
        let mean = self.analysis.iter().sum::<f32>() / self.analysis.len() as f32;
        for x in &mut self.analysis {
            *x -= mean;
        }
        let Some(hz) = estimate(&self.analysis, self.rate / self.stride as f32) else {
            self.target = 1.;
            return;
        };
        let midi = 69. + 12. * (hz / 440.).log2();
        let center = midi.round() as i32;
        let notes: &[i32] = match self.scale {
            1 => &[0, 2, 4, 5, 7, 9, 11],
            2 => &[0, 2, 3, 5, 7, 8, 10],
            _ => &[],
        };
        let target = (center - 2..=center + 2)
            .filter(|note| {
                notes.is_empty() || notes.contains(&(note - self.root as i32).rem_euclid(12))
            })
            .min_by(|a, b| ((*a as f32 - midi).abs()).total_cmp(&(*b as f32 - midi).abs()))
            .unwrap();
        self.period = self.rate / hz;
        self.target = 2f32.powf((target as f32 - midi) * self.strength / 12.);
    }

    fn read(&self, delay: f32) -> f32 {
        let position = self.write as f32 + self.history.len() as f32 - delay;
        let i = position as usize;
        let a = self.history[i % self.history.len()];
        a + position.fract() * (self.history[(i + 1) % self.history.len()] - a)
    }

    pub fn sample(&mut self, x: f32) -> f32 {
        self.history[self.write] = x;
        self.write = (self.write + 1) % self.history.len();
        self.countdown -= 1;
        if self.countdown == 0 {
            self.analyse();
            self.countdown = (self.rate * 0.010) as usize;
        }
        self.ratio += (self.target - self.ratio) / (self.rate * self.response);
        self.delay += 1. - self.ratio;
        let center = self.rate * 0.021;
        let fade_len = (self.rate * 0.004) as usize;
        if self.fade == 0 && (self.delay - center).abs() > self.period * 0.5 {
            self.previous_delay = self.delay;
            self.delay -= (self.delay - center).signum() * self.period;
            self.fade = fade_len;
        }
        let shifted = self.read(self.delay);
        if self.fade == 0 {
            return shifted;
        }
        let weight = self.fade as f32 / fade_len as f32;
        let old = self.read(self.previous_delay);
        self.previous_delay += 1. - self.ratio;
        self.fade -= 1;
        shifted + weight * (old - shifted)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn corrects_rendered_audio_in_both_directions() {
        for rate in [44100, 48000] {
            for (input, scale, root, expected) in [
                (432., 0, 0, 440.),
                (448., 0, 0, 440.),
                (466., 1, 0, 440.),
                (466., 2, 0, 466.16),
            ] {
                let mut dsp = Tuner::new(rate, scale, root, 1.);
                let rendered: Vec<_> = (0..rate)
                    .map(|i| {
                        dsp.sample(
                            (std::f32::consts::TAU * input * i as f32 / rate as f32).sin() * 0.4,
                        )
                    })
                    .collect();
                let crossings = rendered[rate as usize / 2..]
                    .windows(2)
                    .filter(|w| w[0] < 0. && w[1] >= 0.)
                    .count();
                assert!(
                    (crossings as f32 * 2. - expected).abs() < 4.,
                    "{input} Hz -> {} Hz",
                    crossings * 2
                );
            }
        }
    }
    #[test]
    fn strength_moves_a_steady_voice_progressively_toward_the_note() {
        let mut dsp = Tuner::new(48000, 0, 0, 0.);
        for (amount, expected) in [
            (0., 430.),
            (0.25, 432.5),
            (0.5, 435.),
            (0.75, 437.5),
            (1., 440.),
        ] {
            dsp.configure(amount, 50);
            let mut crossings = 0;
            let mut previous = 0.;
            for i in 0..96000 {
                let x = (std::f32::consts::TAU * 430. * i as f32 / 48000.).sin();
                let y = dsp.sample(x);
                if i >= 48000 && previous < 0. && y >= 0. {
                    crossings += 1;
                }
                previous = y;
            }
            assert!(
                (crossings as f32 - expected).abs() < 1.6,
                "{amount}: {crossings}"
            );
        }
    }
    #[test]
    fn silence_and_bypass() {
        assert!(estimate(&[0.; 320], 8000.).is_none());
        let mut direct = Tuner::new(48000, 0, 0, 0.);
        for _ in 0..2000 {
            direct.sample(0.3);
        }
        assert_eq!(direct.sample(0.3), 0.3);
    }
}
