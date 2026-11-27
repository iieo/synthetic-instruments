# Alphorn

Physikalisches Modell eines Alphorns: ein etwa 3,4 m langes, gerades Holzrohr, das sich vom Mundstück bis zum aufgebogenen Becher stetig weitet. Es hat keine Ventile und keine Grifflöcher. Die Lippen schwingen als Ventil vor dem Rohr, und das Rohr lässt sie nur auf seinen eigenen Resonanzen schwingen, den Naturtönen. Es gibt keine Samples und keine gemessenen Impulsantworten.

Dateien:

- `instruments/alphorn.mjs`: das Instrument, die Grundstimmungen und die Zuordnung von MIDI-Noten zu Naturtönen
- `instruments/alphorn/tuning.mjs`: gemessene Stimmkorrektur (erzeugt)
- `instruments/alphorn/calibrate.mjs`: misst die Stimmung und schreibt `tuning.mjs`
- `demos/alphorn.mjs`: ein Ruf mit Echo aus dem Tal, schreibt `out/alphorn.wav`

Die Lippen-Bohrungs-Stimme kommt aus `instruments/french-horn/lips.mjs` (beschrieben in `docs/french-horn.md`).

## Aufruf

```js
import { render, naturalTone, targetMidi } from './instruments/alphorn.mjs';
const y = render({ midi: 71, key: 'f#', preset: 'soft', velocity: 0.6, duration: 2 });
naturalTone(71, 'f#');   // { n: 11, midi: 71.51 }: der elfte Naturton, das Alphorn-Fa
```

| Parameter | Bereich | Standard | Bedeutung |
|---|---|---|---|
| `midi` | 40 bis 80, auch gebrochen | 66 | gewünschte Tonhöhe, wird auf den nächsten Naturton gelegt |
| `key` | `'f#'`, `'f'`, `'g'`, `'e'` | `'f#'` | Grundstimmung, also der Grundton des Rohrs |
| `velocity` | 0,05 bis 1 oder `[start, ende]` | 0,7 | Blasdruck |
| `duration` | 0,02 bis 30 s | 1,5 | Dauer bis zum Absetzen |
| `seed` | beliebige Zahl | 1 | Zufallsdrift, deterministisch |
| `preset` | `soft`, `call` | `soft` | weich oder als kräftiger Ruf |
| `vibrato` | 0 bis 2 | keins | Lippenvibrato |
| `tongue` | `true`, `false`, 0 bis 1 | 0,6 | Stärke des Zungenstoßes |

Nicht endliche Zahlen, unbekannte Presets und unbekannte Grundstimmungen lösen einen Fehler aus.

## Naturtöne und MIDI

Das Rohr hat Resonanzen bei ganzzahligen Vielfachen seines Grundtons `F`. Das Modell spielt den Naturton `n` genau bei `n · F`, nicht bei der nächsten Taste der gleichstufigen Stimmung. Genau das macht den Klang des Alphorns aus: Der 7. Naturton ist 31 Cent zu tief, der 11. liegt fast genau zwischen zwei Halbtönen, der 13. ist 41 Cent zu hoch.

Die vier Grundstimmungen und ihre Rohrlängen:

| `key` | Grundton | Länge etwa |
|---|---|---|
| `'f#'` | Fis1, 46,2 Hz | 3,4 m |
| `'f'` | F1, 43,7 Hz | 3,6 m |
| `'g'` | G1, 49,0 Hz | 3,2 m |
| `'e'` | E1, 41,2 Hz | 3,8 m |

Spielbar sind die Naturtöne 2 bis 16. Der Grundton selbst spricht am echten Instrument kaum an und fehlt deshalb. Für das Alphorn in Fis:

| Naturton | Frequenz | Nächste Taste | Abweichung |
|---|---|---|---|
| 2 | 92,5 Hz | Fis2 (42) | 0 Cent |
| 3 | 138,7 Hz | Cis3 (49) | +2 |
| 4 | 185,0 Hz | Fis3 (54) | 0 |
| 5 | 231,2 Hz | Ais3 (58) | −14 |
| 6 | 277,5 Hz | Cis4 (61) | +2 |
| 7 | 323,7 Hz | E4 (64) | −31 |
| 8 | 370,0 Hz | Fis4 (66) | 0 |
| 9 | 416,2 Hz | Gis4 (68) | +4 |
| 10 | 462,5 Hz | Ais4 (70) | −14 |
| 11 | 508,7 Hz | C5 (72) | −49, zwischen H4 und C5 |
| 12 | 555,0 Hz | Cis5 (73) | +2 |
| 13 | 601,2 Hz | D5 (74) | +41 |
| 14 | 647,5 Hz | E5 (76) | −31 |
| 15 | 693,7 Hz | F5 (77) | −12 |
| 16 | 740,0 Hz | Fis5 (78) | 0 |

Der 11. Naturton heißt in der Volksmusik Alphorn-Fa: In einem Alphorn in C liegt er zwischen F und Fis, also zwischen Quarte und übermäßiger Quarte der Tonart.

Zuordnung: Eine MIDI-Note (auch eine gebrochene) wird auf den Naturton gelegt, der ihr in Cent am nächsten liegt. Tasten unter dem 2. Naturton spielen den 2., Tasten über dem 16. spielen den 16. Mehrere Tasten teilen sich deshalb einen Ton. Beim Alphorn in Fis ergibt das:

| Tasten | 40 bis 45 | 46 bis 51 | 52 bis 55 | 56 bis 59 | 60 bis 62 | 63, 64 | 65 bis 67 | 68 |
|---|---|---|---|---|---|---|---|---|
| Naturton | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 |

| Tasten | 69, 70 | 71, 72 | 73 | 74, 75 | 76 | 77 | 78 bis 80 |
|---|---|---|---|---|---|---|---|
| Naturton | 10 | 11 | 12 | 13 | 14 | 15 | 16 |

`targetMidi({ midi, key })` gibt die tatsächlich klingende Tonhöhe als gebrochene MIDI-Zahl zurück.

## Modell

Die Lippen-Bohrungs-Stimme ist dieselbe wie beim Horn: Feder-Masse-Lippe, Bernoulli-Fluss in geschlossener Form, Verzögerungsschleife der Laufzeit `n / f`, Reflexion am Becher unterhalb der Grenzfrequenz, Abstrahlung des Rests. Die Zahlen sind auf das Alphorn abgestimmt:

| Größe | Wert | Grund |
|---|---|---|
| Radius für den Wellenwiderstand | 8,5 mm | weites Rohr schon nahe dem Mundstück |
| Lippenspalt | 14 mm | breites, flaches Holzmundstück |
| Grenzfrequenz am Becher | 650 Hz, Güte 0,6, Verlust 0,94 | großer Becher |
| Nichtlineare Strecke | 0,4 m (`call` 0,9 m) | die Welle läuft fast nur im Kegel, Stoßfronten bilden sich kaum |
| Abstrahlung | Tiefpass 1,8 kHz, +3 dB bei 350 Hz | Holzwände dämpfen die hohen Teiltöne |
| Blasdruck | `(600 + 4200 · v^2,2) Pa · (1 + 0,015 · Halbtöne über Fis3)` | |

Auf den hohen Naturtönen liegen die Resonanzen dicht: zwischen dem 15. und 16. nur 112 Cent. Eine Lippe, die wie bei der Trompete auf 0,88 des Tons gestimmt ist, läge dort näher am Naturton darunter und schwänge zwischen zwei Resonanzen. Das Modell stimmt die Lippe deshalb auf `max(0,88, 1 − 0,8/n)` des Tons, beim 16. Naturton also auf 0,95, und erhöht ihre Güte von 5 um 7 je acht Naturtöne ab dem fünften. So rasten alle Naturtöne bis zum 16. in allen Stärken sauber ein, und die Tonhöhe ändert sich glatt mit dem Blasdruck.

Preset `call` bläst mit `(900 + 5200 · v^2,2) Pa`, der Druck steigt mit der Tonhöhe nur um 0,4 % je Halbton. Der Becher lässt mehr hohe Teiltöne heraus (Tiefpass 2,8 kHz, +3 dB bei 900 Hz). Steigt der Druck auf den obersten Naturtönen steiler, springt die Lippe bei voller Stärke in eine zweite, 13 Cent höhere Schwingungsform.

## Stimmung

Die Lippe zieht den Ton 10 bis 55 Cent über die Resonanz des Rohrs, am meisten auf den tiefen Naturtönen bei vollem Druck. `calibrate.mjs` misst die Abweichung je Preset, Grundstimmung, Naturton und elf Anschlagstärken gegen das exakte `n · F` und schreibt `tuning.mjs`. Nach Änderungen am Modell `node instruments/alphorn/calibrate.mjs` dreimal aufrufen.

## Messungen

- Tonhöhe gegen `n · F`: alle vier Grundstimmungen, beide Presets, alle Naturtöne von 2 bis 16, Velocity 0,05 bis 1 in fünf Stufen, Seeds 1 und 99: größte Abweichung 1,8 Cent.
- Pegel: lautester Ton je Preset um −3 dBFS, größter Sprung zwischen zwei Samples 0,22 der Spitze. Erstes und letztes Sample sind null.
- Ansprache (halber Endpegel, Zungenstoß 0,6): 60 bis 130 ms, leise etwas länger als laut.
- Spektraler Schwerpunkt bei Fis4 (8. Naturton): `soft` 420 bis 500 Hz, `call` 590 bis 750 Hz.
- Rechenzeit: etwa 0,1 s für eine Sekunde Ton.
- Demo `out/alphorn.wav`: 36 s, Stereo mit zwei Echos aus dem Tal (0,95 s und 1,9 s, abgedunkelt) und Raum, Spitze −3 dBFS, −14,6 LUFS.

## Grenzen

- Die Holzwand ist nur als Tiefpass auf der Abstrahlung berücksichtigt, ihre Verluste in der Bohrung stecken im Reflexionsverlust am Becher.
- Echte Alphörner haben keine exakt harmonischen Resonanzen, die oberen Naturtöne weichen je nach Bauform um einige Cent ab. Das Modell spielt die reine Reihe `n · F`.
- Bindungen über mehrere Naturtöne in einem Atem gibt es nicht, jede Note beginnt neu.

## Quellen

- A. H. Benade: *Fundamentals of Musical Acoustics*. Oxford University Press, 1976. Naturtonreihe und Schalltrichter.
- N. H. Fletcher, T. D. Rossing: *The Physics of Musical Instruments*, 2. Aufl., Springer, 1998, Kapitel 14.
- S. J. Elliott, J. M. Bowsher: Regeneration in brass wind instruments. J. Sound Vib. 83(2), 181-217, 1982.
- B. Bachmann-Geiser: *Das Alphorn. Vom Lock- zum Rockinstrument*. Haupt, 1999. Bauformen, Stimmungen und das Alphorn-Fa.
