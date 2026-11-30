# Herkunft der Samples

Alle Dateien unter `samples/` sind echte Aufnahmen aus freien Sample-Bibliotheken. Erlaubt sind nur Lizenzen, die kommerzielle
Nutzung und Bearbeitung ohne weitere Bedingungen an das eigene Werk zulassen: CC0, Unlicense, MIT, CC BY 3.0, CC BY 4.0. Bei CC BY und MIT ist die Namensnennung
Pflicht. Sie steht unten bei jeder Bibliothek, in `samples/<id>/README.md` und gesammelt mit den Lizenztexten in
[THIRD_PARTY_NOTICES.md](../THIRD_PARTY_NOTICES.md). Maschinenlesbar: [attributions.json](attributions.json).
Erzeugt mit `node scripts/build-samples.mjs` am 2026-11-29. Vor dem Download prüft das Skript die Lizenz jeder Bibliothek
(GitHub-Lizenzerkennung und Text der Lizenzdatei) und bricht ab, wenn sie nicht zur eingetragenen Lizenz passt oder nicht erlaubt ist.

Bearbeitung: Auswahl weniger Stützpunkte (meist alle drei bis vier Halbtöne, ein bis zwei Velocity-Stufen), Umwandlung nach
44,1 kHz/16 Bit (Mono, Schlagzeug Stereo), Gleichanteil entfernt, Stille am Anfang gekürzt, Länge begrenzt mit Ausblende,
Pegel angeglichen, bei gehaltenen Instrumenten eine Sustain-Schleife mit Überblendung, beim Schlagzeug Nahmikrofon und
Overheads zusammengemischt. Die Tonhöhe jedes Stützpunkts wurde gemessen, Abweichungen stehen als Feinstimmung in der Zonenkarte.

## DRSKit v1.0 (DrumGizmo)

- Titel: DRSKit v1.0 (DrumGizmo)
- Urheber: Lars Muldjord und Bent Bisballe Nyeng (DrumGizmo), Schlagzeug von Jes Eiler (DRSDrums), SFZ-Umsetzung: kinwie
- Quelle: https://github.com/sfzinstruments/DrumGizmo.DRSKit
- Repository: https://github.com/sfzinstruments/DrumGizmo.DRSKit (Commit b01448990a31f722542f1812e56159a97a6a2a82)
- Lizenz: [Creative Commons Namensnennung 4.0 International](https://creativecommons.org/licenses/by/4.0/) (CC-BY-4.0), geprüft: CC-BY-4.0 (GitHub-Erkennung: CC-BY-4.0, Lizenzdatei: Lizenztext erkannt)
- Namensnennung (Pflicht): „DRSKit v1.0 (DrumGizmo)“ von Lars Muldjord und Bent Bisballe Nyeng (DrumGizmo), Schlagzeug von Jes Eiler (DRSDrums), SFZ-Umsetzung: kinwie, https://github.com/sfzinstruments/DrumGizmo.DRSKit, lizenziert unter CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/). Verändert: auf wenige Stützpunkte reduziert, nach 44,1 kHz/16 Bit gewandelt, Stille am Anfang entfernt, gekürzt mit Ausblende, Pegel angeglichen, bei gehaltenen Tönen eine überblendete Schleife.
- Ohne Gewähr: Der Lizenzgeber stellt das Material so bereit, wie es ist, ohne Zusicherungen oder Gewährleistung (siehe Lizenz).
- Hinweis: Ältere Fassung des DRSKit für SFZ-Player, die aktuelle gibt es auf https://drumgizmo.org. Die Readme bittet, diese Fassung nicht mit der Software DrumGizmo zu verwenden und die ursprünglichen Autoren deswegen nicht zu kontaktieren.
- Instrumente: `drs-drums` (48 Dateien, 7.7 MB)

## Headroom Piano

- Titel: Headroom Piano
- Urheber: Bengt Nilsson (SFZ-Umsetzung: kinwie)
- Quelle: https://github.com/sfzinstruments/BengtNilsson.HeadroomPiano
- Repository: https://github.com/sfzinstruments/BengtNilsson.HeadroomPiano (Commit 2a7df3f7252227a3484202c1d61bc1bfe352a971)
- Lizenz: [Creative Commons Namensnennung 4.0 International](https://creativecommons.org/licenses/by/4.0/) (CC-BY-4.0), geprüft: CC-BY-4.0 (GitHub-Erkennung: CC-BY-4.0, Lizenzdatei: Lizenztext erkannt)
- Namensnennung (Pflicht): „Headroom Piano“ von Bengt Nilsson (SFZ-Umsetzung: kinwie), https://github.com/sfzinstruments/BengtNilsson.HeadroomPiano, lizenziert unter CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/). Verändert: auf wenige Stützpunkte reduziert, nach 44,1 kHz/16 Bit gewandelt, Stille am Anfang entfernt, gekürzt mit Ausblende, Pegel angeglichen, bei gehaltenen Tönen eine überblendete Schleife.
- Ohne Gewähr: Der Lizenzgeber stellt das Material so bereit, wie es ist, ohne Zusicherungen oder Gewährleistung (siehe Lizenz).
- Hinweis: Ein Yamaha-C3-Flügel, ursprünglich für Kontakt aufgenommen, mit zwei Mikrofonpositionen (nah und Decca-Tree) und fünf Anschlagstärken. Laut Readme mit Erlaubnis des Autors als SFZ veröffentlicht, solange der Name des Instruments erhalten bleibt.
- Instrumente: `headroom-piano` (54 Dateien, 7.7 MB), `felt-piano` (48 Dateien, 7.0 MB)

## jRhodes3d

- Titel: jRhodes3d
- Urheber: Jeff Learman
- Quelle: https://github.com/sfzinstruments/jlearman.jRhodes3d
- Repository: https://github.com/sfzinstruments/jlearman.jRhodes3d (Commit 4508215a0ec6613a2af19d6f4dc7b329e0e7bba0)
- Lizenz: [Creative Commons Namensnennung 4.0 International](https://creativecommons.org/licenses/by/4.0/) (CC-BY-4.0), geprüft: CC-BY-4.0 (GitHub-Erkennung: NOASSERTION, Lizenzdatei: Lizenztext erkannt)
- Namensnennung (Pflicht): Die Samples basieren auf jRhodes3d von Jeff Learman, https://github.com/sfzinstruments/jlearman.jRhodes3d, lizenziert unter CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/). Verändert: auf wenige Stützpunkte reduziert, nach 44,1 kHz/16 Bit gewandelt, Stille am Anfang entfernt, gekürzt mit Ausblende, Pegel angeglichen, bei gehaltenen Tönen eine überblendete Schleife.
- Ohne Gewähr: Der Lizenzgeber stellt das Material so bereit, wie es ist, ohne Zusicherungen oder Gewährleistung (siehe Lizenz).
- Hinweis: Laut LICENSE dürfen Musiker die Klänge in ihrer eigenen Musik wie CC0 nutzen („License for musicians using this to make music: CC0“). CC BY 4.0 gilt für die Weitergabe der Samples selbst, etwa in einer Anwendung, und verlangt die Nennung von jRhodes3d mit Link, zum Beispiel im Info-Menü. Der Autor hat die Lizenz der Samples am 22.11.2026 von CC BY-NC 4.0 auf CC BY 4.0 geändert (Commit 4508215). Ältere Kommentare in den SFZ-Dateien nennen noch „CC-SA-BY“, maßgeblich ist die LICENSE-Datei.
- Instrumente: `jrhodes-epiano` (30 Dateien, 4.9 MB)

## MTG Solo Saxophones

- Titel: MTG Solo Saxophones
- Urheber: MTG (freesound.org), SFZ-Umsetzung: kinwie
- Quelle: https://github.com/sfzinstruments/MTG.SoloSax
- Repository: https://github.com/sfzinstruments/MTG.SoloSax (Commit b494d256549b3d088fdec176ce82867f8a1f58b2)
- Lizenz: [Creative Commons Namensnennung 4.0 International](https://creativecommons.org/licenses/by/4.0/) (CC-BY-4.0), geprüft: CC-BY-4.0 (GitHub-Erkennung: CC-BY-4.0, Lizenzdatei: Lizenztext erkannt)
- Namensnennung (Pflicht): Originalaufnahmen: „Sax Soprano/Alto/Tenor/Baritone single notes“ von MTG (Music Technology Group, Universitat Pompeu Fabra), https://freesound.org/people/MTG/packs/20251/, 20239, 20247, 20253, lizenziert unter CC BY 3.0 (https://creativecommons.org/licenses/by/3.0/). SFZ-Umsetzung „MTG Solo Saxophones“ von kinwie, https://github.com/sfzinstruments/MTG.SoloSax, lizenziert unter CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/). Verändert: auf wenige Stützpunkte reduziert, nach 44,1 kHz/16 Bit gewandelt, Stille am Anfang entfernt, gekürzt mit Ausblende, Pegel angeglichen, bei gehaltenen Tönen eine überblendete Schleife.
- Ohne Gewähr: Der Lizenzgeber stellt das Material so bereit, wie es ist, ohne Zusicherungen oder Gewährleistung (siehe Lizenz).
- Hinweis: Die einzelnen Aufnahmen stehen auf Freesound unter CC BY 3.0 (geprüft am 28.11.2026 an je einem Sound pro Paket), das SFZ-Repository unter CC BY 4.0. Beide Namensnennungen gelten. Aufgenommen im Projekt good-sounds.org.
- Instrumente: `mtg-soprano-sax` (22 Dateien, 3.1 MB), `mtg-tenor-sax` (22 Dateien, 3.1 MB), `mtg-baritone-sax` (24 Dateien, 3.3 MB)

## Acoustic Guitar for sfz or soundfont

- Titel: Acoustic Guitar for sfz or soundfont
- Urheber: jon_s (Freesound)
- Quelle: https://freesound.org/people/jon_s/packs/33427/
- Einzeldownloads: 9 Einzeldateien von cdn.freesound.org, jede Datei per SHA-256 geprüft (Adressen und Prüfsummen in ui/libraries)
- Lizenz: [Creative Commons Namensnennung 3.0 Unported](https://creativecommons.org/licenses/by/3.0/) (CC-BY-3.0), geprüft: CC-BY-3.0 (GitHub-Erkennung: keine, Lizenzdatei: Lizenztext erkannt), Lizenz auf 9 von 9 Quellseiten einzeln geprüft
- Namensnennung (Pflicht): „Acoustic Guitar for sfz or soundfont“ von jon_s, https://freesound.org/people/jon_s/packs/33427/, lizenziert unter CC BY 3.0 (https://creativecommons.org/licenses/by/3.0/). Verändert: auf wenige Stützpunkte reduziert, nach 44,1 kHz/16 Bit gewandelt, Stille am Anfang entfernt, gekürzt mit Ausblende, Pegel angeglichen, bei gehaltenen Tönen eine überblendete Schleife.
- Ohne Gewähr: Der Lizenzgeber stellt das Material so bereit, wie es ist, ohne Zusicherungen oder Gewährleistung (siehe Lizenz).
- Hinweis: Geschlagene Akkorde einer Stahlsaiten-Akustikgitarre ohne Terz (Grundton, Quinte, Oktave) auf D, A und F, abwärts kräftig und leise sowie aufwärts. Verwendet sind die öffentlichen HQ-Vorschauen (MP3) von Freesound, die Originaldateien gibt es dort nach Anmeldung. Jede Aufnahme steht laut ihrer Seite unter CC BY 3.0.
- Instrumente: `strum-guitar` (9 Dateien, 2.8 MB)

## Greg Sullivan's E-Pianos

- Titel: Greg Sullivan's E-Pianos
- Urheber: Greg Sullivan (SFZ-Umsetzung: kinwie)
- Quelle: https://github.com/sfzinstruments/GregSullivan.E-Pianos
- Repository: https://github.com/sfzinstruments/GregSullivan.E-Pianos (Commit 8c3e581acda3594b553948ff0222d4f84a698376)
- Lizenz: [Creative Commons Namensnennung 3.0 Unported](https://creativecommons.org/licenses/by/3.0/) (CC-BY-3.0), geprüft: CC-BY-3.0 (GitHub-Erkennung: NOASSERTION, Lizenzdatei: Lizenztext erkannt)
- Namensnennung (Pflicht): „Greg Sullivan's E-Pianos“ von Greg Sullivan (SFZ-Umsetzung: kinwie), https://github.com/sfzinstruments/GregSullivan.E-Pianos, lizenziert unter CC BY 3.0 (https://creativecommons.org/licenses/by/3.0/). Verändert: auf wenige Stützpunkte reduziert, nach 44,1 kHz/16 Bit gewandelt, Stille am Anfang entfernt, gekürzt mit Ausblende, Pegel angeglichen, bei gehaltenen Tönen eine überblendete Schleife.
- Ohne Gewähr: Der Lizenzgeber stellt das Material so bereit, wie es ist, ohne Zusicherungen oder Gewährleistung (siehe Lizenz).
- Hinweis: Laut Readme mit Erlaubnis des Autors veröffentlicht, verbunden mit der Bitte um Namensnennung. Webseite des Autors: http://www.sullivang.net/
- Instrumente: `cp80-epiano` (31 Dateien, 3.4 MB), `pianet-epiano` (29 Dateien, 3.2 MB), `wurli-epiano` (16 Dateien, 2.3 MB)

## Salamander Grand Piano V3

- Titel: Salamander Grand Piano V3
- Urheber: Alexander Holm (SFZ-Umsetzung: kinwie)
- Quelle: https://github.com/sfzinstruments/SalamanderGrandPiano
- Repository: https://github.com/sfzinstruments/SalamanderGrandPiano (Commit 3382bf9496bba2486f5ab0de55a264d1dfc38404)
- Lizenz: [Creative Commons Namensnennung 3.0 Unported](https://creativecommons.org/licenses/by/3.0/) (CC-BY-3.0), geprüft: CC-BY-3.0 (GitHub-Erkennung: NOASSERTION, Lizenzdatei: Lizenztext erkannt)
- Namensnennung (Pflicht): „Salamander Grand Piano V3“ von Alexander Holm (SFZ-Umsetzung: kinwie), https://github.com/sfzinstruments/SalamanderGrandPiano, lizenziert unter CC BY 3.0 (https://creativecommons.org/licenses/by/3.0/). Verändert: auf wenige Stützpunkte reduziert, nach 44,1 kHz/16 Bit gewandelt, Stille am Anfang entfernt, gekürzt mit Ausblende, Pegel angeglichen, bei gehaltenen Tönen eine überblendete Schleife.
- Ohne Gewähr: Der Lizenzgeber stellt das Material so bereit, wie es ist, ohne Zusicherungen oder Gewährleistung (siehe Lizenz).
- Hinweis: Ursprüngliche Veröffentlichung: https://archive.org/details/SalamanderGrandPianoV3. Die Readme bittet: Wer die SFZ-Datei als Grundlage für eine eigene weitergibt, soll vermerken, dass sie aus diesem Repository stammt. Hier werden nur die Samples verwendet, nicht die SFZ-Datei.
- Instrumente: `salamander-piano` (60 Dateien, 7.6 MB)

## MuseScore General SoundFont

- Titel: MuseScore General SoundFont
- Urheber: S. Christian Collins, nach FluidR3 von Frank Wen und FluidR3Mono von Michael Cowgill
- Copyright: FluidR3 (original version) by Frank Wen Copyright (c) 2000-02; Mono conversion (FluidR3Mono) by Michael Cowgill Copyright (c) 2014-17; Adaptation for MuseScore_General.sf2 by S. Christian Collins Copyright (c) 2018-19; Temple Blocks instrument provided by Ethan Winer Copyright (c) 2002; Drumline Cymbals provided by Michael Schorsch Copyright (c) 2016; Copyright (c) 2000-2002, 2008 Frank Wen; Mono version: Copyright (c) 2014-16 Michael Cowgill
- Quelle: https://ftp.osuosl.org/pub/musescore/soundfont/MuseScore_General/
- Download: https://ftp.osuosl.org/pub/musescore/soundfont/MuseScore_General/MuseScore_General.sf2 (SHA-256 ee51d2c4b1525e70f19a45909c4fd7a2e26d91d115fa89dbf5a6bc413d8b9bf3)
- Lizenz: [MIT License](https://opensource.org/license/mit) (MIT), geprüft: MIT (GitHub-Erkennung: keine, Lizenzdatei: Lizenztext erkannt)
- Namensnennung (Pflicht): „MuseScore General SoundFont“ von S. Christian Collins, nach FluidR3 von Frank Wen und FluidR3Mono von Michael Cowgill, FluidR3 (original version) by Frank Wen Copyright (c) 2000-02; Mono conversion (FluidR3Mono) by Michael Cowgill Copyright (c) 2014-17; Adaptation for MuseScore_General.sf2 by S. Christian Collins Copyright (c) 2018-19; Temple Blocks instrument provided by Ethan Winer Copyright (c) 2002; Drumline Cymbals provided by Michael Schorsch Copyright (c) 2016; Copyright (c) 2000-2002, 2008 Frank Wen; Mono version: Copyright (c) 2014-16 Michael Cowgill, https://ftp.osuosl.org/pub/musescore/soundfont/MuseScore_General/, lizenziert unter MIT (https://opensource.org/license/mit). Verändert: auf wenige Stützpunkte reduziert, nach 44,1 kHz/16 Bit gewandelt, Stille am Anfang entfernt, gekürzt mit Ausblende, Pegel angeglichen, bei gehaltenen Tönen eine überblendete Schleife.
- Hinweis: Version 0.2 (13. Mai 2020). Die Lizenzdatei verlangt, die Danksagungen und Copyright-Hinweise in jedes abgeleitete Werk zu übernehmen. Gerendert aus den SoundFont-Presets mit Stimmung, Schleife, Dämpfung, Tiefpass und Lautstärkehüllkurve, ohne Modulatoren und LFOs.
- Instrumente: `gm-celesta` (7 Dateien, 1.4 MB), `gm-music-box` (6 Dateien, 0.7 MB), `gm-rock-organ` (7 Dateien, 1.5 MB), `gm-bandoneon` (8 Dateien, 1.8 MB), `gm-e-clavichord` (6 Dateien, 0.8 MB), `gm-steel-guitar` (9 Dateien, 2.0 MB), `gm-12-string` (10 Dateien, 2.0 MB), `gm-mandolin` (7 Dateien, 1.0 MB), `gm-muted-guitar` (7 Dateien, 0.4 MB), `gm-overdrive-guitar` (8 Dateien, 1.8 MB), `gm-fretless-bass` (7 Dateien, 1.5 MB), `gm-slap-bass` (6 Dateien, 1.1 MB), `gm-strings` (7 Dateien, 1.7 MB), `gm-tremolo-strings` (7 Dateien, 1.7 MB), `gm-banjo` (6 Dateien, 1.0 MB), `gm-dulcimer` (6 Dateien, 1.5 MB), `gm-brass-section` (8 Dateien, 2.0 MB), `gm-muted-trumpet` (6 Dateien, 1.1 MB), `gm-english-horn` (7 Dateien, 1.8 MB), `gm-pan-flute` (7 Dateien, 1.3 MB), `gm-choir-aahs` (8 Dateien, 1.9 MB), `gm-voice-oohs` (7 Dateien, 1.3 MB), `gm-sitar` (7 Dateien, 1.9 MB), `gm-shamisen` (8 Dateien, 1.4 MB), `gm-koto` (3 Dateien, 0.7 MB), `gm-steel-drums` (4 Dateien, 0.1 MB), `gm-drums` (19 Dateien, 1.7 MB), `gm-fx-perc` (6 Dateien, 0.7 MB)

## jSteelDrum

- Titel: jSteelDrum
- Urheber: jlearman
- Quelle: https://github.com/jlearman/jSteelDrum2
- Repository: https://github.com/sfzinstruments/jlearman.SteelDrum (Commit dc15a36ad69a43b0d240fcbd0cc78fbc61b2b47e)
- Lizenz: [The Unlicense](https://unlicense.org/) (Unlicense), geprüft: Unlicense (GitHub-Erkennung: Unlicense, Lizenzdatei: Lizenztext erkannt)
- Namensnennung (freiwillig): „jSteelDrum“ von jlearman, https://github.com/jlearman/jSteelDrum2, lizenziert unter Unlicense (https://unlicense.org/). Verändert: auf wenige Stützpunkte reduziert, nach 44,1 kHz/16 Bit gewandelt, Stille am Anfang entfernt, gekürzt mit Ausblende, Pegel angeglichen, bei gehaltenen Tönen eine überblendete Schleife.
- Instrumente: `steel-drum` (16 Dateien, 2.2 MB)

## publicsamples Arturia-Microbrute

- Titel: publicsamples Arturia-Microbrute
- Urheber: publicsamples
- Quelle: https://github.com/publicsamples/Arturia-Microbrute
- Download: https://github.com/publicsamples/Arturia-Microbrute/releases/download/1.0/Audio.zip (SHA-256 b272292b9d13df62e3e87a9ef34473b5e8c22fa2691e9f9d90481ed32b4f999f), Lizenz aus https://github.com/publicsamples/Arturia-Microbrute (Commit 10577dcaa7ed94dc15580a87f34a5222ce205bb9)
- Lizenz: [The Unlicense](https://unlicense.org/) (Unlicense), geprüft: Unlicense (GitHub-Erkennung: NOASSERTION, Lizenzdatei: Lizenztext erkannt)
- Namensnennung (freiwillig): „publicsamples Arturia-Microbrute“ von publicsamples, https://github.com/publicsamples/Arturia-Microbrute, lizenziert unter Unlicense (https://unlicense.org/). Verändert: auf wenige Stützpunkte reduziert, nach 44,1 kHz/16 Bit gewandelt, Stille am Anfang entfernt, gekürzt mit Ausblende, Pegel angeglichen, bei gehaltenen Tönen eine überblendete Schleife.
- Hinweis: Die Marke des aufgenommenen Geräts gehört ihrem Inhaber. Es besteht keine Verbindung zu ihm.
- Instrumente: `mono-sharp-bass` (11 Dateien, 1.6 MB), `mono-saw-lead` (14 Dateien, 0.8 MB)

## publicsamples MFB-Kraftzwerg

- Titel: publicsamples MFB-Kraftzwerg
- Urheber: publicsamples
- Quelle: https://github.com/publicsamples/MFB-Kraftzwerg
- Download: https://github.com/publicsamples/MFB-Kraftzwerg/releases/download/1.0/Audio.zip (SHA-256 60a0869f9013c79e5db1d688f6b48c2c60c597e35960f1d0d362df50d9100ad9), Lizenz aus https://github.com/publicsamples/MFB-Kraftzwerg (Commit affb547dafdd9ae9484ce425b2c45e40f0e39f49)
- Lizenz: [The Unlicense](https://unlicense.org/) (Unlicense), geprüft: Unlicense (GitHub-Erkennung: NOASSERTION, Lizenzdatei: Lizenztext erkannt)
- Namensnennung (freiwillig): „publicsamples MFB-Kraftzwerg“ von publicsamples, https://github.com/publicsamples/MFB-Kraftzwerg, lizenziert unter Unlicense (https://unlicense.org/). Verändert: auf wenige Stützpunkte reduziert, nach 44,1 kHz/16 Bit gewandelt, Stille am Anfang entfernt, gekürzt mit Ausblende, Pegel angeglichen, bei gehaltenen Tönen eine überblendete Schleife.
- Hinweis: Die Marke des aufgenommenen Geräts gehört ihrem Inhaber. Es besteht keine Verbindung zu ihm.
- Instrumente: `mono-boo-bass` (11 Dateien, 1.7 MB), `mono-organic-lead` (11 Dateien, 2.4 MB)

## publicsamples Roland-Juno-6

- Titel: publicsamples Roland-Juno-6
- Urheber: publicsamples
- Quelle: https://github.com/publicsamples/Roland-Juno-6
- Download: https://github.com/publicsamples/Roland-Juno-6/releases/download/1.0/Audio.zip (SHA-256 b69d11cbacd8abb06b322407575470ef83ce0ab64db68dc6b0be4b51e179f95c), Lizenz aus https://github.com/publicsamples/Roland-Juno-6 (Commit e407c041a66312bf4140966fd69b49ce2be105b8)
- Lizenz: [The Unlicense](https://unlicense.org/) (Unlicense), geprüft: Unlicense (GitHub-Erkennung: NOASSERTION, Lizenzdatei: Lizenztext erkannt)
- Namensnennung (freiwillig): „publicsamples Roland-Juno-6“ von publicsamples, https://github.com/publicsamples/Roland-Juno-6, lizenziert unter Unlicense (https://unlicense.org/). Verändert: auf wenige Stützpunkte reduziert, nach 44,1 kHz/16 Bit gewandelt, Stille am Anfang entfernt, gekürzt mit Ausblende, Pegel angeglichen, bei gehaltenen Tönen eine überblendete Schleife.
- Hinweis: Die Marke des aufgenommenen Geräts gehört ihrem Inhaber. Es besteht keine Verbindung zu ihm.
- Instrumente: `poly-saw-bass` (6 Dateien, 0.5 MB), `poly-pulse-bass` (22 Dateien, 2.3 MB), `poly-pluck` (13 Dateien, 1.6 MB), `poly-pad` (10 Dateien, 2.2 MB)

## uzu-drumkit

- Titel: uzu-drumkit
- Urheber: TidalCycles (Mot4i, Switch Angel, Ludens)
- Quelle: https://github.com/tidalcycles/uzu-drumkit
- Repository: https://github.com/tidalcycles/uzu-drumkit (Commit 2f3e05c70ab4d73ad053a1467adec89bd27377a0)
- Lizenz: [The Unlicense](https://unlicense.org/) (Unlicense), geprüft: Unlicense (GitHub-Erkennung: Unlicense, Lizenzdatei: Lizenztext erkannt)
- Namensnennung (freiwillig): „uzu-drumkit“ von TidalCycles (Mot4i, Switch Angel, Ludens), https://github.com/tidalcycles/uzu-drumkit, lizenziert unter Unlicense (https://unlicense.org/). Verändert: auf wenige Stützpunkte reduziert, nach 44,1 kHz/16 Bit gewandelt, Stille am Anfang entfernt, gekürzt mit Ausblende, Pegel angeglichen, bei gehaltenen Tönen eine überblendete Schleife.
- Hinweis: Der Ordner brk (Amen-Break) ist nicht verwendet.
- Instrumente: `kit-uzu` (18 Dateien, 0.7 MB)

## Aliexpress Erhu

- Titel: Aliexpress Erhu
- Urheber: sfzinstruments (eingestellt von D. Smolken)
- Quelle: https://github.com/sfzinstruments/aliexpress-erhu
- Repository: https://github.com/sfzinstruments/aliexpress-erhu (Commit 6615047b2fd06126877483e97b8bb4af9d00b080)
- Lizenz: [CC0 1.0 Universal](https://creativecommons.org/publicdomain/zero/1.0/) (CC0-1.0), geprüft: CC0-1.0 (GitHub-Erkennung: CC0-1.0, Lizenzdatei: Lizenztext erkannt)
- Namensnennung (freiwillig): „Aliexpress Erhu“ von sfzinstruments (eingestellt von D. Smolken), https://github.com/sfzinstruments/aliexpress-erhu, lizenziert unter CC0 (https://creativecommons.org/publicdomain/zero/1.0/). Verändert: auf wenige Stützpunkte reduziert, nach 44,1 kHz/16 Bit gewandelt, Stille am Anfang entfernt, gekürzt mit Ausblende, Pegel angeglichen, bei gehaltenen Tönen eine überblendete Schleife.
- Instrumente: `rec-erhu` (7 Dateien, 1.1 MB)

## Body Percussion

- Titel: Body Percussion
- Urheber: sfzinstruments (eingestellt von D. Smolken)
- Quelle: https://github.com/sfzinstruments/body_percussion
- Repository: https://github.com/sfzinstruments/body_percussion (Commit 4ac9d8966679c648b62fa10a188179e186b97f24)
- Lizenz: [CC0 1.0 Universal](https://creativecommons.org/publicdomain/zero/1.0/) (CC0-1.0), geprüft: CC0-1.0 (GitHub-Erkennung: CC0-1.0, Lizenzdatei: Lizenztext erkannt)
- Namensnennung (freiwillig): „Body Percussion“ von sfzinstruments (eingestellt von D. Smolken), https://github.com/sfzinstruments/body_percussion, lizenziert unter CC0 (https://creativecommons.org/publicdomain/zero/1.0/). Verändert: auf wenige Stützpunkte reduziert, nach 44,1 kHz/16 Bit gewandelt, Stille am Anfang entfernt, gekürzt mit Ausblende, Pegel angeglichen, bei gehaltenen Tönen eine überblendete Schleife.
- Instrumente: `body-percussion` (34 Dateien, 3.0 MB)

## Cassette Tape Noise - Maxell UR90

- Titel: Cassette Tape Noise - Maxell UR90
- Urheber: remsky (Renoise-Community)
- Quelle: https://files.renoise.com/forum/downloads/Instruments/Remsky-Cassette_Tape_Noise_-_Maxell_UR90/
- Download: https://files.renoise.com/forum/downloads/Instruments/Remsky-Cassette_Tape_Noise_-_Maxell_UR90/NOISE-Cassette-Maxell-UR-90-IEC-TYPE-I-NORMAL-EQ-120u-Renoise.xrni (SHA-256 a919910b0e7dd36e8f37b2b8e17ab1bc695ed1e028ba9c376ed8985aa2009d47)
- Lizenz: [CC0 1.0 Universal](https://creativecommons.org/publicdomain/zero/1.0/) (CC0-1.0), geprüft: CC0-1.0 (GitHub-Erkennung: keine, Lizenzdatei: licenseEvidence trifft)
- Namensnennung (freiwillig): „Cassette Tape Noise - Maxell UR90“ von remsky (Renoise-Community), https://files.renoise.com/forum/downloads/Instruments/Remsky-Cassette_Tape_Noise_-_Maxell_UR90/, lizenziert unter CC0 (https://creativecommons.org/publicdomain/zero/1.0/). Verändert: auf wenige Stützpunkte reduziert, nach 44,1 kHz/16 Bit gewandelt, Stille am Anfang entfernt, gekürzt mit Ausblende, Pegel angeglichen, bei gehaltenen Tönen eine überblendete Schleife.
- Hinweis: Reines Bandrauschen einer leeren Maxell-UR90-Kassette, aufgenommen auf einem Yamaha-MT100II-Vierspurgerät in 96 kHz, Stereo. Lizenz laut LICENSE.txt und description.html im Ordner: „CC0, Public Domain“. Die Marken gehören ihren Inhabern, es besteht keine Verbindung zu ihnen.
- Instrumente: `tape-hiss` (1 Dateien, 1.4 MB)

## Cithara Barbarica

- Titel: Cithara Barbarica
- Urheber: sfzinstruments (eingestellt von D. Smolken)
- Quelle: https://github.com/sfzinstruments/cithara-barbarica
- Repository: https://github.com/sfzinstruments/cithara-barbarica (Commit a47c10dc4a26538a8a56d31d3436488138292ca2)
- Lizenz: [CC0 1.0 Universal](https://creativecommons.org/publicdomain/zero/1.0/) (CC0-1.0), geprüft: CC0-1.0 (GitHub-Erkennung: CC0-1.0, Lizenzdatei: Lizenztext erkannt)
- Namensnennung (freiwillig): „Cithara Barbarica“ von sfzinstruments (eingestellt von D. Smolken), https://github.com/sfzinstruments/cithara-barbarica, lizenziert unter CC0 (https://creativecommons.org/publicdomain/zero/1.0/). Verändert: auf wenige Stützpunkte reduziert, nach 44,1 kHz/16 Bit gewandelt, Stille am Anfang entfernt, gekürzt mit Ausblende, Pegel angeglichen, bei gehaltenen Tönen eine überblendete Schleife.
- Instrumente: `cithara` (9 Dateien, 1.7 MB)

## D. Smolken Double Bass

- Titel: D. Smolken Double Bass
- Urheber: D. Smolken
- Copyright: Copyright 2013 D. Smolken.
- Quelle: https://github.com/sfzinstruments/dsmolken.double-bass
- Repository: https://github.com/sfzinstruments/dsmolken.double-bass (Commit c2985eb647109d2a8f30a70071e3e163339d7396)
- Lizenz: [CC0 1.0 Universal](https://creativecommons.org/publicdomain/zero/1.0/) (CC0-1.0), geprüft: CC0-1.0 (GitHub-Erkennung: CC0-1.0, Lizenzdatei: Lizenztext erkannt)
- Namensnennung (freiwillig): „D. Smolken Double Bass“ von D. Smolken, Copyright 2013 D. Smolken, https://github.com/sfzinstruments/dsmolken.double-bass, lizenziert unter CC0 (https://creativecommons.org/publicdomain/zero/1.0/). Verändert: auf wenige Stützpunkte reduziert, nach 44,1 kHz/16 Bit gewandelt, Stille am Anfang entfernt, gekürzt mit Ausblende, Pegel angeglichen, bei gehaltenen Tönen eine überblendete Schleife.
- Instrumente: `arco-bass` (20 Dateien, 2.7 MB)

## FreePats Bagpipe

- Titel: FreePats Bagpipe
- Urheber: Gilles Sadowski
- Quelle: http://freepats.zenvoid.org/Ethnic/bagpipe.html
- Repository: https://github.com/freepats/bagpipe (Commit 496f2f6e82f226d650e270c0f0ad5febbebec249)
- Lizenz: [CC0 1.0 Universal](https://creativecommons.org/publicdomain/zero/1.0/) (CC0-1.0), geprüft: CC0-1.0 (GitHub-Erkennung: CC0-1.0, Lizenzdatei: Lizenztext erkannt)
- Namensnennung (freiwillig): „FreePats Bagpipe“ von Gilles Sadowski, http://freepats.zenvoid.org/Ethnic/bagpipe.html, lizenziert unter CC0 (https://creativecommons.org/publicdomain/zero/1.0/). Verändert: auf wenige Stützpunkte reduziert, nach 44,1 kHz/16 Bit gewandelt, Stille am Anfang entfernt, gekürzt mit Ausblende, Pegel angeglichen, bei gehaltenen Tönen eine überblendete Schleife.
- Instrumente: `fp-bagpipe` (5 Dateien, 1.0 MB)

## FreePats Button Accordion HN

- Titel: FreePats Button Accordion HN
- Urheber: Jeff Stauffer (Aufnahme), michael02022 (Bearbeitung), FreePats
- Quelle: http://freepats.zenvoid.org/
- Repository: https://github.com/freepats/button-accordion-HN (Commit d70d16456fd99305d1c24c612b205ab38846eb0f)
- Lizenz: [CC0 1.0 Universal](https://creativecommons.org/publicdomain/zero/1.0/) (CC0-1.0), geprüft: CC0-1.0 (GitHub-Erkennung: CC0-1.0, Lizenzdatei: Lizenztext erkannt)
- Namensnennung (freiwillig): „FreePats Button Accordion HN“ von Jeff Stauffer (Aufnahme), michael02022 (Bearbeitung), FreePats, http://freepats.zenvoid.org/, lizenziert unter CC0 (https://creativecommons.org/publicdomain/zero/1.0/). Verändert: auf wenige Stützpunkte reduziert, nach 44,1 kHz/16 Bit gewandelt, Stille am Anfang entfernt, gekürzt mit Ausblende, Pegel angeglichen, bei gehaltenen Tönen eine überblendete Schleife.
- Instrumente: `fp-accordion` (10 Dateien, 1.3 MB)

## FreePats Electric Guitar FSBS (clean)

- Titel: FreePats Electric Guitar FSBS (clean)
- Urheber: FreePats
- Quelle: http://freepats.zenvoid.org/ElectricGuitar/clean-electric-guitar.html
- Repository: https://github.com/freepats/electric-guitar-FSBS-clean (Commit 192cf0d9bf2c4ba6ead8e3524ba3f78818e4fe91)
- Lizenz: [CC0 1.0 Universal](https://creativecommons.org/publicdomain/zero/1.0/) (CC0-1.0), geprüft: CC0-1.0 (GitHub-Erkennung: CC0-1.0, Lizenzdatei: Lizenztext erkannt)
- Namensnennung (freiwillig): „FreePats Electric Guitar FSBS (clean)“ von FreePats, http://freepats.zenvoid.org/ElectricGuitar/clean-electric-guitar.html, lizenziert unter CC0 (https://creativecommons.org/publicdomain/zero/1.0/). Verändert: auf wenige Stützpunkte reduziert, nach 44,1 kHz/16 Bit gewandelt, Stille am Anfang entfernt, gekürzt mit Ausblende, Pegel angeglichen, bei gehaltenen Tönen eine überblendete Schleife.
- Instrumente: `fp-eguitar-clean` (10 Dateien, 2.1 MB)

## FreePats Electric Guitar FSBS (dist1)

- Titel: FreePats Electric Guitar FSBS (dist1)
- Urheber: FreePats
- Quelle: http://freepats.zenvoid.org/ElectricGuitar/distorted-electric-guitar.html
- Repository: https://github.com/freepats/electric-guitar-FSBS-dist1 (Commit bbae17f0ad16f5edd7ec22178d181f3e3f6696fa)
- Lizenz: [CC0 1.0 Universal](https://creativecommons.org/publicdomain/zero/1.0/) (CC0-1.0), geprüft: CC0-1.0 (GitHub-Erkennung: CC0-1.0, Lizenzdatei: Lizenztext erkannt)
- Namensnennung (freiwillig): „FreePats Electric Guitar FSBS (dist1)“ von FreePats, http://freepats.zenvoid.org/ElectricGuitar/distorted-electric-guitar.html, lizenziert unter CC0 (https://creativecommons.org/publicdomain/zero/1.0/). Verändert: auf wenige Stützpunkte reduziert, nach 44,1 kHz/16 Bit gewandelt, Stille am Anfang entfernt, gekürzt mit Ausblende, Pegel angeglichen, bei gehaltenen Tönen eine überblendete Schleife.
- Instrumente: `fp-eguitar-dist` (10 Dateien, 2.1 MB)

## FreePats Electric Guitar FSBS (jazz)

- Titel: FreePats Electric Guitar FSBS (jazz)
- Urheber: FreePats
- Quelle: http://freepats.zenvoid.org/ElectricGuitar/clean-electric-guitar.html
- Repository: https://github.com/freepats/electric-guitar-FSBS-jazz (Commit 9a5430a220725ee26f272f62de1381de8da982ed)
- Lizenz: [CC0 1.0 Universal](https://creativecommons.org/publicdomain/zero/1.0/) (CC0-1.0), geprüft: CC0-1.0 (GitHub-Erkennung: CC0-1.0, Lizenzdatei: Lizenztext erkannt)
- Namensnennung (freiwillig): „FreePats Electric Guitar FSBS (jazz)“ von FreePats, http://freepats.zenvoid.org/ElectricGuitar/clean-electric-guitar.html, lizenziert unter CC0 (https://creativecommons.org/publicdomain/zero/1.0/). Verändert: auf wenige Stützpunkte reduziert, nach 44,1 kHz/16 Bit gewandelt, Stille am Anfang entfernt, gekürzt mit Ausblende, Pegel angeglichen, bei gehaltenen Tönen eine überblendete Schleife.
- Instrumente: `fp-eguitar-jazz` (10 Dateien, 2.1 MB)

## FreePats Finger Bass YR

- Titel: FreePats Finger Bass YR
- Urheber: Andrea Biasior
- Quelle: http://freepats.zenvoid.org/ElectricGuitar/clean-electric-bass.html
- Repository: https://github.com/freepats/electric-bass-YR (Commit 8dcb7ea9116f417273ef8c030d15e7b3aa654301)
- Lizenz: [CC0 1.0 Universal](https://creativecommons.org/publicdomain/zero/1.0/) (CC0-1.0), geprüft: CC0-1.0 (GitHub-Erkennung: CC0-1.0, Lizenzdatei: Lizenztext erkannt)
- Namensnennung (freiwillig): „FreePats Finger Bass YR“ von Andrea Biasior, http://freepats.zenvoid.org/ElectricGuitar/clean-electric-bass.html, lizenziert unter CC0 (https://creativecommons.org/publicdomain/zero/1.0/). Verändert: auf wenige Stützpunkte reduziert, nach 44,1 kHz/16 Bit gewandelt, Stille am Anfang entfernt, gekürzt mit Ausblende, Pegel angeglichen, bei gehaltenen Tönen eine überblendete Schleife.
- Instrumente: `fp-electric-bass` (4 Dateien, 0.8 MB)

## FreePats FM Synthesized Piano #1

- Titel: FreePats FM Synthesized Piano #1
- Urheber: Roberto (FreePats)
- Quelle: http://freepats.zenvoid.org/ElectricPiano/synthesized-piano.html
- Repository: https://github.com/freepats/fm-piano1 (Commit 89a92d10b47aea841597408f5cf2e9c8164ecb00)
- Lizenz: [CC0 1.0 Universal](https://creativecommons.org/publicdomain/zero/1.0/) (CC0-1.0), geprüft: CC0-1.0 (GitHub-Erkennung: CC0-1.0, Lizenzdatei: Lizenztext erkannt)
- Namensnennung (freiwillig): „FreePats FM Synthesized Piano #1“ von Roberto (FreePats), http://freepats.zenvoid.org/ElectricPiano/synthesized-piano.html, lizenziert unter CC0 (https://creativecommons.org/publicdomain/zero/1.0/). Verändert: auf wenige Stützpunkte reduziert, nach 44,1 kHz/16 Bit gewandelt, Stille am Anfang entfernt, gekürzt mit Ausblende, Pegel angeglichen, bei gehaltenen Tönen eine überblendete Schleife.
- Instrumente: `fp-fm-piano1` (24 Dateien, 2.8 MB)

## FreePats FM Synthesized Piano #2

- Titel: FreePats FM Synthesized Piano #2
- Urheber: Roberto (FreePats)
- Quelle: http://freepats.zenvoid.org/ElectricPiano/synthesized-piano.html
- Repository: https://github.com/freepats/fm-piano2 (Commit 2e1241f5db3ff6b938b1645a2f2f82f7e510c708)
- Lizenz: [CC0 1.0 Universal](https://creativecommons.org/publicdomain/zero/1.0/) (CC0-1.0), geprüft: CC0-1.0 (GitHub-Erkennung: CC0-1.0, Lizenzdatei: Lizenztext erkannt)
- Namensnennung (freiwillig): „FreePats FM Synthesized Piano #2“ von Roberto (FreePats), http://freepats.zenvoid.org/ElectricPiano/synthesized-piano.html, lizenziert unter CC0 (https://creativecommons.org/publicdomain/zero/1.0/). Verändert: auf wenige Stützpunkte reduziert, nach 44,1 kHz/16 Bit gewandelt, Stille am Anfang entfernt, gekürzt mit Ausblende, Pegel angeglichen, bei gehaltenen Tönen eine überblendete Schleife.
- Instrumente: `fp-fm-piano2` (12 Dateien, 2.2 MB)

## FreePats Glasses of water

- Titel: FreePats Glasses of water
- Urheber: Roberto (FreePats)
- Quelle: http://freepats.zenvoid.org/ChromaticPercussion/glass.html
- Repository: https://github.com/freepats/glass (Commit 8b2fd2c0dfc334b6c16eaac418c8e73020be1105)
- Lizenz: [CC0 1.0 Universal](https://creativecommons.org/publicdomain/zero/1.0/) (CC0-1.0), geprüft: CC0-1.0 (GitHub-Erkennung: CC0-1.0, Lizenzdatei: Lizenztext erkannt)
- Namensnennung (freiwillig): „FreePats Glasses of water“ von Roberto (FreePats), http://freepats.zenvoid.org/ChromaticPercussion/glass.html, lizenziert unter CC0 (https://creativecommons.org/publicdomain/zero/1.0/). Verändert: auf wenige Stützpunkte reduziert, nach 44,1 kHz/16 Bit gewandelt, Stille am Anfang entfernt, gekürzt mit Ausblende, Pegel angeglichen, bei gehaltenen Tönen eine überblendete Schleife.
- Instrumente: `fp-glass` (7 Dateien, 1.0 MB)

## FreePats Hang D minor

- Titel: FreePats Hang D minor
- Urheber: Gonzalo und Roberto (FreePats)
- Quelle: http://freepats.zenvoid.org/ChromaticPercussion/hang.html
- Repository: https://github.com/freepats/hang-D-minor (Commit fdeca2ec981ab374607f250bccb1452b531ac13a)
- Lizenz: [CC0 1.0 Universal](https://creativecommons.org/publicdomain/zero/1.0/) (CC0-1.0), geprüft: CC0-1.0 (GitHub-Erkennung: CC0-1.0, Lizenzdatei: Lizenztext erkannt)
- Namensnennung (freiwillig): „FreePats Hang D minor“ von Gonzalo und Roberto (FreePats), http://freepats.zenvoid.org/ChromaticPercussion/hang.html, lizenziert unter CC0 (https://creativecommons.org/publicdomain/zero/1.0/). Verändert: auf wenige Stützpunkte reduziert, nach 44,1 kHz/16 Bit gewandelt, Stille am Anfang entfernt, gekürzt mit Ausblende, Pegel angeglichen, bei gehaltenen Tönen eine überblendete Schleife.
- Instrumente: `fp-hang` (9 Dateien, 1.9 MB)

## FreePats Lately Bass

- Titel: FreePats Lately Bass
- Urheber: Yingchun Soul (迎春心情), bearbeitet von FreePats
- Quelle: http://freepats.zenvoid.org/Synthesizer/synth-bass.html
- Repository: https://github.com/freepats/lately-bass (Commit e27530dec05161ec3b661e86f4feb2065e0675aa)
- Lizenz: [CC0 1.0 Universal](https://creativecommons.org/publicdomain/zero/1.0/) (CC0-1.0), geprüft: CC0-1.0 (GitHub-Erkennung: CC0-1.0, Lizenzdatei: Lizenztext erkannt)
- Namensnennung (freiwillig): „FreePats Lately Bass“ von Yingchun Soul (迎春心情), bearbeitet von FreePats, http://freepats.zenvoid.org/Synthesizer/synth-bass.html, lizenziert unter CC0 (https://creativecommons.org/publicdomain/zero/1.0/). Verändert: auf wenige Stützpunkte reduziert, nach 44,1 kHz/16 Bit gewandelt, Stille am Anfang entfernt, gekürzt mit Ausblende, Pegel angeglichen, bei gehaltenen Tönen eine überblendete Schleife.
- Instrumente: `fp-lately-bass` (11 Dateien, 1.6 MB)

## FreePats New Age

- Titel: FreePats New Age
- Urheber: Roberto (FreePats)
- Quelle: http://freepats.zenvoid.org/Synthesizer/synth-pad.html
- Repository: https://github.com/freepats/new-age (Commit f277fa2463180f2aee6f481c3d08644533f3ce98)
- Lizenz: [CC0 1.0 Universal](https://creativecommons.org/publicdomain/zero/1.0/) (CC0-1.0), geprüft: CC0-1.0 (GitHub-Erkennung: CC0-1.0, Lizenzdatei: Lizenztext erkannt)
- Namensnennung (freiwillig): „FreePats New Age“ von Roberto (FreePats), http://freepats.zenvoid.org/Synthesizer/synth-pad.html, lizenziert unter CC0 (https://creativecommons.org/publicdomain/zero/1.0/). Verändert: auf wenige Stützpunkte reduziert, nach 44,1 kHz/16 Bit gewandelt, Stille am Anfang entfernt, gekürzt mit Ausblende, Pegel angeglichen, bei gehaltenen Tönen eine überblendete Schleife.
- Instrumente: `fp-new-age` (8 Dateien, 1.5 MB)

## FreePats Ocarina

- Titel: FreePats Ocarina
- Urheber: Xavimart, Gonzalo und Roberto (FreePats)
- Quelle: http://freepats.zenvoid.org/Wind/ocarina.html
- Repository: https://github.com/freepats/ocarina1 (Commit 241bdfde388624d9ea598ac183c3e50071c89924)
- Lizenz: [CC0 1.0 Universal](https://creativecommons.org/publicdomain/zero/1.0/) (CC0-1.0), geprüft: CC0-1.0 (GitHub-Erkennung: CC0-1.0, Lizenzdatei: Lizenztext erkannt)
- Namensnennung (freiwillig): „FreePats Ocarina“ von Xavimart, Gonzalo und Roberto (FreePats), http://freepats.zenvoid.org/Wind/ocarina.html, lizenziert unter CC0 (https://creativecommons.org/publicdomain/zero/1.0/). Verändert: auf wenige Stützpunkte reduziert, nach 44,1 kHz/16 Bit gewandelt, Stille am Anfang entfernt, gekürzt mit Ausblende, Pegel angeglichen, bei gehaltenen Tönen eine überblendete Schleife.
- Instrumente: `fp-ocarina` (6 Dateien, 0.8 MB)

## FreePats Piano FB

- Titel: FreePats Piano FB
- Urheber: Piotr Barcz
- Quelle: http://freepats.zenvoid.org/Piano/honky-tonk-piano.html
- Repository: https://github.com/freepats/old-piano-FB (Commit 9707673c65d8a52d7b374af807384005564a89f2)
- Lizenz: [CC0 1.0 Universal](https://creativecommons.org/publicdomain/zero/1.0/) (CC0-1.0), geprüft: CC0-1.0 (GitHub-Erkennung: CC0-1.0, Lizenzdatei: Lizenztext erkannt)
- Namensnennung (freiwillig): „FreePats Piano FB“ von Piotr Barcz, http://freepats.zenvoid.org/Piano/honky-tonk-piano.html, lizenziert unter CC0 (https://creativecommons.org/publicdomain/zero/1.0/). Verändert: auf wenige Stützpunkte reduziert, nach 44,1 kHz/16 Bit gewandelt, Stille am Anfang entfernt, gekürzt mit Ausblende, Pegel angeglichen, bei gehaltenen Tönen eine überblendete Schleife.
- Instrumente: `fp-old-piano` (17 Dateien, 2.7 MB)

## FreePats Spanish Classical Guitar

- Titel: FreePats Spanish Classical Guitar
- Urheber: Roberto (FreePats)
- Quelle: http://freepats.zenvoid.org/Guitar/acoustic-guitar.html
- Repository: https://github.com/freepats/spanish-classical-guitar (Commit 6f4eb1b092acc88f5448cea1a0001bd07b971af8)
- Lizenz: [CC0 1.0 Universal](https://creativecommons.org/publicdomain/zero/1.0/) (CC0-1.0), geprüft: CC0-1.0 (GitHub-Erkennung: CC0-1.0, Lizenzdatei: Lizenztext erkannt)
- Namensnennung (freiwillig): „FreePats Spanish Classical Guitar“ von Roberto (FreePats), http://freepats.zenvoid.org/Guitar/acoustic-guitar.html, lizenziert unter CC0 (https://creativecommons.org/publicdomain/zero/1.0/). Verändert: auf wenige Stützpunkte reduziert, nach 44,1 kHz/16 Bit gewandelt, Stille am Anfang entfernt, gekürzt mit Ausblende, Pegel angeglichen, bei gehaltenen Tönen eine überblendete Schleife.
- Instrumente: `fp-spanish-guitar` (13 Dateien, 2.3 MB)

## FreePats Sweep Pad

- Titel: FreePats Sweep Pad
- Urheber: Roberto (FreePats)
- Quelle: http://freepats.zenvoid.org/Synthesizer/synth-pad.html
- Repository: https://github.com/freepats/sweep-pad (Commit ed3e294fcec8c3ea3ec84471f8c7a75bc09eba04)
- Lizenz: [CC0 1.0 Universal](https://creativecommons.org/publicdomain/zero/1.0/) (CC0-1.0), geprüft: CC0-1.0 (GitHub-Erkennung: CC0-1.0, Lizenzdatei: Lizenztext erkannt)
- Namensnennung (freiwillig): „FreePats Sweep Pad“ von Roberto (FreePats), http://freepats.zenvoid.org/Synthesizer/synth-pad.html, lizenziert unter CC0 (https://creativecommons.org/publicdomain/zero/1.0/). Verändert: auf wenige Stützpunkte reduziert, nach 44,1 kHz/16 Bit gewandelt, Stille am Anfang entfernt, gekürzt mit Ausblende, Pegel angeglichen, bei gehaltenen Tönen eine überblendete Schleife.
- Instrumente: `fp-sweep-pad` (7 Dateien, 0.9 MB)

## FreePats Synth Bass & Lead

- Titel: FreePats Synth Bass & Lead
- Urheber: 快乐爱的小精灵 (Elf of Happy and Love), bearbeitet von Roberto (FreePats)
- Quelle: http://freepats.zenvoid.org/Synthesizer/synth-lead.html
- Repository: https://github.com/freepats/synth-bass-lead (Commit 426f32da700c42a4071b5061ee3bb2fc92de0680)
- Lizenz: [CC0 1.0 Universal](https://creativecommons.org/publicdomain/zero/1.0/) (CC0-1.0), geprüft: CC0-1.0 (GitHub-Erkennung: CC0-1.0, Lizenzdatei: Lizenztext erkannt)
- Namensnennung (freiwillig): „FreePats Synth Bass & Lead“ von 快乐爱的小精灵 (Elf of Happy and Love), bearbeitet von Roberto (FreePats), http://freepats.zenvoid.org/Synthesizer/synth-lead.html, lizenziert unter CC0 (https://creativecommons.org/publicdomain/zero/1.0/). Verändert: auf wenige Stützpunkte reduziert, nach 44,1 kHz/16 Bit gewandelt, Stille am Anfang entfernt, gekürzt mit Ausblende, Pegel angeglichen, bei gehaltenen Tönen eine überblendete Schleife.
- Instrumente: `fp-synth-bass-lead` (10 Dateien, 1.9 MB)

## FreePats Synth Bass #1

- Titel: FreePats Synth Bass #1
- Urheber: Roberto (FreePats)
- Quelle: http://freepats.zenvoid.org/Synthesizer/synth-bass.html
- Repository: https://github.com/freepats/synth-bass-1 (Commit 17095d4d23e960b0566489dc506cc858e3b50e0b)
- Lizenz: [CC0 1.0 Universal](https://creativecommons.org/publicdomain/zero/1.0/) (CC0-1.0), geprüft: CC0-1.0 (GitHub-Erkennung: CC0-1.0, Lizenzdatei: Lizenztext erkannt)
- Namensnennung (freiwillig): „FreePats Synth Bass #1“ von Roberto (FreePats), http://freepats.zenvoid.org/Synthesizer/synth-bass.html, lizenziert unter CC0 (https://creativecommons.org/publicdomain/zero/1.0/). Verändert: auf wenige Stützpunkte reduziert, nach 44,1 kHz/16 Bit gewandelt, Stille am Anfang entfernt, gekürzt mit Ausblende, Pegel angeglichen, bei gehaltenen Tönen eine überblendete Schleife.
- Instrumente: `fp-synth-bass-1` (15 Dateien, 2.4 MB)

## FreePats Synth Bass #2

- Titel: FreePats Synth Bass #2
- Urheber: Roberto (FreePats)
- Quelle: http://freepats.zenvoid.org/Synthesizer/synth-bass.html
- Repository: https://github.com/freepats/synth-bass-2 (Commit 66e5cee74977d2b7804ce9820c1667e7aaf3737f)
- Lizenz: [CC0 1.0 Universal](https://creativecommons.org/publicdomain/zero/1.0/) (CC0-1.0), geprüft: CC0-1.0 (GitHub-Erkennung: CC0-1.0, Lizenzdatei: Lizenztext erkannt)
- Namensnennung (freiwillig): „FreePats Synth Bass #2“ von Roberto (FreePats), http://freepats.zenvoid.org/Synthesizer/synth-bass.html, lizenziert unter CC0 (https://creativecommons.org/publicdomain/zero/1.0/). Verändert: auf wenige Stützpunkte reduziert, nach 44,1 kHz/16 Bit gewandelt, Stille am Anfang entfernt, gekürzt mit Ausblende, Pegel angeglichen, bei gehaltenen Tönen eine überblendete Schleife.
- Instrumente: `fp-synth-bass-2` (9 Dateien, 1.3 MB)

## FreePats Synth Brass #1

- Titel: FreePats Synth Brass #1
- Urheber: Roberto (FreePats)
- Quelle: http://freepats.zenvoid.org/Synthesizer/synth-brass.html
- Repository: https://github.com/freepats/synth-brass-1 (Commit a2d2111daae3e45761c5cabd480f4c60258bd645)
- Lizenz: [CC0 1.0 Universal](https://creativecommons.org/publicdomain/zero/1.0/) (CC0-1.0), geprüft: CC0-1.0 (GitHub-Erkennung: CC0-1.0, Lizenzdatei: Lizenztext erkannt)
- Namensnennung (freiwillig): „FreePats Synth Brass #1“ von Roberto (FreePats), http://freepats.zenvoid.org/Synthesizer/synth-brass.html, lizenziert unter CC0 (https://creativecommons.org/publicdomain/zero/1.0/). Verändert: auf wenige Stützpunkte reduziert, nach 44,1 kHz/16 Bit gewandelt, Stille am Anfang entfernt, gekürzt mit Ausblende, Pegel angeglichen, bei gehaltenen Tönen eine überblendete Schleife.
- Instrumente: `fp-synth-brass` (12 Dateien, 2.8 MB)

## FreePats Synth Goblins

- Titel: FreePats Synth Goblins
- Urheber: 快乐爱的小精灵 (Elf of Happy and Love), bearbeitet von Roberto (FreePats)
- Quelle: http://freepats.zenvoid.org/Synthesizer/synth-effects.html
- Repository: https://github.com/freepats/synth-goblins (Commit f6034596936ddb8f94832106a6d13c19d7ac07ea)
- Lizenz: [CC0 1.0 Universal](https://creativecommons.org/publicdomain/zero/1.0/) (CC0-1.0), geprüft: CC0-1.0 (GitHub-Erkennung: CC0-1.0, Lizenzdatei: Lizenztext erkannt)
- Namensnennung (freiwillig): „FreePats Synth Goblins“ von 快乐爱的小精灵 (Elf of Happy and Love), bearbeitet von Roberto (FreePats), http://freepats.zenvoid.org/Synthesizer/synth-effects.html, lizenziert unter CC0 (https://creativecommons.org/publicdomain/zero/1.0/). Verändert: auf wenige Stützpunkte reduziert, nach 44,1 kHz/16 Bit gewandelt, Stille am Anfang entfernt, gekürzt mit Ausblende, Pegel angeglichen, bei gehaltenen Tönen eine überblendete Schleife.
- Instrumente: `fp-goblins` (9 Dateien, 2.0 MB)

## FreePats Synth Lead Calliope

- Titel: FreePats Synth Lead Calliope
- Urheber: Roberto (FreePats)
- Quelle: http://freepats.zenvoid.org/Synthesizer/synth-lead.html
- Repository: https://github.com/freepats/synth-calliope (Commit b2a14048eeb82c8e6745a94221f1d559e22e2700)
- Lizenz: [CC0 1.0 Universal](https://creativecommons.org/publicdomain/zero/1.0/) (CC0-1.0), geprüft: CC0-1.0 (GitHub-Erkennung: CC0-1.0, Lizenzdatei: Lizenztext erkannt)
- Namensnennung (freiwillig): „FreePats Synth Lead Calliope“ von Roberto (FreePats), http://freepats.zenvoid.org/Synthesizer/synth-lead.html, lizenziert unter CC0 (https://creativecommons.org/publicdomain/zero/1.0/). Verändert: auf wenige Stützpunkte reduziert, nach 44,1 kHz/16 Bit gewandelt, Stille am Anfang entfernt, gekürzt mit Ausblende, Pegel angeglichen, bei gehaltenen Tönen eine überblendete Schleife.
- Instrumente: `fp-calliope` (8 Dateien, 1.1 MB)

## FreePats Synth Lead Square

- Titel: FreePats Synth Lead Square
- Urheber: Roberto (FreePats)
- Quelle: http://freepats.zenvoid.org/Synthesizer/synth-lead.html
- Repository: https://github.com/freepats/synth-square (Commit 6d204b085af42f023770a3add2eeea9f9dbc5f14)
- Lizenz: [CC0 1.0 Universal](https://creativecommons.org/publicdomain/zero/1.0/) (CC0-1.0), geprüft: CC0-1.0 (GitHub-Erkennung: CC0-1.0, Lizenzdatei: Lizenztext erkannt)
- Namensnennung (freiwillig): „FreePats Synth Lead Square“ von Roberto (FreePats), http://freepats.zenvoid.org/Synthesizer/synth-lead.html, lizenziert unter CC0 (https://creativecommons.org/publicdomain/zero/1.0/). Verändert: auf wenige Stützpunkte reduziert, nach 44,1 kHz/16 Bit gewandelt, Stille am Anfang entfernt, gekürzt mit Ausblende, Pegel angeglichen, bei gehaltenen Tönen eine überblendete Schleife.
- Instrumente: `fp-synth-square` (10 Dateien, 2.1 MB)

## FreePats Synth Pad Bowed

- Titel: FreePats Synth Pad Bowed
- Urheber: Strix SoundFont Team, angepasst von Roberto (FreePats)
- Quelle: http://freepats.zenvoid.org/Synthesizer/synth-pad.html
- Repository: https://github.com/freepats/synth-pad-bowed (Commit 1646e448ff4cfa966496af3e07a68d7778c85d58)
- Lizenz: [CC0 1.0 Universal](https://creativecommons.org/publicdomain/zero/1.0/) (CC0-1.0), geprüft: CC0-1.0 (GitHub-Erkennung: CC0-1.0, Lizenzdatei: Lizenztext erkannt)
- Namensnennung (freiwillig): „FreePats Synth Pad Bowed“ von Strix SoundFont Team, angepasst von Roberto (FreePats), http://freepats.zenvoid.org/Synthesizer/synth-pad.html, lizenziert unter CC0 (https://creativecommons.org/publicdomain/zero/1.0/). Verändert: auf wenige Stützpunkte reduziert, nach 44,1 kHz/16 Bit gewandelt, Stille am Anfang entfernt, gekürzt mit Ausblende, Pegel angeglichen, bei gehaltenen Tönen eine überblendete Schleife.
- Instrumente: `fp-pad-bowed` (8 Dateien, 1.6 MB)

## FreePats Synth Pad Choir

- Titel: FreePats Synth Pad Choir
- Urheber: 快乐爱的小精灵 (Elf of Happy and Love), bearbeitet von Roberto (FreePats)
- Quelle: http://freepats.zenvoid.org/Synthesizer/synth-pad.html
- Repository: https://github.com/freepats/synth-pad-choir (Commit b801f7fc3eee44f575cd480750aea4f6a16a07a9)
- Lizenz: [CC0 1.0 Universal](https://creativecommons.org/publicdomain/zero/1.0/) (CC0-1.0), geprüft: CC0-1.0 (GitHub-Erkennung: CC0-1.0, Lizenzdatei: Lizenztext erkannt)
- Namensnennung (freiwillig): „FreePats Synth Pad Choir“ von 快乐爱的小精灵 (Elf of Happy and Love), bearbeitet von Roberto (FreePats), http://freepats.zenvoid.org/Synthesizer/synth-pad.html, lizenziert unter CC0 (https://creativecommons.org/publicdomain/zero/1.0/). Verändert: auf wenige Stützpunkte reduziert, nach 44,1 kHz/16 Bit gewandelt, Stille am Anfang entfernt, gekürzt mit Ausblende, Pegel angeglichen, bei gehaltenen Tönen eine überblendete Schleife.
- Instrumente: `fp-pad-choir` (12 Dateien, 2.6 MB)

## FreePats Synth Sci-Fi

- Titel: FreePats Synth Sci-Fi
- Urheber: 快乐爱的小精灵 (Elf of Happy and Love), bearbeitet von Roberto (FreePats)
- Quelle: http://freepats.zenvoid.org/Synthesizer/synth-effects.html
- Repository: https://github.com/freepats/synth-scifi (Commit b630598bd2832bcf69a8d8ff7cc61f90f2b51421)
- Lizenz: [CC0 1.0 Universal](https://creativecommons.org/publicdomain/zero/1.0/) (CC0-1.0), geprüft: CC0-1.0 (GitHub-Erkennung: CC0-1.0, Lizenzdatei: Lizenztext erkannt)
- Namensnennung (freiwillig): „FreePats Synth Sci-Fi“ von 快乐爱的小精灵 (Elf of Happy and Love), bearbeitet von Roberto (FreePats), http://freepats.zenvoid.org/Synthesizer/synth-effects.html, lizenziert unter CC0 (https://creativecommons.org/publicdomain/zero/1.0/). Verändert: auf wenige Stützpunkte reduziert, nach 44,1 kHz/16 Bit gewandelt, Stille am Anfang entfernt, gekürzt mit Ausblende, Pegel angeglichen, bei gehaltenen Tönen eine überblendete Schleife.
- Instrumente: `fp-scifi` (11 Dateien, 2.5 MB)

## FreePats Synth Soundtrack

- Titel: FreePats Synth Soundtrack
- Urheber: 快乐爱的小精灵 (Elf of Happy and Love), bearbeitet von Roberto (FreePats)
- Quelle: http://freepats.zenvoid.org/Synthesizer/synth-effects.html
- Repository: https://github.com/freepats/synth-soundtrack (Commit ecfc6372bf5ece4183b81ced3380758d60bcb4d9)
- Lizenz: [CC0 1.0 Universal](https://creativecommons.org/publicdomain/zero/1.0/) (CC0-1.0), geprüft: CC0-1.0 (GitHub-Erkennung: CC0-1.0, Lizenzdatei: Lizenztext erkannt)
- Namensnennung (freiwillig): „FreePats Synth Soundtrack“ von 快乐爱的小精灵 (Elf of Happy and Love), bearbeitet von Roberto (FreePats), http://freepats.zenvoid.org/Synthesizer/synth-effects.html, lizenziert unter CC0 (https://creativecommons.org/publicdomain/zero/1.0/). Verändert: auf wenige Stützpunkte reduziert, nach 44,1 kHz/16 Bit gewandelt, Stille am Anfang entfernt, gekürzt mit Ausblende, Pegel angeglichen, bei gehaltenen Tönen eine überblendete Schleife.
- Instrumente: `fp-soundtrack` (8 Dateien, 2.1 MB)

## FreePats Synth Strings #1

- Titel: FreePats Synth Strings #1
- Urheber: FreePats
- Quelle: http://freepats.zenvoid.org/Synthesizer/synth-strings.html
- Repository: https://github.com/freepats/synth-strings-1 (Commit c0ecbfd69cc242703c6342fcb3a7ffe8cd493ec7)
- Lizenz: [CC0 1.0 Universal](https://creativecommons.org/publicdomain/zero/1.0/) (CC0-1.0), geprüft: CC0-1.0 (GitHub-Erkennung: CC0-1.0, Lizenzdatei: Lizenztext erkannt)
- Namensnennung (freiwillig): „FreePats Synth Strings #1“ von FreePats, http://freepats.zenvoid.org/Synthesizer/synth-strings.html, lizenziert unter CC0 (https://creativecommons.org/publicdomain/zero/1.0/). Verändert: auf wenige Stützpunkte reduziert, nach 44,1 kHz/16 Bit gewandelt, Stille am Anfang entfernt, gekürzt mit Ausblende, Pegel angeglichen, bei gehaltenen Tönen eine überblendete Schleife.
- Instrumente: `fp-synth-strings-1` (12 Dateien, 2.0 MB)

## FreePats Synth Strings #2

- Titel: FreePats Synth Strings #2
- Urheber: FreePats
- Quelle: http://freepats.zenvoid.org/Synthesizer/synth-strings.html
- Repository: https://github.com/freepats/synth-strings-2 (Commit 1f4f3ba29bcbbb182fa9843f3e3acb463155e9aa)
- Lizenz: [CC0 1.0 Universal](https://creativecommons.org/publicdomain/zero/1.0/) (CC0-1.0), geprüft: CC0-1.0 (GitHub-Erkennung: CC0-1.0, Lizenzdatei: Lizenztext erkannt)
- Namensnennung (freiwillig): „FreePats Synth Strings #2“ von FreePats, http://freepats.zenvoid.org/Synthesizer/synth-strings.html, lizenziert unter CC0 (https://creativecommons.org/publicdomain/zero/1.0/). Verändert: auf wenige Stützpunkte reduziert, nach 44,1 kHz/16 Bit gewandelt, Stille am Anfang entfernt, gekürzt mit Ausblende, Pegel angeglichen, bei gehaltenen Tönen eine überblendete Schleife.
- Instrumente: `fp-synth-strings-2` (9 Dateien, 2.2 MB)

## FreePats Synthesizer Percussion

- Titel: FreePats Synthesizer Percussion
- Urheber: Roberto (FreePats)
- Quelle: http://freepats.zenvoid.org/Percussion/electric-percussion.html
- Repository: https://github.com/freepats/synthesizer-percussion (Commit 39bbabce8e0e10aa259d5d94fca329f668733185)
- Lizenz: [CC0 1.0 Universal](https://creativecommons.org/publicdomain/zero/1.0/) (CC0-1.0), geprüft: CC0-1.0 (GitHub-Erkennung: CC0-1.0, Lizenzdatei: Lizenztext erkannt)
- Namensnennung (freiwillig): „FreePats Synthesizer Percussion“ von Roberto (FreePats), http://freepats.zenvoid.org/Percussion/electric-percussion.html, lizenziert unter CC0 (https://creativecommons.org/publicdomain/zero/1.0/). Verändert: auf wenige Stützpunkte reduziert, nach 44,1 kHz/16 Bit gewandelt, Stille am Anfang entfernt, gekürzt mit Ausblende, Pegel angeglichen, bei gehaltenen Tönen eine überblendete Schleife.
- Instrumente: `fp-synth-percussion` (18 Dateien, 1.2 MB)

## FreePats Ukulele

- Titel: FreePats Ukulele
- Urheber: Mateusz Dąbrowski
- Quelle: http://freepats.zenvoid.org/
- Repository: https://github.com/freepats/ukulele1 (Commit 86d345f6f7b79a106ace98eca0da19b087786dba)
- Lizenz: [CC0 1.0 Universal](https://creativecommons.org/publicdomain/zero/1.0/) (CC0-1.0), geprüft: CC0-1.0 (GitHub-Erkennung: CC0-1.0, Lizenzdatei: Lizenztext erkannt)
- Namensnennung (freiwillig): „FreePats Ukulele“ von Mateusz Dąbrowski, http://freepats.zenvoid.org/, lizenziert unter CC0 (https://creativecommons.org/publicdomain/zero/1.0/). Verändert: auf wenige Stützpunkte reduziert, nach 44,1 kHz/16 Bit gewandelt, Stille am Anfang entfernt, gekürzt mit Ausblende, Pegel angeglichen, bei gehaltenen Tönen eine überblendete Schleife.
- Instrumente: `fp-ukulele` (7 Dateien, 1.0 MB)

## FreePats Upright Piano KW

- Titel: FreePats Upright Piano KW
- Urheber: Roberto und Gonzalo (FreePats)
- Quelle: https://freepats.zenvoid.org/Piano/acoustic-grand-piano.html
- Repository: https://github.com/freepats/upright-piano-KW (Commit 570f6c60ed2eff67accad3b85d5b452e57a3ad28)
- Lizenz: [CC0 1.0 Universal](https://creativecommons.org/publicdomain/zero/1.0/) (CC0-1.0), geprüft: CC0-1.0 (GitHub-Erkennung: CC0-1.0, Lizenzdatei: Lizenztext erkannt)
- Namensnennung (freiwillig): „FreePats Upright Piano KW“ von Roberto und Gonzalo (FreePats), https://freepats.zenvoid.org/Piano/acoustic-grand-piano.html, lizenziert unter CC0 (https://creativecommons.org/publicdomain/zero/1.0/). Verändert: auf wenige Stützpunkte reduziert, nach 44,1 kHz/16 Bit gewandelt, Stille am Anfang entfernt, gekürzt mit Ausblende, Pegel angeglichen, bei gehaltenen Tönen eine überblendete Schleife.
- Instrumente: `upright-piano-kw` (58 Dateien, 14.3 MB)

## FreePats World Percussion

- Titel: FreePats World Percussion
- Urheber: Xavimart, Gonzalo und Roberto (FreePats), Claves und Conga aus der VCSL von Versilian Studios
- Quelle: http://freepats.zenvoid.org/Percussion/world-and-rare-percussion.html
- Repository: https://github.com/freepats/world-percussion (Commit e54eb2912a0d6d4444ab205d52f778e27da0fc96)
- Lizenz: [CC0 1.0 Universal](https://creativecommons.org/publicdomain/zero/1.0/) (CC0-1.0), geprüft: CC0-1.0 (GitHub-Erkennung: CC0-1.0, Lizenzdatei: Lizenztext erkannt)
- Namensnennung (freiwillig): „FreePats World Percussion“ von Xavimart, Gonzalo und Roberto (FreePats), Claves und Conga aus der VCSL von Versilian Studios, http://freepats.zenvoid.org/Percussion/world-and-rare-percussion.html, lizenziert unter CC0 (https://creativecommons.org/publicdomain/zero/1.0/). Verändert: auf wenige Stützpunkte reduziert, nach 44,1 kHz/16 Bit gewandelt, Stille am Anfang entfernt, gekürzt mit Ausblende, Pegel angeglichen, bei gehaltenen Tönen eine überblendete Schleife.
- Instrumente: `fp-world-percussion` (62 Dateien, 2.2 MB)

## Freesound CC0-Auswahl (Stimmen, Crowd, Foley, Vinyl)

- Titel: Freesound CC0-Auswahl (Stimmen, Crowd, Foley, Vinyl)
- Urheber: Freesound-Nutzer Artmasterrich, leonschi13, ecfike, DrFortyseven, Reitanna, Rocotilos, e.noodle, WelvynZPorterSamples, khenshom, Jace, letztergeist, ShangusBurger (GameSoundCon 2024 Walla, Leitung Shane Vincent), jacksonacademyashmore, guitarguy1985, LilMati, AlaskaRobotics, Lunardrive, Lightnessko, Ayavaron, razrox, KenRT, 110110010, twohoursago, TheMikirog, hullum, Zott820, SoundCollectah, veezay, hello_flowers
- Quelle: https://freesound.org/
- Einzeldownloads: 40 Einzeldateien von cdn.freesound.org, jede Datei per SHA-256 geprüft (Adressen und Prüfsummen in ui/libraries)
- Lizenz: [CC0 1.0 Universal](https://creativecommons.org/publicdomain/zero/1.0/) (CC0-1.0), geprüft: CC0-1.0 (GitHub-Erkennung: keine, Lizenzdatei: Lizenztext erkannt), Lizenz auf 40 von 40 Quellseiten einzeln geprüft
- Namensnennung (freiwillig): „Freesound CC0-Auswahl (Stimmen, Crowd, Foley, Vinyl)“ von Freesound-Nutzer Artmasterrich, leonschi13, ecfike, DrFortyseven, Reitanna, Rocotilos, e.noodle, WelvynZPorterSamples, khenshom, Jace, letztergeist, ShangusBurger (GameSoundCon 2024 Walla, Leitung Shane Vincent), jacksonacademyashmore, guitarguy1985, LilMati, AlaskaRobotics, Lunardrive, Lightnessko, Ayavaron, razrox, KenRT, 110110010, twohoursago, TheMikirog, hullum, Zott820, SoundCollectah, veezay, hello_flowers, https://freesound.org/, lizenziert unter CC0 (https://creativecommons.org/publicdomain/zero/1.0/). Verändert: auf wenige Stützpunkte reduziert, nach 44,1 kHz/16 Bit gewandelt, Stille am Anfang entfernt, gekürzt mit Ausblende, Pegel angeglichen, bei gehaltenen Tönen eine überblendete Schleife.
- Hinweis: Einzelne Aufnahmen von Freesound, jede laut ihrer Seite unter CC0 (beim Bauen erneut geprüft). Verwendet sind die öffentlichen HQ-Vorschauen (MP3). Die Seite jeder Aufnahme steht in ui/libraries/pop.mjs und in docs/<id>.md. Die gesungenen Vokale und die Crowd-Rufe stammen aus den Walla-Aufnahmen der GameSoundCon 2024 (Regie und Aufnahme Shane Vincent, rund 40 Sprecherinnen und Sprecher).
- Instrumente: `crowd-choir-ah` (2 Dateien, 0.9 MB), `crowd-choir-oh` (2 Dateien, 0.9 MB), `vocal-chops` (9 Dateien, 0.8 MB), `crowd-shouts` (10 Dateien, 2.3 MB), `foley-kit` (15 Dateien, 1.5 MB), `vinyl-crackle` (2 Dateien, 1.4 MB)

## Ganjo

- Titel: Ganjo
- Urheber: itsclipping
- Quelle: https://github.com/sfzinstruments/ganjo
- Repository: https://github.com/sfzinstruments/ganjo (Commit ccff5cd5cd3b513873a48994c07724d9d3c39e1c)
- Lizenz: [CC0 1.0 Universal](https://creativecommons.org/publicdomain/zero/1.0/) (CC0-1.0), geprüft: CC0-1.0 (GitHub-Erkennung: CC0-1.0, Lizenzdatei: Lizenztext erkannt)
- Namensnennung (freiwillig): „Ganjo“ von itsclipping, https://github.com/sfzinstruments/ganjo, lizenziert unter CC0 (https://creativecommons.org/publicdomain/zero/1.0/). Verändert: auf wenige Stützpunkte reduziert, nach 44,1 kHz/16 Bit gewandelt, Stille am Anfang entfernt, gekürzt mit Ausblende, Pegel angeglichen, bei gehaltenen Tönen eine überblendete Schleife.
- Instrumente: `ganjo` (10 Dateien, 0.8 MB)

## Hungarian Zither

- Titel: Hungarian Zither
- Urheber: sfzinstruments (eingestellt von D. Smolken)
- Quelle: https://github.com/sfzinstruments/hungarian_zither
- Repository: https://github.com/sfzinstruments/hungarian_zither (Commit 973d9445ba890661a4f4cd8e417d36134fb5f337)
- Lizenz: [CC0 1.0 Universal](https://creativecommons.org/publicdomain/zero/1.0/) (CC0-1.0), geprüft: CC0-1.0 (GitHub-Erkennung: CC0-1.0, Lizenzdatei: Lizenztext erkannt)
- Namensnennung (freiwillig): „Hungarian Zither“ von sfzinstruments (eingestellt von D. Smolken), https://github.com/sfzinstruments/hungarian_zither, lizenziert unter CC0 (https://creativecommons.org/publicdomain/zero/1.0/). Verändert: auf wenige Stützpunkte reduziert, nach 44,1 kHz/16 Bit gewandelt, Stille am Anfang entfernt, gekürzt mit Ausblende, Pegel angeglichen, bei gehaltenen Tönen eine überblendete Schleife.
- Instrumente: `hungarian-zither` (10 Dateien, 1.7 MB)

## Karoryfer Bear Sax

- Titel: Karoryfer Bear Sax
- Urheber: Karoryfer Lecolds
- Copyright: Copyright 2017 Karoryfer Lecolds.
- Quelle: https://github.com/sfzinstruments/karoryfer.bear-sax
- Repository: https://github.com/sfzinstruments/karoryfer.bear-sax (Commit 7abb3c652525a15dfac80e1b5dfbba9964ee568f)
- Lizenz: [CC0 1.0 Universal](https://creativecommons.org/publicdomain/zero/1.0/) (CC0-1.0), geprüft: CC0-1.0 (GitHub-Erkennung: CC0-1.0, Lizenzdatei: Lizenztext erkannt)
- Namensnennung (freiwillig): „Karoryfer Bear Sax“ von Karoryfer Lecolds, Copyright 2017 Karoryfer Lecolds, https://github.com/sfzinstruments/karoryfer.bear-sax, lizenziert unter CC0 (https://creativecommons.org/publicdomain/zero/1.0/). Verändert: auf wenige Stützpunkte reduziert, nach 44,1 kHz/16 Bit gewandelt, Stille am Anfang entfernt, gekürzt mit Ausblende, Pegel angeglichen, bei gehaltenen Tönen eine überblendete Schleife.
- Instrumente: `bear-sax` (22 Dateien, 2.9 MB)

## Karoryfer Big Rusty Drums

- Titel: Karoryfer Big Rusty Drums
- Urheber: Karoryfer Samples
- Quelle: https://github.com/sfzinstruments/karoryfer.big-rusty-drums
- Repository: https://github.com/sfzinstruments/karoryfer.big-rusty-drums (Commit f07ce00df34a46b6b08375be56fe116cf15782bc)
- Lizenz: [CC0 1.0 Universal](https://creativecommons.org/publicdomain/zero/1.0/) (CC0-1.0), geprüft: CC0-1.0 (GitHub-Erkennung: CC0-1.0, Lizenzdatei: Lizenztext erkannt)
- Namensnennung (freiwillig): „Karoryfer Big Rusty Drums“ von Karoryfer Samples, https://github.com/sfzinstruments/karoryfer.big-rusty-drums, lizenziert unter CC0 (https://creativecommons.org/publicdomain/zero/1.0/). Verändert: auf wenige Stützpunkte reduziert, nach 44,1 kHz/16 Bit gewandelt, Stille am Anfang entfernt, gekürzt mit Ausblende, Pegel angeglichen, bei gehaltenen Tönen eine überblendete Schleife.
- Instrumente: `big-rusty-drums` (32 Dateien, 4.6 MB)

## Karoryfer Black And Blue Basses

- Titel: Karoryfer Black And Blue Basses
- Urheber: Karoryfer Samples
- Quelle: https://github.com/sfzinstruments/karoryfer.black-and-blue-basses
- Repository: https://github.com/sfzinstruments/karoryfer.black-and-blue-basses (Commit 6e7d674cdb41be7a54dbccb15472401ad01099b9)
- Lizenz: [CC0 1.0 Universal](https://creativecommons.org/publicdomain/zero/1.0/) (CC0-1.0), geprüft: CC0-1.0 (GitHub-Erkennung: CC0-1.0, Lizenzdatei: Lizenztext erkannt)
- Namensnennung (freiwillig): „Karoryfer Black And Blue Basses“ von Karoryfer Samples, https://github.com/sfzinstruments/karoryfer.black-and-blue-basses, lizenziert unter CC0 (https://creativecommons.org/publicdomain/zero/1.0/). Verändert: auf wenige Stützpunkte reduziert, nach 44,1 kHz/16 Bit gewandelt, Stille am Anfang entfernt, gekürzt mit Ausblende, Pegel angeglichen, bei gehaltenen Tönen eine überblendete Schleife.
- Instrumente: `babyblue-bass` (28 Dateien, 2.6 MB)

## Karoryfer Black And Green Guitars

- Titel: Karoryfer Black And Green Guitars
- Urheber: Karoryfer Lecolds (Brian Wood)
- Copyright: Copyright 2022 Karoryfer Lecolds.
- Quelle: https://shop.karoryfer.com/pages/free-samples
- Repository: https://github.com/sfzinstruments/karoryfer.black-and-green-guitars (Commit b3b3249d37dc977a1a297bd2dc053e6d9b6b805c)
- Lizenz: [CC0 1.0 Universal](https://creativecommons.org/publicdomain/zero/1.0/) (CC0-1.0), geprüft: CC0-1.0 (GitHub-Erkennung: CC0-1.0, Lizenzdatei: Lizenztext erkannt)
- Namensnennung (freiwillig): „Karoryfer Black And Green Guitars“ von Karoryfer Lecolds (Brian Wood), Copyright 2022 Karoryfer Lecolds, https://shop.karoryfer.com/pages/free-samples, lizenziert unter CC0 (https://creativecommons.org/publicdomain/zero/1.0/). Verändert: auf wenige Stützpunkte reduziert, nach 44,1 kHz/16 Bit gewandelt, Stille am Anfang entfernt, gekürzt mit Ausblende, Pegel angeglichen, bei gehaltenen Tönen eine überblendete Schleife.
- Instrumente: `green-guitar` (32 Dateien, 7.1 MB)

## Karoryfer Caveman Cosmonaut

- Titel: Karoryfer Caveman Cosmonaut
- Urheber: Karoryfer Lecolds
- Copyright: Copyright 2019 Karoryfer Lecolds.
- Quelle: https://github.com/sfzinstruments/karoryfer.caveman-cosmonaut
- Repository: https://github.com/sfzinstruments/karoryfer.caveman-cosmonaut (Commit 9de9bcfcbc6d2b20bea5c1116cd07a310febc339)
- Lizenz: [CC0 1.0 Universal](https://creativecommons.org/publicdomain/zero/1.0/) (CC0-1.0), geprüft: CC0-1.0 (GitHub-Erkennung: CC0-1.0, Lizenzdatei: Lizenztext erkannt)
- Namensnennung (freiwillig): „Karoryfer Caveman Cosmonaut“ von Karoryfer Lecolds, Copyright 2019 Karoryfer Lecolds, https://github.com/sfzinstruments/karoryfer.caveman-cosmonaut, lizenziert unter CC0 (https://creativecommons.org/publicdomain/zero/1.0/). Verändert: auf wenige Stützpunkte reduziert, nach 44,1 kHz/16 Bit gewandelt, Stille am Anfang entfernt, gekürzt mit Ausblende, Pegel angeglichen, bei gehaltenen Tönen eine überblendete Schleife.
- Instrumente: `caveman-organ` (11 Dateien, 2.0 MB)

## Karoryfer Emilyguitar

- Titel: Karoryfer Emilyguitar
- Urheber: Karoryfer Lecolds (D. Smolken)
- Copyright: Copyright 2014 Karoryfer Lecolds.
- Quelle: https://github.com/sfzinstruments/karoryfer.emilyguitar
- Repository: https://github.com/sfzinstruments/karoryfer.emilyguitar (Commit b4920dc662fd9cad6dcaccdeecffdd91c8725d8c)
- Lizenz: [CC0 1.0 Universal](https://creativecommons.org/publicdomain/zero/1.0/) (CC0-1.0), geprüft: CC0-1.0 (GitHub-Erkennung: CC0-1.0, Lizenzdatei: Lizenztext erkannt)
- Namensnennung (freiwillig): „Karoryfer Emilyguitar“ von Karoryfer Lecolds (D. Smolken), Copyright 2014 Karoryfer Lecolds, https://github.com/sfzinstruments/karoryfer.emilyguitar, lizenziert unter CC0 (https://creativecommons.org/publicdomain/zero/1.0/). Verändert: auf wenige Stützpunkte reduziert, nach 44,1 kHz/16 Bit gewandelt, Stille am Anfang entfernt, gekürzt mit Ausblende, Pegel angeglichen, bei gehaltenen Tönen eine überblendete Schleife.
- Instrumente: `emily-guitar` (30 Dateien, 3.0 MB)

## Karoryfer Ergo

- Titel: Karoryfer Ergo
- Urheber: Karoryfer Lecolds (D. Smolken)
- Copyright: Copyright 2014 Karoryfer Lecolds.
- Quelle: https://github.com/sfzinstruments/karoryfer.ergo
- Repository: https://github.com/sfzinstruments/karoryfer.ergo (Commit c3232f03608e07e4e274c8ad9a1a4c32885f75c4)
- Lizenz: [CC0 1.0 Universal](https://creativecommons.org/publicdomain/zero/1.0/) (CC0-1.0), geprüft: CC0-1.0 (GitHub-Erkennung: CC0-1.0, Lizenzdatei: Lizenztext erkannt)
- Namensnennung (freiwillig): „Karoryfer Ergo“ von Karoryfer Lecolds (D. Smolken), Copyright 2014 Karoryfer Lecolds, https://github.com/sfzinstruments/karoryfer.ergo, lizenziert unter CC0 (https://creativecommons.org/publicdomain/zero/1.0/). Verändert: auf wenige Stützpunkte reduziert, nach 44,1 kHz/16 Bit gewandelt, Stille am Anfang entfernt, gekürzt mit Ausblende, Pegel angeglichen, bei gehaltenen Tönen eine überblendete Schleife.
- Instrumente: `ergo-bass` (26 Dateien, 2.8 MB)

## Karoryfer Frankensnare

- Titel: Karoryfer Frankensnare
- Urheber: Karoryfer Samples
- Quelle: https://github.com/sfzinstruments/karoryfer.frankensnare
- Repository: https://github.com/sfzinstruments/karoryfer.frankensnare (Commit 9151c2d79fcbb73c65d63f78918d4ba7abc91a81)
- Lizenz: [CC0 1.0 Universal](https://creativecommons.org/publicdomain/zero/1.0/) (CC0-1.0), geprüft: CC0-1.0 (GitHub-Erkennung: CC0-1.0, Lizenzdatei: Lizenztext erkannt)
- Namensnennung (freiwillig): „Karoryfer Frankensnare“ von Karoryfer Samples, https://github.com/sfzinstruments/karoryfer.frankensnare, lizenziert unter CC0 (https://creativecommons.org/publicdomain/zero/1.0/). Verändert: auf wenige Stützpunkte reduziert, nach 44,1 kHz/16 Bit gewandelt, Stille am Anfang entfernt, gekürzt mit Ausblende, Pegel angeglichen, bei gehaltenen Tönen eine überblendete Schleife.
- Instrumente: `frankensnare` (40 Dateien, 4.2 MB)

## Karoryfer Growlybass

- Titel: Karoryfer Growlybass
- Urheber: Karoryfer Lecolds
- Copyright: Copyright 2014 Karoryfer Lecolds.
- Quelle: https://github.com/sfzinstruments/karoryfer.growlybass
- Repository: https://github.com/sfzinstruments/karoryfer.growlybass (Commit 4f483268fc66b5a6d5781d421c0d11b8d08d3fc6)
- Lizenz: [CC0 1.0 Universal](https://creativecommons.org/publicdomain/zero/1.0/) (CC0-1.0), geprüft: CC0-1.0 (GitHub-Erkennung: CC0-1.0, Lizenzdatei: Lizenztext erkannt)
- Namensnennung (freiwillig): „Karoryfer Growlybass“ von Karoryfer Lecolds, Copyright 2014 Karoryfer Lecolds, https://github.com/sfzinstruments/karoryfer.growlybass, lizenziert unter CC0 (https://creativecommons.org/publicdomain/zero/1.0/). Verändert: auf wenige Stützpunkte reduziert, nach 44,1 kHz/16 Bit gewandelt, Stille am Anfang entfernt, gekürzt mit Ausblende, Pegel angeglichen, bei gehaltenen Tönen eine überblendete Schleife.
- Instrumente: `growlybass` (24 Dateien, 2.5 MB)

## Karoryfer Meatbass

- Titel: Karoryfer Meatbass
- Urheber: Karoryfer Lecolds (Drogomir Smolken)
- Copyright: Copyright 2016 Karoryfer Lecolds.
- Quelle: https://shop.karoryfer.com/pages/free-samples
- Repository: https://github.com/sfzinstruments/karoryfer.meatbass (Commit ac9e859564bda286ab5ec672d00ff1aa2fef2895)
- Lizenz: [CC0 1.0 Universal](https://creativecommons.org/publicdomain/zero/1.0/) (CC0-1.0), geprüft: CC0-1.0 (GitHub-Erkennung: CC0-1.0, Lizenzdatei: Lizenztext erkannt)
- Namensnennung (freiwillig): „Karoryfer Meatbass“ von Karoryfer Lecolds (Drogomir Smolken), Copyright 2016 Karoryfer Lecolds, https://shop.karoryfer.com/pages/free-samples, lizenziert unter CC0 (https://creativecommons.org/publicdomain/zero/1.0/). Verändert: auf wenige Stützpunkte reduziert, nach 44,1 kHz/16 Bit gewandelt, Stille am Anfang entfernt, gekürzt mit Ausblende, Pegel angeglichen, bei gehaltenen Tönen eine überblendete Schleife.
- Instrumente: `meatbass` (28 Dateien, 5.9 MB)

## Karoryfer Shinyguitar

- Titel: Karoryfer Shinyguitar
- Urheber: Karoryfer Lecolds (D. Smolken)
- Copyright: Copyright 2015, 2018 Karoryfer Lecolds.
- Quelle: https://shop.karoryfer.com/pages/free-samples
- Repository: https://github.com/sfzinstruments/karoryfer.shinyguitar (Commit 57243cca85277dbcc120ce17c6178032f93c80f3)
- Lizenz: [CC0 1.0 Universal](https://creativecommons.org/publicdomain/zero/1.0/) (CC0-1.0), geprüft: CC0-1.0 (GitHub-Erkennung: CC0-1.0, Lizenzdatei: Lizenztext erkannt)
- Namensnennung (freiwillig): „Karoryfer Shinyguitar“ von Karoryfer Lecolds (D. Smolken), Copyright 2015, 2018 Karoryfer Lecolds, https://shop.karoryfer.com/pages/free-samples, lizenziert unter CC0 (https://creativecommons.org/publicdomain/zero/1.0/). Verändert: auf wenige Stützpunkte reduziert, nach 44,1 kHz/16 Bit gewandelt, Stille am Anfang entfernt, gekürzt mit Ausblende, Pegel angeglichen, bei gehaltenen Tönen eine überblendete Schleife.
- Instrumente: `shiny-guitar` (32 Dateien, 7.4 MB)

## Karoryfer Sneakybass

- Titel: Karoryfer Sneakybass
- Urheber: Karoryfer Lecolds (Drogomir Smolken)
- Quelle: https://github.com/sfzinstruments/karoryfer.sneakybass
- Repository: https://github.com/sfzinstruments/karoryfer.sneakybass (Commit cc1a67e5c913678b85eaad1a3b5cb180d3be3e2d)
- Lizenz: [CC0 1.0 Universal](https://creativecommons.org/publicdomain/zero/1.0/) (CC0-1.0), geprüft: CC0-1.0 (GitHub-Erkennung: CC0-1.0, Lizenzdatei: Lizenztext erkannt)
- Namensnennung (freiwillig): „Karoryfer Sneakybass“ von Karoryfer Lecolds (Drogomir Smolken), https://github.com/sfzinstruments/karoryfer.sneakybass, lizenziert unter CC0 (https://creativecommons.org/publicdomain/zero/1.0/). Verändert: auf wenige Stützpunkte reduziert, nach 44,1 kHz/16 Bit gewandelt, Stille am Anfang entfernt, gekürzt mit Ausblende, Pegel angeglichen, bei gehaltenen Tönen eine überblendete Schleife.
- Instrumente: `sneakybass` (13 Dateien, 1.7 MB)

## Karoryfer Squidpipes

- Titel: Karoryfer Squidpipes
- Urheber: Karoryfer Lecolds
- Copyright: Copyright 2019 Karoryfer Lecolds.
- Quelle: https://github.com/sfzinstruments/karoryfer.squidpipes
- Repository: https://github.com/sfzinstruments/karoryfer.squidpipes (Commit b258528c8f49d6389ec2b4ec04a8b10013169dd9)
- Lizenz: [CC0 1.0 Universal](https://creativecommons.org/publicdomain/zero/1.0/) (CC0-1.0), geprüft: CC0-1.0 (GitHub-Erkennung: CC0-1.0, Lizenzdatei: Lizenztext erkannt)
- Namensnennung (freiwillig): „Karoryfer Squidpipes“ von Karoryfer Lecolds, Copyright 2019 Karoryfer Lecolds, https://github.com/sfzinstruments/karoryfer.squidpipes, lizenziert unter CC0 (https://creativecommons.org/publicdomain/zero/1.0/). Verändert: auf wenige Stützpunkte reduziert, nach 44,1 kHz/16 Bit gewandelt, Stille am Anfang entfernt, gekürzt mit Ausblende, Pegel angeglichen, bei gehaltenen Tönen eine überblendete Schleife.
- Instrumente: `squidpipes` (11 Dateien, 2.1 MB)

## Karoryfer String Cyborgs

- Titel: Karoryfer String Cyborgs
- Urheber: Karoryfer Lecolds
- Copyright: Copyright 2016 Karoryfer Lecolds.
- Quelle: https://github.com/sfzinstruments/karoryfer.string-cyborgs
- Repository: https://github.com/sfzinstruments/karoryfer.string-cyborgs (Commit f2238b3e36ae64c6383356221dc89c9c476c7b11)
- Lizenz: [CC0 1.0 Universal](https://creativecommons.org/publicdomain/zero/1.0/) (CC0-1.0), geprüft: CC0-1.0 (GitHub-Erkennung: CC0-1.0, Lizenzdatei: Lizenztext erkannt)
- Namensnennung (freiwillig): „Karoryfer String Cyborgs“ von Karoryfer Lecolds, Copyright 2016 Karoryfer Lecolds, https://github.com/sfzinstruments/karoryfer.string-cyborgs, lizenziert unter CC0 (https://creativecommons.org/publicdomain/zero/1.0/). Verändert: auf wenige Stützpunkte reduziert, nach 44,1 kHz/16 Bit gewandelt, Stille am Anfang entfernt, gekürzt mit Ausblende, Pegel angeglichen, bei gehaltenen Tönen eine überblendete Schleife.
- Instrumente: `string-cyborg` (13 Dateien, 2.2 MB)

## Karoryfer Swagbass

- Titel: Karoryfer Swagbass
- Urheber: Karoryfer Lecolds (D. Smolken)
- Copyright: Copyright 2014 Karoryfer Lecolds.
- Quelle: https://github.com/sfzinstruments/karoryfer.swagbass
- Repository: https://github.com/sfzinstruments/karoryfer.swagbass (Commit 9d10fcae71af1975988ddecd5af1c95d372c7355)
- Lizenz: [CC0 1.0 Universal](https://creativecommons.org/publicdomain/zero/1.0/) (CC0-1.0), geprüft: CC0-1.0 (GitHub-Erkennung: CC0-1.0, Lizenzdatei: Lizenztext erkannt)
- Namensnennung (freiwillig): „Karoryfer Swagbass“ von Karoryfer Lecolds (D. Smolken), Copyright 2014 Karoryfer Lecolds, https://github.com/sfzinstruments/karoryfer.swagbass, lizenziert unter CC0 (https://creativecommons.org/publicdomain/zero/1.0/). Verändert: auf wenige Stützpunkte reduziert, nach 44,1 kHz/16 Bit gewandelt, Stille am Anfang entfernt, gekürzt mit Ausblende, Pegel angeglichen, bei gehaltenen Tönen eine überblendete Schleife.
- Instrumente: `swagbass` (32 Dateien, 3.3 MB)

## Karoryfer Swirly Drums

- Titel: Karoryfer Swirly Drums
- Urheber: Karoryfer Samples
- Quelle: https://github.com/sfzinstruments/karoryfer.swirly-drums
- Repository: https://github.com/sfzinstruments/karoryfer.swirly-drums (Commit c40dafe0011cb2e54c0c220ff0fa308a11fc60f5)
- Lizenz: [CC0 1.0 Universal](https://creativecommons.org/publicdomain/zero/1.0/) (CC0-1.0), geprüft: CC0-1.0 (GitHub-Erkennung: CC0-1.0, Lizenzdatei: Lizenztext erkannt)
- Namensnennung (freiwillig): „Karoryfer Swirly Drums“ von Karoryfer Samples, https://github.com/sfzinstruments/karoryfer.swirly-drums, lizenziert unter CC0 (https://creativecommons.org/publicdomain/zero/1.0/). Verändert: auf wenige Stützpunkte reduziert, nach 44,1 kHz/16 Bit gewandelt, Stille am Anfang entfernt, gekürzt mit Ausblende, Pegel angeglichen, bei gehaltenen Tönen eine überblendete Schleife.
- Instrumente: `swirly-drums` (30 Dateien, 4.8 MB)

## Karoryfer The Hat With The Phat

- Titel: Karoryfer The Hat With The Phat
- Urheber: Karoryfer Lecolds
- Copyright: Copyright 2020 Karoryfer Lecolds.
- Quelle: https://github.com/sfzinstruments/Karoryfer.TheHatWithThePhat
- Repository: https://github.com/sfzinstruments/Karoryfer.TheHatWithThePhat (Commit afa76f2c9c88e2e27d72a0c2216b1eae3c47b835)
- Lizenz: [CC0 1.0 Universal](https://creativecommons.org/publicdomain/zero/1.0/) (CC0-1.0), geprüft: CC0-1.0 (GitHub-Erkennung: CC0-1.0, Lizenzdatei: Lizenztext erkannt)
- Namensnennung (freiwillig): „Karoryfer The Hat With The Phat“ von Karoryfer Lecolds, Copyright 2020 Karoryfer Lecolds, https://github.com/sfzinstruments/Karoryfer.TheHatWithThePhat, lizenziert unter CC0 (https://creativecommons.org/publicdomain/zero/1.0/). Verändert: auf wenige Stützpunkte reduziert, nach 44,1 kHz/16 Bit gewandelt, Stille am Anfang entfernt, gekürzt mit Ausblende, Pegel angeglichen, bei gehaltenen Tönen eine überblendete Schleife.
- Instrumente: `phat-hat` (22 Dateien, 3.4 MB)

## Karoryfer Unruly Drums

- Titel: Karoryfer Unruly Drums
- Urheber: Karoryfer Samples
- Quelle: https://github.com/sfzinstruments/karoryfer.unruly-drums
- Repository: https://github.com/sfzinstruments/karoryfer.unruly-drums (Commit 9bf75c2a1392f190cd1c264645653629f0b3a097)
- Lizenz: [CC0 1.0 Universal](https://creativecommons.org/publicdomain/zero/1.0/) (CC0-1.0), geprüft: CC0-1.0 (GitHub-Erkennung: CC0-1.0, Lizenzdatei: Lizenztext erkannt)
- Namensnennung (freiwillig): „Karoryfer Unruly Drums“ von Karoryfer Samples, https://github.com/sfzinstruments/karoryfer.unruly-drums, lizenziert unter CC0 (https://creativecommons.org/publicdomain/zero/1.0/). Verändert: auf wenige Stützpunkte reduziert, nach 44,1 kHz/16 Bit gewandelt, Stille am Anfang entfernt, gekürzt mit Ausblende, Pegel angeglichen, bei gehaltenen Tönen eine überblendete Schleife.
- Instrumente: `unruly-drums` (32 Dateien, 4.7 MB)

## Karoryfer War Tuba

- Titel: Karoryfer War Tuba
- Urheber: Karoryfer Lecolds (Tuba: Jakub Lewicki, Aufnahme: Drogomir Smolken)
- Copyright: Copyright 2017 Karoryfer Lecolds.
- Quelle: https://github.com/sfzinstruments/karoryfer.war-tuba
- Repository: https://github.com/sfzinstruments/karoryfer.war-tuba (Commit 5b62dd6ef6b00281bb734769e44a63f5e013018a)
- Lizenz: [CC0 1.0 Universal](https://creativecommons.org/publicdomain/zero/1.0/) (CC0-1.0), geprüft: CC0-1.0 (GitHub-Erkennung: CC0-1.0, Lizenzdatei: Lizenztext erkannt)
- Namensnennung (freiwillig): „Karoryfer War Tuba“ von Karoryfer Lecolds (Tuba: Jakub Lewicki, Aufnahme: Drogomir Smolken), Copyright 2017 Karoryfer Lecolds, https://github.com/sfzinstruments/karoryfer.war-tuba, lizenziert unter CC0 (https://creativecommons.org/publicdomain/zero/1.0/). Verändert: auf wenige Stützpunkte reduziert, nach 44,1 kHz/16 Bit gewandelt, Stille am Anfang entfernt, gekürzt mit Ausblende, Pegel angeglichen, bei gehaltenen Tönen eine überblendete Schleife.
- Instrumente: `war-tuba` (9 Dateien, 1.6 MB)

## Karoryfer Weresax

- Titel: Karoryfer Weresax
- Urheber: Karoryfer Lecolds
- Copyright: Copyright 2015, 2018 Karoryfer Lecolds.
- Quelle: https://shop.karoryfer.com/pages/free-samples
- Repository: https://github.com/sfzinstruments/karoryfer.weresax (Commit a4d756b21d2a573aca0d840cce7e71ba5effd4c6)
- Lizenz: [CC0 1.0 Universal](https://creativecommons.org/publicdomain/zero/1.0/) (CC0-1.0), geprüft: CC0-1.0 (GitHub-Erkennung: CC0-1.0, Lizenzdatei: Lizenztext erkannt)
- Namensnennung (freiwillig): „Karoryfer Weresax“ von Karoryfer Lecolds, Copyright 2015, 2018 Karoryfer Lecolds, https://shop.karoryfer.com/pages/free-samples, lizenziert unter CC0 (https://creativecommons.org/publicdomain/zero/1.0/). Verändert: auf wenige Stützpunkte reduziert, nach 44,1 kHz/16 Bit gewandelt, Stille am Anfang entfernt, gekürzt mit Ausblende, Pegel angeglichen, bei gehaltenen Tönen eine überblendete Schleife.
- Instrumente: `weresax` (16 Dateien, 3.1 MB)

## Karoryfer x bigcat cello

- Titel: Karoryfer x bigcat cello
- Urheber: Karoryfer Lecolds und bigcat instruments (Cello: Kamila Borowiak)
- Copyright: Copyright 2016 Karoryfer Lecolds and bigcat instruments.
- Quelle: https://github.com/sfzinstruments/karoryfer-bigcat.cello
- Repository: https://github.com/sfzinstruments/karoryfer-bigcat.cello (Commit 6fd75fbfc1dbb3109bf26220ba1adea46188a18b)
- Lizenz: [CC0 1.0 Universal](https://creativecommons.org/publicdomain/zero/1.0/) (CC0-1.0), geprüft: CC0-1.0 (GitHub-Erkennung: CC0-1.0, Lizenzdatei: Lizenztext erkannt)
- Namensnennung (freiwillig): „Karoryfer x bigcat cello“ von Karoryfer Lecolds und bigcat instruments (Cello: Kamila Borowiak), Copyright 2016 Karoryfer Lecolds and bigcat instruments, https://github.com/sfzinstruments/karoryfer-bigcat.cello, lizenziert unter CC0 (https://creativecommons.org/publicdomain/zero/1.0/). Verändert: auf wenige Stützpunkte reduziert, nach 44,1 kHz/16 Bit gewandelt, Stille am Anfang entfernt, gekürzt mit Ausblende, Pegel angeglichen, bei gehaltenen Tönen eine überblendete Schleife.
- Instrumente: `bigcat-cello` (32 Dateien, 3.1 MB)

## Korg Volca Beats Sample Pack

- Titel: Korg Volca Beats Sample Pack
- Urheber: lukesnc
- Quelle: https://github.com/lukesnc/volca-beats
- Download: https://raw.githubusercontent.com/lukesnc/volca-beats/29b2f1599a07c17e8a6e3625524a0f6f0c31670c/KorgVolcaBeats.zip (SHA-256 52d1cf4e0419dfb9285e48c15546626bbeadb250a30b45e6d2c6b44edb00cb55), Lizenz aus https://github.com/lukesnc/volca-beats (Commit 29b2f1599a07c17e8a6e3625524a0f6f0c31670c)
- Lizenz: [CC0 1.0 Universal](https://creativecommons.org/publicdomain/zero/1.0/) (CC0-1.0), geprüft: CC0-1.0 (GitHub-Erkennung: CC0-1.0, Lizenzdatei: Lizenztext erkannt)
- Namensnennung (freiwillig): „Korg Volca Beats Sample Pack“ von lukesnc, https://github.com/lukesnc/volca-beats, lizenziert unter CC0 (https://creativecommons.org/publicdomain/zero/1.0/). Verändert: auf wenige Stützpunkte reduziert, nach 44,1 kHz/16 Bit gewandelt, Stille am Anfang entfernt, gekürzt mit Ausblende, Pegel angeglichen, bei gehaltenen Tönen eine überblendete Schleife.
- Hinweis: Korg und Volca sind Marken ihres Inhabers. Es besteht keine Verbindung zu ihm.
- Instrumente: `analog-beats` (11 Dateien, 0.6 MB)

## MckSamplePacks

- Titel: MckSamplePacks
- Urheber: MckAudio
- Quelle: https://github.com/MckAudio/MckSamplePacks
- Repository: https://github.com/MckAudio/MckSamplePacks (Commit 5db40e8fe26785c256845a5bb38921b2654a887f)
- Lizenz: [CC0 1.0 Universal](https://creativecommons.org/publicdomain/zero/1.0/) (CC0-1.0), geprüft: CC0-1.0 (GitHub-Erkennung: CC0-1.0, Lizenzdatei: Lizenztext erkannt)
- Namensnennung (freiwillig): „MckSamplePacks“ von MckAudio, https://github.com/MckAudio/MckSamplePacks, lizenziert unter CC0 (https://creativecommons.org/publicdomain/zero/1.0/). Verändert: auf wenige Stützpunkte reduziert, nach 44,1 kHz/16 Bit gewandelt, Stille am Anfang entfernt, gekürzt mit Ausblende, Pegel angeglichen, bei gehaltenen Tönen eine überblendete Schleife.
- Hinweis: Vom Autor an seinen eigenen Drumcomputern aufgenommen. Verwendet sind nur die Ordner TR8 und RD6, nicht DR5 und RX5. Die Marken der Geräte gehören ihren Inhabern, es besteht keine Verbindung zu ihnen.
- Instrumente: `kit-909` (13 Dateien, 0.7 MB), `kit-808` (15 Dateien, 0.9 MB), `kit-707` (12 Dateien, 0.5 MB), `kit-606` (8 Dateien, 0.4 MB), `kit-727` (13 Dateien, 0.5 MB), `kit-analog` (9 Dateien, 0.5 MB)

## octal-samples (house-core)

- Titel: octal-samples (house-core)
- Urheber: Octal (octalmusic)
- Quelle: https://github.com/octalmusic/octal-samples
- Repository: https://github.com/octalmusic/octal-samples (Commit 22d222ce36e290ba3792c776811aa9c69dcc8776)
- Lizenz: [CC0 1.0 Universal](https://creativecommons.org/publicdomain/zero/1.0/) (CC0-1.0), geprüft: CC0-1.0 (GitHub-Erkennung: CC0-1.0, Lizenzdatei: Lizenztext erkannt)
- Namensnennung (freiwillig): „octal-samples (house-core)“ von Octal (octalmusic), https://github.com/octalmusic/octal-samples, lizenziert unter CC0 (https://creativecommons.org/publicdomain/zero/1.0/). Verändert: auf wenige Stützpunkte reduziert, nach 44,1 kHz/16 Bit gewandelt, Stille am Anfang entfernt, gekürzt mit Ausblende, Pegel angeglichen, bei gehaltenen Tönen eine überblendete Schleife.
- Hinweis: Die Klänge sind laut LICENSES.md im Projekt per Code synthetisiert und keine Aufnahmen. Becken aus diesem Paket sind nicht verwendet.
- Instrumente: `kit-octal` (19 Dateien, 0.9 MB)

## OMI Sample Pack Vol. 1

- Titel: OMI Sample Pack Vol. 1
- Urheber: Yale Open Music Initiative (Workshop unter Leitung von Kaloyan Kolev)
- Quelle: https://github.com/Yale-OMI/sample-pack-vol-1
- Repository: https://github.com/Yale-OMI/sample-pack-vol-1 (Commit 9ad3da067dff97aa4bd8588a97ee0419b02c0acc)
- Lizenz: [CC0 1.0 Universal](https://creativecommons.org/publicdomain/zero/1.0/) (CC0-1.0), geprüft: CC0-1.0 (GitHub-Erkennung: CC0-1.0, Lizenzdatei: Lizenztext erkannt)
- Namensnennung (freiwillig): „OMI Sample Pack Vol. 1“ von Yale Open Music Initiative (Workshop unter Leitung von Kaloyan Kolev), https://github.com/Yale-OMI/sample-pack-vol-1, lizenziert unter CC0 (https://creativecommons.org/publicdomain/zero/1.0/). Verändert: auf wenige Stützpunkte reduziert, nach 44,1 kHz/16 Bit gewandelt, Stille am Anfang entfernt, gekürzt mit Ausblende, Pegel angeglichen, bei gehaltenen Tönen eine überblendete Schleife.
- Instrumente: `techno-fx` (8 Dateien, 2.8 MB)

## Osiris Piano

- Titel: Osiris Piano
- Urheber: Versilian Studios und Karoryfer Samples
- Quelle: https://github.com/sfzinstruments/Osiris_Piano
- Repository: https://github.com/sfzinstruments/Osiris_Piano (Commit 18c6afccb60cff458edbf7c394571783e074e1e9)
- Lizenz: [CC0 1.0 Universal](https://creativecommons.org/publicdomain/zero/1.0/) (CC0-1.0), geprüft: CC0-1.0 (GitHub-Erkennung: CC0-1.0, Lizenzdatei: Lizenztext erkannt)
- Namensnennung (freiwillig): „Osiris Piano“ von Versilian Studios und Karoryfer Samples, https://github.com/sfzinstruments/Osiris_Piano, lizenziert unter CC0 (https://creativecommons.org/publicdomain/zero/1.0/). Verändert: auf wenige Stützpunkte reduziert, nach 44,1 kHz/16 Bit gewandelt, Stille am Anfang entfernt, gekürzt mit Ausblende, Pegel angeglichen, bei gehaltenen Tönen eine überblendete Schleife.
- Instrumente: `osiris-piano` (18 Dateien, 4.5 MB)

## Power Chords Std DI

- Titel: Power Chords Std DI
- Urheber: Carbonthief (Renoise-Community)
- Quelle: https://files.renoise.com/forum/downloads/Instruments/Carbonthief-Power_Chords_Std_DI/
- Download: https://files.renoise.com/forum/downloads/Instruments/Carbonthief-Power_Chords_Std_DI/Power%20Chords%20Std%20DI.xrni (SHA-256 c67d5e586e9129c4da38ea9549a6c570a6c0594752068125675583779512b862)
- Lizenz: [CC0 1.0 Universal](https://creativecommons.org/publicdomain/zero/1.0/) (CC0-1.0), geprüft: CC0-1.0 (GitHub-Erkennung: keine, Lizenzdatei: licenseEvidence trifft)
- Namensnennung (freiwillig): „Power Chords Std DI“ von Carbonthief (Renoise-Community), https://files.renoise.com/forum/downloads/Instruments/Carbonthief-Power_Chords_Std_DI/, lizenziert unter CC0 (https://creativecommons.org/publicdomain/zero/1.0/). Verändert: auf wenige Stützpunkte reduziert, nach 44,1 kHz/16 Bit gewandelt, Stille am Anfang entfernt, gekürzt mit Ausblende, Pegel angeglichen, bei gehaltenen Tönen eine überblendete Schleife.
- Hinweis: Powerchords einer E-Gitarre in Standardstimmung, direkt aufgenommen (DI), gedämpft und ausklingend, jeder Akkord zweimal eingespielt für links und rechts. Lizenz laut LICENSE.txt und description.html im Ordner: „CC0, Public Domain“.
- Instrumente: `power-chords-di` (12 Dateien, 5.1 MB)

## Sonic Pi Samples (etc/samples)

- Titel: Sonic Pi Samples (etc/samples)
- Urheber: Sonic Pi (Sam Aaron und Mitwirkende), Aufnahmen von Freesound-Nutzern
- Quelle: https://github.com/sonic-pi-net/sonic-pi/tree/dev/etc/samples
- Repository: https://github.com/sonic-pi-net/sonic-pi (Commit 00fc99940801b957c3b416fb77fb127f21046a49)
- Lizenz: [CC0 1.0 Universal](https://creativecommons.org/publicdomain/zero/1.0/) (CC0-1.0), geprüft: CC0-1.0 (GitHub-Erkennung: keine, Lizenzdatei: licenseEvidence trifft)
- Namensnennung (freiwillig): „Sonic Pi Samples (etc/samples)“ von Sonic Pi (Sam Aaron und Mitwirkende), Aufnahmen von Freesound-Nutzern, https://github.com/sonic-pi-net/sonic-pi/tree/dev/etc/samples, lizenziert unter CC0 (https://creativecommons.org/publicdomain/zero/1.0/). Verändert: auf wenige Stützpunkte reduziert, nach 44,1 kHz/16 Bit gewandelt, Stille am Anfang entfernt, gekürzt mit Ausblende, Pegel angeglichen, bei gehaltenen Tönen eine überblendete Schleife.
- Hinweis: Der Code von Sonic Pi steht unter MIT, die Samples unter etc/samples laut der README dort unter CC0. Verwendet sind nur Dateien, die diese README mit ihrer Freesound-Quelle aufführt, keine Loops.
- Instrumente: `techno-kicks-hats` (12 Dateien, 0.3 MB), `glitch-perc` (14 Dateien, 0.7 MB), `boom-bap-kit` (10 Dateien, 0.4 MB)

## strat major chords, variable strum

- Titel: strat major chords, variable strum
- Urheber: robohymn (Renoise-Community)
- Quelle: https://files.renoise.com/forum/downloads/Instruments/Robohymn-strat_major_chords,_variable_strum/
- Download: https://files.renoise.com/forum/downloads/Instruments/Robohymn-strat_major_chords%2C_variable_strum/quiet%20strat%20chords%20%28maj%29.xrni (SHA-256 efe22d3ba1b7208769082222e1cb5b50b81fd9858a52d0eff8bee42265e2cdfd)
- Lizenz: [CC0 1.0 Universal](https://creativecommons.org/publicdomain/zero/1.0/) (CC0-1.0), geprüft: CC0-1.0 (GitHub-Erkennung: keine, Lizenzdatei: licenseEvidence trifft)
- Namensnennung (freiwillig): „strat major chords, variable strum“ von robohymn (Renoise-Community), https://files.renoise.com/forum/downloads/Instruments/Robohymn-strat_major_chords,_variable_strum/, lizenziert unter CC0 (https://creativecommons.org/publicdomain/zero/1.0/). Verändert: auf wenige Stützpunkte reduziert, nach 44,1 kHz/16 Bit gewandelt, Stille am Anfang entfernt, gekürzt mit Ausblende, Pegel angeglichen, bei gehaltenen Tönen eine überblendete Schleife.
- Hinweis: Dur-Akkorde einer Stratocaster-artigen E-Gitarre mit Single-Coil-Tonabnehmern, direkt ins Pult aufgenommen (DI, ohne Verstärker), zwölf Grundtöne in drei Anschlagsgeschwindigkeiten und als kurzer Schlag. Lizenz laut LICENSE.txt und description.html im Ordner: „CC0, Public Domain“.
- Instrumente: `strat-chords-major` (18 Dateien, 3.4 MB)

## strat minor chords, variable strum

- Titel: strat minor chords, variable strum
- Urheber: robohymn (Renoise-Community)
- Quelle: https://files.renoise.com/forum/downloads/Instruments/Robohymn-strat_minor_chords,_variable_strum/
- Download: https://files.renoise.com/forum/downloads/Instruments/Robohymn-strat_minor_chords%2C_variable_strum/quiet%20strat%20chords%20%28min%29.xrni (SHA-256 9ed5dcbee95561757a163463e97ee7098fbf345c25d7e2b4907342d03d8398c2)
- Lizenz: [CC0 1.0 Universal](https://creativecommons.org/publicdomain/zero/1.0/) (CC0-1.0), geprüft: CC0-1.0 (GitHub-Erkennung: keine, Lizenzdatei: licenseEvidence trifft)
- Namensnennung (freiwillig): „strat minor chords, variable strum“ von robohymn (Renoise-Community), https://files.renoise.com/forum/downloads/Instruments/Robohymn-strat_minor_chords,_variable_strum/, lizenziert unter CC0 (https://creativecommons.org/publicdomain/zero/1.0/). Verändert: auf wenige Stützpunkte reduziert, nach 44,1 kHz/16 Bit gewandelt, Stille am Anfang entfernt, gekürzt mit Ausblende, Pegel angeglichen, bei gehaltenen Tönen eine überblendete Schleife.
- Hinweis: Moll-Akkorde derselben DI-aufgenommenen Single-Coil-Gitarre wie die Dur-Akkorde. Lizenz laut LICENSE.txt und description.html im Ordner: „CC0, Public Domain“.
- Instrumente: `strat-chords-minor` (18 Dateien, 3.4 MB)

## Versilian Community Sample Library

- Titel: Versilian Community Sample Library
- Urheber: Versilian Studios (Sam Gossner)
- Quelle: https://github.com/sgossner/VCSL
- Repository: https://github.com/sgossner/VCSL (Commit c1ea7bcc3c7309650ab0da9d15c9cd1fbc4a4c7e)
- Lizenz: [CC0 1.0 Universal](https://creativecommons.org/publicdomain/zero/1.0/) (CC0-1.0), geprüft: CC0-1.0 (GitHub-Erkennung: CC0-1.0, Lizenzdatei: Lizenztext erkannt)
- Namensnennung (freiwillig): „Versilian Community Sample Library“ von Versilian Studios (Sam Gossner), https://github.com/sgossner/VCSL, lizenziert unter CC0 (https://creativecommons.org/publicdomain/zero/1.0/). Verändert: auf wenige Stützpunkte reduziert, nach 44,1 kHz/16 Bit gewandelt, Stille am Anfang entfernt, gekürzt mit Ausblende, Pegel angeglichen, bei gehaltenen Tönen eine überblendete Schleife.
- Instrumente: `renaissance-organ` (14 Dateien, 3.0 MB), `vcsl-harp` (38 Dateien, 7.4 MB), `vcsl-marimba` (20 Dateien, 2.6 MB), `vcsl-vibraphone` (22 Dateien, 5.8 MB), `vcsl-glockenspiel` (11 Dateien, 1.9 MB), `vcsl-timpani` (10 Dateien, 2.6 MB), `vcsl-percussion` (29 Dateien, 2.0 MB), `vcsl-grand-piano` (42 Dateien, 6.0 MB), `vcsl-kawai-piano` (36 Dateien, 5.0 MB), `vcsl-upright-piano` (23 Dateien, 2.5 MB), `vcsl-harpsichord-flemish` (14 Dateien, 2.4 MB), `vcsl-harpsichord-italian` (16 Dateien, 2.7 MB), `vcsl-pipe-organ` (21 Dateien, 2.9 MB), `vcsl-fm-piano` (19 Dateien, 2.2 MB), `vcsl-clavisynth` (19 Dateien, 1.6 MB), `vcsl-recorder-soprano` (7 Dateien, 1.5 MB), `vcsl-recorder-alto` (7 Dateien, 1.5 MB), `vcsl-recorder-tenor` (7 Dateien, 1.5 MB), `vcsl-recorder-bass` (6 Dateien, 1.3 MB), `vcsl-ocarina` (5 Dateien, 1.1 MB), `vcsl-harmonica` (13 Dateien, 2.5 MB), `vcsl-saxello` (8 Dateien, 1.5 MB), `vcsl-tenor-sax` (12 Dateien, 2.1 MB), `vcsl-folk-harp` (15 Dateien, 2.1 MB), `vcsl-dan-tranh` (16 Dateien, 2.3 MB), `vcsl-psaltery` (11 Dateien, 1.7 MB), `vcsl-strumstick` (11 Dateien, 1.5 MB), `vcsl-hand-chimes` (10 Dateien, 2.1 MB), `vcsl-wine-glasses` (4 Dateien, 1.0 MB), `vcsl-kalimba` (9 Dateien, 1.5 MB), `vcsl-mbira` (13 Dateien, 2.1 MB), `vcsl-balafon` (12 Dateien, 0.8 MB), `vcsl-orchestral-percussion` (25 Dateien, 4.0 MB), `vcsl-hand-percussion` (41 Dateien, 3.0 MB)

## Virtuosity Drums

- Titel: Virtuosity Drums
- Urheber: Versilian Studios und Karoryfer Lecolds (Schlagzeug: Austin McMahon)
- Quelle: https://github.com/sfzinstruments/virtuosity_drums
- Repository: https://github.com/sfzinstruments/virtuosity_drums (Commit 9f04cf9a734527edfbb0a4eee1f674e45bbf71bc)
- Lizenz: [CC0 1.0 Universal](https://creativecommons.org/publicdomain/zero/1.0/) (CC0-1.0), geprüft: CC0-1.0 (GitHub-Erkennung: CC0-1.0, Lizenzdatei: Lizenztext erkannt)
- Namensnennung (freiwillig): „Virtuosity Drums“ von Versilian Studios und Karoryfer Lecolds (Schlagzeug: Austin McMahon), https://github.com/sfzinstruments/virtuosity_drums, lizenziert unter CC0 (https://creativecommons.org/publicdomain/zero/1.0/). Verändert: auf wenige Stützpunkte reduziert, nach 44,1 kHz/16 Bit gewandelt, Stille am Anfang entfernt, gekürzt mit Ausblende, Pegel angeglichen, bei gehaltenen Tönen eine überblendete Schleife.
- Instrumente: `virtuosity-drums` (42 Dateien, 9.5 MB)

## VS Chamber Orchestra 2 CE

- Titel: VS Chamber Orchestra 2 CE
- Urheber: Versilian Studios (Sam Gossner, Simon Dalzell)
- Quelle: https://github.com/sgossner/VSCO-2-CE
- Repository: https://github.com/sgossner/VSCO-2-CE (Commit 440300901dfe9275fd84e0b7763af1f8443ae62e)
- Lizenz: [CC0 1.0 Universal](https://creativecommons.org/publicdomain/zero/1.0/) (CC0-1.0), geprüft: CC0-1.0 (GitHub-Erkennung: CC0-1.0, Lizenzdatei: Lizenztext erkannt)
- Namensnennung (freiwillig): VSCO 2: Community Edition von Versilian Studios/Sam Gossner und Ivy Audio/Simon Dalzell, https://github.com/sgossner/VSCO-2-CE, lizenziert unter CC0 (https://creativecommons.org/publicdomain/zero/1.0/). Verändert: auf wenige Stützpunkte reduziert, nach 44,1 kHz/16 Bit gewandelt, Stille am Anfang entfernt, gekürzt mit Ausblende, Pegel angeglichen, bei gehaltenen Tönen eine überblendete Schleife.
- Hinweis: LICENSE ist CC0-1.0. Die Readme.txt im Repository bittet zusätzlich, die Samples nicht direkt zu verkaufen, und um Nennung von Versilian Studios.
- Instrumente: `vsco-violins` (20 Dateien, 4.2 MB), `vsco-cellos` (26 Dateien, 5.5 MB), `vsco-flute` (10 Dateien, 2.1 MB), `vsco-clarinet` (22 Dateien, 4.3 MB), `vsco-horn` (19 Dateien, 3.7 MB), `vsco-trumpet` (20 Dateien, 3.9 MB), `vsco-trombone` (16 Dateien, 3.1 MB), `vsco-violas` (12 Dateien, 2.7 MB), `vsco-solo-violin` (11 Dateien, 2.7 MB), `vsco-solo-contrabass` (18 Dateien, 2.8 MB), `vsco-violins-pizz` (20 Dateien, 1.4 MB), `vsco-violins-spic` (20 Dateien, 1.2 MB), `vsco-violas-pizz` (23 Dateien, 1.7 MB), `vsco-violas-spic` (24 Dateien, 1.4 MB), `vsco-cellos-pizz` (26 Dateien, 2.8 MB), `vsco-cellos-spic` (26 Dateien, 1.8 MB), `vsco-oboe` (18 Dateien, 2.8 MB), `vsco-bassoon` (21 Dateien, 2.9 MB), `vsco-piccolo` (5 Dateien, 1.0 MB), `vsco-tuba` (14 Dateien, 2.2 MB), `vsco-upright-piano` (21 Dateien, 4.2 MB), `vsco-organ` (21 Dateien, 2.8 MB), `vsco-xylophone` (8 Dateien, 0.6 MB)
