# Konzertflügel (Steinway B)

Ein aufgenommener Steinway-Flügel Modell B, nah mikrofoniert und ohne Pedal gespielt. Zwei Anschlagstärken über den ganzen Tonumfang, beim Loslassen dämpfen die Filze die Saiten.

Aufgenommen, nicht synthetisiert: Die Samples stammen aus der Versilian Community Sample Library (VCSL) von Versilian Studios, Lizenz CC0-1.0. Herkunft, Lizenz und die Liste der verwendeten Dateien stehen in `samples/vcsl-grand-piano/README.md`.

Dateien:

- `instruments/vcsl-grand-piano.mjs`: das Instrument (`meta`, `render`)
- `instruments/sampled/maps/vcsl-grand-piano.mjs`: Zonenkarte (erzeugt)
- `samples/vcsl-grand-piano/`: aufbereitete Samples, 6,0 MB
- `scripts/sample-defs/vcsl.mjs`: Auswahl der Samples

## Aufnahme

Genommen sind die Töne ohne Pedal aus der nahen Mikrofonposition, Anschlagstärke 2 und 4 von VCSL. VCSL hat jeden zweiten Halbton aufgenommen, hier bleibt jeder vierte. Die Töne sind je nach Lage auf 0,9 bis 2,2 Sekunden gekürzt und blenden dann aus, beim Loslassen endet der Ton mit 0,35 Sekunden Ausklang.

## Zonen

21 Stützpunkte von B0 (22) bis Fis7 (102), 2 Velocity-Stufen. Spielbar von A0 (21) bis H7 (107), Töne zwischen den Stützpunkten werden umgestimmt.

## Aufruf

```js
import { render, meta } from './instruments/vcsl-grand-piano.mjs';

const y = await render({ midi: 64, velocity: 0.8, duration: 1, seed: 1 });
```

`midi` wird auf `meta.range` begrenzt, `velocity` (0 bis 1) wählt die Velocity-Stufe und skaliert den Pegel, `duration` ist die gehaltene Dauer in Sekunden. Der Ton klingt höchstens so lange wie das gekürzte Sample, danach folgt ein Ausklang von 0,35 s. Das Ergebnis ist ein Mono-Signal bei 48 kHz.
