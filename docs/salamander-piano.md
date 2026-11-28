# Flügel (Salamander)

Ein aufgenommener Konzertflügel, ein Yamaha C5. Alexander Holm hat ihn mit zwei Kondensatormikrofonen
(AKG C414) in AB-Anordnung etwa 12 cm über den Saiten aufgenommen, in 48 kHz und 24 Bit. Durch die
nahen Mikrofone klingt der Flügel klar und präsent, mit wenig Raum.

Dateien:

- `instruments/salamander-piano.mjs`: das Instrument (`meta`, `render`)
- `instruments/sampled/maps/salamander-piano.mjs`: Zonenkarte (erzeugt)
- `samples/salamander-piano/`: die Aufnahmen mit README und Lizenz

## Auswahl

Die Bibliothek hat 16 Anschlagstärken, gesampelt in kleinen Terzen ab dem tiefsten A, dazu
Hammergeräusche, Saitenresonanz und Pedalgeräusche. Verwendet werden alle 30 Stützpunkte von A0 bis C8
in den Stufen 8 (mittel) und 14 (kräftig), ohne Geräusche und Resonanzen und als Mono-Mischung der
beiden Mikrofone. Die Töne sind je nach Lage auf 0,9 bis 2 Sekunden gekürzt und blenden dann aus,
beim Loslassen klingt der Ton in 0,35 Sekunden ab. Spielbar ist der volle Umfang von A0 bis C8.
Gegenüber dem Original fehlen also lange Ausklänge, Pedal und Stereobild.

## Quelle

„Salamander Grand Piano V3“ von Alexander Holm, SFZ-Umsetzung von kinwie,
https://github.com/sfzinstruments/SalamanderGrandPiano (ursprünglich
https://archive.org/details/SalamanderGrandPianoV3), lizenziert unter
[CC BY 3.0](https://creativecommons.org/licenses/by/3.0/). Die Namensnennung ist Pflicht. Bearbeitet:
Stützpunkte ausgewählt, nach 44,1 kHz/16 Bit Mono gewandelt, gekürzt mit Ausblende, Pegel angeglichen.
Einzelheiten in `samples/salamander-piano/README.md` und `THIRD_PARTY_NOTICES.md`.
