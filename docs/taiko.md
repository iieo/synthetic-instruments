# Taiko

Japanische Trommeln mit zwei Fellen aus dicker Rinderhaut, geschlagen mit Holzstöcken (Bachi). Die Nagado-daiko ist ein ausgehöhlter Stamm aus Keyaki von 50 cm Länge, die Felle sind festgenagelt. Die Shime-daiko ist klein und flach, ihre Felle sind mit Seilen sehr straff gegeneinander geschnürt. Gespielt werden der Schlag in die Mitte (Don), der Schlag auf den Holzrand (Ka) und der Wirbel.

```js
import { render } from './instruments/taiko.mjs';
const don = render({ voice: 'nagado-don', velocity: 1, tuning: 0, seed: 1 });
const roll = render({ voice: 'shime-roll', velocity: 0.7, roll: 2 });
// Float64Array, mono, 48 kHz
```

| Parameter | Bereich | Standard | Wirkung |
| --- | --- | --- | --- |
| `voice` | `nagado-` oder `shime-` mit `don`, `ka`, `roll` | `nagado-don` | Trommel und Schlag |
| `velocity` | 0,02 bis 1 | 0,8 | Schlaggeschwindigkeit, wirkt auf Pegel, Helligkeit und Tonhöhenverlauf |
| `tuning` | −4 bis 4 | 0 | Stimmung der Felle in Halbtönen |
| `roll` | 0,5 bis 6 | 2 | Länge des Wirbels in Sekunden |
| `seed` | beliebige Zahl | 1 | kleine Streuung von Schlagort, Winkel und Kontakt |

Werte außerhalb der Bereiche werden begrenzt, nicht endliche Zahlen, unbekannte Schläge und unbekannte Optionen werfen einen Fehler mit dem Namen des Parameters. Gleicher Seed ergibt identische Samples.

Demo: `node demos/taiko.mjs` schreibt `out/taiko.wav` (mono, etwa 28 s): erst Don und Ka beider Trommeln, dann acht Takte mit 116 BPM, in denen die Shime den Grundrhythmus hält und die Nagado in Silben des Kuchi Shoga spricht (Don, Doko, Ka), am Ende ein anschwellender Wirbel in einen letzten Schlag.

## Modell

Fell, Kontakt und Abstrahlung rechnet derselbe Kern wie bei den [Congas](congas.md), dort stehen die Formeln. Neu sind der geschlossene Korpus mit zweitem Fell und der Stock.

**Fell.** Rinderhaut von 2,5 mm (Nagado, 3 kg/m²) und 1 mm (Shime, 1,3 kg/m²). Die Nagado hat 24 cm Radius bei 11700 N/m, ihre Moden ohne Korpus liegen bei 96, 156, 211 und 227 Hz für (0,1), (1,1), (2,1) und (0,2), gerechnet bis 3 kHz (262 Moden). Die Shime (13,5 cm) ist mit 19400 N/m die straffste Trommel dieses Pakets: 330, 535, 724 und 779 Hz, Moden bis 6,8 kHz.

**Geschlossener Korpus.** Beide Felle schließen dieselbe Luft ein. Ihre Moden im Korpus sind die gleichförmige Kompression (ψ = 1, ohne Masse, reine Feder) und stehende Wellen entlang des Fasses, ψ_j(x) = cos(jπx/L) bei j c / (2L): 343 und 686 Hz bei der Nagado, 1225 Hz bei der Shime. Jede steht in Steifigkeitsform

    P_j = κ_j (ψ_j(oben) S_oben + ψ_j(unten) S_unten − Y_j),   κ_0 = ρc²/V,   κ_j = 2ρc²/V,

und der Druck an jedem Fell ist Σ ψ_j P_j. Die Kompression versteift die achsensymmetrischen Moden: Bei der Nagado (100 l) steigt (0,1) von 96 auf etwa 110 Hz. Über dieselbe Luft wird das untere Fell angeregt, es ist um 4 Prozent (Nagado) bzw. 2,4 Prozent (Shime) höher gestimmt. Seine achsensymmetrischen Moden laufen im Modell mit und strahlen mit halbem Gewicht ab, weil sie nach hinten zeigen. Die beiden Felle tauschen Energie aus, der Don bekommt dadurch sein langes Nachdröhnen.

**Stock.** Ein Bachi ist ein harter Holzstab, der Kontakt hängt am Fell und an der Haut der Hand: 120 g bei bis zu 12 m/s auf der Nagado, 40 g bei 9 m/s auf der Shime, 0,6 bzw. 0,35 ms gegen eine starre Fläche. Der Stock trifft bei 0,18 bis 0,2 des Radius und wird sofort zurückgezogen.

**Tonhöhe.** Ein voller Schlag dehnt das dicke Fell (Kirchhoff und Carrier, Faktor g = 2 bei der Nagado). Der Grundton beginnt bei velocity 1 um etwa 25 Cent höher und sinkt in den ersten Zehntelsekunden auf die Stimmung, bei velocity 0,2 bleibt er praktisch stehen.

**Ka.** Der Stock trifft den Holzrand. Der Korpus ist ein Ring aus Holz (Keyaki, E = 12 GPa, Wandstärke 4 cm bei der Nagado, 2,8 cm bei der Shime). Seine Biegemoden liegen bei

    f_n = c_L h / (2π R² √12) · n (n² − 1) / √(n² + 1),

dazu je eine axiale Partnermode etwas darüber. Eine halbsinusförmige Kontaktkraft von 0,22 ms regt sie an, jede bekommt dieselbe Geschwindigkeit, und der abgestrahlte Druck wächst mit f. Dazu kommt ein kurzer Klick des Kontakts um 2,6 bis 3,2 kHz und eine leichte Berührung des Fells ganz am Rand. Der Holzring ist stark bedämpft (η = 0,03), ein Ka klingt nach 50 ms schon um 17 dB leiser.

**Wirbel.** Abwechselnde Schläge beider Hände, 13 pro Sekunde auf der Nagado, 17 auf der Shime, mit kleinen Schwankungen im Abstand. Die erste halbe Sekunde schwillt an, die zweite Hand ist etwas leiser. Weil das Modell linear ist, sobald der Stock das Fell verlassen hat, werden vier Varianten eines Schlags gerechnet und überlagert.

## Klang

| Schlag | stärkste Linien | Abklingen |
| --- | --- | --- |
| `nagado-don` | 105 bis 111 Hz, 230 Hz | nach 50 ms −10 dB, dann langsam, nach 2,5 s −60 dB |
| `shime-don` | 370 Hz | nach 50 ms −13 dB, nach 1 s −60 dB |
| `nagado-ka` | 500 Hz bis 1 kHz | nach 50 ms −17 dB |

## Pegel

Feste Verstärkung pro Schlag: Der lauteste von sechs Seeds über die Stimmungen −4, 0 und 4 erreicht bei velocity 1 etwa −3 dBFS, der Ka −5 dBFS. Eine Sicherheitsgrenze bei −0,5 dBFS greift nur, falls ein Schlag darüber käme.

## Messwerte

Sweep über alle sechs Schläge, Stimmung −4, 0 und 4, Wirbel 0,5, 2 und 6 s, velocity 0,02, 0,3, 0,7 und 1, Seeds 1, 2, 7 und 1,5 (352 Anschläge):

| Größe | Wert |
| --- | --- |
| lautester Anschlag | −1,9 dBFS (Don der Nagado bei Stimmung −4) |
| leisester Anschlag (velocity 0,02) | −51 dBFS |
| NaN oder Infinity | 0 |
| erstes und letztes Sample ungleich 0 | 0 |
| Gleichanteil | höchstens 0,02 % des Spitzenwerts |
| größter Sprung von Sample zu Sample | 0,49 (Don der Shime) |
| Länge | 1,2 s (Ka) bis 4 s (Don der tief gestimmten Nagado), Wirbel bis 8,5 s |
| Rechenzeit | 10 bis 60 ms pro Schlag, ein Wirbel bis 120 ms |

Das Hörbeispiel ist 28 s lang, auf −3,0 dBFS Spitzenpegel normiert, sein Effektivwert liegt bei −23,3 dBFS.

## Quellen

- T. D. Rossing (2000): Science of Percussion Instruments. Japanische Trommeln, Kopplung zweier Felle über die eingeschlossene Luft.
- N. H. Fletcher, T. D. Rossing (1998): The Physics of Musical Instruments. Biegeschwingungen von Ringen.
