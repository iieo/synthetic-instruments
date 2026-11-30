# Crowd & Rufe

Gruppenrufe und Publikum als Pads: Hey-Rufe einer Gruppe, kurzer und langer Jubel, Staunen, Applaus, Schnippen
und zwei Drucklufthörner. Für Party-Rap und Berliner Rap mit Gang-Rufen, für Refrains, Übergänge und das Ende
eines Songs.

Dateien:

- `instruments/crowd-shouts.mjs`: das Instrument (`meta`, `render`)
- `instruments/sampled/maps/crowd-shouts.mjs`: Zonenkarte (erzeugt)
- `samples/crowd-shouts/`: die Aufnahmen mit README und Lizenz
- `scripts/sample-defs/pop.mjs`: Auswahl und Bearbeitung, `ui/libraries/pop.mjs`: Quelle und Lizenz

## Pads

| Pad | Name | Aufnahme (Freesound, CC0) |
| --- | --- | --- |
| `heyGroup` | Hey (Gruppe) | „Hey - Men Shouting together - Jewish Wedding“ von khenshom, https://freesound.org/people/khenshom/sounds/527740/ |
| `heyGroup2` | Hey (Gruppe 2) | „Men Shouting Hey.wav“ von Jace, https://freesound.org/people/Jace/sounds/57204/ |
| `bigHey` | Hey (groß) | „Big Hey“ von letztergeist, https://freesound.org/people/letztergeist/sounds/653386/ |
| `cheerShort` | Jubel kurz | „CRWDCheer_Short Affirmative Cheer_ShaneVincent_GSC24_XY-AKG214-96k.wav“ von ShangusBurger, https://freesound.org/people/ShangusBurger/sounds/763830/ |
| `surprise` | Staunen | „CRWDCele_Large Crowd, Unison Surprise_ShaneVincent_GSC24_XY-AKG214-96k.wav“ von ShangusBurger, https://freesound.org/people/ShangusBurger/sounds/763827/ |
| `cheer` | Jubel | „CRWDCheer_Cheering, Whistling, No Clapping_ShaneVincent_GSC24_XY-AKG214-96k.wav“ von ShangusBurger, https://freesound.org/people/ShangusBurger/sounds/763829/ |
| `applause` | Applaus | „CRWDApls_Loud Applause 01_ShaneVincent_GSC24_XY-AKG214-96k.wav“ von ShangusBurger, https://freesound.org/people/ShangusBurger/sounds/763812/ |
| `snaps` | Schnippen (Gruppe) | „CRWDApls_Snapping 01_ShaneVincent_GSC24_XY-AKG214-96k.wav“ von ShangusBurger, https://freesound.org/people/ShangusBurger/sounds/763817/ |
| `airhorn` | Air Horn | „Airhorn“ von jacksonacademyashmore, https://freesound.org/people/jacksonacademyashmore/sounds/414208/ |
| `airhornLong` | Air Horn lang | „airhorn-short.wav“ von guitarguy1985, https://freesound.org/people/guitarguy1985/sounds/68999/ |

Jubel und Applaus sind auf fünf Sekunden gekürzt und blenden aus. Die Anschlagstärke steuert nur den Pegel.

## Quelle und Lizenz

Einzelne Aufnahmen von Freesound, jede laut ihrer Seite unter [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/).
Die Namensnennung ist nicht verpflichtend und erfolgt hier freiwillig. Verwendet sind die öffentlichen HQ-Vorschauen
(MP3, etwa 175 kbit/s), die ohne Anmeldung abrufbar sind. Das Build-Skript prüft die SHA-256 jeder Datei und liest vor
dem Download die Seite jeder Aufnahme: Sie muss genau CC0 nennen, sonst bricht es ab. Bibliothek `freesound-cc0-pop`
in `ui/libraries/pop.mjs`.
Neu aufbereiten: `node scripts/build-samples.mjs crowd-shouts`.
