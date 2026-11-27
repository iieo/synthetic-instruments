# Crotales

`instruments/crotales.mjs` erzeugt Crotales, auch antike Zimbeln genannt: kleine, dicke
Bronzescheiben mit einem Stiel in der Mitte, gestimmt in Halbtönen. Sie klingen zwei Oktaven höher
als notiert. Zwei Spielweisen sind modelliert, der Schlag mit einem harten Schlägel und das Streichen
mit einem Kontrabassbogen am Rand. Demo: `node demos/crotales.mjs` schreibt `out/crotales.wav`.

```js
import { render } from './instruments/crotales.mjs';
const a = render({ midi: 96, velocity: 0.8, duration: 6 });               // Schlag, nach 6 s abgedämpft
const b = render({ midi: 88, velocity: 0.6, duration: 3, preset: 'bow' }); // 3 s gestrichen
```

## Schnittstelle

| Parameter | Bereich | Bedeutung |
| --- | --- | --- |
| `midi` | 84 bis 108, Standard 96 | klingende Tonhöhe, C6 bis C8 |
| `velocity` | 0,02 bis 1 | Schlägelgeschwindigkeit, beim Bogen Andruck und Strichgeschwindigkeit zusammen |
| `duration` | 0,02 bis 30 s (Bogen ab 0,3 s), Standard 6 | Schlag: Zeitpunkt, an dem die Hand die Scheibe abdämpft. Bogen: Länge des Strichs, danach klingt die Scheibe frei aus |
| `preset` | `mallet`, `bow` | Spielweise |
| `seed` | beliebige Zahl | Stimmung (±0,8 Cent), Aufspaltung der Modenpaare, Anschlagwinkel |

Werte außerhalb der Bereiche werden auf die Grenze gesetzt. NaN, unendliche Werte, Text statt einer
Zahl und unbekannte Presets werfen einen Fehler mit klarer Meldung. Ausgabe mono, 48 kHz.

## Scheibe

Eine Scheibe mit freiem Rand hat Biegemoden (m, n) mit m Knotendurchmessern und n Knotenkreisen. Ihre
Frequenzen folgen grob dem Chladni-Gesetz `f ∝ (m + 2n)^2`, bei einer dicken Scheibe etwas weniger
steil, weil Schub und Drehträgheit die hohen Moden absenken. Der Stiel in der Mitte hält die Scheibe
dort fest. Das hebt die Moden mit Bewegung in der Mitte an, (0,1) und (1,1). Der Grundton ist die
(2,0)-Mode.

| Mode | Verhältnis | Gewicht am Rand |
| --- | --- | --- |
| (2,0) | 1 | 1 |
| (3,0) | 2,3 | 0,85 |
| (0,1) | 2,62 | 0,35 |
| (4,0) | 3,86 | 0,7 |
| (1,1) | 4,36 | 0,3 |
| (5,0) | 5,78 | 0,5 |
| (2,1) | 6,62 | 0,25 |
| (6,0) | 8,4 | 0,35 |
| (7,0) | 10,6 | 0,2 |

Die Verhältnisse sind Modellwerte in der Nähe gemessener Scheiben, keine Messung an einem bestimmten
Instrument. Sie sind bewusst so gewählt, dass keine Mode nahe an einem ganzzahligen Vielfachen des
Grundtons liegt. Beim Streichen zieht eine Mode bei 4,02 den gestrichenen Ton sonst je nach Seed um
mehrere Cent mit.

Moden mit m > 0 kommen als Paar vor (Form cos mθ und sin mθ). Guss und Abdrehen trennen die beiden
um 0,02 bis 0,08 %, das gibt die langsame Schwebung im Nachklang. Ein Schlag am Winkel θ regt das
Paar mit cos mθ und sin mθ an. Die oberen Moden streuen je Seed um ±0,2 %. Moden über 15 kHz entfallen.

Bronze dämpft wenig. Der Verlustfaktor steigt langsam mit der Frequenz,

```
η(f) = 1,6·10⁻⁴ + 0,8·10⁻⁴ · √(f / 1 kHz),   T60 = 2,2 / (f · η),   höchstens 14 s
```

Der Grundton klingt damit bei C6 etwa 8,7 s, bei C8 etwa 1,6 s.

## Schlägel

Ein harter Schlägel (Messing oder Hartkunststoff) trifft den Rand. Der Kontakt ist ein Hertz-Puls mit
`p = 1,5`, Dauer 0,11 ms bei C6 und voller Geschwindigkeit, länger bei leisen Schlägen
(`T ∝ v^−0,2`). Dazu kommt ein leiser Klick. Jede Mode ist ein Zwei-Pol-Resonator mit der
Impulsantwort `a·e^(−t/τ)·sin(2πft)`, `τ = T60 / 6,91`.

Zur Zeit `duration` legt die Hand an: alle Moden wechseln auf τ = 50 ms. Ist `duration` länger als
der Ausklang, endet die Note natürlich.

## Bogen

Der Bogen streicht tangential am Rand. Das Reibmodell ist dasselbe wie bei der Glasharmonika
(`instruments/glass-harmonica/friction.mjs`): Die Moden sind komplexe Ein-Pol-Zustände, deren
Realteil die Geschwindigkeit ist. Ein Reibimpuls `F / SR` ändert die Geschwindigkeit der Mode k um
`φk F / (mk SR)`. Damit gilt an der Kontaktstelle in jedem Sample

```
v = v_frei + Y·F,   Y = Σ φk² / (mk SR)
```

und Haften und Gleiten lassen sich geschlossen lösen. Die Reibzahl fällt mit der Gleitgeschwindigkeit u,

```
μ(u) = μd + (μs − μd) · v0 / (v0 + u),   μs = 0,9, μd = 0,32, v0 = 0,025 m/s
```

- Haften, wenn `|v_frei − vb| ≤ Y μs FN`: dann ist `F = −(v_frei − vb) / Y`.
- Sonst Gleiten: `u = D − Y FN μ(u)` mit `D = |v_frei − vb|` ist eine quadratische Gleichung mit genau
  einer positiven Lösung, `F = −sign(v_frei − vb) · FN · μ(u)`.

Der fallende Ast der Reibkurve facht die Moden an. Am stärksten wächst die Mode mit der kleinsten
Dämpfung, also der Grundton; der gestrichene Ton ist darum fast ein Sinus mit leisem Oberton. Der
Bogen zieht tangential, die (m,0)-Moden haben am Rand eine Tangentialbewegung von 1/m ihrer radialen.
Er sitzt an einer Stelle des Rands und legt so fest, welches Glied jedes Paars er anregt.

Kraft und Bogengeschwindigkeit hängen an `velocity`: `FN = 0,8 + 1,2·velocity` N,
`vb = 0,08 · (0,4 + 0,6·velocity)` m/s. Die effektive Modalmasse ist 4 g bei C6 und fällt mit
`f^−0,5`. Das sind effektive Werte, keine Massen der Scheibe; sie sind so eingestellt, dass der Ton
nach etwa 0,1 s steht. Der Bogen setzt in 60 ms auf und hebt in 50 ms ab, die Rauigkeit des Kolophoniums
moduliert die Reibung mit tiefpassgefiltertem Rauschen (±12 %).

Die Haftphasen verschieben die Frequenz der selbsterregten Schwingung ein wenig nach unten: um
11,9 Cent bei C6, 8,8 bei F#6, 5,7 bei C7, 3,2 bei F#7 und 0,7 bei C8, unabhängig von velocity und
Seed. Beim Bogen wird die Scheibe deshalb um diesen gemessenen Betrag höher gestimmt.

## Messung

- Tonhöhe Schlägel: Grundton innerhalb von 1,3 Cent (davon ±0,8 Cent gewollte Streuung je Seed).
- Tonhöhe Bogen, gemessen zwischen 0,8 und 1,9 s: innerhalb von 1,1 Cent über MIDI 84 bis 108, vier
  Seeds und velocity 0,1 und 1.
- Pegel: lauteste Note bei velocity 1 um −3 dBFS bei beiden Spielweisen (über drei Seeds).
- Jede Note beginnt und endet bei null (6 Samples Einblendung, 60 ms Kosinus-Blende), ein Hochpass
  bei 40 Hz hält Gleichanteil fern. Eine Note mit einer Sekunde rendert in 5 bis 50 ms.

## Bekannte Schwächen

- Die Modenverhältnisse sind Modellwerte, nicht an einem echten Satz Crotales gemessen.
- Der Bogen regt fast nur den Grundton an. Echte gestrichene Crotales springen bei viel Druck oder
  anderer Strichstelle auch auf höhere Moden.
- Kein Raum, keine Stereoabbildung.
