#![windows_subsystem = "windows"]
mod audio;
mod bridge;
mod devices;
mod render;
mod settings;
mod take;
mod tuner;

use cpal::{
    traits::{DeviceTrait, HostTrait},
    Device, Stream,
};
use devices::{Kind, Present};
use native_windows_gui as nwg;
use settings::{Settings, VOLUMES};
use std::{
    cell::RefCell,
    error::Error,
    path::PathBuf,
    rc::Rc,
    sync::{
        atomic::{AtomicBool, AtomicU32, Ordering},
        Arc,
    },
    time::{Duration, Instant},
};

type Select = nwg::ComboBox<String>;
const NO_MONITOR: &str = "Sin monitoreo · solo grabación";
const SPEEDS: [u32; 3] = [12, 50, 120];
// Posiciones en la lista de controles.
const MIC: usize = 0;
const OUT: usize = 1;
const SCALE: usize = 2;
const ROOT: usize = 3;
const AMOUNT: usize = 4;
const VOLUME: usize = 5;
const SPEED: usize = 6;

#[derive(Default)]
struct Devices {
    inputs: Vec<(String, Device)>,
    outputs: Vec<(String, Device)>,
    /// Foto rápida de Windows tomada junto con la lista, para notar cambios.
    seen: Present,
}
impl Devices {
    fn scan() -> Result<Self, String> {
        let host = cpal::default_host();
        let failed = |e: cpal::DevicesError| audio::explain(&e.to_string());
        let named = |d: Device| d.name().ok().map(|n| (n, d));
        let seen = devices::present().unwrap_or_default();
        Ok(Self {
            seen,
            inputs: host
                .input_devices()
                .map_err(failed)?
                .filter_map(named)
                .collect(),
            outputs: host
                .output_devices()
                .map_err(failed)?
                .filter_map(named)
                .collect(),
        })
    }
    fn names(list: &[(String, Device)]) -> Vec<String> {
        list.iter().map(|(n, _)| n.clone()).collect()
    }
    fn kind(&self, name: &str) -> Kind {
        devices::classify(name, self.seen.buses.get(name).map(String::as_str))
    }
}

/// La ruta que se estaba usando cuando algo se desconectó.
struct Waiting {
    input: String,
    output: String,
}

struct State {
    devices: Devices,
    settings: Settings,
    active: Option<audio::Session>,
    route: (String, Option<String>),
    waiting: Option<Waiting>,
    chime: Option<(Stream, Instant)>,
    rendering: Option<std::thread::JoinHandle<String>>,
    folder: Option<PathBuf>,
    started: Instant,
    polled: Instant,
    reported: Instant,
    peak: f32,
    bar: f32,
    limited: Instant,
}

#[derive(Default)]
struct Ui {
    window: nwg::Window,
    labels: Vec<nwg::Label>,
    controls: Vec<Select>,
    meter: nwg::ProgressBar,
    level: nwg::Label,
    warning: nwg::Label,
    status: nwg::Label,
    toggle: nwg::Button,
    test: nwg::Button,
    record: nwg::Button,
    choose_folder: nwg::Button,
    refresh: nwg::Button,
    export: nwg::Button,
    folder_dialog: nwg::FileDialog,
    wav_dialog: nwg::FileDialog,
    timer: nwg::AnimationTimer,
}

fn build() -> Result<Ui, Box<dyn Error>> {
    let mut ui = Ui::default();
    nwg::Window::builder()
        .title("Saturnalia Voz · Estudio de grabación")
        .flags(
            nwg::WindowFlags::VISIBLE | nwg::WindowFlags::WINDOW | nwg::WindowFlags::MINIMIZE_BOX,
        )
        .size((560, 650))
        .center(true)
        .build(&mut ui.window)?;
    let label = |window: &nwg::Window,
                 text: &str,
                 position: (i32, i32),
                 size: (i32, i32),
                 top: bool|
     -> Result<nwg::Label, nwg::NwgError> {
        let mut l = nwg::Label::default();
        nwg::Label::builder()
            .parent(window)
            .position(position)
            .size(size)
            .text(text)
            .v_align(if top {
                nwg::VTextAlign::Top
            } else {
                nwg::VTextAlign::Center
            })
            .build(&mut l)?;
        Ok(l)
    };
    for (title, y) in [
        ("Micrófono", 14),
        ("Bocina", 50),
        ("Escala", 220),
        ("Tonalidad", 256),
        ("Corrección", 292),
        ("Volumen", 328),
        ("Respuesta", 364),
    ] {
        ui.labels
            .push(label(&ui.window, title, (14, y), (138, 28), false)?);
        let mut select = Select::default();
        Select::builder()
            .parent(&ui.window)
            .position((155, y))
            .size((391, 190))
            .build(&mut select)?;
        ui.controls.push(select);
    }
    ui.labels.push(label(
        &ui.window,
        "Nivel",
        (14, 83),
        (138, 30),
        false,
    )?);
    nwg::ProgressBar::builder()
        .parent(&ui.window)
        .position((155, 88))
        .size((282, 19))
        .range(0..61)
        .build(&mut ui.meter)?;
    ui.level = label(&ui.window, "—", (447, 83), (100, 30), false)?;
    ui.warning = label(&ui.window, "", (14, 118), (532, 96), true)?;
    let button = |window: &nwg::Window, text: &str, x: i32, y: i32| {
        let mut b = nwg::Button::default();
        nwg::Button::builder()
            .parent(window)
            .position((x, y))
            .size((260, 36))
            .text(text)
            .build(&mut b)
            .map(|_| b)
    };
    ui.toggle = button(&ui.window, "Iniciar escucha", 14, 406)?;
    ui.test = button(&ui.window, "Probar bocina", 286, 406)?;
    ui.record = button(&ui.window, "Grabar toma", 14, 450)?;
    ui.choose_folder = button(&ui.window, "Elegir carpeta de tomas…", 286, 450)?;
    ui.refresh = button(&ui.window, "Buscar dispositivos", 14, 494)?;
    ui.export = button(&ui.window, "Afinar un WAV mono…", 286, 494)?;
    ui.status = label(&ui.window, "", (14, 544), (532, 96), true)?;
    nwg::FileDialog::builder()
        .action(nwg::FileDialogAction::OpenDirectory)
        .title("Carpeta para las tomas")
        .build(&mut ui.folder_dialog)?;
    nwg::FileDialog::builder()
        .action(nwg::FileDialogAction::Open)
        .filters("Audio WAV (*.wav)")
        .title("Elige la voz original")
        .build(&mut ui.wav_dialog)?;
    nwg::AnimationTimer::builder()
        .parent(&ui.window)
        .interval(Duration::from_millis(100))
        .active(true)
        .build(&mut ui.timer)?;

    let choices = |index: usize, items: Vec<String>| ui.controls[index].set_collection(items);
    let words = |list: &[&str]| list.iter().map(|s| s.to_string()).collect();
    choices(SCALE, words(&["Cromática", "Mayor", "Menor natural"]));
    choices(
        ROOT,
        words(&[
            "Do", "Do♯", "Re", "Mi♭", "Mi", "Fa", "Fa♯", "Sol", "La♭", "La", "Si♭", "Si",
        ]),
    );
    choices(
        AMOUNT,
        (0..=100).step_by(5).map(|n| format!("{n} %")).collect(),
    );
    choices(
        VOLUME,
        words(&["Silencio", "10 %", "25 %", "50 %", "75 %", "100 %"]),
    );
    choices(
        SPEED,
        words(&["Rápida · 12 ms", "Media · 50 ms", "Lenta · 120 ms"]),
    );
    Ok(ui)
}

impl Ui {
    fn index(&self, control: usize) -> usize {
        self.controls[control].selection().unwrap_or(0)
    }

    /// Rellena las dos listas y preselecciona lo recordado o lo más adecuado.
    fn show_devices(&self, state: &State) {
        let d = &state.devices;
        let inputs = Devices::names(&d.inputs);
        let mic = devices::pick(&inputs, &d.seen.buses, state.settings.input.as_deref(), true);
        self.controls[MIC].set_collection(inputs);
        self.controls[MIC].set_selection(mic);
        let mut outputs = Devices::names(&d.outputs);
        let out = if state.settings.output.as_deref() == Some(NO_MONITOR) {
            Some(outputs.len())
        } else {
            devices::pick(&outputs, &d.seen.buses, state.settings.output.as_deref(), false)
                .or(Some(outputs.len()))
        };
        outputs.push(NO_MONITOR.into());
        self.controls[OUT].set_collection(outputs);
        self.controls[OUT].set_selection(out);
        self.show_warning(state);
    }

    /// Avisos sobre la ruta elegida, antes de que den un susto.
    fn show_warning(&self, state: &State) {
        let d = &state.devices;
        let mic = self.controls[MIC].selection_string().unwrap_or_default();
        let out = self.controls[OUT].selection_string().unwrap_or_default();
        let mut lines = Vec::new();
        if d.inputs.is_empty() {
            lines.push("No hay micrófono. Conecta el receptor Lark por USB.");
        } else if matches!(d.kind(&mic), Kind::Bluetooth | Kind::HandsFree) {
            lines.push("⚠ Micrófono Bluetooth: la bocina sonará a llamada. Usa el Lark.");
        } else if !d.inputs.iter().any(|(n, _)| d.kind(n) == Kind::Lark) {
            lines.push("No veo el receptor Lark. Conéctalo por USB y aparecerá solo.");
        }
        match d.kind(&out) {
            _ if out == NO_MONITOR => {}
            Kind::HandsFree => lines.push(
                "⚠ «Hands-Free» suena mal y tarde. Elige la bocina sin esas palabras.",
            ),
            Kind::Bluetooth => lines.push(
                "Bluetooth retrasa la voz y la app no puede evitarlo. Cantando, usa cable.",
            ),
            _ => {}
        }
        if out != NO_MONITOR {
            lines.push("Contra el pitido: aleja el micrófono de la bocina y sube poco a poco.");
        }
        self.warning.set_text(&lines.join("\r\n"));
    }

    /// Windows anima las subidas de la barra y un medidor llegaría tarde: pasarse
    /// por uno y retroceder la actualiza de inmediato.
    fn show_level(&self, position: u32) {
        self.meter.set_pos(position + 1);
        self.meter.set_pos(position);
    }

    fn set_running(&self, state: &State) {
        let session = state.active.as_ref();
        let recording = session.is_some_and(|s| s.take.is_some());
        let idle = session.is_none() && state.waiting.is_none() && state.rendering.is_none();
        for c in [MIC, OUT, SCALE] {
            self.controls[c].set_enabled(idle);
        }
        self.controls[ROOT].set_enabled(idle && self.index(SCALE) != 0);
        self.refresh.set_enabled(idle);
        self.export.set_enabled(idle);
        self.choose_folder.set_enabled(idle);
        self.test.set_enabled(state.waiting.is_none());
        self.record
            .set_enabled(state.waiting.is_none() && state.rendering.is_none());
        self.toggle.set_enabled(state.rendering.is_none());
        self.record.set_text(if recording {
            "Finalizar toma"
        } else {
            "Grabar toma"
        });
        self.toggle.set_text(if recording {
            "Detener y guardar"
        } else if session.is_some() {
            "Detener y silenciar"
        } else if state.waiting.is_some() {
            "Cancelar reconexión"
        } else {
            "Iniciar escucha"
        });
        if session.is_none() {
            self.show_level(0);
            self.level.set_text("—");
        }
    }

    fn levels(&self) -> Arc<audio::Levels> {
        Arc::new(audio::Levels {
            strength: AtomicU32::new(self.index(AMOUNT) as u32 * 5),
            response_ms: AtomicU32::new(SPEEDS[self.index(SPEED)]),
            monitor: AtomicU32::new(VOLUMES[self.index(VOLUME)]),
            limited: AtomicBool::new(false),
        })
    }

    /// Abre la ruta indicada por nombre.
    fn open(
        &self,
        state: &mut State,
        input: &str,
        output: Option<&str>,
        record: bool,
    ) -> Result<(), String> {
        let find = |list: &[(String, Device)], name: &str| {
            list.iter()
                .find(|(n, _)| n == name)
                .map(|(_, d)| d.clone())
        };
        let mic = find(&state.devices.inputs, input)
            .ok_or("Conecta un micrófono y pulsa Buscar dispositivos.")?;
        let out = match output {
            Some(name) => Some(
                find(&state.devices.outputs, name)
                    .ok_or("Esa bocina ya no está. Elige otra.")?,
            ),
            None => None,
        };
        if record && state.folder.is_none() {
            return Err("Elige la carpeta de tomas.".into());
        }
        let session = audio::connect(
            &mic,
            out.as_ref(),
            self.index(SCALE),
            self.index(ROOT),
            self.levels(),
            if record {
                state.folder.as_deref()
            } else {
                None
            },
        )?;
        state.active = Some(session);
        state.route = (input.to_owned(), output.map(str::to_owned));
        state.started = Instant::now();
        state.peak = 0.;
        Ok(())
    }

    fn start(&self, state: &mut State, record: bool) {
        let Some(input) = self.controls[MIC].selection_string() else {
            self.status
                .set_text("Conecta un micrófono y pulsa Buscar dispositivos.");
            return;
        };
        let output = self.controls[OUT]
            .selection_string()
            .filter(|o| o != NO_MONITOR);
        if output.is_none() && !record {
            self.status
                .set_text("Elige una bocina para escuchar, o pulsa Grabar toma.");
            return;
        }
        match self.open(state, &input, output.as_deref(), record) {
            Ok(()) => self.status.set_text(if record {
                "Grabando…"
            } else {
                "Escucha activa. Habla y mira el medidor."
            }),
            Err(e) => self.status.set_text(&format!("No se pudo iniciar. {e}")),
        }
    }

    /// Algo falló a media escucha: guardar lo que haya y esperar a que vuelva.
    fn lose(&self, state: &mut State, reason: &str) {
        let Some(session) = state.active.take() else {
            return;
        };
        let recorded = session.take.is_some();
        let end = session.finish();
        let saved = if recorded {
            format!(" {end}")
        } else {
            String::new()
        };
        let (input, output) = state.route.clone();
        let missing = match devices::present() {
            Some(now) if !now.inputs.contains(&input) => {
                format!("Se desconectó el micrófono «{input}».")
            }
            Some(now) if !now.has(&input, output.as_deref()) => format!(
                "Se desconectó la bocina «{}».",
                output.as_deref().unwrap_or_default()
            ),
            _ => reason.to_owned(),
        };
        match output {
            Some(output) => {
                state.waiting = Some(Waiting { input, output });
                state.polled = Instant::now();
                self.status.set_text(&format!(
                    "{missing} Vuelve a conectarlo: la escucha regresa sola.{saved}"
                ));
            }
            None => self.status.set_text(&format!("{missing}{saved}")),
        }
        self.set_running(state);
    }

    /// Cada segundo y medio: notar lo que se conectó o desconectó.
    fn poll(&self, state: &mut State) {
        let Some(now) = devices::present() else {
            return;
        };
        if state.active.is_some() {
            let (input, output) = &state.route;
            if !now.has(input, output.as_deref()) {
                self.lose(state, "Cambió el equipo conectado.");
            }
            return;
        }
        let changed = now != state.devices.seen;
        // Los nombres con los que volvió lo que estábamos esperando.
        let returned = state.waiting.as_ref().and_then(|w| {
            let input = devices::find(&now.inputs, &w.input)?;
            let output = devices::find(&now.outputs, &w.output)?;
            Some((now.inputs[input].clone(), now.outputs[output].clone()))
        });
        if !changed && returned.is_none() {
            return;
        }
        let Ok(devices) = Devices::scan() else {
            return;
        };
        state.devices = devices;
        if state.waiting.is_some() {
            let Some((input, output)) = returned else {
                return;
            };
            match self.open(state, &input, Some(&output), false) {
                Ok(()) => {
                    state.waiting = None;
                    self.show_devices(state);
                    self.controls[MIC].set_selection_string(&input);
                    self.controls[OUT].set_selection_string(&output);
                    self.set_running(state);
                    self.status.set_text("Reconectado. La escucha sigue.");
                }
                Err(e) => self
                    .status
                    .set_text(&format!("Ya lo veo, pero aún no responde. {e}")),
            }
        } else if state.rendering.is_none() {
            self.show_devices(state);
            self.status
                .set_text("Cambió el equipo conectado. Revisa micrófono y bocina.");
        }
    }

    fn tick(&self, state: &mut State) {
        if state
            .chime
            .as_ref()
            .is_some_and(|(_, t)| t.elapsed() > Duration::from_millis(1600))
        {
            state.chime = None;
        }
        if state.rendering.as_ref().is_some_and(|w| w.is_finished()) {
            let worker = state.rendering.take().unwrap();
            self.status.set_text(
                &worker
                    .join()
                    .unwrap_or_else(|_| "Exportación interrumpida.".into()),
            );
            self.set_running(state);
        }
        if let Some(s) = state.active.as_mut() {
            let error = s.errors.try_recv().ok();
            if let Some(e) = error {
                self.lose(state, &e);
            } else if s.stalled() {
                self.lose(state, "El micrófono dejó de enviar audio.");
            } else if s.take.as_ref().is_some_and(take::Take::ended) {
                let end = state.active.take().unwrap().finish();
                self.set_running(state);
                self.status.set_text(&end);
            } else {
                let peak = f32::from_bits(s.peak.swap(0, Ordering::Relaxed));
                state.peak = state.peak.max(peak);
                if s.levels.limited.swap(false, Ordering::Relaxed) {
                    state.limited = Instant::now() + Duration::from_secs(3);
                }
                let db = 20. * peak.max(0.001).log10();
                // Sube al instante y baja suave.
                state.bar = (db + 60.).clamp(0., 60.).max(state.bar - 4.);
                self.show_level(state.bar as u32);
                if state.reported.elapsed() >= Duration::from_millis(500) {
                    let held = std::mem::take(&mut state.peak);
                    self.level.set_text(&if held <= 0.001 {
                        "Sin señal".to_owned()
                    } else {
                        format!("{:.0} dBFS", 20. * held.log10())
                    });
                    let s = state.active.as_ref().unwrap();
                    let doing = if s.take.is_some() {
                        let t = state.started.elapsed().as_secs();
                        format!("Grabando {:02}:{:02}", t / 60, t % 60)
                    } else {
                        "Escucha activa".into()
                    };
                    let advice = if state.limited > Instant::now() {
                        "\r\n⚠ Muy fuerte: el limitador está frenando. Baja el volumen o aleja el micrófono."
                    } else if held > 0.89 {
                        "\r\n⚠ El micrófono satura: baja la ganancia en el receptor."
                    } else {
                        ""
                    };
                    self.status
                        .set_text(&format!("{doing} · {}{advice}", s.formats));
                    state.reported = Instant::now();
                }
            }
        }
        if state.polled.elapsed() >= Duration::from_millis(1500) {
            state.polled = Instant::now();
            self.poll(state);
        }
    }

    fn test_speaker(&self, state: &mut State) {
        let name = self.controls[OUT].selection_string().unwrap_or_default();
        let Some((_, device)) = state.devices.outputs.iter().find(|(n, _)| *n == name) else {
            self.status.set_text("Elige una bocina para probarla.");
            return;
        };
        state.chime = None;
        match audio::test_speaker(device) {
            Ok(stream) => {
                state.chime = Some((stream, Instant::now()));
                // Con la escucha activa el siguiente tick reemplaza este texto.
                state.reported = Instant::now() + Duration::from_secs(3);
                self.status.set_text(&format!(
                    "Sonando dos notas en «{name}». Si no se oyen, sube el volumen de la bocina y de Windows."
                ));
            }
            Err(e) => self.status.set_text(&format!("No pude probar la bocina. {e}")),
        }
    }

    /// Guarda lo elegido. `device` indica qué lista de equipo cambió la persona.
    fn remember(&self, state: &mut State, device: Option<usize>) {
        match device {
            Some(MIC) => state.settings.input = self.controls[MIC].selection_string(),
            Some(OUT) => state.settings.output = self.controls[OUT].selection_string(),
            _ => {}
        }
        state.settings.scale = self.index(SCALE);
        state.settings.root = self.index(ROOT);
        state.settings.amount = self.index(AMOUNT);
        state.settings.volume = self.index(VOLUME);
        state.settings.speed = self.index(SPEED);
        if let Some(path) = settings::path() {
            if let Err(e) = state.settings.save(&path) {
                self.status
                    .set_text(&format!("No pude guardar tus ajustes. {e}"));
            }
        }
    }
}

fn run() -> Result<(), Box<dyn Error>> {
    nwg::init()?;
    nwg::Font::set_global_family("Segoe UI")?;
    let ui = Rc::new(build()?);
    let saved = settings::path()
        .map(|p| Settings::load(&p))
        .unwrap_or_default();
    ui.controls[SCALE].set_selection(Some(saved.scale));
    ui.controls[ROOT].set_selection(Some(saved.root));
    ui.controls[AMOUNT].set_selection(Some(saved.amount));
    ui.controls[VOLUME].set_selection(Some(saved.volume));
    ui.controls[SPEED].set_selection(Some(saved.speed));
    let (devices, problem) = match Devices::scan() {
        Ok(d) => (d, None),
        Err(e) => (Devices::default(), Some(e)),
    };
    let state = RefCell::new(State {
        devices,
        settings: saved,
        active: None,
        route: Default::default(),
        waiting: None,
        chime: None,
        rendering: None,
        folder: dirs::audio_dir()
            .or_else(dirs::document_dir)
            .map(|p| p.join("Saturnalia Voz")),
        started: Instant::now(),
        polled: Instant::now(),
        reported: Instant::now(),
        peak: 0.,
        bar: 0.,
        limited: Instant::now(),
    });
    ui.show_devices(&state.borrow());
    ui.set_running(&state.borrow());
    ui.status.set_text(&problem.unwrap_or_else(|| {
        "Revisa micrófono y bocina, pulsa Probar bocina y después Iniciar escucha.".into()
    }));

    let handle = ui.window.handle;
    let app = ui.clone();
    let events = nwg::full_bind_event_handler(&handle, move |event, _, control| {
        let ui = &*app;
        match event {
            nwg::Event::OnWindowClose => {
                let mut state = state.borrow_mut();
                if let Some(worker) = state.rendering.take() {
                    let _ = worker.join();
                }
                if let Some(s) = state.active.take() {
                    let was_recording = s.take.is_some();
                    let message = s.finish();
                    if was_recording && !message.starts_with("Toma guardada") {
                        nwg::error_message("Fin de la toma", &message);
                    }
                }
                ui.remember(&mut state, None);
                nwg::stop_thread_dispatch();
            }
            nwg::Event::OnComboxBoxSelection => {
                let Ok(mut state) = state.try_borrow_mut() else {
                    return;
                };
                let changed = [MIC, OUT]
                    .into_iter()
                    .find(|&i| control == ui.controls[i].handle);
                ui.remember(&mut state, changed);
                if changed.is_some() {
                    ui.show_warning(&state);
                }
                if control == ui.controls[SCALE].handle {
                    ui.set_running(&state);
                }
                if let Some(s) = state.active.as_ref() {
                    let l = &s.levels;
                    l.strength
                        .store(ui.index(AMOUNT) as u32 * 5, Ordering::Relaxed);
                    l.monitor
                        .store(VOLUMES[ui.index(VOLUME)], Ordering::Relaxed);
                    l.response_ms
                        .store(SPEEDS[ui.index(SPEED)], Ordering::Relaxed);
                }
            }
            nwg::Event::OnButtonClick if control == ui.choose_folder.handle => {
                // El diálogo atiende eventos por su cuenta: no retener el estado.
                if ui.folder_dialog.run(Some(&handle)) {
                    match ui.folder_dialog.get_selected_item() {
                        Ok(p) => {
                            let p = PathBuf::from(p);
                            ui.status
                                .set_text(&format!("Carpeta de tomas: {}", p.display()));
                            state.borrow_mut().folder = Some(p);
                        }
                        Err(e) => ui.status.set_text(&e.to_string()),
                    }
                }
            }
            nwg::Event::OnButtonClick if control == ui.export.handle => {
                if !ui.wav_dialog.run(Some(&handle)) {
                    return;
                }
                let Ok(path) = ui.wav_dialog.get_selected_item() else {
                    return;
                };
                let (scale, root, amount, speed) = (
                    ui.index(SCALE),
                    ui.index(ROOT),
                    ui.index(AMOUNT) as f32 / 20.,
                    SPEEDS[ui.index(SPEED)],
                );
                let mut state = state.borrow_mut();
                match std::thread::Builder::new()
                    .name("exportar-wav".into())
                    .spawn(move || {
                        match render::render(&PathBuf::from(path), scale, root, amount, speed) {
                            Ok(p) => format!("Versión guardada en {}", p.display()),
                            Err(e) => format!("No se pudo exportar. {e}"),
                        }
                    }) {
                    Ok(worker) => {
                        state.rendering = Some(worker);
                        ui.set_running(&state);
                        ui.status
                            .set_text("Procesando el WAV con los ajustes elegidos…");
                    }
                    Err(e) => ui.status.set_text(&e.to_string()),
                }
            }
            nwg::Event::OnButtonClick => {
                let Ok(mut state) = state.try_borrow_mut() else {
                    return;
                };
                if control == ui.refresh.handle {
                    match Devices::scan() {
                        Ok(d) => {
                            state.devices = d;
                            ui.show_devices(&state);
                            ui.status
                                .set_text("Lista actualizada. Revisa micrófono y bocina.");
                        }
                        Err(e) => ui.status.set_text(&e),
                    }
                } else if control == ui.test.handle {
                    ui.test_speaker(&mut state);
                } else if control == ui.toggle.handle || control == ui.record.handle {
                    let record = control == ui.record.handle;
                    if state.waiting.take().is_some() {
                        ui.set_running(&state);
                        ui.show_devices(&state);
                        ui.status
                            .set_text("Reconexión cancelada. Elige micrófono y bocina.");
                        return;
                    }
                    if let Some(old) = state.active.take() {
                        let end = !record || old.take.is_some();
                        let message = old.finish();
                        if end {
                            ui.set_running(&state);
                            ui.status.set_text(&message);
                            return;
                        }
                    }
                    ui.start(&mut state, record);
                    ui.set_running(&state);
                }
            }
            nwg::Event::OnTimerTick => {
                if let Ok(mut state) = state.try_borrow_mut() {
                    ui.tick(&mut state);
                }
            }
            _ => {}
        }
    });
    nwg::dispatch_thread_events();
    nwg::unbind_event_handler(&events);
    Ok(())
}

fn main() {
    if let Err(e) = run() {
        nwg::error_message("Saturnalia Voz", &e.to_string());
    }
}
