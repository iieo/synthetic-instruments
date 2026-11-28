# Kornett

`instruments/cornet.mjs` ist ein Kornett in B, ein Blechblasinstrument mit weiterer, stärker
konischer Bohrung als die Trompete. Der Ton ist eine Teiltonreihe mit geometrisch fallenden
Gewichten, die durch eine weiche Kennlinie läuft. Zwei Formanten, ein mitlaufender Tiefpass für den
Schalltrichter, ein Anblasstoß und frühe Reflexionen formen den Klang, auf Wunsch kommt ein Dämpfer
dazu. Kein Sample.

Datei: `instruments/cornet.mjs`, mitbenutzt werden `SR`, `midiToHz` und `rng` aus
`lib/audio.mjs`. Eine eigene Demo gibt es nicht.

## Schnittstelle

```js
import { render, meta } from './instruments/cornet.mjs';
// meta.presets: ['warm', 'bright', 'mute'], meta.range: [52, 84]
render({ midi: 67, velocity: 0.8, duration: 1.5, preset: 'warm', seed: 1 }); // Float64Array, mono, 48 kHz
```

| Parameter | Bereich | Bedeutung |
| --- | --- | --- |
| `midi` | 52 bis 84 (E3 bis C6, klingend), Standard 67 | Tonhöhe |
| `velocity` | 0,05 bis 1, Standard 0,8 | Blasstärke: Pegel, Helligkeit, Antrieb der Kennlinie |
| `duration` | ab 0,05 s, ohne Obergrenze, Standard 1,5 | Haltedauer |
| `preset` | `warm`, `bright`, `mute`, Standard `warm` | Formanten, Helligkeit, Ansprache, Dämpfer, Vibrato |
| `seed` | ganze Zahl, Standard 1 | Vibratorate, Atemschwankung, Zufallswege, Rauschen |

`midi` und `velocity` werden auf die Grenzen gesetzt, `midi` wird nicht gerundet. Eine Prüfung auf
gültige Zahlen gibt es nicht: NaN läuft durch und ergibt eine unbrauchbare Ausgabe. Ein unbekanntes
Preset wird durch `warm` ersetzt. Der Zufallsgenerator wird aus `seed | 0` und `midi` gebildet, ein
Bruchteil im Seed wird also abgeschnitten, und das Preset geht nicht ein.

Der Puffer ist `duration` + 75 ms Ausklang + 0,16 s lang.

## Ton

Mit `vBr = velocity^1,75` und höchstens `min(14, ⌊0,42 · SR / f₀⌋)` Teiltönen:

```
x      = 1,05 · sin φ + Σ_{h≥2} a_h · sin(h φ)
a_2    = (0,18 + 0,82 · vBr) · (0,45 + 0,55 · bloom)
a_h+1  = a_h · (0,56 + 0,26 · velocity)
y      = tanh(0,45 · drive · x) + 0,12 · tanh(0,18 · drive · x²)
drive  = (driveBase + driveSpan · vBr) · (0,42 + 0,58 · bloom) · (1 + 0,14 · Vibrato + 0,08 · w_B + Atem)
```

Das zweite Glied der Kennlinie liefert gerade Obertöne. `bloom` steigt mit Smoothstep über
`bloomSec · (1,15 − 0,3 · velocity)`, bis dahin ist der Ton dunkler und leiser. `w_B` ist ein
langsamer Zufallsweg (1,4 Hz), „Atem“ ein Sinus mit 1,6 bis 2,1 Hz und 4,5 % Tiefe, der über 0,14 s
einsetzt.

## Tonhöhe

In Cent: `−8 · e^(−t / 15 ms)` beim Ansatz der Lippen, dazu das Vibrato mit der Rate des Presets
(±0,175 Hz) und seiner Tiefe, das nach `min(0,24 s, 0,22 · duration)` über 0,28 s einsetzt und beim
Loslassen endet, und `1,6 · w_P` aus einem zweiten Zufallsweg (1,8 Hz).

## Hüllkurve und Anblasstoß

Anstieg mit Smoothstep über `22 ms + 14 ms · (1 − velocity)`, nach `duration` 75 ms Kosinusflanke.
Das Signal wird zusätzlich mit `0,32 + 0,68 · bloom` gewichtet.

Anblasstoß: Rauschen durch einen Hochpass bei 450 Hz und einen Tiefpass bei 2,4 kHz (beide
einpolig), Pegel `0,28 · e^(−t / 22 ms) · (0,45 + 0,55 · velocity) + 0,016 · (0,5 + 0,5 · velocity)`.
Der zweite Teil ist ein leiser Atem, solange der Ton klingt.

## Filter

Nacheinander: Formant des Schalltrichters (Q 1,05), Präsenz (Q 1,35), bei `mute` eine Absenkung bei
310 Hz (Q 1,1, −13 dB), ein Hochpass (55 Hz, bei `mute` 140 Hz), der Tiefpass des Schalltrichters
(Q 0,65) und ein einpoliger Tiefpass bei 5,2 kHz. Der Schalltrichter-Tiefpass folgt alle 32 Samples
der Formel

```
f_c = f₀ · (fcLo + (fcHi − fcLo) · vBr · (0,4 + 0,6 · bloom)) · (1 + 0,14 · Vibrato + 0,06 · w_B)
```

begrenzt auf 240 bis 9500 Hz. Danach wird der Pegel mit `1 + 0,11 · Vibrato + 0,06 · w_B + Atem`
moduliert. Gesamtpegel: `(0,04 + 0,96 · velocity^0,78) · gain · (392 Hz / f₀)^0,22`.

Frühe Reflexionen bei 9, 17, 26 und 37 ms (Gewichte 0,52, −0,4, 0,32 und −0,24) durch einen
einpoligen Tiefpass bei 2,6 kHz, Anteil 0,17. Eine weiche Begrenzung setzt über 0,82 ein und hält
unter 0,92. Die ersten 32 Samples und die letzten 12 ms werden linear ein- und ausgeblendet.

## Presets

| Preset | Formant | Präsenz | `fcLo` bis `fcHi` (mal f₀) | Antrieb | `bloomSec` | Vibrato | Dämpfer | `gain` |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `warm` | 860 Hz, +3,4 dB | 1950 Hz, +2 dB | 1,05 bis 5,2 | 0,75 + 2,65 vBr | 85 ms | 11 Cent, 5,2 Hz | nein | 0,165 |
| `bright` | 980 Hz, +4 dB | 2350 Hz, +3,4 dB | 1,15 bis 6,4 | 0,85 + 3,1 vBr | 68 ms | 12 Cent, 5,4 Hz | nein | 0,155 |
| `mute` | 1680 Hz, +6,5 dB | 2950 Hz, +3,2 dB | 1,3 bis 5,8 | 0,85 + 2,8 vBr | 60 ms | 10 Cent, 5,3 Hz | ja | 0,155 |

## Grenzen

* Kein Modell von Lippen und Rohr. Naturtöne, Ventile und das Binden zwischen zwei Tönen fehlen,
  jede Note setzt neu an.
* Der Dämpfer besteht aus festen Filtern (Absenkung im Tiefen, stärkerer Formant, höherer
  Hochpass), nicht aus einem Modell eines bestimmten Dämpfers.
* Eingaben werden außer `midi` und `velocity` nicht begrenzt. Ein sehr großes `duration` erzeugt
  einen entsprechend großen Puffer.
* Mono, kein Raum außer den vier frühen Reflexionen.
