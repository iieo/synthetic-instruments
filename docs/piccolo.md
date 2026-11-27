# Piccoloflöte

Physikalisches Modell einer Piccoloflöte. Sie ist eine Querflöte von halber Länge und klingt eine Oktave höher, von D5 bis C8. Ein Luftstrahl schlägt an der Kante des Mundlochs hin und her und wird dabei von den Druckwellen im Rohr gesteuert. Keine Samples.

Der Strahl, das Rohr, Atem und Zunge sind in [recorder.md](recorder.md) beschrieben (Abschnitt „Die Strahlmaschine“). Hier steht, was die Piccoloflöte davon unterscheidet.

Dateien:

- `instruments/piccolo.mjs`: das Instrument
- `instruments/piccolo/tuning.mjs`: gemessene Stimmkorrektur, erzeugt mit `node instruments/recorder/calibrate.mjs piccolo`
- `demos/piccolo.mjs`: ein kurzer Marsch in G-Dur, die zweite Strophe auf der Querpfeife, schreibt `out/piccolo.wav`

## Aufruf

```js
import { render } from './instruments/piccolo.mjs';

const y = render({ midi: 93, velocity: 0.8, duration: 0.6, preset: 'concert', vibrato: true });
```

| Parameter | Bereich | Standard | Bedeutung |
|---|---|---|---|
| `midi` | 74 bis 108, auch gebrochen | 86 | klingende Tonhöhe, wird auf den Bereich begrenzt |
| `velocity` | 0 bis 1 | 0,8 | Blasdruck |
| `duration` | 0,02 bis 30 s | 1 | Dauer bis zum Absetzen des Atems |
| `seed` | beliebige Zahl | 1 | Atemrauschen und Drift |
| `preset` | `'concert'`, `'wood'`, `'fife'` | `'concert'` | Bauart |
| `vibrato` | `false`, `true`, 0 bis 2 | Preset | Atemvibrato, eine Zahl skaliert die Tiefe des Presets |
| `articulation` | `'tongue'`, `'legato'` | `'tongue'` | gestoßen oder gebunden |

Ergebnis: `Float64Array`, Mono, 48 kHz, mit Ausklang, erstes und letztes Sample null. Unbekannte Presets und Artikulationen sowie nicht endliche Zahlen werfen einen Fehler.

## Modell

Das Rohr ist an beiden Enden offen, wie bei der Querflöte. Die Griffe folgen dem echten Instrument: die erste Oktave (D5 bis C♯6) auf der ersten Resonanz, die zweite (D6 bis C♯7) mit derselben Rohrlänge auf der zweiten, ab D7 auf der dritten. Die Strahllaufzeit ist 0,55 Perioden, in der dritten Oktave 0,45, weil der Spieler dort den Abstand zur Kante verkürzt.

Gegenüber der Querflöte (`flute.mjs`) ändert sich vor allem der Maßstab. Das Rohr ist halb so lang und eng, die Verluste an der Wand fallen erst bei höheren Frequenzen stark ins Gewicht. Der Verlusttiefpass liegt deshalb höher, und er wächst mit der Tonhöhe:

```
f_TP = max(f_Preset + 60 Hz · (midi − 74), 2,5 f)
```

Die untere Grenze `2,5 f` hält auch die höchsten Töne bei leisem Anblasen in Schwingung, ohne sie war C8 bei `velocity` 0,05 stumm. Der Ton spricht schneller an als bei der Querflöte: Anstieg 15 ms statt 30 ms, Druckstoß der Zunge mit 25 ms statt 40 ms Abklingzeit, Rauschstoß 12 ms.

| | Konzert (Metall) | Holz | Querpfeife |
|---|---|---|---|
| Verlusttiefpass `f_Preset` | 6,5 kHz | 5,2 kHz | 6 kHz |
| Abstrahltiefpass | 5 kHz | 3,8 kHz | 4,5 kHz |
| Rauschen am Strahl | 0,035 | 0,045 | 0,06 |
| Anblasgeräusch | 0,008 | 0,011 | 0,02 |
| Vibrato | 5,6 Hz, Tiefe 1 | 5,3 Hz, Tiefe 0,8 | aus |
| Zunge (Druckstoß, Rauschstoß) | 0,6, 2,5 | 0,5, 2,5 | 0,9, 4 |
| Druck `P₀` | 0,5 + 0,5 v | 0,5 + 0,5 v | 0,65 + 0,35 v |

Die Querpfeife des Spielmannszugs wird ohne Vibrato, mit harter Zunge und konstant hohem Druck gespielt, daher der kleine Spielraum bei `P₀`.

Gemeinsam: `g` = 0,92, `G` = 0,4, `s` = 1,5, `b` = 0,8, `a` = 0,3, Vibrato als Druckvibrato mit ±5 %, Einsatz nach 0,2 s über 0,3 s. Pegel `0,87 · Preset-Pegel · (587 Hz / f)^0,25 · (0,4 + 0,6 · velocity)`, der lauteste Ton liegt bei etwa −3,4 dBFS.

## Messungen

- Ohne Korrektur liegt der Ton in der ersten Oktave etwa 18 Cent zu tief, in der zweiten 9 Cent, in der dritten 1 bis 3 Cent zu hoch. Mit der Tabelle: größte Abweichung 1,8 Cent über alle Halbtöne, Presets und Anschlagstärken 0,05 bis 1, mit anderen Seeds als bei der Kalibrierung.
- Register: kein Ton läuft auf einer falschen Resonanz (jeder Halbton, drei Anschlagstärken, gestoßen und gebunden, vier Seeds).
- Spektrum Konzert bei mittlerer Stärke: D5 mit starkem dritten Teilton (−2 dB) und schwachem zweiten (−17 dB), D6 schon deutlich reiner (dritter Teilton −8 dB), ab D7 fast nur Grundton. Rauschanteil −34 bis −40 dB, bei der Querpfeife −25 bis −31 dB.
- Ein Ton von 1 s rechnet in etwa 50 ms.
