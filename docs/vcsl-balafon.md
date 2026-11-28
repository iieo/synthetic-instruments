# Balafon

Ein westafrikanisches Balafon, ein Xylophon mit Holzplatten, hier mit traditionellen Schlägeln gespielt. Der Ton ist holzig und kurz. Aufgenommen sind nur sechs Platten, die übrigen Töne werden daraus umgestimmt.

Aufgenommen, nicht synthetisiert: Die Samples stammen aus der Versilian Community Sample Library (VCSL) von Versilian Studios, Lizenz CC0-1.0. Herkunft, Lizenz und die Liste der verwendeten Dateien stehen in `samples/vcsl-balafon/README.md`.

Dateien:

- `instruments/vcsl-balafon.mjs`: das Instrument (`meta`, `render`)
- `instruments/sampled/maps/vcsl-balafon.mjs`: Zonenkarte (erzeugt)
- `samples/vcsl-balafon/`: aufbereitete Samples, 0,8 MB
- `scripts/sample-defs/vcsl.mjs`: Auswahl der Samples

## Aufnahme

VCSL hat nur sechs Platten aufgenommen (Cis, F und C über drei Oktaven), mit harten, weichen und traditionellen Schlägeln. Genommen sind die traditionellen Schlägel in Anschlagstärke 2 und 3. Weil die Stützpunkte bis zu sieben Halbtöne auseinanderliegen, werden manche Töne um mehr als eine Quarte umgestimmt und klingen dann etwas anders.

## Zonen

6 Stützpunkte von Cis4 (61) bis F6 (89), 2 Velocity-Stufen. Spielbar von Gis3 (56) bis B6 (94), Töne zwischen den Stützpunkten werden umgestimmt.

## Aufruf

```js
import { render, meta } from './instruments/vcsl-balafon.mjs';

const y = await render({ midi: 75, velocity: 0.8, seed: 1 });
```

`midi` wird auf `meta.range` begrenzt, `velocity` (0 bis 1) wählt die Velocity-Stufe und skaliert den Pegel. Jeder Ton klingt frei aus, eine Dauer gibt es nicht. Das Ergebnis ist ein Mono-Signal bei 48 kHz.
