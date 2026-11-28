# E-Flügel (CP80)

Ein aufgenommener elektrischer Flügel, ein Yamaha CP80. Er hat echte Saiten und Hämmer wie ein Flügel,
aber keinen Resonanzboden. Piezo-Tonabnehmer unter dem Steg nehmen die Saiten ab. Dadurch klingt er
heller und schlanker als ein akustischer Flügel, mit kurzem, klarem Anschlag. Bekannt ist der Klang
aus Pop und Rock der späten Siebziger und frühen Achtziger.

Dateien:

- `instruments/cp80-epiano.mjs`: das Instrument (`meta`, `render`)
- `instruments/sampled/maps/cp80-epiano.mjs`: Zonenkarte (erzeugt)
- `samples/cp80-epiano/`: die Aufnahmen mit README und Lizenz

## Auswahl

Greg Sullivans Aufnahme (Version 1.3 von 2004) hat vier Anschlagstärken. Verwendet werden MP und FF
auf 16 Stützpunkten mit mindestens vier Halbtönen Abstand von D#1 bis B7. Auf A#1 gibt es nur die
leise Stufe, weil die laute dort auf B1 liegt. Die Töne sind je nach Lage auf 0,9 bis 2 Sekunden
gekürzt. Spielbar ist E1 bis G7.

## Quelle

„Greg Sullivan's E-Pianos“ von Greg Sullivan, SFZ-Umsetzung von kinwie,
https://github.com/sfzinstruments/GregSullivan.E-Pianos, lizenziert unter
[CC BY 3.0](https://creativecommons.org/licenses/by/3.0/). Die Namensnennung ist Pflicht. Bearbeitet:
Stützpunkte ausgewählt, nach 44,1 kHz/16 Bit gewandelt, gekürzt mit Ausblende, Pegel angeglichen.
Einzelheiten in `samples/cp80-epiano/README.md` und `THIRD_PARTY_NOTICES.md`.
