# Irische Holzflöte

`instruments/irish-flute.mjs` ist eine konische Querflöte aus Holz, wie sie in der irischen Musik
gespielt wird. Der Ton besteht aus sechs festen Teiltönen, deren obere mit Blasstärke und Ansatz
wachsen und im tiefen Register kräftiger sind. Dazu kommen Atemrauschen in zwei Bändern, ein
Anblasstoß („Chiff“), ein Holzformant, ein mitlaufender Tiefpass und frühe Reflexionen. Kein Sample.

Datei: `instruments/irish-flute.mjs`, mitbenutzt werden `SR`, `midiToHz` und `rng` aus
`lib/audio.mjs`. Eine eigene Demo gibt es nicht.

## Schnittstelle

```js
import { render, meta } from './instruments/irish-flute.mjs';
// meta.presets: ['wood', 'breathy', 'hard'], meta.range: [58, 91]
render({ midi: 74, velocity: 0.8, duration: 1.5, preset: 'wood', seed: 1 }); // Float64Array, mono, 48 kHz
```

| Parameter | Bereich | Bedeutung |
| --- | --- | --- |
| `midi` | 58 bis 91 (B♭3 bis G6), Standard 74 | Tonhöhe |
| `velocity` | 0,05 bis 1, Standard 0,8 | Blasstärke: Pegel, Obertöne, Atem, Chiff |
| `duration` | ab 0,05 s, ohne Obergrenze, Standard 1,5 | Haltedauer |
| `preset` | `wood`, `breathy`, `hard`, Standard `wood` | Holzformant, Atem, Chiff, Obertöne, Vibrato |
| `seed` | ganze Zahl, Standard 1 | Vibratorate, Atemschwankung, Zufallswege, Rauschen |

`midi` und `velocity` werden auf die Grenzen gesetzt, `midi` wird nicht gerundet. Eine Prüfung auf
gültige Zahlen gibt es nicht: NaN läuft durch und ergibt eine unbrauchbare Ausgabe. Ein unbekanntes
Preset wird durch `wood` ersetzt. Der Zufallsgenerator wird aus `seed | 0` und `midi` gebildet, ein
Bruchteil im Seed wird also abgeschnitten, und das Preset geht nicht ein.

Der Puffer ist `duration` + 75 ms Ausklang + 0,15 s lang.

## Ton

Mit `vBr = velocity^1,8` und `low = (72 − midi) / 14`, begrenzt auf 0 bis 1 (1 bis A♯3, 0 ab C5):

```
edge = (0,12 + edgeSpan · vBr) · (0,45 + 0,55 · bloom) · (1 + 0,16 · Vibrato + 0,09 · w_A)

h1 = 1
h2 = (h2Base + 0,24 · low) · edge                          Phase +0,1 rad
h3 = (h3Base + 0,16 · low) · edge · (0,45 + 0,85 · velocity)
h4 = (0,1 + 0,07 · low) · edge · velocity²
h5 = 0,055 · edge · velocity²
h6 = 0,03 · edge · velocity²
```

Im Anblasen kommt ein Anteil auf dem zweiten Teilton dazu, `0,18 · e^(−t / 24 ms) · (0,4 + 0,6 ·
velocity) · sin(2φ + 0,4)`. Die Summe läuft durch `tanh(x · (0,82 + 0,35 · velocity))` und wird mit
`0,32 + 0,68 · bloom` gewichtet. `bloom` steigt mit Smoothstep über `0,095 s · (1,15 − 0,28 ·
velocity)`. `w_A` ist ein Zufallsweg mit 1,5 Hz.

## Tonhöhe

In Cent: `−11 · e^(−t / 18 ms)` beim Ansatz, dazu das Vibrato mit 4,88 bis 5,33 Hz und der Tiefe
des Presets, das nach `min(0,22 s, 0,2 · duration)` über 0,28 s einsetzt und beim Loslassen endet,
und `2 · w_P` aus einem zweiten Zufallsweg (1,9 Hz).

## Atem und Chiff

* Atem, zwei Bänder aus demselben Rauschen: ein schmaler Bandpass auf `1,05 f₀` (Q 3,4, Gewicht
  0,55) und ein breiter auf `2,1 f₀ + 650 Hz` (Q 1,5, Gewicht `0,2 + 0,9 · vBr`). Pegel
  `airAmt · (0,35 + 0,65 · velocity) · (1 + 0,18 · w_A)`. Das schmale Band liegt am Grundton und
  gibt dem Rauschen eine Tonhöhe.
* Chiff: Bandpass bei `1,7 f₀ + 500 Hz` (Q 2), Pegel `chiffAmt · e^(−t / 26 ms) · (0,4 + 0,6 ·
  velocity)`.

## Hüllkurve und Filter

Anstieg mit Smoothstep über `22 ms + 16 ms · (1 − velocity)`, nach `duration` 75 ms Kosinusflanke.
Ton, Atem und Chiff laufen gemeinsam durch die Hüllkurve.

Nacheinander: Hochpass 120 Hz, Holzformant (Q 1,1), der mitlaufende Tiefpass (Q 0,62) und ein
einpoliger Tiefpass bei 5,6 kHz. Der mitlaufende Tiefpass folgt alle 32 Samples der Formel

```
f_c = f₀ · (lpLo + (lpHi − lpLo) · vBr · (0,45 + 0,55 · bloom) · (1 + 0,14 · Vibrato + 0,06 · w_A))
```

begrenzt auf 480 bis 12 500 Hz. Danach wird der Pegel mit `1 + 0,13 · Vibrato + 0,07 · w_A + Atem`
moduliert, wobei „Atem“ ein Sinus mit 1,7 bis 2,2 Hz und 5 % Tiefe ist. Gesamtpegel:
`(0,04 + 0,96 · velocity^1,3) · gain · (587 Hz / f₀)^0,18`.

Frühe Reflexionen bei 8, 15, 24 und 34 ms (Gewichte 0,5, −0,38, 0,3 und −0,22) durch einen
einpoligen Tiefpass bei 2,8 kHz, Anteil 0,17. Eine weiche Begrenzung setzt über 0,82 ein und hält
unter 0,92. Die ersten 28 Samples und die letzten 12 ms werden linear ein- und ausgeblendet.

## Presets

| Preset | Holzformant | Atem | Chiff | `h2Base` | `h3Base` | `edgeSpan` | `lpLo` bis `lpHi` | Vibrato | `gain` |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `wood` | 780 Hz, +3,4 dB | 0,16 | 0,55 | 0,55 | 0,28 | 0,95 | 1,05 bis 4,4 | 10,5 Cent | 0,165 |
| `breathy` | 700 Hz, +3,0 dB | 0,28 | 0,65 | 0,44 | 0,22 | 0,78 | 1,0 bis 3,8 | 11,5 Cent | 0,17 |
| `hard` | 920 Hz, +4,0 dB | 0,19 | 0,72 | 0,68 | 0,40 | 1,15 | 1,15 bis 5,4 | 12 Cent | 0,155 |

## Grenzen

* Kein Modell von Luftstrahl und Bohrung. Überblasen, Grifflöcher und Verzierungen (Cut, Tap, Roll)
  fehlen, das Register ergibt sich nur aus `midi`.
* Jede Note setzt neu an, gebunden wird nicht.
* Eingaben werden außer `midi` und `velocity` nicht begrenzt. Ein sehr großes `duration` erzeugt
  einen entsprechend großen Puffer.
* Mono, kein Raum außer den vier frühen Reflexionen.
