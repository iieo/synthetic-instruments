# Modular Synth Percussion

Sechs elektronische Schläge, wie sie ein modularer Synthesizer liefert: ein FM-Sweep, ein Ping aus
Oszillator und resonantem Filter, ein metallischer FM-Klang, ein kurzer Klick, ein Rauschschnalzer
mit gleitendem Bandpass und eine FM-Glocke. Jeder Schlag wird direkt aus Oszillatoren, Rauschen und
Filtern gerechnet. Kein Sample.

Datei: `instruments/zap-perc.mjs`. Mitbenutzt werden `SR` und `rng` aus `lib/audio.mjs`. Ein eigenes
Demo-Skript gibt es nicht.

## Schnittstelle

```js
import { render, meta } from './instruments/zap-perc.mjs';
// meta.voices: ['zap', 'blip', 'metalHit', 'click', 'noiseSnap', 'fmBell']
const [left, right] = render({ voice: 'zap', velocity: 0.9, seed: 1 }); // zwei Float64Array, 48 kHz
```

| Parameter | Bereich | Standard | Bedeutung |
| --- | --- | --- | --- |
| `voice` | siehe Schläge | `zap` | Schlag |
| `velocity` | 0,02 bis 1 | 0,8 | Pegel, Modulationsindex, Höhe der Sweeps, Rauschanteil |
| `seed` | Zahl | 1 | Rauschen und Frequenzstreuung |

Werte außerhalb der Bereiche werden begrenzt. Ein unbekannter Schlag spielt `zap`. Eine nicht
endliche Zahl oder Text bei `velocity` ergibt einen Puffer aus NaN. Keine Tonhöhe, keine
Haltedauer, die Länge ist je Schlag fest. Gleicher Seed, gleiche Samples.

Im Folgenden ist v = velocity^1,45, t die Zeit in Sekunden.

## Schläge

**`zap`** (0,36 s): FM-Sweep. Der Träger fällt von 75 Hz + 2,4 kHz · (0,65 + 0,55 · v) mit der
Zeitkonstante 24 ms auf 75 Hz, der Modulator läuft auf dem 2,35-Fachen. Index
(0,4 + 3,4 · v) · e^(−t / 75 ms), Hüllkurve e^(−t / 95 ms), dann tanh(x · (1,05 + 0,9 · v)).

**`blip`** (0,28 s): Ein Sinus fällt von 520 Hz + 1150 Hz · (0,55 + 0,7 · v) mit der Zeitkonstante
14 ms auf 520 Hz und wird von einem Oszillator auf dem 1,498-Fachen moduliert (Index
(0,6 + 1,5 · v) · e^(−t / 25 ms)). Dazu klingt ein schmaler Bandpass bei 1,4-facher Frequenz nach,
angestoßen von einem 12 Samples langen Impuls. Hüllkurve e^(−t / 72 ms).

**`metalHit`** (0,52 s): Zwei FM-Paare auf 310 Hz und 310 Hz · 2,756, mit Modulatoren auf dem
1,4142- und 4,19-Fachen der Grundfrequenz. Indizes (1,5 + 3,6 · v) · e^(−t / 85 ms) und
(1,1 + 2,8 · v) · e^(−t / 140 ms), Hüllkurve e^(−t / 150 ms). Dazu ein Rauschen mit
e^(−t / 16 ms), alles durch tanh.

**`click`** (0,14 s): Phasenmodulierter Tick. Ein Sinus fällt von 950 Hz + 1,8 kHz · v in 4 ms auf
950 Hz, moduliert auf dem 3,17-Fachen mit dem Index (1,2 + 2,5 · v) · e^(−t / 5 ms), Hüllkurve
e^(−t / 12 ms). Dazu ein Rauschschnalzer mit e^(−t / 3,5 ms), durch tanh.

**`noiseSnap`** (0,26 s): Rauschen durch einen Bandpass (Zustandsvariablenfilter, k = 0,55), dessen
Mitte von 750 Hz + 4,8 kHz · (0,4 + 0,9 · v) mit 32 ms auf 750 Hz fällt, Hüllkurve e^(−t / 55 ms).
Darunter ein kurzer Körper, ein Sinus, der von 400 Hz auf 160 Hz fällt, mit e^(−t / 35 ms).

**`fmBell`** (0,72 s): Zwei FM-Paare auf 660 Hz und 660 Hz · 1,0035 mit Modulatoren auf dem 2,414-
und 3,87-Fachen. Indizes (0,9 + 3,1 · v) · e^(−t / 160 ms) und (0,5 + 2 · v) · e^(−t / 90 ms),
Hüllkurven e^(−t / 240 ms) und e^(−t / 190 ms). Die leichte Verstimmung der beiden Träger gibt eine
Schwebung.

## Ausgang

Jeder Schlag blendet in 0,6 ms ein und wird mit 0,05 + 0,95 · velocity^1,55 skaliert. Links kommt
eine Reflexion nach 7 ms mit +0,18 dazu, rechts eine nach 13 ms mit −0,14. Dadurch unterscheiden
sich die Kanäle leicht. Am Ende 10 ms Ausblendung und eine weiche Begrenzung ab 0,73 auf höchstens
0,86.

## Messwerte

Jeder Schlag, velocity 0,3 und 1, Seeds 1 bis 3:

| Schlag | lautester Fall bei velocity 1 | bei velocity 0,3 | größter Sprung / Spitze | Rechenzeit |
| --- | --- | --- | --- | --- |
| `zap` | −3,7 dBFS | −19,1 dBFS | 1,86 | 6 ms |
| `blip` | −3,1 dBFS | −17,2 dBFS | 0,82 | 5 ms |
| `metalHit` | −2,0 dBFS | −16,4 dBFS | 0,88 | 9 ms |
| `click` | −1,4 dBFS | −15,2 dBFS | 1,99 | 3 ms |
| `noiseSnap` | −1,6 dBFS | −15,8 dBFS | 1,33 | 6 ms |
| `fmBell` | −1,6 dBFS | −15,2 dBFS | 0,81 | 12 ms |

Kein ungültiger Wert, erstes und letztes Sample exakt 0, Gleichanteil unter 10⁻³ der Spitze. Die
großen Sprünge bei `zap`, `click` und `noiseSnap` kommen vom Rauschen und den steilen Einsätzen.

## Grenzen

* Bei `metalHit` und `fmBell` wird die Grundfrequenz in jedem Sample neu mit einer Zufallszahl
  gestreut (310 Hz · 0,97 bis 1,03 und 660 Hz · 0,98 bis 1,02), nicht einmal pro Schlag. Das wirkt
  wie Rauschen in der Phase und macht den Klang körniger, als die festen Verhältnisse vermuten
  lassen.
* Kein Parameter für Tonhöhe oder Länge, alle Schläge haben feste Frequenzen.

## Quellen

Im Code sind keine Quellen angegeben.
