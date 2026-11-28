# Đàn tranh

Eine vietnamesische Wölbbrettzither mit Stahlsaiten über beweglichen Stegen, pentatonisch gestimmt. Aufgenommen sind gezupfte Einzeltöne im Mezzoforte.

Aufgenommen, nicht synthetisiert: Die Samples stammen aus der Versilian Community Sample Library (VCSL) von Versilian Studios, Lizenz CC0-1.0. Herkunft, Lizenz und die Liste der verwendeten Dateien stehen in `samples/vcsl-dan-tranh/README.md`.

Dateien:

- `instruments/vcsl-dan-tranh.mjs`: das Instrument (`meta`, `render`)
- `instruments/sampled/maps/vcsl-dan-tranh.mjs`: Zonenkarte (erzeugt)
- `samples/vcsl-dan-tranh/`: aufbereitete Samples, 2,3 MB
- `scripts/sample-defs/vcsl.mjs`: Auswahl der Samples

## Aufnahme

Genommen sind die normal gezupften Einzeltöne im Mezzoforte. Die Đàn tranh ist pentatonisch auf H, Cis, Dis, Fis und Gis gestimmt, jeder dieser Töne ist ein Stützpunkt, die übrigen Halbtöne werden daraus umgestimmt. Im Fortissimo zieht der Ton beim Anzupfen hörbar nach oben, deshalb ist die leisere Stufe gewählt. Tremolo, Vibrato, Glissandi und Effekte von VCSL sind nicht eingebaut.

## Zonen

16 Stützpunkte von H2 (47) bis H5 (83), eine Velocity-Stufe. Spielbar von Fis2 (42) bis E6 (88), Töne zwischen den Stützpunkten werden umgestimmt.

## Aufruf

```js
import { render, meta } from './instruments/vcsl-dan-tranh.mjs';

const y = await render({ midi: 65, velocity: 0.8, seed: 1 });
```

`midi` wird auf `meta.range` begrenzt, `velocity` (0 bis 1) wählt die Velocity-Stufe und skaliert den Pegel. Jeder Ton klingt frei aus, eine Dauer gibt es nicht. Das Ergebnis ist ein Mono-Signal bei 48 kHz.
