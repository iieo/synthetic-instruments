# Berimbau

Ein brasilianischer Musikbogen: eine Stahlsaite, mit dem Holzstab (Baqueta) angeschlagen, vor einer
Kalebasse, die der Spieler gegen den Bauch öffnet und schließt. Die Saite ist ein Paar aus
Wellenleiter-Schleifen, die Kalebasse ein wandernder Bandpass, dazu Stockklick und Caxixi. Kein
Sample. Ausgabe in Stereo.

Datei: `instruments/berimbau.mjs`, nur `lib/audio.mjs` wird mitbenutzt. Eine Demo unter `demos/`
gibt es nicht.

## Schnittstelle

```js
import { render, meta } from './instruments/berimbau.mjs';
// meta.presets: ['open', 'buzz', 'muted'], meta.range: [43, 67]
const [left, right] = render({ midi: 55, velocity: 0.8, duration: 1.4, preset: 'open', seed: 1 });
```

| Parameter | Bereich | Bedeutung |
| --- | --- | --- |
| `midi` | 43 bis 67 (G2 bis G4), Standard 55 | Tonhöhe der Saite. Wird nicht gerundet |
| `velocity` | 0,02 bis 1, Standard 0,8 | Schlagstärke: Pegel, Helligkeit, Schnarren |
| `duration` | 0,08 bis 20 s, Standard 1,4 | Danach wird die Saite gedämpft. Ausklang 0,9 s, bei `muted` 0,35 s |
| `preset` | `open`, `buzz`, `muted`, Standard `open` | Spielweise |
| `seed` | Zahl, Standard 1 (abgerundet) | Anschlagsrauschen, Filter der Schleife |

Werte außerhalb der Bereiche werden auf die Grenze gesetzt, nicht endliche Werte durch den Standard
ersetzt, ein unbekanntes Preset fällt still auf `open` zurück. Gleiche Parameter ergeben dieselben
Samples.

## Saite

Zwei Schleifen nach Karplus und Strong, eine bei f₀ / k und eine bei f₀ · k mit k = 2^(1,4/1200),
also ±1,4 Cent. Die Verzögerung wird kubisch (Hermite) interpoliert und um die Phasenverzögerung des
Schleifenfilters korrigiert, damit die Stimmung stimmt. In der Schleife sitzen ein einpoliger
Tiefpass mit g = 0,36 − 0,28 · h (± 0,02 je Seed, 0,04 bis 0,52) und ein Gleichanteilfilter. Die
Helligkeit ist h = 0,22 + 0,72 · velocity^1,15 (`buzz` 0,34 + …, begrenzt auf 0,14 bis 0,96). Die
Schleifenverstärkung folgt aus der Nachklingzeit T60, bei der zweiten Schleife 86 % davon:

| Preset | T60 |
| --- | --- |
| `open` | 2,25 s |
| `buzz` | 0,92 s |
| `muted` | 0,34 s |

Nach Ende der Haltedauer sinkt die Schleifenverstärkung in 0,12 s auf das 0,997-Fache. Beim Anschlag
liegt die Tonhöhe um 0,8 % · velocity zu hoch und fällt mit der Zeitkonstante 25 ms zurück.

## Anschlag

Ein Rauschstoß von (1,6 + 2,2 · (1 − velocity)) ms mit Fenster sin^1,3, gefiltert durch Tiefpass bei
1200 Hz + 6800 Hz · velocity^1,4 + 1,4 · f₀ und Hochpass bei 85 Hz. Er wird mit sich selbst nach
0,16 Perioden mit dem Faktor −0,78 überlagert. Das ist der Kammfilter des Anschlagspunkts. Die zweite
Schleife bekommt 65 % davon.

Dazu kommen ein Stockklick (2,5 ms Rauschen, Bandpass 2400 Hz + 1600 Hz · velocity) und das Caxixi:
Rauschen bei 5800 Hz + 1800 Hz · velocity, das in den ersten 95 ms an- und abschwillt.

## Schnarren (`buzz`)

Im Code steht der Stein (Dobrão) für das Schnarren. Überschreitet das Signal in der Schleife 0,06,
wird der Überschuss um 0,22 · d verkleinert, d = 0,65 + 0,35 · velocity (in der zweiten Schleife
70 % davon). Zusätzlich entsteht ein Zischen aus tanh(6 · s) · 0,35 und Rauschen, das mit dem Betrag
der Saite moduliert ist, gefiltert bei 3200 Hz + 1400 Hz · velocity und mit e^(−5,2 t) abklingend.

## Kalebasse

Ein Zustandsvariablen-Bandpass mit wanderndem Mittelpunkt, ein zweiter beim 2,15-Fachen (rechts
2,22-Fachen, Q 3,2) für die zweite Resonanz. Rechts liegt alles 3 % höher.

| Preset | Mittelpunkt des Bandpasses | Q |
| --- | --- | --- |
| `open` | 340 Hz + (620 Hz + 260 Hz · velocity) · (sin(π t / 0,65 s)^0,85 + 0,08 · sin(2π · 3,8 Hz · t)) | 4,2 |
| `buzz` | 420 Hz + (540 Hz + 240 Hz · velocity) · (0,5 − 0,5 cos(2π t / 0,55 s)) | 4,2 |
| `muted` | 360 Hz + 220 Hz · e^(−10 t) | 2,4 |

Bei `open` öffnet und schließt sich die Kalebasse also einmal in 0,65 s, bei `buzz` in 0,55 s. Danach
bleibt der Bandpass bei 340 bzw. 420 Hz.

## Ausgang

Links überwiegt die erste Schleife, rechts die zweite. Tiefpass bei 1200 Hz + 6200 Hz ·
velocity^1,45 + 1,1 · f₀ (1000 bis 11 800 Hz), Hochpass bei 72 Hz. Frühe Reflexionen links bei 8, 17
und 28 ms, rechts bei 10, 20 und 32 ms (Anteil 0,15). Faktor 2,85, Einblenden über 0,5 ms, lineares
Ausblenden über 35 ms, weicher Begrenzer ab 0,84 bis höchstens 0,91.

## Messwerte

Jede dritte Taste und die oberste, velocity 0,3 und 1, Seeds 1 und 2, Standarddauer. Rechenzeit für
`duration` 1 s bei velocity 1 auf dem Entwicklungsrechner.

| Preset | lautester Fall | leisester Fall bei velocity 1 | lautester Fall bei velocity 0,3 | größter Sprung / Spitze | Rechenzeit |
| --- | --- | --- | --- | --- | --- |
| `open` | −0,8 dBFS | −0,8 dBFS | −5,7 dBFS | 1,46 | höchstens 44 ms |
| `buzz` | −0,8 dBFS | −0,8 dBFS | −8,0 dBFS | 1,49 | höchstens 26 ms |
| `muted` | −0,8 dBFS | −0,8 dBFS | −8,8 dBFS | 1,40 | höchstens 12 ms |

Bei velocity 0,3, 0,6 und 1 über jede dritte Taste (Seed 1) erreicht etwa die Hälfte der Töne den
Begrenzer (12 bis 15 von 27). Der Sprung von Sample zu Sample ist größer als die Spitze, das Signal
springt also im Anschlag fast von einer Grenze zur anderen. Kein ungültiger Wert, erstes und letztes
Sample sind 0. Der Gleichanteil erreicht bei `open` 2 · 10⁻³.

## Grenzen

* Der Faktor 2,85 treibt jeden lauten Ton in den Begrenzer. Der Pegel hängt deshalb wenig von
  velocity ab, die Spitzen sind abgeflacht.
* Der Katalog nennt den Stein (Dobrão) als Spielmittel. Im Code verändert er die Tonhöhe nicht, er
  steht nur für die Nichtlinearität bei `buzz`.
* Das Caxixi ist ein kurzer Rauschstoß beim Anschlag, kein eigener Rhythmus.
* Die Bewegung der Kalebasse ist je Preset fest und nicht steuerbar.

## Quellen

Der Code nennt keine Quellen.
