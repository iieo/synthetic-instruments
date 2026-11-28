# Zungen-E-Piano (angeschlagen)

Ein aufgenommenes Wurlitzer EP200. Filzhämmer schlagen flache Stahlzungen an, die vor einer
geladenen Platte schwingen. Die Schwingung ändert die Kapazität, daraus entsteht das Signal. Leise
gespielt klingt das rund und warm, kräftig gespielt schwingt die Zunge so weit aus, dass der Ton zu
knurren beginnt.

Dateien:

- `instruments/wurli-epiano.mjs`: das Instrument (`meta`, `render`)
- `instruments/sampled/maps/wurli-epiano.mjs`: Zonenkarte (erzeugt)
- `samples/wurli-epiano/`: die Aufnahmen mit README und Lizenz

## Auswahl

Greg Sullivans Aufnahme (Version 1.1 von 1999) hat vier Stufen, pp, mp, f und ff, aber die Stufen
wurden auf verschiedenen Tasten aufgenommen. Damit jede Zone auf leises Spiel gleich antwortet, bilden
die mp-Aufnahmen das Raster: elf Stützpunkte von A1 bis G#6. Die laute ff-Stufe kommt nur dort dazu,
wo es sie auf derselben Taste gibt (A1, G#3, C#4, C#5, G5, C#6, G#6). Auf den übrigen Tasten wird das
mp-Sample für laute Töne lauter gespielt, ohne das Knurren. Die Töne sind je nach Lage auf 1,3 bis 2,2
Sekunden gekürzt. Spielbar ist A1 bis C7.

## Quelle

„Greg Sullivan's E-Pianos“ von Greg Sullivan, SFZ-Umsetzung von kinwie,
https://github.com/sfzinstruments/GregSullivan.E-Pianos, lizenziert unter
[CC BY 3.0](https://creativecommons.org/licenses/by/3.0/). Die Namensnennung ist Pflicht. Bearbeitet:
Stützpunkte ausgewählt, nach 44,1 kHz/16 Bit gewandelt, gekürzt mit Ausblende, Pegel angeglichen.
Einzelheiten in `samples/wurli-epiano/README.md` und `THIRD_PARTY_NOTICES.md`.
