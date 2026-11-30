# Flügel intim (Headroom)

Ein aufgenommener Yamaha-C3-Flügel aus dem Headroom Piano von Bengt Nilsson. Das Original hat zwei
Mikrofonpositionen, nah über den Saiten und einen Decca-Tree im Raum, und fünf Anschlagstärken. Verwendet
sind die Stufen 2 und 4 (leise und mittel), das Nahmikrofon voll und der Decca-Tree leise darunter. So klingt
der Flügel warm und nah, weniger hart als der Salamander-Flügel, und passt für Balladen, Singer-Songwriter und
ruhige Pop-Stücke wie bei Levin Liam oder in One-Direction-Balladen.

Dateien:

- `instruments/headroom-piano.mjs`: das Instrument (`meta`, `render`)
- `instruments/sampled/maps/headroom-piano.mjs`: Zonenkarte (erzeugt)
- `samples/headroom-piano/`: die Aufnahmen mit README und Lizenz
- `scripts/sample-defs/pop.mjs`: Auswahl und Bearbeitung, `ui/libraries/pop.mjs`: Quelle und Lizenz

## Auswahl

Gesampelt ist jede kleine Terz von A0 bis C8. Verwendet werden die Stützpunkte von A0 bis D#7 (27 Stück) in
zwei Stufen als Mono-Mischung, je nach Lage auf 0,9 bis 2,2 Sekunden gekürzt mit Ausblende. Beim Loslassen klingt
der Ton in 0,4 Sekunden ab. Spielbar ist A0 bis F7 (MIDI 21 bis 101).

## Grenzen

Die drei obersten Stützpunkte (F#7, A7, C8) misst die Tonhöhenerkennung eine Oktave zu tief, ihre Feinstimmung
ist nicht prüfbar. Sie sind deshalb weggelassen, der Umfang endet bei F7. Pedal, Saitenresonanz und Stereobild
fehlen, der Decca-Tree ist nur leise beigemischt, weil zwei Mikrofone in Mono gemischt leicht kammfiltern.

## Quelle

„Headroom Piano“ von Bengt Nilsson, SFZ-Umsetzung von kinwie,
https://github.com/sfzinstruments/BengtNilsson.HeadroomPiano, lizenziert unter
[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Die Namensnennung ist Pflicht. Bearbeitet:
Stützpunkte und Stufen ausgewählt, Mikrofone zu Mono gemischt, nach 44,1 kHz/16 Bit gewandelt, gekürzt mit
Ausblende, Pegel angeglichen. Einzelheiten in `samples/headroom-piano/README.md` und `THIRD_PARTY_NOTICES.md`.
Neu aufbereiten: `node scripts/build-samples.mjs headroom-piano`.
