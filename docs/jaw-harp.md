# Maultrommel

`instruments/jaw-harp.mjs` ist eine Maultrommel: ein Rahmen aus Metall mit einer Stahlzunge, die einseitig eingespannt ist und mit sehr wenig Spiel durch einen Schlitz im Rahmen schwingt. Der Rahmen wird an die leicht geöffneten Zähne gehalten, der Finger reißt das freie Ende der Zunge an. Die Zunge hat einen festen Grundton. Melodien entstehen im Mund: Zunge, Kiefer und Lippen verändern den Mundraum, und der hebt jeweils einen anderen Oberton des Grundtons hervor.

```js
import { render, meta } from './instruments/jaw-harp.mjs';
// meta.presets: ['drone', 'wow', 'yoi', 'twang'], meta.range: [36, 57]
const wow = render({ midi: 45, preset: 'wow', duration: 1.5 });
const melodyNote = render({ midi: 45, harmonic: 9, duration: 0.4 });
```

## Was `midi` bedeutet

`midi` ist die Stimmung der Maultrommel selbst, also der Grundton der Zunge, von C2 bis A3 (65 bis 220 Hz). Echte Maultrommeln liegen in diesem Bereich. Die Tonhöhe bleibt während des Tons gleich. Welche Obertöne hervortreten, wählt der Mundraum: entweder als Vokalfolge des Presets oder fest über `harmonic`, die Nummer des Teiltons (6 heißt sechsfache Grundfrequenz). So spielt man auf der Tastatur wie mit einem Satz verschieden gestimmter Maultrommeln, und Melodien über einer Trommel entstehen mit `harmonic`.

Die andere Möglichkeit wäre gewesen, mit `midi` den Teilton zu wählen. Dann müsste jede Taste auf den nächstliegenden Teilton gerundet werden; der siebte liegt 31 Cent, der elfte 49 Cent neben der gleichstufigen Taste. Die Tastatur hätte also kaum noch zu den Tönen gepasst.

## Zunge

Die Zunge ist ein eingespannter Balken. Seine Biegemoden liegen bei

```
f_n / f_1 = (β_n L)² / (β_1 L)² = 1 : 6,267 : 17,55
```

Gerechnet werden die erste Mode mit dem Grundton und ein kleiner Anteil der zweiten (4 % der Amplitude, bei `twang` 12 %), die viermal so schnell abklingt. Die Auslenkung der Spitze in Einheiten des Spiels `w` zwischen Zunge und Schlitz ist

```
x(t) = A · e^(-d t) · cos(2π f0 t) + a_2 · e^(-4 d t) · sin(2π · 6,267 f0 t + φ)
A = 4 + 12 · velocity,   d = ln(1000) / T60,   T60 = 5 s · (110 Hz / f0)^0,3
```

Nach `duration` hält der Finger die Zunge an, sie klingt dann mit 30 ms Zeitkonstante aus.

## Schlitz als Kolben

Solange die Zunge im Schlitz steckt, schiebt sie Luft wie ein Kolben vor sich her. Ist sie draußen, strömt die Luft an ihr vorbei. Das verschobene Volumen ist

```
G(x) = erf(x - x0),   x0 = 0,6
```

und der Fluss `u = dG/dt`. Weil die Zunge nur beim Durchgang durch den Schlitz Luft schiebt, ist `u` eine Folge kurzer Pulse, zwei pro Periode, und das Spektrum reicht weit hinauf. Die Zunge ruht nicht genau in der Mitte des Schlitzes (`x0`), deshalb sind die beiden Pulse verschieden und es gibt auch gerade Teiltöne. Je größer die Auslenkung, desto kürzer der Durchgang und desto heller der Klang. Wenn die Zunge abklingt, werden die Pulse breiter, bis sie nur noch knapp aus dem Schlitz herauskommt und vor allem der Grundton bleibt.

Gerechnet wird mit vierfacher Abtastrate (192 kHz), danach dezimiert mit einem Kaiser-Tiefpass.

## Mundraum

Der Fluss läuft durch zwei bewegliche Resonanzen in Reihe, Zustandsvariablenfilter mit Anhebung um 22 dB (erste) und 12 dB (zweite):

```
y = x + (10^(22/20) - 1) · k · bp_1(x)       dann dasselbe mit der zweiten Resonanz, 12 dB
```

mit `k = 1 / Q`. Die Frequenzen folgen Stützpunkten über die Notenlänge, zwischen ihnen logarithmisch mit Kosinusform verbunden:

| Preset | Mundform | Erste / zweite Resonanz (Hz) | Güte |
|---|---|---|---|
| `drone` | gleichbleibend „o“ | 620 / 1100 | 14 |
| `wow` | „u“, bis 35 % der Länge auf „a“, ab 70 % zurück | 420 / 900, dann 1050 / 1500 | 14 |
| `yoi` | „i“, bei 20 % „o“, ab 55 % zurück auf „i“ | 1700 / 2500, dann 560 / 1000 | 14 |
| `twang` | weit offen, mehr zweite Zungenmode | 1250 / 2100 | 8 |

Mit `harmonic = h` steht die erste Resonanz fest auf `h · f0` (höchstens 3,5 kHz), die zweite auf dem 1,6-fachen, mindestens 1,8 kHz. Gemessen an einer Trommel in A2: `drone` hebt den 6. Teilton hervor, `wow` wandert vom 4. bis zum 10. und zurück, `harmonic: 7` hält den 7. Teilton, bis die Zunge nach gut einer Sekunde zu schwach für die Pulse wird.

Aus den Lippen strahlt der Druck ab, der der Änderung des Flusses folgt, also noch eine Ableitung. Dazu ein kurzer Klick des Fingers an der Zunge (2 ms Rauschen bei 2,5 bis 3,5 kHz), ein Hochpass bei 50 Hz und ein Tiefpass bei 5 kHz für die Dämpfung im Mund.

## Parameter

| Name | Bereich | Standard | Bedeutung |
|---|---|---|---|
| `midi` | 36 bis 57 | 45 | Stimmung der Maultrommel, auch gebrochen |
| `velocity` | 0,05 bis 1 | 0,8 | Anreißstärke, steuert Auslenkung, Helligkeit und Länge |
| `duration` | 0,05 bis 30 s | 1,5 | Zeit bis der Finger die Zunge anhält, danach 0,25 s Ausklang |
| `seed` | Zahl | 1 | Streuung von Stimmung (±0,8 Cent), Abklingzeit, Phase der zweiten Mode |
| `preset` | `drone`, `wow`, `yoi`, `twang` | `wow` | Mundbewegung |
| `harmonic` | 2 bis 16 | ohne | Teiltonnummer, auf die der Mund fest eingestellt ist; ohne Wert gilt das Preset |

Werte außerhalb des Bereichs werden auf den Rand gesetzt, `harmonic` wird auf eine ganze Zahl gerundet. Ein Wert, der keine endliche Zahl ist, oder ein unbekanntes Preset ergeben einen Fehler mit dem Namen des Parameters. Ausgabe ist mono mit 48 kHz.

## Messwerte

Gemessen über alle vier Presets, jeden zweiten Halbton von 36 bis 56, Velocity 0,2, 0,6 und 1, zwei Seeds, ohne `harmonic` und mit `harmonic` 4, 8 und 16 (1056 Töne):

| Messgröße | Ergebnis |
|---|---|
| Lautester Ton bei Velocity 1 | −3,0 dBFS je Preset |
| Lautester Ton mit Standardeinstellungen (Velocity 0,8, jeder Halbton) | `drone` −5,2, `wow` −6,1, `yoi` −5,0, `twang` −4,0 dBFS |
| Velocity 0,2 / 0,6 / 1 bei A2, `drone` | Spitze −16, −11, −6 dBFS |
| Größter Sprung von Sample zu Sample | 0,39 |
| Nicht endliche Werte | keine |
| Erstes und letztes Sample | exakt 0 |
| Gleichanteil | höchstens 2·10⁻⁷ |
| Stimmung des Grundtons (Spektralspitze 0,25 bis 1 s, jeder Halbton, drei Seeds, 264 Töne) | höchstens 1,3 Cent |
| Rechenzeit für einen 1 s langen Ton | 0,08 s |
| Hörbeispiel `demos/jaw-harp.mjs` | −20,2 LUFS, Spitze −3,0 dBFS |

Ein Pegelausgleich hält die Spitze bei −3 dBFS: steht der Mund fest auf einem hohen Teilton einer tiefen Trommel, schaukelt sich die Resonanz bis zu 6 dB höher auf als bei den Vokalfolgen, und nur solche Töne werden im Ganzen leiser gestellt.

## Grenzen

- Der Mundraum ist nur durch zwei Resonanzen beschrieben. Atem, der durch die Zunge gedrückt oder gezogen wird, fehlt.
- Die Bewegung der Zunge ist vorgegeben und wird vom Luftdruck im Mund nicht beeinflusst.
- Ein Rhythmus aus vielen Anrissen entsteht durch mehrere Aufrufe; ein neuer Anriss setzt dabei nicht auf der noch schwingenden Zunge auf.

## Quellen

- N. H. Fletcher, T. D. Rossing: The Physics of Musical Instruments. 2. Aufl., Springer 1998 (Biegeschwingungen eingespannter Stäbe, Zungen).
- J. Sundberg: The Science of the Singing Voice. Northern Illinois University Press 1987 (Formanten der Vokale).
- M. Abramowitz, I. A. Stegun: Handbook of Mathematical Functions. Dover 1965, Formel 7.1.26 (Fehlerfunktion).
