// Lo que se recuerda entre una apertura y la siguiente. Texto «clave=valor»; si el
// archivo falta o está roto se usan los valores de fábrica.
use std::{fs, io, path::Path, path::PathBuf};

/// Posiciones en la lista de volumen: Silencio, 10, 25, 50, 75 y 100 %.
pub const VOLUMES: [u32; 6] = [0, 10, 25, 50, 75, 100];
/// Al abrir, nunca por encima de 25 %: así la noche no empieza con un acople.
const LOUDEST_START: usize = 2;

#[derive(Clone, PartialEq, Debug)]
pub struct Settings {
    pub input: Option<String>,
    pub output: Option<String>,
    pub scale: usize,
    pub root: usize,
    pub amount: usize,
    pub volume: usize,
    pub speed: usize,
}
impl Default for Settings {
    fn default() -> Self {
        Self {
            input: None,
            output: None,
            scale: 0,
            root: 0,
            amount: 10,
            volume: 1,
            speed: 1,
        }
    }
}

impl Settings {
    pub fn parse(text: &str) -> Self {
        let mut s = Self::default();
        for line in text.lines() {
            let Some((key, value)) = line.split_once('=') else {
                continue;
            };
            let value = value.trim();
            let name = || (!value.is_empty()).then(|| value.to_owned());
            let number = |max: usize, or: usize| {
                value.parse().ok().filter(|n| *n <= max).unwrap_or(or)
            };
            match key.trim() {
                "microfono" => s.input = name(),
                "salida" => s.output = name(),
                "escala" => s.scale = number(2, s.scale),
                "tonalidad" => s.root = number(11, s.root),
                "correccion" => s.amount = number(20, s.amount),
                "volumen" => s.volume = number(5, s.volume).min(LOUDEST_START),
                "respuesta" => s.speed = number(2, s.speed),
                _ => {}
            }
        }
        s
    }
    fn text(&self) -> String {
        format!(
            "microfono={}\nsalida={}\nescala={}\ntonalidad={}\ncorreccion={}\nvolumen={}\nrespuesta={}\n",
            self.input.as_deref().unwrap_or(""),
            self.output.as_deref().unwrap_or(""),
            self.scale,
            self.root,
            self.amount,
            self.volume,
            self.speed
        )
    }
    pub fn load(path: &Path) -> Self {
        fs::read_to_string(path)
            .map(|t| Self::parse(&t))
            .unwrap_or_default()
    }
    pub fn save(&self, path: &Path) -> io::Result<()> {
        if let Some(folder) = path.parent() {
            fs::create_dir_all(folder)?;
        }
        fs::write(path, self.text())
    }
}

/// `SATURNALIA_VOZ_AJUSTES` permite probar sin tocar los ajustes reales.
pub fn path() -> Option<PathBuf> {
    std::env::var_os("SATURNALIA_VOZ_AJUSTES")
        .map(PathBuf::from)
        .or_else(|| dirs::config_dir().map(|p| p.join("Saturnalia Voz").join("ajustes.txt")))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn choices_survive_a_restart() {
        let file = std::env::temp_dir().join(format!("sat-voz-ajustes-{}", std::process::id()));
        let saved = Settings {
            input: Some("Micrófono (Wireless Microphone)".into()),
            output: Some("Altavoces (Bocina = sala)".into()),
            scale: 1,
            root: 7,
            amount: 16,
            volume: 2,
            speed: 0,
        };
        saved.save(&file).unwrap();
        assert_eq!(Settings::load(&file), saved);
        fs::remove_file(file).unwrap();
    }

    #[test]
    fn starts_quiet_and_ignores_garbage() {
        assert_eq!(Settings::default().volume, 1);
        assert_eq!(Settings::parse("volumen=5").volume, 2);
        assert_eq!(Settings::parse("volumen=0").volume, 0);
        assert_eq!(
            Settings::parse("escala=99\ntonalidad=x\nbasura\nmicrofono="),
            Settings::default()
        );
        assert_eq!(
            Settings::load(Path::new("no-existe.txt")),
            Settings::default()
        );
    }
}
