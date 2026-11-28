# Cabasa und Güiro

`instruments/cabasa.mjs` enthält zwei Schrapinstrumente der Latin-Percussion. Die Cabasa ist ein
geriffelter Zylinder mit Ketten aus Stahlperlen, die Afuche ihre Bauform aus Metall. Der Güiro ist
ein gekerbter, hohler Kürbis, über den ein Holzstab gezogen wird. Beide entstehen aus einer Folge
kurzer Impulse plus Rauschen, die durch eine Bank von Bandpässen für den Körper laufen. Kein Sample.

Datei: `instruments/cabasa.mjs`, mitbenutzt werden `SR` und `rng` aus `lib/audio.mjs`. Eine eigene
Demo gibt es nicht.

## Schnittstelle

```js
import { render, meta } from './instruments/cabasa.mjs';
// meta.voices: ['shake', 'twist', 'accent', 'guiroLong', 'guiroShort', 'afuche']
render({ voice: 'shake', velocity: 0.8, seed: 1 }); // Float64Array, mono, 48 kHz
```

| Parameter | Bereich | Standard | Bedeutung |
| --- | --- | --- | --- |
| `voice` | `shake`, `twist`, `accent`, `guiroLong`, `guiroShort`, `afuche` | `shake` | Instrument und Spielweise |
| `velocity` | 0,02 bis 1 | 0,8 | Pegel, Helligkeit, Zahl der Perlenimpulse, Tempo des Güiro |
| `seed` | Zahl | 1 | Lage der Impulse, Rauschen, Lage der Körperresonanzen |

Eine Tonhöhe gibt es nicht. Eine unbekannte Spielweise wird durch `shake` ersetzt, ein nicht
endlicher `velocity` durch 0,8. Es gibt keine Fehlermeldung. Der Zufallsgenerator wird aus `⌊seed⌋`
und der Spielweise gebildet, gleiche Parameter ergeben dieselben Samples.

## Cabasa

Ein Ereignis dauert `lenSec` und folgt einer Hüllkurve `env(u)` über die normierte Zeit u von 0 bis 1.

* Perlen: `lenSec · density · (0,75 + 0,5 · velocity)` Impulse an gleichverteilt zufälligen Stellen.
  Jeder Impuls hat die Höhe `env(u) · (0,35 + 0,95 · r^1,4)`, ein zufälliges Vorzeichen und ist drei
  Samples lang (1, −0,55, 0,22), also ein winziger gedämpfter Klick. Wo die Hüllkurve unter 0,01
  liegt, fällt der Impuls weg.
* Reibung: dazu weißes Rauschen mit dem Pegel `0,22 · env(u)`.
* Körper: fünf parallele Bandpässe bei 680 bis 760 Hz (Q 4,5, Gewicht 0,18), 2850 bis 3030 Hz (Q 5,2,
  0,42), 4700 bis 4960 Hz (Q 4,6, 0,65), 6900 bis 7240 Hz (Q 3,8, 0,78) und 9600 bis 10 050 Hz (Q 3,2,
  0,62). Die genaue Lage hängt vom Seed ab. Das Gewicht liegt in den Höhen, wie bei Stahl.
* Danach Tiefpass bei `2400 + 12 500 · velocity^1,3` Hz (begrenzt auf 2400 bis 15 800 Hz), Hochpass
  bei 280 Hz und der Pegel `(0,04 + 0,96 · velocity^1,2) · gain`.

| Spielweise | Länge | Dichte (Impulse/s) | `gain` | Hüllkurve |
| --- | --- | --- | --- | --- |
| `shake` | 0,42 s | 1150 | 3,4 | `sin(π u / 0,88)^1,2 · (0,68 + 0,32 sin(3,1 π u))`, ab u = 0,88 still |
| `twist` | 0,56 s | 1450 | 3,0 | Anstieg bis u = 0,14, Abfall von 0,58 bis 0,92, leicht gewellt mit `sin(26 u)` |
| `accent` | 0,24 s | 1850 | 3,8 | Anstieg bis u = 0,06, dann `e^(−5,2 u)`, ab u = 0,82 still |
| `afuche` | 0,48 s | 1400 | 3,4 | zwei Bewegungen: ein leichtes Ziehen bis u = 0,3 (Höhe 0,48), dann die volle Drehung von 0,26 bis 0,9 |

## Güiro

* Kerben: Der Stab trifft die Kerben in einem Tempo, das über das Ereignis von `startRate` auf
  `endRate` Kerben pro Sekunde steigt (Smoothstep), mit einer Streuung von ±14 % je Abstand. Die
  Strichbewegung beginnt nach 4 ms und endet 45 ms vor Schluss. Jede Kerbe ist ein 18 Samples langer
  Impuls `e^(−j / 4,2) · cos(0,95 j)` mit ±15 % Zufall je Sample, Höhe `env · (0,72 + 0,52 · r)`,
  wobei `env = sin(π · (0,96 u + 0,02))^0,55`.
* Reibung: weißes Rauschen mit `0,09 · sin(π u)^0,7` über die Strichdauer.
* Körper: fünf parallele Bandpässe für Hohlraum und Holz bei 440 bis 470 Hz (Q 6,5, Gewicht 0,45),
  860 bis 915 Hz (Q 7,2, 0,72), 1480 bis 1570 Hz (Q 6, 0,85), 2380 bis 2500 Hz (Q 5,2, 0,74) und 3650
  bis 3830 Hz (Q 4,4, 0,48).
* Danach Tiefpass bei `1800 + 11 200 · velocity^1,35` Hz (begrenzt auf 1800 bis 14 800 Hz), Hochpass
  bei 160 Hz und der Pegel `(0,04 + 0,96 · velocity^1,3) · gain`.

| Spielweise | Länge | `startRate` | `endRate` | `gain` |
| --- | --- | --- | --- | --- |
| `guiroLong` | 0,6 s | 56 + 10 · velocity | 112 + 18 · velocity | 5,2 |
| `guiroShort` | 0,24 s | 88 + 14 · velocity | 148 + 20 · velocity | 5,5 |

Ein kräftigerer Strich ist also auch schneller.

## Ausgang

Vier frühe Reflexionen (5,9, 12,3, 19,7 und 28,9 ms, Gewichte 0,34, 0,24, 0,16 und 0,1) durch einen
Tiefpass bei 6,8 kHz, Anteil 0,14. Eine weiche Begrenzung setzt über 0,78 ein und hält unter 0,9.
Die ersten 10 Samples werden linear eingeblendet, die letzten 24 ms mit einer Hann-Flanke
ausgeblendet. Das erste Sample ist 0.

## Grenzen

* Die Perlen sind kein physikalisches Modell. Sie sind zufällig verteilte Klicks, deren Dichte und
  Höhe einer festen Hüllkurve folgen, ohne Bewegung der Kette.
* Länge und Form jeder Spielweise sind fest. Ein längeres Schütteln oder ein Strich mit eigener
  Dauer ist nicht vorgesehen.
* Beim Güiro gibt es nur den Strich in eine Richtung, kein Hin und Her.
* Mono, kein Raum außer den vier frühen Reflexionen.
