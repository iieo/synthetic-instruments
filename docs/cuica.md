# Cuíca

Eine brasilianische Reibtrommel. Ein Stab in der Fellmitte wird mit einem feuchten Tuch gerieben, der
Druck des Fingers auf das Fell ändert die Tonhöhe. Im Modell treibt eine Haftgleit-Schwingung drei
Formantfilter an, dazu kommen Tuchrauschen und ein Gleiten der Tonhöhe. Kein Sample.

Datei: `instruments/cuica.mjs`, nur `lib/audio.mjs` wird mitbenutzt. Eine Demo unter `demos/` gibt
es nicht.

## Schnittstelle

```js
import { render, meta } from './instruments/cuica.mjs';
// meta.presets: ['whoop', 'short', 'laugh'], meta.range: [55, 84]
render({ midi: 70, velocity: 0.8, duration: 0.8, preset: 'laugh', seed: 1 }); // Float64Array, mono, 48 kHz
```

| Parameter | Bereich | Bedeutung |
| --- | --- | --- |
| `midi` | 55 bis 84 (G3 bis C6), Standard 70 | Zieltonhöhe. Wird nicht gerundet |
| `velocity` | 0,02 bis 1, Standard 0,8 | Lautstärke und Schärfe der Reibung |
| `duration` | 0,15 bis 4 s, Standard 0,8 | Länge, je Preset weiter begrenzt (siehe unten) |
| `preset` | `whoop`, `short`, `laugh`, Standard `whoop` | Ruf |
| `seed` | Zahl, Standard 1 | Verstimmung, Gleitweg, Vibrato, Rauschen |

Werte außerhalb der Bereiche werden auf die Grenze gesetzt, nicht endliche Werte durch den Standard
ersetzt, ein unbekanntes Preset fällt still auf `whoop` zurück. Gleiche Parameter ergeben dieselben
Samples.

Die Länge des Rufs ist bei `whoop` duration begrenzt auf 0,35 bis 1,15 s, bei `short` höchstens
0,34 s, bei `laugh` 0,58 bis 0,95 s. Der Puffer ist 60 ms länger.

## Ein Reibstrich

Die Tonhöhe in Halbtönen über dem Ziel, mit u = Anteil am Strich von 0 bis 1:

```
Halbtöne = G · e^(−5,2 u) + Abfall + Vibrato + Drift
Abfall   = −1,4 · ((u − 0,78) / 0,22)²   ab u = 0,78
Vibrato  = sin(2π f_v t) · (0,28 + 0,32 u),   f_v = 6,2 bis 8,6 Hz, im ersten Drittel eingeblendet
```

G ist der Gleitweg des Rufs, der Ton gleitet also von unten in das Ziel und fällt am Ende leicht ab.
Dazu ein langsames Zufallswandern. f₀ wird je Seed um höchstens ±1,5 Cent verstimmt.

Die Anregung ist eine Mischung aus Sinus (0,58), einer Haftgleit-Welle tanh(Sägezahn · a) / tanh(a)
mit a = 1,4 + 3,4 · velocity^1,3, der 2. und 3. Harmonischen (0,45 und 0,28) und Rauschen. Der Anteil
von Haftgleit-Welle und Harmonischen ist 0,16 + 0,84 · velocity^1,25. Das Tuchrauschen läuft durch
einen Bandpass bei 2400 Hz + 2200 Hz · velocity, das Greifen des Stabs am Anfang durch einen Bandpass
bei 1,6 · f₀ (450 bis 2400 Hz), abklingend mit 16 ms.

Drei Bandpässe stehen für Fell und Kessel:

| Formant | Frequenz | Q | Pegel |
| --- | --- | --- | --- |
| 1 | 1,08 · f₀ (260 bis 1450 Hz) | 3,6 | 1,15 |
| 2 | 2,15 · f₀ + 240 Hz (720 bis 2900 Hz) | 4,4 | 0,62 + 0,55 · velocity |
| 3 | 3,4 · f₀ + 480 Hz (1450 bis 4800 Hz) | 4,8 | 0,22 + 0,58 · velocity^1,3 |

Ausgegeben werden 82 % Formanten und 18 % Anregung. Die Hüllkurve steigt über min(28 ms, 16 % der
Strichlänge), fällt ab 72 % des Strichs als Viertelkosinus und schwankt im Vibratotakt um ±12 %.

## Rufe

| Preset | Aufbau | Gleitweg G |
| --- | --- | --- |
| `whoop` | ein Strich | −3,6 bis −4,4 Halbtöne |
| `short` | ein kurzer Strich, Pegel 1,08 | −2,2 bis −2,8 Halbtöne |
| `laugh` | Strich 1: 34 % der Länge, 4 Halbtöne unter dem Ziel, velocity · 0,82, Pegel 0,86; Pause 7 %; Strich 2: 56 % der Länge auf dem Ziel, Pegel 1,05 | −1,8 und −4,5 Halbtöne |

## Ausgang

Tiefpass bei 850 Hz + 6800 Hz · velocity^1,45 + 0,9 · f₀ (850 bis 12 500 Hz), Hochpass bei 110 Hz,
Pegel 0,04 + 0,96 · velocity^1,25 mal 0,16. Frühe Reflexionen bei 7,3, 14,9, 23,3 und 33,1 ms
(Tiefpass 4,8 kHz, Anteil 0,16). Weicher Begrenzer ab 0,78 bis höchstens 0,9, Einblenden über 16
Samples, Ausblenden über 25 ms.

## Messwerte

Jede dritte Taste und die oberste, velocity 0,3 und 1, Seeds 1 und 2, Standarddauer. Rechenzeit bei
velocity 1 und `duration` 1 s auf dem Entwicklungsrechner.

| Preset | lautester Fall | leisester Fall bei velocity 1 | größter Sprung / Spitze | Länge | Rechenzeit |
| --- | --- | --- | --- | --- | --- |
| `whoop` | −9,4 dBFS | −14,9 dBFS | 0,20 | 0,86 s | höchstens 19 ms |
| `short` | −8,7 dBFS | −14,1 dBFS | 0,21 | 0,40 s | höchstens 4 ms |
| `laugh` | −9,1 dBFS | −14,5 dBFS | 0,22 | 0,86 s | höchstens 11 ms |

Kein ungültiger Wert, erstes und letztes Sample sind 0, der Gleichanteil liegt unter 10⁻⁶. Die Cuíca
ist deutlich leiser als die meisten anderen Instrumente der Sammlung.

## Grenzen

* Kein Modell von Fell und Stab. Die Haftgleit-Welle ist eine feste Kurvenform, die Formanten wandern
  mit der Zieltonhöhe und nicht mit dem Fingerdruck.
* Der Gleitweg ist je Ruf fest, den Fingerdruck kann man nicht führen.
* Bei `whoop` wirkt duration nur zwischen 0,35 und 1,15 s.

## Quellen

Der Code nennt keine Quellen.
