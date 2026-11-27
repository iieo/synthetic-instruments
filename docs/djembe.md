# Djembe

Eine Bechertrommel aus Westafrika. Ein dünnes Ziegenfell ist mit Seilen sehr straff über einen geschnitzten Kelch gespannt, der sich unten zu einem engen Fuß verjüngt. Drei Grundschläge tragen jede Begleitung: Bass in der Mitte, Ton am Rand, Slap mit den Fingerspitzen.

```js
import { render } from './instruments/djembe.mjs';
const hit = render({ voice: 'slap', velocity: 0.9, tuning: 0, seed: 4 });
// Float64Array, mono, 48 kHz
```

| Parameter | Bereich | Standard | Wirkung |
| --- | --- | --- | --- |
| `voice` | `bass`, `tone`, `slap`, `muted-slap`, `flam` | `tone` | Schlag |
| `velocity` | 0,02 bis 1 | 0,8 | Handgeschwindigkeit, wirkt auf Pegel und Helligkeit |
| `tuning` | −4 bis 4 | 0 | Stimmung des Fells in Halbtönen |
| `seed` | beliebige Zahl | 1 | kleine Streuung von Schlagort, Winkel und Kontakt |

Werte außerhalb der Bereiche werden begrenzt, nicht endliche Zahlen, unbekannte Schläge und unbekannte Optionen werfen einen Fehler mit dem Namen des Parameters. Gleicher Seed ergibt identische Samples.

Demo: `node demos/djembe.mjs` schreibt `out/djembe.wav` (mono, etwa 31 s): erst jeder Schlag einzeln, dann im 12/8-Takt das Signal zum Einsatz, eine Begleitung aus Bass, Tönen und Slaps, Solophrasen mit gedämpften Slaps, Flams und leisen Zwischenschlägen und zum Schluss wieder das Signal.

## Modell

Fell, Kontakt und Abstrahlung rechnet derselbe Kern wie bei den [Congas](congas.md), dort stehen die Formeln. Was die Djembe ausmacht, ist das leichte Fell und der Kelch.

**Fell.** Ziegenhaut von 0,35 mm wiegt nur 0,45 kg/m², ein Drittel der Conga. Die mitschwingende Luft (2 ρ_Luft a / j pro Fläche) ist dagegen gleich schwer. Sie belastet die tiefen Moden deshalb stark und zieht die Reihe auseinander: ohne Korpus 232, 390, 535 und 578 Hz für (0,1), (1,1), (2,1) und (0,2), also 1 : 1,68 : 2,31 : 2,49 statt 1 : 1,59 : 2,14 : 2,30 beim leeren Fell. Radius 16,5 cm, Spannung 6150 N/m, Moden bis 5,2 kHz (259 Moden).

**Kelch als Helmholtz-Resonator.** Die Luft im Kelch (14 Liter) ist eine Feder, der Luftpfropfen im engen Fuß (Radius 6 cm, Länge 30 cm, mit Mündungskorrekturen L_eff = L + 1,45 r) eine Masse. Allein schwingen beide bei

    f_H = c / (2π) · √(S / (V L_eff)) = 79 Hz.

Im Modell steht der Resonator in derselben Steifigkeitsform wie die Rohrmoden der Conga:

    P = ρc²/V · (S_Fell − Y),   Ÿ = ω_H² (S_Fell − Y) − z Ẏ,

mit dem Volumen S_Fell, das das Fell in den Kelch drückt, und dem Volumen Y, das durch den Fuß hinausgeschoben wird. Der Druck P wirkt auf die achsensymmetrischen Moden zurück. Der Fuß ist außerdem ein beidseitig offenes Rohr, seine erste Resonanz (443 Hz) koppelt schwächer mit. Die Kopplung ist stark: Die Mode (0,1) wird von 232 auf 275 Hz gehoben, der Resonator rutscht auf 64 bis 70 Hz. Abgestrahlt wird der Fluss aus dem Fell und aus dem Fuß.

## Schläge

| Schlag | Ort | Kontakt | Hand danach |
| --- | --- | --- | --- |
| `bass` | flache Hand in der Mitte | 450 g, Fläche 5,5 cm, 5 ms | hebt ab |
| `tone` | flache Finger, Knöchellinie am Rand (0,76) | 40 g, 2 cm, 0,8 ms | hebt ab |
| `slap` | locker gespreizte Fingerspitzen bei 0,5 | 7 g, 0,9 cm, 0,28 ms, 10 m/s | Handballen liegt ab Anschlag bei 0,76 |
| `muted-slap` | wie Slap | wie Slap | Handballen drückt fester, die Finger bleiben liegen |
| `flam` | zwei Töne, die schwächere Hand 18 bis 30 ms vorher | | |

Der Bass drückt lange und breit auf die Mitte. Das regt fast nur (0,1) und damit den Kelch an: In den ersten 30 ms liegt ein Drittel der Energie unter 150 Hz, danach vier Fünftel, mit der stärksten Linie bei 64 Hz. Der Ton bringt 275 und 387 Hz, also (0,1) und (1,1). Beim Slap nimmt der aufliegende Handballen die tiefen Moden weg, drei Viertel der Energie liegen zwischen 400 Hz und 1 kHz, dazu der Knall des Kontakts um 2,6 kHz. Nach 50 ms ist der Slap um 37 dB abgeklungen, der Ton um 13 dB.

Die Spannung steigt bei einem kräftigen Schlag (Kirchhoff und Carrier, siehe Congas) mit dem Faktor g = 1, weil das leichte, straffe Fell sich stärker dehnt als dicke Rinderhaut.

## Pegel

Feste Verstärkung pro Schlag: Der lauteste von sechs Seeds über die Stimmungen −4, 0 und 4 erreicht bei velocity 1 etwa −3 dBFS, der gedämpfte Slap −4 dBFS. Eine Sicherheitsgrenze bei −0,5 dBFS greift nur, falls ein Schlag darüber käme.

## Messwerte

Sweep über alle fünf Schläge, Stimmung −4, 0 und 4, velocity 0,02, 0,3, 0,7 und 1, Seeds 1, 2, 7 und 1,5 (240 Anschläge):

| Größe | Wert |
| --- | --- |
| lautester Anschlag | −2,4 dBFS (Flam) |
| leisester Anschlag (velocity 0,02) | −46 dBFS |
| NaN oder Infinity | 0 |
| erstes und letztes Sample ungleich 0 | 0 |
| Gleichanteil | höchstens 0,04 % des Spitzenwerts |
| größter Sprung von Sample zu Sample | 0,61 (Slap mit Knall) |
| Länge | 0,2 s (gedämpfter Slap) bis 0,55 s (Ton) |
| Rechenzeit | 20 bis 50 ms pro Schlag |

Das Hörbeispiel ist 31 s lang, auf −3,0 dBFS Spitzenpegel normiert, sein Effektivwert liegt bei −30,0 dBFS.

## Quellen

- T. D. Rossing (2000): Science of Percussion Instruments. Afrikanische Trommeln, Helmholtz-Resonanz des Korpus.
- N. H. Fletcher, T. D. Rossing (1998): The Physics of Musical Instruments.
