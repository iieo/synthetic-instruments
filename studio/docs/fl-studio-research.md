# FL Studio: Funktionsrecherche für unsere DAW

Stand der Recherche: 27.11.2026. Aktuelle Version ist **FL Studio 2026** (erschienen 7. Juli 2026, letztes Wartungsupdate 2026.1.7 vom 28.09.2026). Quellen sind vor allem das offizielle Online-Handbuch von Image-Line und Release-Seiten, ergänzt um Fachpresse. Alles hier ist Funktionsbeschreibung, keine Assets, Logos oder Texte übernommen. Wo eine Quelle etwas nicht belegt, steht das dabei.

Quellenliste am Ende, im Text als [Kürzel].

---

## 1. Kernoberflächen und Workflow

### 1.1 Channel Rack und Step Sequencer [CR]

Das Channel Rack ist das Herz von FL. Es hält alle Instrumente des Projekts, und **jedes Pattern nutzt dieselben Channels**. Ein Pattern ist also ein Satz Noten für alle Channels, kein eigener Track.

- **Zeile pro Channel:** Mute, Pan, Volume, Ziel-Mixer-Track, Channel-Button, Auswahl-LED, dann Step-Buttons oder eine Mini-Vorschau der Piano Roll.
- **Channel-Typen:** Instrument/Generator, Sampler, Audio Clip (time-stretchbar), Automation Clip, Layer (stapelt mehrere Channels).
- **Steps:** Ein Step ist eine Sechzehntel. Standard 16 Steps, Länge 1 bis 512 Steps (bis 64 Takte in 4/4) oder automatisch bis zum letzten Takt mit Daten. Linksklick setzt, Rechtsklick löscht. Steps sind Noten der Länge null, ohne Note-off.
- **Graph Editor (pro Step):** Note (Tonhöhe), Velocity, Release, Fine Pitch (±100 Cent), Pan, Mod X, Mod Y, Shift (Startversatz), Rep (Retrigger). Ziehen ändert, Rechtsziehen interpoliert, Alt setzt zurück.
- **Fill:** jeden 2., 4., 8. Step füllen, dazu ein erweitertes Fill-Werkzeug. Daten lassen sich per Tastenkürzel um einen Snap-Schritt rotieren.
- **Cut self und Cut Groups:** ein Channel schneidet sich selbst ab (offene/geschlossene Hi-Hat), Cut Groups schneiden auch zwischen Channels.
- **Swing:** Global Swing verschiebt jeden zweiten Step (0 bis 100 %). Jeder Channel hat einen eigenen Swing-Anteil als Multiplikator. Ein Channel swingt nur, wenn beide Werte über 0 % liegen. Option, überlappende geswingte Noten zu kürzen.
- **Pan/Volume im Rack** gehen ans Plugin (vor dem Mixer), nicht ans Audio. Sampler laden mit etwa 78 % Pegel für Headroom.
- **Routing:** Jeder Channel hat eine Mixer-Track-Nummer, Standard ist Master.
- **Mute/Solo/Lock**, Filtergruppen (z. B. nur Drums anzeigen), Umsortieren, Kopieren/Einfügen zwischen Channels und Patterns.
- **Looping:** jeder Channel kann unabhängig loopen (Polymetrik), "Loop all steps" gleicht auf die längste Sequenz an, "Burn" macht Ghost-Steps zu echten Steps.
- **Note Repeat** gibt es seit FL Studio 2024 in Graph Editor und Event Editor [N24].

### 1.2 Piano Roll [PR] [PRM]

- **Werkzeuge:** Draw (P), Paint (B, mehrere Noten durch Ziehen, Shift = monophon), Paint Drum Sequencer (N), Delete (D), Mute (T), Interpolate (I), Slice (C) mit Glue (Ctrl+G), Select (E) mit Magic Lasso, Zoom (Z), Play Selected (Y).
- **Snap/Grid:** globaler Snap, der auch Live-MIDI quantisiert, Standard-Notenlänge per Klick auf eine Note.
- **Snap to Scale:** Grundton und Skala wählen. Optionen: Noten beim Bearbeiten in die Skala zwingen, eingehendes MIDI auf die nächste Skalennote ziehen, Hintergrund nach Skala schattieren (auch automatische Skalenerkennung).
- **Slide-Noten (S):** überlappende Noten gleiten zur Tonhöhe der Slide-Note, die selbst stumm ist. **Portamento (O):** kurzes Gleiten in die markierte Note. Nur mit FL-eigenen Instrumenten.
- **16 Notenfarben** als Gruppen für Bearbeitung, Slides und Mono-Polyphonie. Im Wrapper entspricht jede Farbe einem MIDI-Kanal.
- **Event Editor (Lanes):** Velocity, Pan, Pitch, Filter Cutoff, Release, Mod X, Mod Y und Automationsdaten. Note Properties per Doppelklick.
- **Ghost Notes:** Noten anderer Channels im selben Pattern grau im Hintergrund, auf Wunsch editierbar. Dazu offene Ghosts aus überlappenden Pattern-Clips der Playlist.
- **Chord Stamp:** Klick setzt einen Akkord passend zu Snap und Skala. Modi: automatischer Akkord top-down (geklickte Note ist die oberste) und bottom-up, plus Presets für Akkorde, Skalen und Percussion-Muster.
- **Tools-Menü** [PRM]:
  - Quick Legato, Articulate (Staccato, Portato, Legato)
  - Quick Quantize (Ctrl+Q), nur Startzeiten (Shift+Q), Quantizer-Dialog (Alt+Q)
  - Quick Chop und Chopper, Glue
  - **Arpeggiate** (Alt+A): kein Echtzeit-Effekt, schreibt Noten. Parameter: Pattern-Datei, Richtung (normal, gespiegelt, alternierend), Zeitfaktor (1 bis 4x langsamer, bis 8x schneller), Range in Oktaven, Range-Pattern, Sync (Time, Block, Chord), Gate, Levels, Notengruppierung [ARP]. Dazu gibt es einen separaten Echtzeit-Arpeggiator in den Channel Settings.
  - **Strum** (Alt+S): versetzt Timing und Velocity der Akkordnoten wie beim Anschlagen
  - Flam, Claw Machine (neu zerschneiden und timen), Limit (in Tonbereich zwingen), Flip, Randomize, Scale Levels, LFO (für Event-Daten)
  - **Python-Skripte** für Notenbearbeitung
- **Riff Machine** (Alt+E), acht Schritte, jeder optional: Notenfolge, Akkorde, Arpeggio, Spiegeln, Pegel/Pan mit Zufall und Seed, Artikulation, Groove-Vorlagen, Fit auf Tonart und Tonbereich. "Throw dice" würfelt alles neu. Das Handbuch beschreibt das als parameterbasierten Zufall mit Seed, ohne KI [RIFF].
- **Chord Progression Tool:** erzeugt Akkordfolgen. Laut Handbuch "AI powered" [N24]. Optionen: Anzahl Akkorde, Oktave, Länge, Regler "Conventional bis Adventurous", Bass-Generierung, und **Analyze**, ein KI-Modell, das zu vorhandenen Noten die passende Akkordfolge sucht [CPT]. 2025 kam ein Bassline-Generator dazu [N25W].
- **FL Studio 2026:** Chord-Detection-Panel in der Toolbar, Chord Progression Tool und Chord Stamp mit top-down/bottom-up [N26].
- **Weitere:** Taktart pro Pattern, Audio-Wellenform als Hintergrund zum Ausrichten von Noten.

### 1.3 Playlist [PL]

- **Clip Tracks sind universell:** jede Spur kann Pattern-, Audio- und Automation-Clips halten, beliebig überlappend. Playlist-Spuren sind **nicht** an Mixer-Tracks gebunden. Welche Mixer-Spur klingt, bestimmt das Routing im Channel Rack.
- **Track Mode (optional):** koppelt Instrument-Channel, Playlist-Spur und Mixer-Track 1:1, klassischer DAW-Workflow. Audio-Spuren mit Aufnahme über den verknüpften Mixer-Track.
- **Pattern Clips** (Noten und Event-Automation), **Audio Clips** (Fades, Gain, Stretch, Reverse, Slicing an Nulldurchgängen, Tempo erkennen und anpassen, Stem-Extraktion in Drums, Bass, Instruments, Vocals), **Automation Clips** (Kurven mit Punkten, Step-Modus, Glätten, Skalieren).
- **Picker Panel:** listet alle Patterns, Audio- und Automation-Clips zum Hineinmalen.
- **Werkzeuge:** Draw, Paint, Delete, Mute, Slip (Inhalt im Clip verschieben), Slice, Select, Play Selected, Zoom, Snap.
- **Clips sind standardmäßig geteilte Instanzen.** "Make unique" macht eine eigenständige Kopie.
- **Time Marker** mit Aktionen: Start, Loop, Marker Loop, Skip, Pause, Taktartwechsel, Aufnahme Start/Stopp.
- **Konsolidieren** zu Audio, Export aller Spuren als Stems.
- **Performance Mode (Ctrl+P):** Spuren und Clips live triggern und loopen, Clip-Spalten per Marker, Clip-Fortschrittsanzeigen.
- **Spurgruppen**, einklappbar, gemeinsam muten/solo.

### 1.4 Mixer [MX]

- **Bis 500 Stereo-Insert-Tracks** plus Master und "Current"-Track (spiegelt den gerade gewählten Track, gut für Analyse-Tools). Seit 2025 lassen sich Tracks dynamisch hinzufügen und entfernen [N25W].
- **10 Effekt-Slots pro Track.** Mehr per Weiterleitung oder per Patcher (mehrere Plugins in einem Slot).
- **Routing:** Sends sind post-fader. Klick auf den Send-Schalter des Ziels legt eine Verbindung an, ein Knopf regelt den Pegel. **Pegel 0 ergibt eine reine Sidechain-Verbindung.** Pre-Fader-Sends nur über das Plugin Fruity Send.
- **Sidechain:** Audio geht an einen Ziel-Track, ohne dort hörbar zu sein. Plugins mit Sidechain-Eingang (z. B. Fruity Limiter) wählen die Quelle aus.
- **Pro Track nach den Effekten:** Pan, Volume-Fader, Stereo Separation, Phase Invert, Swap L/R, 3-Band-Parametrik-EQ, Track Delay (automatisch per PDC oder manuell).
- **Aufnahme:** Record-Arm pro Track, interne Quellen (Freeze) oder externe Eingänge.
- **Mehrfachauswahl**, Solo-Modus, der zu- und abführende Tracks hörbar lässt, Peak-Meter in dB.
- 2026.1.5: 24-Bit-Option für Disk Recording [N26].

### 1.5 Browser [BR]

- Tabs: All (eigene Ordner), Current Project (Patterns, Effekte, Generatoren, Undo-Verlauf, Samples), Plugin Database, Online Content, Starred.
- **FL Cloud Sounds:** filtern nach Typ, Genre, Instrument, BPM, Tonart, Vorschau passend zu Projekt-BPM und Tonart. "Find similar samples" sucht nach Klang und Rhythmus.
- Tags, Suche mit AND/OR/NOT, Vorschau per Klick (5 s, oder ganz), Drag and Drop in Playlist, Channel Rack oder Mixer.

### 1.6 Transport und Aufnahme [TB]

- **Pattern/Song-Modus (L):** nur das aktuelle Pattern oder die ganze Playlist abspielen. Das ist der Kern des FL-Workflows: Pattern bauen, dann in der Playlist anordnen.
- Play/Pause (Leertaste), Stop (Doppelklick = Panic), Record (R).
- **Aufnahmefilter:** Automation, Noten, Audio, Clips aus dem Performance Mode, mit Quantisierung beim Aufnehmen, Aufnahme direkt in den Step Sequencer.
- **Tempo** 10 bis 522 BPM mit Feinjustage in 1/1000 BPM, Tap Tempo, Tempo-Automation, Half Speed.
- **Metronom** (Ctrl+M), Count-in, Wait for Input, Overdub/Blend, Step Editing, Loop Recording.
- **Computertastatur als Klaviatur** (Ctrl+T), mit Snap auf eine Skala.
- Global Swing sitzt im Channel Rack (siehe 1.1).

---

## 2. Mitgelieferte Effekte und Instrumente

Vollständige Listen: Effekte [FX], Instrumente [GEN]. Hier die für uns wichtigen.

### 2.1 Pitcher (Echtzeit-Autotune) [PIT]

Pitcher korrigiert und harmonisiert Gesang in Echtzeit. Parameter:

- **Erkennung:** Pitch Reference (L, R oder beide getrennt), Minimum Frequency (Handbuch: 80 bis 170 Hz für Männer, 170 bis 220 Hz für Frauen, höher spart CPU und filtert Rumpeln).
- **Tonart:** Key und Scale (Dur/Moll), dazu zwölf Notenschalter C bis B, die die Skala überschreiben. Noten außerhalb werden zur nächsten aktiven Note gezogen. A3-Referenz (Standard 440 Hz), Fine Tune ±100 Cent.
- **Correction Speed:** schnell klingt künstlich (der bekannte Autotune-Effekt), langsam natürlich und passend für Legato und Glissando.
- **Bypass pro Note:** Tonhöhen im Fangbereich dieser Note bleiben unkorrigiert.
- **Formant:** an hält die Formanten konstant (wichtig bei großen Sprüngen und im MIDI-Modus), aus klingt bei großen Sprüngen nach Helium. **Gender** verschiebt die Formanten.
- **Modi:** Automatic (auf aktive Noten), MIDI (MIDI-Note bestimmt den Ton, Oktave aus dem Gesang), Octaves (Ton und Oktave aus MIDI), **Harmonize** (bis zu vier MIDI-Noten erzeugen je eine Stimme).
- **Stimmen:** vier Stimmen mit eigenem Pan, Stereo Spread, Replace oder Mix mit dem Original, Velocity steuert Stimmlautstärke. MIDI kommt über das Plugin MIDI Out mit passender Port-Nummer, etwa aus der Piano Roll.

### 2.2 NewTone (Offline-Tonhöhenbearbeitung) [NT]

Grafischer Editor wie Melodyne: Gesang wird in Noten zerlegt. Globale Regler **Center** (zieht Noten zur nächsten Tonhöhe), **Variation** (Vibrato und Tonhöhenschwankung), **Transition** (Legato zwischen Noten). Formant pro Note im Advanced Edit Mode. Aus der Playlist direkt auf Audio Clips aufrufbar [PL].

### 2.3 Weitere Effekte

| Plugin | Was es tut |
|---|---|
| **Fruity Filter** [FLT] | State-Variable-Filter für Automation: Cutoff, Resonance, Mischregler für Low-, Band- und Highpass, Oversampling (x2), DC-Entfernung |
| **Fruity Love Philter** [FX] | erweiterter Filter (Hüllkurven, mehrere Filter) |
| **Fruity Parametric EQ 2** [PEQ] | 7 Bänder (zwei Instanzen = 14), Typen Lowpass, Bandpass, Highpass, Notch, Low Shelf, Peaking, High Shelf, Flanken 12 bis 48 dB/Okt, Spektrumanalyse (Mid, Side, L/R), A/B-Vergleich |
| **Fruity Limiter** [LIM] | Kompressor, Limiter und Gate in einem. Kette: Kompressor, Gain, Limiter mit Gate, Sättigung. Parameter Gain, Threshold, Ratio, Knee, Ceiling, Attack (mit Lookahead), Release, Sustain, Saturation, Curve. **Sidechain** über Mixer-Send |
| **Fruity Delay 3** [DL3] | Modi Mono, Stereo, Ping-Pong, Off (dann nur Filter/Lo-Fi). Zeit 1 bis 1000 ms oder synchron 1/48 bis 16 Steps, folgt Tempoautomation. Feedback über 100 %, Feedback-Filter LP/HP/BP mit Resonanz, Sample-Rate- und Bit-Reduktion, Modulation (Sinus 0 bis 20 Hz auf Zeit oder Cutoff), Diffusion, Sättigung/Limit, Tone, Wet/Dry |
| **Fruity Reeverb 2** [RV2] | algorithmischer Hall bis 20 s, Dry, Early Reflections, Wet, Dämpfung, Stereobreite |
| **LuxeVerb** [LUX] | erweiterter algorithmischer Hall für Räume und elektromechanische Hallgeräte, Pitch-Shift ±12 Halbtöne im Feedback, Envelope Follower mit Sidechain |
| **Gross Beat** [GB] | Echtzeit-Manipulation von Wiedergabeposition und Lautstärke mit 2-Takt-Puffer: Stutter, Scratch, Tape Stop, Gate. Je 36 Slots für Zeit- und Volume-Hüllkurven, per MIDI umschaltbar, Attack bis 500 ms, Release bis 1000 ms, Trigger Sync bis ein Takt |
| **Maximus** [MAX] | 3-Band-Maximizer: vier Kompressoren/Limiter (drei Bänder plus Master) mit zeichenbarer Kennlinie, Sättigung, IIR- oder linearphasige Weiche, Lookahead, Stereobreite pro Band |
| **Soundgoodizer** [SG] | ein Regler (Amount) und vier Presets A bis D, intern Maximus |
| **Transient Processor** [TP] | Attack, Release (Sustain), Drive (Sättigung), Split (Übergangsfrequenz 5 bis 1000 Hz, Standard 260 Hz, darunter unbearbeitet), Gain |
| **Vocodex** [VOC] | Vocoder mit bis zu 100 Bändern, Modulator formt Carrier, eingebauter Carrier-Synth, Hüllkurven |
| **Fruity Formula Controller** [FFC] | erzeugt Automationsdaten aus einer Formel. Eingänge a, b, c, Variablen wie SongTime und Tempo, Funktionen (Sin, Rand, If usw.), Ausgang 0 bis 1 |
| **Fruity Peak Controller** [FX] | macht aus Audio-Pegel oder LFO ein Steuersignal (typisch für Pseudo-Sidechain) |
| **Edison** [ED] | Audio-Editor und Recorder im Effekt-Slot: Aufnahme, Regionen, Schnitt, an Channel oder Playlist senden. 2024 mit KI-Declipper und Vocal Denoiser [N24] |
| **Emphasis** (2025) | mehrstufiger Mastering-Limiter [N25W] |
| **Transmitter** (2026) | trennt Signal in Transienten und Sustain zur getrennten Bearbeitung [N26] |
| **Pitch Shifter, Frequency Shifter, Frequency Splitter, Multiband Delay, Transporter, Effector, Fruity Compressor, Multiband Compressor, Soft Clipper, Chorus/Phaser/Flanger, Vintage Chorus, Vintage Phaser, WaveShaper, Squeeze (Bitcrush), Stereo Shaper, Spreader, Tuner, Wave Candy, Patcher** | siehe [FX] |

**Zu den Punkten aus dem Auftrag, die so nicht in FL stecken:**
- **LFO Tool** ist ein Plugin von Xfer Records (ca. 50 USD), nicht von Image-Line. Es formt Lautstärke, Filter und Pan mit einer gezeichneten, tempo-synchronen Kurve, meist als Ersatz für Sidechain-Pumpen [LFOT]. In FL kommt man mit Fruity Peak Controller, Formula Controller oder Gross Beat dahin.
- **Valhalla-artiger Hall:** Ein Valhalla-Plugin im Lieferumfang habe ich nicht belegt gefunden. FL hat eigene Hallgeräte (Reeverb 2, LuxeVerb, Convolver). FL Cloud bietet seit 2024 auch Plugins von Drittherstellern [N24], welche genau, habe ich nicht geprüft.

### 2.4 Instrumente [GEN]

- **Synthese:** 3x Osc (subtraktiv, drei Oszillatoren), FLEX (presetbasiert, 2026 komplett neu gebaut, bis 50 % weniger CPU [N26]), Sytrus (FM/RM, subtraktiv), Harmor und Harmless (additiv, Resynthese), Kepler und Kepler Exo (Vintage-Synth nach Juno-6/Jupiter-8), PoiZone, Sawer, Toxic Biohazard, Transistor Bass, MiniSynth, Morphine, Ogun, Autogun, Wasp.
- **Modellierung:** Plucked! (gezupfte Saite), Sakura (Saitenmodell), Drumaxx und Drumpad (Percussion-Modelle), BassDrum, Fruity Kick, Fruity DrumSynth Live, FL Slayer (E-Gitarre), BooBass, Speech Synthesizer.
- **Sampler:** Channel Sampler, DirectWave, FPC (Drum-Pads), Slicex und Fruity Slicer (Loops zerschneiden), Fruity Granulizer, Groove Machine, FL Keys, SoundFont Player.
- **Werkzeuge:** Layer Channel, Patcher, MIDI Out, VFX Sequencer, FL Studio Mobile Rack (seit 2025: 7 Instrumente und 29 Effekte aus der Mobile-App) [N25W].

---

## 3. Neuere Features 2023 bis 2026 und was davon KI ist

| Version | Feature | KI? | Beleg |
|---|---|---|---|
| 21.2 (Okt. 2023) | **Stem Separation** in Drums, Bass, Instruments, Vocals über das Audio-Clip-Menü | Ja, Trennmodell (Image-Line nennt es nicht ausdrücklich KI, die Presse schon) | [N212] [MIX] |
| 21.2 | **FL Cloud Mastering** unter File > Export > Master | Ja, "An AI-powered, fast and easy way to master your tracks" | [N212] |
| 21.2 | FL Cloud Sounds im Browser, Distribution über DistroKid | Nein | [N212] [MIX] |
| 2024 (26.06.2024) | **Chord Progression Tool** | Ja, "AI powered", Analyze nutzt ein eigenes KI-Modell | [N24] [CPT] |
| 2024 | Mastering mit manuellen Reglern für Abonnenten | im Handbuch nicht als KI beschrieben | [N24] |
| 2024 | **Edison AI Declipper** (Modelle für Gesang und Musik), Vocal Denoiser | Ja (Declipper) | [N24] |
| 2024 | Note Repeat, CLAP-Support, FL Cloud Plugins | Nein | [N24] [MR24] |
| 2024.2 | Transporter, Low-Latency-Monitoring | Nein | [SR24] |
| 2025.1 | **Gopher**, "A Large Language Model based on the Manual and Knowledge Base", mehrsprachig | Ja (LLM) | [N25] |
| 2025.1 | **Loop Starter**: wählt Loops und One-Shots aus FL Cloud nach Genre, füllt das Channel Rack, Würfel für alles oder pro Channel, "Generate steps" für One-Shots, Auto-Tempo nach Genre, Senden an die Playlist | Image-Line nennt es nicht KI. Beschrieben als Auswahl aus der Bibliothek plus "auto-generated patterns" | [N25] [CR] |
| 2025.1 | **Deverb** für Audio Clips | Ja, "New AI powered Deverb option" | [N25] |
| 2025.1 | Mastering mit Echtzeit-Vorschau, Emphasis | Nein (Emphasis), Mastering siehe oben | [N25] |
| 2025.2 | Loop Starter mit 6 neuen Genres (Afrobeats, Boom Bap, Lo-Fi, Phonk, Reggaeton, Trance), Key-Regler, "Find similar samples" nach Tonart und Tags. Stems auf eigene Mixer-Tracks | nicht als KI beschrieben | [N25] [WS] |
| 2025 | Dynamische Mixer-Tracks bis 500, Mobile Rack, Bassline-Generator im Chord Progression Tool, VFX Script | Nein | [N25W] |
| 2026 (07.07.2026) | **Gopher als Agent**: kann Teile von FL steuern, nur nach Freigabe (Approve/Deny). Liest Projekt, öffnet Fenster, Transport und BPM, Channels anlegen/umbenennen/muten, Volume/Pan/Farbe, **Step-Patterns füllen**, Plugin-Parameter setzen, Piano-Roll-Skripte erzeugen und ausführen, quantisieren, Mixer-Pegel, Routing, Plugins in Slots laden. Als experimentell markiert. Laut Image-Line trainiert Gopher nicht auf Nutzerdaten | Ja (LLM-Agent) | [GOC] [N26] [MR26] |
| 2026 | **Remix a song**: lädt einen Song in die Playlist und trennt ihn mit einem Klick in Stems | Ja (nutzt Stem Separation) | [N26] |
| 2026 | Audio Logger (nimmt den Master immer mit), Transmitter, FLEX neu, Cloud-Backup (Free 500 MB, Plus 5 GB, Pro 1 TB), Chord Detection | Nein | [N26] |

**Mastering im Detail:** Laut einer Drittquelle hört das Tool etwa zwei Sekunden an und setzt dann fünf Makros (Tone, Dynamics, Width, Loudness, Intensity), Vocal Balance bleibt beim Nutzer, und es braucht Internet. Das stammt nicht von Image-Line und ist nicht offiziell bestätigt [SV].

---

## 4. Priorisierung für unseren Nachbau

### Was den FL-Workflow ausmacht

1. **Pattern zuerst, Arrangement danach.** Man baut kurze Patterns im Step Sequencer oder der Piano Roll und malt sie dann als Clips in die Playlist. Der Pattern/Song-Schalter trennt beides.
2. **Ein Rack für alle Patterns.** Instrumente leben im Channel Rack, nicht auf Spuren. Ein Pattern ist ein Schnappschuss aller Channels.
3. **Freie Playlist.** Jede Spur nimmt jeden Clip-Typ, Spuren sind keine Mixer-Kanäle.
4. **Sofort hörbar.** Klick auf einen Step, und es spielt. Wenig Setup, viel Ausprobieren, Würfel-Werkzeuge (Riff Machine, Loop Starter).
5. **Die Piano Roll ist das stärkste Werkzeug:** Slides, Skala, Chord Stamp, Strum, Arpeggiator direkt beim Schreiben.

### Muss (ohne das ist es kein FL-artiges Studio)

| Feature | Begründung |
|---|---|
| Channel Rack mit Step Sequencer (16 Steps, Länge frei), Mute/Solo, Volume, Pan, Mixer-Zuweisung | Kern des Workflows und Einstieg für den Beat-Generator |
| Graph Editor pro Step: Velocity, Pan, Fine Pitch, Shift | ohne Velocity und Pan klingen Beats mechanisch |
| Global Swing plus Swing-Anteil pro Channel | Groove für Hip-Hop, Lo-Fi, House, für die Genre-Beats unverzichtbar |
| Patterns (mehrere, umschaltbar) und Pattern/Song-Modus | trennt Ideenfindung und Arrangement |
| Piano Roll mit Draw, Paint, Select, Delete, Slice, Snap, Velocity-Lane, Snap to Scale | Melodien und Akkorde für unsere Synths |
| Playlist mit Pattern-Clips, Tracks, Loop-Bereich, Clips verschieben, kürzen, duplizieren | ohne Arrangement kein Song |
| Mixer mit Insert-Tracks, Master, Volume, Pan, Mute/Solo, Meter, Effekt-Slots (z. B. 10) | Effekte und Filter brauchen einen Ort |
| Sends und Sidechain-Routing | Pumpen per Sidechain ist ein Genre-Merkmal (EDM, House) |
| Transport: Play/Stop, Tempo, Metronom, Loop | Grundbedienung |
| Effekte: Filter (LP/BP/HP mit Resonanz), Parametrik-EQ, Kompressor/Limiter mit Sidechain, Delay mit Tempo-Sync und Ping-Pong, algorithmischer Hall | Grundausstattung jeder Mischung, mit Web Audio gut machbar |
| Autotune nach Pitcher-Vorbild: Tonart/Skala, Correction Speed, Formant an/aus | ausdrücklich gewünscht. Correction Speed ist der Regler, der den Charakter bestimmt |
| Undo/Redo, Projekt speichern und laden, Export als WAV | sonst geht Arbeit verloren |
| Beat-Generator nach Genre (unser Gegenstück zu Loop Starter): füllt das Channel Rack mit eigenen Synth-Drums, setzt Tempo und Swing nach Genre, Würfel für alles oder pro Channel, Channels sperren | ausdrücklich gewünscht. Wir generieren Steps statt Samples zu laden |
| KI-Assistent (Claude) mit Werkzeugen nach Gopher-Vorbild: Projekt lesen, Tempo, Channels anlegen, Steps füllen, Noten schreiben, Mixer-Pegel und Effekt-Parameter setzen, jede Änderung mit Freigabe und Undo | ausdrücklich gewünscht. Gophers Freigabe per Approve/Deny ist ein gutes Muster |

### Sollte (macht es spürbar besser)

| Feature | Begründung |
|---|---|
| Automation Clips in der Playlist für jeden Parameter | Filterfahrten und Build-ups |
| Piano Roll: Slide und Portamento, Ghost Notes, Chord Stamp, Strum, Arpeggiator, Quantize, Pan-/Mod-Lanes | das, was FLs Piano Roll besonders macht |
| Chord-Progression-Generator nach Tonart und Stimmung, auch als Claude-Werkzeug | FL nennt das Tool selbst "AI powered", passt zu unserem Assistenten |
| Riff Machine als Würfel-Werkzeug mit Seed | reproduzierbarer Zufall, gut für Genres |
| Cut Self / Cut Groups | offene und geschlossene Hi-Hat |
| Audio-Aufnahme in Clips und Pitcher-Harmonize (bis vier Stimmen per MIDI) | Gesang mit Autotune braucht Aufnahme |
| Gross-Beat-artiger Effekt (Stutter, Tape Stop, Gate mit Slots) | prägt Trap und Hip-Hop stark |
| Transient Processor, Multiband-Maximizer, Soundgoodizer-artiger Ein-Regler-Effekt | schnell laut und druckvoll |
| Peak- oder LFO-Controller als Modulationsquelle | Pseudo-Sidechain und Bewegung ohne Automation |
| Browser für eigene Presets, Patterns und Instrumente mit Vorschau | Wiederfinden statt Neubauen |
| Mastering-Kette per Klick, optional von Claude eingestellt | FL hat KI-Mastering seit 21.2 |
| Typing Keyboard to Piano, MIDI-Eingang | Einspielen ohne Maus |
| Track Mode (Channel, Spur, Mixer gekoppelt) als Option | vertraut für Leute aus anderen DAWs |

### Kann (später oder nie)

| Feature | Begründung |
|---|---|
| Performance Mode (Clips live triggern) | Nische, viel Aufwand |
| Stem Separation, Remix a song, Deverb, Declipper | braucht schwere ML-Modelle, passt nicht zu "selbst synthetisiert" |
| NewTone-artiger grafischer Tonhöheneditor | großer Aufwand, Pitcher-Variante reicht zuerst |
| Vocoder | schön für Synth-Stimmen, aber kein Kern |
| Formula Controller | mächtig, aber für Programmierer |
| Python-Skripte für die Piano Roll | Claude kann diese Rolle übernehmen |
| Time Marker mit Aktionen, Taktartwechsel | selten gebraucht |
| Plugin-Hosting (VST/CLAP) | in Tauri plus Web Audio schwer, widerspricht dem Ansatz |
| Cloud-Backup, Sound-Bibliothek, Distribution | Infrastruktur, nicht Musik |
| Patcher (Effektketten als Graph) | interessant, aber erst wenn Mixer steht |

---

## Quellen

- [CR] Channel Rack (inkl. Step Sequencer, Swing, Loop Starter): https://www.image-line.com/fl-studio-learning/fl-studio-online-manual/html/channelrack.htm
- [PR] Piano Roll: https://www.image-line.com/fl-studio-learning/fl-studio-online-manual/html/pianoroll.htm
- [PRM] Piano Roll Menüs: https://www.image-line.com/fl-studio-learning-content/fl-studio-online-manual/html/pianoroll_menu.htm
- [ARP] Piano Roll Arpeggiator: https://www.image-line.com/fl-studio-learning-content/fl-studio-online-manual/html/pianoroll_arpeggiate.htm
- [RIFF] Riff Machine: https://www.image-line.com/fl-studio-learning/fl-studio-online-manual/html/pianoroll_riff.htm
- [CPT] Chord Progression Tool: https://www.image-line.com/fl-studio-learning/fl-studio-online-manual/html/pianoroll_chordprogression.htm
- [PL] Playlist: https://www.image-line.com/fl-studio-learning/fl-studio-online-manual/html/playlist.htm
- [MX] Mixer: https://www.image-line.com/fl-studio-learning/fl-studio-online-manual/html/mixer.htm
- [BR] Browser: https://www.image-line.com/fl-studio-learning/fl-studio-online-manual/html/browser.htm
- [TB] Toolbar und Transport: https://www.image-line.com/fl-studio-learning/fl-studio-beta-online-manual/html/toolbar_panels.htm
- [FX] Effekt-Plugins: https://www.image-line.com/fl-studio-learning/fl-studio-online-manual/html/effects_plugins.htm
- [GEN] Instrument-Plugins: https://www.image-line.com/fl-studio-learning/fl-studio-online-manual/html/generator_plugins.htm
- [PIT] Pitcher: https://www.image-line.com/fl-studio-learning/fl-studio-online-manual/html/plugins/Pitcher.htm
- [NT] NewTone: https://www.image-line.com/fl-studio-learning/fl-studio-online-manual/html/plugins/Newtone.htm
- [FLT] Fruity Filter: https://www.image-line.com/fl-studio-learning/fl-studio-online-manual/html/plugins/Fruity%20Filter.htm
- [PEQ] Fruity Parametric EQ 2: https://www.image-line.com/fl-studio-learning/fl-studio-online-manual/html/plugins/Fruity%20Parametric%20EQ%202.htm
- [LIM] Fruity Limiter: https://www.image-line.com/fl-studio-learning/fl-studio-online-manual/html/plugins/Fruity%20Limiter.htm
- [DL3] Fruity Delay 3: https://www.image-line.com/fl-studio-learning/fl-studio-online-manual/html/plugins/Fruity%20Delay%203.htm
- [RV2] Fruity Reeverb 2: https://www.image-line.com/fl-studio-learning/fl-studio-online-manual/html/plugins/Fruity%20Reeverb%202.htm
- [LUX] LuxeVerb: https://www.image-line.com/fl-studio-learning/fl-studio-online-manual/html/plugins/LuxeVerb.htm
- [GB] Gross Beat: https://www.image-line.com/fl-studio-learning/fl-studio-online-manual/html/plugins/Gross%20Beat.htm
- [MAX] Maximus: https://www.image-line.com/fl-studio-learning/fl-studio-online-manual/html/plugins/Maximus.htm
- [SG] Soundgoodizer: https://www.image-line.com/fl-studio-learning/fl-studio-online-manual/html/plugins/Soundgoodizer.htm
- [TP] Transient Processor: https://www.image-line.com/fl-studio-learning/fl-studio-online-manual/html/plugins/Transient%20Processor.htm
- [VOC] Vocodex: https://www.image-line.com/fl-studio-learning/fl-studio-online-manual/html/plugins/Vocodex.htm
- [FFC] Fruity Formula Controller: https://www.image-line.com/fl-studio-learning/fl-studio-online-manual/html/plugins/Fruity%20Formula%20Controller.htm
- [ED] Edison: https://www.image-line.com/fl-studio-learning/fl-studio-online-manual/html/plugins/Edison.htm
- [GOC] Gopher Control: https://www.image-line.com/fl-studio-learning/fl-studio-online-manual/html/gopher/gopher_control.htm
- [N26] Was ist neu (2026 und Wartungsupdates): https://www.image-line.com/fl-studio-learning-content/fl-studio-online-manual/html/basics_new.htm
- [N25] Was ist neu 2025: https://www.image-line.com/fl-studio-learning-content/fl-studio-online-manual/html/basics_new_25.htm
- [N25W] FL Studio 2025 Release-Seite: https://www.image-line.com/fl-studio-news/fl-studio-2025-whats-new-2
- [N24] Was ist neu 2024: https://www.image-line.com/fl-studio-learning/fl-studio-online-manual/html/basics_new_24.htm
- [N212] FL Studio 21.2: https://www.image-line.com/fl-studio-news/history/fl-studio-21-2
- [MR26] MusicRadar zu Gopher als Agent (10.07.2026): https://www.musicradar.com/music-tech/you-can-now-control-fl-studio-with-an-ai-chatbot-from-inside-the-daw
- [MR24] MusicRadar zu FL Studio 2024: https://musicradar.com/news/fl-studio-2024-update
- [SR24] Sound On Sound / KVR zu 2024 und 2024.2: https://www.kvraudio.com/news/image-line-releases-fl-studio-2024---plugins-to-fl-cloud-new-ai-features-effects-workflow-improvements-clap-support-61173
- [MIX] Mixmag zu 21.2: https://mixmag.net/read/fl-studio-21-2-available-download-ai-mastering-stem-separation-tech
- [WS] FL Studio 2025.2: https://www.image-line.com/fl-studio-news/fl-studio-2025-2
- [SV] Drittquelle zum Mastering-Ablauf (nicht offiziell): https://www.soundverse.ai/blog/article/audio-editing-tools-with-ai-mastering
- [LFOT] LFO Tool von Xfer Records: https://www.kvraudio.com/product/lfotool-by-xfer-records und https://unison.audio/lfo-tool/
