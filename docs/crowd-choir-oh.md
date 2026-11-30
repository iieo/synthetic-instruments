# Gruppenchor Ooh

Rund vierzig Sprecherinnen und Sprecher singen gemeinsam ein „Ooh“, aufgenommen bei der GameSoundCon 2024
als Walla-Sammlung (Regie und Aufnahme Shane Vincent, Stereo-XY-Mikrofon). Kein geschulter Chor, sondern eine
Gruppe: Frauen und Männer singen im Oktavabstand, leicht unsauber, dadurch breit und lebendig. Das runde „Ooh“ wie in „Oh-oh“ passt für Mitsing-Hooks und als Fläche hinter dem Refrain. (Die Aufnahme „Ooh“ mit geschlossenem U ist nicht verwendet: Ihre Tonhöhe wandert zu stark.)

Dateien:

- `instruments/crowd-choir-oh.mjs`: das Instrument (`meta`, `render`)
- `instruments/sampled/maps/crowd-choir-oh.mjs`: Zonenkarte (erzeugt)
- `samples/crowd-choir-oh/`: die Aufnahmen mit README und Lizenz
- `scripts/sample-defs/pop.mjs`: Auswahl und Bearbeitung, `ui/libraries/pop.mjs`: Quelle und Lizenz

## So spielt man es

Ein gehaltener Ton, der steht, solange die Note läuft (Sustain-Schleife), beim Loslassen klingt er in 0,5 s aus.
Gesungen ist ein F3 (MIDI 53) mit der Oktave darüber, umgestimmt wird höchstens sieben Halbtöne weit. Spielbar ist
A#2 bis C4 (MIDI 46 bis 60), in dieser Lage liegt die Melodie, die Frauenstimmen klingen eine Oktave höher. Leise
und laut gespielt kommen zwei verschiedene Aufnahmen.

## Grenzen

Weil es nur einen gesungenen Ton gibt, klingen weit umgestimmte Noten etwas nach Mickymaus oder nach Riese. Für
Melodien über eine Oktave hinaus besser zwei Spuren oder einen Akkord aus wenigen Tönen verwenden. Echte
mehrstimmig gesampelte Chöre unter freier Lizenz gibt es nicht, als Ergänzung bleiben `gm-choir-aahs` und
`gm-voice-oohs`.

## Quelle und Lizenz

Einzelne Aufnahmen von Freesound, jede laut ihrer Seite unter [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/).
Die Namensnennung ist nicht verpflichtend und erfolgt hier freiwillig. Verwendet sind die öffentlichen HQ-Vorschauen
(MP3, etwa 175 kbit/s), die ohne Anmeldung abrufbar sind. Das Build-Skript prüft die SHA-256 jeder Datei und liest vor
dem Download die Seite jeder Aufnahme: Sie muss genau CC0 nennen, sonst bricht es ab. Bibliothek `freesound-cc0-pop`
in `ui/libraries/pop.mjs`.

Aufnahmen: „CRWDSing_O Vowel Sung Near F 01_ShaneVincent_GSC24_XY-AKG214-96k.wav“ von ShangusBurger, https://freesound.org/people/ShangusBurger/sounds/763891/; „CRWDSing_O Vowel Sung Near F 02_ShaneVincent_GSC24_XY-AKG214-96k.wav“ von ShangusBurger, https://freesound.org/people/ShangusBurger/sounds/763892/.
Neu aufbereiten: `node scripts/build-samples.mjs crowd-choir-oh`.
