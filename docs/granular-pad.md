# Granular-Fläche

Eine schwebende Stereo-Klangwolke aus vielen kurzen, überlappenden Klangkörnern (Grains). Jedes
Korn ist ein kleiner Ton mit Hann-Fenster, vier Harmonischen, zufälliger Verstimmung, leichtem
Gleiten und eigener Position im Stereobild. Manche Körner liegen eine Quinte oder Oktave höher oder
tiefer. Die Summe läuft durch einen Tiefpass mit langsamem LFO. Kein Sample: Die Körner werden
synthetisch erzeugt, nicht aus einer Aufnahme geschnitten.

Datei: `instruments/granular-pad.mjs`. Mitbenutzt werden `SR`, `midiToHz` und `rng` aus
`lib/audio.mjs`. Ein eigenes Demo-Skript gibt es nicht.

## Schnittstelle

```js
import { render, meta } from './instruments/granular-pad.mjs';
// meta.range: [36, 84], meta.presets: ['cloud', 'glass', 'dark']
const [left, right] = render({ midi: 60, velocity: 0.8, duration: 3.0, preset: 'cloud', seed: 1 });
// zwei Float64Array, 48 kHz
```

| Parameter | Bereich | Standard | Bedeutung |
| --- | --- | --- | --- |
| `midi` | 36 bis 84 (C2 bis C6) | 60 | Grundton, gleichstufig mit A = 440 Hz |
| `velocity` | 0,02 bis 1 | 0,8 | Pegel, Anteil der höheren Körner, Pegel der Harmonischen, Filteröffnung |
| `duration` | 0,05 bis 20 s | 1,0 | Haltedauer, danach Release |
| `preset` | `cloud`, `glass`, `dark` | `cloud` | Klangfarbe |
| `seed` | Zahl | 1 | Lage, Länge, Tonhöhe, Verstimmung und Stereoposition jedes Korns |

Werte außerhalb der Bereiche werden auf die Grenze gesetzt. Eine Eingabeprüfung gibt es nicht: Eine
nicht endliche Zahl oder Text bei `midi` oder `velocity` ergibt einen Puffer aus NaN. Ein unbekannter
Name bei `preset` spielt `cloud`, ein `preset`, das kein Text ist, wirft einen TypeError. `midi` wird
nicht gerundet. Gleicher Seed, gleiche Samples.

Der Puffer ist `duration` + Release + 0,08 s lang.

## Körner

Die Zahl der Körner ist max(14, round((duration + 0,6 · Release) · Dichte)). Sie werden gleichmäßig
über diese Zeit verteilt, jedes um bis zu ±0,6 / Dichte Sekunden verschoben. Für jedes Korn:

```
Länge      zufällig zwischen Kornlänge min und max
Verhältnis zufällig aus der Liste des Presets; ein Verhältnis über 1,2 wird mit der
           Wahrscheinlichkeit 0,75 · (1 − v) durch 1 ersetzt,   v = velocity^1,45
Frequenz   f₀ · Verhältnis · 2^(c / 1200),   c zufällig in ±Verstimmung
Gleiten    linear über das Korn, insgesamt bis ±0,8 %
Stereo     Position 0,15 bis 0,85, Pegel cos und sin (gleiche Leistung)
Pegel      (0,55 bis 1) · 1 / √(max(4; 0,13 · Dichte)), bei Verhältnis 1,5 mal 0,62, ab 2 mal 0,48
Fenster    Hann
```

Ein harter Anschlag lässt also mehr Quint- und Oktavkörner zu. Körner über 0,42 · SR fallen weg,
Harmonische über 0,43 · SR ebenso. Jedes Korn hat neben dem Grundton drei Harmonische mit festen
Phasen:

```
a₂ = 2^(−R) · (0,35 + 0,9 · v),   a₃ = 3^(−R) · (0,2 + 1,05 · v),   a₄ = 4^(−R) · (0,1 + 1,15 · v)
R = Harmonischen-Abfall des Presets
```

## Hüllkurve und Filter

Die Summe aller Körner läuft je Kanal durch ein zweipoliges Zustandsvariablenfilter (Tiefpass,
Dämpfung k = 1,45, also kaum Resonanz):

```
f_c = (Grund · (0,55 + 0,7 · v) + Hub · v · (0,45 + 0,55 · e)) · (f₀ / 261,63 Hz)^0,38 · (1 + 0,28 · sin(2π · 0,42 Hz · t))
f_c begrenzt auf 110 Hz bis 0,41 · SR
```

e ist die Lautstärkehüllkurve. Sie steigt mit 0,42 · Attack und fällt nach `duration` mit
0,34 · Release. Der Pegel ist zusätzlich 0,05 + 0,95 · velocity^1,55. Am Ende 5 ms Einblendung,
15 ms Ausblendung und eine weiche Begrenzung ab 0,73 auf höchstens 0,86.

## Presets

| Preset | Dichte | Kornlänge | Verhältnisse | Verstimmung | Abfall R | Filter Grund, Hub | Attack, Release |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `cloud` | 34 /s | 85 bis 190 ms | 1, 1, 1, 1,5, 2, 0,5 | ±16 Cent | 1,25 | 650 Hz, 3600 Hz | 0,16 s, 0,55 s |
| `glass` | 40 /s | 65 bis 150 ms | 1, 1,5, 2, 2, 3, 1 | ±12 Cent | 0,95 | 1100 Hz, 5200 Hz | 0,12 s, 0,62 s |
| `dark` | 30 /s | 110 bis 240 ms | 0,5, 1, 1, 1, 1,5, 0,5 | ±22 Cent | 1,75 | 320 Hz, 1950 Hz | 0,2 s, 0,65 s |

Bei 34 Körnern pro Sekunde und rund 140 ms Länge klingen bei `cloud` im Mittel etwa fünf Körner
gleichzeitig.

## Messwerte

Prüfung über jede dritte Taste, velocity 0,3 und 1, Seeds 1 und 2, `duration` 1 s:

| Preset | lautester Fall | leisester Fall bei velocity 1 | lautester Fall bei velocity 0,3 |
| --- | --- | --- | --- |
| `cloud` | −1,3 dBFS | −6,8 dBFS | −17,6 dBFS |
| `glass` | −1,8 dBFS | −8,2 dBFS | −20,3 dBFS |
| `dark` | −1,3 dBFS | −5,5 dBFS | −16,2 dBFS |

Kein ungültiger Wert, erstes und letztes Sample exakt 0, Gleichanteil unter 10⁻⁴ der Spitze,
größter Sprung von Sample zu Sample höchstens das 0,45-Fache der Spitze. Am Pufferende ist das
Signal verklungen. Die Tonhöhe ist wegen der Verstimmung der Körner absichtlich unscharf.

Rechenzeit: eine 1-Sekunden-Note höchstens etwa 50 ms.

## Grenzen

* Keine Aufnahme als Quelle, die Körner sind kleine additive Töne. Klassische Granularsynthese
  aus einem Sample ist damit nicht möglich.
* Der Katalog nennt eine organische Raumbewegung. Im Code entsteht Bewegung nur aus der zufälligen
  Stereoposition der Körner und dem LFO auf der Filterfrequenz. Hall oder frühe Reflexionen gibt es
  nicht.
* Alle Körner werden vorab verteilt. Eine Note mit 20 s `duration` erzeugt bei `glass` rund 800
  Körner.

## Quellen

Im Code sind keine Quellen angegeben.
