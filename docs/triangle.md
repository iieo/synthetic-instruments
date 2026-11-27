# Triangel

`instruments/triangle.mjs` erzeugt eine Triangel: einen runden Stahlstab, zu einem offenen Dreieck
gebogen, an einer Schlaufe aufgehängt und mit einem Stahlstab angeschlagen. Die Triangel hat keine
bestimmte Tonhöhe. Gespielt wird sie über Pads. Demo: `node demos/triangle.mjs` schreibt
`out/triangle.wav`.

```js
import { render } from './instruments/triangle.mjs';
const a = render({ preset: 'open', velocity: 0.8 });          // Float64Array, mono, 48 kHz
const b = render({ preset: 'roll', velocity: 0.6, roll: 2.5 });
```

## Schnittstelle

| Parameter | Bereich | Bedeutung |
| --- | --- | --- |
| `preset` | `open`, `muted`, `roll`, `small`, `large` | Pad, siehe unten |
| `velocity` | 0,02 bis 1 | Geschwindigkeit des Schlagstabs, `0,3 + 2,7 · velocity` m/s |
| `roll` | 0,2 bis 8 s, Standard 1,5 | Länge des Wirbels, nur bei `roll` |
| `seed` | beliebige Zahl | Anschlagstelle, Aufspaltung der Polarisationen, Zeitpunkte im Wirbel |

Werte außerhalb der Bereiche werden auf die Grenze gesetzt. NaN, unendliche Werte, Text statt einer
Zahl und unbekannte Pads werfen einen Fehler mit klarer Meldung.

| Pad | Stab | Spielweise |
| --- | --- | --- |
| `open` | 57 cm abgewickelt, 9,5 mm | ein Schlag von außen auf die Grundseite, frei ausklingend |
| `muted` | wie `open` | die Hand umfasst die Triangel, nur ein kurzes „Ting“ bleibt |
| `roll` | wie `open` | Wirbel innen in der oberen Ecke, abwechselnd an beiden Seiten |
| `small` | 42 cm, 8 mm | wie `open` |
| `large` | 78 cm, 12 mm | wie `open` |

## Stab

Die Biegungen ändern die Biegemoden eines dünnen Stabs kaum, deshalb wird er als gerader Balken mit
freien Enden gerechnet. Nach Euler-Bernoulli mit Timoshenko-Korrektur für Schub und Drehträgheit:

```
f_EB = βn² / (2π L²) · c_L · rg,      βn L = 4,730; 7,853; 10,996; ... ; (2n+3)π/2 ab n = 8
f    = f_EB / √(1 + (k rg)² (1 + E / (κ G))),   k = βn / L,  rg = d / 4,  κ = 0,9
```

mit `c_L = √(E/ρ)` für Stahl (E = 200 GPa, ρ = 7850 kg/m³, ν = 0,29). Die tiefste Mode liegt bei
131 Hz (Standard), 204 Hz (klein) und 89 Hz (groß). Bis 16 kHz gibt es 13 bis 20 Moden je Richtung.

Ein runder Stab schwingt in der Ebene des Dreiecks und quer dazu gleich. Die Ecken koppeln aber beide
Richtungen und verschieben die Moden in der Ebene um 1,2 bis 4,2 % (Zufall je Seed). Aus jedem
Teilton werden so zwei eng benachbarte, die gegeneinander schweben. Zusammen mit den unharmonischen
Verhältnissen 1 : 2,76 : 5,40 : 8,93 ... verwischt das jede Tonhöhe.

Die Amplitude einer Mode ist die Eigenform am Anschlagort, mal dem Anteil der Schlagrichtung: Ein Schlag
von außen auf die Grundseite (bei 0,82 der abgewickelten Länge, die Lücke liegt an beiden Enden, die
Aufhängung bei einem Drittel) trifft die Bewegung in der Ebene voll und die quer dazu mit 0,3. Der
Wirbel trifft innen beide Seiten der oberen Ecke (bei 0,27 und 0,40) fast nur in der Ebene.

## Dämpfung und Abstrahlung

Stahl dämpft sehr wenig. Verlustfaktor und Nachklingzeit:

```
η = 6·10⁻⁵ + 3·10⁻⁵ · √(f / 1 kHz),   T60 = min(9 s, 2,2 / (f η))
```

Die Grenze von 9 s steht für Luftreibung und die Schlaufe. Ein dünner Stab strahlt tiefe Moden
schlecht ab (er ist ein kleiner Dipol), seine Abstrahlung wächst mit `(f / (f + 1800 Hz))²`. Darum
hört man vor allem die Teiltöne zwischen 2 und 10 kHz. Ein Tiefpass bei 12 kHz und die Grenze von
16 kHz halten den Klang von schrillen Spitzen fern. Gehört wird die Geschwindigkeit an zwei Punkten
des Stabs (0,71 und 0,93 der Länge).

Beim gedämpften Schlag legt die Hand an allen Moden an: `T60 = min(T60, 0,12 s + 40 / f)`.

## Schlagstab

Stahl auf Stahl: zwei gekreuzte Zylinder nach Hertz, `F = K δ^1,5` mit
`K = 4/3 · E/(2(1−ν²)) · √R`, R = 2,5 mm, Schlagstab 20 g, Stoßzahl 0,8. Integriert wird mit 32
Unterschritten pro Sample (`hertzContact` aus `instruments/metal/modal.mjs`). Der Kontakt dauert
etwa 70 µs, deshalb reicht das Spektrum bis über 10 kHz. Die Modalbank derselben Datei addiert die
übertragenen Impulse in die Moden, beim Wirbel jeden Schlag mit den Eigenformen seiner Seite.

Der Wirbel schlägt 15 bis 17 Mal pro Sekunde, die Zeitpunkte streuen um ±2 ms und die Stärke um
±15 %. Die Lautstärke schwillt über die Wirbellänge an und wieder ab.

## Messung

- Pegel bei velocity 1 über drei Seeds: alle Pads um −3 dBFS. Zwischen velocity 0,05 und 1 liegen
  etwa 17 dB.
- Ausklang `open`: −25 dB nach 0,5 s, −39 dB nach 2 s, −60 dB nach 5 s (relativ zum Vollausschlag).
  `muted` ist nach 0,18 s vorbei.
- Ein einzelner Schlag rendert in 20 bis 50 ms, ein Wirbel von 3 s in etwa 90 ms.
- Jeder Klang beginnt und endet bei null, Nachlauf unter −75 dB wird abgeschnitten.

## Bekannte Schwächen

- Die Ecken sind nur über die Verschiebung der Moden in der Ebene berücksichtigt, ihre Wirkung auf die
  Eigenformen fehlt.
- Torsionsmoden und Längsschwingungen fehlen.
- Kein Raum, keine Stereoabbildung.
