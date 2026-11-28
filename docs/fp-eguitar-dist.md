# E-Gitarre verzerrt (FSBS)

Dieselbe Fender-E-Gitarre über einen stark übersteuerten Verstärker, für Riffs und Powerchords.

Aufgenommenes Instrument aus „FreePats Electric Guitar FSBS (dist1)“ von FreePats, CC0 1.0. Keine Synthese im Code: Der Player spielt die Samples ab und stimmt sie auf die gewünschte Note um.

Dateien:

- `instruments/fp-eguitar-dist.mjs`: das Instrument
- `instruments/sampled/maps/fp-eguitar-dist.mjs`: Zonenkarte, erzeugt von `scripts/build-samples.mjs`
- `samples/fp-eguitar-dist/`: die Samples, dazu README (Quelle, Quelldateien) und LICENSE
- `scripts/sample-defs/freepats.mjs`: welche Samples gewählt werden

## Aufruf

```js
import { render, meta } from './instruments/fp-eguitar-dist.mjs';

const y = await render({ midi: 62, velocity: 0.8, duration: 1, seed: 1 });
```

| Parameter | Bereich | Standard | Bedeutung |
|---|---|---|---|
| `midi` | 36 bis 87 (C2 bis D#6) | 60 | Note, gerundet und auf den Umfang begrenzt |
| `velocity` | 0 bis 1 | 0,8 | Lautstärke und Velocity-Stufe |
| `duration` | 0,01 bis 30 s | 1 | Haltedauer, danach klingt der Ton mit der Release-Zeit aus |
| `seed` | beliebige Zahl | 1 | ohne Wirkung, für eine einheitliche Schnittstelle |

Ergebnis: Promise auf ein `Float32Array`, Mono, 48 kHz. Release beim Loslassen: 0,15 s. Nicht endliche Zahlen werfen einen Fehler.

## Herkunft

- Bibliothek: FreePats Electric Guitar FSBS (dist1), http://freepats.zenvoid.org/ElectricGuitar/distorted-electric-guitar.html
- Urheber: FreePats
- Repository: https://github.com/freepats/electric-guitar-FSBS-dist1
- Auswahl: `EGuitarFSBS-dist1 bridge 20220911.sfz`
- Lizenz: CC0 1.0 (gemeinfrei), Namensnennung freiwillig. `build-samples.mjs` prüft die Lizenz vor jedem Download.

## Aufbereitung

10 Samples: 10 Stützpunkte (C2, E2, A#2, D3, G3, B3, E4, B4, F5, A#5) mit einer Velocity-Stufe, zusammen 2,08 MB. Zwischen den Stützpunkten stimmt der Player um.

Gleicher Aufbau wie `fp-eguitar-clean`. Der Stützpunkt, den die SFZ als A2 führt, klingt 69 Cent zu hoch und ist als A#2 eingeordnet.
