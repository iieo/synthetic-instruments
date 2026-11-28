# Baritonsaxophon

`instruments/baritone-sax.mjs` ist ein Baritonsaxophon, das tiefe Instrument der Saxophonfamilie.
Der Ton ist eine Teiltonreihe mit geometrisch fallenden Gewichten, die durch eine asymmetrische
Kennlinie für das Rohrblatt läuft. Formanten für Becher und Korpus, ein mitlaufender Tiefpass,
Luftgeräusch, auf Wunsch ein Growl und frühe Reflexionen formen den Klang. Kein Sample.

Datei: `instruments/baritone-sax.mjs`, mitbenutzt werden `SR`, `midiToHz` und `rng` aus
`lib/audio.mjs`. Eine eigene Demo gibt es nicht.

## Schnittstelle

```js
import { render, meta } from './instruments/baritone-sax.mjs';
// meta.presets: ['full', 'subtone', 'growl'], meta.range: [36, 69]
render({ midi: 52, velocity: 0.8, duration: 1.5, preset: 'full', seed: 1 }); // Float64Array, mono, 48 kHz
```

| Parameter | Bereich | Bedeutung |
| --- | --- | --- |
| `midi` | 36 bis 69 (C2 bis A4), Standard 52 | Tonhöhe |
| `velocity` | 0,05 bis 1, Standard 0,8 | Blasstärke: Pegel, Helligkeit, Antrieb der Kennlinie, Growl |
| `duration` | ab 0,05 s, ohne Obergrenze, Standard 1,5 | Haltedauer |
| `preset` | `full`, `subtone`, `growl`, Standard `full` | Formanten, Helligkeit, Luft, Growl, Vibrato |
| `seed` | ganze Zahl, Standard 1 | Vibratorate, Atemschwankung, Growlfrequenz, Zufallswege, Rauschen |

`midi` und `velocity` werden auf die Grenzen gesetzt, `midi` wird nicht gerundet. Eine Prüfung auf
gültige Zahlen gibt es nicht: NaN läuft durch und ergibt eine unbrauchbare Ausgabe. Ein unbekanntes
Preset wird durch `full` ersetzt. Der Zufallsgenerator wird aus `seed | 0` und `midi` gebildet, ein
Bruchteil im Seed wird also abgeschnitten, und das Preset geht nicht ein.

Der Puffer ist `duration` + 90 ms Ausklang + 0,17 s lang.

## Rohrblatt

Mit `vBr = velocity^1,75` und höchstens `min(16, ⌊0,42 · SR / f₀⌋)` Teiltönen:

```
x      = 1,1 · sin φ + Σ_{h≥2} a_h · sin(h φ)
a_2    = 1,08 · (0,15 + 0,85 · vBr) · (0,42 + 0,58 · bloom)
a_h+1  = a_h · (0,58 + 0,26 · velocity)
y      = tanh(0,46 · drive · x) + 0,16 · tanh(0,35 · drive · (x + 0,3)) − 0,04
drive  = (driveBase + driveSpan · vBr) · (0,42 + 0,58 · bloom)
         · (1 + 0,12 · Vibrato + 0,08 · w_B + Atem + 0,24 · g)
```

Das verschobene zweite Glied macht die Kennlinie unsymmetrisch und liefert gerade Obertöne.
`bloom` steigt mit Smoothstep über `0,105 s · (1,15 − 0,3 · velocity)`. `w_B` ist ein langsamer
Zufallsweg (1,1 Hz), „Atem“ ein Sinus mit 1,4 bis 1,85 Hz und 5 % Tiefe, der über 0,16 s einsetzt.
`g` ist das Growl-Signal (siehe unten), ohne Growl 0.

## Growl

Nur bei `growl`: ein Oszillator mit 86 bis 110 Hz, dessen Frequenz ein schneller Zufallsweg (2,5 Hz)
um 1,5 % bewegt:

```
g = (sin ψ + 0,45 · sin 2ψ + 0,2 · sin 3ψ) · 0,85 · (0,45 + 0,55 · velocity)
```

Er moduliert die Tonhöhe um `7 · g` Cent, den Antrieb der Kennlinie um `0,24 · g` und den Pegel um
`0,18 · g`. Das entspricht dem Mitsingen in das Instrument.

## Tonhöhe

In Cent: `−12 · e^(−t / 22 ms)` beim Ansatz, dazu das Vibrato mit 4,43 bis 4,78 Hz und der Tiefe des
Presets, `1,8 · w_P` aus einem zweiten Zufallsweg (1,3 Hz) und der Growl. Das Vibrato setzt nach
`min(0,28 s, 0,24 · duration)` über 0,32 s ein und endet beim Loslassen.

## Hüllkurve und Luft

Anstieg mit Smoothstep über `30 ms + 18 ms · (1 − velocity)`, nach `duration` 90 ms Kosinusflanke.
Das Signal wird zusätzlich mit `0,3 + 0,7 · bloom` gewichtet.

Luft: Rauschen durch einen Hochpass bei 750 Hz und einen Tiefpass bei 3,2 kHz (beide einpolig),
Pegel `airAmt · (0,45 + 0,55 · velocity) + 0,16 · e^(−t / 24 ms)`. Der zweite Teil ist der
Anblasstoß.

## Filter

Nacheinander: Becherformant (Q 1), Korpusformant (Q 1,25), eine Anhebung bei 1650 Hz für die Kante
des Rohrblatts (Q 1,4, +2,2 dB), Hochpass 32 Hz, der Tiefpass des Bechers (Q 0,62) und ein
einpoliger Tiefpass bei 4 kHz. Der Becher-Tiefpass folgt alle 32 Samples der Formel

```
f_c = f₀ · (fcLo + (fcHi − fcLo) · vBr · (0,38 + 0,62 · bloom)) · (1 + 0,14 · Vibrato + 0,08 · w_B)
```

begrenzt auf 165 bis 7200 Hz. Danach wird der Pegel mit `1 + 0,11 · Vibrato + 0,07 · w_B + Atem`
moduliert. Gesamtpegel: `(0,04 + 0,96 · velocity^0,78) · gain · (165 Hz / f₀)^0,2`.

Frühe Reflexionen bei 11, 21, 32 und 44 ms (Gewichte 0,5, −0,38, 0,3 und −0,22) durch einen
einpoligen Tiefpass bei 2,2 kHz, Anteil 0,17. Eine weiche Begrenzung setzt über 0,82 ein und hält
unter 0,92. Die ersten 32 Samples und die letzten 14 ms werden linear ein- und ausgeblendet.

## Presets

| Preset | Becher | Korpus | `fcLo` bis `fcHi` (mal f₀) | Antrieb | Luft | Growl | Vibrato | `gain` |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `full` | 290 Hz, +4 dB | 680 Hz, +3 dB | 1,05 bis 6,2 | 0,82 + 2,85 vBr | 0,025 | aus | 10 Cent | 0,135 |
| `subtone` | 250 Hz, +4,5 dB | 560 Hz, +1,8 dB | 0,95 bis 4,0 | 0,62 + 1,85 vBr | 0,085 | aus | 9 Cent | 0,145 |
| `growl` | 310 Hz, +3,8 dB | 760 Hz, +3,4 dB | 1,15 bis 7,0 | 0,95 + 3,1 vBr | 0,032 | 0,85 | 8 Cent | 0,125 |

## Grenzen

* Kein Modell von Rohrblatt und Kegelbohrung. Klappen, Register und das Binden zwischen zwei Tönen
  fehlen, jede Note setzt neu an.
* Der Growl ist ein fester Oszillator, kein Modell der Stimme im Rachen.
* Eingaben werden außer `midi` und `velocity` nicht begrenzt. Ein sehr großes `duration` erzeugt
  einen entsprechend großen Puffer.
* Mono, kein Raum außer den vier frühen Reflexionen.
