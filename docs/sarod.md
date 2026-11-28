# Sarod

Eine nordindische bundlose Laute mit Metallgriffbrett, Ziegenfell-Decke und Resonanzsaiten
(Taraf). Jeder Ton wird aus zwei leicht verstimmten Saitenschleifen (Karplus-Strong mit Tiefpass in
der Schleife), einem Plektrumimpuls, fünf schmalen Bandpässen für die Resonanzsaiten und festen
Resonanzen für die Felldecke gerechnet. Kein Sample.

Datei: `instruments/sarod.mjs`. Mitbenutzt werden `SR`, `midiToHz` und `rng` aus `lib/audio.mjs`.
Ein eigenes Demo-Skript gibt es nicht.

## Schnittstelle

```js
import { render, meta } from './instruments/sarod.mjs';
// meta.range: [40, 81], meta.presets: ['pluck', 'meend', 'bright']
const [left, right] = render({ midi: 57, velocity: 0.8, duration: 1.8, preset: 'meend', seed: 1 });
// zwei Float64Array, 48 kHz
```

| Parameter | Bereich | Standard | Bedeutung |
| --- | --- | --- | --- |
| `midi` | 40 bis 81 (E2 bis A5) | 57 | Tonhöhe, gleichstufig mit A = 440 Hz |
| `velocity` | 0,02 bis 1 | 0,8 | Anschlagstärke: Pegel, Helligkeit, Anschlagstelle |
| `duration` | 0,08 bis 20 s | 1,8 | Haltedauer, danach wird die Saite leicht abgedämpft |
| `preset` | `pluck`, `meend`, `bright` | `pluck` | Spielweise |
| `seed` | Zahl, wird abgerundet | 1 | Streuung von Dämpfung, Rauschen und Stimmung der Resonanzsaiten |

Werte außerhalb der Bereiche werden auf die Grenze gesetzt. Nicht endliche Zahlen, Text statt
einer Zahl und ein unbekanntes Preset fallen still auf den Standard zurück. `midi` wird nicht
gerundet. Gleicher Seed, gleiche Samples.

Der Puffer ist `duration` plus 1,25 s · (220 Hz / f₀)^0,3 lang, begrenzt auf 0,6 bis 1,9 s
Nachklang.

## Saite

Zwei Schleifen auf f₀ / d und f₀ · d mit d = 2^(1,2/1200). Die erste liegt links stärker, die
zweite rechts. Jede Schleife hat kubische Interpolation, einpoligen Tiefpass, Hochpass gegen
Gleichanteil und feste Schleifenverstärkung:

```
g      = 0,48 − 0,34 · bright ± 0,02     (begrenzt auf 0,06 bis 0,60)
bright = b₀ + 0,72 · velocity^1,15,   b₀ = 0,32 bei bright, sonst 0,18
T60    = 2,8 s · (220 Hz / f₀)^0,38      (begrenzt auf 0,95 bis 4 s)
```

Die zweite Schleife klingt mit 0,88 · T60 und 0,88 · bright. Nach Ende von `duration` sinkt die
Schleifenverstärkung innerhalb von 160 ms um 0,4 % pro Umlauf.

Die Tonhöhe ist nicht ganz fest. Beim Anschlag liegt sie um 0,4 % · velocity zu hoch und fällt mit
e^(−34 t). Bei `pluck` und `bright` setzt nach 180 ms ein feines Vibrato ein, 4,2 Hz und ±0,04
Halbtöne, das über 250 ms aufblendet.

## Anschlag

Das Plektrum aus Kokosschale ist ein Rauschimpuls mit Fenster sin^1,35, Länge
2,4 ms + 3,6 ms · (1 − velocity), gefiltert mit einem Tiefpass bei
950 Hz + 5,4 kHz · velocity^1,4 + 1,2 · f₀ (bei `bright` 1,4 kHz höher, insgesamt 0,8 bis 11,5 kHz)
und einem Hochpass bei 65 Hz. Kammfilter der Anschlagstelle:

```
e(n) = a(n) − 0,72 · a(n − β · SR / f₀)
β = 0,17 + 0,05 · (1 − velocity),   bei bright 0,11
```

Dazu kommen ein Dröhnen der Felldecke (Bandpass 145 Hz über 4,6 ms) und ein Klick des Plektrums
(Bandpass 2,6 kHz + 1,8 kHz · velocity über 2,5 ms).

## Resonanzsaiten und Felldecke

Die Taraf-Saiten sind fünf Bandpässe mit Güte 55 bis 95 auf 1,5, 2, 2,5, 3 und 4 · f₀ (je ±0,15 %
gestreut, 140 Hz bis 8,2 kHz), gespeist aus beiden Saiten. Ihr Pegel ist 0,12 (bei `bright` 0,17)
geteilt durch 1 + 0,35 · k, abwechselnd links und rechts.

Die Felldecke sind fünf Resonanzen, links 128, 255, 540, 1240 und 2650 Hz, rechts 134, 268, 570,
1310 und 2800 Hz, +2,3 bis +4,5 dB. Die oberste hebt bei `bright` um 3,2 dB, sonst um 1,4 dB. Danach
ein Tiefpass bei 1,2 kHz + 5,8 kHz · velocity^1,45 + 1,1 · f₀ (bei `bright` +1,4 kHz, insgesamt 1 bis
11,8 kHz) und ein Hochpass bei 52 Hz. Drei frühe Reflexionen je Seite (10, 21, 34 ms links, 13, 25,
39 ms rechts).

Pegel 2,65 · (220 Hz / f₀)^0,16, weiche Begrenzung über 0,84 auf höchstens 0,91, Einblendung
0,6 ms, Ausblendung 40 ms.

## Presets

| Preset | Spielweise |
| --- | --- |
| `pluck` | ein Plektrumanschlag mit feinem Vibrato |
| `meend` | die Tonhöhe gleitet in 240 ms (Kosinusverlauf) von 2,5 Halbtönen darunter auf den Zielton, danach Vibrato mit 4,8 Hz und ±0,16 Halbtönen, das über 220 ms aufblendet |
| `bright` | Anschlag näher am Steg, hellere Saite und hellerer Impuls, lautere Resonanzsaiten |

## Messwerte

Prüfung über jede dritte Taste, velocity 0,3 und 1, Seeds 1 und 2, `duration` 1 s:

| Preset | lautester Fall | leisester Fall bei velocity 1 | lautester Fall bei velocity 0,3 |
| --- | --- | --- | --- |
| `pluck` | −0,8 dBFS | −0,8 dBFS | −7,8 dBFS |
| `meend` | −0,8 dBFS | −0,8 dBFS | −7,8 dBFS |
| `bright` | −0,8 dBFS | −0,8 dBFS | −5,6 dBFS |

Bei velocity 1 läuft jeder geprüfte Ton in die Ausgangsbegrenzung (−0,8 dBFS). Kein ungültiger Wert,
erstes und letztes Sample exakt 0, Gleichanteil unter 10⁻³ der Spitze. Größter Sprung von Sample zu
Sample beim 1,3- bis 1,5-Fachen der Spitze.

Tonhöhe bei `pluck` (velocity 0,8, Fenster 0,3 bis 0,8 s): E2 klingt 37 Cent zu hoch, C3 23 Cent,
C4 12 Cent, C5 4 Cent.

Rechenzeit: eine 1-Sekunden-Note höchstens etwa 60 ms.

## Grenzen

* Die Resonanzsaiten sind Bandpässe, keine eigenen Saiten. Bei Güte 55 und 330 Hz klingen sie nur
  rund 50 ms nach. Sie folgen der Hauptsaite und klingen nicht eigenständig weiter, wie es der
  Katalogtext beschreibt.
* Das Gleiten über das Metallgriffbrett gibt es nur im Preset `meend`, immer von unten und immer
  über 2,5 Halbtöne.
* Im Bass klingt die Saite deutlich zu hoch (siehe Messwerte). Der Hochpass in der Schleife wird bei
  der Länge der Leitung nicht berücksichtigt.
* Die Dynamik ist klein: zwischen velocity 0,3 und 1 liegen höchstens 7 dB, bei `bright` 5 dB, weil
  die Ausgangsbegrenzung die lauten Töne staucht.
* Das Abdämpfen nach `duration` wirkt pro Umlauf und ist im Bass schwach.

## Quellen

Im Code sind keine Quellen angegeben.
