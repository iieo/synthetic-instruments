# Blockflöte

Physikalisches Modell einer Blockflöte in drei Größen. Ein Luftstrahl tritt aus dem Kernspalt, läuft über das Aufschnittfenster und trifft auf die Schneide (Labium). Die Druckwellen im Rohr lenken ihn hin und her, er speist dabei wieder Energie ins Rohr ein. Aus dieser Rückkopplung entsteht der Ton. Keine Samples, keine aufgenommenen Impulsantworten.

Dieselbe Strahlmaschine treibt auch Piccoloflöte, Panflöte, Shakuhachi und Okarina an. Sie ist hier ausführlich beschrieben, die anderen Beschreibungen verweisen darauf.

Dateien:

- `instruments/recorder.mjs`: das Instrument (`meta`, `render`)
- `instruments/recorder/jet.mjs`: Strahl an der Schneide mit Wellenleiter (`edgeTone`) und mit Helmholtz-Resonator (`vesselTone`), Filter, Eingabeprüfung
- `instruments/recorder/voice.mjs`: Atem, Zunge, Vibrato und Biegungen für einen Ton, Nachschlagen in der Stimmtabelle
- `instruments/recorder/calibrate.mjs`: misst die Stimmung eines der fünf Instrumente und schreibt dessen `tuning.mjs`
- `instruments/recorder/tuning.mjs`: gemessene Stimmkorrektur (erzeugt)
- `instruments/recorder/score.mjs`: setzt eine Notenliste für die Demos zusammen
- `demos/recorder.mjs`: ein Menuett in F-Dur für Sopran- und Altblockflöte, schreibt `out/recorder.wav`

Verzögerungsleitung und Zufallsdrift kommen aus `instruments/winds/dsp.mjs`, die Dezimierung aus `instruments/synth/dsp.mjs`, der Raum der Demo aus `instruments/winds/room.mjs`.

## Aufruf

```js
import { render } from './instruments/recorder.mjs';

const y = render({ midi: 79, velocity: 0.7, duration: 1.2, preset: 'alto', articulation: 'tongue' });
```

| Parameter | Bereich | Standard | Bedeutung |
|---|---|---|---|
| `midi` | 60 bis 98, auch gebrochen | 79 | Tonhöhe, wird auf den Bereich begrenzt |
| `velocity` | 0 bis 1 | 0,8 | Blasdruck |
| `duration` | 0,02 bis 30 s | 1 | Dauer bis zum Absetzen des Atems |
| `seed` | beliebige Zahl | 1 | Atemrauschen und Drift, gleiche Argumente ergeben dasselbe Signal |
| `preset` | `'soprano'`, `'alto'`, `'tenor'` | `'soprano'` | Größe |
| `vibrato` | `false`, `true`, 0 bis 2 | aus | Atemvibrato, eine Zahl skaliert die Tiefe |
| `articulation` | `'tongue'`, `'legato'` | `'tongue'` | gestoßen oder gebunden |

Das Ergebnis ist ein `Float64Array` in Mono bei 48 kHz, einschließlich Ausklang. Erstes und letztes Sample sind null. Unbekannte Werte für `preset` oder `articulation` und nicht endliche Zahlen lösen einen Fehler mit dem Namen des Parameters aus, zu große oder zu kleine Zahlen werden begrenzt.

Der übliche Umfang steht in `meta.ranges`: Sopran C5 bis D7 (72 bis 98), Alt F4 bis G6 (65 bis 91), Tenor C4 bis D6 (60 bis 86). Außerhalb davon verlängert oder verkürzt das Modell einfach das Rohr.

## Die Strahlmaschine

Gerechnet wird mit 96 kHz. Am Ende filtert ein Kaiser-Tiefpass bei 20,5 kHz, dann wird auf 48 kHz heruntergetastet. Der Strahl ist eine harte Nichtlinearität, und bei hohen Tönen hat eine Periode bei 48 kHz nur gut zehn Samples. Die doppelte Rate hält gespiegelte Obertöne fern und macht die Laufzeiten genauer.

### Rohr

Das Rohr ist eine Verzögerungsleitung mit Lagrange-Interpolation dritter Ordnung. Bei einem an beiden Enden offenen Rohr kehren beide Reflexionen das Vorzeichen um, nach einem Umlauf ist die Welle wieder gleichphasig. Ein Umlauf dauert also eine Periode des Rohrgrundtons:

```
D = m · T − τ_TP(f) − τ_DC(f),    e = g · TP(Rohr(D))
```

`T` ist die Periode des gespielten Tons, `m` die Nummer der Resonanz, auf der er läuft. `τ_TP` und `τ_DC` sind die Phasenlaufzeiten von Verlusttiefpass und DC-Sperre bei `f`, sie werden analytisch abgezogen. `g` sammelt die Verluste an Wand und Mundloch.

Ein unten verschlossenes (gedacktes) Rohr wie bei der Panflöte reflektiert am geschlossenen Ende ohne Vorzeichenwechsel. Dann ist `D = T/2` und die Schleife hat das Vorzeichen −1. Nach zwei Umläufen ist die Welle wieder gleichphasig, deshalb klingen nur ungerade Teiltöne.

### Luftstrahl

Der Strahl verlässt den Spalt mit der Geschwindigkeit `U = √P` (Bernoulli, dimensionslos). Störungen laufen mit etwa der halben Strahlgeschwindigkeit zur Schneide, das ergibt eine Laufzeit, die mit dem Druck kürzer wird:

```
τ = r · T · min(1,3; √P₀ / U)
η = TP(TP(e(t − τ)))                      zwei Tiefpässe bei 3 f
q = U · tanh(s · (η + n · Turbulenz) + b)
Antrieb = −G · (q + a · T/2π · dq/dt)
```

`r` ist die Strahllaufzeit in Perioden beim Zieldruck `P₀`. Die S-Kurve beschreibt, wie der ausgelenkte Strahl den Fluss zwischen innen und außen aufteilt. Der Versatz `b` setzt den Strahl neben die Schneide und erzeugt gerade Teiltöne. Der Antrieb wirkt als Druckquelle, zum Teil proportional zum Fluss, zum Teil zu dessen Ableitung (Jet-Drive-Modell nach Verge und Fabre). Abgestrahlt wird die Ableitung des Flusses am Mundloch, durch zwei Tiefpässe geglättet, dazu ein direkter Anteil gefilterten Rauschens für das hörbare Anblasgeräusch.

Welche Resonanz anspricht, entscheidet `r`. Um 0,45 bis 0,55 spricht der gewünschte Ton an, kürzere Laufzeiten ziehen in eine höhere Resonanz, längere in eine tiefere.

### Gefäß

Die Okarina hat kein Rohr, sondern einen Hohlraum mit einer einzigen Resonanz. `vesselTone` ersetzt die Verzögerungsleitung durch einen gedämpften Schwinger mit der Güte `Q`, symplektisch integriert:

```
x' = ω₀ · v,    v' = ω₀ · (Stoß · U − G · (q + a · T/2π · dq/dt) − x − v/Q)
```

`x` ist die Luft, die im Gefäß zusammengedrückt wird, `v` der Fluss durch das Fenster. Der Strahl liest `v` mit der Laufzeit `τ`.

### Atem und Zunge

`voice.mjs` baut für jeden Ton vier Verläufe bei 96 kHz:

```
P(t) = A(t) · P₀ · (1 + w · Drift(t) + k_v · Vibrato(t) + κ · e^(−t/τ_κ))
Chiff(t) = 1 + c · e^(−t/τ_c)
```

`A` ist die Atemhüllkurve mit Kosinusflanken. `P₀ = p₀ + p₁ · velocity`. Der Druckstoß `κ` steht für das Lösen der Zunge. `Chiff` vervielfacht beim Einsatz das Rauschen am Strahl und im Anblasgeräusch, dazu kommt in den ersten Millisekunden ein kurzer Druckpuls ins Rohr. Gebundene Töne haben einen 1,8fach längeren Anstieg, ein Viertel des Druckstoßes, 30 % des Rauschstoßes und ein Zehntel des Pulses. Die Drift ist tiefpassgefiltertes Rauschen bei 1,2 Hz, deterministisch aus `seed` und Tonhöhe. Vibrato setzt nach einer Verzögerung ein und wächst weich an. Biegungen (Panflöte, Shakuhachi) ändern die Laufzeit von Rohr und Strahl mit dem Tonhöhenverhältnis.

## Was die Blockflöte ausmacht

Der Kernspalt formt den Strahl immer gleich. Der Spieler kann weder die Lippenöffnung noch den Abstand zur Schneide ändern, mehr Druck macht den Ton vor allem höher. Das Modell gibt `velocity` deshalb nur wenig Druck (`P₀ = 0,75 + 0,25 · velocity`), der Rest geht in den Pegel. Die Schneide sitzt fast mittig im Strahl (`b` = 0,45 bis 0,55 statt 0,8 bei der Querflöte), die geraden Teiltöne sind entsprechend schwach. Der gestoßene Ton beginnt mit einem deutlichen Rauschstoß (`c` = 4, `τ_c` = 10 ms), dem typischen Chiff. Das Anblasgeräusch im gehaltenen Ton ist leiser als bei Querflöte und Panflöte.

| | Sopran | Alt | Tenor |
|---|---|---|---|
| Verlusttiefpass | 5,5 kHz | 4,2 kHz | 3,2 kHz |
| Anstieg je Halbton | 50 Hz | 50 Hz | 50 Hz |
| Abstrahltiefpass | min(4,5 kHz; 2 f) | min(3,6 kHz; 2,2 f) | min(3 kHz; 2,6 f) |
| Versatz `b` | 0,45 | 0,5 | 0,55 |
| Atemrauschen | 0,004 | 0,005 | 0,006 |

Gemeinsam: `g` = 0,93, `G` = 0,4, `s` = 1,6, `a` = 0,2, Anstieg 12 ms, Absetzen 40 ms. Das Vibrato (5 Hz, Tiefe 0,6) ist ausgeschaltet, wie im Barockspiel üblich.

Register: die erste Oktave auf der ersten Resonanz, ab der None über dem tiefsten Ton mit halb geöffnetem Daumenloch auf der zweiten, ab der Sexte der zweiten Oktave auf der dritten. Die Strahllaufzeit ist 0,52 Perioden (dritte Resonanz 0,45) und wird zum oberen Ende jedes Registers um bis zu 0,05 kürzer. Ohne das fiel der höchste Ton des Sopran bei einzelnen Seeds auf die zweite Resonanz zurück.

Pegel: `3 · Preset-Pegel · (523 Hz / f)^0,75 · (0,6 + 0,4 · velocity)`, der lauteste Ton liegt bei etwa −3 dBFS.

## Stimmung

Die Phase des Strahls zieht den Ton von der Rohrresonanz weg, bei der Blockflöte um −17 bis +3 Cent je nach Register. `calibrate.mjs` rendert jeden Halbton jedes Presets bei vier Anschlagstärken (0,1, 0,4, 0,7, 1) und drei Seeds ohne Vibrato, misst die Grundfrequenz zwischen 0,5 und 1,3 s (Hann-Fenster, achtfaches Auffüllen mit Nullen, parabolische Interpolation auf dem logarithmischen Betrag) und schreibt den Mittelwert in `tuning.mjs`. Ein zweiter Durchlauf mit angewandter Korrektur misst den Rest und addiert ihn. `render()` verstimmt das Rohr um den negativen Tabellenwert, zwischen Halbtönen und Anschlagstärken wird linear interpoliert.

```sh
node instruments/recorder/calibrate.mjs recorder
```

## Messungen

- Tonhöhe nach der Korrektur, jeder Halbton aller Presets, Anschlag 0,05 bis 1, andere Seeds als bei der Kalibrierung: größte Abweichung 1,7 Cent.
- Register: jeder Halbton, drei Anschlagstärken, gestoßen und gebunden, sechs Seeds: kein Ton läuft auf einer falschen Resonanz.
- Spektrum Sopran G5 bei voller Stärke: zweiter Teilton −32 dB, dritter −12 dB, fünfter −22 dB. Rauschanteil im gehaltenen Ton −25 dB (Tenor, tiefster Ton) bis −44 dB (Sopran, oben).
- Ein Ton von 1 s rechnet in etwa 50 ms.

## Quellen

- M.-P. Verge, A. Hirschberg, R. Caussé (1997): Sound production in recorderlike instruments II. A simulation model. Jet-Drive-Modell.
- B. Fabre, A. Hirschberg (2000): Physical modeling of flue instruments: a review of lumped models.
- N. H. Fletcher, T. D. Rossing (1998): The Physics of Musical Instruments. Strahlinstrumente, Gefäßflöten.
