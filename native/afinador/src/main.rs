#![windows_subsystem = "windows"]
mod audio;
mod render;
mod take;
mod tuner;

use cpal::{
    traits::{DeviceTrait, HostTrait},
    Device,
};
use native_windows_gui as nwg;
use std::{
    cell::RefCell,
    error::Error,
    path::PathBuf,
    sync::{
        atomic::{AtomicU32, Ordering},
        Arc,
    },
    time::{Duration, Instant},
};

type Select = nwg::ComboBox<String>;
fn list(combo: &Select, items: Vec<String>, preferred: &[&str]) {
    let chosen = combo.selection_string();
    let index = items
        .iter()
        .position(|s| Some(s) == chosen.as_ref())
        .or_else(|| {
            items
                .iter()
                .position(|s| preferred.iter().any(|p| s.to_lowercase().contains(p)))
        })
        .or_else(|| (!items.is_empty()).then_some(0));
    combo.set_collection(items);
    combo.set_selection(index);
}

#[derive(Default)]
struct Devices {
    inputs: Vec<Device>,
    outputs: Vec<Device>,
}
impl Devices {
    fn refresh(&mut self, input: &Select, output: &Select) -> Result<(), Box<dyn Error>> {
        let host = cpal::default_host();
        let inputs = host.input_devices()?.collect::<Vec<_>>();
        let outputs = host.output_devices()?.collect::<Vec<_>>();
        let names = |devices: &[Device]| {
            devices
                .iter()
                .map(|d| d.name().unwrap_or_else(|_| "Dispositivo de audio".into()))
                .collect()
        };
        list(
            input,
            names(&inputs),
            &["wireless microphone", "hollyland", "lark"],
        );
        let mut destinations: Vec<String> = names(&outputs);
        destinations.push("Sin monitoreo · solo grabación".into());
        list(output, destinations, &["bose", "soundlink"]);
        self.inputs = inputs;
        self.outputs = outputs;
        Ok(())
    }
}

fn run() -> Result<(), Box<dyn Error>> {
    nwg::init()?;
    nwg::Font::set_global_family("Segoe UI")?;
    let mut window = nwg::Window::default();
    nwg::Window::builder()
        .title("Saturnalia Voz · Estudio de grabación")
        .flags(
            nwg::WindowFlags::VISIBLE | nwg::WindowFlags::WINDOW | nwg::WindowFlags::MINIMIZE_BOX,
        )
        .size((560, 520))
        .center(true)
        .build(&mut window)?;
    let mut labels = Vec::new();
    let mut controls = Vec::new();
    for (i, title) in [
        "Micrófono",
        "Salida de escucha",
        "Escala",
        "Tonalidad",
        "Corrección",
        "Volumen de escucha",
        "Respuesta",
    ]
    .iter()
    .enumerate()
    {
        let y = 20 + i as i32 * 37;
        let mut label = nwg::Label::default();
        nwg::Label::builder()
            .parent(&window)
            .position((14, y + 3))
            .size((138, 25))
            .text(title)
            .build(&mut label)?;
        let mut select = Select::default();
        Select::builder()
            .parent(&window)
            .position((155, y))
            .size((387, 190))
            .build(&mut select)?;
        labels.push(label);
        controls.push(select);
    }
    let choices = |index: usize, items: &[&str], initial: usize| {
        controls[index].set_collection(items.iter().map(|s| s.to_string()).collect());
        controls[index].set_selection(Some(initial));
    };
    choices(2, &["Cromática", "Mayor", "Menor natural"], 0);
    choices(
        3,
        &[
            "Do", "Do♯", "Re", "Mi♭", "Mi", "Fa", "Fa♯", "Sol", "La♭", "La", "Si♭", "Si",
        ],
        0,
    );
    controls[4].set_collection((0..=100).step_by(5).map(|n| format!("{n} %")).collect());
    controls[4].set_selection(Some(10));
    choices(6, &["Rápida · 12 ms", "Media · 50 ms", "Lenta · 120 ms"], 1);
    choices(5, &["Silencio", "10 %", "25 %", "50 %", "75 %", "100 %"], 2);
    controls[3].set_enabled(false);
    let mut toggle = nwg::Button::default();
    nwg::Button::builder()
        .parent(&window)
        .position((14, 288))
        .size((252, 36))
        .text("Iniciar escucha")
        .build(&mut toggle)?;
    let mut refresh = nwg::Button::default();
    nwg::Button::builder()
        .parent(&window)
        .position((280, 288))
        .size((262, 36))
        .text("Actualizar dispositivos")
        .build(&mut refresh)?;
    let mut record = nwg::Button::default();
    nwg::Button::builder()
        .parent(&window)
        .position((14, 334))
        .size((252, 36))
        .text("Grabar toma")
        .build(&mut record)?;
    let mut folder = nwg::Button::default();
    nwg::Button::builder()
        .parent(&window)
        .position((280, 334))
        .size((262, 36))
        .text("Elegir carpeta de tomas…")
        .build(&mut folder)?;
    let mut dialog = nwg::FileDialog::default();
    nwg::FileDialog::builder()
        .action(nwg::FileDialogAction::OpenDirectory)
        .title("Carpeta para las tomas")
        .build(&mut dialog)?;
    let base = RefCell::new(
        dirs::audio_dir()
            .or_else(dirs::document_dir)
            .map(|p| p.join("Saturnalia Voz")),
    );
    let started = RefCell::new(Instant::now());
    let mut export = nwg::Button::default();
    nwg::Button::builder()
        .parent(&window)
        .position((14, 378))
        .size((528, 34))
        .text("Aplicar estos ajustes a un WAV mono…")
        .build(&mut export)?;
    let mut source = nwg::FileDialog::default();
    nwg::FileDialog::builder()
        .action(nwg::FileDialogAction::Open)
        .filters("Audio WAV (*.wav)")
        .title("Elige la voz original")
        .build(&mut source)?;
    let rendering = RefCell::new(None::<std::thread::JoinHandle<String>>);
    let mut status = nwg::Label::default();
    nwg::Label::builder().parent(&window).position((14,425)).size((528,83))
        .text("Elige la ruta y canta una voz a la vez. Para el primer ensayo, usa audífonos por cable.").build(&mut status)?;
    let mut timer = nwg::AnimationTimer::default();
    nwg::AnimationTimer::builder()
        .parent(&window)
        .interval(Duration::from_millis(250))
        .active(true)
        .build(&mut timer)?;
    let devices = RefCell::new(Devices::default());
    if let Err(e) = devices.borrow_mut().refresh(&controls[0], &controls[1]) {
        status.set_text(&e.to_string());
    }
    let active = RefCell::new(None::<audio::Session>);
    let handle = window.handle;
    let events = nwg::full_bind_event_handler(&handle, move |event, _, control| {
        let enable_setup = |enabled: bool| {
            for c in &controls[..4] {
                c.set_enabled(enabled);
            }
            controls[3].set_enabled(enabled && controls[2].selection() != Some(0));
            refresh.set_enabled(enabled);
            export.set_enabled(enabled);
            folder.set_enabled(enabled);
            record.set_text("Grabar toma");
            toggle.set_text(if enabled {
                "Iniciar escucha"
            } else {
                "Detener y silenciar"
            });
        };
        match event {
            nwg::Event::OnWindowClose => {
                if let Some(worker) = rendering.borrow_mut().take() {
                    let _ = worker.join();
                }
                if let Some(s) = active.borrow_mut().take() {
                    let was_recording = s.take.is_some();
                    let message = s.finish();
                    if was_recording && !message.starts_with("Toma guardada") {
                        nwg::error_message("Fin de la toma", &message);
                    }
                }
                nwg::stop_thread_dispatch();
            }
            nwg::Event::OnComboxBoxSelection if control == controls[2].handle => {
                controls[3].set_enabled(controls[2].selection() != Some(0))
            }
            nwg::Event::OnButtonClick if control == refresh.handle => {
                let result = devices.borrow_mut().refresh(&controls[0], &controls[1]);
                status.set_text(
                    &result
                        .map(|_| "Lista actualizada. Confirma la ruta antes de iniciar.".to_owned())
                        .unwrap_or_else(|e| e.to_string()),
                );
            }
            nwg::Event::OnButtonClick if control == folder.handle => {
                if dialog.run(Some(&handle)) {
                    match dialog.get_selected_item() {
                        Ok(p) => {
                            let p = PathBuf::from(p);
                            status.set_text(&format!("Carpeta de tomas: {}", p.display()));
                            base.replace(Some(p));
                        }
                        Err(e) => status.set_text(&e.to_string()),
                    }
                }
            }
            nwg::Event::OnButtonClick if control == export.handle => {
                if source.run(Some(&handle)) {
                    let Ok(path) = source.get_selected_item() else {
                        return;
                    };
                    let idx = |i: usize| controls[i].selection().unwrap_or(0);
                    let (scale, root, amount, speed) =
                        (idx(2), idx(3), idx(4) as f32 / 20., [12, 50, 120][idx(6)]);
                    match std::thread::Builder::new()
                        .name("exportar-wav".into())
                        .spawn(move || {
                            match render::render(&PathBuf::from(path), scale, root, amount, speed) {
                                Ok(p) => format!("Versión guardada en {}", p.display()),
                                Err(e) => format!("No se pudo exportar. {e}"),
                            }
                        }) {
                        Ok(worker) => {
                            rendering.replace(Some(worker));
                            export.set_enabled(false);
                            record.set_enabled(false);
                            toggle.set_enabled(false);
                            status.set_text("Procesando el WAV con los ajustes elegidos…");
                        }
                        Err(e) => status.set_text(&e.to_string()),
                    }
                }
            }
            nwg::Event::OnComboxBoxSelection => {
                if let Some(s) = active.borrow().as_ref() {
                    s.levels.strength.store(
                        controls[4].selection().unwrap_or(0) as u32 * 5,
                        Ordering::Relaxed,
                    );
                    s.levels.monitor.store(
                        [0, 10, 25, 50, 75, 100][controls[5].selection().unwrap_or(0)],
                        Ordering::Relaxed,
                    );
                    s.levels.response_ms.store(
                        [12, 50, 120][controls[6].selection().unwrap_or(1)],
                        Ordering::Relaxed,
                    );
                }
            }
            nwg::Event::OnButtonClick if control == toggle.handle || control == record.handle => {
                let recording = control == record.handle;
                if let Some(old) = active.borrow_mut().take() {
                    let end = !recording || old.take.is_some();
                    let message = old.finish();
                    enable_setup(true);
                    if end {
                        status.set_text(&message);
                        return;
                    }
                }
                let d = devices.borrow();
                let idx = |i: usize| controls[i].selection().unwrap_or(0);
                let Some(input) = controls[0].selection().and_then(|i| d.inputs.get(i)) else {
                    status.set_text("Conecta un micrófono y actualiza los dispositivos.");
                    return;
                };
                let output = d.outputs.get(idx(1));
                if output.is_none() && !recording {
                    status.set_text("Elige una salida para escuchar o pulsa Grabar toma.");
                    return;
                }
                let base = base.borrow();
                if recording && base.is_none() {
                    status.set_text("Elige la carpeta de tomas.");
                    return;
                }
                let levels = Arc::new(audio::Levels {
                    strength: AtomicU32::new(idx(4) as u32 * 5),
                    response_ms: AtomicU32::new([12, 50, 120][idx(6)]),
                    monitor: AtomicU32::new([0, 10, 25, 50, 75, 100][idx(5)]),
                });
                match audio::connect(
                    input,
                    output,
                    idx(2),
                    idx(3),
                    levels,
                    if recording { base.as_deref() } else { None },
                ) {
                    Ok(session) => {
                        active.replace(Some(session));
                        started.replace(Instant::now());
                        enable_setup(false);
                        if recording {
                            record.set_text("Finalizar toma");
                            toggle.set_text("Detener y guardar");
                        }
                        status.set_text(if recording {
                            "Grabando…"
                        } else {
                            "Escucha activa."
                        });
                    }
                    Err(e) => status.set_text(&format!("No se pudo iniciar. {e}")),
                }
            }
            nwg::Event::OnTimerTick => {
                if rendering.borrow().as_ref().is_some_and(|w| w.is_finished()) {
                    let w = rendering.borrow_mut().take().unwrap();
                    status.set_text(
                        &w.join()
                            .unwrap_or_else(|_| "Exportación interrumpida.".into()),
                    );
                    export.set_enabled(true);
                    record.set_enabled(true);
                    toggle.set_enabled(true);
                }
                let session = active.borrow();
                if let Some(s) = session.as_ref() {
                    let error = s.errors.try_recv().ok();
                    if error.is_some() || s.take.as_ref().is_some_and(take::Take::ended) {
                        drop(session);
                        let end = active.borrow_mut().take().unwrap().finish();
                        enable_setup(true);
                        status.set_text(&format!("{} {end}", error.unwrap_or_default()));
                    } else {
                        let peak = f32::from_bits(s.peak.swap(0, Ordering::Relaxed));
                        let label = if peak < 0.001 {
                            "Sin señal".into()
                        } else {
                            format!("{:.0} dBFS", 20. * peak.log10())
                        };
                        let state = if s.take.is_some() {
                            let t = started.borrow().elapsed().as_secs();
                            format!("Grabando {:02}:{:02}", t / 60, t % 60)
                        } else {
                            "Escucha activa".into()
                        };
                        status.set_text(&format!(
                            "{state} · Pico de entrada: {label}{}",
                            if peak > 0.89 {
                                " · Baja la ganancia del micrófono"
                            } else {
                                ""
                            }
                        ));
                    }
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
