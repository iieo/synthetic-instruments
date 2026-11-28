# Nyckelharpa

`instruments/nyckelharpa.mjs` ist eine schwedische Schlüsselfidel. Die gestrichene Melodiesaite
ist eine additiv gerechnete Teiltonreihe mit Bogenmodulation und Vibrato. Resonanzsaiten sind als
schmale Bandpässe nachgebildet, die vom Signal am Steg angeregt werden. Ein Korpus aus festen
Anhebungen und frühe Reflexionen schließen ab. Kein Sample.

Datei: `instruments/nyckelharpa.mjs`, mitbenutzt werden `SR`, `midiToHz` und `rng` aus
`lib/audio.mjs`. Eine eigene Demo gibt es nicht.

## Schnittstelle

```js
import { render, meta } from './instruments/nyckelharpa.mjs';
// meta.presets: ['arco', 'drone', 'soft'], meta.range: [48, 88]
render({ midi: 68, velocity: 0.8, duration: 1.5, preset: 'arco', seed: 1 }); // Float64Array, mono, 48 kHz
```

| Parameter | Bereich | Bedeutung |
| --- | --- | --- |
| `midi` | 48 bis 88 (C3 bis E6), Standard 68 | Tonhöhe |
| `velocity` | 0,02 bis 1, Standard 0,8 | Bogendruck: Pegel, Helligkeit, Kolophoniumgeräusch |
| `duration` | 0,05 bis 15 s, Standard 1,5 | Dauer des Bogenstrichs |
| `preset` | `arco`, `drone`, `soft`, Standard `arco` | Helligkeit, Resonanzsaiten, Bordun, Vibrato, Anstieg |
| `seed` | Zahl, Standard 1 | Strichstelle, Vibrato, Bogenmodulation, Stimmung der Resonanzsaiten, Rauschen |

Werte außerhalb der Bereiche werden auf die Grenze gesetzt, `midi` wird nicht gerundet. Ein nicht
endlicher Wert wird durch den Standard ersetzt, ein unbekanntes Preset durch `arco`. Es gibt keine
Fehlermeldung. Der Zufallsgenerator wird aus `seed`, `midi` und Preset gebildet, gleiche Parameter
ergeben dieselben Samples.

Der Puffer ist `duration` + 0,18 s Ausklang + 0,32 s lang, damit die Resonanzsaiten nachklingen
können.

## Melodiesaite

Bis zu 15 Teiltöne unter 0,43 · SR:

```
w_k = (0,45 + 0,55 · |sin(k π β)|) / k^(1,12 − 0,42 · velocity)
```

β ist die Strichstelle, 0,11 bis 0,135 der Saitenlänge vom Steg. Ein stärkerer Bogendruck macht den
Ton heller.

Der Bogen moduliert den Pegel mit `1 + 0,09 · sin(2π f_b t) + 0,07 · Vibrato`, f_b = 1,6 bis 2,3 Hz.
Die Teiltöne ab dem zweiten werden zusätzlich mit `0,75 + 0,25 · Bogenmodulation` gewichtet, sie
schwanken also stärker als der Grundton. Die Tonhöhe trägt ein Vibrato mit 5,2 bis 6,0 Hz und der
Tiefe des Presets, das ab 70 ms über 0,22 s einsetzt, dazu `14 · Drift` Cent aus einem geglätteten
Zufallsweg (Glättung 0,9993).

Hüllkurve: `0,28 · min(1, t / 10 ms) + 0,72 · (0,5 − 0,5 cos(π t / atk))`, nach `duration` 0,18 s
Kosinusflanke.

## Bordun

Nur bei `drone`: ein Ton eine Oktave unter der gespielten Note mit den Teiltönen 1, 0,52, 0,28 und
0,15, Pegel 0,24. Er läuft durch dieselbe Hüllkurve und Bogenmodulation wie die Melodie.

## Geräusche

* Kolophonium: Rauschen durch einen Bandpass bei `2800 + 800 · velocity` Hz (Q 0,9), Pegel
  `(0,045 + 0,055 · velocity + 0,08 · e^(−t / 25 ms)) · Hüllkurve`.
* Tangentenklick: in den ersten 9 ms Rauschen durch einen Bandpass bei 1,4 kHz, mit sin² gefenstert,
  Pegel `0,14 · (0,4 + 0,6 · velocity)`.

## Resonanzsaiten

Sechs Bandpässe, angeregt vom Signal am Steg (Melodie, Bordun und Geräusche):

| Frequenz | Q | Gewicht |
| --- | --- | --- |
| 1,0012 f₀ | 180 | 0,34 |
| 2,0018 f₀ | 210 | 0,28 |
| 1,4985 f₀ | 160 | 0,22 |
| 1,3340 f₀ | 150 | 0,16 |
| 3,0025 f₀ | 190 | 0,14 |
| 0,5004 f₀ | 140 | 0,18 |

Jede Frequenz wird um bis zu ±0,1 % gestreut. Ein Bandpass unter 110 Hz oder über 0,4 · SR fällt
weg, die Unteroktave also bei Noten bis A3. Die Summe kommt mit `sympGain · 8,5` zum Stegsignal. Die
schmalen Filter klingen nach dem Absetzen des Bogens kurz nach.

## Korpus

Nacheinander: Hochpass 95 Hz, Luftmode A0 bei 265 Hz (+3,2 dB), Plattenmoden bei 455 Hz (+2,8 dB)
und 565 Hz (+3,4 dB), Steghügel bei 2350 Hz (+2,6 dB + 2,4 dB · velocity) und ein Tiefpass bei

```
f_c = (1450 Hz + 5200 Hz · velocity^1,65) · bowBright · (0,85 + 0,3 · (midi − 48) / 40)
```

begrenzt auf 1000 bis 11 000 Hz. Pegel `(0,024 + 0,976 · velocity^1,48) · out`.

Zum Schluss vier frühe Reflexionen (8,2, 15,8, 25,2 und 36 ms, Gewichte 0,45, −0,35, 0,27 und
−0,19) durch einen Tiefpass bei 2800 Hz mit dem Anteil 0,17, eine Hann-Blende über die letzten
25 ms und eine weiche Begrenzung über 0,78 auf höchstens 0,91. Das erste Sample ist 0.

## Presets

| Preset | `bowBright` | Resonanzsaiten | Bordun | Vibrato | Anstieg | `out` |
| --- | --- | --- | --- | --- | --- | --- |
| `arco` | 1,05 | 0,34 | aus | 11 Cent | 42 ms | 0,13 |
| `drone` | 1,00 | 0,30 | 0,24 | 9 Cent | 48 ms | 0,12 |
| `soft` | 0,74 | 0,44 | aus | 8,5 Cent | 62 ms | 0,15 |

## Grenzen

* Der Katalog nennt zwölf Resonanzsaiten. Das Modell hat sechs Bandpässe, und sie sind nicht fest
  gestimmt, sondern folgen der gespielten Note (Einklang, Quinte, Quarte, Oktave, Duodezime,
  Unteroktave). Ein Ton, der zu keiner Resonanzsaite passt, klingt deshalb genauso nach wie einer,
  der passt.
* Der Bordun liegt eine Oktave unter der jeweiligen Note und wandert mit, eine feste Bordunsaite
  gibt es nicht.
* Die Saite ist keine Reibungssimulation. Die Helmholtz-Bewegung ist durch eine feste Teiltonreihe
  ersetzt, Bogenwechsel und Kratzen fehlen.
* Mono, kein Raum außer den vier frühen Reflexionen.
