# Kleinpercussion

Aufgenommene Handpercussion: Tamburin, Shaker, Cowbell, Claves, Woodblock, Klatschen, Triangel, Conga und Bongos.

Aufgenommen, nicht synthetisiert: Die Samples stammen aus der Versilian Community Sample Library (VCSL) von Versilian Studios, Lizenz CC0-1.0. Herkunft, Lizenz und die Liste der verwendeten Dateien stehen in `samples/vcsl-percussion/README.md`.

Dateien:

- `instruments/vcsl-percussion.mjs`: das Instrument (`meta`, `render`)
- `instruments/sampled/maps/vcsl-percussion.mjs`: Zonenkarte (erzeugt)
- `samples/vcsl-percussion/`: aufbereitete Samples, 2,0 MB
- `scripts/sample-defs/vcsl.mjs`: Auswahl der Samples

## Aufnahme

Aus den Ordnern „Tambourine 1“, „Shaker, Small“, „Cowbells“, „Claves“, „Woodblock“, „Claps“, „Triangles“, „Conga“ und „Bongos“. Die tiefe Conga ist die Tumba aus dem Conga-Ordner. Jeder Klang ist auf eine Höchstlänge begrenzt, von 0,5 Sekunden bei Shaker und gedämpfter Triangel bis 2,5 Sekunden bei der offenen Triangel.

## Pads

| Pad | Name | Velocity-Stufen | Round Robins |
|---|---|---|---|
| `tambourine` | Tamburin | 2 | 1 |
| `tambourineShake` | Tamburin geschüttelt | 1 | 2 |
| `shaker` | Shaker | 1 | 2 |
| `cowbell` | Cowbell | 2 | 1 |
| `claves` | Claves | 2 | 1 |
| `woodblock` | Woodblock | 2 | 2 |
| `clap` | Klatschen | 1 | 3 |
| `triangle` | Triangel | 2 | 1 |
| `triangleMute` | Triangel gedämpft | 2 | 1 |
| `conga` | Conga | 2 | 1 |
| `congaLow` | Conga tief (Tumba) | 2 | 1 |
| `bongoHigh` | Bongo hoch | 2 | 1 |
| `bongoLow` | Bongo tief | 2 | 1 |

## Aufruf

```js
import { render, meta } from './instruments/vcsl-percussion.mjs';

const y = await render({ voice: 'tambourine', velocity: 0.8, seed: 1 });
```

`voice` ist einer der Pads aus `meta.voices`, `velocity` (0 bis 1) wählt die Velocity-Stufe und skaliert den Pegel, `seed` wählt den Round Robin. Das Ergebnis ist ein Mono-Signal bei 48 kHz.
