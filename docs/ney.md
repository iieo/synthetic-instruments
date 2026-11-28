# Ney

Eine randgeblasene Rohrflöte aus Schilf, wie sie in der Musik des Nahen Ostens gespielt wird. Im
Modell ist der Ton eine Summe von fünf Harmonischen mit starkem, auf die Röhre abgestimmtem Rauschen
darüber. Dazu ein Einschleifen in den Ton, Vibrato und Atemschwankung. Kein Sample.

Datei: `instruments/ney.mjs`, nur `lib/audio.mjs` wird mitbenutzt. Eine Demo unter `demos/` gibt es
nicht.

## Schnittstelle

```js
import { render, meta } from './instruments/ney.mjs';
// meta.presets: ['breathy', 'warm', 'intense'], meta.range: [50, 86]
render({ midi: 68, velocity: 0.8, duration: 1.5, preset: 'breathy', seed: 1 }); // Float64Array, mono, 48 kHz
```

| Parameter | Bereich | Bedeutung |
| --- | --- | --- |
| `midi` | 50 bis 86 (D3 bis D6), Standard 68 | Tonhöhe. Wird nicht gerundet, Zwischenwerte ergeben Vierteltöne und andere Zwischenstufen |
| `velocity` | 0,05 bis 1, Standard 0,8 | Blasdruck: Pegel, Obertöne, Rauschen |
| `duration` | ab 0,05 s, ohne Obergrenze, Standard 1,5 | Haltedauer. Danach 0,095 s Ausklang und 0,2 s Rest |
| `preset` | `breathy`, `warm`, `intense`, Standard `breathy` | Ansatz |
| `seed` | ganze Zahl, Standard 1 | Vibratotempo, Atem, Wandern, Rauschen |

`midi` und `velocity` werden auf die Grenzen gesetzt. Geprüft wird sonst nichts: NaN als `midi` ergibt
nicht endliche Samples, eine unendliche `duration` wirft einen RangeError. Ein unbekanntes Preset fällt
still auf `breathy` zurück. Das Preset geht nicht in den Seed ein. Gleiche Parameter ergeben dieselben
Samples.

## Ton

Mit v = velocity und e = (0,1 + Spanne · v^1,8) · (0,42 + 0,58 · bloom) · Modulation:

| Harmonische | Pegel |
| --- | --- |
| 1 | 1,05 |
| 2 | H2 des Presets · e, dazu im Einsatz 0,14 · e^(−t / 30 ms) · (0,4 + 0,6 v) |
| 3 | H3 des Presets · e · (0,45 + 0,9 v) |
| 4 | 0,12 · e · v² |
| 5 | 0,065 · e · v² |

Die Summe geht durch tanh(Ton · (0,84 + 0,28 v)) und wird mit 0,3 + 0,7 · bloom gewichtet. bloom
steigt als Smoothstep über 115 ms · (1,15 − 0,25 v).

## Luft

Zwei Rauschanteile liegen über dem Ton:

* auf die Röhre abgestimmt: Bandpass bei 1,01 · f₀ (Q 5, Anteil 0,55) und bei 2,02 · f₀ (Q 3,2,
  Anteil 0,2 + 0,85 · v^1,8), zusammen mal Luftanteil,
* an der Kante: Bandpass bei 1650 Hz + 1,1 · f₀ (1400 bis 7500 Hz, Q 1,2), Pegel Kantenanteil ·
  (0,18 + 0,95 · v^1,8) plus 0,42 · e^(−t / 35 ms) · (0,4 + 0,6 v) im Einsatz.

Beides zusammen mal (0,35 + 0,65 v) und mit Wandern und Atem moduliert.

## Tonhöhe und Ausdruck

Der Ton beginnt um den Wert des Presets in Cent zu tief und steigt mit der Zeitkonstante 22 ms auf
die Tonhöhe. Vibrato mit dem Tempo des Presets (±0,2 Hz je Seed), ab min(0,24 s, 22 % der Dauer)
über 0,3 s eingeblendet. Langsames Wandern um etwa ±1,4 Cent. Atem: ±6,5 % Pegel mit 1,3 bis
1,75 Hz. Einsatz als Smoothstep über 32 ms + 20 ms · (1 − v), Ausklang als Kosinus über 0,095 s.

## Filter und Ausgang

Hochpass bei 95 Hz, Anhebung um 3 dB bei 1,5 · f₀ (320 bis 1200 Hz, Q 1,3), wandernder Tiefpass bei
f₀ · (unten + (oben − unten) · v^1,8 · (0,42 + 0,58 · bloom)) (420 bis 12 500 Hz, alle 32 Samples
nachgeführt), einpoliger Tiefpass bei 6200 Hz. Pegel (0,04 + 0,96 · v^1,28) · Faktor ·
(440 Hz / f₀)^0,18. Frühe Reflexionen bei 12, 22, 35 und 49 ms (Faktoren 0,5, −0,38, 0,30, −0,22,
gefiltert bei 2500 Hz, Anteil 0,19). Über 0,82 wird weich begrenzt. Einblenden über 32 Samples,
Ausblenden über 15 ms.

| Preset | Luft | Kante | H2 | H3 | Spanne | Tiefpass unten / oben | Einschleifen | Vibrato | Tempo | Faktor |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `breathy` | 0,34 | 0,28 | 0,42 | 0,30 | 0,95 | 1,05 / 4,8 | −24 Cent | 11 Cent | 4,8 Hz | 0,17 |
| `warm` | 0,24 | 0,18 | 0,44 | 0,26 | 0,78 | 0,98 / 3,9 | −18 Cent | 9,5 Cent | 4,5 Hz | 0,175 |
| `intense` | 0,30 | 0,34 | 0,56 | 0,42 | 1,18 | 1,15 / 5,8 | −28 Cent | 16 Cent | 5,3 Hz | 0,155 |

## Messwerte

Jede dritte Taste und die oberste, velocity 0,3 und 1, Seeds 1 und 2, Standarddauer. Rechenzeit für
`duration` 1 s bei velocity 1 auf dem Entwicklungsrechner.

| Preset | lautester Fall | leisester Fall bei velocity 1 | größter Sprung / Spitze | Rechenzeit |
| --- | --- | --- | --- | --- |
| `breathy` | −8,1 dBFS | −12,7 dBFS | 0,39 | höchstens 40 ms |
| `warm` | −8,5 dBFS | −13,2 dBFS | 0,34 | höchstens 36 ms |
| `intense` | −8,5 dBFS | −12,9 dBFS | 0,44 | höchstens 29 ms |

Kein ungültiger Wert bei gültigen Eingaben, erstes und letztes Sample sind 0, der Gleichanteil liegt
unter 2 · 10⁻⁵.

## Grenzen

* Kein Modell der Röhre und der Kante. Ton und Rauschen sind getrennt erzeugt und nur über die
  Filterfrequenzen aufeinander abgestimmt.
* Die Stimmung ist gleichstufig. Zwischenstufen gibt es nur über ein gebrochenes `midi`, eigene
  Tonleitern sind nicht hinterlegt.
* Keine Eingabeprüfung für nicht endliche Werte.

## Quellen

Der Code nennt keine Quellen.
