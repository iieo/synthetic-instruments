# Foley-Kit (Alltagsgeräusche)

Alltagsgeräusche als Percussion, wie sie BERQ und viele Bedroom-Pop-Produktionen statt oder neben einem
Schlagzeug einsetzen: ein Aufzug-Gong als Akzent, ein Herzschlag als Kick, Schlüssel und Papier als Hi-Hat, eine
Flasche als Rim. Jeder Pad spielt eine Aufnahme, die Anschlagstärke steuert nur den Pegel.

Dateien:

- `instruments/foley-kit.mjs`: das Instrument (`meta`, `render`)
- `instruments/sampled/maps/foley-kit.mjs`: Zonenkarte (erzeugt)
- `samples/foley-kit/`: die Aufnahmen mit README und Lizenz
- `scripts/sample-defs/pop.mjs`: Auswahl und Bearbeitung, `ui/libraries/pop.mjs`: Quelle und Lizenz

## Pads

| Pad | Name | Aufnahme (Freesound, CC0) |
| --- | --- | --- |
| `liftDing` | Aufzug-Gong | „Elevator Ping 01“ von LilMati, https://freesound.org/people/LilMati/sounds/459349/ |
| `serviceBell` | Tischglocke | „service bell ring“ von AlaskaRobotics, https://freesound.org/people/AlaskaRobotics/sounds/221515/ |
| `heartbeat` | Herzschlag | „Single Heartbeat HQ_BeatSmith.wav“ von Lunardrive, https://freesound.org/people/Lunardrive/sounds/22417/ |
| `keys` | Schlüsselbund | „Keys jingling“ von Lightnessko, https://freesound.org/people/Lightnessko/sounds/390324/ |
| `keyDrop` | Schlüssel fällt | „key_drop 04.wav“ von Ayavaron, https://freesound.org/people/Ayavaron/sounds/126492/ |
| `paper` | Papier knüllen | „Paper Crumpled 001“ von razrox, https://freesound.org/people/razrox/sounds/197179/ |
| `page` | Seite umblättern | „Page Turn 01“ von LilMati, https://freesound.org/people/LilMati/sounds/397548/ |
| `cork` | Korken | „Champagne Cork“ von KenRT, https://freesound.org/people/KenRT/sounds/392624/ |
| `bottlePop` | Flasche Plopp | „bottle_pop.wav“ von 110110010, https://freesound.org/people/110110010/sounds/66393/ |
| `clink` | Flasche klirrt | „Glass Bottle Clink“ von twohoursago, https://freesound.org/people/twohoursago/sounds/135039/ |
| `bottleTable` | Flasche auf Tisch | „Bottle hitting a table“ von TheMikirog, https://freesound.org/people/TheMikirog/sounds/331646/ |
| `door` | Tür | „perc_door.flac“ von hullum, https://freesound.org/people/hullum/sounds/415579/ |
| `register` | Kasse | „Cash Register Purchase“ von Zott820, https://freesound.org/people/Zott820/sounds/209578/ |
| `snap` | Fingerschnippen | „finger snap 02.aiff“ von SoundCollectah, https://freesound.org/people/SoundCollectah/sounds/109400/ |
| `thud` | Dumpfer Schlag | „perc_impact_1.flac“ von hullum, https://freesound.org/people/hullum/sounds/415578/ |

## Quelle und Lizenz

Einzelne Aufnahmen von Freesound, jede laut ihrer Seite unter [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/).
Die Namensnennung ist nicht verpflichtend und erfolgt hier freiwillig. Verwendet sind die öffentlichen HQ-Vorschauen
(MP3, etwa 175 kbit/s), die ohne Anmeldung abrufbar sind. Das Build-Skript prüft die SHA-256 jeder Datei und liest vor
dem Download die Seite jeder Aufnahme: Sie muss genau CC0 nennen, sonst bricht es ab. Bibliothek `freesound-cc0-pop`
in `ui/libraries/pop.mjs`.
Neu aufbereiten: `node scripts/build-samples.mjs foley-kit`.
