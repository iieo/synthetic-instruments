# Almglocken

`instruments/almglocken.mjs` sind chromatisch gestimmte, geschmiedete Glocken aus dem Alpenraum.
Jeder Schlag ist eine Summe von neun gedämpften Moden mit fester, leicht unharmonischer
Verhältnisreihe, jede Mode als Paar leicht gegeneinander verstimmter Schwingungen. Dazu kommen ein
kurzes Anschlaggeräusch, ein metallisches Scheppern und beim Klöppel ein zweiter Kontakt. Kein
Sample.

Datei: `instruments/almglocken.mjs`, mitbenutzt werden `SR`, `midiToHz` und `rng` aus
`lib/audio.mjs`. Eine eigene Demo gibt es nicht.

## Schnittstelle

```js
import { render, meta } from './instruments/almglocken.mjs';
// meta.presets: ['mallet', 'clapper', 'muted'], meta.range: [48, 84]
render({ midi: 66, velocity: 0.8, duration: 1.5, preset: 'mallet', seed: 1 }); // Float64Array, mono, 48 kHz
```

| Parameter | Bereich | Bedeutung |
| --- | --- | --- |
| `midi` | 48 bis 84 (C3 bis C6), Standard 66 | Tonhöhe |
| `velocity` | 0,02 bis 1, Standard 0,8 | Schlagstärke: Pegel, Anteil der oberen Moden, Helligkeit, Anschlaggeräusch |
| `duration` | 0,08 bis 8 s, Standard 1,5 | Zeit bis zum Abdämpfen mit der Hand |
| `preset` | `mallet`, `clapper`, `muted`, Standard `mallet` | Schlägel, Klöppel oder gedämpft |
| `seed` | Zahl, Standard 1 | Feinstimmung, Lage der oberen Moden, Abklingzeiten, Phasen, Rauschen |

Werte außerhalb der Bereiche werden auf die Grenze gesetzt, `midi` wird nicht gerundet. Ein nicht
endlicher Wert wird durch den Standard ersetzt, ein unbekanntes Preset durch `mallet`. Es gibt keine
Fehlermeldung. Der Zufallsgenerator wird aus `⌊seed⌋`, `midi` (auf Zehntel gerundet) und dem ersten
Buchstaben des Presets gebildet, gleiche Parameter ergeben dieselben Samples.

## Glocke

Der Grundton liegt auf f₀ (A = 440 Hz, gleichstufig), je Seed um bis zu ±1,1 Cent verstimmt. Die
Zeitkonstante des Grundtons ist

```
τ = τ_Basis · (440 Hz / f₀)^0,38,   der Faktor begrenzt auf 0,45 bis 1,5
```

tiefe Glocken klingen also länger. Neun Moden:

| Mode | Verhältnis | Amplitude | Faktor auf τ | Aufspaltung |
| --- | --- | --- | --- | --- |
| 1 | 1,00 | 1,00 | 1,00 | 0,42 % |
| 2 | 1,52 | 0,56 | 0,78 | 0,68 % |
| 3 | 2,03 | 0,68 | 0,68 | 0,55 % |
| 4 | 2,68 | 0,46 | 0,52 | 0,92 % |
| 5 | 3,34 | 0,36 | 0,40 | 1,1 % |
| 6 | 4,18 | 0,28 | 0,30 | 1,3 % |
| 7 | 5,12 | 0,20 | 0,22 | 1,4 % |
| 8 | 6,24 | 0,15 | 0,16 | 1,6 % |
| 9 | 7,48 | 0,10 | 0,12 | 1,8 % |

Die Verhältnisse ab Mode 2 werden um bis zu ±0,6 % gestreut, Moden über 0,42 · SR fallen weg. Der
Grundton hat immer volles Gewicht, Mode k ab 2 das Gewicht

```
0,08 + 0,92 · velocity^(0,95 + (k − 1) · e)
```

mit dem Exponenten `e` des Presets. Ein leiser Schlag klingt fast nur auf dem Grundton. Dazu kommt
eine Streuung der Amplitude um ±8 %.

Jede Mode besteht aus zwei Schwingungen: eine auf der Modenfrequenz mit dem Anteil 0,64 und der
Zeitkonstante τ_k, eine um `Aufspaltung · (0,7 bis 1,3)` höher mit dem Anteil 0,44 und 0,84 τ_k.
τ_k ist `τ · Faktor` ±10 %, mindestens 18 ms. Die Paare erzeugen die Schwebung einer nicht ganz
runden Glocke. Der Anschlag wird über `max(4 Samples, 1,2 ms − 0,7 ms · velocity)` linear
eingeblendet.

Nach `duration` legt sich die Hand an: jede Mode bekommt zusätzlich eine Zeitkonstante von 90 ms.

## Anschlag

In den ersten 32 ms Rauschen durch zwei Bandpässe:

* Anschlag: Mitte `clickFreq · (0,75 + 0,75 · velocity)` (Q 2,4), Abfall mit
  τ = 4,5 ms − 2 ms · velocity, Pegel `clickGain · (0,35 + 0,9 · velocity)`.
* Scheppern: Mitte `2,3 f₀`, begrenzt auf 450 bis 3400 Hz (Q 3,6), τ = 14 ms, Pegel
  `clankGain · (0,4 + 0,8 · velocity)`.

Nur bei `clapper` prallt der Klöppel nach 15 bis 22 ms ein zweites Mal an: 18 ms Rauschen durch einen
Bandpass bei `4800 · (0,7 + 0,5 · velocity)` Hz, τ = 3,2 ms, Pegel `0,24 · velocity`.

## Ausgang

Tiefpass bei `lpBase + lpSpan · velocity^1,65 + 0,75 f₀`, begrenzt auf 520 bis 16 000 Hz, und
Hochpass bei 55 Hz. Pegel `(0,03 + 0,97 · velocity^1,55) · outGain`. Danach vier frühe Reflexionen
(8,3, 15,7, 24,1 und 34,9 ms, Gewichte 0,36, 0,27, 0,19 und 0,13) durch einen Tiefpass bei 4,2 kHz,
Anteil 0,16. Eine weiche Begrenzung setzt über 0,78 ein und hält unter 0,91. Die ersten 8 Samples
werden linear eingeblendet, die letzten 30 ms mit einer Hann-Flanke ausgeblendet. Das erste Sample
ist 0.

Länge des Puffers:

* `muted`: `min(duration, 0,48 s)`.
* sonst: `min(duration + 0,55 s, max(0,65 s, 1,45 · τ))`.

## Presets

| Preset | τ_Basis | Exponent `e` | `lpBase` | `lpSpan` | Anschlag | Scheppern | zweiter Kontakt | `outGain` |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `mallet` | 1,35 s | 0,50 | 480 Hz | 9800 Hz | 0,32 bei 2600 Hz | 0,22 | nein | 0,27 |
| `clapper` | 1,55 s | 0,44 | 720 Hz | 11 800 Hz | 0,48 bei 4200 Hz | 0,34 | ja | 0,25 |
| `muted` | 0,32 s | 0,52 | 420 Hz | 7200 Hz | 0,38 bei 2100 Hz | 0,28 | nein | 0,36 |

## Grenzen

* Der Puffer endet spätestens nach 1,45 τ. Bei langem `duration` wird die Glocke dann abgeschnitten,
  rechnerisch liegt der Grundton dort noch etwa 12,6 dB unter seinem Anfangswert. Die 30 ms lange
  Blende verdeckt den Schnitt.
* Bei `muted` endet der Puffer nach `duration`, höchstens nach 0,48 s. Ein Abdämpfen findet nicht
  statt, nur die Blende am Ende.
* Die Moden sind feste Verhältnisse, kein Modell einer bestimmten Glockenform. Der Ort des Schlags
  hat keinen Einfluss.
* Mono, kein Raum außer den vier frühen Reflexionen.
