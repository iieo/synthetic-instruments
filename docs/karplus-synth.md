# Physical Pluck Synth

Ein erweiterter Karplus-Strong-Synthesizer. Zwei Wellenleiter-Schleifen, eine links und eine rechts,
sind gegeneinander leicht verstimmt. Jede Schleife hat einen Allpass für die gebrochene Länge, einen
einpoligen Tiefpass für die Dämpfung, einen Allpass für die Dispersion und eine tanh-Sättigung. Ein
gefilterter Rauschimpuls mit Kammfilter zupft, beim Preset `bowed` regt stattdessen ein
fortlaufendes Rauschen an. Kein Sample.

Datei: `instruments/karplus-synth.mjs`. Mitbenutzt werden `SR`, `midiToHz` und `rng` aus
`lib/audio.mjs`. Ein eigenes Demo-Skript gibt es nicht.

## Schnittstelle

```js
import { render, meta } from './instruments/karplus-synth.mjs';
// meta.range: [36, 96], meta.presets: ['crystal', 'warm', 'bowed']
const [left, right] = render({ midi: 64, velocity: 0.8, duration: 1.0, preset: 'crystal', seed: 1 });
// zwei Float64Array, 48 kHz
```

| Parameter | Bereich | Standard | Bedeutung |
| --- | --- | --- | --- |
| `midi` | 36 bis 96 (C2 bis C7) | 64 | Tonhöhe, gleichstufig mit A = 440 Hz |
| `velocity` | 0,02 bis 1 | 0,8 | Pegel, Helligkeit des Impulses, Dämpfung in der Schleife |
| `duration` | 0,05 bis 20 s | 1,0 | Haltedauer. Danach dämpft die Schleife stärker, bei `bowed` endet die Anregung |
| `preset` | `crystal`, `warm`, `bowed` | `crystal` | Klangfarbe und Anregung |
| `seed` | Zahl | 1 | Rauschen der Anregung, Phase der Bogenmodulation |

Werte außerhalb der Bereiche werden auf die Grenze gesetzt. Eine Eingabeprüfung gibt es nicht: Eine
nicht endliche Zahl oder Text bei `midi` oder `velocity` ergibt einen Puffer aus NaN. Ein unbekannter
Name bei `preset` spielt `crystal`, ein `preset`, das kein Text ist, wirft einen TypeError. `midi`
wird nicht gerundet. Gleicher Seed, gleiche Samples.

Der Puffer ist `duration` + 0,35 s (bei `bowed` 0,45 s) + 0,08 s lang.

## Schleife

Die linke Schleife klingt auf f₀ / √d, die rechte auf f₀ · √d, d ist die Verstimmung des Presets.
Die rechte hat 4 % mehr Dämpfung, 5 % weniger Dispersion und 3 % längeren Nachklang. Eine Schleife:

```
Länge      SR / f − 0,5 Samples, ganzzahliger Teil als Verzögerung, Rest über einen Allpass
           mit dem Koeffizienten (1 − Rest) / (1 + Rest)
Tiefpass   y = y + (1 − D) · (x − y)
           D = Dämpfung · (1,42 − 0,75 · v),   begrenzt auf 0,06 bis 0,78,   v = velocity^1,5
Dispersion Allpass erster Ordnung mit dem Koeffizienten des Presets
Rückführung tanh(1,05 · (Anregung + Allpass · g · s))
g          0,001^(1 / (Nachklang · f)),   begrenzt auf 0,92 bis 0,9993
s          1 während duration, danach 0,992
```

Ein harter Anschlag dämpft also weniger und klingt heller. Nach `duration` verliert die Schleife
bei jedem Umlauf 0,8 % zusätzlich.

## Anregung

Gezupft (`crystal`, `warm`): ein Rauschimpuls über max(4 ms, 1,4 Perioden) mit Sinusfenster, in den
ersten 6 Samples zusätzlich ein Klick mit 0,45 · v. Er läuft durch einen einpoligen Tiefpass bei
(360 Hz + 9,8 kHz · v) · Helligkeit (260 Hz bis 14 kHz) und durch den Kammfilter der Zupfstelle:

```
e(n) = a(n) − 0,65 · a(n − Zupfstelle · SR / f₀)
```

Die rechte Schleife bekommt 0,96 des Impulses und ein eigenes kleines Rauschen dazu.

Gestrichen (`bowed`): während `duration` ein fortlaufendes Rauschen mit 0,11, das über 140 ms
einblendet und mit 4,2 Hz zwischen 0,56 und 1 schwankt, durch denselben Tiefpass.

## Ausgang

Die beiden Schleifen werden über Kreuz gemischt (0,76 eigene, 0,24 andere Seite), mit
0,05 + 0,95 · velocity^1,55 und dem Pegel des Presets skaliert, durch einen Hochpass bei 20 Hz
geführt und mit drei frühen Reflexionen je Seite (13, 27, 41 ms links, 17, 31, 45 ms rechts, über
Kreuz, Tiefpass 3,4 kHz) ergänzt. Am Ende 1 ms Einblendung, 12 ms Ausblendung und eine weiche
Begrenzung ab 0,73 auf höchstens 0,86.

## Presets

| Preset | Dämpfung | Dispersion | Verstimmung | Nachklang | Zupfstelle | Helligkeit | Reflexionen | Pegel |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `crystal` | 0,22 | 0,42 | 6,5 Cent | 2,2 s | 0,19 | 1,0 | 0,24 | 0,72 |
| `warm` | 0,48 | 0,18 | 4,5 Cent | 1,75 s | 0,27 | 0,68 | 0,18 | 0,78 |
| `bowed` | 0,34 | 0,28 | 7,5 Cent | 2,4 s | (0,23) | 0,75 | 0,28 | 0,68 |

## Messwerte

Prüfung über jede dritte Taste, velocity 0,3 und 1, Seeds 1 und 2, `duration` 1 s:

| Preset | lautester Fall | leisester Fall bei velocity 1 | lautester Fall bei velocity 0,3 |
| --- | --- | --- | --- |
| `crystal` | −1,9 dBFS | −7,1 dBFS | −20,1 dBFS |
| `warm` | −3,7 dBFS | −7,2 dBFS | −22,7 dBFS |
| `bowed` | −7,4 dBFS | −14,3 dBFS | −22,7 dBFS |

Kein ungültiger Wert, erstes und letztes Sample exakt 0. Der Mittelwert der Ausgabe liegt bei 0,5
bis 1,8 % der Spitze. Größter Sprung von Sample zu Sample beim 0,8- bis 1,6-Fachen der Spitze (der
Rauschimpuls).

Tonhöhe (velocity 0,8, Fenster 0,3 bis 0,8 s, Summe beider Kanäle):

| Preset | C2 | C4 | C5 | E6 |
| --- | --- | --- | --- | --- |
| `crystal` | 0 Cent | −11 Cent | −3 Cent | −6 Cent |
| `warm` | −2 Cent | −9 Cent | −24 Cent | −45 Cent |
| `bowed` | +11 Cent | −3 Cent | −8 Cent | −41 Cent |

Ab etwa G#6 bei `warm` und bei C7 auch bei `crystal` ist der Ton nach 0,5 s verklungen.

Am Pufferende klingen tiefe und mittlere Töne noch: 40 bis 60 ms vor dem Ende liegt der Pegel bei
C4 und C5 nur 3 bis 13 dB unter der Spitze. Die 12-ms-Ausblendung schneidet den Ton dann ab.

Rechenzeit: eine 1-Sekunden-Note höchstens etwa 16 ms.

## Grenzen

* Die Länge der Schleife wird pauschal um 0,5 Samples gekürzt. Die Laufzeit von Tiefpass und
  Dispersions-Allpass hängt aber von Dämpfung, Dispersion und Tonhöhe ab und wird nicht
  ausgeglichen. Besonders `warm` klingt im Diskant deutlich zu tief (siehe Messwerte).
* Der Puffer ist kürzer als der Nachklang: Nach `duration` bleiben nur 0,43 s (bei `bowed` 0,53 s),
  und 0,8 % Verlust pro Umlauf reichen im Bass und in der Mitte nicht zum Ausklingen. Der Ton wird
  hörbar abgeschnitten.
* Die höchsten Töne klingen sehr kurz, weil Tief- und Allpass bei vielen Umläufen pro Sekunde
  schnell Energie kosten.
* Zwei Schleifen ohne Kopplung, kein Resonanzkörper.

## Quellen

Im Code sind keine Quellen angegeben.
