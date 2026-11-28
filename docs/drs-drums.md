# Schlagzeug (DRSKit)

Ein aufgenommenes akustisches Schlagzeug, gebaut von Jes Eiler (DRSDrums) und aufgenommen vom Team von
DrumGizmo (Lars Muldjord und Bent Bisballe Nyeng). Das Set hat eine Bassdrum, eine Snare, ein Hängetom,
zwei Standtoms, eine Paiste-Formula-602-Hi-Hat, zwei Crashbecken (links Paiste Giant Beat, rechts
Paiste Formula 602) und als Ride ein dünnes Formula-602-Crash. Laut den Autoren passt es von Jazz bis
Rock, hier ist es als Rock- und Pop-Schlagzeug gedacht.

Dateien:

- `instruments/drs-drums.mjs`: das Instrument (`meta`, `render`, Pads in `meta.voices`)
- `instruments/sampled/maps/drs-drums.mjs`: Zonenkarte (erzeugt)
- `samples/drs-drums/`: die Aufnahmen mit README und Lizenz

## Pads

| Pad | Aufnahme |
| --- | --- |
| `kick` | Bassdrum ohne Kontakt-Trigger |
| `snare` | Snare, Mitte des Fells |
| `rim` | Snare am Rand (`Snare_rim`) |
| `hihatClosed`, `hihatHalf`, `hihatOpen` | Hi-Hat geschlossen, halb offen, offen |
| `hihatPedal` | Hi-Hat mit dem Fuß getreten |
| `tomHigh`, `tomMid`, `tomLow` | Hängetom, erstes und zweites Standtom |
| `ride`, `rideBell` | Ride mit der Stockspitze auf der Fläche und auf der Glocke |
| `crash`, `crash2` | linkes und rechtes Crashbecken |

Jedes Pad hat zwei Anschlagstärken. Trommeln und Hi-Hat haben je zwei Anschläge pro Stufe, die sich
abwechseln, die Becken einen.

## Mischung

In der Bibliothek ist jeder Schlag in 13 einzelnen Mono-Spuren aufgenommen: Nahmikrofone an Bassdrum
(vorn und hinten), Snare (oben und unten), Toms, Hi-Hat und Ride, dazu zwei Overheads und zwei
Raummikrofone. Die SFZ-Fassung mischt sie erst im Player. Weil das Build-Skript Dateien nur kanalgleich
zusammenmischen kann, liest `drsLoad` in `scripts/sample-defs/ccby.mjs` die Spuren selbst und setzt sie
mit Panorama ins Stereobild, aus Sicht des Schlagzeugers: Hi-Hat links, Ride und Standtoms rechts,
Overheads weit links und rechts, Raum ganz außen. Die Nahmikrofone der Becken liegen leise darunter,
wie in der Voreinstellung der Bibliothek. Die Spuren der übrigen Trommeln (Übersprechen) sind nicht
dabei.

## Quelle

„DRSKit v1.0“ von Lars Muldjord und Bent Bisballe Nyeng (DrumGizmo) mit einem Schlagzeug von Jes Eiler
(DRSDrums), SFZ-Umsetzung von kinwie, https://github.com/sfzinstruments/DrumGizmo.DRSKit, lizenziert
unter [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Die Namensnennung ist Pflicht.
Bearbeitet: Spuren ausgewählt und mit Panorama zu Stereo gemischt, nach 44,1 kHz/16 Bit gewandelt,
gekürzt mit Ausblende, Pegel angeglichen. Die aktuelle Fassung des Sets gibt es auf
https://drumgizmo.org. Einzelheiten in `samples/drs-drums/README.md` und `THIRD_PARTY_NOTICES.md`.
