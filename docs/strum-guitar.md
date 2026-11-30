# Akustikgitarre geschlagen

Aufgenommene Akkordschläge einer Stahlsaiten-Akustikgitarre aus dem Freesound-Paket „Acoustic Guitar for sfz
or soundfont“ von jon_s. Für Songs mit Gitarrenbegleitung wie bei One Direction, Levin Liam, Cro oder den
akustischen Momenten der Arctic Monkeys.

Dateien:

- `instruments/strum-guitar.mjs`: das Instrument (`meta`, `render`)
- `instruments/sampled/maps/strum-guitar.mjs`: Zonenkarte (erzeugt)
- `samples/strum-guitar/`: die Aufnahmen mit README und Lizenz
- `scripts/sample-defs/pop.mjs`: Auswahl und Bearbeitung, `ui/libraries/pop.mjs`: Quelle und Lizenz

## So spielt man es

Eine Note ist ein ganzer Akkordschlag. Die Tonhöhe der Note ist der **Grundton des Akkords**: C3 (48) spielt
einen C-Akkord, G2 (43) einen G-Akkord. Die Akkorde haben keine Terz, sie bestehen aus Grundton, Quinte und
Oktave. Deshalb passen sie zu Dur und Moll: Für Am schreibt man einfach A (45), für Em ein E (40).

Die Anschlagstärke wählt die Schlagart:

| Velocity | Schlag |
| --- | --- |
| unter etwa 0,28 | Aufschlag (leise, von unten nach oben) |
| etwa 0,28 bis 0,62 | leiser Abschlag |
| ab etwa 0,62 | kräftiger Abschlag |

Ein typisches Schlagmuster wie „ab, ab-auf, auf-ab-auf“ entsteht also aus Achteln auf demselben Grundton mit
wechselnder Velocity: Abschläge auf den Zählzeiten laut, Aufschläge dazwischen leise. Die Notenlänge bestimmt,
wie lange der Akkord klingt. Beim nächsten Schlag sollte die vorige Note enden, sonst überlagern sich zwei Akkorde.

## Auswahl

Aufgenommen sind drei Akkorde: F (41), A (45) und D (50), je kräftig abwärts, leise abwärts und leise aufwärts.
Alle anderen Grundtöne werden aus dem nächsten Akkord umgestimmt, höchstens fünf Halbtöne weit. Spielbar ist
C2 bis A3 (MIDI 36 bis 57), Töne sind auf 3,5 Sekunden gekürzt, beim Loslassen klingt der Akkord in 0,15 s ab.

## Grenzen

Weil nur drei Akkordformen aufgenommen sind, klingen weit umgestimmte Akkorde (etwa C aus D, zwei Halbtöne
tiefer, oder H aus A) etwas anders als gegriffene. Es gibt keine Terz, also keinen echten Dur- oder Moll-Klang,
und keine abgedämpften Schläge (Chucks). Verwendet sind die HQ-Vorschauen von Freesound (MP3, etwa 175 kbit/s),
die Originale gibt es dort nur nach Anmeldung. Die Aufnahmen sind hörbar, aber nicht in Studioqualität.

## Quelle

„Acoustic Guitar for sfz or soundfont“ von jon_s, https://freesound.org/people/jon_s/packs/33427/, jede
Aufnahme laut ihrer Seite unter [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/). Die Namensnennung
ist Pflicht. Bearbeitet: nach 44,1 kHz/16 Bit gewandelt, gekürzt mit Ausblende, Pegel angeglichen. Die
Zuordnung der Akkorde zu den Tasten stammt aus der SFZ-Datei, die jon_s in die Beschreibung der Aufnahmen
geschrieben hat. Einzelne Aufnahmen: 606972, 606975, 606976 (D), 606974, 606977, 606978 (A), 607114, 606979,
606980 (F) unter https://freesound.org/people/jon_s/sounds/<Nummer>/.
Neu aufbereiten: `node scripts/build-samples.mjs strum-guitar`.
