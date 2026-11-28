# Marimbula

Ein großes Bass-Lamellophon: breite Federstahlzungen auf einer Holzkiste, mit dem Daumen gezupft. Im
Modell ist die Zunge eine Summe von sechs abklingenden Sinusmoden, leicht gesättigt, mit einem kurzen
Klopfgeräusch und festen Resonanzen der Kiste. Kein Sample. Ausgabe in Stereo.

Datei: `instruments/marimbula.mjs`, nur `lib/audio.mjs` wird mitbenutzt. Eine Demo unter `demos/`
gibt es nicht.

## Schnittstelle

```js
import { render, meta } from './instruments/marimbula.mjs';
// meta.presets: ['thumb', 'slap', 'warm'], meta.range: [28, 60]
const [left, right] = render({ midi: 44, velocity: 0.8, preset: 'thumb', seed: 1 });
```

| Parameter | Bereich | Bedeutung |
| --- | --- | --- |
| `midi` | 28 bis 60 (E1 bis C4), Standard 44 | Tonhöhe. Wird nicht gerundet |
| `velocity` | 0,02 bis 1, Standard 0,8 | Zupfstärke: Pegel, Obertöne, Sättigung |
| `duration` | 0,08 bis 20 s, Standard 1,6 | Verlängert nur den Puffer, siehe unten |
| `preset` | `thumb`, `slap`, `warm`, Standard `thumb` | Spielweise |
| `seed` | Zahl, Standard 1 (abgerundet) | Aufspaltung des Grundtons, Lage der Obertöne, Rauschen |

Werte außerhalb der Bereiche werden auf die Grenze gesetzt, nicht endliche Werte durch den Standard
ersetzt, ein unbekanntes Preset fällt still auf `thumb` zurück. Gleiche Parameter ergeben dieselben
Samples.

Der Puffer ist duration plus 1,25 s · (110 Hz / f₀)^0,3 lang (0,65 bis 1,9 s). Die Zunge klingt frei
ab, eine Dämpfung am Ende der Haltedauer gibt es nicht. Am Pufferende wird linear über 40 ms
ausgeblendet.

## Zunge

Die Zeitkonstante des Grundtons ist τ = 0,95 s · (110 Hz / f₀)^0,35, begrenzt auf 0,45 bis 1,45 s
(Abfall auf 1/e). Mit v = velocity und dem Helligkeitsfaktor H des Presets:

| Mode | Verhältnis | Pegel | Zeitkonstante | Panorama |
| --- | --- | --- | --- | --- |
| 1a | 1 − d | 0,66 | τ | −0,08 |
| 1b | 1 + d | 0,64 | 0,94 τ | +0,10 |
| 2 | 2,001 | (0,04 + 0,72 v^1,9) · H | 0,78 τ | +0,14 |
| 3 | 3,004 ± 0,01 | (0,02 + 0,58 v^2,1) · H | 0,62 τ | −0,18 |
| 4 | 4,84 ± 0,03 | (0,01 + 0,44 v^2,2) · H | 0,44 τ | +0,20 |
| 5 | 6,28 ± 0,05 | (0,005 + 0,32 v^2,3) · H | 0,30 τ | −0,22 |

d liegt je Seed zwischen 0,0012 und 0,0017. Der Grundton ist also in zwei Moden gespalten, die
langsam gegeneinander schweben. Moden über 0,42 · fs entfallen. H ist 1 bei `thumb`, 1,45 bei `slap`
und 0,68 bei `warm`.

Beim Zupfen liegt die Tonhöhe um (1,2 % + 1,5 % bei `slap`) · v zu hoch und fällt mit der
Zeitkonstante 36 ms zurück. Die Summe wird mit tanh(x · a) / a gesättigt, a = 1 + 1,4 · v^1,6
(bei `slap` mal 1,4). Einschwingen als Kosinus über (2,6 ms − 1,5 ms · v), bei `warm` (4,5 ms −
1,5 ms · v), mindestens 10 Samples.

## Klopfen und Kiste

In den ersten 420 Samples (8,75 ms) läuft Rauschen durch einen Bandpass bei 92 Hz (Q 2,4), Pegel
0,75 + 0,45 · v. Das steht im Code für den Stoß der Luft in der Kiste. In den ersten 160 Samples kommt
ein Klopfen dazu: Bandpass bei 1850 Hz + 1400 Hz · v und Anteil 0,85 bei `slap`, sonst
950 Hz + 900 Hz · v und Anteil 0,28, jeweils mal 0,3 + 0,7 · v.

Die Kiste sind vier Glockenfilter, links und rechts leicht verschieden:

| Resonanz | links | rechts | Q | Anhebung |
| --- | --- | --- | --- | --- |
| 1 | 82 Hz | 86 Hz | 2,2 | +3,2 / +3,0 dB, bei `warm` +4,2 / +4,0 dB |
| 2 | 162 Hz | 170 Hz | 2,5 | +2,8 / +2,6 dB |
| 3 | 310 Hz | 325 Hz | 2,8 | +2,4 / +2,3 dB |
| 4 | 640 Hz | 670 Hz | 2,8 | +2,0 / +1,9 dB, bei `slap` +3,5 / +3,3 dB |

## Ausgang

Tiefpass bei 280 Hz (`warm` 220 Hz) + 2900 Hz · v^1,75 · H + 1,1 · f₀ (220 bis 6800 Hz, rechts 4 %
höher), Hochpass bei 30 Hz, Pegel 0,04 + 0,96 · v^1,55. Frühe Reflexionen links bei 9, 19 und 31 ms,
rechts bei 11, 22 und 35 ms (Anteil 0,14). Faktor 0,68, weicher Begrenzer ab 0,84 bis höchstens 0,91.

## Messwerte

Jede dritte Taste und die oberste, velocity 0,3 und 1, Seeds 1 und 2, Standarddauer. Rechenzeit für
`duration` 1 s bei velocity 1 auf dem Entwicklungsrechner.

| Preset | lautester Fall | leisester Fall bei velocity 1 | größter Sprung / Spitze | Länge | Rechenzeit |
| --- | --- | --- | --- | --- | --- |
| `thumb` | −4,2 dBFS | −8,2 dBFS | 0,19 | 2,56 bis 3,28 s | höchstens 39 ms |
| `slap` | −5,5 dBFS | −9,0 dBFS | 0,26 | 2,56 bis 3,28 s | höchstens 31 ms |
| `warm` | −3,9 dBFS | −8,1 dBFS | 0,14 | 2,56 bis 3,28 s | höchstens 30 ms |

Kein ungültiger Wert, erstes und letztes Sample sind 0, der Gleichanteil liegt unter 3 · 10⁻⁶.

## Grenzen

* Der Katalog beschreibt die Luft im Kasten als mitschwingenden Helmholtz-Resonator. Im Code sind es
  feste Glockenfilter bei 82 bis 86 Hz und ein kurzer Rauschstoß bei 92 Hz. Eine Kopplung von Zunge
  und Luft gibt es nicht, und die Resonanz liegt für jeden Ton gleich.
* `duration` hält und dämpft nichts. Jeder Ton klingt frei aus und wird am Pufferende ausgeblendet.
* Die Zunge ist eine feste Modenreihe, kein Modell eines eingespannten Stabs.

## Quellen

Der Code nennt keine Quellen.
