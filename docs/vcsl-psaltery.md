# Psalter (gezupft)

Ein dreieckiger Streichpsalter, hier mit dem Finger gezupft statt gestrichen. Die dünnen Metallsaiten klingen hell und glockig nach.

Aufgenommen, nicht synthetisiert: Die Samples stammen aus der Versilian Community Sample Library (VCSL) von Versilian Studios, Lizenz CC0-1.0. Herkunft, Lizenz und die Liste der verwendeten Dateien stehen in `samples/vcsl-psaltery/README.md`.

Dateien:

- `instruments/vcsl-psaltery.mjs`: das Instrument (`meta`, `render`)
- `instruments/sampled/maps/vcsl-psaltery.mjs`: Zonenkarte (erzeugt)
- `samples/vcsl-psaltery/`: aufbereitete Samples, 1,7 MB
- `scripts/sample-defs/vcsl.mjs`: Auswahl der Samples

## Aufnahme

VCSL hat den Psalter gestrichen, gezupft und im Spiccato aufgenommen. Die gestrichenen Töne ließen sich nicht sauber zu einer Schleife verbinden, weil sich der Ton mit dem Bogen ständig ändert. Eingebaut sind deshalb die gezupften Töne, jeder zweite Halbton ein Stützpunkt.

## Zonen

11 Stützpunkte von B4 (70) bis Fis6 (90), eine Velocity-Stufe. Spielbar von F4 (65) bis H6 (95), Töne zwischen den Stützpunkten werden umgestimmt.

## Aufruf

```js
import { render, meta } from './instruments/vcsl-psaltery.mjs';

const y = await render({ midi: 80, velocity: 0.8, duration: 1, seed: 1 });
```

`midi` wird auf `meta.range` begrenzt, `velocity` (0 bis 1) wählt die Velocity-Stufe und skaliert den Pegel, `duration` ist die gehaltene Dauer in Sekunden. Der Ton klingt höchstens so lange wie das gekürzte Sample, danach folgt ein Ausklang von 0,6 s. Das Ergebnis ist ein Mono-Signal bei 48 kHz.
