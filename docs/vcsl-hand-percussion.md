# Handpercussion 2

Ein zweites Set aufgenommener Handpercussion: Cajón, Darbuka, Rahmentrommel, Schlitztrommel, Agogo, Guiro, Vibraslap, Schellen, Mark Trees, Ocean Drum, Ratsche und Peitsche.

Aufgenommen, nicht synthetisiert: Die Samples stammen aus der Versilian Community Sample Library (VCSL) von Versilian Studios, Lizenz CC0-1.0. Herkunft, Lizenz und die Liste der verwendeten Dateien stehen in `samples/vcsl-hand-percussion/README.md`.

Dateien:

- `instruments/vcsl-hand-percussion.mjs`: das Instrument (`meta`, `render`)
- `instruments/sampled/maps/vcsl-hand-percussion.mjs`: Zonenkarte (erzeugt)
- `samples/vcsl-hand-percussion/`: aufbereitete Samples, 3,0 MB
- `scripts/sample-defs/vcsl.mjs`: Auswahl der Samples

## Aufnahme

Aus den Ordnern „Cajon“, „Darbuka“, „Frame Drum“, „Slit Drum“, „Agogo Bells“, „Guiro“, „Vibraslap“ (ältere Aufnahme), „Sleigh Bells“, „Mark Trees“ (ältere Aufnahme), „Ocean Drum“, „Ratchet“ und „Slapstick“. Welcher Cajón-Schlag der Bass und welcher der Slap ist und welche Darbuka-Aufnahme Doum und Tek ist, steht nicht in den Dateinamen: Das wurde am Anteil tiefer Frequenzen bestimmt. Die Ocean Drum und die Mark Trees sind auf 2,5 Sekunden gekürzt.

## Pads

| Pad | Name | Velocity-Stufen | Round Robins |
|---|---|---|---|
| `cajonBass` | Cajón Bass | 2 | 2 |
| `cajonSlap` | Cajón Slap | 2 | 2 |
| `darbukaDoum` | Darbuka Doum | 2 | 2 |
| `darbukaTek` | Darbuka Tek | 2 | 2 |
| `frameDrum` | Rahmentrommel | 2 | 2 |
| `frameDrumMuted` | Rahmentrommel gedämpft | 2 | 1 |
| `slitDrumHigh` | Schlitztrommel hoch | 2 | 1 |
| `slitDrumLow` | Schlitztrommel tief | 2 | 1 |
| `agogoHigh` | Agogo hoch | 2 | 1 |
| `agogoLow` | Agogo tief | 2 | 1 |
| `guiro` | Guiro | 1 | 2 |
| `guiroLong` | Guiro lang | 1 | 1 |
| `vibraslap` | Vibraslap | 1 | 2 |
| `sleighBells` | Schellen | 1 | 2 |
| `markTrees` | Mark Trees | 1 | 1 |
| `oceanDrum` | Ocean Drum | 1 | 1 |
| `ratchet` | Ratsche | 1 | 1 |
| `slapstick` | Peitsche | 2 | 2 |

## Aufruf

```js
import { render, meta } from './instruments/vcsl-hand-percussion.mjs';

const y = await render({ voice: 'cajonBass', velocity: 0.8, seed: 1 });
```

`voice` ist einer der Pads aus `meta.voices`, `velocity` (0 bis 1) wählt die Velocity-Stufe und skaliert den Pegel, `seed` wählt den Round Robin. Das Ergebnis ist ein Mono-Signal bei 48 kHz.
