# Baritonhorn

`instruments/baritone-horn.mjs` ist ein Baritonhorn, ein konisches Tenor-Blechblasinstrument. Der
Ton ist eine Teiltonreihe mit geometrisch fallenden Gewichten, die durch eine weiche Kennlinie
läuft. Ein mitlaufender Tiefpass für die Abstrahlung des Schalltrichters, zwei feste Formanten,
Anblasstoß und frühe Reflexionen formen den Klang. Kein Sample.

Datei: `instruments/baritone-horn.mjs`, mitbenutzt werden `SR`, `midiToHz` und `rng` aus
`lib/audio.mjs`. Eine eigene Demo gibt es nicht.

## Schnittstelle

```js
import { render, meta } from './instruments/baritone-horn.mjs';
// meta.presets: ['warm', 'mellow', 'bright'], meta.range: [40, 74]
render({ midi: 57, velocity: 0.8, duration: 1.5, preset: 'warm', seed: 1 }); // Float64Array, mono, 48 kHz
```

| Parameter | Bereich | Bedeutung |
| --- | --- | --- |
| `midi` | 40 bis 74 (E2 bis D5), Standard 57 | Tonhöhe |
| `velocity` | 0,05 bis 1, Standard 0,8 | Blasstärke: Pegel, Helligkeit, Antrieb der Kennlinie |
| `duration` | ab 0,05 s, ohne Obergrenze, Standard 1,5 | Haltedauer |
| `preset` | `warm`, `mellow`, `bright`, Standard `warm` | Formanten, Helligkeit, Ansprache, Vibrato |
| `seed` | ganze Zahl, Standard 1 | Vibratorate, Atemschwankung, Zufallswege, Rauschen |

`midi` und `velocity` werden auf die Grenzen gesetzt, `midi` wird nicht gerundet. Eine Prüfung auf
gültige Zahlen gibt es nicht: NaN läuft durch und ergibt eine unbrauchbare Ausgabe. Ein unbekanntes
Preset wird durch `warm` ersetzt. Der Zufallsgenerator wird aus `seed | 0` und `midi` gebildet, ein
Bruchteil im Seed wird also abgeschnitten, und das Preset geht nicht ein.

Der Puffer ist `duration` + 95 ms Ausklang + 0,18 s lang.

## Ton

Mit `vBr = velocity^1,75` und höchstens `min(14, ⌊0,42 · SR / f₀⌋)` Teiltönen:

```
x      = 1,15 · sin φ + Σ_{h≥2} a_h · sin(h φ)
a_2    = (0,16 + 0,84 · vBr) · (0,42 + 0,58 · bloom)
a_h+1  = a_h · (0,54 + 0,26 · velocity)
y      = tanh(0,44 · drive · x) + 0,1 · tanh(0,16 · drive · x²)
drive  = (driveBase + driveSpan · vBr) · (0,4 + 0,6 · bloom) · (1 + 0,12 · Vibrato + 0,08 · w_B + Atem)
```

`bloom` steigt mit einer Smoothstep-Kurve über `bloomSec · (1,18 − 0,32 · velocity)`. Bis dahin ist
der Ton dunkler und leiser, danach öffnet er sich. Das zweite Glied der Kennlinie liefert gerade
Obertöne. `w_B` ist ein langsamer Zufallsweg (1,1 Hz), „Atem“ ein Sinus mit 1,35 bis 1,8 Hz und 5,5 %
Tiefe, der über 0,16 s einsetzt.

## Tonhöhe

In Cent: `−10 · e^(−t / 20 ms)` beim Ansatz, dazu das Vibrato mit der Tiefe und Rate des Presets
(±0,15 Hz) und `1,8 · w_P` aus einem zweiten Zufallsweg (1,3 Hz). Das Vibrato setzt nach
`min(0,28 s, 0,24 · duration)` über 0,32 s ein und endet beim Loslassen.

## Hüllkurve und Anblasstoß

Anstieg mit Smoothstep über `32 ms + 18 ms · (1 − velocity)`, nach `duration` 95 ms Kosinusflanke.
Das Signal wird zusätzlich mit `0,28 + 0,72 · bloom` gewichtet.

Anblasstoß: Rauschen durch einen Hochpass bei 220 Hz und einen Tiefpass bei 1400 Hz (beide
einpolig), Pegel `0,24 · e^(−t / 28 ms) · (0,4 + 0,6 · velocity) + 0,012`. Der konstante Anteil ist
ein leiser Atem, solange der Ton klingt.

## Filter

Nacheinander: Formant 1 (Q 0,95), Formant 2 (Q 1,25), Hochpass 36 Hz, der Tiefpass des
Schalltrichters (Q 0,62) und ein einpoliger Tiefpass bei 3 kHz. Der Schalltrichter-Tiefpass folgt
alle 32 Samples der Formel

```
f_c = f₀ · (fcLo + (fcHi − fcLo) · vBr · (0,38 + 0,62 · bloom)) · (1 + 0,14 · Vibrato + 0,07 · w_B)
```

begrenzt auf 180 bis 6800 Hz. Der Klang wird also mit der Blasstärke und im Ansatz heller. Danach
wird der Pegel noch einmal mit `1 + 0,11 · Vibrato + 0,07 · w_B + Atem` moduliert. Gesamtpegel:
`(0,04 + 0,96 · velocity^0,74) · gain · (220 Hz / f₀)^0,2`.

Frühe Reflexionen bei 11, 21, 32 und 43 ms (Gewichte 0,5, −0,38, 0,3 und −0,22) durch einen
einpoligen Tiefpass bei 2 kHz, Anteil 0,18. Eine weiche Begrenzung setzt über 0,82 ein und hält
unter 0,92. Die ersten 32 Samples und die letzten 15 ms werden linear ein- und ausgeblendet.

## Presets

| Preset | Formant 1 | Formant 2 | `fcLo` bis `fcHi` (mal f₀) | Antrieb | `bloomSec` | Vibrato | `gain` |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `warm` | 440 Hz, +4,2 dB | 660 Hz, +2,6 dB | 1,05 bis 4,6 | 0,72 + 2,55 vBr | 115 ms | 9,5 Cent, 4,7 Hz | 0,145 |
| `mellow` | 390 Hz, +4,5 dB | 580 Hz, +2,0 dB | 0,95 bis 3,6 | 0,65 + 2,1 vBr | 140 ms | 8 Cent, 4,4 Hz | 0,155 |
| `bright` | 500 Hz, +3,8 dB | 880 Hz, +3,2 dB | 1,15 bis 5,8 | 0,85 + 2,95 vBr | 90 ms | 10,5 Cent, 4,9 Hz | 0,135 |

## Grenzen

* Kein Modell von Lippen und Rohr. Die Naturtöne, das Ventilsystem und das Binden zwischen zwei
  Tönen fehlen, jede Note setzt neu an.
* Der Katalog nennt Formanten um 350 bis 650 Hz. Bei `bright` liegt der zweite Formant bei 880 Hz.
* Eingaben werden außer `midi` und `velocity` nicht begrenzt. Ein sehr großes `duration` erzeugt
  einen entsprechend großen Puffer.
* Mono, kein Raum außer den vier frühen Reflexionen.
