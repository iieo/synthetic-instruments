# Fagott und Kontrafagott

Physikalisches Modell eines Doppelrohrblattinstruments auf einer langen, gefalteten Kegelbohrung. Der Ton entsteht aus der Rückkopplung zwischen dem Rohrblatt, das den Luftstrom steuert, und den Druckwellen im Kegel. Es gibt keine Samples, keine gemessenen Impulsantworten und keine Soundfont-Daten. Das Modell folgt in seinem Aufbau der Oboe (`docs/oboe.md`), ist aber als eigene Stimme geschrieben, damit auch der Dudelsack sie nutzen kann, und an die viel tieferen Töne angepasst.

Dateien:

- `instruments/bassoon.mjs`: das Instrument (`meta`, `render`)
- `instruments/bassoon/reed.mjs`: die Rohrblatt-Kegel-Stimme mit wechselnden Griffen und die Bordunpfeife des Dudelsacks
- `instruments/bassoon/presets.mjs`: Bohrungs- und Rohrblattdaten für Fagott und Kontrafagott
- `instruments/bassoon/tuning.mjs`: gemessene Stimmkorrektur (erzeugt)
- `instruments/bassoon/calibrate.mjs`: misst die Stimmung und schreibt `tuning.mjs`
- `demos/bassoon.mjs`: ein leichter Marsch in g-Moll, schreibt `out/bassoon.wav`

## Aufruf

```js
import { render, meta } from './instruments/bassoon.mjs';
// meta.ranges = { bassoon: [34, 75], contrabassoon: [22, 58] }
const y = render({ midi: 46, velocity: 0.7, duration: 1, preset: 'bassoon', articulation: 'staccato' });
```

| Parameter | Bereich | Standard | Bedeutung |
|---|---|---|---|
| `midi` | 22 bis 75, auch gebrochen | 46 (Kontrafagott 34) | Tonhöhe, außerhalb des Presetumfangs um Oktaven verschoben |
| `velocity` | 0,05 bis 1 oder `[start, ende]` | 0,7 | Blasdruck |
| `duration` | 0,02 bis 30 s | 1 | Dauer bis zum Absetzen |
| `seed` | beliebige Zahl | 1 | Zufallsdrift und Atemrauschen, deterministisch |
| `preset` | `bassoon`, `contrabassoon` | `bassoon` | Instrument |
| `articulation` | `tongue`, `legato`, `staccato` | `tongue` | gestoßen, gebunden, kurz gestoßen (höchstens 0,12 s) |
| `vibrato` | 0 bis 1,5 | automatisch | ohne Angabe verzögertes Vibrato bei Tönen über 0,6 s |
| `breath` | 0 bis 2 | 1 | Anteil von Turbulenz und Atemrauschen |

Das Fagott spielt B1 bis Es5 (34 bis 75), das Kontrafagott B0 bis B3 (22 bis 58). Eine Note außerhalb des gewählten Presets wird um ganze Oktaven in seinen Umfang gelegt. Nicht endliche Zahlen und unbekannte Werte für `preset` oder `articulation` lösen einen Fehler aus.

## Bohrung

Wie bei der Oboe ist der Kegelstumpf ein Paar paralleler Wellenleiter am Rohrblatt: das Hauptrohr bis zum offenen Ende und ein kurzes offenes Rohr so lang wie die fehlende Kegelspitze `x₀`. Ihre gemeinsame Eingangsadmittanz `Y = −j (cot kL + cot k x₀) / Z_c` hat Nullstellen bei allen Vielfachen von `c / 2(L + x₀)`, der Kegel hat also alle Teiltöne und überbläst in die Oktave. Beim Fagott zählt das gebogene S-Rohr zwischen Rohrblatt und Flügel zur fehlenden Spitze.

| Größe | Fagott | Kontrafagott |
|---|---|---|
| fehlende Spitze `x₀` | 0,20 m | 0,32 m |
| Grenzfrequenz des Tonlochgitters | 520 Hz + 12 Hz je Halbton | 300 Hz + 8 Hz je Halbton |
| Hochpass am Ende | 8 Hz | 4 Hz |
| Wandverlust | 0,972 | 0,972 |

Das Tonlochgitter des Fagotts hat eine sehr tiefe Grenzfrequenz. Darüber läuft die Welle durch die offenen Löcher hinaus, statt zurückzukommen. Daher kommt der Charakter des Fagotts: kräftige tiefe Teiltöne, darüber schnell abnehmend. Der Hochpass am Ende hält Gleichanteile aus der Schleife. Bei der Oboe sitzt er bei 30 Hz, beim Fagott hätte er bei B1 (58 Hz) die Schleifenverstärkung auf 0,87 gedrückt, und der tiefste Ton sprang nicht an. Deshalb liegt er hier bei 8 Hz, beim Kontrafagott bei 4 Hz.

## Rohrblatt

Fluss nach Bernoulli durch den Spalt, `u = ζ h sign(Δp) √|Δp|`, mit `Δp = γ − p` und `p = a₁ + a₂ + u/2`. Die quadratische Gleichung in `u` wird geschlossen gelöst. Die Blätter sind ein gedämpfter Feder-Masse-Schwinger, angetrieben vom Druckunterschied des vorigen Samples:

```
x'' + (ω_r / Q) x' + ω_r² x = ω_r² Δp,    h = max(0, 1 − x),    Q = 4
```

Die Resonanz des Blatts sitzt knapp über dem Ton: im ersten Register bei 1,15 · f, darüber bei 1,3 · f. Im ersten Register lässt das die tiefen Töne schneller anspringen, darüber hält 1,3 den Ton sicher auf der gewünschten Resonanz. `ζ` = 1,1 (Kontrafagott 1,35), `γ` = 0,44 bis 0,66 je nach `velocity` (Kontrafagott 0,5 bis 0,7).

## Register

| | Fagott | Kontrafagott | Modell |
|---|---|---|---|
| erstes Register | bis F3 (53) | bis F2 (41) | erste Resonanz |
| zweites Register | Fis3 bis Es4 (54 bis 63) | Fis2 bis F3 (42 bis 53) | zweite Resonanz, Registerloch offen |
| darüber | ab E4 (64) | ab Fis3 (54) | verkürzte Bohrung, erste Resonanz |

Im zweiten Register bleibt die Bohrung so lang wie eine Oktave tiefer, und ein Registerloch mit Massenträgheit bei 0,92 des Wegs zum ersten Druckknoten schwächt die tiefere Resonanz. Das entspricht den Überblasklappen des Fagotts. Über Es4 spielt das Modell kürzere Bohrungen auf der ersten Resonanz, denn die echten Griffe dort sind Gabelgriffe, die sich mit einem einzigen Registerloch nicht nachbilden lassen. Mit E4 noch im zweiten Register sprang der Ton leise in die Oktave.

## Abstrahlung

Wie bei der Oboe: Ableitung des Flusses am Ende plus der Anteil, den das Tonlochgitter durchlässt. Danach ein Hochpass (Fagott 220 Hz, Kontrafagott 90 Hz), feste Formanten und zwei Tiefpässe:

| | Formanten | Tiefpass |
|---|---|---|
| Fagott | +9 dB bei 480 Hz, +5 dB bei 1,2 kHz, +2 dB bei 2,6 kHz | 4,2 kHz |
| Kontrafagott | +8 dB bei 250 Hz, +5 dB bei 650 Hz, +2 dB bei 1,5 kHz | 2,6 kHz |

Der Formant um 500 Hz ist der bekannteste Zug des Fagottklangs, er bleibt bei jeder Tonhöhe an derselben Stelle. Der Ausgang skaliert mit `(220 Hz / f)^0,8 · (0,35 + 0,65 · velocity)`, weil Ableitung und Hochpass hohe Töne bevorzugen.

Spektraler Schwerpunkt, leise und laut: Fagott B1 360 und 380 Hz, F2 430 und 440 Hz, C4 720 und 800 Hz. Kontrafagott Fis1 230 Hz, C2 270 Hz.

## Anstoß und Ausklang

Gestoßen baut sich der Druck in 12 ms hinter der Zunge auf, die Zunge gibt das Blatt nach 10 ms innerhalb von 4 ms frei. Gebunden öffnet sich das Blatt in 12 ms, der Druck steigt in 35 ms (Kontrafagott 45 ms). In den ersten Zehntelsekunden kommt bei tiefen Tönen ein Druckstoß dazu, `γ (1 + κ e^(−t/50 ms))`. Staccato ist ein gestoßener Ton von höchstens 0,12 s. Nach dem Absetzen fällt der Druck in 45 ms, die Bohrung klingt 0,3 s (Kontrafagott 0,4 s) aus.

Zeit bis zum halben Endpegel: Fagott B1 270 bis 360 ms, B2 70 ms, ab B3 30 ms und weniger. Kontrafagott B0 580 bis 680 ms, E1 240 ms, B1 120 bis 140 ms, B2 40 bis 50 ms. Die tiefsten Töne des Kontrafagotts brauchen also über eine halbe Sekunde, und ihre Tonhöhe steigt danach noch eine gute Sekunde lang um etwa 5 Cent.

## Stimmung

Ohne Korrektur liegt das Modell zwischen −82 und +22 Cent neben der Kegelresonanz, am weitesten oben im ersten Register. `calibrate.mjs` misst die Abweichung für jeden Halbton beider Presets und sieben Anschlagstärken (Fenster von 0,6 bis 1,3 s, ohne Vibrato und Atem) und schreibt sie nach `tuning.mjs`. Die Korrektur verlängert oder verkürzt die Bohrung. Weil die Tonhöhe nicht linear auf die Korrektur reagiert, braucht die Tabelle fünf bis sieben Durchläufe von `node instruments/bassoon/calibrate.mjs`, bis sie steht.

## Messungen

- Tonhöhe: jeder Halbton beider Presets, Velocity 0,05, 0,3, 0,6, 0,85 und 1, Seeds 1, 2,5 und 99, ohne Vibrato: größte Abweichung 3,2 Cent. Kein Sprung in Oktave oder Duodezime, keine Anteile bei halber Frequenz über −30 dB.
- Pegel: der lauteste Ton je Preset liegt bei −3,2 dBFS (Vibrato 1,5 und Atem 2), ohne Vibrato um −4 dBFS. Größter Sprung zwischen zwei Samples 0,24 der Spitze, mit Atem 2 0,44. Erstes und letztes Sample sind null.
- Rechenzeit: etwa 0,1 s für eine Sekunde Ton.
- Demo `out/bassoon.wav`: 18 s, Mono mit Raum, Spitze −3 dBFS, −19,2 LUFS.

## Grenzen

- Die tiefsten vier Töne des Kontrafagotts sprechen langsam an und ziehen in langen Tönen noch etwas nach oben.
- Gabelgriffe und Halblöcher sind nicht als eigene Bohrung modelliert, das dritte Register ist eine verkürzte Bohrung.
- Das S-Rohr steckt nur in der Länge der fehlenden Spitze, seine Biegung und Wandverluste fehlen.

## Quellen

- A. H. Benade: *Fundamentals of Musical Acoustics*. Oxford University Press, 1976. Tonlochgitter und Grenzfrequenz, Kegelbohrung.
- N. H. Fletcher, T. D. Rossing: *The Physics of Musical Instruments*, 2. Aufl., Springer, 1998, Kapitel 15.
- J.-P. Dalmont, J. Gilbert, J. Kergomard: Reed instruments, from small to large amplitude periodic oscillations and the Helmholtz motion analogy. Acta Acustica 86, 671-684, 2000.
- A. Almeida, C. Vergez, R. Caussé: Quasistatic nonlinear characteristics of double-reed instruments. J. Acoust. Soc. Am. 121(1), 536-546, 2007.
- J. Meyer: *Akustik und musikalische Aufführungspraxis*. PPV, 1995. Formanten des Fagotts.
