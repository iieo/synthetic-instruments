# Vocal-Shots

Einzelne Rufe aus echten Stimmen für Hooks, Ad-libs und Übergänge in Pop, Rap und Electro-Pop, etwa die „Hey“ und
„Yeah“ zwischen den Zeilen bei Cro, PA69 oder Tove Lo. Jeder Pad spielt einen Ruf in seiner aufgenommenen
Tonhöhe, die Anschlagstärke steuert nur den Pegel.

Dateien:

- `instruments/vocal-chops.mjs`: das Instrument (`meta`, `render`)
- `instruments/sampled/maps/vocal-chops.mjs`: Zonenkarte (erzeugt)
- `samples/vocal-chops/`: die Aufnahmen mit README und Lizenz
- `scripts/sample-defs/pop.mjs`: Auswahl und Bearbeitung, `ui/libraries/pop.mjs`: Quelle und Lizenz

## Pads

| Pad | Name | Aufnahme (Freesound, CC0) |
| --- | --- | --- |
| `hey` | Hey | „Male_Heyyy_01“ von Artmasterrich, https://freesound.org/people/Artmasterrich/sounds/345431/ |
| `yeah` | Yeah | „Yeah (Vocal)“ von leonschi13, https://freesound.org/people/leonschi13/sounds/129360/ |
| `yeahLong` | Yeah lang | „Yeeeeeaaaahh, Yeah!.wav“ von ecfike, https://freesound.org/people/ecfike/sounds/196571/ |
| `oh` | Oh | „Oh! (Male)“ von DrFortyseven, https://freesound.org/people/DrFortyseven/sounds/436108/ |
| `ohFemale` | Oh (Frau) | „oh.wav“ von Reitanna, https://freesound.org/people/Reitanna/sounds/242692/ |
| `woo` | Woo | „woo.wav“ von Reitanna, https://freesound.org/people/Reitanna/sounds/215341/ |
| `wooHoo` | Woo-hoo | „Woo Hoo“ von Rocotilos, https://freesound.org/people/Rocotilos/sounds/341488/ |
| `wooMale` | Woo (Mann) | „vox_WOO“ von e.noodle, https://freesound.org/people/e.noodle/sounds/712756/ |
| `ha` | Ha | „"HA!" - NO reverb.wav“ von WelvynZPorterSamples, https://freesound.org/people/WelvynZPorterSamples/sounds/623441/ |

## Grenzen

Die Rufe stammen von verschiedenen Personen und Aufnahmen und klingen deshalb nicht wie eine Stimme. Gestimmte
Gesangsschnipsel (ein Vokal auf beliebiger Tonhöhe) liefern `crowd-choir-ah`, `crowd-choir-oh` und das
synthetische `vox`.

## Quelle und Lizenz

Einzelne Aufnahmen von Freesound, jede laut ihrer Seite unter [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/).
Die Namensnennung ist nicht verpflichtend und erfolgt hier freiwillig. Verwendet sind die öffentlichen HQ-Vorschauen
(MP3, etwa 175 kbit/s), die ohne Anmeldung abrufbar sind. Das Build-Skript prüft die SHA-256 jeder Datei und liest vor
dem Download die Seite jeder Aufnahme: Sie muss genau CC0 nennen, sonst bricht es ab. Bibliothek `freesound-cc0-pop`
in `ui/libraries/pop.mjs`.
Neu aufbereiten: `node scripts/build-samples.mjs vocal-chops`.
