# Tempelblöcke

Ein Satz aus fünf Tempelblöcken und ein Holzblock, ohne Samples gerechnet. Ein Tempelblock ist ein
ausgehöhlter, runder Holzkörper mit einem breiten Schlitz als Mund. Geschlagen wird die gewölbte
Oberseite. Ihre Biegeschwingung drückt auf die Luft im Hohlraum, und die Luft federt durch den
Schlitz zurück wie in einer Flasche. Beides zusammen gibt den kurzen, hohlen Ton mit klarer Höhe.

```js
import { render } from './instruments/temple-blocks.mjs';
const y = render({ voice: 'block3', velocity: 0.8, mallet: 'rubber', tuning: 'pentatonic', seed: 1 });
// Float64Array, mono, 48 kHz
```

## Pads statt Tastatur

Die Blöcke sind fünf Pads, keine Tastatur. Ein echter Satz hat genau fünf Blöcke fester Größe,
und jeder Block klingt durch Form und Wandstärke anders: Fläche, Hohlraum und Schlitz wachsen nicht
im selben Maß. Über einen Bereich spielbar wäre nur ein gedachter Block, der beim Umstimmen seine
Bauform behält. Gestimmt sind die Blöcke trotzdem, die Option `tuning` wählt zwischen einer
pentatonischen Stimmung und einem ungestimmten Satz.

| Parameter | Bereich | Standard | Wirkung |
| --- | --- | --- | --- |
| `voice` | `block1` bis `block5`, `woodblock` | `block3` | Block 1 ist der kleinste und höchste |
| `velocity` | 0,01 bis 1 | 0,8 | Schlägelgeschwindigkeit `0,4 + 3,2 · velocity^1,2` m/s |
| `tuning` | `pentatonic`, `untuned` | `pentatonic` | Stimmung der fünf Blöcke, gilt nicht für den Holzblock |
| `mallet` | `rubber`, `hard`, `yarn` | `rubber` | Schlägel aus Gummi, hartem Kunststoff oder mit Garn umwickelt |
| `seed` | beliebige Zahl | 1 | Schlagort, Dämpfung, kleine Verstimmung der Moden |

Werte außerhalb der Bereiche werden begrenzt. Nicht endliche Zahlen, Text statt einer Zahl und
unbekannte Blöcke, Stimmungen oder Schlägel werfen einen Fehler mit dem Namen des Parameters.

| Block | pentatonisch | ungestimmt |
| --- | --- | --- |
| `block1` | C6, 1047 Hz | 0,6 Halbtöne tiefer |
| `block2` | A5, 880 Hz | 0,9 Halbtöne höher |
| `block3` | G5, 784 Hz | 1,3 Halbtöne tiefer |
| `block4` | E5, 659 Hz | 0,7 Halbtöne höher |
| `block5` | C5, 523 Hz | 0,4 Halbtöne tiefer |
| `woodblock` | etwa 1210 Hz | gleich |

Gemessen im Spektrum: 1046, 785 und 524 Hz für Block 1, 3 und 5, 1207 Hz beim Holzblock.

Demo: `node demos/temple-blocks.mjs` schreibt `out/temple-blocks.wav` (stereo, 21 s). Erst der
pentatonische Satz von oben nach unten, dann der ungestimmte und der Holzblock, die drei Schlägel
auf demselben Block, Hufgetrappel auf zwei Blöcken und eine kleine Melodie über einem Puls auf
dem Holzblock.

## Dateien

| Datei | Inhalt |
| --- | --- |
| `instruments/temple-blocks.mjs` | Blöcke, Stimmen, Schlägel, Ausgang |
| `instruments/temple-blocks/body.mjs` | Plattenmoden, gekoppelte Moden von Platte und Hohlraum |

## Die Schlagfläche

Die Oberseite ist eine kreisrunde Holzplatte (Radius 4,2 bis 6,5 cm), am Rand fest in den Körper
übergehend, also eingespannt. Die Moden einer eingespannten Kreisplatte haben die Form

```
W(r) = J_m(λ r) − J_m(λ) / I_m(λ) · I_m(λ r)
```

mit den Eigenwerten λ aus `J_m(λ) I_m'(λ) = I_m(λ) J_m'(λ)`: 3,196, 4,611, 5,906, 6,306, 7,144,
7,799, 8,347, 9,197. Die Frequenz ist

```
ω = λ² / a² · √(D / (ρ h)),   D = E h³ / (12 (1 − ν²))
```

mit E = 10 GPa und ρ = 650 kg/m³ für den Tempelblock, E = 12 GPa und ρ = 700 kg/m³ (Ahorn) für den
Holzblock. Für jede Mode werden numerisch über den Radius integriert: die modale Masse
`μ = ∫W² dA / A`, das Nettovolumen `ν = ∫W dA` (nur für m = 0 ungleich null) und die Form am
Schlagort.

## Kopplung an den Hohlraum

Der Hohlraum (Volumen V) mit dem Schlitz (Fläche S, Wandstärke t) ist ein Helmholtz-Resonator. Der
Luftpfropfen im Schlitz hat die Masse `m_h = ρ_L S L_e` mit der Mündungskorrektur
`L_e = t + 1,7 √(S/π)`. Der Druck im Hohlraum hängt von der Volumenänderung durch Platte und
Pfropfen ab:

```
p = −ρ_L c² / V · (Σ ν_k q_k + S x_h)
```

Er wirkt auf jede Plattenmode mit ν_k und auf den Pfropfen mit S. Die Steifigkeitsmatrix ist damit
`diag(k) + κ v vᵀ` mit κ = ρ_L c²/V und v = (ν_1 … ν_N, S), eine Änderung vom Rang eins. In
massennormierten Koordinaten liegen die Eigenwerte λ der gekoppelten Moden auf der säkularen
Gleichung

```
1 + κ Σ u_i² / (d_i − λ) = 0,   d_i = k_i / M_i,   u_i = v_i / √M_i
```

Zwischen zwei benachbarten d_i liegt genau eine Lösung, Bisektion findet alle. Die Eigenvektoren
sind `y_i ∝ u_i / (d_i − λ)`. Moden ohne Nettovolumen spüren den Hohlraum nicht und behalten ihre
Frequenz. Die Kopplung ist stark: Die Luft macht die Grundmode der Platte deutlich steifer, beim
mittleren Block von etwa 615 auf 785 Hz.

Jede gekoppelte Mode bekommt aus den Bauteilen eine Dämpfung, gewichtet mit dem Anteil ihrer
Energie: Holz mit Verlustfaktor η = 0,011 (Ahorn 0,016), der Pfropfen mit Abstrahlung und Reibung
im Schlitz entsprechend einer Güte von 30 bis 38 (Holzblock 14). Die Antwort auf einen Stoß am
Schlagort ist exakt modal und wird als Summe gedämpfter Sinusschwingungen gerechnet, angetrieben
von der Kraft des Schlägels. Abgestrahlt wird der Volumenfluss `Q = Σ v_i ẋ_i`, der Schalldruck ist
seine Ableitung. Plattenmoden ohne Nettovolumen strahlen mit einem kleinen Anteil (20 % der Fläche)
trotzdem ab, sonst fehlte dem Anschlag das Holz.

## Stimmung

Ein Instrumentenbauer dünnt die Schlagfläche aus, bis der Block stimmt. Genauso hier: Der Hohlraum
ist so groß, dass die Luft allein bei 55 % der Zieltonhöhe läge (Holzblock 80 %). Dann wird die
Plattendicke h per Bisektion gesucht, bis die zweite gekoppelte Mode (die Grundmode der Platte,
durch die Luft angehoben) genau auf der Zieltonhöhe liegt. Die erste gekoppelte Mode, die
Luftresonanz darunter, bleibt als hohler Unterton hörbar. Die gefundenen Werte werden pro Block
zwischengespeichert.

## Schlägel

Der Schlägel trifft als Hertz-Kontakt mit Impuls `J = m v (1 + e)` und der Kontaktzeit
`T0 · v^(−0,2)`:

| Schlägel | Masse | T0 | e |
| --- | --- | --- | --- |
| `hard` | 20 g | 0,15 ms | 0,6 |
| `rubber` | 30 g | 0,5 ms | 0,7 |
| `yarn` | 30 g | 1,4 ms | 0,3 |

Der harte Schlägel regt die Plattenmoden bis 5 kHz an, der Garnschlägel kaum über die
Tonhöhe hinaus. Der Schlagort streut je Seed zwischen 20 und 45 % des Radius bei zufälligem
Winkel, deshalb wechselt von Schlag zu Schlag das Gewicht der Obertöne.

## Ausgang und Pegel

Hochpass 60 Hz, Tiefpass 12 kHz, kurze Ein- und Ausblendung, erstes und letztes Sample exakt null.
Feste Verstärkung, lautester Wert über acht Seeds:

| Block | Gummi, velocity 0,2 | Gummi, velocity 1 | hart, velocity 1 | Garn, velocity 1 |
| --- | --- | --- | --- | --- |
| `block1` | −21,9 dBFS | −7,3 dBFS | −6,2 dBFS | −17,3 dBFS |
| `block2` | −17,2 | −2,8 | −3,1 | −14,3 |
| `block3` | −17,9 | −3,7 | −4,8 | −14,6 |
| `block4` | −18,1 | −4,2 | −8,4 | −13,7 |
| `block5` | −18,2 | −4,8 | −8,0 | −14,1 |
| `woodblock` | −20,3 | −5,6 | −5,0 | −16,4 |

Ein Schlag dauert 0,2 s (Holzblock) bis 0,65 s (Block 5). Größter Sprung von Sample zu Sample
höchstens 0,34 des Spitzenwerts. Rechenzeit unter 20 ms, beim ersten Schlag eines Blocks bis 90 ms
für das Stimmen.

## Quellen

* A. W. Leissa (1969): Vibration of Plates. Eigenwerte der eingespannten Kreisplatte.
* G. H. Golub (1973): Some modified matrix eigenvalue problems. Säkulare Gleichung für Änderungen
  vom Rang eins.
* N. H. Fletcher, T. D. Rossing (1998): The Physics of Musical Instruments. Helmholtz-Resonator und
  Kopplung an eine Platte.
