// Qué micrófono y qué bocina elegir: primero lo que la persona eligió antes,
// después el receptor Lark y la bocina Bluetooth, y nunca «manos libres» por su cuenta.
use std::collections::HashMap;

#[derive(Clone, Copy, PartialEq, Debug)]
pub enum Kind {
    /// Receptor Hollyland Lark.
    Lark,
    /// Bocina Bluetooth con sonido normal (perfil A2DP).
    Bluetooth,
    /// Bluetooth en modo llamada: mono, 8 o 16 kHz y mucho más retraso.
    HandsFree,
    /// Dispositivo virtual de algún programa.
    Virtual,
    Other,
}

/// `bus` es el enumerador de Windows (BTHENUM, BTHHFENUM, USB, HDAUDIO…), si se conoce.
pub fn classify(name: &str, bus: Option<&str>) -> Kind {
    let n = name.to_lowercase();
    let bus = bus.unwrap_or_default().to_ascii_uppercase();
    let has = |words: &[&str]| words.iter().any(|w| n.contains(w));
    if bus.starts_with("BTHHF") || has(&["hands-free", "hands free", "manos libres", "ag audio"]) {
        Kind::HandsFree
    } else if has(&["hollyland", "lark", "wireless microphone", "wireless mic"]) {
        Kind::Lark
    } else if bus.starts_with("BTH")
        || has(&[
            "bluetooth",
            "bose",
            "soundlink",
            "jbl",
            "soundcore",
            "wonderboom",
            "megaboom",
        ])
    {
        Kind::Bluetooth
    } else if bus == "ROOT"
        || has(&[
            "virtual",
            "noise-cancelling",
            "cable input",
            "cable output",
            "voicemeeter",
            "steam streaming",
        ])
    {
        Kind::Virtual
    } else {
        Kind::Other
    }
}

fn input_score(kind: Kind, bus: &str) -> u8 {
    match kind {
        Kind::Lark => 5,
        Kind::Other if bus.eq_ignore_ascii_case("USB") => 4,
        Kind::Other => 3,
        Kind::Virtual => 2,
        // Abrir el micrófono de una bocina Bluetooth la pasa a modo llamada.
        Kind::Bluetooth | Kind::HandsFree => 1,
    }
}

fn output_score(kind: Kind, name: &str) -> u8 {
    let n = name.to_lowercase();
    let screen = ["hdmi", "nvidia", "high definition audio device", "display"]
        .iter()
        .any(|w| n.contains(w));
    match kind {
        Kind::Bluetooth => 5,
        Kind::Other if !screen => 4,
        Kind::Other => 3,
        Kind::Virtual => 2,
        // La salida del receptor es para audífonos de monitoreo, no llega a la sala.
        Kind::Lark => 1,
        Kind::HandsFree => 0,
    }
}

/// Índice del dispositivo a preseleccionar. `buses` relaciona nombre → enumerador.
pub fn pick(
    names: &[String],
    buses: &HashMap<String, String>,
    remembered: Option<&str>,
    input: bool,
) -> Option<usize> {
    if let Some(i) = remembered.and_then(|r| names.iter().position(|n| n == r)) {
        return Some(i);
    }
    let score = |name: &String| {
        let bus = buses.get(name).map(String::as_str);
        let kind = classify(name, bus);
        if input {
            input_score(kind, bus.unwrap_or_default())
        } else {
            output_score(kind, name)
        }
    };
    // En un empate gana el primero de la lista.
    (0..names.len()).rev().max_by_key(|&i| score(&names[i]))
}

/// Nombre → enumerador de cada dispositivo activo. Si Windows no responde, queda vacío
/// y la detección usa solo los nombres.
pub fn buses() -> HashMap<String, String> {
    read_buses().unwrap_or_default()
}

fn read_buses() -> windows::core::Result<HashMap<String, String>> {
    use windows::core::GUID;
    use windows::Win32::{
        Media::Audio::{eAll, IMMDeviceEnumerator, MMDeviceEnumerator, DEVICE_STATE_ACTIVE},
        System::{
            Com::{CoCreateInstance, CoInitializeEx, CLSCTX_ALL, COINIT_APARTMENTTHREADED, STGM_READ},
            Variant::VT_LPWSTR,
        },
        UI::Shell::PropertiesSystem::{IPropertyStore, PROPERTYKEY},
    };

    const DEVICE: GUID = GUID::from_u128(0xa45c254e_df1c_4efd_8020_67d146a850e0);
    unsafe fn text(store: &IPropertyStore, pid: u32) -> Option<String> {
        let key = PROPERTYKEY { fmtid: DEVICE, pid };
        let value = store.GetValue(&key).ok()?;
        let raw = &value.as_raw().Anonymous.Anonymous;
        if raw.vt != VT_LPWSTR.0 {
            return None;
        }
        let ptr = *(&raw.Anonymous as *const _ as *const *const u16);
        let mut len = 0;
        while *ptr.add(len) != 0 {
            len += 1;
        }
        Some(String::from_utf16_lossy(std::slice::from_raw_parts(
            ptr, len,
        )))
    }

    unsafe {
        // Si el hilo ya inicializó COM, esto devuelve un aviso que se puede ignorar.
        let _ = CoInitializeEx(None, COINIT_APARTMENTTHREADED);
        let enumerator: IMMDeviceEnumerator =
            CoCreateInstance(&MMDeviceEnumerator, None, CLSCTX_ALL)?;
        let devices = enumerator.EnumAudioEndpoints(eAll, DEVICE_STATE_ACTIVE)?;
        let mut found = HashMap::new();
        for i in 0..devices.GetCount()? {
            let store = devices.Item(i)?.OpenPropertyStore(STGM_READ)?;
            // 14 = nombre visible, 24 = enumerador.
            if let (Some(name), Some(bus)) = (text(&store, 14), text(&store, 24)) {
                found.insert(name, bus);
            }
        }
        Ok(found)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn names(list: &[&str]) -> Vec<String> {
        list.iter().map(|s| s.to_string()).collect()
    }
    fn buses_of(list: &[(&str, &str)]) -> HashMap<String, String> {
        list.iter()
            .map(|(a, b)| (a.to_string(), b.to_string()))
            .collect()
    }

    #[test]
    fn prefers_the_lark_receiver_in_any_windows_language() {
        let inputs = names(&[
            "AI Noise-cancelling Input (ASUS Utility)",
            "Microphone Array (Realtek(R) Audio)",
            "Micrófono (Wireless Microphone)",
        ]);
        assert_eq!(pick(&inputs, &HashMap::new(), None, true), Some(2));
        let inputs = names(&["Microphone Array (Realtek(R) Audio)", "Microphone (Hollyland LARK A1)"]);
        assert_eq!(pick(&inputs, &HashMap::new(), None, true), Some(1));
    }

    #[test]
    fn picks_any_bluetooth_speaker_by_its_bus_and_avoids_hands_free() {
        let outputs = names(&[
            "Speakers (Realtek(R) Audio)",
            "Headset (Marca Rara Hands-Free)",
            "Speakers (Marca Rara)",
        ]);
        let buses = buses_of(&[
            ("Speakers (Realtek(R) Audio)", "HDAUDIO"),
            ("Headset (Marca Rara Hands-Free)", "BTHHFENUM"),
            ("Speakers (Marca Rara)", "BTHENUM"),
        ]);
        assert_eq!(pick(&outputs, &buses, None, false), Some(2));
        // Sin la bocina, la de la laptop antes que el modo llamada.
        assert_eq!(pick(&outputs[..2], &buses, None, false), Some(0));
    }

    #[test]
    fn never_chooses_a_bluetooth_microphone_over_a_wired_one() {
        let inputs = names(&[
            "Headset (Bose Mini SoundLink Hands-Free)",
            "Microphone Array (Realtek(R) Audio)",
        ]);
        assert_eq!(pick(&inputs, &HashMap::new(), None, true), Some(1));
    }

    #[test]
    fn the_receiver_headphone_jack_is_not_used_as_the_speaker() {
        let outputs = names(&[
            "Speakers (Wireless Microphone)",
            "1 - LG TV (AMD High Definition Audio Device)",
            "Speakers (Realtek(R) Audio)",
        ]);
        assert_eq!(pick(&outputs, &HashMap::new(), None, false), Some(2));
    }

    #[test]
    fn a_remembered_choice_wins_and_falls_back_when_it_is_gone() {
        let outputs = names(&["Speakers (Bose Mini SoundLink)", "Speakers (Realtek(R) Audio)"]);
        let none = HashMap::new();
        assert_eq!(pick(&outputs, &none, Some(&outputs[1]), false), Some(1));
        assert_eq!(pick(&outputs, &none, Some("Ya no está"), false), Some(0));
        assert_eq!(pick(&[], &none, None, false), None);
    }
}
