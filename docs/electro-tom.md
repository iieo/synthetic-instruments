# Synth-Toms

Elektronische Toms der Achtziger im Stil hexagonaler Drum-Pads. Ein Oszillator mit schnell
fallender Tonhöhe, etwas dritter Harmonischer und einem Quint-Oberton wird gesättigt und gefiltert,
dazu kommt ein kurzer Rausch-Slap aus einem Bandpass. Kein Sample.

Datei: `instruments/electro-tom.mjs`. Mitbenutzt werden `SR` und `rng` aus `lib/audio.mjs`. Ein
eigenes Demo-Skript gibt es nicht.

## Schnittstelle

```js
import { render, meta } from './instruments/electro-tom.mjs';
// meta.voices: ['high', 'mid', 'low', 'floor', 'laserTom']
const [left, right] = render({ voice: 'low', velocity: 0.9, seed: 1 }); // zwei Float64Array, 48 kHz
```

| Parameter | Bereich | Standard | Bedeutung |
| --- | --- | --- | --- |
| `voice` | siehe Toms | `high` | Tom |
| `velocity` | 0,02 bis 1 | 0,8 | Pegel, Starttonhöhe, Obertöne, Sättigung, Helligkeit, Rauschanteil |
| `seed` | Zahl | 1 | Streuung der Tonhöhe, Rauschen |

Werte außerhalb der Bereiche werden begrenzt. Ein unbekannter Name bei `voice` spielt `high`, mit
einem eigenen Zufallsverlauf. Ist `voice` kein Text, wirft der Aufruf einen TypeError. Eine nicht
endliche Zahl oder Text bei `velocity` ergibt einen Puffer aus NaN. Keine Stimmung, keine
Haltedauer, die Länge ist je Tom fest. Gleicher Seed, gleiche Samples.

## Oszillator

```
f(t)  = f_Ende + (f_Start − f_Ende) · e^(−t / τ_Pitch)
f_Start = f_Start,Tom · (0,82 + 0,32 · v) · (0,985 bis 1,015),   f_Ende = f_Ende,Tom · (0,985 bis 1,015)
s     = sin φ + (0,08 + 0,24 · v) · sin 3φ · e^(−t / (0,75 τ_Körper)) + (0,08 + 0,26 · v) · sin(1,503 φ) · e^(−t / (0,85 τ_Körper))
Körper = tanh(s · Drive · (0,65 + 0,65 · v)) · e^(−t / τ_Körper)
v     = velocity^1,5
```

Ein harter Schlag startet höher, hat mehr Obertöne und sättigt stärker. Der Körper läuft durch
einen einpoligen Tiefpass bei f_Ende · (2,6 + 11 · v), begrenzt auf 280 Hz bis 9 kHz.

## Rausch-Slap

Weißes Rauschen durch ein Zustandsvariablenfilter (k = 1,15) mit der Mitte bei
f_Rauschen · (0,45 + 1,15 · v), begrenzt auf 350 Hz bis 8,5 kHz. Gemischt werden Bandpass (· 1,35 · k)
und etwas Tiefpass (· 0,4), mit der Hüllkurve e^(−t / τ_Rauschen) und dem Pegel
Rauschpegel · (0,35 + 0,95 · v).

## Toms

| Tom | f_Start | f_Ende | τ_Pitch | τ_Körper | Rauschpegel, τ, Mitte | Drive | Länge |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `high` | 420 Hz | 175 Hz | 36 ms | 0,16 s | 0,46, 22 ms, 2400 Hz | 1,7 | 0,48 s |
| `mid` | 310 Hz | 128 Hz | 44 ms | 0,21 s | 0,44, 25 ms, 1900 Hz | 1,75 | 0,56 s |
| `low` | 230 Hz | 92 Hz | 52 ms | 0,26 s | 0,42, 28 ms, 1500 Hz | 1,8 | 0,66 s |
| `floor` | 170 Hz | 64 Hz | 62 ms | 0,33 s | 0,38, 32 ms, 1200 Hz | 1,9 | 0,78 s |
| `laserTom` | 980 Hz | 115 Hz | 75 ms | 0,24 s | 0,32, 18 ms, 3600 Hz | 2,1 | 0,62 s |

Der Laser-Tom fällt je nach Schlagstärke um 2,8 bis 3,3 Oktaven.

## Ausgang

Körper und Slap werden addiert, über 0,8 ms eingeblendet und mit
(0,05 + 0,95 · velocity^1,55) · Pegel (0,56 bis 0,62 je Tom) skaliert. Links kommt eine Reflexion
nach 9 ms, rechts eine nach 15 ms dazu, je mit 0,16. Am Ende 12 ms Ausblendung und eine weiche
Begrenzung ab 0,73 auf höchstens 0,86.

## Messwerte

Jedes Tom, velocity 0,3 und 1, Seeds 1 bis 3:

| Tom | lautester Fall bei velocity 1 | bei velocity 0,3 | größter Sprung / Spitze |
| --- | --- | --- | --- |
| `high` | −2,5 dBFS | −19,5 dBFS | 0,39 |
| `mid` | −2,0 dBFS | −19,4 dBFS | 0,33 |
| `low` | −1,8 dBFS | −19,1 dBFS | 0,24 |
| `floor` | −1,8 dBFS | −18,4 dBFS | 0,17 |
| `laserTom` | −2,8 dBFS | −22,0 dBFS | 0,44 |

Kein ungültiger Wert, erstes und letztes Sample exakt 0, Gleichanteil unter 2·10⁻³ der Spitze.
Rechenzeit je Schlag höchstens etwa 10 ms.

## Grenzen

* Feste Tonhöhen je Tom, keine Stimmung und kein Parameter für Länge oder Tonhöhenverlauf.
* Kein Hall, nur je eine frühe Reflexion pro Kanal.
* Der Katalog nennt eine druckvolle Sättigung. Im Code ist das ein tanh vor dem Tiefpass, es gibt
  keinen Kompressor.

## Quellen

Im Code sind keine Quellen angegeben.
