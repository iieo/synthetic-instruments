# Tine-E-Piano (jRhodes3d)

Ein aufgenommenes elektromechanisches Piano: ein Rhodes Mark I Stage 73 von 1977. Beim Anschlag trifft
ein Filzhammer eine dünne Stahlzinke, die neben einem Klangstab schwingt wie eine Stimmgabel. Ein
Tonabnehmer unter der Zinke wandelt die Schwingung in Spannung um. Leise gespielt klingt das rund und
glockig, kräftig gespielt schlägt die Zinke weit aus, und der Ton bekommt das typische Knurren.

Jeff Learman hat sein eigenes Instrument um 2006 direkt am Ausgang der Tonabnehmer aufgenommen, mit
einer Klangregelung, die die Höhen anhebt und die unteren Mitten absenkt. Das Rauschen wurde
entfernt. Es ist also kein unbearbeitetes Rhodes, sondern der Klang, mit dem er es selbst gespielt hat.

Dateien:

- `instruments/jrhodes-epiano.mjs`: das Instrument (`meta`, `render`)
- `instruments/sampled/maps/jrhodes-epiano.mjs`: Zonenkarte (erzeugt)
- `samples/jrhodes-epiano/`: die Aufnahmen mit README und Lizenz

## Auswahl

Die Bibliothek hat 15 Stützpunkte (jede vierte weiße Taste) mit bis zu fünf Anschlagstärken in voller
Länge bis 25 Sekunden. Verwendet wird die Mono-Fassung ohne Stereoeffekt, davon die Stufen 4
(mittelleise, weich und glockig) und 2 (laut, mit Knurren). Beide gibt es auf allen 15 Tasten. Die
Töne sind je nach Lage auf 1,3 bis 2,6 Sekunden gekürzt und blenden dann aus. Beim Loslassen klingt
der Ton in 0,3 Sekunden ab. Spielbar ist E1 bis F7.

## Quelle

„jRhodes3d“ von Jeff Learman, https://github.com/sfzinstruments/jlearman.jRhodes3d. Die Samples stehen
bei der Weitergabe unter [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), die Namensnennung
ist Pflicht: Die Samples basieren auf jRhodes3d von Jeff Learman. Für Musiker, die damit eigene Musik
machen, gelten sie laut LICENSE wie CC0. Bearbeitet: Stützpunkte ausgewählt, nach 44,1 kHz/16 Bit
gewandelt, gekürzt mit Ausblende, Pegel angeglichen. Einzelheiten in `samples/jrhodes-epiano/README.md`
und `THIRD_PARTY_NOTICES.md`.
