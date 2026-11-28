# Synthetic Instruments

Musikinstrumente, von Grund auf aus Physik und Signalverarbeitung synthetisiert, dazu echt aufgenommene Instrumente aus freien Sample-Bibliotheken. Keine Abhängigkeiten, nur Node.js 22.

- `instruments/`: ein Modul pro Instrument mit `meta` und `render(...)`
- `instruments/sampled/`: Sampler für die aufgenommenen Instrumente (`core.mjs`) und ihre Zonenkarten (`maps/`)
- `samples/`: die Aufnahmen (WAV), pro Instrument mit `LICENSE` und `README.md`, Übersicht in [samples/SOURCES.md](samples/SOURCES.md), Namensnennungen in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)
- `docs/`: Beschreibung jedes Instruments
- `demos/`: Skripte, die Hörbeispiele nach `out/` schreiben

## UI

```sh
npm start          # oder: node ui/server.mjs
```

Dann http://localhost:5173 öffnen. Der Port lässt sich mit `PORT=8080 npm start` ändern.

- **Instrumente**: Übersicht mit Beschreibung, Hörbeispiel und Dokumentation
- **Keyboard**: jedes Instrument mit Maus, Touch oder Computertastatur spielen
- **Sequencer**: Step-Sequencer mit mehreren Spuren, Export als WAV

Die Töne rechnet der Server in Worker-Threads, jedes Mal frisch aus dem Modell.

## Studio

`studio/` ist eine DAW im Stil von FL Studio (Next.js und Tauri v2), die diese Instrumente im Browser rendert.

```sh
cd studio
pnpm install
pnpm tauri dev   # Desktop-App
pnpm dev         # nur im Browser, http://localhost:3000
```

`pnpm dev` und `pnpm build` kopieren vorher `instruments/`, `lib/` und `samples/` nach `studio/public/engine/`. Aufbau und Schnittstellen stehen in [studio/ARCHITECTURE.md](studio/ARCHITECTURE.md).

## Hörbeispiele

Der Ordner `out/` ist nicht im Repo. Nach dem Klonen fehlen die Hörbeispiele also zunächst. Alle auf einmal erzeugt `npm run demos`, einzelne `npm run demos -- piano harp`. In der UI geht es auch pro Instrument über den Knopf „Demo rendern“. Jedes Skript in `demos/` schreibt in `out/` im Repo, egal aus welchem Verzeichnis es gestartet wird, und legt den Ordner bei Bedarf an.

## Herkunft: KI-generiert und Open Source

Jedes Instrument trägt eine Herkunft (`originOf(id)` in `ui/catalog.mjs`, im Studio-Manifest als `origin` und `tags`):

- **KI-generiert**: alle synthetisierten Instrumente. Der Klang entsteht vollständig im Code, ohne Aufnahmen.
- **Open Source**: 177 aufgenommene Instrumente aus 80 freien Bibliotheken, jedes mit Bibliothek, Autor, Lizenz und Quelle. Dabei sind Flügel und E-Pianos, Orgeln, Gitarren und Bässe, Streicher, Holz- und Blechbläser, Stabspiele, Weltinstrumente, Synthesizer, akustische und elektronische Schlagzeuge und viel Kleinpercussion.

Die Aufnahmen stammen aus freien Bibliotheken, deren Lizenz kommerzielle Nutzung und Bearbeitung erlaubt. So verteilen sich Bibliotheken und Instrumente auf die Lizenzen:

| Lizenz | Bibliotheken | Instrumente | Namensnennung |
| --- | ---: | ---: | --- |
| CC0 1.0 | 69 | 130 | freiwillig |
| Unlicense | 5 | 10 | freiwillig |
| CC BY 4.0 | 3 | 5 | Pflicht |
| CC BY 3.0 | 2 | 4 | Pflicht |
| MIT | 1 | 28 | Pflicht |

- **CC0**: 33 Einzelinstrumente von FreePats, die Versilian Community Sample Library (VCSL) und VS Chamber Orchestra 2 CE, 21 Bibliotheken von Karoryfer (darunter Meatbass, Weresax, Black And Green Guitars, Big Rusty Drums und Unruly Drums), Virtuosity Drums, Osiris Piano, D. Smolken Double Bass, Ganjo, Aliexpress Erhu, Hungarian Zither, Cithara Barbarica, Body Percussion, MckSamplePacks, octal-samples, Korg Volca Beats Sample Pack, die Samples aus Sonic Pi und das OMI Sample Pack Vol. 1.
- **Unlicense**: jSteelDrum, uzu-drumkit und drei Pakete von publicsamples (Juno-6, Microbrute, Kraftzwerg).
- **CC BY 4.0**: jRhodes3d, MTG Solo Saxophones und DRSKit v1.0 (DrumGizmo).
- **CC BY 3.0**: Greg Sullivan's E-Pianos und Salamander Grand Piano V3.
- **MIT**: MuseScore General SoundFont, aus dessen Presets 28 Instrumente gerendert sind.

Bei CC BY und MIT stehen Titel, Urheber, Quelle, Lizenz mit Link und der Änderungsvermerk in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md), bei MIT dazu die Copyright-Zeilen und der volle Lizenztext. Einige Readmes bitten um mehr, als die Lizenz verlangt, etwa VSCO 2 CE darum, die rohen Samples nicht als solche zu verkaufen. Solche Bitten stehen als Hinweis bei der Bibliothek, rechtlich maßgeblich ist die LICENSE-Datei.

Jede Bibliothek steht mit Lizenz, Urheber, Copyright und Namensnennung in [samples/SOURCES.md](samples/SOURCES.md), in `samples/<id>/README.md` und gesammelt mit den Lizenztexten in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md). `samples/attributions.json` enthält dieselben Angaben maschinenlesbar. Daraus zeigt das Studio die Ansicht „Lizenzen und Quellen“ (Befehlspalette oder Projekt-Menü), die Web-UI zeigt die Angaben in der Instrumentübersicht. `originOf(id)` liefert dazu `license`, `licenseUrl`, `attributionRequired`, `attribution` und `copyright`.

```sh
node scripts/build-samples.mjs            # alle Aufnahmen neu aufbereiten (lädt nur die nötigen Dateien per Sparse Checkout)
node scripts/build-samples.mjs weresax    # nur einzelne Instrumente
node scripts/test-sampled.mjs             # rendert jedes aufgenommene Instrument und prüft Pegel und Tonhöhe
node scripts/test-sampled.mjs weresax     # nur einzelne Instrumente, ebenso SAMPLED_IDS=weresax,meatbass
```

`build-samples.mjs` prüft vor jedem Download die Lizenz der Bibliothek: Die GitHub-Lizenzerkennung muss zur eingetragenen Lizenz passen, und der Text der Lizenzdatei muss eine für diese Lizenz typische Passage enthalten. Sonst bricht es ab. Es wählt wenige Stützpunkte, misst deren Tonhöhe, kürzt, gleicht den Pegel an, setzt bei gehaltenen Instrumenten eine überblendete Schleife und schreibt `samples/<id>/`, `instruments/sampled/maps/<id>.mjs` und die Dateien zur Namensnennung. Diese entstehen bei jedem Lauf neu aus allen Instrumenten unter `samples/`, auch bei einem Teil-Lauf. Ist dabei eine andere Bibliothek nicht erreichbar oder schlägt ihre Lizenzprüfung fehl, meldet das Skript das und übernimmt ihre Angaben aus dem Katalog und `samples/<id>/README.md`. Der Download-Cache liegt im temporären Ordner oder unter `SAMPLES_CACHE`. Mehrere Läufe dürfen ihn gleichzeitig nutzen, sie warten über Lock-Dateien aufeinander. Die Lizenzerkennung von GitHub nutzt `GITHUB_TOKEN` oder die angemeldete `gh`-CLI, wenn vorhanden, denn ohne Anmeldung erlaubt GitHub nur 60 Abfragen pro Stunde.

### Neue Bibliotheken

Erlaubt sind nur CC0-1.0, Unlicense, MIT, CC BY 3.0 und CC BY 4.0. Bei CC BY und MIT ist die Namensnennung Pflicht, das Skript schreibt sie mit Änderungsvermerk und Lizenztext. Verboten sind immer NC (nicht kommerziell), ND (keine Bearbeitung), SA (Weitergabe unter gleichen Bedingungen), GPL und Sampling Plus, auch wenn jemand sie einträgt. Bei einer Bitte in der Readme, die über die Lizenz hinausgeht, gehört ein `note` in den Eintrag.

Jede Ergänzung gehört in die Datei ihrer Gruppe, damit mehrere Leute parallel arbeiten können: die Bibliothek und der Katalogeintrag nach `ui/libraries/<gruppe>.mjs`, die Auswahl der Samples nach `scripts/sample-defs/<gruppe>.mjs`. Die Felder sind am Anfang von `ui/libraries/index.mjs` und `scripts/sample-defs/index.mjs` beschrieben. Quellen sind GitHub-Repositorys oder Downloads per URL mit SHA-256, die Samples lassen sich nach Dateinamen oder aus einer SFZ-Datei der Bibliothek auswählen. Dazu kommen der Wrapper `instruments/<id>.mjs` (wie `instruments/meatbass.mjs`), `docs/<id>.md` und ein Lauf von `node scripts/build-samples.mjs <id>` und `node scripts/test-sampled.mjs`.

## Lizenz

Der Code steht unter MIT, siehe [LICENSE](LICENSE). Er ist selbst geschrieben, Impulsantworten und Soundfonts enthält das Repo nicht. Die Aufnahmen unter `samples/` stehen unter der Lizenz ihrer jeweiligen Bibliothek, siehe [samples/SOURCES.md](samples/SOURCES.md) und [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
