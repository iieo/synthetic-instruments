# Bongos

Zwei kleine Trommeln aus Kuba, mit einem Holzsteg verbunden und zwischen den Knien gehalten. Die kleinere heißt Macho (7 Zoll), die größere Hembra (8½ Zoll). Beide tragen ein dünnes Fell aus Rinderhaut auf einem kurzen Korpus, der unten offen ist. Gespielt wird mit den Fingern, meist im Martillo, dem durchlaufenden Achtelmuster aus Zeigefinger und Daumen mit offenen Tönen auf der Vier.

```js
import { render } from './instruments/bongos.mjs';
const hit = render({ voice: 'macho-open', velocity: 0.85, tuning: 0, seed: 2 });
// Float64Array, mono, 48 kHz
```

| Parameter | Bereich | Standard | Wirkung |
| --- | --- | --- | --- |
| `voice` | `macho-` oder `hembra-` mit `open`, `slap`, `tip`, `muffled` | `macho-open` | Trommel und Schlag |
| `velocity` | 0,02 bis 1 | 0,8 | Fingergeschwindigkeit, wirkt auf Pegel und Helligkeit |
| `tuning` | −4 bis 4 | 0 | Stimmung beider Felle in Halbtönen |
| `seed` | beliebige Zahl | 1 | kleine Streuung von Schlagort, Winkel und Kontakt |

Werte außerhalb der Bereiche werden begrenzt, nicht endliche Zahlen, unbekannte Schläge und unbekannte Optionen werfen einen Fehler mit dem Namen des Parameters. Gleicher Seed ergibt identische Samples.

Demo: `node demos/bongos.mjs` schreibt `out/bongos.wav` (mono, etwa 29 s): erst die Schläge einzeln, dann zwölf Takte Martillo mit 108 BPM, mit Slaps und Antworten der Hembra, am Ende ein kurzer Fill.

## Modell

Fell, Kontakt, Luft im Korpus und Abstrahlung rechnet derselbe Kern wie bei den [Congas](congas.md), dort stehen die Formeln. Die Bongos unterscheiden sich in den Maßen:

| | Macho | Hembra |
| --- | --- | --- |
| Radius | 8,9 cm | 10,8 cm |
| Fell | 0,7 mm, 0,85 kg/m² | 0,7 mm, 0,85 kg/m² |
| Spannung | 11200 N/m | 9340 N/m |
| (0,1), (1,1), (2,1), (0,2) ohne Korpus | 470, 763, 1031, 1110 Hz | 350, 570, 772, 831 Hz |
| Korpus | 14 cm lang, 2,9 l | 14,5 cm lang, 4,5 l |
| erste Rohrresonanz | 471 Hz | 438 Hz |
| Moden bis | 9 kHz (202 Moden) | 7,3 kHz (238 Moden) |

Weil der Korpus so kurz ist, liegt die erste Viertelwellen-Resonanz der Luft (f = c / (4 L_eff)) nicht unter dem Fell wie bei der Conga, sondern mitten zwischen seinen tiefen Moden. Sie koppelt mit der Mode (0,1) und verschiebt beide. Im Klang liegt der offene Ton des Macho bei 580 Hz, der der Hembra bei 510 Hz.

Die Felle sind leicht und straff, die Finger leicht. Ein Kontakt dauert deshalb nur 0,2 bis 0,5 ms, und die Abklingzeiten sind kurz: Der offene Ton des Macho fällt in 50 ms um 16 dB.

## Schläge

| Schlag | Ort | Kontakt | Hand danach |
| --- | --- | --- | --- |
| `open` | Zeige- und Mittelfinger nahe am Rand (0,8 des Radius) | 12 g, 0,5 ms, 7 m/s | hebt ab |
| `slap` | gekrümmte Fingerspitzen bei 0,5 | 6 g, 0,25 ms, 9 m/s | Daumenseite liegt ab Anschlag am Rand gegenüber, die Finger bleiben kurz liegen |
| `tip` | eine Fingerspitze in der Mitte | 6 g, 0,4 ms, 4 m/s | bleibt liegen |
| `muffled` | Finger nahe am Rand | 12 g, 0,5 ms | der Daumen liegt schon auf dem Fell |

Der Slap hat mit 3,2 kHz das hellste Kontaktgeräusch, dazu dämpft die aufliegende Hand die tiefen Moden: Knapp ein Drittel der Energie der ersten 30 ms liegt über 1 kHz, nach 50 ms ist er um mehr als 50 dB abgeklungen. In der Mitte (`tip`) werden nur achsensymmetrische Moden angeregt, und der liegende Finger nimmt sie sofort wieder weg, das gibt das kurze Ticken zwischen den offenen Tönen.

## Pegel

Feste Verstärkung pro Schlag: Der lauteste von sechs Seeds über die Stimmungen −4, 0 und 4 erreicht bei velocity 1 etwa −3 dBFS (gedämpft −5, Fingerspitze −7 dBFS). Eine Sicherheitsgrenze bei −0,5 dBFS greift nur, falls ein Schlag darüber käme.

## Messwerte

Sweep über alle acht Schläge, Stimmung −4, 0 und 4, velocity 0,02, 0,3, 0,7 und 1, Seeds 1, 2, 7 und 1,5 (384 Anschläge):

| Größe | Wert |
| --- | --- |
| lautester Anschlag | −1,7 dBFS (Slap der Hembra mit starkem Kontaktgeräusch) |
| leisester Anschlag (velocity 0,02) | −41 dBFS |
| NaN oder Infinity | 0 |
| erstes und letztes Sample ungleich 0 | 0 |
| Gleichanteil | höchstens 0,04 % des Spitzenwerts |
| größter Sprung von Sample zu Sample | 0,31 (Slap) |
| Länge | 0,1 s (gedämpft) bis 0,35 s (offen) |
| Rechenzeit | 5 bis 30 ms pro Schlag |

Das Hörbeispiel ist 29 s lang, auf −3,0 dBFS Spitzenpegel normiert, sein Effektivwert liegt bei −30,8 dBFS.

## Quellen

- T. D. Rossing (2000): Science of Percussion Instruments.
- N. H. Fletcher, T. D. Rossing (1998): The Physics of Musical Instruments.
