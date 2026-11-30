# Vinylknistern

Das Laufgeräusch einer Schallplatte als Klangteppich für Lofi, Boom-Bap und ruhige Pop-Produktionen. Der Ton steht,
solange die Note gehalten wird (eine sechs Sekunden lange Schleife mit einer Sekunde Überblendung), die Tonhöhe der
Note verändert nur leicht die Farbe. Am besten eine lange Note über den ganzen Abschnitt legen.

Dateien:

- `instruments/vinyl-crackle.mjs`: das Instrument (`meta`, `render`)
- `instruments/sampled/maps/vinyl-crackle.mjs`: Zonenkarte (erzeugt)
- `samples/vinyl-crackle/`: die Aufnahmen mit README und Lizenz
- `scripts/sample-defs/pop.mjs`: Auswahl und Bearbeitung, `ui/libraries/pop.mjs`: Quelle und Lizenz

## Anschlagstärke

| Velocity | Klang |
| --- | --- |
| unter etwa 0,43 | feines Rauschen einer unbespielten Platte |
| ab etwa 0,43 | Knistern und Knacken einer alten Platte |

Das Instrument ist 10 dB leiser angelegt als ein Melodieinstrument bei gleicher Anschlagstärke, damit es unter der
Musik liegt. Spielbar ist C3 bis C5, empfohlen C4 (60), dort klingt die Aufnahme unverändert.

## Grenzen

Keine Tonhöhe. Die Schleife wiederholt sich alle sechs Sekunden, bei sehr leisen Stellen kann man das Muster der
Knackser wiedererkennen. `scripts/test-sampled.mjs` prüft hier keine Tonhöhe (`unpitched`).

## Quelle und Lizenz

Einzelne Aufnahmen von Freesound, jede laut ihrer Seite unter [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/).
Die Namensnennung ist nicht verpflichtend und erfolgt hier freiwillig. Verwendet sind die öffentlichen HQ-Vorschauen
(MP3, etwa 175 kbit/s), die ohne Anmeldung abrufbar sind. Das Build-Skript prüft die SHA-256 jeder Datei und liest vor
dem Download die Seite jeder Aufnahme: Sie muss genau CC0 nennen, sonst bricht es ab. Bibliothek `freesound-cc0-pop`
in `ui/libraries/pop.mjs`.

Aufnahmen: „unpressed_vinyl.wav“ von veezay, https://freesound.org/people/veezay/sounds/130393/ (leise) und „Record Crackles and Pops 1.wav“ von hello_flowers, https://freesound.org/people/hello_flowers/sounds/30974/ (laut).
Neu aufbereiten: `node scripts/build-samples.mjs vinyl-crackle`.
