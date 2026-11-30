# Bandrauschen

Das Rauschen einer leeren Maxell-UR90-Kompaktkassette, aufgenommen von remsky auf einem Yamaha-MT100II-Vierspurgerät
in 96 kHz und Stereo. Als Teppich unter Lofi-Beats und Bedroom-Pop, solange die Note gehalten wird (sechs Sekunden
Schleife mit einer Sekunde Überblendung). Das Instrument ist 14 dB leiser angelegt als ein Melodieinstrument, empfohlen
ist C4 (60), dort klingt die Aufnahme unverändert.

Dateien:

- `instruments/tape-hiss.mjs`: das Instrument (`meta`, `render`)
- `instruments/sampled/maps/tape-hiss.mjs`: Zonenkarte (erzeugt)
- `samples/tape-hiss/`: die Aufnahmen mit README und Lizenz
- `scripts/sample-defs/pop.mjs`: Auswahl und Bearbeitung, `ui/libraries/pop.mjs`: Quelle und Lizenz

## Quelle

„Cassette Tape Noise - Maxell UR90“ von remsky,
https://files.renoise.com/forum/downloads/Instruments/Remsky-Cassette_Tape_Noise_-_Maxell_UR90/, laut LICENSE.txt
und Beschreibung im Ordner „CC0, Public Domain“ ([CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/)).
Bearbeitet: auf 8 Sekunden mit Schleife gekürzt, nach 44,1 kHz/16 Bit Stereo gewandelt, Pegel angeglichen. Die Marken
gehören ihren Inhabern, es besteht keine Verbindung zu ihnen.
Neu aufbereiten: `node scripts/build-samples.mjs tape-hiss`.
