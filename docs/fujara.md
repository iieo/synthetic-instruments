# Fujara

Eine slowakische Oberton-Bassflöte. Typisch ist der Rozfuk, ein kurzer Ausbruch hoher Obertöne beim
Anblasen, der in den tiefen Grundton übergeht. Im Modell ist der Ton eine Summe von fünf
Harmonischen, auf die im Einsatz die 4., 3. und 2. Harmonische gestaffelt aufgesetzt werden, dazu
Luftrauschen. Kein Sample.

Datei: `instruments/fujara.mjs`, nur `lib/audio.mjs` wird mitbenutzt. Eine Demo unter `demos/` gibt
es nicht.

## Schnittstelle

```js
import { render, meta } from './instruments/fujara.mjs';
// meta.presets: ['overtone', 'breathy', 'call'], meta.range: [43, 79]
render({ midi: 61, velocity: 0.8, duration: 1.5, preset: 'overtone', seed: 1 }); // Float64Array, mono, 48 kHz
```

| Parameter | Bereich | Bedeutung |
| --- | --- | --- |
| `midi` | 43 bis 79 (G2 bis G5), Standard 61 | Tonhöhe. Wird nicht gerundet |
| `velocity` | 0,05 bis 1, Standard 0,8 | Blasdruck: Pegel, Obertöne, Rozfuk, Rauschen |
| `duration` | ab 0,05 s, ohne Obergrenze, Standard 1,5 | Haltedauer. Danach 0,11 s Ausklang und 0,22 s Rest |
| `preset` | `overtone`, `breathy`, `call`, Standard `overtone` | Ansatz |
| `seed` | ganze Zahl, Standard 1 | Vibratotempo, Atem, Wandern, Rauschen |

`midi` und `velocity` werden auf die Grenzen gesetzt. Geprüft wird sonst nichts: NaN als `midi` ergibt
nicht endliche Samples, eine unendliche `duration` wirft einen RangeError. Ein unbekanntes Preset fällt
still auf `overtone` zurück. Das Preset geht nicht in den Seed ein. Gleiche Parameter ergeben dieselben
Samples.

## Ton

Mit v = velocity, R = Rozfuk-Anteil des Presets · (0,45 + 0,55 v) und
e = (0,1 + 1,05 · v^1,8) · (0,45 + 0,55 · bloom) · Modulation:

| Harmonische | Pegel |
| --- | --- |
| 1 | 1,05 · (0,28 + 0,72 · bloom) |
| 2 | H2 des Presets · e + R · 0,36 · e^(−(t − 32 ms) / 55 ms) |
| 3 | H3 des Presets · e · (0,45 + 0,9 v) + R · 0,46 · e^(−(t − 16 ms) / 42 ms) |
| 4 | 0,12 · e · v² + R · 0,52 · e^(−t / 32 ms) |
| 5 | 0,06 · e · v² |

Die Rozfuk-Anteile werden über 8, 16 und 25 ms eingeblendet und klingen vom jeweiligen Startpunkt an
ab. So kommt zuerst die 4., dann die 3., dann die 2. Harmonische, nach rund 0,1 s ist nur noch der
Grundton mit seinen festen Obertönen übrig. Die Summe geht durch tanh(Ton · (0,82 + 0,25 v)). bloom
steigt als Smoothstep über 125 ms · (1,15 − 0,25 v).

## Luft

* Rohr: Rauschen durch einen Bandpass bei 1,02 · f₀ (110 bis 4000 Hz, Q 3,6), Pegel Luftanteil ·
  (0,4 + 0,6 v).
* Anblasen: Rauschen durch einen Bandpass bei 2,8 · f₀ + 420 Hz (650 bis 7500 Hz, Q 1,6), Pegel
  Anblasanteil · e^(−t / 45 ms) · (0,4 + 0,6 v) + 0,095 · v^1,8.

## Tonhöhe und Ausdruck

Der Ton setzt 12 Cent zu tief an (Zeitkonstante 25 ms). Vibrato mit 4,1 bis 4,5 Hz, ab
min(0,26 s, 24 % der Dauer) über 0,34 s eingeblendet, Tiefe je Preset. Langsames Wandern der Tonhöhe
um etwa ±2,4 Cent. Atem: ±6 % Pegel mit 1,2 bis 1,65 Hz. Einsatz als Smoothstep über
26 ms + 18 ms · (1 − v), Ausklang als Kosinus über 0,11 s.

## Filter und Ausgang

Hochpass bei 55 Hz, Anhebung um 3,4 dB bei 1,45 · f₀ (220 bis 720 Hz, Q 1,25), ein wandernder
Tiefpass bei f₀ · (unten + (oben − unten) · v^1,8 · (0,42 + 0,58 · bloom)) · (1 + 1,8 R ·
e^(−t / 65 ms)) (260 bis 10 500 Hz, alle 32 Samples nachgeführt), der den Rozfuk im Einsatz
durchlässt, und ein einpoliger Tiefpass bei 4600 Hz. Pegel (0,04 + 0,96 · v^1,28) · Faktor ·
(262 Hz / f₀)^0,18. Frühe Reflexionen bei 14, 27, 42 und 58 ms (Faktoren 0,52, −0,38, 0,30, −0,22,
gefiltert bei 2100 Hz, Anteil 0,2). Über 0,82 wird weich begrenzt. Einblenden über 32 Samples,
Ausblenden über 18 ms.

| Preset | Rozfuk | Luft | Anblasen | H2 | H3 | Tiefpass unten / oben | Vibrato | Faktor |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `overtone` | 0,72 | 0,24 | 0,65 | 0,56 | 0,36 | 1,00 / 5,5 | 9 Cent | 0,165 |
| `breathy` | 0,32 | 0,34 | 0,55 | 0,36 | 0,20 | 0,98 / 3,8 | 10,5 Cent | 0,175 |
| `call` | 0,95 | 0,26 | 0,78 | 0,58 | 0,38 | 1,15 / 5,6 | 8,5 Cent | 0,155 |

## Messwerte

Jede dritte Taste und die oberste, velocity 0,3 und 1, Seeds 1 und 2, Standarddauer. Rechenzeit für
`duration` 1 s bei velocity 1 auf dem Entwicklungsrechner.

| Preset | lautester Fall | leisester Fall bei velocity 1 | größter Sprung / Spitze | Rechenzeit |
| --- | --- | --- | --- | --- |
| `overtone` | −8,1 dBFS | −13,2 dBFS | 0,27 | höchstens 37 ms |
| `breathy` | −8,7 dBFS | −12,8 dBFS | 0,22 | höchstens 22 ms |
| `call` | −8,6 dBFS | −13,7 dBFS | 0,27 | höchstens 22 ms |

Kein ungültiger Wert bei gültigen Eingaben, erstes und letztes Sample sind 0, der Gleichanteil liegt
unter 2 · 10⁻⁵.

## Grenzen

* Der Rozfuk dauert rund 0,1 s. Ein gehaltener Oberton, der dann in den Grundton fällt, wie es der
  Katalogtext nahelegt, ist es nicht.
* Der Katalog nennt die Fujara eine Oberton-Flöte. Das Modell spielt jede Tonhöhe von 43 bis 79 wie
  eine gewöhnliche Flöte, ein Rohr mit fester Länge und dessen Obertonreihe kommen nicht vor.
* `call` hat nur einen stärkeren Rozfuk und etwas andere Werte. Eine Rufmelodie spielt es nicht.
* Keine Eingabeprüfung für nicht endliche Werte.

## Quellen

Der Code nennt keine Quellen.
