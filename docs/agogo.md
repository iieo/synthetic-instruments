# Agogô-Glocken

`instruments/agogo.mjs` ist ein brasilianisches Paar konischer Stahlglocken, wie es im Samba
gespielt wird. Jeder Schlag ist eine Summe gedämpfter Moden mit fester, unharmonischer
Verhältnisreihe, jede Mode als Paar leicht gegeneinander verstimmter Schwingungen. Dazu kommt ein
kurzes Rauschen für den Holzstab. Kein Sample.

Datei: `instruments/agogo.mjs`, mitbenutzt werden `SR` und `rng` aus `lib/audio.mjs`. Eine eigene
Demo gibt es nicht.

## Schnittstelle

```js
import { render, meta } from './instruments/agogo.mjs';
// meta.voices: ['high', 'low', 'muteHigh', 'muteLow', 'squeeze']
render({ voice: 'high', velocity: 0.8, seed: 1 }); // Float64Array, mono, 48 kHz
```

| Parameter | Bereich | Standard | Bedeutung |
| --- | --- | --- | --- |
| `voice` | `high`, `low`, `muteHigh`, `muteLow`, `squeeze` | `high` | Glocke und Spielweise |
| `velocity` | 0,02 bis 1 | 0,8 | Schlagstärke: Pegel, Anteil der oberen Moden, Helligkeit, Stabgeräusch |
| `seed` | Zahl | 1 | Stimmung der Glocken, Lage der oberen Moden, Abklingzeiten, Phasen, Rauschen |

Eine Tonhöhe gibt es nicht, die beiden Glocken sind fest gestimmt. Eine unbekannte Spielweise wird
durch `high` ersetzt, ein nicht endlicher `velocity` durch 0,8. Es gibt keine Fehlermeldung. Der
Zufallsgenerator wird aus `⌊seed⌋` und der Spielweise gebildet, gleiche Parameter ergeben dieselben
Samples.

| Spielweise | Länge des Puffers |
| --- | --- |
| `high` | 0,72 s |
| `low` | 0,82 s |
| `muteHigh` | 0,22 s |
| `muteLow` | 0,24 s |
| `squeeze` | 0,28 s |

## Glocke

Grundton der hohen Glocke 885 Hz, der tiefen 658 Hz, beide je Seed um bis zu ±0,6 % gestreut.
Sieben Moden:

| Mode | Verhältnis | Amplitude | Faktor auf τ | Aufspaltung |
| --- | --- | --- | --- | --- |
| 1 | 1,00 | 1,00 | 1,00 | 0,32 % |
| 2 | 1,86 | 0,62 | 0,66 | 0,54 % |
| 3 | 2,74 | 0,48 | 0,48 | 0,72 % |
| 4 | 3,82 | 0,34 | 0,34 | 0,95 % |
| 5 | 4,95 | 0,25 | 0,24 | 1,1 % |
| 6 | 6,38 | 0,18 | 0,17 | 1,3 % |
| 7 | 7,92 | 0,12 | 0,12 | 1,5 % |

Die Verhältnisse ab Mode 2 werden um bis zu ±0,7 % gestreut, Moden über 0,43 · SR fallen weg. Der
Grundton hat immer volles Gewicht, Mode k ab 2 das Gewicht `0,16 + 0,84 · velocity^(0,55 + 0,34 ·
(k − 1))`. Ein leiser Schlag klingt deshalb fast nur auf dem Grundton, ein harter bringt die oberen
Moden. Dazu kommt eine Streuung der Amplitude um ±8 %.

Jede Mode besteht aus zwei Schwingungen: eine auf der Modenfrequenz mit dem Anteil 0,65 und der
Zeitkonstante τ, eine um `Aufspaltung · (0,7 bis 1,3)` höher mit dem Anteil 0,42 und 0,82 τ. Die
Amplitude fällt mit `e^(−t / τ)`, τ ist `τ_Basis · Faktor` ±10 %, mindestens 12 ms. Die beiden
Schwingungen erzeugen eine Schwebung, die bei den oberen Moden schneller ist. Jede Schwingung wird
über 12 Samples eingeblendet und nach 6,5 τ nicht mehr gerechnet.

## Holzstab

Rauschen über 18 ms durch zwei Bandpässe:

* Ping: Mitte `f_Ping · (0,75 + 0,55 · velocity)` (Q 3,2), Abfall mit `e^(−t / τ)`,
  τ = 2,8 ms − 1,1 ms · velocity.
* Stab: Mitte `2300 Hz · (0,85 + 0,35 · velocity)` (Q 2,5), Abfall mit τ = 1,4 ms, Gewicht 0,7.

Pegel `Gewicht · (0,35 + 0,9 · velocity)`.

## Spielweisen

| Spielweise | Glocke | τ_Basis | Gewicht | Ping | Ping-Gewicht | Ausgang |
| --- | --- | --- | --- | --- | --- | --- |
| `high` | hoch | 0,26 s | 1,0 | 5600 Hz | 0,78 | 0,34 |
| `low` | tief | 0,31 s | 1,0 | 4400 Hz | 0,74 | 0,33 |
| `muteHigh` | hoch, Grundton × 1,03 | 0,042 s | 0,95 | 5200 Hz | 0,95 | 0,44 |
| `muteLow` | tief, Grundton × 1,03 | 0,048 s | 0,95 | 4100 Hz | 0,92 | 0,43 |
| `squeeze` | siehe unten | | | | | 0,38 |

Beim Dämpfen liegt die Hand an der Glocke: die Abklingzeit sinkt auf etwa ein Sechstel, der
Grundton steigt um 3 %.

`squeeze`: Die beiden Glocken werden zusammengedrückt und klappern aneinander. Gleichzeitig klingen
die hohe Glocke (Grundton × 1,05, τ_Basis 0,055 s, Gewicht 0,65) und die tiefe (× 1,04, 0,062 s,
0,68) mit einem Ping bei 6200 Hz (Gewicht 1,05). 8 bis 13 ms später folgt ein zweiter Kontakt der
hohen Glocke (× 1,08, 0,036 s, Gewicht 0,42, Schlagstärke × 0,75) mit einem Ping bei 7400 Hz
(Gewicht 0,85, Schlagstärke × 0,8).

## Ausgang

Tiefpass bei `1800 + 11 500 · velocity^1,3` Hz (begrenzt auf 1800 bis 15 500 Hz) und Hochpass bei
140 Hz, Pegel `(0,03 + 0,97 · velocity^1,55) · Ausgang`. Danach vier frühe Reflexionen (6,7, 13,1,
21,3 und 30,7 ms, Gewichte 0,34, 0,25, 0,17 und 0,11) durch einen Tiefpass bei 5,8 kHz, Anteil 0,14.
Eine weiche Begrenzung setzt über 0,78 ein und hält unter 0,9. Die ersten 6 Samples werden linear
eingeblendet, die letzten 25 ms mit einer Hann-Flanke ausgeblendet. Das erste Sample ist 0.

## Grenzen

* Die Länge des Puffers ist je Spielweise fest. Bei `high` und `low` klingt die Glocke am Ende noch:
  rechnerisch liegt der Grundton dort etwa 24 dB unter seinem Anfangswert, die Blende schneidet den
  Rest ab.
* Die Moden sind feste Verhältnisse, kein Modell eines Kegels aus Blech. Der Ort des Schlags auf der
  Glocke hat keinen Einfluss.
* Die Stimmung lässt sich nur über den Seed um Bruchteile eines Prozents verschieben, eine andere
  Tonhöhe ist nicht vorgesehen.
* Mono, kein Raum außer den vier frühen Reflexionen.
