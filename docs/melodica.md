# Melodica

`instruments/melodica.mjs` ist eine Melodica, ein Blasklavier mit durchschlagenden Metallzungen.
Der Ton ist eine additiv gerechnete Teiltonreihe einer Zunge, deren obere Teiltöne mit dem
Atemdruck aufblühen. Dazu kommen Anblasgeräusch, Atem und zwei Formanten der Zungenkammer. Kein
Sample.

Datei: `instruments/melodica.mjs`, mitbenutzt werden `SR`, `midiToHz` und `rng` aus
`lib/audio.mjs`. Eine eigene Demo gibt es nicht.

## Schnittstelle

```js
import { render, meta } from './instruments/melodica.mjs';
// meta.presets: ['soprano', 'alto', 'warm'], meta.range: [53, 89]
render({ midi: 67, velocity: 0.8, duration: 1.5, preset: 'soprano', seed: 1 }); // Float64Array, mono, 48 kHz
```

| Parameter | Bereich | Bedeutung |
| --- | --- | --- |
| `midi` | 53 bis 89 (F3 bis F6), Standard 67 | Tonhöhe |
| `velocity` | 0,02 bis 1, Standard 0,8 | Atemdruck: Pegel, Helligkeit, Formanten, Anblasgeräusch |
| `duration` | 0,05 bis 15 s, Standard 1,5 | Haltedauer |
| `preset` | `soprano`, `alto`, `warm`, Standard `soprano` | Formanten, Helligkeit, Anblasgeräusch, Vibrato |
| `seed` | Zahl, Standard 1 | Lage der Formanten, Vibrato, Atemdrift, Rauschen |

Werte außerhalb der Bereiche werden auf die Grenze gesetzt, `midi` wird nicht gerundet. Ein nicht
endlicher Wert wird durch den Standard ersetzt, ein unbekanntes Preset durch `soprano`. Es gibt
keine Fehlermeldung. Der Zufallsgenerator wird aus `seed`, `midi` und Preset gebildet, gleiche
Parameter ergeben dieselben Samples.

Der Puffer ist `duration` + 85 ms Ausklang + 40 ms lang.

## Zunge

Bis zu 14 Teiltöne unter 0,43 · SR mit dem Grundgewicht

```
w_k = g / k^(1,15 − 0,45 · velocity),   g = 1,12 für ungerade k, 0,84 für gerade k
```

Die oberen Teiltöne werden zusätzlich mit `b^(0,22 · (k − 1))` gewichtet, wobei
`b = 0,45 + 0,55 · bloom · (1 + 0,14 · Vibrato)`. Im Anstieg wächst `bloom` von 0,35 quadratisch auf
1, beim Loslassen fällt es auf `0,4 + 0,6 · Hüllkurve`. Der Ton wird also beim Einsetzen heller und
beim Ausklingen wieder dunkler. Die Summe läuft durch `tanh(x · (0,85 + 0,55 · velocity))` und wird
im Pegel um 8 % mit dem Vibrato und um 5 % mit der Drift moduliert.

## Tonhöhe

In Cent: `−5,5 · e^(−t / 22 ms)` für den kurzen Unterschwung beim Ansetzen, dazu das Vibrato mit 5,0
bis 5,8 Hz und der Tiefe des Presets, das ab 80 ms über 0,22 s einsetzt, und `16 · Drift` aus einem
geglätteten Zufallsweg (Glättung 0,9992).

## Hüllkurve und Atem

* Anstieg in `0,048 − 0,022 · velocity` s: `0,25 · min(1, t / 8 ms) + 0,75 · (0,5 − 0,5 cos(π t / T))`.
  Nach `duration` 85 ms Kosinusflanke.
* Anblasgeräusch: Rauschen durch einen Bandpass bei `2600 + 800 · (midi − 53) / 36` Hz (Q 1,1),
  Pegel `chiff · e^(−t / 18 ms) · (0,4 + 0,7 · velocity)`.
* Atem: Rauschen durch einen Bandpass bei 3,4 kHz (Q 0,85), Pegel
  `0,024 · Hüllkurve · (0,5 + 0,5 · velocity)`.

## Kammer und Filter

Nacheinander: Hochpass 140 Hz (Q 0,72), Formant 1 bei `f1` ±5 % (Q 2,4, +4,5 dB + 1,5 dB ·
velocity), Formant 2 bei `f2` ±5 % (Q 2,6, +3,2 dB + 1,8 dB · velocity) und ein Tiefpass bei

```
f_c = (1250 Hz + 4400 Hz · velocity^1,65) · lpScale · (0,85 + 0,35 · (midi − 53) / 36)
```

begrenzt auf 900 bis 9500 Hz. Pegel `(0,022 + 0,978 · velocity^1,52) · out`.

Zum Schluss vier frühe Reflexionen (7,8, 14,8, 23,5 und 32 ms, Gewichte 0,44, −0,34, 0,25 und
−0,18) durch einen Tiefpass bei 3 kHz mit dem Anteil 0,14, eine Hann-Blende über die letzten 15 ms
und eine weiche Begrenzung über 0,78 auf höchstens 0,91. Das erste Sample ist 0.

## Presets

| Preset | `f1` | `f2` | `lpScale` | Anblasgeräusch | Vibrato | `out` |
| --- | --- | --- | --- | --- | --- | --- |
| `soprano` | 1180 Hz | 2550 Hz | 1,12 | 0,14 | 6,5 Cent | 0,15 |
| `alto` | 920 Hz | 2050 Hz | 0,92 | 0,12 | 7,5 Cent | 0,16 |
| `warm` | 780 Hz | 1750 Hz | 0,72 | 0,08 | 6,0 Cent | 0,18 |

## Grenzen

* `alto` ändert nur Formanten und Helligkeit, nicht den Umfang. Alle drei Presets spielen F3 bis F6,
  eine echte Alt-Melodica liegt tiefer.
* Eine Taste ist ein Ton. Mehrere gedrückte Tasten teilen sich keinen gemeinsamen Atemdruck, jede
  Note hat ihre eigene Drift.
* Mono, kein Raum außer den vier frühen Reflexionen.
