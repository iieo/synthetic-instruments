# Shamisen

`instruments/shamisen.mjs` ist eine dreisaitige japanische Laute. Ein langer Hals ohne Bünde führt die Saiten über einen kleinen Steg (Koma), der auf einem straff gespannten Fell steht. Das Fell ist auf beide Seiten eines quadratischen Holzrahmens von etwa 20 cm Breite geklebt. Gespielt wird mit dem Bachi, einem großen, spatelförmigen Plektrum, das erst die Saite anreißt und dann auf das Fell schlägt. Die tiefste Saite (Ichi no ito) liegt am Sattel nicht auf, sondern auf einer kleinen Erhebung daneben, der Sawari. Bei jeder Schwingung streift sie diese Erhebung und schnarrt. Klingt ein Ton auf einer anderen Saite, der Teiltöne mit der offenen tiefen Saite teilt, schwingt sie mit und schnarrt ebenfalls.

```js
import { render, meta } from './instruments/shamisen.mjs';
// meta.presets: ['tsugaru', 'nagauta', 'sukui', 'hajiki'], meta.tunings: ['honchoshi', 'niagari', 'sansagari']
// meta.range: [50, 84]
const note = render({ midi: 62, velocity: 0.9, duration: 1.5, preset: 'tsugaru', sawari: 0.7, suri: -2 });
```

Die Saite mit der einseitigen Grenze kommt aus `instruments/sitar/string.mjs`, der Verlustfilter aus `instruments/koto/varloop.mjs`, der modale Resonator aus `instruments/strings-plucked/`.

## Stimmung und Saitenwahl

Die offene tiefe Saite steht auf D3 (147 Hz). Die beiden anderen folgen der gewählten Stimmung:

| `tuning` | Saiten | Halbtöne über der tiefen Saite |
|---|---|---|
| `honchoshi` | D3 G3 D4 | 0, 5, 12 |
| `niagari` | D3 A3 D4 | 0, 7, 12 |
| `sansagari` | D3 G3 C4 | 0, 5, 10 |

Ohne `string` spielt die höchste Saite, deren offener Ton nicht über der Note liegt. Gegriffen wird bis 24 Halbtöne über der offenen Saite; die Länge der schwingenden Saite ist `L = 0,82 m · f_offen / f0`.

## Saite und Sawari

Die Saite ist ein Wellenleiter in Auslenkungswellen mit vierfacher Abtastrate (192 kHz), wie bei der Sitar. Die 16 Samples an einem Ende, etwa 2 cm Saite, sind als zwei gegenläufige Wellen `a_k` und `b_k` einzeln gespeichert, der Rest ist eine Verzögerung mit gebrochener Länge, gelesen mit Lagrange-Interpolation dritter Ordnung, gefolgt vom Verlust-Tiefpass erster Ordnung. Die Leselänge ist in jedem Sample

```
D(t) = fs / f(t) - 2 (K - 1) - τ_LP(f(t))
```

mit `K = 16` und der Phasenlaufzeit `τ_LP` des Verlustfilters, so stimmt die Saite auch beim Gleiten.

Die Sawari ist eine einseitige Grenze. Im Abstand `k` vom Endpunkt liegt ihre Oberfläche um `h_k = κ k³` unter der Ruhelage der Saite. Ist `y_k = a_k + b_k < -h_k`, wird die Eindringtiefe `c = -h_k - y_k` je zur Hälfte auf beide Wellen verteilt zurückgeschoben. Eine laute Saite liegt über mehrere Samples auf, eine leise nur kurz, und weil der Auflagepunkt in jeder Periode wandert, bekommt die Saite laufend neue hohe Teiltöne. Der Parameter `sawari` stellt die Wölbung ein:

```
κ = 4·10⁻⁶ · 2^(6 (0,6 - sawari))
```

Bei `sawari = 0` gibt es keine Berührung. Nur die offene tiefe Saite liegt auf der Sawari; eine gegriffene Saite endet am Finger und schnarrt nicht.

Am echten Instrument liegt die Sawari am Sattel und der Steg am anderen Ende. Im Modell sitzen Grenze und Abnahme der Stegkraft am selben Ende der Schleife. Für das abgestrahlte Spektrum macht das kaum einen Unterschied, weil beide Enden dieselbe umlaufende Welle sehen.

**Kraft auf den Steg.** Abgestrahlt wird die Kraft `F = 6 y_1 + 0,3 · HP_300(Σ c)`: die Saitenspannung mal Steigung am Endpunkt und der schnelle Teil des Drucks auf die Sawari. Der Anteil 0,3 ist kleiner als bei der Sitar, weil die Sawari nur eine winzige Erhebung ist. Mit vollem Anteil lag die Spitze eines offenen D bei weitem Anschlag 11 dB über allen anderen Tönen.

## Mitschwingende tiefe Saite

Wird auf der zweiten oder dritten Saite gespielt, läuft die offene tiefe Saite als zweiter Wellenleiter mit, angetrieben vom Endsignal der gespielten Saite (Kopplung 0,05) und mit derselben Sawari. Sie antwortet stark auf D4, D5 und A3, denn deren Teiltöne fallen auf ihre, und schnarrt dann. Weil sie offen ist und die gespielte Saite gegriffen, klingt sie länger nach als der Ton selbst. Beim Abdämpfen nach `duration` verstummt auch die tiefe Saite. Wie stark das Schnarren ist, steht unter Messwerte.

## Anschlag

Die Saite wird als Dreieck ausgelenkt und losgelassen, geglättet über die Breite des Bachi oder der Fingerkuppe. Bei gleicher Kraft ist die Auslenkung proportional zu `β (1 - β) / f0` (`β` die relative Anschlagstelle), so bleibt die Steigung am Ende für alle Töne ähnlich.

Der Bachi schlägt nach der Saite auf das Fell. Dafür läuft ein Halbsinus der Kraft von 0,8 ms (bei leisem Anschlag bis 1,6 ms) mit 0,9 bis 1,2 ms Verzögerung durch denselben Fellresonator. Sein Spitzenpegel ist fest: `0,3 · skin · v^1,5`.

| Preset | Spielweise | Anschlagstelle vor dem Steg | Kontakt | Fellschlag `skin` | T60 Grundton (147 / 600 Hz) | T60 bei fh |
|---|---|---|---|---|---|---|
| `tsugaru` | schwerer Bachi, kräftig | 10 cm | 6 mm | 1 | 2,2 / 1,0 s | 0,32 / 0,2 s bei 4,5 kHz |
| `nagauta` | leichter Bachi, Theaterstil | 8,5 cm | 4 mm | 0,35 | 2,0 / 0,9 s | 0,3 / 0,18 s bei 5 kHz |
| `sukui` | Aufschlag mit der Bachispitze | 9 cm | 3 mm | 0 | 2,0 / 0,9 s | 0,3 / 0,18 s bei 4,5 kHz |
| `hajiki` | Zupfen mit der linken Hand | 32 cm | 12 mm | 0 | 1,8 / 0,8 s | 0,22 / 0,15 s bei 3,5 kHz |

Die Anschlagstelle streut je Ton um ±15 %, die Abklingzeit um ±8 %.

## Suri

`suri` lässt den Ton um bis zu 5 Halbtöne von unten (negativ) oder oben (positiv) in die Zielhöhe gleiten, über `suriTime` Sekunden mit Kosinusform. So rutscht der Finger auf dem bundlosen Hals.

## Fell

Das Fell ist eine quadratische, am Rahmen eingespannte Membran mit den Moden

```
f_mn = f_11 · √((m² + n²) / 2),   Form sin(m π x) · sin(n π y)
```

mit `f_11 = 380 Hz` und dem Steg bei `x = 0,5`, `y = 0,17`, also in der Mitte nahe dem unteren Rand. Jede Mode bekommt die Form am Steg als Anregung und ein Abstrahlgewicht `1 / √(m n)`, Moden mit geradem `m` oder `n` nur 35 % davon, weil sich ihre Flächen gegenseitig aufheben. Moden bis 7 kHz, Güte 14 und mit der Ordnung leicht steigend. Dazu eine Luftmode bei 205 Hz zwischen Vorder- und Rückfell. Ein Hochpass erster Ordnung bei 650 Hz bildet nach, dass ein kleines, straffes Fell tiefe Frequenzen schlecht abstrahlt, dazu ein Hochpass bei 90 Hz und ein Tiefpass bei 9,5 kHz. Deshalb klingt die Shamisen dünn und hell, mit wenig Grundton.

## Parameter

| Name | Bereich | Standard | Bedeutung |
|---|---|---|---|
| `midi` | 50 bis 84 | 62 | Tonhöhe, auch gebrochen |
| `velocity` | 0,05 bis 1 | 0,8 | Anschlagstärke, steuert Pegel, Schnarren und Fellschlag |
| `duration` | 0 bis 30 s | 1,5 | Zeit bis zum Abdämpfen, danach 0,35 s Ausklang |
| `seed` | Zahl | 1 | Streuung von Stimmung (±0,8 Cent), Anschlagstelle und Abklingzeit |
| `preset` | siehe Tabelle | `tsugaru` | Spielweise |
| `tuning` | `honchoshi`, `niagari`, `sansagari` | `honchoshi` | Stimmung der oberen Saiten |
| `sawari` | 0 bis 1 | 0,6 | Wölbung der Sawari, 0 schaltet sie ab |
| `string` | 0, 1, 2 | automatisch | Saite, 0 ist die tiefe |
| `suri` | −5 bis 5 | 0 | Gleiten in den Ton, Startabstand in Halbtönen |
| `suriTime` | 0,01 bis 2 s | 0,12 | Dauer des Gleitens |

Werte außerhalb des Bereichs werden auf den Rand gesetzt. Ein Wert, der keine endliche Zahl ist, ein unbekanntes Preset oder eine unbekannte Stimmung ergeben einen Fehler mit dem Namen des Parameters, ebenso eine Note, die auf der gewählten Saite nicht greifbar ist. Ausgabe ist mono mit 48 kHz.

## Messwerte

Gemessen über alle vier Presets, jeden zweiten Halbton von 50 bis 84, Velocity 0,2, 0,6 und 1, zwei Seeds, `sawari` 0, 0,6 und 1 sowie die Stimmungen `niagari` und `sansagari` (2160 Töne):

| Messgröße | Ergebnis |
|---|---|
| Lautester Ton bei Velocity 1 | `tsugaru` −2,9, `nagauta` −3,0, `sukui` −3,2, `hajiki` −3,0 dBFS |
| Lautester Ton mit Standardeinstellungen (Velocity 0,8, jeder Halbton) | −5,3 bis −6,1 dBFS je Preset |
| Größter Sprung von Sample zu Sample | 0,31 |
| Nicht endliche Werte | keine |
| Erstes und letztes Sample | exakt 0 |
| Gleichanteil | höchstens 4·10⁻⁵ |
| Stimmung (Spektralspitze 0,25 bis 1 s, jeder Halbton, drei Seeds, 420 Töne) | höchstens 1,1 Cent, das ist die gewollte Streuung von ±0,8 Cent |
| Anteil der Sawari am offenen D3 (`nagauta`) | 4 dB unter dem Ton nach dem Anschlag, 11 dB darunter nach 1,7 s |
| Schnarren der mitschwingenden tiefen Saite bei D4 | 32 dB unter dem Ton im ersten Zehntel einer Sekunde, ab 1 s nur noch 5 dB darunter |
| dasselbe bei A3 | 22 bis 36 dB unter dem Ton |
| Rechenzeit für einen 1 s langen Ton | 0,11 s (gemessen, während andere Prozesse liefen) |
| Hörbeispiel `demos/shamisen.mjs` | −23,0 LUFS, Spitze −3,0 dBFS |

Das Spektrogramm des Hörbeispiels zeigt keine zurückgespiegelten Obertöne.

## Grenzen

- Sawari und Steg liegen im Modell am selben Ende der Saite.
- Nur die tiefe Saite schwingt mit, die beiden anderen offenen Saiten nicht.
- Das Fell ist linear. Die leichte Tonhöhenänderung eines sehr straffen Fells bei großem Ausschlag fehlt.
- Der Bachi trifft Saite und Fell immer in derselben Reihenfolge und mit festem Abstand.

## Quellen

- C. Valette: The mechanics of vibrating strings. In: Mechanics of Musical Instruments, Springer 1995 (Saite an gekrümmter Grenze).
- S. Krishnaswamy, J. O. Smith: Methods for simulating string collisions with rigid spatial obstacles. IEEE WASPAA 2003.
- N. H. Fletcher, T. D. Rossing: The Physics of Musical Instruments. 2. Aufl., Springer 1998 (rechteckige Membran, gezupfte Saite).
- J. O. Smith: Physical Audio Signal Processing. Online-Buch, CCRMA Stanford.
