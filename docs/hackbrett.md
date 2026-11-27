# Hackbrett

`instruments/hackbrett.mjs` ist ein Hackbrett (englisch Hammered Dulcimer). Über einen trapezförmigen Resonanzkasten laufen Chöre aus mehreren gleich gestimmten Stahlsaiten, der Spieler schlägt sie mit zwei leichten Klöppeln an. Die eine Seite der Klöppel ist blankes Holz, die andere beledert. Dämpfer gibt es nicht, jeder Ton klingt sekundenlang nach und liegt unter den folgenden.

```js
import { render, meta } from './instruments/hackbrett.mjs';
// meta.presets: ['wood', 'leather', 'tremolo'], meta.range: [43, 91]
const note = render({ midi: 71, velocity: 0.8, preset: 'wood' });             // klingt frei aus
const stopped = render({ midi: 71, velocity: 0.8, preset: 'wood', duration: 1 }); // Hand dämpft nach 1 s
```

```
node demos/hackbrett.mjs   # schreibt out/hackbrett.wav
```

## Saitenchor

Ein Chor hat im Bass (unter G3) drei, darüber vier Saiten. Jede Saite ist eine Wellenleiter-Schleife aus `instruments/strings-plucked/string.mjs` mit zwei Polarisationen: die senkrecht zum Steg schwingende gibt ihre Energie schneller an den Kasten ab (Abklingzeit 55 %) als die waagerechte. Die Saiten eines Chors sind gegeneinander um etwa 1,1 Cent gestaffelt und um ±0,4 Cent gestreut. Daraus entstehen langsame Schwebungen und der zweistufige Nachklang: erst fällt der Pegel schneller, dann klingt der Rest lange weiter (Weinreich 1977).

Die Steifigkeit der Stahlsaiten ist mit einer Kaskade von zwei Allpässen eingerechnet, die Inharmonizität ist

```
B = 6·10⁻⁵ · f0 / 300 Hz   (auf das 0,5- bis 3-Fache begrenzt)
```

Die Nachklingzeiten folgen der Tonhöhe:

```
T60 Grundton = 7,5 s · (110 Hz / f0)^0,45   (auf 0,35 bis 1,2 begrenzt)
T60 bei 3 kHz = 0,9 s · (220 Hz / f0)^0,3   (auf 0,5 bis 1,2 begrenzt)
```

## Steg und Quinte

Beim Diskant teilt ein Steg jeden Chor in zwei Teile, links davon klingt dieselbe Saite eine Quinte höher. Wird die rechte Seite angeschlagen, treibt der Steg die linke mit: eine eigene, schwach angeregte Schleife auf `1,5 · f0`. Ihre Teiltöne fallen auf den 3., 6. und 9. Teilton des angeschlagenen Tons und lassen sie länger nachklingen.

## Anschlag

Ein Klöppel trifft den Chor etwa ein Achtel der Saitenlänge neben dem Steg (`β` 0,11 bis 0,15). Am Steg kommt ein Kraftstoß an, der als halbe Sinuswelle über die Kontaktzeit `τ` modelliert ist, gefaltet mit dem Kammfilter der Anschlagstelle:

```
e(n) = p(n) − p(n − β · fs / f0),   p(n) = sin^1,5(π n / W) / W,   W = τ · fs
```

Teilton `n` bekommt damit das Gewicht `|sin(n π β)|`, der 8. Teilton fehlt fast. Die Kontaktzeit wird wie beim Klavierhammer zum Diskant hin kürzer und bei hartem Schlag kürzer, weil der Klöppel stärker zusammengedrückt wird:

| Preset | Kontaktzeit `τ` | Geräusch des Klöppels |
|---|---|---|
| `wood` | `0,2 / f0`, 0,22 bis 0,8 ms, mal `1 − 0,4 · velocity` | deutlich |
| `leather` | `0,5 / f0`, 0,4 bis 2,6 ms, mal `1 − 0,35 · velocity` | leise |
| `tremolo` | wie `wood` | wie `wood` |

Je länger die Kontaktzeit, desto früher fallen die hohen Teiltöne ab: das Holz klingt hell und klar, das Leder weich. Dazu kommt ein 1,5 ms kurzes, tiefpassgefiltertes Rauschen für den Aufschlag des Klöppels.

Beim `tremolo` wechseln sich die Hände etwa 13 Mal pro Sekunde ab, die führende Hand etwas stärker, mit kleinen Schwankungen in Zeit und Stärke. Die Schläge treffen dieselben, schon schwingenden Saiten.

## Resonanzkasten

Ein trapezförmiger Kasten mit zwei Schalllöchern: Luftmode bei 118 Hz, Plattenmoden bei 176, 232, 301, 372, 455, 560, 690 und 820 Hz, darüber ein fester Satz schwächerer Moden bis 5,2 kHz (`instruments/strings-plucked/body.mjs`). Ein Hochpass bei 70 Hz und ein Tiefpass bei 9 kHz schließen ab. Die Werte sind Größenordnungen für einen Kasten dieser Größe, keine Messung an einem bestimmten Instrument. Weil kurze Saiten bei gleichem Schlag einen spitzeren Kraftstoß geben, gleicht der Faktor `min(1, (f0 / 100 Hz)^−0,5)` die Lagen aus.

## Parameter

| Name | Bereich | Standard | Bedeutung |
|---|---|---|---|
| `midi` | 43 bis 91 | 67 | Tonhöhe, ganzzahlig |
| `velocity` | 0,02 bis 1 | 0,8 | Schlagstärke, steuert Pegel und Helligkeit |
| `duration` | 0,05 bis 30 s | frei | ohne Angabe klingt der Chor frei aus (bis 6 s), sonst dämpft die Hand nach dieser Zeit; bei `tremolo` die Länge des Wirbels (Standard 1,2 s) |
| `seed` | Zahl | 1 | Verstimmung im Chor, Anschlagstelle, Wirbel |
| `preset` | `wood`, `leather`, `tremolo` | `wood` | Klöppelseite und Spielweise |

Werte außerhalb des Bereichs werden auf den Rand gesetzt. Eine Zahl, die nicht endlich ist, oder ein unbekanntes Preset ergibt einen Fehler. Ausgabe ist mono mit 48 kHz.

## Messwerte

Jeder Halbton von 43 bis 91, Velocity 0,3, 0,8 und 1, Seeds 1 und 2, `duration` 1 s, Stimmung von 0,2 bis 0,9 s:

| Messgröße | `wood` | `leather` | `tremolo` |
|---|---|---|---|
| Lautester Ton bei Velocity 1 | −3,5 dBFS | −5,0 dBFS | −5,1 dBFS |
| Größter Sprung von Sample zu Sample | 0,37 | 0,23 | 0,22 |
| Stimmung (Mittel des Chors) | höchstens 2,4 Cent | höchstens 2,6 Cent | höchstens 2,8 Cent |
| Rechenzeit für einen Ton von 1 s | etwa 0,08 s | etwa 0,08 s | etwa 0,17 s |
| Rechenzeit frei ausklingend (6 s, G2) | etwa 0,18 s | etwa 0,17 s | etwa 0,17 s |

Erstes und letztes Sample sind exakt 0, es gibt keine nicht endlichen Werte, der Gleichanteil liegt unter 10⁻⁷. Die Abweichung der Stimmung ist die gewollte Verstimmung im Chor. Die großen Sprünge im Diskant kommen vom kurzen Holzanschlag, dessen Teiltöne bis über 6 kHz reichen.

## Grenzen

- Die Saiten eines Chors schwingen unabhängig, ihre Kopplung über den Steg ist nur über die Abklingzeiten und die Verstimmung nachgebildet.
- Andere Chöre schwingen nicht mit, nur die Quinte jenseits des Stegs.
- Ein erneuter Schlag beim Tremolo dämpft die Saite nicht kurz ab, wie es der aufliegende Klöppel täte.

## Quellen

- G. Weinreich: Coupled piano strings. JASA 62(6), 1977.
- A. Chaigne, A. Askenfelt: Numerical simulations of piano strings. JASA 95(2), 1994 (Hammeranschlag und Kontaktzeit).
- N. H. Fletcher, T. D. Rossing: The Physics of Musical Instruments. 2. Aufl., Springer 1998.
- J. O. Smith: Physical Audio Signal Processing. Online-Buch, CCRMA Stanford.
