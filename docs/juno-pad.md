# Analog Chorus Pad

Eine breite Analogfläche der Achtziger, im Stil des Roland Juno. Ein Sägezahn, ein Puls mit
Pulsbreitenmodulation, ein Sub-Oszillator eine Oktave tiefer und ein leicht verstimmter zweiter
Sägezahn laufen durch ein resonantes Tiefpassfilter mit Hüllkurve und LFO, danach durch einen
Stereo-Chorus mit zwei Abgriffen. Kein Sample.

Datei: `instruments/juno-pad.mjs`. Mitbenutzt werden `SR`, `midiToHz` und `rng` aus
`lib/audio.mjs`. Ein eigenes Demo-Skript gibt es nicht.

## Schnittstelle

```js
import { render, meta } from './instruments/juno-pad.mjs';
// meta.range: [36, 84], meta.presets: ['warm', 'strings', 'shimmer']
const [left, right] = render({ midi: 60, velocity: 0.8, duration: 2.0, preset: 'warm', seed: 1 });
// zwei Float64Array, 48 kHz
```

| Parameter | Bereich | Standard | Bedeutung |
| --- | --- | --- | --- |
| `midi` | 36 bis 84 (C2 bis C6) | 60 | Tonhöhe, gleichstufig mit A = 440 Hz |
| `velocity` | 0,02 bis 1 | 0,8 | Pegel, Grundfrequenz und Hüllkurvenhub des Filters, Resonanz |
| `duration` | 0,05 bis 20 s | 1,0 | Haltedauer, danach Release |
| `preset` | `warm`, `strings`, `shimmer` | `warm` | Klangfarbe |
| `seed` | Zahl | 1 | Startphasen von Oszillatoren, LFOs und Chorus, Tonhöhendrift |

Werte außerhalb der Bereiche werden auf die Grenze gesetzt. Eine Eingabeprüfung gibt es nicht: Eine
nicht endliche Zahl oder Text bei `midi` oder `velocity` ergibt einen Puffer aus NaN. Ein unbekannter
Name bei `preset` spielt `warm`, ein `preset`, das kein Text ist, wirft einen TypeError. `midi` wird
nicht gerundet. Gleicher Seed, gleiche Samples.

Der Puffer ist `duration` + Release + 0,08 s lang.

## Oszillatoren

Alle Wellenformen sind mit PolyBLEP gegen Spiegelungen geglättet.

```
Sägezahn         auf f
Puls             auf 1,0018 · f, Pulsbreite 0,5 + PWM-Tiefe · sin(2π · PWM-Tempo · t), begrenzt auf 0,1 bis 0,9
Sub (Rechteck)   auf f / 2
zweiter Sägezahn auf 0,9965 · f, bei shimmer auf 2,004 · f (eine Oktave höher), Pegel 0,2 bzw. 0,24
f = f₀ · (1 + 0,0022 · Drift)
```

Die Drift ist Rauschen durch einen Tiefpass bei 0,9 Hz und verschiebt die Tonhöhe um höchstens
0,22 %.

## Filter

Ein zweipoliges Zustandsvariablenfilter (12 dB pro Oktave, Tiefpass), danach tanh(1,15 · y), ein
einpoliger Tiefpass bei 5,2 kHz und ein Hochpass gegen Gleichanteil bei 16 Hz.

```
f_c = (Grund · (0,42 + 1,2 · v) + Hub · (0,12 + 1,55 · v) · e_F) · (f₀ / 261,63 Hz)^0,45 · (1 + LFO-Tiefe · sin(2π · LFO-Tempo · t))
v   = velocity^1,4,   f_c begrenzt auf 70 Hz bis 0,4 · SR
Dämpfung k = 2 − 1,65 · Resonanz · (0,85 + 0,2 · v)   (Resonanzterm begrenzt auf 0,05 bis 0,85)
```

Die Filterhüllkurve e_F steigt mit der Zeitkonstante 0,45 · F-Attack bis 1 und fällt dann mit
F-Decay auf F-Sustain. Die Lautstärke steigt mit 0,45 · Attack. Nach `duration` fällt die Lautstärke
mit 0,35 · Release, die Filterhüllkurve etwas langsamer. Der Pegel ist zusätzlich
0,05 + 0,95 · velocity^1,55.

## Chorus

Eine Verzögerungsleitung mit zwei Abgriffen: 6,5 ms ± Tiefe · sin(Tempo 1) und 9,5 ms ± Tiefe ·
cos(Tempo 2), jeder durch einen Tiefpass bei 4,4 kHz. Links liegt der erste Abgriff mit 0,72 und
der zweite mit 0,28, rechts umgekehrt. Das trockene Signal sinkt um 0,45 · Mix. Am Ende 4 ms
Einblendung, 12 ms Ausblendung und eine weiche Begrenzung ab 0,73 auf höchstens 0,86.

## Presets

| Preset | Säge / Puls / Sub | PWM | Filter Grund, Hub, Resonanz | Attack, Release | F-Attack, Decay, Sustain | LFO Filter | Chorus Tempo, Tiefe, Mix |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `warm` | 0,42 / 0,46 / 0,28 | 0,85 Hz, 0,32 | 420 Hz, 1650 Hz, 0,28 | 0,14 s, 0,42 s | 0,22 s, 0,85 s, 0,55 | 0,65 Hz, ±18 % | 0,52 und 0,83 Hz, 2,8 ms, 0,48 |
| `strings` | 0,55 / 0,42 / 0,14 | 1,35 Hz, 0,36 | 620 Hz, 2600 Hz, 0,22 | 0,18 s, 0,48 s | 0,28 s, 0,9 s, 0,68 | 0,95 Hz, ±16 % | 0,72 und 1,18 Hz, 3,4 ms, 0,55 |
| `shimmer` | 0,48 / 0,50 / 0,22 | 1,85 Hz, 0,40 | 780 Hz, 3600 Hz, 0,42 | 0,12 s, 0,55 s | 0,2 s, 0,75 s, 0,62 | 1,45 Hz, ±24 % | 0,95 und 1,52 Hz, 3,8 ms, 0,60 |

## Messwerte

Prüfung über jede dritte Taste, velocity 0,3 und 1, Seeds 1 und 2, `duration` 1 s:

| Preset | lautester Fall | leisester Fall bei velocity 1 | lautester Fall bei velocity 0,3 |
| --- | --- | --- | --- |
| `warm` | −2,5 dBFS | −5,9 dBFS | −17,0 dBFS |
| `strings` | −2,2 dBFS | −6,1 dBFS | −16,4 dBFS |
| `shimmer` | −1,9 dBFS | −5,5 dBFS | −16,0 dBFS |

Kein ungültiger Wert, erstes und letztes Sample exakt 0, Gleichanteil höchstens 3·10⁻³ der Spitze,
größter Sprung von Sample zu Sample höchstens das 0,47-Fache der Spitze. 40 bis 60 ms vor dem
Pufferende liegt der Pegel 25 bis 35 dB unter der Spitze, dann blendet der Puffer in 12 ms aus.

Rechenzeit: eine 1-Sekunden-Note höchstens etwa 45 ms.

## Grenzen

* Eine Stimme pro Aufruf. Die Fläche entsteht erst, wenn der Aufrufer mehrere Töne mischt.
* Das Release ist am Pufferende noch nicht ganz verklungen und wird mit einer kurzen Blende
  beendet (siehe Messwerte).
* Der Chorus ist eine digitale Verzögerung mit linearer Interpolation und Tiefpass, das Rauschen
  und die Kompandierung einer Eimerkette fehlen.
* Der Katalog nennt einen „Pulsbreiten-Sägezahn“. Im Code sind Sägezahn und Puls zwei getrennte
  Oszillatoren.

## Quellen

Im Code sind keine Quellen angegeben.
