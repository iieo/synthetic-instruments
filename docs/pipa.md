# Pipa

Eine chinesische viersaitige Birnenlaute, angeschlagen mit dem Nagel. Jeder Ton wird aus zwei
gekoppelt gespielten Saitenschleifen (Karplus-Strong mit Tiefpass in der Schleife), einem
gefilterten Rauschimpuls als Anschlag und festen Resonanzen für den flachen Holzkorpus gerechnet.
Kein Sample.

Datei: `instruments/pipa.mjs`. Mitbenutzt werden `SR`, `midiToHz` und `rng` aus `lib/audio.mjs`.
Ein eigenes Demo-Skript gibt es nicht.

## Schnittstelle

```js
import { render, meta } from './instruments/pipa.mjs';
// meta.range: [45, 88], meta.presets: ['pick', 'lunzhi', 'snap']
const [left, right] = render({ midi: 64, velocity: 0.8, duration: 1.4, preset: 'pick', seed: 1 });
// zwei Float64Array, 48 kHz
```

| Parameter | Bereich | Standard | Bedeutung |
| --- | --- | --- | --- |
| `midi` | 45 bis 88 (A2 bis E6) | 65 | Tonhöhe, gleichstufig mit A = 440 Hz |
| `velocity` | 0,02 bis 1 | 0,8 | Anschlagstärke: Pegel, Helligkeit des Impulses und der Saite |
| `duration` | 0,08 bis 20 s | 1,4 | Haltedauer. Danach wird die Saite leicht abgedämpft, beim `lunzhi` endet hier das Tremolo |
| `preset` | `pick`, `lunzhi`, `snap` | `pick` | Spielweise |
| `seed` | Zahl, wird abgerundet | 1 | Streuung von Saitendämpfung, Rauschen und Tremolo-Abständen |

Werte außerhalb der Bereiche werden auf die Grenze gesetzt. Nicht endliche Zahlen, Text statt
einer Zahl und ein unbekanntes Preset werfen keinen Fehler, sondern fallen still auf den Standard
zurück. `midi` wird nicht gerundet, Zwischenwerte ergeben Zwischentöne. Gleicher Seed, gleiche
Samples.

Der Puffer ist `duration` plus ein Nachklang lang: beim `lunzhi` 0,55 s, sonst
0,85 s · (330 Hz / f₀)^0,3, begrenzt auf 0,4 bis 1,3 s.

## Saite

Zwei Schleifen klingen auf f₀ / d und f₀ · d mit d = 2^(1,3/1200), also 2,6 Cent auseinander. Die
erste liegt links stärker (0,68 links, 0,36 rechts), die zweite rechts (0,32 und 0,64). Ihre
Schwebung gibt dem Ton Bewegung.

Jede Schleife ist eine Verzögerungsleitung mit kubischer Interpolation, einem einpoligen Tiefpass,
einem Hochpass gegen Gleichanteil und einer festen Schleifenverstärkung:

```
y_lp = (1 − g) · x + g · y_lp
g    = 0,45 − 0,34 · bright ± 0,025      (begrenzt auf 0,05 bis 0,58)
bright = 0,22 + 0,74 · velocity^1,15     (+0,12 bei snap)
Schleifenverstärkung = 10^(−3 / (T60 · f₀))
T60  = 1,55 s · (330 Hz / f₀)^0,42       (begrenzt auf 0,55 bis 2,3 s)
```

Die zweite Schleife klingt mit 0,82 · T60 und 0,86 · bright etwas kürzer und dunkler. Die Länge der
Leitung wird um die Phasenlaufzeit des Tiefpasses verkürzt, nicht um die des Hochpasses.

Nach Ende von `duration` sinkt die Schleifenverstärkung innerhalb von 120 ms um 0,3 % pro Umlauf.

## Anschlag

Der Nagel ist ein kurzer Rauschimpuls mit Fenster sin^1,25, Länge 1,7 ms + 2,4 ms · (1 − velocity),
bei `snap` fest 1,4 ms. Er läuft durch einen Tiefpass bei 1,3 kHz + 7,5 kHz · velocity^1,4 + 1,3 · f₀
(1 bis 13 kHz) und einen Hochpass bei 140 Hz. Danach folgt der Kammfilter der Anschlagstelle:

```
e(n) = a(n) − 0,82 · a(n − D),   D = β · SR / f₀
β = 0,13 + 0,04 · (1 − velocity),   bei snap 0,10
```

Die erste Schleife bekommt den Impuls voll, die zweite mit 0,68. Dazu kommen in den ersten 130
Samples (2,7 ms) ein Klick (Bandpass 3,8 kHz + 2,2 kHz · velocity) und ein Holzanteil (Bandpass
820 Hz). Die Saite startet leicht zu hoch und fällt mit e^(−48 t) auf ihre Tonhöhe: um
0,5 % · velocity, bei `snap` um 2,2 % · velocity.

## Korpus und Ausgang

Fünf Resonanzen für den flachen Korpus, links bei 235, 475, 920, 1820 und 3450 Hz (+2,4 bis +4,4 dB),
rechts jeweils etwas höher (248, 495, 960, 1900, 3600 Hz). Danach ein Tiefpass bei
950 Hz + 8,2 kHz · velocity^1,65 + 0,9 · f₀ (850 Hz bis 13,2 kHz, rechts 4 % höher) und ein Hochpass
bei 110 Hz. Drei frühe Reflexionen je Seite (8, 16, 26 ms links, 10, 19, 30 ms rechts) geben etwas
Raum.

Der Pegel ist 1,75 (bei `lunzhi` 1,25) mal (330 Hz / f₀)^0,18. Am Ende begrenzt eine weiche Kennlinie
alles über 0,84 auf höchstens 0,91. Einblendung 0,5 ms, Ausblendung 30 ms.

## Presets

| Preset | Spielweise |
| --- | --- |
| `pick` | ein Nagelanschlag |
| `snap` | kürzerer, hellerer Impuls näher am Steg, lauterer Klick und Holzanteil, stärkerer Tonhöhensprung, dazu in den ersten 140 ms ein Schnarren: tanh(4,5 · s) · 0,18 · e^(−24 t) · velocity |
| `lunzhi` | Fünf-Finger-Tremolo mit 14,5 Hz + 2 Hz · velocity, jeder Abstand zufällig zwischen 0,86 und 1,14 Perioden. Die fünf Finger sind unterschiedlich stark (1, 0,78, 0,84, 0,74, 0,88), alle Schläge nach dem ersten mit 0,72. Das Tremolo endet 30 ms vor `duration` |

## Messwerte

Prüfung über jede dritte Taste, velocity 0,3 und 1, Seeds 1 und 2, `duration` 1 s:

| Preset | lautester Fall | leisester Fall bei velocity 1 | lautester Fall bei velocity 0,3 |
| --- | --- | --- | --- |
| `pick` | −0,8 dBFS | −1,9 dBFS | −12,8 dBFS |
| `lunzhi` | −0,8 dBFS | −0,9 dBFS | −13,4 dBFS |
| `snap` | −0,8 dBFS | −0,8 dBFS | −12,7 dBFS |

−0,8 dBFS ist die Obergrenze der weichen Kennlinie. Bei velocity 1 läuft fast jeder Ton in diese
Begrenzung. Kein ungültiger Wert, erstes und letztes Sample exakt 0, Gleichanteil unter 3·10⁻⁴ der
Spitze. Der größte Sprung von Sample zu Sample liegt beim 1,0- bis 1,6-Fachen der Spitze, das ist
der breitbandige Anschlag.

Tonhöhe (velocity 0,8, Fenster 0,3 bis 0,8 s, Spitzensuche im Spektrum, Summe beider Kanäle): A2
klingt 36 Cent zu hoch, C#4 14 Cent, A4 8 Cent, ab A5 etwa 3 Cent. Die Abweichung wächst nach unten.

Rechenzeit: eine 1-Sekunden-Note höchstens etwa 35 ms.

## Grenzen

* Ein Ton besteht aus zwei Schleifen auf derselben Tonhöhe. Die übrigen Saiten schwingen nicht mit,
  es gibt keine Bünde und kein Ziehen der Saite.
* Im Bass klingt die Saite deutlich zu hoch (siehe Messwerte). Die Verzögerung wird nur um die
  Laufzeit des Tiefpasses korrigiert, der Hochpass in derselben Schleife bleibt unberücksichtigt.
* Das Abdämpfen nach `duration` ist schwach, weil es pro Umlauf wirkt: Bei 110 Hz kostet es nur rund
  3 dB pro Sekunde zusätzlich. Der Ton endet im Bass vor allem durch das Ende des Puffers.
* Bei velocity 1 begrenzt die Ausgangskennlinie fast jeden Ton. Die Dynamik zwischen velocity 0,3 und
  1 schrumpft dadurch auf etwa 12 dB.
* Der Korpus ist ein fester Satz Glockenfilter, keine Messung an einem Instrument.

## Quellen

Im Code sind keine Quellen angegeben.
