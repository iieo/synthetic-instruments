# Suona (Schalmei)

Eine chinesische Kegeloboe mit Doppelrohrblatt und Messingtrichter. Der Ton wird additiv aus bis
zu 18 Harmonischen gerechnet, leicht gesättigt und durch drei feste Formantfilter für Rohrblatt und
Trichter geschickt. Dazu kommen Vibrato, ein Einschleifen von unten und ein Rauschanteil für den
Atem. Kein Sample und kein physikalisches Modell von Rohrblatt und Röhre.

Datei: `instruments/suona.mjs`. Mitbenutzt werden `SR`, `midiToHz` und `rng` aus `lib/audio.mjs`.
Ein eigenes Demo-Skript gibt es nicht.

## Schnittstelle

```js
import { render, meta } from './instruments/suona.mjs';
// meta.range: [55, 88], meta.presets: ['festive', 'vibrato', 'soft']
const [left, right] = render({ midi: 72, velocity: 0.8, duration: 1.5, preset: 'festive', seed: 1 });
// zwei Float64Array, 48 kHz
```

| Parameter | Bereich | Standard | Bedeutung |
| --- | --- | --- | --- |
| `midi` | 55 bis 88 (G3 bis E6) | 72 | Tonhöhe, gleichstufig mit A = 440 Hz |
| `velocity` | 0,02 bis 1 | 0,8 | Blasdruck: Pegel, Obertonreichtum, Sättigung, Trichterfilter |
| `duration` | 0,08 bis 20 s | 1,5 | Haltedauer, danach 160 ms Ausklang |
| `preset` | `festive`, `vibrato`, `soft` | `festive` | Spielweise |
| `seed` | Zahl, wird abgerundet | 1 | Vibratotempo, Lage der Formanten, Schwankung, Rauschen |

Werte außerhalb der Bereiche werden auf die Grenze gesetzt. Nicht endliche Zahlen, Text statt
einer Zahl und ein unbekanntes Preset fallen still auf den Standard zurück. `midi` wird nicht
gerundet. Gleicher Seed, gleiche Samples. Der Puffer ist `duration` + 0,16 s lang.

## Rohrblatt

Die Zahl der Harmonischen ist min(18, ⌊0,42 · SR / f₀⌋), Harmonische über 0,44 · SR fallen in jedem
Sample weg. Ihre Amplituden:

```
a_h = r_h / h^p,   r_h = 1,18 für h = 2 bis 5, sonst 1
p   = 1,35 − 0,62 · velocity^1,2 · s     (begrenzt auf 0,65 bis 1,45, s = 0,72 bei soft, sonst 1)
```

Ein lauter Ton hat also flacher abfallende Obertöne. Die Harmonischen ab der zweiten blühen in den
ersten Millisekunden auf, mit dem Faktor 0,52 + 0,48 · (1 − e^(−t/60 ms)). Die Summe läuft durch
tanh(x · (1,1 + 0,9 · velocity · s)), das gibt dem Ton etwas Rauheit. Ein Rauschen durch einen
Bandpass bei 2350 Hz mit dem Pegel 0,045 + 0,055 · velocity steht für Atem und Rohrblatt.

## Tonhöhe und Hüllkurve

| Preset | Vibrato | Tiefe | Einschleifen | Zeitkonstante |
| --- | --- | --- | --- | --- |
| `festive` | 5,4 bis 5,9 Hz | ±0,28 Halbtöne | −0,75 Halbtöne | 28 ms |
| `vibrato` | 5,8 bis 6,3 Hz | ±0,52 Halbtöne | −1,2 Halbtöne | 55 ms |
| `soft` | 4,8 bis 5,2 Hz | ±0,18 Halbtöne | −0,35 Halbtöne | 28 ms |

Das Vibratotempo wählt der Seed. Das Vibrato setzt nach 90 ms ein und erreicht nach weiteren 220 ms
die volle Tiefe. Seine Phase schwankt zusätzlich mit 1,3 Hz um 0,25 rad. Es moduliert gleichzeitig
Pegel (±10 %) und die oberen Harmonischen (±22 %). Das Einschleifen ist ein Start unter dem Zielton,
der mit e^(−t/τ) verschwindet. Eine langsame Zufallsschwankung, alle 50 bis 90 ms ein neues Ziel,
wirkt mit bis zu ±3,5 % auf den Pegel und mit bis zu ±1,75 Cent auf die Tonhöhe.

Der Ton blendet mit einer Kosinusflanke ein, 32 ms (bei `soft` 48 ms), hält bis `duration` und
blendet in 160 ms ebenso aus.

## Formanten und Trichter

Drei Glockenfilter je Kanal: links bei 900 Hz (+6,2 dB), 2300 Hz (+6,8 dB) und 3850 Hz (+3,2 dB),
rechts bei 925, 2360 und 3960 Hz. Die ersten beiden streut der Seed um bis zu ±17 und ±35 Hz. Bei
`soft` sind der zweite und dritte schwächer (+3,5 und +1 dB). Danach ein Tiefpass für den Trichter
bei 1,8 kHz (bei `soft` 1,4 kHz) + 5,6 kHz · velocity^1,45 + 0,8 · f₀ (1,3 bis 9,8 kHz, rechts 3 % höher)
und ein Hochpass bei 180 Hz. Drei frühe Reflexionen je Seite (10, 21, 34 ms links, 12, 25, 39 ms
rechts).

Pegel 0,18 (bei `soft` 0,24), dann eine weiche Begrenzung über 0,84 auf höchstens 0,91.

## Messwerte

Prüfung über jede dritte Taste, velocity 0,3 und 1, Seeds 1 und 2, `duration` 1 s:

| Preset | lautester Fall | leisester Fall bei velocity 1 | lautester Fall bei velocity 0,3 |
| --- | --- | --- | --- |
| `festive` | −4,4 dBFS | −9,6 dBFS | −19,9 dBFS |
| `vibrato` | −4,6 dBFS | −9,4 dBFS | −19,9 dBFS |
| `soft` | −3,0 dBFS | −8,4 dBFS | −18,5 dBFS |

Kein ungültiger Wert, erstes Sample exakt 0, Gleichanteil unter 10⁻⁶ der Spitze. Das letzte Sample
ist nicht ganz 0 (bis 0,002), weil die frühen Reflexionen nach dem Ausklang noch laufen und es
keine Ausblendung am Pufferende gibt.

Tonhöhe bei `festive` (velocity 0,8, Fenster 0,3 bis 0,8 s): bis H4 (midi 71) innerhalb von 1 Cent.
Darüber streut die Messung um bis zu 22 Cent, weil das Fenster das Vibrato nicht über ganze Perioden mittelt.

Rechenzeit: eine 1-Sekunden-Note höchstens etwa 55 ms.

## Grenzen

* Additive Synthese mit festen Formanten, kein Modell von Rohrblatt, konischer Röhre und Trichter.
  Die Formanten wandern nicht mit der Tonhöhe und nicht mit dem Blasdruck.
* Grifflöcher, Überblasen und Glissandi zwischen Tönen fehlen. Das Einschleifen läuft immer von
  unten.
* Am Pufferende schneidet der Code die frühen Reflexionen ohne Ausblendung ab.

## Quellen

Im Code sind keine Quellen angegeben.
