# Sopransaxophon

`instruments/soprano-sax.mjs` ist ein gerades Sopransaxophon. Der Ton ist eine Teiltonreihe mit
geometrisch fallenden Gewichten, die durch eine asymmetrische Kennlinie für das Rohrblatt läuft.
Ein Vokalformant, ein Formant für die Kante des Rohrblatts, ein mitlaufender Tiefpass,
Luftgeräusch, Vibrato und frühe Reflexionen formen den Klang. Kein Sample.

Datei: `instruments/soprano-sax.mjs`, mitbenutzt werden `SR`, `midiToHz` und `rng` aus
`lib/audio.mjs`. Eine eigene Demo gibt es nicht.

## Schnittstelle

```js
import { render, meta } from './instruments/soprano-sax.mjs';
// meta.presets: ['singing', 'warm', 'bright'], meta.range: [56, 89]
render({ midi: 72, velocity: 0.8, duration: 1.5, preset: 'singing', seed: 1 }); // Float64Array, mono, 48 kHz
```

| Parameter | Bereich | Bedeutung |
| --- | --- | --- |
| `midi` | 56 bis 89 (A♭3 bis F6), Standard 72 | Tonhöhe |
| `velocity` | 0,05 bis 1, Standard 0,8 | Blasstärke: Pegel, Helligkeit, Antrieb der Kennlinie |
| `duration` | ab 0,05 s, ohne Obergrenze, Standard 1,5 | Haltedauer |
| `preset` | `singing`, `warm`, `bright`, Standard `singing` | Formanten, Helligkeit, Luft, Vibrato |
| `seed` | ganze Zahl, Standard 1 | Vibratorate, Atemschwankung, Zufallswege, Rauschen |

`midi` und `velocity` werden auf die Grenzen gesetzt, `midi` wird nicht gerundet. Eine Prüfung auf
gültige Zahlen gibt es nicht: NaN läuft durch und ergibt eine unbrauchbare Ausgabe. Ein unbekanntes
Preset wird durch `singing` ersetzt. Der Zufallsgenerator wird aus `seed | 0` und `midi` gebildet,
ein Bruchteil im Seed wird also abgeschnitten, und das Preset geht nicht ein.

Der Puffer ist `duration` + 75 ms Ausklang + 0,15 s lang.

## Rohrblatt

Mit `vBr = velocity^1,75` und höchstens `min(13, ⌊0,42 · SR / f₀⌋)` Teiltönen:

```
x      = 0,95 · sin φ + Σ_{h≥2} a_h · sin(h φ)
a_2    = 1,05 · (0,18 + 0,82 · vBr) · (0,45 + 0,55 · bloom)
a_h+1  = a_h · (0,58 + 0,24 · velocity)
y      = tanh(0,46 · drive · x) + 0,14 · tanh(0,35 · drive · (x + 0,25)) − 0,035
drive  = (driveBase + driveSpan · vBr) · (0,45 + 0,55 · bloom) · (1 + 0,15 · Vibrato + 0,08 · w_B + Atem)
```

Das verschobene zweite Glied macht die Kennlinie unsymmetrisch und liefert gerade Obertöne.
`bloom` steigt mit Smoothstep über `0,08 s · (1,15 − 0,28 · velocity)`. `w_B` ist ein langsamer
Zufallsweg (1,4 Hz), „Atem“ ein Sinus mit 1,7 bis 2,2 Hz und 4,5 % Tiefe, der über 0,14 s einsetzt.

## Tonhöhe

In Cent: `−10 · e^(−t / 18 ms)` beim Ansatz, dazu das Vibrato mit der Rate des Presets (±0,2 Hz)
und seiner Tiefe, das nach `min(0,22 s, 0,2 · duration)` über 0,26 s einsetzt und beim Loslassen
endet, und `1,6 · w_P` aus einem zweiten Zufallsweg (1,7 Hz). Das Vibrato bewegt außerdem Antrieb,
Tiefpass und Pegel mit.

## Hüllkurve und Luft

Anstieg mit Smoothstep über `20 ms + 15 ms · (1 − velocity)`, nach `duration` 75 ms Kosinusflanke.
Das Signal wird zusätzlich mit `0,34 + 0,66 · bloom` gewichtet.

Luft: Rauschen durch einen Hochpass bei 1,2 kHz und einen Tiefpass bei 4,2 kHz (beide einpolig),
Pegel `airAmt · (0,5 + 0,5 · velocity) + 0,14 · e^(−t / 18 ms)`. Der zweite Teil ist der
Anblasstoß.

## Filter

Nacheinander: Vokalformant (Q 1,35), Kantenformant (Q 1,5), Hochpass 110 Hz, der Tiefpass des
Bechers (Q 0,62) und ein einpoliger Tiefpass bei 5,6 kHz. Der Becher-Tiefpass folgt alle 32 Samples
der Formel

```
f_c = f₀ · (fcLo + (fcHi − fcLo) · vBr · (0,42 + 0,58 · bloom)) · (1 + 0,16 · Vibrato + 0,07 · w_B)
```

begrenzt auf 320 bis 9800 Hz. Danach wird der Pegel mit `1 + 0,13 · Vibrato + 0,06 · w_B + Atem`
moduliert. Gesamtpegel: `(0,04 + 0,96 · velocity^0,75) · gain · (523 Hz / f₀)^0,25`.

Frühe Reflexionen bei 9, 16, 25 und 35 ms (Gewichte 0,5, −0,38, 0,3 und −0,22) durch einen
einpoligen Tiefpass bei 2,9 kHz, Anteil 0,16. Eine weiche Begrenzung setzt über 0,82 ein und hält
unter 0,92. Die ersten 28 Samples und die letzten 12 ms werden linear ein- und ausgeblendet.

## Presets

| Preset | Vokalformant | Kante | `fcLo` bis `fcHi` (mal f₀) | Antrieb | Luft | Vibrato | `gain` |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `singing` | 1280 Hz, +4,5 dB | 2550 Hz, +2,4 dB | 1,05 bis 5,5 | 0,78 + 2,65 vBr | 0,022 | 14 Cent, 5,5 Hz | 0,145 |
| `warm` | 1080 Hz, +3,6 dB | 2100 Hz, +1,2 dB | 0,95 bis 4,2 | 0,68 + 2,15 vBr | 0,028 | 12 Cent, 5,1 Hz | 0,155 |
| `bright` | 1450 Hz, +5 dB | 2950 Hz, +3,6 dB | 1,15 bis 6,6 | 0,88 + 3,0 vBr | 0,020 | 15 Cent, 5,7 Hz | 0,135 |

## Grenzen

* Kein Modell von Rohrblatt und Kegelbohrung. Klappen, Register und das Binden zwischen zwei Tönen
  fehlen, jede Note setzt neu an.
* Das „bewegliche Vibrato“ aus dem Katalog ist ein Sinus mit fester Rate und Tiefe je Preset. Es
  lässt sich von außen nicht steuern.
* Eingaben werden außer `midi` und `velocity` nicht begrenzt. Ein sehr großes `duration` erzeugt
  einen entsprechend großen Puffer.
* Mono, kein Raum außer den vier frühen Reflexionen.
