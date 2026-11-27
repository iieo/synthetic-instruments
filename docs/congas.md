# Congas

Drei Fasstrommeln aus Kuba, ohne Samples gerechnet: Quinto (11 Zoll), Conga (11¾ Zoll) und Tumba (12½ Zoll). Auf jeder liegt ein Fell aus Rinderhaut über einem gut 75 cm langen Korpus aus Holzdauben, der unten offen ist. Die Hand schlägt offene Töne, Slaps, gedämpfte Töne und Bässe, auf der Conga dazu Handballen und Fingerspitzen für den Tumbao.

```js
import { render } from './instruments/congas.mjs';
const hit = render({ voice: 'conga-slap', velocity: 0.9, tuning: 0, seed: 3 });
// Float64Array, mono, 48 kHz
```

| Parameter | Bereich | Standard | Wirkung |
| --- | --- | --- | --- |
| `voice` | siehe Schläge unten | `conga-open` | Trommel und Schlag |
| `velocity` | 0,02 bis 1 | 0,8 | Handgeschwindigkeit, wirkt auf Pegel, Kontaktzeit und Helligkeit |
| `tuning` | −4 bis 4 | 0 | Stimmung aller drei Felle in Halbtönen |
| `seed` | beliebige Zahl | 1 | kleine Streuung von Schlagort, Winkel, Handmasse und Kontakt |

Werte außerhalb der Bereiche werden begrenzt. Nicht endliche Zahlen, unbekannte Schläge und unbekannte Optionen werfen einen Fehler, der den Parameter nennt. Gleicher Seed ergibt identische Samples, auch gebrochene Seeds wie 1,5 geben eine eigene Variante.

Demo: `node demos/congas.mjs` schreibt `out/congas.wav` (mono, etwa 25 s). Erst die Schläge der Conga einzeln und der offene Ton aller drei Trommeln, dann ein Tumbao mit 104 BPM, über den in der zweiten Hälfte das Quinto spricht.

## Dateien

| Datei | Inhalt |
| --- | --- |
| `instruments/congas.mjs` | Maße der Trommeln, Schläge, Parameter, Pegel |
| `instruments/congas/handdrum.mjs` | Rechenkern für alle Handtrommeln: Fell, Kontakt, Luft im Korpus, Spannung |

Der Rechenkern wird auch von [Bongos](bongos.md), [Djembe](djembe.md), [Taiko](taiko.md) und der [Rahmentrommel](frame-drum.md) benutzt. Er ist hier vollständig beschrieben.

## Das Fell

Ein kreisrundes Fell mit Radius a, Spannung T (N/m), Flächendichte σ und Biegesteifigkeit D schwingt in Moden J_m(k r) cos(mθ). Am Rand ist es fest, also ist k = j_mn / a mit den Nullstellen j_mn der Besselfunktion J_m. Die Frequenz einer Mode ist

    ω² = (T k² + D k⁴) / σ_eff(k),   D = E h³ / (12 (1 − ν²)).

Die Luft vor und hinter dem Fell schwingt mit. Für eine Mode mit Wellenzahl k wirkt sie wie eine zusätzliche Masse ρ_Luft / k pro Fläche und Seite, also

    σ_eff = σ + 2 ρ_Luft a / j_mn.

Das senkt die tiefen Moden stärker als die hohen. Die Spannung wird so gewählt, dass die Mode (0,1) mit Luftlast auf der gewünschten Frequenz liegt. Rinderhaut ist dick (1,1 mm, σ = 1,4 kg/m², E = 0,3 GPa), deshalb hebt die Biegesteifigkeit die hohen Moden spürbar an.

Die Besselfunktionen kommen aus rationalen Näherungen für J₀ und J₁ und für höhere Ordnungen aus der Rekursion nach Miller, die Nullstellen aus Vorzeichenwechseln auf einem feinen Raster und Bisektion. So bleiben auch Moden mit großem Argument genau, bei denen die Potenzreihe auslöscht.

| Trommel | Radius | Spannung | (0,1) | (1,1) | (2,1) | (0,2) | Moden bis |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Quinto | 14,0 cm | 12300 N/m | 245 Hz | 397 Hz | 537 Hz | 578 Hz | 5,5 kHz |
| Conga | 14,9 cm | 9850 N/m | 205 Hz | 333 Hz | 450 Hz | 485 Hz | 5,1 kHz |
| Tumba | 15,9 cm | 7950 N/m | 172 Hz | 280 Hz | 378 Hz | 408 Hz | 4,4 kHz |

Die Werte gelten ohne Korpus und bei `tuning` 0. Gerechnet werden alle Moden bis j = 48, das sind 250 bis 290 Moden pro Fell. Jedes Paar mit m > 0 und j < 16 wird in seine Partner cos(mθ) und sin(mθ) aufgeteilt, die um 0,2 bis 0,6 Prozent auseinanderliegen und gegeneinander schweben. Dazu kommt eine Verstimmung jeder Mode um höchstens 0,2 Prozent, die mit dem Seed wechselt.

## Die Hand als Kontakt

Die Hand ist eine Masse m, die mit der Geschwindigkeit v₀ auf das Fell trifft. Zwischen Hand und Fell wirkt die Kraft nach Hunt und Crossley

    F = K δ^1,5 (1 + λ δ̇),   δ = x_Hand − w(r_s),   λ = 1,5 (1 − e) / v₀,

solange δ > 0. Dabei ist w(r_s) die Auslenkung des Fells unter der Hand, die Summe aller Moden an dieser Stelle. K folgt aus der Kontaktzeit T₀ gegen eine starre Fläche bei 1 m/s, K = m (3,2145 / T₀)^2,5. Die Hand trifft also auf ein nachgebendes Fell, und die wirkliche Kontaktzeit ergibt sich aus Fell und Hand zusammen. Der Arm zieht die Hand mit der Beschleunigung v₀ / t_lift zurück, sobald sie das Fell berührt.

Die Hand trifft nicht an einem Punkt. Die Modenform wird über eine gaußförmige Fläche mit Radius s gemittelt. Für eine Eigenfunktion der Wellengleichung ist das exakt ein Faktor

    exp(−k² s² / 2),

eine breite Handfläche regt hohe Moden also kaum an. Während des Kontakts laufen Hand, alle Moden und die Luft im Korpus gemeinsam mit 2 bis 16 Teilschritten pro Sample, je nach Kontaktzeit mindestens 48 Teilschritte über einen Kontakt. Die Moden sind komplexe Einpolfilter, die eine Drehung exakt ausführen, die Kraft wirkt als Impuls F φ_k dt / (M_k ω_k).

Die Handgeschwindigkeit ist v₀ = v_max · velocity^0,8. Ein schnellerer Schlag verkürzt den Kontakt nach Hertz (etwa v^−0,2) und macht den Klang heller.

Eine liegende Hand ist ein Dämpfer mit der Konstante c (N s/m) an einer Stelle des Fells. Er gibt jeder Mode die zusätzliche Abklingrate

    α = c φ_k(r, θ)² / (2 M_k),

wieder über die Handfläche gemittelt. Liegt die Hand schon beim Schlag auf (der Handballen beim Slap), gilt das ab dem Anschlag, bleibt sie nach dem Schlag liegen (gedämpfter Ton), ab dem Ende des Kontakts.

## Luft im Korpus

Der Korpus der Conga ist ein Rohr, oben vom Fell verschlossen, unten offen. Die Luft darin hat Viertelwellen-Resonanzen f_j = (2j − 1) c / (4 L_eff) mit L_eff = L + 0,6 r_unten. Jede Resonanz steht im Modell in Steifigkeitsform:

    P_j = κ_j (S − Y_j),   Ÿ_j = ω_j² (S − Y_j) − z_j Ẏ_j,   κ_j = 2 ρc² / V

S ist das Volumen, das das Fell in den Korpus drückt, S = Σ ν_k q_k mit ν_k = 2π a² J₁(j) / j für die achsensymmetrischen Moden. Der Druck P = Σ P_j wirkt mit der Kraft −ν_k P auf jede dieser Moden zurück. κ_j = 2ρc²/V folgt aus der Polentwicklung der Eingangsimpedanz j Z₀ tan(kL) des offenen Rohrs. Aus dem unteren Ende strömt Σ g_j Ẏ_j mit g_j = ±4 / ((2j − 1) π) aus der Polentwicklung von 1 / cos(kL). Bei tiefen Frequenzen heben sich der Fluss am Fell und am offenen Ende auf, wie bei einem kurzen offenen Rohr.

| Trommel | Länge | Volumen | erste Resonanz | zweite |
| --- | --- | --- | --- | --- |
| Quinto | 74 cm | 34 l | 107 Hz | 320 Hz |
| Conga | 75 cm | 39 l | 105 Hz | 315 Hz |
| Tumba | 76 cm | 45 l | 103 Hz | 309 Hz |

Gekoppelt werden die achsensymmetrischen Moden unter 1,5 kHz. Sie laufen nach dem Kontakt zusammen mit der Luft Sample für Sample weiter, alle anderen Moden klingen einzeln aus, solange sie hörbar sind. Im Klang des offenen Tons der Conga liegen die stärksten Linien bei 211 Hz (Fellmode (0,1), durch die Luft leicht angehoben) und 334 Hz (1,1), die Luftsäule zeigt sich bei 94 Hz. Beim Bass ist die Rohrresonanz fast so laut wie das Fell.

## Dämpfung und Abstrahlung

Jede Mode klingt mit der Rate

    α = ω η(f) / 2 + c_rad / (2 M),   η = 0,006 + 0,008 √(f / 1 kHz)

ab, Verluste in der Haut und Abstrahlung. Die Abstrahlung einer Mode mit dem Volumen A wächst für einen kleinen Strahler mit (ka)², darüber sättigt sie:

    c_rad = ρ c k² A² / (4π) / (1 + (ka)² / 2).

Moden mit Knotendurchmessern (m > 0) strahlen als Multipole schlechter ab, sie bekommen den Faktor (ka)^m / (1 + (ka)^m). Ihr Vorzeichen am Hörort ist pro Mode fest und ihre Stärke der quadratische Mittelwert über alle Richtungen, als stünde man im Raum und nicht an einem Punkt. So hängt der Pegel nicht am genauen Winkel des Schlags.

Ausgegeben wird der Schalldruck als Ableitung des gesamten abgestrahlten Flusses: Fell nach außen, Rohrende und bei der Taiko das zweite Fell. Danach folgen ein Hochpass vierter Ordnung bei 18 Hz und ein Tiefpass bei 12 kHz. Keine Mode liegt so hoch, der Tiefpass verhindert nur, dass ein Anprall, der kürzer als ein Sample ist, als einzelner Spitzenwert durchschlägt.

Zum Kontakt kommt ein Geräusch: die vielen stark gedämpften Moden oberhalb des Modells und die Luft, die zwischen Fingern und Fell herausgedrückt wird. Es ist bandbegrenztes Rauschen, dessen Hüllkurve der berechneten Kontaktkraft folgt und danach in 1 bis 3 ms abklingt. Beim Slap ist es der Knall.

## Spannung

Ein starker Schlag dehnt das Fell und erhöht die Spannung (Kirchhoff und Carrier):

    ΔT = g E h ⟨|∇w|²⟩ / (2 (1 − ν)),   ⟨|∇w|²⟩ = Σ q_k² k_k² (M_k / σ_eff) / (π a²) / 2

Der mittlere Gradient wird nach dem Kontakt aus den Modenamplituden berechnet und klingt mit ihnen ab. Alle Frequenzen folgen √(1 + ΔT/T), neu gesetzt alle 32 Samples. Der Faktor g = 0,6 steht dafür, dass Reifen und Fellrand einen Teil der Dehnung aufnehmen. Bei den Congas bleibt das ein kleiner Effekt von wenigen Cent, bei Taiko und Bodhrán ist er hörbar.

## Schläge

| Stimme | Ort | Kontakt | Hand danach |
| --- | --- | --- | --- |
| `*-open` | flache Finger, 0,74 des Radius | 45 g, Fläche 2,2 cm, 0,9 ms | hebt ab |
| `*-slap` | gekrümmte Fingerspitzen, 0,42 | 8 g, 1 cm, 0,3 ms | Handballen liegt ab Anschlag bei 0,72, Finger bleiben kurz liegen |
| `*-muted` | wie offen | wie offen | Finger bleiben liegen |
| `*-bass` | flache Hand in der Mitte | 300 g, 4,5 cm, 3 ms | hebt ab |
| `conga-heel` | Handballen, 0,42 | 220 g, 3 cm, 2,5 ms | bleibt liegen |
| `conga-tip` | Fingerspitzen, 0,3 | 15 g, 1,2 cm, 0,6 ms | bleibt liegen |

Am Rand haben die tiefen Moden kleine Ausschläge, in der Mitte nur die achsensymmetrischen. Deshalb bringt der offene Ton vor allem (0,1) und (1,1), der Bass die tiefe Mode und die Luftsäule. Beim Slap dämpft der aufliegende Handballen die tiefen Moden sofort, es bleiben der Knall und kurze hohe Moden: zwischen 1 und 8 kHz liegt ein Viertel der Energie der ersten 30 ms, beim offenen Ton unter 1 Prozent. Der Slap ist nach 50 ms um 40 dB abgeklungen, der offene Ton erst um 7 dB.

## Pegel

Jeder Schlag hat eine feste Verstärkung, ohne Normierung pro Anschlag. Der lauteste von sechs Seeds über die Stimmungen −4, 0 und 4 erreicht bei velocity 1 etwa −3 dBFS (Bass und gedämpfter Ton −4, Handballen und Fingerspitzen −9). Eine Sicherheitsgrenze bei −0,5 dBFS greift nur, falls ein Schlag darüber käme.

## Messwerte

Sweep über alle 14 Schläge, Stimmung −4, 0, 1,5 und 4, velocity 0,02, 0,3, 0,7 und 1, Seeds 1, 2, 7 und 1,5 (896 Anschläge):

| Größe | Wert |
| --- | --- |
| lautester Anschlag | −2,6 dBFS |
| leisester Anschlag (velocity 0,02) | −46 dBFS |
| NaN oder Infinity | 0 |
| erstes und letztes Sample ungleich 0 | 0 |
| Gleichanteil | höchstens 0,04 % des Spitzenwerts |
| größter Sprung von Sample zu Sample | 0,51 (Slap) |
| Länge | 0,3 s (Slap) bis 1 s (offene Tumba) |
| Rechenzeit | 5 bis 50 ms pro Schlag |

Gleiche Eingaben ergeben identische Samples, ein anderer Seed eine andere Variante.

Das Hörbeispiel ist 25 s lang, auf −3,0 dBFS Spitzenpegel normiert, sein Effektivwert liegt bei −28,6 dBFS.

## Quellen

- T. D. Rossing (2000): Science of Percussion Instruments. Moden von Fellen mit Luftlast, Handtrommeln.
- N. H. Fletcher, T. D. Rossing (1998): The Physics of Musical Instruments. Membranen, Rohre, Helmholtz-Resonator.
- K. H. Hunt, F. R. E. Crossley (1975): Coefficient of restitution interpreted as damping in vibroimpact.
- W. H. Press u. a.: Numerical Recipes. Besselfunktionen J₀, J₁ und die Rekursion nach Miller.
