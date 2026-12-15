# Prueba con el equipo real (unos 20 minutos)

Hazla antes de la fiesta, en la sala y con la laptop, los micrófonos Lark A1 y la bocina Bluetooth que se van a usar. Si un paso no da el resultado indicado, anota el mensaje que aparece en pantalla.

## Preparar

- [ ] Transmisores, bocina y laptop cargados. La laptop, conectada a la corriente.
- [ ] Bocina emparejada: Windows → **Configuración → Bluetooth** → conectada.
- [ ] Receptor Lark en un puerto USB y un transmisor encendido (luz fija: están enlazados).
- [ ] Zoom, Teams y la cámara cerrados.

## A. Anuncios desde la consola (Chrome o Edge)

1. [ ] Abre la consola → **Micrófono y anuncios** → **Preparar audio** y permite el micrófono.
      Debe salir elegido el receptor (**Wireless Microphone** o **Lark**) y tu bocina, **sin** la palabra «Hands-Free».
2. [ ] **Probar bocina**: suenan dos notas en la bocina.
3. [ ] Habla: se mueve **Señal de entrada**. Si dice «Baja la ganancia del receptor», bájala.
4. [ ] Empieza al volumen mínimo. Coloca el micrófono cerca de la boca y dirige la bocina hacia los asistentes, lejos del micrófono.
5. [ ] Habla desde tu posición real y aumenta el volumen lentamente. Si empieza a realimentar, suelta el botón o pulsa **Escape**, baja el volumen y reajusta la colocación.
6. [ ] Apaga la bocina: aparece **Reconectando**. Enciéndela: vuelve sola en unos segundos, con el micrófono cerrado.
7. [ ] Saca el receptor USB y vuelve a meterlo (prueba también en **otro** puerto): se reconecta solo.
8. [ ] Pulsa **Desconectar audio** antes de pasar a la parte B.

## B. Cantar con Saturnalia Voz

1. [ ] Abre `Saturnalia-Voz.exe`. Si Windows avisa que no lo conoce: **Más información → Ejecutar de todas formas**.
2. [ ] Salen elegidos el receptor y la bocina. El volumen empieza en 10 %.
3. [ ] **Probar bocina**: dos notas.
4. [ ] **Iniciar escucha** y habla: se mueve la barra **Nivel** y te oyes en la bocina. Sube a 25 % o 50 %.
5. [ ] Canta algo: decide si el retraso del Bluetooth se aguanta. Si no, usa bocina o audífonos **por cable**; la aplicación no puede quitar ese retraso.
6. [ ] Apaga la bocina: avisa que se desconectó. Enciéndela: dice **Reconectado** y sigue.
7. [ ] Saca y vuelve a meter el receptor: lo mismo.
8. [ ] **Grabar toma**, habla 10 segundos, **Finalizar toma**. En **Música → Saturnalia Voz** hay dos WAV y se oyen.
9. [ ] Cierra y abre la aplicación: recuerda micrófono y bocina.

## C. Aguante

- [ ] Deja la escucha activa 30 minutos con la bocina donde estará en la fiesta. No debe haber cortes ni crecer el retraso.
- [ ] Camina por la sala con el micrófono: anota hasta dónde llega sin cortarse.

## Si algo falla

| Lo que pasa | Qué hacer |
| --- | --- |
| «Windows no deja usar el micrófono» | Configuración → Privacidad y seguridad → Micrófono → permitir aplicaciones de escritorio. |
| La bocina suena como teléfono | Está en modo llamada: elige la salida sin «Hands-Free» y no uses el micrófono de la bocina. |
| No suena nada | Sube el volumen de la bocina y el de Windows; pulsa **Probar bocina**. |
| Pitido | Baja el volumen, aleja el micrófono, apunta la bocina hacia el público. |
| Cortes | Acerca la laptop a la bocina (menos de 5 m, sin paredes) y aleja el router. |

El monitor nativo aplica un paso alto de 70 Hz antes del limitador para atenuar retumbes; la grabación original conserva los graves. El filtro se inspira en el uso de una etapa de paso alto en [WebRTC Audio Processing](https://webrtc.googlesource.com/src.git/+/bb96cbad593ae84c8bea85d8295d57756e5087e0/modules/audio_processing/high_pass_filter.cc). El control de la realimentación acústica depende también de la distancia, dirección y ganancia. [Guía de colocación de Shure](https://www.shure.com/en-GB/insights/how-to-control-feedback-in-a-sound-system).
