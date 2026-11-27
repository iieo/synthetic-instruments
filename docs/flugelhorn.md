# Flügelhorn

Physikalisches Modell eines Flügelhorns in B. Es hat dieselbe Rohrlänge und dieselben Griffe wie die Trompete, aber seine Bohrung weitet sich fast vom Mundstück an, das Mundstück hat einen tiefen, trichterförmigen Kessel, und der Schalltrichter ist weit. Deshalb steilen sich die Wellen im Rohr kaum auf, und die hohen Teiltöne kommen schwächer heraus. Es gibt keine Samples und keine gemessenen Impulsantworten.

Dateien:

- `instruments/flugelhorn.mjs`: das Instrument mit seinen drei Presets
- `instruments/flugelhorn/tuning.mjs`: gemessene Stimmkorrektur (erzeugt)
- `instruments/flugelhorn/calibrate.mjs`: misst die Stimmung und schreibt `tuning.mjs`
- `demos/flugelhorn.mjs`: Balladenlinie in B-Dur, schreibt `out/flugelhorn.wav`

Die Lippen-Bohrungs-Stimme kommt aus `instruments/french-horn/lips.mjs` (beschrieben in `docs/french-horn.md`), die Griffwahl aus `instruments/trumpet/bore.mjs`.

## Aufruf

```js
import { render } from './instruments/flugelhorn.mjs';
const y = render({ midi: 70, velocity: 0.6, duration: 1.5, preset: 'dark', seed: 3 });
```

| Parameter | Bereich | Standard | Bedeutung |
|---|---|---|---|
| `midi` | 52 bis 82, auch gebrochen | 65 | klingende Tonhöhe, E3 bis B5 |
| `velocity` | 0,05 bis 1 oder `[start, ende]` | 0,7 | Blasdruck |
| `duration` | 0,02 bis 30 s | 1 | Dauer bis zum Absetzen |
| `seed` | beliebige Zahl | 1 | Zufallsdrift, deterministisch |
| `preset` | `warm`, `dark`, `bright` | `warm` | Klangfarbe |
| `vibrato` | 0 bis 2 | automatisch | ohne Angabe Tiefe 0,35 bei Tönen über 0,8 s |
| `tongue` | `true`, `false`, 0 bis 1 | `true`, bei `dark` 0,4 | Zungenstoß |

Das Ergebnis ist ein `Float64Array` in Mono bei 48 kHz. Nicht endliche Zahlen und unbekannte Presets lösen einen Fehler aus, alles andere wird auf den Bereich begrenzt.

## Was anders ist als bei der Trompete

Beide Instrumente benutzen dieselbe Physik: Die Lippen schwingen als nach außen schlagendes Ventil, das Rohr ist eine Verzögerungsschleife der Laufzeit `n / f` mit Resonanzen bei Vielfachen des Pedaltons B2 (116,5 Hz), der Trichter reflektiert tiefe Anteile und strahlt hohe ab. Die Griffe sind die der Trompete: Naturton 2, 3, 4, 5, 6, 8, 9, 10 oder 12 mit 0 bis 6 Halbtönen Ventilrohr.

Die Unterschiede liegen in den Zahlen:

| Größe | Trompete | Flügelhorn |
|---|---|---|
| Nichtlineare Strecke vor dem Trichter | 0,7 m | 0,35 m (bright 0,9 m) |
| Grenzfrequenz der Reflexion am Trichter | 1,4 kHz | 1,1 kHz, Güte 0,55 |
| Anteil tiefer Abstrahlung | keiner | 35 % des reflektierten Anteils |
| Abstrahlfilter | keiner (offen) | Tiefpass 2,3 kHz, +3 dB bei 550 Hz |
| Lippengüte | 6 | 7, steigend auf höheren Naturtönen |

Die kurze nichtlineare Strecke steht für den kurzen zylindrischen Teil: Hinter den Ventilen beginnt beim Flügelhorn schon der Kegel, in dem die Amplitude mit wachsendem Querschnitt sinkt und sich keine Stoßfront mehr bildet. Der tiefe Kessel des Mundstücks und der weite Trichter sind als Tiefpass auf der Abstrahlung zusammengefasst.

Blasdruck: `p_m = (700 Pa + 4800 Pa · v^2,2) · (1 + 0,015 · Halbtöne über B3)`.

## Presets

| Preset | Abstrahlung | Druck | Anstoß |
|---|---|---|---|
| `warm` | Tiefpass 2,3 kHz, +3 dB bei 550 Hz | 700 + 4800 · v^2,2 | Zunge |
| `dark` | Tiefpass 1,5 kHz, +4 dB bei 450 Hz | 700 + 4500 · v^2,2 | weich (0,4) |
| `bright` | Tiefpass 3,6 kHz, +3 dB bei 1,3 kHz | 1000 + 5200 · v^2,2, längere nichtlineare Strecke | Zunge |

Spektraler Schwerpunkt bei D4 (62), leise und laut: warm 490 und 650 Hz, dark 430 und 520 Hz, bright 630 und 900 Hz. Die Trompete liegt bei C4 und Velocity 0,8 um 950 Hz.

## Stimmung

Die Lippe zieht den Ton 20 bis 45 Cent über die Rohrresonanz. `calibrate.mjs` misst das für jedes Preset, jeden Halbton und elf Anschlagstärken und schreibt die Tabelle `tuning.mjs`, `render()` verkürzt Schleife und Lippenfrequenz um diesen Betrag. Nach Änderungen am Modell `node instruments/flugelhorn/calibrate.mjs` dreimal aufrufen.

## Messungen

- Tonhöhe: alle Presets, jeder Halbton von 52 bis 82, Velocity 0,05 bis 1 in fünf Stufen, Seeds 1, 2,5 und 99, ohne Vibrato: größte Abweichung 0,9 Cent. Kein Sprung in einen anderen Naturton.
- Pegel: lautester Ton je Preset um −3 dBFS, größter Sprung zwischen zwei Samples 0,28 der Spitze. Erstes und letztes Sample sind null.
- Ansprache (halber Endpegel): 20 bis 30 ms über den ganzen Umfang.
- Rechenzeit: etwa 0,1 s für eine Sekunde Ton.
- Demo `out/flugelhorn.wav`: 26 s, Stereo mit Raum, Spitze −3 dBFS, −14,5 LUFS.

## Grenzen

- Die Kegelform ist nicht als eigene Bohrung gerechnet. Sie steckt in der kurzen nichtlinearen Strecke, in der tieferen Trichtergrenze und im Abstrahlfilter.
- Wie bei der Trompete gibt es keine gebundenen Töne mit durchgehendem Luftstrom, jede Note wird einzeln gerendert.

## Quellen

- A. H. Benade: *Fundamentals of Musical Acoustics*. Oxford University Press, 1976.
- N. H. Fletcher, T. D. Rossing: *The Physics of Musical Instruments*, 2. Aufl., Springer, 1998, Kapitel 14.
- D. M. Campbell, C. Greated, A. Myers: *Musical Instruments*. Oxford University Press, 2004. Flügelhorn und Kornett im Vergleich zur Trompete.
- J. Gilbert, D. M. Campbell, A. Myers, R. W. Pyle: Differences between brass instruments arising from variations in brassiness due to non-linear propagation. Proc. ISMA 2007.
