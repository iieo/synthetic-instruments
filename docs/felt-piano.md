# Klavier weich (Filz)

Ein weiches, gedämpftes Klavier im Stil eines Filzklaviers, bei dem ein Filzstreifen zwischen Hammer und
Saiten liegt. Es gibt dafür keine freie Aufnahme, deshalb ist der Klang aus dem Headroom-Flügel abgeleitet:
nur die leisesten Anschläge (Stufen 1 und 2), nur das Nahmikrofon, ohne Raum, und ein sanfter Tiefpass mit
12 dB pro Oktave. Die Grenzfrequenz folgt der Note, etwa beim achten Oberton, mindestens 700 Hz und höchstens
3,2 kHz. Damit verschwinden der harte Anschlag und die hellen Obertöne, der Grundton und der Körper jeder Note
bleiben. Für intime Pop- und Lofi-Balladen, als Begleitung unter einer leisen Stimme.

Dateien:

- `instruments/felt-piano.mjs`: das Instrument (`meta`, `render`)
- `instruments/sampled/maps/felt-piano.mjs`: Zonenkarte (erzeugt)
- `samples/felt-piano/`: die Aufnahmen mit README und Lizenz
- `scripts/sample-defs/pop.mjs`: Auswahl und Bearbeitung, `ui/libraries/pop.mjs`: Quelle und Lizenz

## Auswahl

Stützpunkte jede kleine Terz von D#1 bis D#7 in zwei Stufen, je nach Lage auf 1,3 bis 2 Sekunden gekürzt.
Beim Loslassen klingt der Ton in 0,5 Sekunden ab. Spielbar ist E1 bis C7 (MIDI 28 bis 96). Leise gespielt
kommt der leiseste Anschlag, ab etwa Velocity 0,43 die Stufe 2.

## Grenzen

Ein echtes Filzklavier hat ein eigenes, leicht klopfendes Anschlaggeräusch und klingt oft länger nach. Hier ist
es ein gefilterter Flügel: Das Geräusch der Mechanik fehlt, die Ausklänge sind gekürzt.

## Quelle

„Headroom Piano“ von Bengt Nilsson, SFZ-Umsetzung von kinwie,
https://github.com/sfzinstruments/BengtNilsson.HeadroomPiano, lizenziert unter
[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Die Namensnennung ist Pflicht. Bearbeitet:
leiseste Stufen und Nahmikrofon ausgewählt, Tiefpass, nach 44,1 kHz/16 Bit gewandelt, gekürzt mit Ausblende,
Pegel angeglichen. Der Filter steht als `feltProcess` in `scripts/sample-defs/pop.mjs`.
Neu aufbereiten: `node scripts/build-samples.mjs felt-piano`.
