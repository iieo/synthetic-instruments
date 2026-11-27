# Gamelan

`instruments/gamelan.mjs` erzeugt drei Instrumente eines Gamelan-Orchesters aus Java und Bali, alle aus
Bronze: das Gendèr (dünne Klangplatten über Bambusrohren), das Saron (dicke Klangplatten auf einem
Holztrog) und das Bonang (Kesselgongs mit Buckel). Gestimmt wird in Pelog oder Slendro. Beide Skalen
passen nicht in die gleichstufige Stimmung, deshalb steht hier genau, welche Taste welchen Ton spielt.
Demo: `node demos/gamelan.mjs` schreibt `out/gamelan.wav`, mit dem Buckelgong aus
`instruments/gong.mjs` als großem Gong am Ende jedes Abschnitts.

```js
import { render, scaleTone } from './instruments/gamelan.mjs';
const a = render({ midi: 64, preset: 'saron', tuning: 'pelog' });
const b = render({ midi: 67, preset: 'gender', tuning: 'slendro', ombak: 6, duration: 2 });
scaleTone(64, 'pelog'); // { degree: 3, octave: 0, hz: 305.78 }
```

## Schnittstelle

| Parameter | Bereich | Bedeutung |
| --- | --- | --- |
| `midi` | Gendèr und Bonang 48 bis 84, Saron 43 bis 91 | Taste, siehe Abbildung auf die Skala |
| `velocity` | 0,02 bis 1 | Aufprallgeschwindigkeit des Schlägels |
| `duration` | 0,03 bis 30 s, Standard 3 | Zeitpunkt, an dem der Spieler die Platte mit der Hand abdämpft |
| `preset` | `gender`, `saron`, `bonang` | Instrument |
| `tuning` | `pelog`, `slendro` | Tonsystem |
| `ombak` | 0 bis 10 Hz, Standard 5 | Schwebung zwischen den beiden Instrumenten eines Paars, 0 spielt ein einzelnes |
| `seed` | beliebige Zahl | Streuung der Obertöne und des Anschlags, Versatz zwischen den Spielern |

Werte außerhalb der Bereiche werden auf die Grenze gesetzt. NaN, unendliche Werte, Text statt einer
Zahl, unbekannte Instrumente und unbekannte Stimmungen werfen einen Fehler mit klarer Meldung. Ausgabe
mono, 48 kHz.

## Abbildung von MIDI auf die Skala

Jede MIDI-Oktave ist eine Gamelan-Oktave. Stufe 1 der Oktave, die bei MIDI 60 beginnt, liegt auf
261,63 Hz (C4). Innerhalb der Oktave spielt jede Taste eine Skalenstufe (Javanische Ziffern):

| Taste | C | C♯ | D | D♯ | E | F | F♯ | G | G♯ | A | A♯ | H |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Pelog | 1 | 1 | 2 | 2 | 3 | 4 | 4 | 5 | 5 | 6 | 6 | 7 |
| Slendro | 1 | 1 | 2 | 2 | 3 | 3 | 3 | 5 | 5 | 6 | 6 | 6 |

Pelog liegt also auf den weißen Tasten, Slendro auf C D E G A, passend zu den Ziffern 1 2 3 5 6. Jede
andere Taste wiederholt die Stufe darunter, so spielt jede Taste einen Ton der Skala.

Die Stufen in Cent über Stufe 1:

| Stufe | 1 | 2 | 3 | 4 | 5 | 6 | 7 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Pelog | 0 | 120 | 270 | 540 | 670 | 785 | 950 |
| Slendro | 0 | 231 | 474 | | 717 | 955 | |

Jedes Gamelan hat seine eigene Stimmung (Embat). Diese Werte sind ein typisches Beispiel in der Nähe
von Messungen zentraljavanischer Ensembles, keine Norm. Gamelan-Oktaven sind meist etwas weit, hier
1212 Cent. Die Frequenz ist damit

```
f = 261,626 Hz · 2^((Cent(Stufe) + 1212 · o) / 1200),   o = floor(midi / 12) − 5
```

Beispiele: MIDI 60 Pelog und Slendro 261,6 Hz; MIDI 64 Pelog (Stufe 3) 305,8 Hz; MIDI 62 Slendro
(Stufe 2) 299,0 Hz; MIDI 72 (Stufe 1, eine Oktave höher) 526,9 Hz statt 523,3 Hz.

## Ombak

Auf Bali wird jedes Instrument doppelt gebaut. Das Pengumbang ist etwas tiefer, das Pengisep etwas
höher gestimmt, beide spielen dieselben Noten. Ihre Schwebung, das Ombak, liegt im ganzen Umfang
ungefähr bei derselben Rate in Hertz und lässt den Klang flirren. Modelliert sind zwei vollständige
Instrumente bei `f − ombak/2` und `f + ombak/2`, jedes mit eigenem Zufall. Der zweite Spieler schlägt
2 bis 8 ms später und etwas leiser oder lauter. Gemessen bei MIDI 67 mit `ombak: 6`: zwei Spitzen bei
382,26 und 388,26 Hz, ihr Mittel liegt auf 0,00 Cent der Skala. In Zentraljava ist das Paar unüblich,
dafür gibt es `ombak: 0`.

## Instrumente

Jede Mode ist ein Zwei-Pol-Resonator mit der Impulsantwort `a·e^(−t/τ)·sin(2πft)`, angeregt durch
einen Hertz-Kraftpuls (`F = K δ^p`, Kontaktdauer `∝ v^((1−p)/(1+p))`) wie bei den Stabspielen
(`instruments/mallets/core.mjs`). Die Nachklingzeit des Grundtons ist `T60 = T60(300 Hz) · (f/300)^s`,
die höheren Moden haben `Q = Q0 · (f / 1 kHz)^−0,3`, `τ = Q / (π f)`.

| | Gendèr | Saron | Bonang |
| --- | --- | --- | --- |
| Klangkörper | dünne Platte, Mitte verdickt, frei an Schnüren | dicke Platte auf Polstern | Kessel mit Buckel |
| Modenverhältnisse | 1 : 2,66 : 5,12 : 8,3 | 1 : 2,6 : 4,92 : 7,6 | 1 : 1,47 : 2,38 : 2,76 : 3,9 : 4,62 |
| Gewichte | 1 : 0,9 : 0,7 : 0,4 | 1 : 0,75 : 0,55 : 0,35 | 1 : 0,14 : 0,34 : 0,28 : 0,14 : 0,09 |
| Anschlag | 0,46 der Länge | 0,36 der Länge | auf den Buckel |
| Schlägel | gepolsterte Scheibe, 1,3 ms, p = 2,4 | Holz, 0,38 ms, p = 1,6 | umwickelter Stock, 1,5 ms, p = 2,3 |
| T60 Grundton bei 300 Hz, Steigung s | 4,2 s, −0,55 | 2,8 s, −0,45 | 2,6 s, −0,4 |
| Q0 | 1500 | 900 | 500 |
| Resonator | Bambusrohr, Viertelwelle bei 1,003 f, Güte 30 | Trog: Luftresonanz 240 Hz (Güte 3), Wand 610 Hz (Güte 5) | keiner |

Die Platten von Gendèr und Saron sind frei schwingende Balken. Ein gleichmäßiger Balken hätte
1 : 2,76 : 5,40; die in der Mitte dickeren Platten liegen etwas tiefer. Die Amplitude jeder Mode ist
die Eigenform `φn(x)` des freien Balkens am Anschlagort, der Anschlag streut um ±1,5 % der Länge. Der
Gendèr-Schlägel trifft nahe der Mitte, wo die zweite Mode einen Knoten hat; deshalb klingt er rund.
Das Saron wird mit dem Holzschlägel neben der Mitte geschlagen und klingt härter.

Beim Bonang schwingt der Buckel als Ganzes auf der elastischen Oberseite des Kessels. Das ist der
Grundton, er trägt fast die ganze Energie. Schulter und Wand liefern schwache Schalenmoden. Wie bei
jeder Schale kommen sie paarweise vor (cos mθ und sin mθ) und sind durch das Schmieden um 0,2 bis
0,6 % getrennt; das gibt dem Kessel sein leichtes Schimmern. Die Verhältnisse der Schalenmoden sind
Modellwerte, keine Messung an einem bestimmten Instrument.

Zur Zeit `duration` legt die Hand an, alle Moden wechseln auf τ = 70 ms. So dämpfen Saron-Spieler die
vorige Platte, während sie die nächste anschlagen.

## Messung

- Tonhöhe mit `ombak: 0`: der Grundton weicht über alle drei Instrumente, beide Stimmungen und den
  ganzen Umfang um höchstens 0,03 Cent von der Tabelle ab (Parabel-Interpolation im
  262144-Punkte-Spektrum). Der Grundton wird nicht zufällig verstimmt; Zufall wirkt nur auf die
  oberen Moden.
- Pegel: lautestes Ergebnis über drei Seeds, beide Stimmungen und `ombak` 0, 5 und 10 bei velocity 1:
  −3,0 bis −3,1 dBFS je Instrument. Ein Faktor `(f / 300 Hz)^0,3` hebt die hohen Platten etwas an.
- Jede Note beginnt bei null und endet mit einer 40-ms-Kosinus-Blende. Eine Note rendert in 2 bis
  30 ms.

## Bekannte Schwächen

- Ein Tonsystem mit festen Werten. Echte Gamelans weichen voneinander um Dutzende Cent ab.
- Die Abbildung legt sieben (Pelog) und fünf (Slendro) Stufen auf zwölf Tasten, mehrere Tasten spielen
  denselben Ton.
- Kesselgongs und Platten sind linear gerechnet. Das leichte Absinken der Tonhöhe nach einem harten
  Schlag auf das Bonang fehlt.
- Kein Raum, keine Stereoabbildung im Instrument (die Demo verteilt die Instrumente im Panorama).
