# Surdo

Die große brasilianische Samba-Basstrommel. Ein Schlag wird aus den Moden eines kreisrunden Fells
mit fallender Tonhöhe, einem gefilterten Rauschen für Schlägel und Fell und für den Randschlag aus
festen Metallmoden gerechnet. Kein Sample.

Datei: `instruments/surdo.mjs`. Mitbenutzt werden `SR` und `rng` aus `lib/audio.mjs`. Ein eigenes
Demo-Skript gibt es nicht.

## Schnittstelle

```js
import { render, meta } from './instruments/surdo.mjs';
// meta.voices: ['open', 'muffled', 'rim', 'malletSoft', 'highOpen']
const hit = render({ voice: 'open', velocity: 0.9, seed: 1 }); // Float64Array, mono, 48 kHz
```

| Parameter | Bereich | Standard | Bedeutung |
| --- | --- | --- | --- |
| `voice` | siehe Schläge | `open` | Schlag |
| `velocity` | 0,02 bis 1 | 0,8 | Schlagstärke: Pegel, Obertöne, Tonhöhensprung, Helligkeit, Sättigung |
| `seed` | Zahl, wird abgerundet | 1 | Streuung von Stimmung, Moden, Phasen und Rauschen |

Werte außerhalb der Bereiche werden begrenzt. Eine nicht endliche `velocity` und ein unbekannter
Schlag fallen still auf den Standard zurück. Eine Stimmung, eine Haltedauer oder eine Tonhöhe gibt
es nicht, die Länge ist je Schlag fest. Gleicher Seed, gleiche Samples.

## Fell

Acht Moden mit den Verhältnissen der Besselnullstellen. Jede Mode ist ein Paar: der Hauptton mit
0,68 der Amplitude und ein leicht verschobener Partner mit 0,36 und 0,82-facher Abklingzeit. Die
Verschiebung (Spalte „Paar“) ist der Anteil, um den der Partner höher liegt, gestreut mit 0,7 bis 1,3.

| Mode | Verhältnis | Amplitude | Abklingfaktor | Paar |
| --- | --- | --- | --- | --- |
| 1 | 1 | 1 | 1 | 0,0045 |
| 2 | 1,593 | 0,44 | 0,62 | 0,006 |
| 3 | 2,136 | 0,32 | 0,44 | 0,0075 |
| 4 | 2,295 | 0,24 | 0,38 | 0,008 |
| 5 | 2,653 | 0,19 | 0,28 | 0,009 |
| 6 | 2,917 | 0,15 | 0,22 | 0,011 |
| 7 | 3,155 | 0,12 | 0,18 | 0,012 |
| 8 | 3,6 | 0,09 | 0,14 | 0,014 |

Die Grundfrequenz streut um ±0,75 %, die Obertöne zusätzlich um ±0,75 %. Ab der zweiten Mode
wächst die Amplitude mit der Schlagstärke, 0,2 + 0,8 · velocity^(0,55 + 0,32 k). Die Abklingzeit ist
τ = τ₀ · Abklingfaktor · (0,9 bis 1,1).

Ein harter Schlag spannt das Fell kurz stärker. Jede Mode startet deshalb höher und fällt zurück:

```
f(t) = f_Mode · (1 + Δ · (0,65 + 0,55 · velocity) · c · e^(−t / τ_drop))
c = 1 für die Grundmode, 0,72 für die übrigen
```

Die Moden blenden linear ein, über 4 ms + 1 ms − 2 ms · velocity, beim weichen Schlägel über
4 ms + 5 ms − 2 ms · velocity.

Dazu kommen in den ersten 36 ms ein dumpfer Schlägelanteil (Bandpass, Zeitkonstante 8,5 ms) und
ein heller Fellanteil (Bandpass, 3,2 ms), beide mit 0,35 + 0,85 · velocity.

## Randschlag

Der Schlag `rim` hat keine Fellmoden. Sechs gedämpfte Schwingungen stehen für Metallrand und
Kessel, dazu ein Knacken des Stocks (Bandpass 2,8 kHz · (0,7 + 0,55 · velocity), Zeitkonstante
2,4 ms, 18 ms lang):

| Frequenz | 142 Hz | 680 Hz | 1290 Hz | 2140 Hz | 3380 Hz | 4920 Hz |
| --- | --- | --- | --- | --- | --- | --- |
| Amplitude | 0,38 | 0,55 | 0,82 | 0,72 | 0,54 | 0,36 |
| Zeitkonstante | 140 ms | 65 ms | 48 ms | 34 ms | 24 ms | 16 ms |

Die Frequenzen streuen um ±1,25 %, die oberen Moden werden mit der Schlagstärke lauter.

## Schläge

| Schlag | f₀ | Δ | τ_drop | τ₀ | Länge | Schlägel / Fell | Tiefpass |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `open` | 62 Hz | 0,28 | 48 ms | 0,46 s | 1,05 s | 210 / 1150 Hz | 320 Hz + 2,4 kHz · v^1,35 |
| `muffled` | 76 Hz | 0,22 | 24 ms | 0,082 s | 0,30 s | 260 / 1450 Hz | 420 Hz + 2,8 kHz · v^1,35 |
| `malletSoft` | 56 Hz | 0,20 | 58 ms | 0,54 s | 1,15 s | 145 / 680 Hz | 220 Hz + 1,5 kHz · v^1,35 |
| `highOpen` | 94 Hz | 0,26 | 38 ms | 0,34 s | 0,82 s | 310 / 1650 Hz | 450 Hz + 3,4 kHz · v^1,35 |
| `rim` | (142 Hz) | 0,06 | 15 ms | 0,11 s | 0,36 s | Metallmoden | 1,6 kHz + 9,5 kHz · v^1,35 |

Die Mitten der Bandpässe für Schlägel und Fell wachsen mit der Schlagstärke (Faktor
0,8 + 0,45 · velocity und 0,7 + 0,6 · velocity). `muffled` ist der mit der Hand abgedämpfte Schlag:
kurze Moden, lauterer Anschlag.

## Ausgang

Tiefpass wie in der Tabelle (220 Hz bis 14,5 kHz), Hochpass bei 28 Hz, dann
tanh(x · (1 + 0,45 · velocity²)) für eine leichte Sättigung bei harten Schlägen. Der Pegel ist
(0,03 + 0,97 · velocity^1,35) mal einem festen Faktor je Schlag (0,42 bis 0,58). Vier frühe
Reflexionen bei 8,9, 17,3, 27,1 und 38,9 ms durch einen Tiefpass bei 2,6 kHz kommen mit 0,14 dazu.
Am Ende eine weiche Begrenzung ab 0,8, eine Einblendung über 12 Samples und eine
Kosinus-Ausblendung über 30 ms.

## Messwerte

Jeder Schlag, velocity 0,3 und 1, Seeds 1 bis 3:

| Schlag | lautester Fall bei velocity 1 | bei velocity 0,3 | größter Sprung / Spitze |
| --- | --- | --- | --- |
| `open` | −6,7 dBFS | −21,3 dBFS | 0,05 |
| `muffled` | −5,7 dBFS | −21,0 dBFS | 0,07 |
| `rim` | −7,4 dBFS | −22,5 dBFS | 0,97 |
| `malletSoft` | −6,3 dBFS | −21,0 dBFS | 0,02 |
| `highOpen` | −7,0 dBFS | −22,0 dBFS | 0,07 |

Kein ungültiger Wert, erstes und letztes Sample exakt 0, Gleichanteil höchstens 3·10⁻³ der Spitze.
Rechenzeit je Schlag höchstens etwa 60 ms.

## Grenzen

* Die Moden sind feste Sinusschwingungen mit fester Abklingzeit, keine Fellsimulation. Das zweite
  Fell und die Luft im Kessel fehlen.
* Es gibt keine Stimmung. Die Größe der Trommel steckt in den festen Grundfrequenzen der Schläge.
* Der Randschlag hat einen festen Satz Metallmoden, unabhängig von der Trommel.

## Quellen

Im Code sind keine Quellen angegeben.
