# FM-Piano 2

Eine zweite DX7-E-Piano-Variante aus Hexter mit einer Velocity-Stufe und längerem Ausklang beim Loslassen.

Aufgenommenes Instrument aus „FreePats FM Synthesized Piano #2“ von Roberto (FreePats), CC0 1.0. Keine Synthese im Code: Der Player spielt die Samples ab und stimmt sie auf die gewünschte Note um.

Dateien:

- `instruments/fp-fm-piano2.mjs`: das Instrument
- `instruments/sampled/maps/fp-fm-piano2.mjs`: Zonenkarte, erzeugt von `scripts/build-samples.mjs`
- `samples/fp-fm-piano2/`: die Samples, dazu README (Quelle, Quelldateien) und LICENSE
- `scripts/sample-defs/freepats.mjs`: welche Samples gewählt werden

## Aufruf

```js
import { render, meta } from './instruments/fp-fm-piano2.mjs';

const y = await render({ midi: 65, velocity: 0.8, duration: 1, seed: 1 });
```

| Parameter | Bereich | Standard | Bedeutung |
|---|---|---|---|
| `midi` | 28 bis 101 (E1 bis F7) | 60 | Note, gerundet und auf den Umfang begrenzt |
| `velocity` | 0 bis 1 | 0,8 | Lautstärke und Velocity-Stufe |
| `duration` | 0,01 bis 30 s | 1 | Haltedauer, danach klingt der Ton mit der Release-Zeit aus |
| `seed` | beliebige Zahl | 1 | ohne Wirkung, für eine einheitliche Schnittstelle |

Ergebnis: Promise auf ein `Float32Array`, Mono, 48 kHz. Release beim Loslassen: 0,5 s. Nicht endliche Zahlen werfen einen Fehler.

## Herkunft

- Bibliothek: FreePats FM Synthesized Piano #2, http://freepats.zenvoid.org/ElectricPiano/synthesized-piano.html
- Urheber: Roberto (FreePats)
- Repository: https://github.com/freepats/fm-piano2
- Auswahl: `FM-Piano2 20161112.sfz`
- Lizenz: CC0 1.0 (gemeinfrei), Namensnennung freiwillig. `build-samples.mjs` prüft die Lizenz vor jedem Download.

## Aufbereitung

12 Samples: 12 Stützpunkte (F#1, C2, F#2, C3, F#3, C4, F#4, C5, F#5, C6, F#6, C7) mit einer Velocity-Stufe, zusammen 2,22 MB. Zwischen den Stützpunkten stimmt der Player um.
