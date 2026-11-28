# Tin Whistle

`instruments/tin-whistle.mjs` ist eine irische Kernspaltflöte aus Metall. Der Ton besteht aus fünf
festen Teiltönen, deren obere mit Blasstärke und Ansatz wachsen und in der zweiten Oktave kräftiger
sind. Dazu kommen Luftrauschen in zwei Bändern, ein Anblasstoß („Chiff“), ein mitlaufender
Tiefpass, auf Wunsch ein kurzer Vorschlag („Cut“) und frühe Reflexionen. Kein Sample.

Datei: `instruments/tin-whistle.mjs`, mitbenutzt werden `SR`, `midiToHz` und `rng` aus
`lib/audio.mjs`. Eine eigene Demo gibt es nicht.

## Schnittstelle

```js
import { render, meta } from './instruments/tin-whistle.mjs';
// meta.presets: ['high-d', 'low-d', 'ornament'], meta.range: [62, 98]
render({ midi: 80, velocity: 0.8, duration: 1.5, preset: 'high-d', seed: 1 }); // Float64Array, mono, 48 kHz
```

| Parameter | Bereich | Bedeutung |
| --- | --- | --- |
| `midi` | 62 bis 98 (D4 bis D7), Standard 80 | Tonhöhe |
| `velocity` | 0,05 bis 1, Standard 0,8 | Blasstärke: Pegel, Obertöne, Luft, Chiff |
| `duration` | ab 0,05 s, ohne Obergrenze, Standard 1,5 | Haltedauer |
| `preset` | `high-d`, `low-d`, `ornament`, Standard `high-d` | Luft, Chiff, Obertöne, Helligkeit, Vibrato, Cut |
| `seed` | ganze Zahl, Standard 1 | Vibratorate, Atemschwankung, Zufallswege, Rauschen |

`midi` und `velocity` werden auf die Grenzen gesetzt, `midi` wird nicht gerundet. Eine Prüfung auf
gültige Zahlen gibt es nicht: NaN läuft durch und ergibt eine unbrauchbare Ausgabe. Ein unbekanntes
Preset wird durch `high-d` ersetzt. Der Zufallsgenerator wird aus `seed | 0` und `midi` gebildet,
ein Bruchteil im Seed wird also abgeschnitten, und das Preset geht nicht ein.

Der Puffer ist `duration` + 65 ms Ausklang + 0,14 s lang.

## Ton

Mit `vBr = velocity^1,8` und `oct2 = (midi − 73) / 10`, begrenzt auf 0 bis 1 (0 bis C♯5, 1 ab B5):

```
edge = (edgeBase + edgeSpan · vBr) · (0,45 + 0,55 · bloom) · (1 + 0,18 · Vibrato + 0,1 · w_A)

h1 = 1
h2 = (0,32 + 0,24 · oct2) · edge
h3 = (0,16 + 0,15 · oct2) · edge · (0,4 + 0,9 · velocity)
h4 = 0,08 · edge · velocity²
h5 = 0,04 · edge · velocity²
```

Im Anblasen kommt ein Anteil auf dem zweiten Teilton dazu, `0,16 · e^(−t / 22 ms) · (0,4 + 0,6 ·
velocity) · sin(2φ + 0,3)`. Die Summe läuft durch `tanh(x · (0,85 + 0,28 · velocity))` und wird mit
`0,35 + 0,65 · bloom` gewichtet. `bloom` steigt mit Smoothstep über `0,075 s · (1,15 − 0,28 ·
velocity)`. `w_A` ist ein Zufallsweg mit 1,8 Hz.

## Tonhöhe und Cut

In Cent: `−7 · e^(−t / 14 ms)` beim Ansatz, dazu das Vibrato mit 5,15 bis 5,65 Hz und der Tiefe des
Presets, das nach `min(0,2 s, 0,18 · duration)` über 0,25 s einsetzt und beim Loslassen endet, und
`2 · w_P` aus einem zweiten Zufallsweg (2,1 Hz).

Nur bei `ornament`: Die Note beginnt 200 Cent (zwei Halbtöne) höher. Bis 22 ms bleibt die Tonhöhe
dort, danach fällt sie mit Smoothstep in 16 ms auf den Zielton.

## Luft und Chiff

* Luft, zwei Bänder aus demselben Rauschen: ein schmaler Bandpass auf `1,02 f₀` (Q 4,5, Gewicht
  0,5) und ein breiter auf `2,35 f₀` (Q 1,8, Gewicht `0,2 + 0,95 · vBr`). Pegel
  `airAmt · (0,3 + 0,7 · velocity + 0,25 · oct2) · (1 + 0,15 · w_A)`. In der zweiten Oktave wird
  der Ton also luftiger.
* Chiff: Bandpass bei `1,95 f₀ + 700 Hz` (Q 2,2), Pegel `chiffAmt · e^(−t / 24 ms) · (0,4 + 0,6 ·
  velocity)`.

## Hüllkurve und Filter

Anstieg mit Smoothstep über `16 ms + 14 ms · (1 − velocity)`, nach `duration` 65 ms Kosinusflanke.
Ton, Luft und Chiff laufen gemeinsam durch die Hüllkurve.

Nacheinander: Hochpass 180 Hz und der mitlaufende Tiefpass (Q 0,65), der alle 32 Samples der Formel

```
f_c = f₀ · (lpLo + (lpHi − lpLo) · vBr · (0,45 + 0,55 · bloom) · (1 + 0,14 · Vibrato))
```

folgt, begrenzt auf 650 bis 14 500 Hz. Danach wird der Pegel mit `1 + 0,11 · Vibrato + 0,06 · w_A
+ Atem` moduliert, wobei „Atem“ ein Sinus mit 1,9 bis 2,5 Hz und 4,5 % Tiefe ist. Gesamtpegel:
`(0,04 + 0,96 · velocity^1,32) · gain · (880 Hz / f₀)^0,14`.

Frühe Reflexionen bei 8, 15, 23 und 32 ms (Gewichte 0,48, −0,36, 0,28 und −0,2) durch einen
einpoligen Tiefpass bei 3,4 kHz, Anteil 0,16. Eine weiche Begrenzung setzt über 0,82 ein und hält
unter 0,92. Die ersten 24 Samples und die letzten 10 ms werden linear ein- und ausgeblendet.

## Presets

| Preset | Luft | Chiff | `edgeBase` | `edgeSpan` | `lpLo` bis `lpHi` | Vibrato | Cut | `gain` |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `high-d` | 0,14 | 0,48 | 0,08 | 0,95 | 1,05 bis 4,4 | 8,5 Cent | nein | 0,21 |
| `low-d` | 0,19 | 0,42 | 0,07 | 0,78 | 0,98 bis 3,4 | 9,5 Cent | nein | 0,22 |
| `ornament` | 0,15 | 0,52 | 0,09 | 0,98 | 1,05 bis 4,5 | 9 Cent | ja | 0,21 |

## Grenzen

* `high-d` und `low-d` unterscheiden sich nur in Luft, Helligkeit und Vibrato. Beide spielen
  denselben Umfang D4 bis D7, `low-d` liegt also nicht eine Oktave tiefer.
* Die „überblasene Oktave“ aus dem Katalog ist kein Registerwechsel, sondern der Übergang `oct2`,
  der ab D5 die Obertöne und die Luft verstärkt.
* Der Cut ist immer zwei Halbtöne hoch und gleich lang. Andere Verzierungen (Tap, Roll) fehlen.
* Jede Note setzt neu an, gebunden wird nicht. Eingaben werden außer `midi` und `velocity` nicht
  begrenzt, ein sehr großes `duration` erzeugt einen entsprechend großen Puffer.
* Mono, kein Raum außer den vier frühen Reflexionen.
