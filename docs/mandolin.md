# Mandoline

`instruments/mandolin.mjs` ist eine Mandoline mit gewölbter Fichtendecke. Sie hat vier Chöre aus je zwei Stahlsaiten, gestimmt in Quinten wie eine Violine: G3, D4, A4, E5. Gespielt wird mit einem Plektrum, das die beiden Saiten eines Chors kurz nacheinander trifft. Im Tremolo schlägt es so lange abwechselnd ab und auf, wie die Taste gehalten wird.

```js
import { render, meta } from './instruments/mandolin.mjs';
// meta.presets: ['pick', 'tremolo', 'warm'], meta.range: [55, 96]
const note = render({ midi: 74, velocity: 0.8, duration: 1.2, preset: 'tremolo', tremoloRate: 13 });
```

Saite, Anregung und Resonatorbank kommen aus `instruments/strings-plucked/`. Was Mandoline, Ukulele, Laute, zwölfsaitige Gitarre und Zither gemeinsam brauchen (mehrere Anschläge pro Saite, Abstoppen durch das Plektrum, Abstrahlung), steht in `instruments/mandolin/course.mjs`.

## Saiten und Chöre

Mensur 35 cm, Bünde bis 20. Jede Saite ist eine Wellenleiter-Schleife mit Verlust-Tiefpass, drei Allpässen für die Steifigkeit und einem Bruchteil-Allpass, der die Phasenverzögerung der ganzen Schleife bei `f0` exakt auf `SR / f0` bringt (siehe `plucked-strings.md`). Jede Saite schwingt in zwei Polarisationen mit 0,3 bis 0,7 Cent Abstand.

Die Steifigkeit folgt aus `B = π³ E d⁴ / (64 T L²)` mit einem leichten Mandolinensatz auf der kurzen Mensur: `B` der leeren Saiten 8·10⁻⁵ (G, umsponnen), 9·10⁻⁵ (D, umsponnen), 1,4·10⁻⁴ (A) und 6·10⁻⁵ (E). Gegriffen wächst `B` mit `2^(2·Bund/12)`.

Die beiden Saiten eines Chors sind um 0,4 bis 1,4 Cent gegeneinander verstimmt, symmetrisch um den Sollton. Das Plektrum erreicht die zweite Saite 1,5 bis 4 ms nach der ersten, bei leisem Anschlag später, weil die Hand langsamer ist. Beide Effekte zusammen geben das leichte Schweben und den doppelten Einsatz, an dem man eine Mandoline erkennt.

Abklingzeiten: T60 beim Grundton 4 s bei 196 Hz und 2,5 s bei 660 Hz, bei 3,5 kHz 1,0 bis 0,8 s, je Ton ±8 % gestreut. Die Polarisation senkrecht zur Decke klingt in 55 % dieser Zeit ab und trägt den größten Teil des Klangs, der Ton fällt deshalb erst schnell und klingt dann leise nach. Die Mandoline klingt damit deutlich kürzer als eine Gitarre, deshalb das Tremolo für lange Töne. Nach `duration` legt der Spieler die Hand auf: zusätzlicher Verlust mit T60 0,1 s, danach 0,3 s Ausklang.

## Anschlag und Tremolo

Jeder Anschlag lenkt die Saite zu einem Dreieck aus, dessen Spitze 7 cm vor dem Steg liegt (`warm`: 12 cm), je Anschlag ±10 % gestreut. Die Steigung dieses Dreiecks geht als eine Periode Rechteck in die Schleife, geglättet über die Kontaktbreite des Plektrums: 2 mm bei `pick`, 2,5 mm bei `tremolo`, 5 mm bei `warm`, bei leisem Anschlag jeweils bis doppelt so breit. Aus der Breite wird über die Wellengeschwindigkeit `c = 2 L f0` eine Zeit. Das Abgleiten des Plektrums gibt 2,5 ms bandpassgefiltertes Rauschen (3,8 bis 5,3 kHz) direkt auf den Steg.

Im Tremolo kommen die Anschläge mit `tremoloRate` pro Sekunde (Standard 13), jeder Abstand um ±6 % gestreut, abwechselnd ab und auf. Ein Aufschlag lenkt die Saite in die Gegenrichtung aus, die Anregung hat also das umgekehrte Vorzeichen. Abschläge sind etwas lauter (0,8) als Aufschläge (0,66), dazu ±10 % Streuung. Bevor das Plektrum die Saite neu auslenkt, hält es sie kurz fest. Das bildet ein Einbruch in der Schleifenverstärkung nach:

```
m[n] = keep^w(n),   w(n) = 1/2 − 1/2 · cos(2π (n + 1/2) / (2P)),   n = 0 … 2P − 1
```

`P = SR / f0` ist eine Periode, `keep = 0,3`. Das Fenster ist zwei Perioden lang, und weil sich `w(n) + w(n + P) = 1` ergibt, passiert jedes Sample der Verzögerungsleitung das Fenster zweimal mit Gewichten, die sich zu eins addieren. Die ganze Saite behält so 30 % ihrer Bewegung, ohne dass ein Sprung in der Ausgabe entsteht. Der neue Anschlag addiert sich zu diesem Rest.

## Korpus

Gewölbte Decke über flacher Zarge. Die Lage der Moden ist geschätzt: der Korpus ist viel kleiner als bei einer Gitarre, deshalb liegt die Luftmode fast eine Oktave höher. Die Stegkraft treibt eine Parallelbank aus Zwei-Pol-Resonatoren: die Luftmode bei 290 Hz (Q 14), Deckenmoden bei 440, 560, 760, 990 und 1250 Hz, darüber ein fester, pseudozufälliger Satz schwächerer Plattenmoden von 1,35 bis 7,5 kHz. Dazu 40 % der Stegkraft direkt. Unter der Luftmode strahlt der Korpus kaum ab: Hochpass zweiter Ordnung bei 170 Hz. Die Decke wirkt im Mittenbereich wie ein kleiner Kolben, dessen Schalldruck mit der Frequenz steigt: Hochpass erster Ordnung bei 1,1 kHz. Zum Schluss ein Tiefpass bei 9 kHz, bei `warm` bei 4,2 kHz.

## Presets

| Preset | Anschlag | Charakter |
|---|---|---|
| `pick` | Ein Abschlag, Plektrum 7 cm vor dem Steg | Hell und knapp, der typische Einzelton |
| `tremolo` | Ab und auf mit `tremoloRate` pro Sekunde, solange `duration` läuft | Ein gehaltener, flirrender Ton |
| `warm` | Plektrum über dem Griffbrettende, weicher Anschlag | Runder, weniger Obertöne, für Begleitung |

## Parameter

| Name | Bereich | Standard | Bedeutung |
|---|---|---|---|
| `midi` | 55 bis 96 | 69 | Tonhöhe, auch gebrochen |
| `velocity` | 0,05 bis 1 | 0,8 | Anschlagstärke, steuert Pegel, Helligkeit und Abstand der beiden Saiten |
| `duration` | 0 bis 30 s | 1 | Zeit bis zum Abdämpfen, beim Tremolo auch die Dauer des Tremolos |
| `seed` | Zahl | 1 | Streuung von Stimmung (±0,5 Cent), Chorverstimmung, Zupfstelle, Kontaktbreite, Abklingzeit, Tremolo-Rhythmus |
| `preset` | `pick`, `tremolo`, `warm` | `pick` | Anschlag |
| `tremoloRate` | 4 bis 20 | 13 | Anschläge pro Sekunde im Tremolo |
| `pluckPosition` | 0,02 bis 0,98 | aus dem Preset | Zupfstelle als Anteil der Länge vom Steg, über 0,5 wie `1 - x` |
| `string` | 0 bis 3 | höchster passender Chor | Chor 0 (G) bis 3 (E), Bund 0 bis 20 |

Werte außerhalb des Bereichs werden auf den Rand gesetzt. Ein Wert, der keine endliche Zahl ist, ein unbekanntes Preset oder ein Chor, auf dem der Ton nicht liegt, ergeben einen Fehler mit dem Namen des Parameters. Ausgabe ist mono mit 48 kHz.

## Messwerte

Gemessen über jeden Halbton jedes Presets mit drei Seeds und Velocity 0,3 und 1, Notenlänge 1,5 s (756 Töne). Die Stimmung ist die Spektralspitze des Grundtons zwischen 0,1 und 1,4 s (Blackman-Harris-Fenster), bei Velocity 1 mit zwei Seeds je Halbton.

| Messgröße | Ergebnis |
|---|---|
| Lautester Ton bei Velocity 1 | `pick` −3,0, `tremolo` −3,0, `warm` −3,0 dBFS |
| Lautester Ton mit Standardeinstellungen (Velocity 0,8, Seed 1) | −5,2 bis −5,8 dBFS je Preset |
| Stimmung | `pick` höchstens 3,7 Cent (95 % unter 2,2), `warm` höchstens 4,7 Cent (95 % unter 2,4). Die Ausreißer kommen vom Schweben der beiden Saiten im Chor: der zweite Teilton liegt bei denselben Tönen innerhalb von 1,4 Cent |
| Größter Sprung von Sample zu Sample | 0,28 |
| Nicht endliche Werte | keine |
| Erstes und letztes Sample | exakt 0 |
| Gleichanteil | höchstens 2·10⁻⁵ |
| Rechenzeit für einen 1 s langen Ton | 26 bis 63 ms |
| Hörbeispiel `demos/mandolin.mjs` | 33,7 s, Spitze −3,0 dBFS, RMS −22,1 dBFS |

## Grenzen

- Die Saiten eines Chors sind nicht über den Steg gekoppelt. Sie klingen unabhängig ab, das Schweben kommt nur aus der Verstimmung.
- Das Plektrum ist kein Kontaktmodell. Abstoppen und neuer Anschlag sind ein Einbruch der Schleifenverstärkung plus eine neue Dreiecksauslenkung.
- Keine Doppelgriffe in einem Aufruf. Akkorde entstehen aus mehreren Tönen auf verschiedenen Chören.

## Quellen

- N. H. Fletcher, T. D. Rossing: The Physics of Musical Instruments. 2. Aufl., Springer 1998.
- J. O. Smith: Physical Audio Signal Processing. Online-Buch, CCRMA Stanford.
- T. I. Laakso, V. Välimäki, M. Karjalainen, U. K. Laine: Splitting the unit delay. IEEE Signal Processing Magazine 13(1), 1996.
