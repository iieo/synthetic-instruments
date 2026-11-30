# E-Gitarre Powerchords (DI)

Aufgenommene Powerchords (Grundton und Quinte) einer E-Gitarre in Standardstimmung, direkt aufgenommen (DI) von
Carbonthief. Jeder Akkord ist zweimal eingespielt, eine Aufnahme liegt links, eine rechts. So entsteht das breite,
gedoppelte Gitarrenbild aus Rock und Indie. Ohne Verstärker klingt es trocken, gedacht ist es für einen Verstärker
oder eine Verzerrung im Effektweg.

Dateien:

- `instruments/power-chords-di.mjs`: das Instrument (`meta`, `render`)
- `instruments/sampled/maps/power-chords-di.mjs`: Zonenkarte (erzeugt)
- `samples/power-chords-di/`: die Aufnahmen mit README und Lizenz
- `scripts/sample-defs/pop.mjs`: Auswahl und Bearbeitung, `ui/libraries/pop.mjs`: Quelle und Lizenz

## So spielt man es

Die Tonhöhe ist der Grundton des Powerchords: E2 (40) spielt E5, A2 (45) A5. Powerchords haben keine Terz und
passen zu Dur und Moll. Leise gespielt (unter etwa Velocity 0,43) kommt der mit dem Handballen gedämpfte Anschlag
(Palm Mute) für tuckernde Achtel, laut der offen ausklingende Akkord.

## Auswahl

Aufgenommen sind die Grundtöne E2 bis D#3, gedämpft und offen. Verwendet wird jeder zweite Grundton (E, F#, G#,
A#, C, D) in Stereo, die übrigen werden einen Halbton umgestimmt. Spielbar ist C2 bis G3 (MIDI 36 bis 55),
Töne sind auf 2,6 Sekunden gekürzt.

## Quelle

„Power Chords Std DI“ von Carbonthief, https://files.renoise.com/forum/downloads/Instruments/Carbonthief-Power_Chords_Std_DI/,
laut LICENSE.txt und Beschreibung im Ordner „CC0, Public Domain“ ([CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/)).
Bearbeitet: linke und rechte Aufnahme zu Stereo zusammengelegt, nach 44,1 kHz/16 Bit gewandelt, gekürzt mit
Ausblende, Pegel angeglichen.
Neu aufbereiten: `node scripts/build-samples.mjs power-chords-di`.
