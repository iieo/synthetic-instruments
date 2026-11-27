# Dudelsack

Physikalisches Modell eines schottischen Great Highland Bagpipe: eine Spielpfeife (Chanter) mit Doppelrohrblatt auf einer kurzen, weiten Kegelbohrung, dazu zwei Tenorbordune und ein Bassbordun aus zylindrischen Rohren mit einfachen Schilfblättern. Der Sack hält den Druck konstant, deshalb setzt der Ton nie ab, und Noten werden statt mit der Zunge durch kurze Vorschläge getrennt. Es gibt keine Samples und keine gemessenen Impulsantworten.

Dateien:

- `instruments/bagpipes.mjs`: das Instrument, die Tonleiter der Spielpfeife, Vorschläge und Bordune
- `instruments/bagpipes/tuning.mjs`: gemessene Stimmkorrektur für Spielpfeife und Bordune (erzeugt)
- `instruments/bagpipes/calibrate.mjs`: misst die Stimmung und schreibt `tuning.mjs`
- `demos/bagpipes.mjs`: ein langsamer Marsch über den Bordunen, schreibt `out/bagpipes.wav`

Die Rohrblattstimme der Spielpfeife und die Bordunpfeife stehen in `instruments/bassoon/reed.mjs` (siehe auch `docs/bassoon.md`).

## Aufruf

```js
import { render, renderDrones, targetMidi } from './instruments/bagpipes.mjs';
const y = render({ midi: 74, duration: 1, preset: 'highland', grace: 'high-g' });
const drones = renderDrones({ duration: 30 });    // nur die drei Bordune, für längere Stücke
```

| Parameter | Bereich | Standard | Bedeutung |
|---|---|---|---|
| `midi` | 67 bis 81, auch gebrochen | 69 | Tonhöhe, wird je nach `scale` auf einen Ton der Spielpfeife gelegt |
| `velocity` | 0,05 bis 1 oder `[start, ende]` | 0,8 | Sackdruck, ändert den Klang nur wenig |
| `duration` | 0,02 bis 30 s | 1 | Dauer |
| `seed` | beliebige Zahl | 1 | Zufallsdrift, deterministisch |
| `preset` | `highland`, `chanter` | `highland` | mit Bordunen oder nur die Spielpfeife |
| `grace` | `high-g`, `off`, `d`, `e` | `high-g` | Vorschlag vor der Note |
| `scale` | `chanter`, `equal` | `chanter` | Tonleiter der Spielpfeife oder chromatisch |

Nicht endliche Zahlen und unbekannte Werte für `preset`, `grace` oder `scale` lösen einen Fehler aus.

## Tonleiter und MIDI

Die Spielpfeife hat neun Töne vom tiefen G bis zum hohen A. Sie sind rein auf ihr tiefes A gestimmt, das hier als A4 (MIDI 69, 440 Hz) klingt:

| Ton | Verhältnis | klingend | Abweichung von der Taste |
|---|---|---|---|
| tiefes G | 8/9 | 391,1 Hz | G4 −4 Cent |
| tiefes A | 1 | 440,0 Hz | A4 |
| H | 9/8 | 495,0 Hz | H4 +4 |
| Cis | 5/4 | 550,0 Hz | Cis5 −14 |
| D | 4/3 | 586,7 Hz | D5 −2 |
| E | 3/2 | 660,0 Hz | E5 +2 |
| Fis | 5/3 | 733,3 Hz | Fis5 −16 |
| hohes G | 7/4 | 770,0 Hz | G5 −31 |
| hohes A | 2 | 880,0 Hz | A5 |

Mit `scale: 'chanter'` wird jede MIDI-Note auf den nächsten dieser Töne gelegt, Halbtöne dazwischen gibt es nicht, und mehrere Tasten teilen sich einen Ton. Mit `scale: 'equal'` spielt die Spielpfeife jeden Halbton von 67 bis 81 gleichstufig, wie es auf einem Übungschanter mit Gabelgriffen ungefähr ginge. `targetMidi({ midi, scale })` gibt die klingende Tonhöhe zurück.

Echte Highland-Spielpfeifen stehen heute deutlich höher, ihr tiefes A liegt um 475 Hz, etwas über B4. Das Modell bleibt bei 440 Hz, damit es mit den anderen Instrumenten zusammenpasst.

Die Bordune: zwei Tenorbordune auf A3 (220 Hz), eine Oktave unter dem tiefen A, und ein Bassbordun auf A2 (110 Hz). Die beiden Tenorbordune sind um ±0,4 Cent gegeneinander verstimmt, wie nach Gehör gestimmt, und schweben deshalb sehr langsam.

## Spielpfeife

Dieselbe Kegelstimme wie beim Fagott, mit Zahlen für die kurze, weite Spielpfeife und das harte Rohrblatt unter hohem Sackdruck:

| Größe | Wert |
|---|---|
| fehlende Kegelspitze `x₀` | 0,03 m |
| Grenzfrequenz des Tonlochgitters | 2,4 kHz + 30 Hz je Halbton |
| Rohrblatt | `ζ` = 1,1, `γ` = 0,62 bis 0,78, Resonanz bei 1,3 · f, Güte 4 |
| Abstrahlung | Hochpass 500 Hz, +6 dB bei 1,3 kHz, +6 dB bei 3,1 kHz, Tiefpass 7,5 kHz |

Mit `γ` über 0,6 schließt das Blatt in jeder Periode für einen Teil der Zeit ganz. Das gibt dem Chanter sein dichtes, helles Spektrum: Teiltöne bis etwa 3 kHz liegen nur 5 bis 20 dB unter dem stärksten, der spektrale Schwerpunkt liegt zwischen 1,4 kHz (tiefes G) und 2,1 kHz (hohes A). Alle Töne laufen auf der ersten Resonanz.

Kein Ton beginnt mit der Zunge: Das Blatt öffnet in 12 ms, der Druck steigt in 15 ms, in den ersten 40 ms hilft ein Druckstoß beim Anspringen.

## Vorschläge

Vor die Note setzt das Modell einen 32 ms langen Vorschlag auf einem höheren Ton der Spielpfeife: `'high-g'` (das hohe G, der häufigste), `'d'` oder `'e'`. Liegt der gewählte Vorschlag nicht über der Note, nimmt das Modell das hohe A, auf dem hohen A selbst fällt er weg. Ist die Note kürzer als 64 ms, gibt es keinen Vorschlag.

Der Griffwechsel ist ein gleitender Übergang aller Leitungslängen über 3 ms. Die Resonanz des Blatts und das Tonlochfilter wechseln in der Mitte dieses Übergangs, das Blatt behält dabei Lage und Geschwindigkeit. Ein frisch angelegtes Filter hätte das Blatt in einem Sample zurückgesetzt und geknackt.

Mit Vorschlag springt der Ton in 20 ms an, ohne Vorschlag in 50 ms (Cis) bis 120 ms (tiefes G).

## Bordune

Ein Bordun ist ein zylindrisches Rohr, am oberen Ende durch ein einfaches Schilfblatt verschlossen, am anderen offen. Das ist ein Viertelwellenresonator mit vorwiegend ungeraden Teiltönen, wie bei der Klarinette:

```
p = 2a + u,    u = ζ h sign(γ − p) √|γ − p|,    h = max(0, 1 − x),    a(t) = −g · TP·HP(b(t − 1/(2f)))
```

`a` ist die zurücklaufende, `b = p − a` die hinauslaufende Welle. Am offenen Ende kehrt die Reflexion das Vorzeichen um, die Schleife hat damit die Periode `1/f`. Das Bordunblatt ist leicht und steif, seine eigene Resonanz liegt weit über dem Ton: Es folgt dem Druckunterschied über einen Tiefpass bei 2,5 kHz fast sofort. `γ` = 0,55, `ζ` = 0,45, Reflexionsverlust 0,95, Tiefpass am Ende 3,2 kHz. Abgestrahlt wird die Ableitung des Teils, den das Ende nicht reflektiert, geglättet durch einen Tiefpass bei 5 kHz für den weiten Aufsatz am oberen Ende.

Eine erste Fassung stimmte die Bordunblätter wie das Chanterblatt auf das Dreifache des Tons. Dann schwangen sie auf hohen Teiltönen statt auf dem Grundton.

Die Bordune setzen über 0,25 bis 0,35 s ein, so wie sie anspringen, wenn sich der Sack füllt. Im Preset `highland` bekommt jede Note ihre eigenen Bordune. Für ein Stück liefert `renderDrones()` die drei Bordune einmal über die ganze Dauer, die Spielpfeife spielt dann mit `preset: 'chanter'`.

## Stimmung

`calibrate.mjs` misst die Spielpfeife für jeden Halbton von 67 bis 81 und fünf Anschlagstärken (gleichstufig, ohne Vorschlag) und interpoliert dazwischen, auch für die reinen Töne der Tonleiter. Die Spielpfeife liegt ohne Korrektur 6 bis 7 Cent zu hoch. Die Bordune liegen ohne Korrektur viel tiefer, weil das nachgiebige Blatt die Luftsäule verlängert: der Bassbordun um 110 Cent, die Tenorbordune um 62 Cent. Sie spielen fast nur ungerade Teiltöne, deshalb misst `calibrate.mjs` ihre Periode über die Autokorrelation. Nach Änderungen am Modell `node instruments/bagpipes/calibrate.mjs` zweimal aufrufen.

## Messungen

- Tonhöhe der Spielpfeife: alle neun Töne und alle Halbtöne im Modus `equal`, Velocity 0,05 bis 1 in fünf Stufen, Seeds 1, 2,5 und 99, mit und ohne Bordune, jeder Vorschlag: größte Abweichung 0,7 Cent. Die Bordune liegen nach der Korrektur auf 0,1 Cent genau.
- Pegel: lautester Ton je Preset um −3 dBFS. Der größte Sprung zwischen zwei Samples ist 0,36 der Spitze, er stammt vom schlagenden Bordunblatt. Erstes und letztes Sample sind null.
- Rechenzeit: etwa 0,15 s für eine Sekunde mit Bordunen, 0,08 s für die Spielpfeife allein.
- Demo `out/bagpipes.wav`: 28 s, Stereo mit Raum, Spitze −3 dBFS, −14,4 LUFS.

## Grenzen

- Der Sack ist nicht modelliert, der Druck ist einfach konstant. Echte Pfeifer schwanken beim Atmen und Drücken um einige Prozent.
- Verzierungen aus mehreren Vorschlägen (Doublings, Taorluath, Birl) gibt es nicht, nur einzelne Vorschläge.
- Im Preset `highland` beginnt jeder Ton mit eigenen Bordunen. Überlappen sich Noten, liegen mehrere Bordune übereinander. Für Musik ist `renderDrones()` mit `preset: 'chanter'` gedacht.
- Die Tonleiter ist eine vereinfachte reine Stimmung. Gemessene Spielpfeifen weichen davon um einige Cent ab, besonders beim hohen G.

## Quellen

- A. H. Benade: *Fundamentals of Musical Acoustics*. Oxford University Press, 1976. Kegelbohrung, Rohrblatt, Tonlochgitter.
- N. H. Fletcher, T. D. Rossing: *The Physics of Musical Instruments*, 2. Aufl., Springer, 1998, Kapitel 15.
- R. D. Ayers, L. J. Eliason, D. Mahgerefteh: The conical bore in musical acoustics. Am. J. Phys. 53(6), 528-537, 1985.
- J. O. Smith: Efficient simulation of the reed-bore and bow-string mechanisms. Proc. ICMC 1986, 275-280.
