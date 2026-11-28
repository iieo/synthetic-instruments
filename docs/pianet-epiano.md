# Zungen-E-Piano (gezupft)

Ein aufgenommenes Hohner Pianet T. Unter jeder Taste klebt ein weiches Gummipad auf einer flachen
Metallzunge. Beim Drücken hebt die Taste das Pad ab, die Zunge schnellt los und schwingt vor einem
Tonabnehmer. Es gibt keinen Hammer, deshalb hängt die Lautstärke kaum vom Anschlag ab. Der Ton ist kurz,
hohl und perkussiv und klingt schnell ab, wie in vielen Beat-Aufnahmen der Sechziger.

Dateien:

- `instruments/pianet-epiano.mjs`: das Instrument (`meta`, `render`)
- `instruments/sampled/maps/pianet-epiano.mjs`: Zonenkarte (erzeugt)
- `samples/pianet-epiano/`: die Aufnahmen mit README und Lizenz

## Auswahl

Greg Sullivans Aufnahme (Version 1.3 von 2004, Pianet T Typ 2) hat zwei Stufen, P und FF. Verwendet
werden beide auf 15 Stützpunkten im Abstand von vier Halbtönen von F1 bis C#6. Bei F3 gibt es nur die
laute Stufe, weil die leise dort auf E3 liegt. Die Töne sind auf 1 bis 1,5 Sekunden gekürzt, länger
klingt das Pianet ohnehin kaum. Spielbar ist F1 bis F6.

## Quelle

„Greg Sullivan's E-Pianos“ von Greg Sullivan, SFZ-Umsetzung von kinwie,
https://github.com/sfzinstruments/GregSullivan.E-Pianos, lizenziert unter
[CC BY 3.0](https://creativecommons.org/licenses/by/3.0/). Die Namensnennung ist Pflicht. Bearbeitet:
Stützpunkte ausgewählt, nach 44,1 kHz/16 Bit gewandelt, gekürzt mit Ausblende, Pegel angeglichen.
Einzelheiten in `samples/pianet-epiano/README.md` und `THIRD_PARTY_NOTICES.md`.
