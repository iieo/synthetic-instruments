# Synth Studio: Architektur

Next.js 16 (App Router, `output: 'export'`) in Tauri v2. State mit zustand und immer, pnpm. Keine Server-Funktionen: alles läuft im Browser bzw. in der Tauri-Webview.

```sh
pnpm install
pnpm dev          # Browser, http://localhost:3000 (vorher sync-engine)
pnpm tauri dev    # Desktop
pnpm sync-engine  # nur Engine neu kopieren
```

## Verzeichnisse

```
studio/
  engine/render-worker.js      Quelle des Render-Workers (plain JS, ungebündelt)
  scripts/sync-engine.mjs      kopiert ../instruments, ../lib, ../samples, ../ui/catalog.mjs und den Worker
                               nach public/engine/ und schreibt public/engine/manifest.json
  public/engine/               generiert, gitignored
  src/app/                     layout, page, ClientApp (lädt die Shell nur im Client)
  src/lib/model/               types.ts (Datenmodell), defaults.ts (Fabriken, Demo-Projekt), time.ts
  src/lib/engine/              manifest.ts (Manifest-Typen, Optionslogik), useManifest, instrumentChannel.ts
  src/lib/render/              RenderService.ts (Worker-Pool, Cache)
  src/lib/store/               index.ts (useStudio), slices/*, history.ts, serialize.ts, session.ts
  src/lib/audio/               engine.ts, Transport.ts, MixerGraph.ts, events.ts, play.ts,
                               export.ts, wav.ts, assets.ts, fx/
  src/lib/platform.ts          isTauri, saveFile/openFile, getStoredCredential/setApiKey, nativeFetch
  src/lib/project-files.ts     Projekt speichern/öffnen, WAV-Export mit Dialog
  src/components/shell/        AppShell, panels.tsx (Fenster-Registry), windows.ts, WindowFrame
  src/components/transport/    TransportBar
  src/components/browser/      Instrument-Browser
  src/components/channelrack/  Channel Rack, Team Editoren
  src/components/pianoroll/    Piano Roll, Team Editoren
  src/components/playlist/     Playlist, Team Editoren
  src/lib/music/               Musiktheorie und Notenoperationen (reine Funktionen), Team Editoren
  src/components/mixer/        Mixer-Fenster (Kanalzüge, Routing, FX-Slots, EQ/Dynamik/Autotune-Ansichten)
  src/components/recording/    Aufnahmeleiste im Mixer
  public/worklets/             AudioWorklets (ungebündelt, nicht public/engine)
  src/components/ai/           KI-Seitenleiste, Startbildschirm, Inline-Prompt, Tool-Karten
  src/components/beatgen/      Beat-Generator-Fenster
  src-tauri/                   Rust-Seite (Plugins dialog und fs, Commands get_credential/set_api_key, anthropic_fetch/anthropic_fetch_cancel)
```

Jedes Team arbeitet in seinem Komponentenordner. Gemeinsame Dateien (`src/lib/**`, `panels.tsx`, `fx/registry.ts`) nur mit kleinen, additiven Änderungen anfassen.

## Engine und Manifest

`sync-engine.mjs` importiert jedes `instruments/<id>.mjs` in Node und erkennt wie `ui/worker.mjs` am Parameterlisten-Text von `render`, ob `midi`, `duration` und `bpm` benutzt werden. `describe()` ist aus `ui/server.mjs` portiert. Ein Eintrag in `manifest.json` (Typ `InstrumentInfo` in `src/lib/engine/manifest.ts`):

| Feld | Bedeutung |
|---|---|
| `id`, `version` | Version = Hash über die Datei und alle relativ importierten Dateien |
| `name`, `category`, `description`, `doc` | aus `ui/catalog.mjs` bzw. `docs/` |
| `kind` | `melodic`, `preset` oder `percussion` |
| `pitched`, `usesDuration`, `usesBpm`, `maxSeconds` | Render-Verhalten |
| `range`, `ranges` | MIDI-Bereich gesamt bzw. pro Preset |
| `pads`, `padParam` | Pads (Drums) und das Argument, das sie trägt (`voice` oder `preset`) |
| `options` | Auswahlfelder `{ key, label, values: [{ id, label, value? }], pads?, presets? }` |
| `origin` | Herkunft `{ kind: 'ai-generated' \| 'open-source', libraryId?, library?, license?, licenseName?, licenseUrl?, attributionRequired?, attribution?, copyright?, author?, url?, note? }`, aus `originOf(id)` in `ui/catalog.mjs` |
| `tags` | Such- und Filtertags: `['KI-generiert']` bzw. `['Open Source', 'CC0' \| 'CC BY 4.0' \| …, '<Bibliothek>']` |

**Aufgenommene Instrumente** (`origin.kind === 'open-source'`): `instruments/<id>.mjs` ist ein dünner Wrapper um `instruments/sampled/core.mjs` (`melodic(map)` bzw. `pads(map)`) mit der Zonenkarte `instruments/sampled/maps/<id>.mjs`. `render` ist async und lädt die WAVs (16 Bit PCM, eigener Parser, kein `decodeAudioData`) per `fetch` relativ zum Modul aus `public/engine/samples/<id>/`, in Node per `readFile`. Die Karte enthält pro Datei einen Inhalts-Hash, der als `?h=` an der URL hängt und über den Import in die `version` eingeht. Für Studio, Export und KI sind es gewöhnliche Instrumente ohne Sonderweg. Erzeugt werden Samples und Karten mit `node scripts/build-samples.mjs` im Repo-Root, Lizenzen in `samples/SOURCES.md`. `sync-engine.mjs` kopiert dazu `THIRD_PARTY_NOTICES.md` nach `public/engine/`, `samples/attributions.json` kommt mit `samples/`. Daraus liest `LicensesDialog` (Befehl `help:licenses`, Projekt-Menü) die Ansicht „Lizenzen und Quellen“ mit Namensnennung, Lizenz-Links, Lizenztext und Instrumenten. Das Herkunftssymbol im Browser öffnet sie bei der Bibliothek, der Tooltip zeigt Lizenz und bei CC BY und MIT die Namensnennung. Externe Links öffnen im Browser einen Tab, in der Desktop-App kopieren sie die Adresse (kein Opener-Plugin). Der Browser filtert nach Herkunft (`useBrowserUi().origin`, in localStorage), die Suche findet auch Tags, Bibliothek und Autor. Im System-Prompt trägt jede Katalogzeile eines aufgenommenen Instruments `| Aufnahme <Bibliothek>`, `list_instruments` hat den Filter `origin`.

Optionen werden als **Wert-IDs** gespeichert (`channel.options = { preset: 'warm' }`). `resolveOptions(inst, pad, chosen)` füllt Standardwerte, verwirft Optionen, die für Pad oder Preset nicht gelten, und hält die Reihenfolge ein (Preset zuerst). `getInstrument(id)` geht synchron, sobald `loadManifest()` erfüllt ist.

## Datenmodell (`src/lib/model/types.ts`)

`PPQ = 96` Ticks pro Viertel, ein Step ist eine Sechzehntel (`TICKS_PER_STEP = 24`). Alle Zeiten in Ticks.

- `Project { version, name, bpm, timeSig {num, den}, swing 0..1, channels, patterns, playlist, mixer, automations, audioAssets }`
- `Channel { id, name, color, instrumentId, options, pad?, rootMidi, volume 0..1.25, pan -1..1, mixerTrack, mute, solo, seed, swing?, cutGroup?, mono? }`. Wie in FL ist ein Drum-Sound ein Channel (`pad`). `swing` ist der Anteil am globalen Swing (fehlt = 1), `cutGroup` (1..8) lässt Channels sich gegenseitig abschneiden, `mono` schneidet die vorige Note des Channels ab.
- `Pattern { id, name, color, stepCount, data: { [channelId]: { steps: Step[], notes: Note[] } } }`
  - `Step { on, velocity, pan?, midi?, fine? }`: Steps spielen `midi ?? channel.rootMidi`, Länge ein Step, `fine` in Cent.
  - `Note { id, start, length, midi, pad?, velocity, pan, slide?, mute?, fine? }`: Piano Roll. Bei Pad-Instrumenten wählt `pad` die Zeile, sonst gilt `channel.pad`. Stumme Noten spielen nicht. Slide-Noten siehe Audio.
  - Steps und Notes werden beim Abspielen zusammengeführt. Patternlänge: `patternLengthTicks()` (Steps oder letzte Note, auf Takte aufgerundet).
- `Playlist { tracks: PlaylistTrack[], clips: Clip[] }`, `Clip` ist `pattern` | `audio` | `automation` mit `trackId, start, length, offset, mute?`. Ein Pattern-Clip, der länger als sein Pattern ist, wiederholt es.
- `AutomationLane { id, name, target: ParamPath, points: { tick, value, curve? }[] }`, Ticks relativ zum Clip. ParamPath:
  `mixer/<trackId>/volume|pan`, `mixer/<trackId>/fx/<slotId>/<paramId>`, `channel/<id>/volume|pan`.
- `Mixer { tracks: MixerTrack[] }`, `tracks[0]` ist immer Master (`MASTER_ID = 'master'`), dazu 8 Inserts.
  `MixerTrack { id, name, color, volume, pan, mute, solo, output, sends: {targetId, amount}[], fx: FxSlot[], armed? }`,
  `FxSlot { id, type, enabled, mix 0..1, params: Record<string, number> }`.
- `AudioAsset { id, name, sampleRate, numChannels, frames, wavBase64?, path? }`. Die PCM-Daten liegen in `assetStore` (`src/lib/audio/assets.ts`), `wavBase64` macht die Projektdatei eigenständig.

Fabriken in `defaults.ts`: `createEmptyProject`, `createDemoProject`, `createChannel`, `createPattern`, `createMixerTrack`, `newId(prefix)`.

## Store (`src/lib/store`)

`useStudio` (zustand). `project` ist unveränderlich (immer, eingefroren), jede Aktion ist ein Undo-Schritt. Gleiche Aktion am selben Objekt innerhalb von 800 ms wird zu einem Schritt zusammengefasst (Fader ziehen). Aktionen hängen nicht an UI oder Audio und eignen sich direkt als KI-Tools: `useStudio.getState().addChannel({...})`.

| Slice | Aktionen |
|---|---|
| project | `setBpm`, `setSwing`, `setTimeSig(num, den)`, `setProjectName` |
| channels | `addChannel(input) → id`, `removeChannel`, `updateChannel(id, patch)`, `setChannelOptions`, `moveChannel`, `cloneChannel → id` |
| patterns | `addPattern(name?) → id`, `removePattern`, `renamePattern`, `clonePattern → id`, `setPatternStepCount`, `setStep(pat, ch, i, bool \| patch)`, `toggleStep`, `setSteps(pat, ch, array)`, `clearChannelInPattern`, `addNote(pat, ch, note) → id`, `updateNote`, `removeNote`, `setNotes(pat, ch, notes) → ids`, `updatePattern(id, {name, color})`, `movePattern`, `editNotes(pat, ch, {remove, update, add}) → neue ids` (eine Geste, ein Schritt), `addNotes → ids`, `updateNotes(pat, ch, patches)`, `removeNotes(pat, ch, ids)`, `applyNoteOp(pat, ch, op, ids?) → ids`, `stampChord(pat, ch, root, chordId, opts) → ids`, `fillSteps(pat, ch, every, offset?)`, `rotateSteps(pat, ch, by)` |
| playlist | `addPlaylistTrack → id`, `updatePlaylistTrack`, `removePlaylistTrack`, `placeClip(clip) → id`, `updateClip`, `moveClip(id, start, trackId?)`, `removeClip`, `updateClips(patches)`, `removeClips(ids)`, `duplicateClips(ids, offset?) → ids`, `moveTrack`, `addAutomationClip({target, trackId, start, length, points?, value?}) → {automationId, clipId}` |
| mixer | `addMixerTrack → id`, `removeMixerTrack`, `updateMixerTrack(id, patch)`, `setSend(from, to, amount)` (0 entfernt, Schleifen werden abgelehnt), `addFx(track, type, params?, index?) → slotId`, `updateFx(track, slot, {enabled, mix})`, `setFxParam`, `removeFx`, `moveFx` |
| assets | `addAudioAsset → id`, `removeAudioAsset`, `addAutomation → id`, `updateAutomation`, `removeAutomation` |
| history | `undo`, `redo`, `loadProject(project \| json)`, `newProject(demo?)` |

Zum Hinzufügen eines Instruments mit gültigen Standardwerten (Pad, Optionen, Grundton): `addInstrumentChannel({ instrumentId, pad?, options?, name?, index? })` aus `src/lib/engine/instrumentChannel.ts`.

`serializeProject(p) → string` und `parseProject(json) → Project`. `parseProject` baut das Projekt Feld für Feld neu auf und wirft nur, wenn die Datei kein JSON ist, `channels` oder `patterns` keine Arrays sind oder die Version neuer ist als die App, immer mit deutscher Meldung. Alles andere wird repariert: fehlende Felder kommen aus einem leeren Projekt, `null`-Einträge fallen weg, Zahlen werden per `Number` gelesen und auf die Grenzen der Store-Aktionen begrenzt (bpm 20 bis 400, swing 0 bis 1, Takt 1 bis 16 über 2, 4, 8 oder 16, stepCount 1 bis 128, Pegel 0 bis 1,25, Pan -1 bis 1), Texte werden erzwungen. Fehlt die Master-Spur, kommt eine neue dazu. Ausgänge und Sends auf fehlende Spuren oder solche, die eine Schleife schließen, gehen auf Master oder fallen weg, ebenso Clips auf fehlende Patterns, Automationen oder Audio. `project.id` bleibt erhalten, ältere Dateien ohne ID bekommen eine neue. Dateiendung `.synthproj`.

`useSession` (`session.ts`) hält Editor-Zustand außerhalb der Undo-Historie: `currentPatternId`, `selectedChannelId`. `useCurrentPatternId()` liefert immer eine gültige ID.

## RenderService (`src/lib/render/RenderService.ts`)

`getRenderService()` liefert die App-Instanz. Pool aus `hardwareConcurrency - 1` Module-Workern (`/engine/render-worker.js`), der Worker lädt `./instruments/<id>.mjs?v=<version>`.

```ts
interface RenderRequest { instrumentId; midi?; pad?; velocity; duration?; bpm?; options?; seed? }
render(req, priority?: 'high' | 'normal'): Promise<AudioBuffer>   // Stereo, 48 kHz
peek(req): AudioBuffer | undefined                                // synchroner Cache-Treffer
prerender(reqs, onProgress?, signal?): Promise<{ done, total, failed }>
keyOf(req), status(), subscribe(fn), clearCache()
```

Cache-Schlüssel: Instrument, Version, Pad oder MIDI, Velocity (Raster 0,02), Dauer (Raster 0,05 s, nur bei `usesDuration`), BPM (nur bei `usesBpm`), Optionen, Seed. Laufende Jobs werden geteilt, LRU bis 384 MB. Pegel wie in `ui/server.mjs`: pro Instrument und Optionssatz ein fester Faktor auf `TARGET_PEAK = 0.4`, gemessen an Referenznoten. Die Faktoren landen in `localStorage` und gelten, bis sich die Instrument-Version ändert. Der Worker schneidet Stille am Ende ab und blendet aus.

## Audio (`src/lib/audio`)

`getEngine()` (`engine.ts`) erzeugt einmal: `ctx` (AudioContext, 48 kHz), `mixer` (MixerGraph), `transport` (Transport), `renders`. Außerdem `preview(req)` (direkt auf Master) und `previewChannel(channelId, midi?, velocity?)` (durch die Channel-Strecke). Die Engine synchronisiert den Mixer bei jeder Projektänderung und rendert neue Noten des aktuellen Patterns im Hintergrund vor.

**Transport** (`Transport.ts`), Zustand in `useTransport`: `{ playing, preparing, recording, mode: 'pattern' | 'song', metronome, loop, position, render }`.
Methoden: `play(fromTick?)`, `stop()`, `togglePlay()`, `seek(tick)`, `setMode`, `setMetronome`, `setLoop([a, b] | null)`, `setRecording`, `tickAt(time?)`, `onPosition(fn) → unsub` (jeder Frame), `onNote(fn) → unsub` (jede geplante Note mit Kontextzeit).
Ablauf: `play()` rendert erst die ganze Schleife (`render`-Fortschritt), dann plant ein 25-ms-Timer alle Noten der nächsten 120 ms. Nicht gerenderte Noten werden angefordert und übersprungen. Swing verschiebt jede zweite Sechzehntel um bis zu einen halben Step, pro Channel mal `channel.swing`. Noten spielen über `VoicePool` (`voices.ts`, gemeinsam mit dem Export): Instrumente mit `usesDuration` rendern Länge und Ausklang selbst und spielen aus; tonale Instrumente ohne `usesDuration` blenden am Notenende in 60 ms aus; Pads und Steps spielen aus wie FL-Steps. Cut-Gruppen und Mono-Channels schneiden klingende Noten mit 12 ms Blende ab. Slide-Noten (`Note.slide`) klingen nicht selbst: die Note desselben Channels, die bei ihrem Start klingt, wird länger gerendert und per `playbackRate`-Rampe zur Tonhöhe der Slide-Note gezogen (wie Band: die Rampe verkürzt bzw. dehnt den Puffer leicht). `fine` ebenfalls über `playbackRate`. Tempoänderungen greifen sofort, Patternwechsel im Pattern-Modus auch. Aufnahme siehe "Mixer, Effekte, Aufnahme".

**Ereignisse** (`events.ts`): `collectEvents(project, mode, patternId, from, to)` liefert `NoteEvent | AudioEvent` im Tickbereich, `collectAutomation`, `automationValue`, `loopRange`, `noteRequest(channel, event, bpm, secondsPerTick)`. Diese reinen Funktionen nutzen Transport und Export gemeinsam; der Beat-Generator kann sie zum Vorrendern nehmen.

**MixerGraph** (`MixerGraph.ts`): `new MixerGraph(ctx, destination?)`, `sync(project)`, `channelInput(channelId)`, `trackInput(trackId)`, `meter(trackId) → AnalyserNode` (post Fader), `setParam(paramPath, value, time?, { ramp? })` (mit `ramp` linear bis `value` zur Zeit `time`), `latency` (Gesamtverzögerung nach Latenzausgleich), `dispose()`.
Signalweg: Note → Channel-Strecke (Volume, Pan) → Insert-Eingang → FX-Slots der Reihe nach (je Slot Dry/Wet nach `mix`) → Fader → Panner → Mute-Gain → `output`-Spur, Sends post Fader → Master → Ausgang. Der Fader trägt nur die Lautstärke, Mute und Solo sitzen im eigenen Mute-Gain, Automation hebt sie also nicht auf. Solo (`soloAudible`, bei jedem `sync` neu berechnet): hörbar bleiben die Solo-Spuren, alles, was in sie speist, alles, wohin sie über Ausgang oder Sends über 0 speisen, und Master. Latenzausgleich (`compensate()`): Jede Spur hat `direct` → `directDelay` → Eingang, Ausgang und Sends haben eigene DelayNodes, sodass alle Wege an jedem Bus und am Master gleich spät ankommen. `rebuildChain` blendet live 10 ms aus und wieder ein. `sync` überspringt Spuren, deren Objekt sich nicht geändert hat. Läuft unverändert im `OfflineAudioContext`.

**Export** (`export.ts`): `exportWav(project, { mode?, patternId?, tail?, bitDepth?, onProgress? }) → { wav: Uint8Array, seconds, failed }`. Ohne `tail` läuft der Ausklang, bis alle Kanäle unter −90 dBFS bleiben (höchstens 20 s), die letzten 50 ms werden ausgeblendet. Die Puffer kommen aus einer eigenen Map von `prerender`, LRU-Verdrängung kann also keine Noten verschlucken; `failed` zählt fehlende Noten. Song-Modus, oder ein Pattern-Durchlauf, wenn die Playlist leer ist. Mit Dialog: `exportProjectWav()` in `project-files.ts`.

## Effekte (`src/lib/audio/fx`)

```ts
interface ParamSpec { id; name; min; max; default; unit?; scale?: 'linear' | 'log'; step?; choices?: { value, label }[] }
interface FxInstance { input: AudioNode; output: AudioNode; setParam(id, value, time?, opts?: { ramp?: boolean }): void; latency?: number; dispose(): void }
interface FxDefinition { type; name; category?; params: ParamSpec[]; create(ctx: BaseAudioContext, params): FxInstance }
```

Regeln: `create` muss mit `OfflineAudioContext` funktionieren (Export). `params` enthält alle IDs mit Standardwerten. `setParam` ohne `time` glättet selbst, mit `time` plant es exakt (Automation), mit `ramp` linear dorthin. Diskrete Parameter ignorieren `ramp` und werden über `createScheduler(ctx)` aus `builtin/util.ts` zur Zeit `time` angewendet (live per Timer, offline per `ctx.suspend`). `latency` in Sekunden darf sich nach `create()` nicht mehr ändern. `type` nie umbenennen, er steht in Projektdateien. AudioWorklets: Modul über `ctx.audioWorklet.addModule` laden, bevor `create` den Knoten baut. Dafür eine asynchrone Vorbereitung in der Effektdatei vorsehen und vor dem ersten Abspielen bzw. Export abwarten.

Einen Effekt registrieren:

1. `src/lib/audio/fx/builtin/<name>.ts` mit `export const xyFx: FxDefinition = {...}` (Vorlage: `gain.ts`, `filter.ts`).
2. In `registry.ts` importieren und `registerFx(xyFx)` unten anfügen.
3. Im Projekt: `useStudio.getState().addFx(trackId, 'xy')`. `listFx()` liefert alle Typen für Menüs, `resolveFxParams(def, params)` klemmt Werte.

## Mixer, Effekte, Aufnahme

**FX-Interface (Erweiterungen, alle optional):** `FxDefinition.presets`, `.sidechain` (UI-Hinweis), `.prepare(ctx)` (Worklet laden, über `loadWorkletModule(ctx, workletUrl(name))` aus `src/lib/audio/worklets.ts`). `FxInstance.sidechain` (Eingangsknoten), `.setClock({ bpm, time, beat })` (zur Kontextzeit `time` steht der Song bei Viertel `beat`), `.probe()` (Live-Werte für die UI), `.latency`. `ensureWorklets(ctx)` bereitet alle registrierten Effekte vor; Transport-Play und `exportWav` warten darauf. Ist ein Worklet noch nicht geladen, läuft der Slot trocken und baut den Effekt nach, sobald es da ist.

**MixerGraph:** `setClock(clock)` (Transport bei Play, `sync` verankert bei Tempowechsel neu), `fxInstance(track, slot)`, `meterStereo(track) → [L, R]`. Der Dry-Pfad eines Slots wird um `inst.latency` verzögert. Mix und An/Aus überblenden geglättet. Keine Node-Neuerzeugung bei Parameteränderungen.

**Sidechain wie in FL:** Jeder Send speist zusätzlich den Sidechain-Bus der Zielspur. Ein Send mit Pegel 0 ist nicht hörbar, speist aber den Bus; Effekte mit `sidechain` hören ihn ab. Store: `setSend(from, to, amount, keepLink?)` (mit `keepLink` bleibt Pegel 0 bestehen), `setSidechain(from, to, on)`, `setFxParams(track, slot, params, label?)` (ein Undo-Schritt). Sidechain-Sends halten Quellen bei Solo nicht hörbar, speisen den Sidechain aber weiter; nur ein echtes Mute schließt auch den Sidechain-Anteil.

**Effekte** (`type`: Parameter):
- `gain`: gain, invert
- `filter`: type (Tiefpass, Hochpass, Bandpass, Kerbe, Glocke, Low/High Shelf), frequency, q, gain, slope 12/24, drive, lfoRate, lfoSync, lfoDepth, lfoShape, envDepth, envAttack, envRelease
- `eq` (7 Bänder): b{1..7}On, Type (Low-Cut, Low-Shelf, Glocke, High-Shelf, High-Cut, Kerbe, Bandpass), Freq, Gain, Q, Slope (12/24/48); output. `eqResponse(params, freqs, sr)` und `EQ_BANDS` aus `eq.ts`
- `compressor` (Sidechain): threshold, ratio, attack, release, knee, makeup, auto, sidechain (intern/extern), scHpf; probe `{ reduction }`
- `limiter`: gain, ceiling, release, lookahead (feste Latenz 10 ms + 7 Samples); Brickwall; probe `{ reduction }`
- `delay`: time, sync, feedback, mode (Mono, Stereo, Ping-Pong), fbCut, fbLow, width, dry, wet
- `reverb` (FDN-Worklet): size, decay, predelay, damping, width, lowcut, dry, wet
- `chorus`: rate, depth, delay, feedback, voices, spread, mix; `flanger`: rate, depth, delay, feedback, spread, mix; `phaser`: rate, depth, center, stages, resonance, spread, mix
- `distortion` (WaveShaper 4x): mode (Soft, Hard, Röhre, Fold), drive, tone, output, mix; `bitcrusher`: bits, downsample
- `stereo-imager`: width, pan, swap, monoBass, haas (ms, rechter Kanal verzögert); `transient`: attack, sustain, split, drive, output
- `gate-shaper` (tempo-synchron, `GATE_PATTERNS`): pattern, length, smooth, depth; `pumper`: rate, depth, shape, attack, release
- `autotune` (Worklet, YIN + TD-PSOLA, Latenz 25 ms): key, scale (11 Skalen, `AUTOTUNE_SCALES`), n0..n11 (Skala, An, Aus), speed (ms), humanize, formant, gender, minFreq, maxFreq, ref, h1..h3 (Skalenstufen), harmonyLevel, harmonyPan, dry; probe `{ inHz, outHz, targetMidi, voiced }`

- `amp` (nativ, WaveShaper 4x plus Filterbox): model (Neutral, Amerikanisch Fender, Britisch EL84, Britisch High Gain), gain, bass, mid, treble, presence, cab (Aus, 1x12 offen, 2x12 offen, 2x12 Alnico, 4x12 geschlossen, Kleiner Lautsprecher, Telefon), output
- `tape` (Worklet `character`, feste Latenz 3 ms): drive, wow, flutter, tone, lowcut, hiss, crackle, output; Rauschen und Knistern folgen der Hüllkurve des Eingangs
- `noise-gate` (Sidechain): threshold, ratio (ab 50 Gate, darunter Expander), range, attack, hold, release, sidechain, scHpf; probe `{ reduction }`
- `deesser`: freq, threshold, range, mode (Nur Höhen, Breitband); probe `{ reduction }`
- `tremolo`: mode (Tremolo, Auto-Pan), rate, sync, depth, shape, spread; `pitch`: semitones, cents, window, mix

Worklets in `public/worklets/`: autotune, dynamics, tempo, moddelay, reverb, bitcrusher, transient, character (Gate, De-Esser, Tremolo, Pitch, Tape), recorder.

**Mixer-UI** (`src/components/mixer/`): Kanalzüge mit audiocn `Fader` (dB, Doppelklick 0 dB), `LevelMeter` (Peak, RMS, Hold, stereo; gespeist über die `FrameSource` aus `mixer/meter.ts`, die `MixerGraph.meterStereo` liest, ohne React-State pro Frame), `PanControl` und `ChannelToggle` für Mute (rot), Solo (gelb) und Aufnahme; Rechtsklick auf den Spurkopf öffnet ein Kontextmenü mit KI, Umbenennen, Farbe, Routing und Löschen. Der Kopf zeigt nur den Mic-Knopf (Aufnahme als Popover mit Pegel im Knopf) und „Hinzufügen“ (Insert-Spur, Audio importieren); rechts liegen Routing und die FX-Leiste: jeder Slot ist eine Zeile mit Schalter, Name, Mix-Knob, Griff zum Umsortieren und ⋯ (Preset, Nach oben/unten, Entfernen), „Effekt hinzufügen“ und „Send hinzufügen“ sind Such-Popover (`CommandPicker.tsx`), Canvas-Ansichten nehmen Farben aus den chart-Tokens (`themeColor` in `frame.ts`).

**Mastering** (`src/lib/audio/fx/presets.ts`): `applyMasteringChain(style = 'clean', trackId = MASTER_ID) → slotIds` mit `MASTERING_STYLES` (clean, loud, warm, bright): EQ, Glue-Kompressor, Sättigung, Limiter auf −1 dB, ein Undo-Schritt. Die Slots tragen `params.masteringChain = 1`; ein erneuter Aufruf ersetzt nur diese. `applyFxPreset(trackId, slotId, name)`.

**Aufnahme** (`src/lib/audio/recording.ts`, Store `useRecording`): `listInputDevices`, `setInputDevice`, `enableInput`/`disableInput` (Mikrofon erst auf Klick), `setMonitoring` (über die armierte Spur inkl. FX, also Autotune live), `setCountIn`, `importAudioFile(mixerTrack?)`, `addBufferToSong(buffer, name, startTick, mixerTrack)`. Ablauf: Transport `recording` + Play startet die Aufnahme (Rohsignal vor den FX, AudioWorklet `recorder`), Stop beendet sie. Count-in über `transport.setCountIn(bars)`; Transport meldet `onPlayState({ type: 'start', time, tick, secondsPerTick, countInTime } | { type: 'stop' })`. Latenzausgleich (`recordingOffset()`): `MixerGraph.latency` (die Musik verlässt den Mixer um die Kettenlatenz später) plus `baseLatency + outputLatency + Eingangslatenz` werden vorne abgeschnitten; das Metronom wartet ebenfalls um `MixerGraph.latency`. Ergebnis: Asset (24-bit WAV in `wavBase64`, wird gespeichert und exportiert) und Audio-Clip ab Starttick, alles ein Undo-Schritt (`placeTake`). Ziel ist die Playlist-Spur von `setupVocalTrack` bzw. eine Spur mit dem Namen der armierten Mixer-Spur, sonst die erste freie; liegen dort schon Clips im Bereich, wandern sie stummgeschaltet auf „<Name> Takes“ darunter, der neueste Take spielt. Loop-Aufnahme: Läuft ein Take über das Loop-Ende, wird er in Durchgänge geteilt (`takePasses`, ein Asset, Clips mit `offset`), nur der letzte bleibt hörbar. Ohne Loop läuft die Aufnahme im Song-Modus über das Song-Ende hinaus (`Transport.range`). `useRecording.lastTake` merkt sich den letzten Take. `prepareRecording(plan)` / `useRecordingPlan`, `startRecording()` (öffnet den Eingang bei Bedarf, nur aus einem Klick), `stopRecording()`. Record scharf schalten im Transport öffnet den Eingang mit. Fehler: verweigert (Tauri: Anleitung Systemeinstellungen > Datenschutz & Sicherheit > Mikrofon > Synth Studio), kein Gerät, belegt, unsicherer Kontext; wird das Gerät während eines Takes getrennt, stoppt der Transport und der Take bis dahin bleibt erhalten. `monitorLatencyMs()` für den Hinweis beim Mithören. Tauri: `src-tauri/Info.plist` (`NSMicrophoneUsageDescription`, deutsch), `Entitlements.plist` (`com.apple.security.device.audio-input`, nötig mit Hardened Runtime/Notarisierung) über `bundle.macOS.entitlements`, `on_permission_request` in `lib.rs` erlaubt das Mikrofon ausdrücklich und verweigert die Kamera (wry gibt ohne Handler pauschal frei). `tauri://localhost` gilt in WKWebView als sicherer Kontext (Schemes mit `WKURLSchemeHandler`), `getUserMedia` ist dort also da.

**Gesang** (`src/lib/audio/vocals.ts`, UI `recording/VocalSetup.tsx` im Aufnahme-Popover, Befehl „Gesang aufnehmen“ in `recording/vocalCommand.tsx`): `setupVocalTrack({ style, key?, trackName? })` als ein Undo-Schritt: Mixer-Spur „Gesang“ (vorhanden, freier Insert oder neu, scharf geschaltet), Playlist-Spur gleichen Namens als Aufnahmeziel, Kette `transient` (leichtes Gate), `eq` (Low-Cut 90 Hz, -2 dB bei 300 Hz, Präsenz 4 kHz, Luft 10 kHz), `autotune` (außer Stil „aus“), `compressor`, Send auf den Bus „Gesang FX“ (Delay + Hall). Slots tragen den Zusatzparameter `vocalChain`, ein zweiter Aufruf ersetzt nur diese. Stile `natürlich` (Retune 80 ms), `pop` (30 ms), `hard-tune` (0 ms), `aus`. `setAutotune(trackId, …)`, `strengthToTune`, `autotuneKeyParams`. Tonart: `project.key { root: 0..11, scale }` (optional, Default `null`, `serialize.ts` prüft, alte Dateien laden), `setProjectKey`, wählbar im Tempo-Popover (`recording/KeyPicker.tsx`); `applyBeatPlan` setzt sie aus dem Beat-Generator. Tests: `node --experimental-transform-types --no-warnings --import ./tests/register.mjs --test tests/*.test.mjs`.

## Fenster und Panels (`src/components/shell`)

`panels.tsx` ist die Registry der Editoren: `{ id, title, icon, shortcut?, component, defaultRect }` für Playlist, Channel Rack, Piano Roll und Mixer. Die Komponente füllt ihren Platz (`h-full`), scrollt selbst und braucht keine Props. Wo ein Editor steht, entscheidet allein der Store `useWindows` (`shell/windows.ts`); ein Editor erscheint nie doppelt.

Layout der Shell (`AppShell`): oben die Kopfleiste, links die Icon-Rail mit dem aufklappbaren Instrumenten-Browser, in der Mitte die Arbeitsfläche, rechts die angedockte KI-Seitenleiste. Darüber liegen Startbildschirm, Dialog „Neuer Beat“, Kommandozeile und Inline-Prompt.

- **Kopfleiste** (`transport/TransportBar.tsx`, h-11, drei Zonen): links das Projekt-Menü am Projektnamen (`transport/ProjectMenu.tsx`: Neu, Öffnen, Speichern, Demo, Neuer Beat, WAV-Export, Mastering-Stile, Undo/Redo) und Undo/Redo als Icon-Knöpfe. In der Mitte Play/Pause, Stopp, Aufnahme, Position, BPM, das Popover „Tempo“ (`transport/TempoPopover.tsx`: Tap, Swing, Taktart), Metronom, Pattern|Song und die Pattern-Auswahl (`transport/PatternCombobox.tsx`: wählen, neu, klonen, umbenennen). Rechts der Status (Datei-Aktion läuft bzw. „KI arbeitet …“ mit Abbrechen), das Suchfeld, das die Kommandozeile öffnet, und der Schalter der KI-Seitenleiste (Punkt ohne API-Key). Fenster-Knöpfe gibt es dort nicht mehr.
- **Rail** (`shell/Rail.tsx`, w-12): Instrumente (klappt `browser/Browser.tsx` als Panel w-64 auf und zu, Zustand `useBrowserUi` in `localStorage`), Playlist F5, Channel Rack F6, Piano Roll F7, Mixer F9, Neuer Beat, unten Einstellungen (`openAiSettings`).
- **Arbeitsfläche** (`shell/Workspace.tsx`): `ResizablePanelGroup` vertikal. Oben die Haupt-Tabs Playlist | Channel Rack | Piano Roll (`mainTab`), unten das einklappbare Dock mit Mixer | Piano Roll (`dockTab`, `dockOpen`, Höhe `dockSize` in Prozent). Beide Köpfe sind h-8 und haben rechts ein Menü „⋯“ mit „Abdocken“. Die Piano Roll steht entweder oben oder im Dock: wird sie oben gewählt, zeigt das Dock den Mixer.
- **Abdocken** (`undock(id)`): der Editor wandert als schwebendes `WindowFrame` über die Arbeitsfläche (Ziehen, Größe, Maximieren per Doppelklick, Rechteck per `fitRect` in den Grenzen gehalten). „Andocken“ im Fensterkopf (`dock(id)`) bringt ihn an seinen Platz zurück, × schließt ihn. Der Tab bleibt sichtbar und markiert das abgedockte Fenster; ein Klick holt es nach vorn.
- **Store-API** (`useWindows`), stabil für Editoren: `open(id)` zeigt einen Editor (Playlist/Channel Rack als Haupt-Tab, Mixer im Dock, Piano Roll im Dock, außer sie ist oben schon aktiv; ein abgedockter Editor kommt nach vorn; `open('beatgen')` öffnet den Dialog), `close(id)`, `toggle(id)`, `focus(id)`. Dazu `showMain(tab)`, `showDock(tab)`, `setDockOpen`, `undock`, `dock`. Zum Lesen: `mainTab`, `dockTab`, `dockOpen`, `floating`, `dialogOpen`, `active` (zuletzt gezeigte oder fokussierte Ansicht) und `windows[id]` mit `{ open, place: 'main' | 'dock' | 'float' | 'dialog' | null, z, x, y, w, h }`. `open` heißt sichtbar; `z` ist bei der aktiven Ansicht am höchsten, damit „oberstes offenes Fenster“ weiter funktioniert. Layout in `localStorage` unter `synth-studio:layout:v1`, Fensterrechtecke unter `synth-studio:windows:v1`.
- **Dialog „Neuer Beat“** (`shell/BeatDialog.tsx`): `Dialog` mit dem Inhalt von `beatgen/BeatGenerator.tsx`, kein Fenster mehr. Öffnen über Rail, Projekt-Menü, Kommandozeile, Startbildschirm (`open('beatgen')`).
- **Rückmeldungen**: Datei-Aktionen laufen über `runAction` (`shell/commands.tsx`) und melden sich als Toast (sonner): Laden mit Fortschrittsbalken beim WAV-Export, Erfolg, Fehler mit „Erneut versuchen“. `useShellStatus.busy` treibt nur den Spinner in der Kopfleiste. Der UI-Zustand der KI-Oberfläche steht in `useAiUi` (`src/lib/ai/ui.ts`: `sidebarOpen`, `commandOpen`, `inline`).

- **KI-Seitenleiste** (`shell/AiSidebar.tsx`, Inhalt `ai/AiPanel.tsx`): kein schwebendes Fenster mehr, `PANELS` enthält keinen Eintrag `ai`. Breite 320 bis 640 px am linken Rand ziehbar (Doppelklick setzt zurück), gespeichert in `localStorage` unter `synth-studio:ai-sidebar-width`. F8, der Knopf „KI“ in der Transportleiste und das × im Kopf schalten sie. Ein alter Fenstereintrag `ai` im gespeicherten Layout wird einfach ignoriert. Im Kopf: Umschalter Auto/Fragen (`approvalMode`), Verlauf löschen, Einstellungen. Über dem Eingabefeld die Kontext-Leiste: Chip mit dem Bezug der nächsten Nachricht, abschaltbar per × (dann gilt das Projekt, bis sich die Auswahl ändert), darunter Vorschlags-Chips, die sofort senden. Nachrichten zeigen ihr `scopeLabel`. Nach einem Lauf mit Änderungen erscheint eine Karte „N Änderungen“ mit aufklappbarer Liste (`run.changes`) und „Rückgängig“ (`revertRun`, deaktiviert wenn `canRevertRun` nein sagt). Während die KI arbeitet, zeigen Seitenleiste und Transportleiste „KI arbeitet …“ mit Abbrechen.
- **Kontext** (`ai/context.ts`): `useAiContext()` bzw. `getAiContext()` liefern `{ scope, label, kind }`. Vorrang hat das oberste offene Fenster: Piano Roll mit Notenauswahl gibt `notes`, sonst `channel`; Channel Rack gibt `channel`; Mixer gibt `track` (`useMixerUi.selectedTrackId`); Playlist mit Clipauswahl gibt `clips`. Sonst eine noch vorhandene Noten- oder Clipauswahl, sonst `project` (`kind: 'empty'` bei leerem Projekt). `suggestionsFor(kind)` liefert die Vorschläge. Gesendet wird immer über `askAi(text, scope)`.
- **Startbildschirm** (`ai/StartScreen.tsx`): liegt über der Arbeitsfläche, solange das Projekt leer ist (keine Noten, keine gesetzten Steps, keine Clips, `isProjectEmpty`). Eingabefeld „Was möchtest du bauen?“ (Enter → `askAi`), Genre-Chips, „Beat-Generator öffnen“ und „Leer starten“. Ausgeblendete Projekte merkt sich `usePanelState.startDismissed` (`localStorage`). Ohne API-Key: Hinweis mit Knopf zu den KI-Einstellungen, die Genre-Chips erzeugen dann den Beat ohne KI über `generateBeat` und `applyBeatPlan`.
- **Kommandozeile** (`shell/CommandPalette.tsx`, Befehle in `shell/commands.tsx`): `CommandDialog` (cmdk), Strg/Cmd+K oder das Suchfeld in der Kopfleiste. Gruppen KI, Ansicht, Wiedergabe, Datei, Mastering, Bearbeiten mit Kürzeln als `Kbd`; der Fuzzy-Filter kommt von cmdk. Die erste Zeile „Frag die KI: …“ mit dem Kontext-Chip bleibt immer sichtbar (`forceMount`) und übergibt den Kontext als `scope`.
- **Inline-Prompt** (`ai/InlinePrompt.tsx`): einmal in der Shell gerendert, liest `useAiUi.inline`. Popover an x/y (im Viewport gehalten) mit Label, Eingabefeld und Vorschlägen zum `scope.kind`. Enter → `askAi(text, scope)`, Escape oder Klick daneben schließt. Editoren rufen nur `useAiUi.getState().openInline({ scope, x, y, label })` auf.

### Tastenkürzel und Kontextmenüs

**Register** `shell/shortcuts.ts`: `SHORTCUTS` mit `id`, `label`, `group`, `scope` (`global`, `pianoRoll`, `playlist`, `channelRack`, `mixer`) und `keys` (`mod` = Cmd auf macOS, Strg sonst; `ctrl` = echte Control-Taste). Eine Quelle für alles: `matches(e, id)` für die Tastenbehandlung, `kbd(id)` / `kbdAll(id)` für Kbd-Hinweise in Tooltips, Menüs (`ContextMenuShortcut`, `DropdownMenuShortcut`), Kommandozeile und Übersicht. Globale Einträge führen den Befehl mit derselben id aus `shell/commands.tsx` aus; ein neues globales Kürzel braucht also nur einen Eintrag im Register und einen Befehl.

**Regeln** (`AppShell`):
- Leertaste: eigener `keydown`/`keyup`-Listener in der Capture-Phase auf `window` mit `preventDefault` und `stopPropagation`, damit kein fokussierter Knopf, Toggle, Tab, Slider oder Menüpunkt sie bekommt und nichts scrollt. Wiederholungen (`e.repeat`) zählen nicht. Ausnahme: Textfelder (`isTextInput`) und offene Dialoge mit Textfeld.
- Alle anderen globalen Kürzel: Bubble-Phase, Ereignisse mit `defaultPrevented` werden ignoriert (Editoren behandeln ihre Kürzel selbst und rufen `preventDefault`). In Textfeldern feuern nur Einträge mit `whileTyping` (Speichern, Speichern unter, Kommandozeile) und Escape. Einzelne Buchstaben ohne Modifier gehen nicht an die Shell, solange ein Menü, eine Liste oder ein Dialog den Fokus hat (Type-ahead).
- Editor-Kürzel wirken nur im fokussierten Editor (`data-editor` am Wurzel-div; `focusedEditor()`). Strg/Cmd +/−/0 zoomt den fokussierten (sonst den aktiven) Editor über `registerEditorZoom`, nicht die Seite.
- Rückfragen laufen über `confirmAction()` (`shell/ConfirmDialog.tsx`, Promise, Abbrechen hat den Fokus). „Neues Projekt“, „Öffnen“ und „Demo laden“ fragen über `confirmDiscard()` nach, wenn `hasUnsavedChanges()` (Vergleich mit dem zuletzt gespeicherten oder geöffneten Stand in `project-files.ts`) zutrifft.
- Kein natives Tauri-Menü: Die Webview bekommt Cmd+S usw. selbst (`preventDefault` verhindert den Browser-Standard), ein Menü mit denselben Accelerators würde doppelt auslösen. Cmd+N belegt nur Chrome im Browser selbst.

**Wichtigste Kürzel**: Strg/Cmd+S Speichern, +Umschalt Speichern unter, Strg/Cmd+O Öffnen, Strg/Cmd+N Neu, Strg/Cmd+E WAV, Strg/Cmd+Z / Umschalt+Z / Y, Leertaste Play/Pause, Pos1 Stopp und zum Anfang, R Aufnahme scharf, Ctrl+M Metronom (M bleibt den Editoren), L Pattern/Song, F5 bis F9 Ansichten und KI, Strg/Cmd+K Kommandozeile, Strg/Cmd+L KI-Eingabe, Strg/Cmd+I KI an der Auswahl, Strg/Cmd+/ oder ? Übersicht. Die vollständige Liste zeigt der Dialog `shell/ShortcutsDialog.tsx` (Gruppen, Suche; erreichbar über Strg/Cmd+/, ?, die Kommandozeile, das Projektmenü und den Tastatur-Knopf in der Leiste links).

**Kontextmenüs**: shadcn `ContextMenu`, auf Canvas-Editoren ein `DropdownMenu` an einem unsichtbaren Anker an der Mausposition (`pianoroll/NoteMenu.tsx`, `playlist/PlaylistMenu.tsx`, `channelrack/StepMenu.tsx`). KI-Einträge mit Sparkles stehen oben, Löschen unten mit `variant="destructive"`, Kbd-Hinweise aus dem Register, `onCloseAutoFocus` gibt den Fokus an den Editor zurück. Einheitliche Geste in Piano Roll, Playlist und Step-Zeilen: Rechtsklick und Ziehen löscht wie in FL, ein Rechtsklick ohne Bewegung (höchstens 4 px, kein weiteres Ziel) öffnet beim Loslassen das Menü und wählt das Ziel aus, statt es zu löschen. Alt+Rechtsklick öffnet in der Piano Roll weiter direkt das KI-Menü, Automationspunkte löscht Rechtsklick weiter direkt. Weitere Menüs: Projektname, BPM (Tippen, Halbieren, Verdoppeln, Werte), Pattern-Auswahl in der Kopfleiste, Lineal der Playlist, Spurköpfe, Pattern-Liste, leere Fläche im Channel Rack, FX-Slots, Fader und Knobs („Auf Standard zurücksetzen“, „Automation-Clip erstellen“), Nachrichten und Lauf-Karten im KI-Chat (Kopieren, Erneut senden, Rückgängig).

**Projektname**: Doppelklick auf den Namen in der Kopfleiste, „Umbenennen …“ im Projektmenü, Rechtsklick oder die Kommandozeile machen ihn inline editierbar (Enter speichert, Escape bricht ab, leer behält den alten Namen; ein Undo-Schritt). Der Speichern-Dialog schlägt den Namen als Dateinamen vor, ein geöffnetes Projekt ohne Namen übernimmt den Dateinamen. `document.title` und in Tauri der Fenstertitel zeigen „Name · Synth Studio“ (Capability `core:window:allow-set-title`).

Channel Rack, Piano Roll und Playlist siehe "Editoren und Musik-Funktionen".

Drag and Drop aus dem Browser: MIME-Typ `INSTRUMENT_DRAG_TYPE` mit JSON `{ instrumentId, pad? }`.

## Plattform (`src/lib/platform.ts`)

`isTauri()`. `saveFile(data, name, filters)`: Tauri Speichern-Dialog plus `plugin-fs`, Browser Download. `openFile('text' | 'bytes', filters)`: Tauri Öffnen-Dialog, Browser Datei-Input. Im Browser löst `openFile` auch ohne `cancel`-Event mit `null` auf: Kommt der Fokus ins Fenster zurück und ist nach 500 ms keine Datei gewählt, gilt der Dialog als abgebrochen. `getStoredCredential()` / `setApiKey(key)`: API-Key oder Setup-Token, Tauri über die Rust-Commands (Datei `api_key` im App-Config-Verzeichnis, Rechte 0600, Rückfall auf `ANTHROPIC_API_KEY`, dann `CLAUDE_CODE_OAUTH_TOKEN`), im Browser `localStorage` (nur für die Entwicklung). Das Ergebnis nennt die Herkunft (`file`, `env` mit Variablenname, `local`). Ein Wert aus der Umgebung lässt sich in der App nicht löschen, die Einstellungen zeigen dann einen Hinweis statt „Key entfernen“. `nativeFetch` ist ein `fetch` über den Rust-Command `anthropic_fetch` für das Setup-Token (siehe KI-Assistent).

Tauri-Capabilities (`src-tauri/capabilities/default.json`): `core:default`, `core:window:allow-set-title`, `dialog:allow-open`, `dialog:allow-save`, `fs:allow-read-file`, `fs:allow-write-file`, `fs:allow-read-text-file`, `fs:allow-write-text-file`, ohne Pfad-Scope. Lesen und Schreiben klappt nur für Pfade, die der Dialog in dieser Sitzung geliefert hat. CSP ist `null`, damit die Webview die Anthropic-API direkt aufrufen kann.

## Debugging

Im Dev-Modus hängt `window.__studio = { store, engine, windows, exportWav }` am Fenster, z. B. `__studio.store.getState().addNote(...)` oder `__studio.engine.mixer.meter('master')`.

## Bekannte Grenzen

- Slide und Feintonhöhe verschieben die Tonhöhe per Abspielgeschwindigkeit, also mit leicht verändertem Klang und Tempo des Puffers. Slides wirken nur innerhalb eines Patterns und nicht bei Pad-Instrumenten. Echtes Portamento oder Monophonie mit Legato (ohne neuen Anschlag) bräuchte Rendering im Instrument.
- Ein Puffer eines `usesDuration`-Instruments spielt seinen gerenderten Ausklang voll aus; eine Note kürzer als 0,05 s wird auf das Cache-Raster gerundet.
- Automation tastet live und im Export dieselbe Funktion ab (`scheduleAutomation` in `events.ts`, Raster 1/4 Step plus jeder Punkt, lineare Rampen). `sync()` überschreibt automatisierte Werte, sobald sich die betroffene Spur im Projekt ändert.
- Der Abspielkopf berücksichtigt `MixerGraph.latency` noch nicht und läuft mit Autotune und Limiter 25 bis 35 ms vor (der Aufnahme-Offset und das Metronom berücksichtigen sie). Eine Änderung der Ausgleichsverzögerung gleitet in 12 ms und kann kurz leiern.
- `exportProjectWav()` in `project-files.ts` meldet `failed` (fehlende Noten) noch nicht in der UI.
- Die Referenzpegel brauchen beim ersten Einsatz eines Instruments einige Renderjobs (danach `localStorage`).

## Editoren und Musik-Funktionen

### `src/lib/music/` (reine Funktionen, `import { … } from '@/lib/music'`)

Notenoperationen arbeiten auf `NoteLike = Omit<Note, 'id'> & { id?: string }`: Noten mit `id` sind geänderte bestehende Noten, Noten ohne `id` sind neu, fehlende IDs wurden entfernt. Zufall nimmt immer einen Seed. Über den Store anwenden: `applyNoteOp(patternId, channelId, op, noteIds?)` mit einem serialisierbaren `NoteOp` (`{ type: 'quantize', grid: 24, strength: 0.8 }` usw.), das passt direkt als KI-Tool.

| Datei | Funktion |
|---|---|
| `theory.ts` | `NOTE_NAMES`, `noteName(midi) → 'C4'`, `parseNote('F#3') → midi \| null`, `pitchClass`, `isBlackKey` |
| | `SCALES: {id, name, steps}[]`, `getScale(id)`, `inScale(midi, root, scaleId)`, `snapMidiToScale(midi, root, scaleId)`, `scaleNotes(root, scaleId, lo, hi)` |
| | `CHORDS: {id, name, intervals}[]` (maj, min, dim, aug, sus2, sus4, 5, 6, m6, 7, maj7, m7, mMaj7, m7b5, dim7, 7sus4, add9, madd9, 9, maj9, m9, 11, m11, 13), `getChord(id)`, `chordNotes(rootMidi, chordId, inversion?, topDown?) → midi[]`, `diatonicChord(root, scaleId, degree, size?, octave?) → midi[]`, `detectChord(midis) → 'Am7' \| null` |
| `grid.ts` | `GRIDS: {id, name, ticks}[]` (Takt, 1/2 bis 1/32, Triolen, Aus = 0), `gridTicks(id)`, `snapTick(tick, grid)`, `floorTick(tick, grid)`, `rng(seed) → () => [0,1)` |
| `ops.ts` | `quantize(notes, {grid, strength?, ends?})`, `arpeggiate(notes, {rate, direction?: 'up'\|'down'\|'upDown'\|'downUp'\|'random'\|'asPlayed', octaves?, gate?, seed?})`, `strum(notes, {spread, direction?: 'up'\|'down'\|'alternate', velocityFalloff?, keepEnds?})`, `flam(notes, {offset, velocity?, count?})`, `chop(notes, {size, gate?})`, `randomize(notes, {seed, velocity?, timing?, pan?, length?})`, `transpose(notes, semitones, lo?, hi?)`, `legato(notes, gap?)`, `sliceAt(notes, tick)`, `duplicate(notes, grid) → nur die Kopien`, `shift(notes, ticks, semitones?)`, `snapToScale(notes, root, scaleId)`, `reverse(notes)`, `scaleVelocity(notes, factor, offset?)`, `stampChord(rootMidi, chordId, {start, length, velocity?, inversion?, topDown?, pan?})`, `groupChords(notes, tolerance?)`, `notesInRange(notes, from, to)`, `applyNoteOp(notes, op)` |
| `steps.ts` | `fillSteps(steps, every, offset?, replace?)`, `rotateSteps(steps, by)`, `invertSteps(steps)`, `euclidSteps(steps, hits, rotation?)` |

`NoteOp`-Typen: `quantize`, `arpeggiate`, `strum`, `flam`, `chop`, `randomize`, `transpose {semitones}`, `legato {gap?}`, `slice {tick}`, `shift {ticks, semitones?}`, `snapToScale {root, scale}`, `reverse`, `scaleVelocity {factor, offset?}`, `setVelocity {velocity}`, `mute {mute}`, `slide {slide}`.

### Channel Rack (`src/components/channelrack/`)

`ChannelRack.tsx` (Zeilen, Step-Malen, Abspiel-Highlight per DOM-Attribut ohne React-Render), `PatternBar.tsx` (Pattern wählen, neu, klonen, umbenennen, löschen, Steps 16/32/64), `StepGraph.tsx` (Graph-Editor Velocity, Pan, Tonhöhe, Fein; Ziehen malt, Alt setzt zurück, ein Undo-Schritt pro Geste), `ChannelMenu.tsx` (Rechtsklick auf den Channel-Namen), `ChannelOptions.tsx` (Klick auf den Namen: Klang, Optionen, Seed, Swing-Anteil, Cut-Gruppe, Mono), `nav.ts` (`openInPianoRoll(channelId)`). Steps: Linksklick schaltet, Rechtsklick ohne Bewegung öffnet das Step-Menü (Füllen, Schieben, Invertieren, Leeren), Rechtsklick-Ziehen löscht, Ziehen malt über mehrere Steps. Channel-Namen per Drag umsortieren, Doppelklick öffnet die Piano Roll. Tasten bei fokussiertem Rack: Pfeil hoch/runter wählt Channel (mit Alt verschiebt ihn), Umschalt+Pfeil links/rechts rotiert die Steps, Alt+Entf leert, Strg/Cmd+D klont, Entf löscht nach Rückfrage, Eingabe öffnet die Piano Roll. KI-Einstiege: oben im Channel-Menü „Mit KI bearbeiten …“, „Pattern für diesen Sound erzeugen“ und „Klang passend machen“ (Scope `channel`), in der PatternBar „✦ Pattern mit KI …“ (Scope `pattern`), Strg/Cmd+I öffnet das Inline-Prompt für den ausgewählten Channel; die gemeinsamen Bausteine (`AiMenu`, `AiMenuButton`, `openInlineAt`, `isAiShortcut`) liegen in `pianoroll/AiMenu.tsx`. Bedienung nach dem Umbau auf shadcn: Jede Zeile zeigt Mute/Solo als Toggle, Lautstärke und Panorama als kleine Knobs mit Tooltip und die Mixer-Spur als Badge mit Auswahl. Das Kontextmenü am Namen gruppiert KI, Öffnen, die Untermenüs „Steps“ und „Channel“ und zuletzt Löschen; die Optionen öffnen als Popover, und „Channel“ oben öffnet eine Instrumentensuche (`AddChannel.tsx`). Die Pattern-Wahl selbst sitzt in der Kopfleiste, die PatternBar zeigt nur Name, Steps, KI und ⋯ (Umbenennen, Klonen, Löschen).

### Piano Roll (`src/components/pianoroll/`)

`PianoRoll.tsx` (Werkzeugleiste, Maus und Tasten), `state.ts` (Ansicht, Geometrie, Treffer, Drag-Vorschau in Refs), `draw.ts` (Canvas: Tastatur, Lineal, Raster, Noten, Ghosts, Lanes; eigenes Canvas für den Abspielkopf), `ToolsMenu.tsx` (Dialoge für Quantisieren, Arpeggiator, Strum, Flam, Chop, Randomize, Transponieren, Legato, Umkehren, Skala, Slide, Stumm, Velocity), `clipboard.ts`. Bearbeitet `selectedChannelId` (Auswahl oben in der Leiste) im aktuellen Pattern. Pad-Instrumente zeigen Pads als Zeilen. Werkzeuge: Stift P, Pinsel B, Auswahl E, Löschen D, Stumm T, Schnitt C, Slide S. Tasten nur bei fokussiertem Fenster: Entf, Strg/Cmd+A/C/X/V, Strg/Cmd+D oder B dupliziert, Pfeil hoch/runter transponiert (Umschalt = Oktave), Pfeil links/rechts verschiebt um ein Raster (Umschalt = Takt), Alt+M stumm, Ctrl+Q quantisiert. Jede Geste ist eine Store-Aktion beim Loslassen. Snap, Skala und Lane leben nur in der Komponente. Die Notenauswahl wird in `useSession.noteSelection` gespiegelt (beim Wechsel von Pattern oder Channel geleert); setzt jemand anderes (die KI) sie, übernimmt die Piano Roll die Noten des gezeigten Channels und scrollt sie ins Bild. KI-Einstiege: Knopf „✦ KI“ in der Werkzeugleiste, Alt+Rechtsklick ins Raster (Rechtsklick ohne Bewegung öffnet das Notenmenü, Rechtsklick-Ziehen löscht) und Strg/Cmd+I mit Auswahl Scope `notes` (Mit KI bearbeiten, Variieren, Humanisieren, Harmonie dazu), ohne Auswahl Scope `channel` bzw. `pattern`. Die Werkzeugleiste hat zwei Ebenen: vorn Werkzeuge als Icon-Gruppe mit Tooltip und Kürzel, Raster, Zoom, Channel-Auswahl, „Werkzeuge“ (Notenwerkzeuge als Dropdown mit Untermenüs und Popover-Formularen) und KI; Lane, Ghosts, Slide, Skala, Snap to Scale und Akkord liegen im ⋯-Menü. Ohne Noten liegt über dem Raster eine Hinweiskarte, bei einem Step-Channel mit dem Hinweis auf das Channel Rack und einem KI-Knopf.

### Playlist (`src/components/playlist/`)

`Playlist.tsx` (Kopfzeile, Tasten), `Arrangement.tsx` (Lineal, Spurköpfe, Raster, alle Gesten), `draw.ts`, `Picker.tsx` (Patterns und Audio-Assets zum Hineinziehen), `AutomationMenu.tsx` (Ziele: Mixer- und Channel-Volume/Pan, FX-Parameter), `automationTargets.ts`, `peaks.ts` (Wellenform-Cache), `preview.ts` (Mini-Vorschau), `view.ts` (Werkzeug, Raster, Zoom, Auswahl). Clips ziehen, rechts verlängern (wiederholt das Pattern), links kürzen (`offset`), Rechtsklick ohne Bewegung öffnet das Clip- bzw. Flächenmenü (`PlaylistMenu.tsx`), Rechtsklick-Ziehen löscht, Umschalt+Ziehen kopiert, Strg/Cmd+D oder B dupliziert, Strg/Cmd+C/X/V über `clipboard.ts`, Pfeile verschieben (Umschalt = Takt, hoch/runter = Spur), M schaltet stumm; die Befehle liegen in `edit.ts`. Lineal: Klick springt, Ziehen setzt den Loop, Rechtsklick öffnet das Lineal-Menü (Abspielposition, Loop setzen oder aufheben). Doppelklick auf einen Pattern-Clip öffnet das Pattern im Channel Rack. Automationspunkte: Klick fügt ein, Ziehen verschiebt, Rechtsklick löscht. Die Clip-Auswahl in `view.ts` ist in beide Richtungen mit `useSession.clipSelection` verbunden; KI-Einstiege über den Knopf „✦ KI“ und Strg/Cmd+I: mit Auswahl Scope `clips` (Mit KI bearbeiten, Arrangement fortsetzen), ohne Auswahl Scope `project` (Arrangement aus den Patterns bauen). Bedienung nach dem Umbau auf shadcn: Die Werkzeugleiste zeigt die Werkzeuge als Icon-Gruppe mit Tooltip und Kürzel, Raster, Automation (Such-Menü mit Gruppen Mixer, Channels, Effekte) und KI; Zoom, Spurhöhe und „Loop aufheben“ liegen im ⋯-Menü. Automation-Clips tragen den Klartextnamen des Ziels („Master · Lautstärke“, live aus `paramInfo`), Spurköpfe haben Mute/Solo als `ChannelToggle` (Solo schaltet die anderen Spuren stumm) und ein Kontextmenü, die Pattern-Liste links ein Kontextmenü mit Umbenennen, Klonen und Löschen.

## KI und Beat-Generator

### Undo-Bündel

`useStudio.getState().batch(label, fn)` führt mehrere Aktionen als **einen** Undo-Schritt aus. `fn` muss synchron sein, ein Promise wird abgelehnt. Wirft `fn`, wird der Stand vor dem Batch wiederhergestellt, ohne Undo-Eintrag. Verschachtelte Aufrufe hängen sich an den äußeren an. Lädt `fn` ein Projekt (`loadSeq` zählt `loadProject`/`newProject`), entsteht kein Schritt.

### Beat-Generator (`src/lib/beatgen/`, UI `src/components/beatgen/`)

Genres (`GENRES`): Trap, Boom-Bap, Lofi, House, Deep House, Techno, Hardtechno/Industrial, Drum'n'Bass, Breakbeat, Reggaeton/Dembow, Afrobeats, Hardstyle, Synthwave, Pop, Chiptune, Eurodance. Jedes Profil in `genres.ts` legt fest: BPM-Bereich, Swing, Taktart, Drum-Spuren als Zeichenketten mit Wahrscheinlichkeiten (`X` Akzent, `x` Schlag, `o` optional, `g` Ghost), Rolls und Triolen, Bass-, Akkord- und Melodie-Stil, Vorrat an Akkordfolgen (Stufen), Instrumente aus dem Manifest mit Pads und Optionen, Arrangement und Mix-Vorschlag. Die Musiktheorie liegt in `theory.ts` (Skalen, diatonische Akkorde, Voicings), der Zufall in `rng.ts`.

Vertrag in `types.ts`:

```ts
generateBeat(spec: BeatSpec, seed: number, manifest = getManifest()): BeatPlan   // rein, deterministisch, läuft auch in Node
applyBeatPlan(plan: BeatPlan, opts?: ApplyOptions): ApplyResult                 // synchron, ein Undo-Schritt, Manifest muss geladen sein
```

`BeatSpec`: Genre, Tonart, Skala, BPM, Komplexität 0..1, Takte, Abschnitte (Intro/Verse/Build/Drop/Break/Outro), Teile an oder aus, Seed pro Teil (Würfel pro Spur), Instrumentvorgaben.
`applyBeatPlan`: Bei Drums bekommt jedes Pad einen eigenen Channel. Passende vorhandene Channels werden wiederverwendet (`reuseChannels`). Dazu kommen neue Patterns, Tempo, Swing und Taktart. Im Modus `song` werden Clips in die Playlist gelegt. Die Gruppen Drums, Kick, Bass und Musik werden auf freie Inserts geroutet. Effekte und Sidechain kommen nur dazu, wenn `getFx(type)` zur Laufzeit existiert. Sonst werden sie übersprungen und im `summary` genannt.
Die Musiktheorie ist geprüft: Der Bass folgt den Akkord-Grundtönen, die Melodie nutzt nur Skalentöne, alle Noten liegen im Tonumfang des Instruments, Optionen laufen über `resolveOptions`.
Vorhören im Dialog: Der Plan wird angewendet und im Pattern-Modus abgespielt. „Stoppen“ macht genau diesen Undo-Schritt rückgängig, „Einsetzen“ während der Vorschau behält ihn.
Die UI (`components/beatgen/BeatGenerator.tsx`) ist reiner Dialog-Inhalt ohne Rahmen und läuft auch in einem beliebigen Container: oben das Genre-Grid (16 Karten mit Farbpunkt und BPM), Tonart, Tempo (`TempoControl`) und Takte, darunter „Erweitert“ (Komplexität, Abschnitte, Seed, Teile mit Würfeln). Die feste Fußleiste hat Vorhören, „Mit KI verfeinern“, „Song arrangieren“ und „Einsetzen“; ausgegraute Knöpfe nennen den Grund im Tooltip, nach dem Einsetzen meldet ein Toast das Ergebnis mit „Abspielen“ und „Rückgängig“.

### KI-Assistent (`src/lib/ai/`, UI `src/components/ai/`, Seitenleiste F8)

AI-native heißt hier: Die KI sieht immer, was der Nutzer gerade sieht und ausgewählt hat, sie ist von überall mit einem Tastendruck erreichbar (Seitenleiste, Cmd/Strg+K, Cmd/Strg+I, KI-Einträge in jedem Editor), sie handelt standardmäßig sofort, und jeder Lauf lässt sich als Ganzes zurücknehmen.

- Einstieg von überall: `askAi(text, scope?)` in `ask.ts` öffnet die Seitenleiste und ruft `sendMessage(project.id, text, { scope, label? })`. `AiScope` und der UI-Store `useAiUi` (Seitenleiste, Kommandozeile, Inline-Prompt) liegen in `ui.ts`.
- Kontext: `context.ts` baut bei jeder Nachricht einen Block `<studio_context>` (aktuelles Pattern, Channel, markierte Noten aus `useSession.noteSelection`, Clips aus `clipSelection`, Mixer-Spur, Transport, bei gesetztem Scope „Der Auftrag bezieht sich auf: …“). Er geht als eigener text-Block vor den Nutzertext in die API-Nachricht, nicht in den System-Prompt (Cache bleibt stabil). Im Chat steht nur der Text mit `scopeLabel`.
- Freigabe (`settings.ts`): `approvalMode` `auto` (Standard, ändernde Tools laufen sofort) oder `ask` (Karte mit „Erlauben“, „Immer erlauben“, „Ablehnen“). `alwaysAllow` hält dauerhaft erlaubte Tools, `decide(id, 'allow-always')` setzt es. `needsApproval(name, mutating)` entscheidet.
- Läufe (`runs.ts`): `startRun`/`trackStep`/`finishRun` zählen die Undo-Schritte eines Laufs und sammeln die `summary` der Tools. Der letzte Assistant-Eintrag bekommt `run: { id, steps, changes }`. `revertRun(key, runId)` nimmt genau diese Schritte zurück, aber nur solange niemand danach weitere Undo-Schritte erzeugt hat (`revertProblem` nennt den Grund).
- Hören: `analyze_mix` (`tools/listen.ts`) rendert über `exportWav` eine gekürzte Kopie (Standard 16 Takte, höchstens 30 s) und misst mit `analysis.ts` Peak, True Peak (4-fach), RMS, Crest, LUFS nach BS.1770 mit Gating, Korrelation und Breite, Clipping und sechs Spektralbänder, mit Bewertung in Worten. `tracks` misst bis zu vier Spuren solo an einer Projektkopie.
- Auswahl: `select` markiert Noten, Clips, Channel oder Mixer-Spur in der Oberfläche (nur Session, kein Undo), `get_selection` liest sie ausführlich.
- Verlauf pro Projekt in `localStorage` (`synth-studio:chat:<projectId>`, letzte 100 Einträge, gekürzte und weiter gültige API-History über `trimHistory`), beim Projektwechsel wiederhergestellt.

- `agent.ts`: manuelle Tool-Schleife mit `@anthropic-ai/sdk`, im Webview mit `dangerouslyAllowBrowser`, Anmeldung aus `getCredential()`. Modell wählbar (`settings.ts`: Haiku 5.5, Sonnet 5.5, Opus 5.5, Standard Opus), `thinking: adaptive`, `output_config.effort` (low/medium/high, Einstellungen), Streaming über `client.beta.messages.stream`, Beta `server-side-fallback-2026-07-01` mit `fallbacks: "default"`, `tool_choice: auto`, `stop_reason` wird geprüft (refusal, max_tokens). Die volle `content` geht unverändert in den Verlauf, alle `tool_result` einer Runde in einer user-Nachricht.
- Anmeldung (`credentials.ts`): API-Key (`sk-ant-api…`) oder Setup-Token des Claude-Abos (`sk-ant-oat…` aus `claude setup-token`). Beides liegt am selben Ort (Tauri: Datei `api_key` im App-Config-Verzeichnis mit 0600, Befehl `get_credential`, Umgebung `ANTHROPIC_API_KEY`, dann `CLAUDE_CODE_OAUTH_TOKEN`; Browser: localStorage), die Art ergibt sich aus dem Präfix. `normalizeCredential` räumt eingefügte Werte auf (Leerzeichen, Umbrüche, Anführungszeichen, `export X=`, `Bearer`). Mit Setup-Token baut `createClient` den SDK-Client mit `authToken`, ein eigener `fetch` entfernt `x-api-key` und führt `anthropic-beta: oauth-2025-04-20` mit den Betas der Anfrage zusammen, und der erste System-Block ist wörtlich die Claude-Code-Identitätszeile. In der Desktop-App läuft dieser Aufruf über den Rust-Befehl `anthropic_fetch` (reqwest, Body in Stücken über einen Tauri-`Channel`, Abbruch mit `anthropic_fetch_cancel`, nur `https://api.anthropic.com/`), damit weder CORS noch das `Origin` des Webviews mitspielen; im Browser geht er direkt. Lehnt Anthropic das Token ab (400 „third-party apps …“) oder ist es ungültig (401), gibt es keinen neuen Versuch, sondern eine Meldung mit „API-Key eintragen“. „Verbindung testen“ in den Einstellungen schickt `testConnection` (max_tokens 8).
- `prompt.ts`: stabiler System-Prompt mit Rolle, Datenmodell, Notation, Instrumentkatalog aus dem Manifest und Genre-Liste, mit Cache-Breakpoint. Das Projekt selbst kommt nur über Lese-Tools.
- Prompt-Caching: Reihenfolge Tools, System, Verlauf, alle drei byte-stabil (feste Tool-Reihenfolge, System-Blöcke pro Manifest gecacht, Verlauf nur angehängt, wechselnder UI-Kontext steht in der Nutzernachricht). Drei Breakpoints: letztes Tool und letzter System-Block mit `ttl: '1h'` (Pausen zwischen Aufträgen sind in einer DAW oft länger als 5 Minuten), dazu das automatische `cache_control` auf dem Verlauf mit 5 Minuten für die Runden eines Laufs. Jeder Lauf summiert `usage` (Feld `usage` am letzten Assistant-Eintrag); die Lauf-Karte zeigt „N Tokens gelesen, X % aus dem Cache“, die Konsole `[ki] …`. Lehnt die API die strict-Schemata als zu groß ab, schaltet `disableStrictTools()` strict dauerhaft ab (localStorage) und wiederholt die Anfrage sofort. Ein Modellwechsel beginnt einen neuen Cache.
- `chat.ts`: Verlauf pro `project.id` im Speicher, dazu offene Freigaben. Ein Projektwechsel bricht den laufenden Auftrag ab und lehnt offene Freigaben ab. `agent.ts` wiederholt bei 429, 5xx/529 und Verbindungsfehlern bis zu dreimal mit Backoff. Grenzen der Tools in `notation.ts` (2000 Noten pro Aufruf, 5000 pro Channel und Pattern, Noten bis Takt 64, Clips bis Takt 1000). `settings.ts`: Effort und Key-Status.
- Tools (`tools/`):
  - lesend: `get_project` (mit Tonart), `get_pattern`, `get_selection`, `list_instruments`, `list_effects`, `analyze_mix`, `select`, `play`, `stop`, `prepare_recording`, `analyze_vocal`
  - ändernd: `set_tempo_swing`, `add_channel`, `update_channel`, `remove_channel`, `create_pattern`, `set_steps`, `write_notes`, `arrange`, `mixer`, `add_effect`, `set_effect_params`, `master` (`applyMasteringChain`, ein erneuter Aufruf ersetzt die eigene Kette), `generate_beat`, `apply_music_tool` (über `src/lib/music`), `setup_vocals`, `set_autotune`, `set_project_key`
  - Gesang (`tools/vocals.ts`): `setup_vocals { style, key?, scale?, track_name? }` ruft `setupVocalTrack`; `set_autotune` stellt Stärke 0..100 oder Retune-ms, Tonart und Harmonien (Halbtöne, bis 3) ein und legt den Effekt an, falls er fehlt; `set_project_key { root, scale }`. `prepare_recording { bar?, bars?, count_in?, loop?, track? }` setzt nur Song-Modus, Position, Loop und Vorzähler (`prepareRecording`), öffnet kein Mikrofon und startet nichts: Die ToolCard zeigt darunter `RecordNowButton` („Aufnahme starten“, ruft `startRecording`). Die KI startet nie selbst eine Aufnahme. `analyze_vocal { clip? }` wertet den letzten Take (oder einen Audio-Clip) mit `vocal-analysis.ts` aus: Peak, RMS, Clipping, Tonhöhe per YIN, Anteil Töne in der Tonart, mittlere Abweichung in Cent, geschätzte Tonart, Stil-Empfehlung.

  Effekttypen kommen zur Laufzeit aus `listFx()`. Eingaben werden vor der Ausführung lokal geprüft. Wegen der API-Grenze für strict-Schemas (Anzahl der Union-Parameter) bekommen nur die wichtigsten Tools `strict: true`, siehe `STRICT_PRIORITY` in `tools/index.ts`.
- Im Modus `ask` erscheinen ändernde Tools als Karte, ab zwei Karten auch „Alle erlauben“. Jeder ausgeführte Aufruf läuft in `batch()` und ist damit ein Undo-Schritt. Abgelehnte Aufrufe gehen als `is_error` zurück. Der Abbrechen-Knopf beendet Stream und offene Freigaben.

### Musikalisches Handwerk und Seed

Ziel: weniger generische Musik. Auf den 5.5-Modellen lassen sich `temperature`, `top_p` und `top_k` nicht setzen, Abwechslung kommt deshalb aus Seed, Brief und Code-Werkzeugen.

- Wissensblock (`src/lib/ai/craft.ts`, `CRAFT`, englisch, rund 4400 Tokens): Harmonie und Stimmführung, Melodie und Hook, Rhythmus und Groove (Swing-Prozente, Humanize in ms), Form mit Taktzahlen, Übergänge, Arrangement und Energie, Genre-Karten, Anti-Generik-Checkliste und die Arbeitsmethode (plan_song, mindestens zwei Optionen abwägen und begründet wählen, Teile schreiben, `analyze_song` und `analyze_mix`, eine Überarbeitungsrunde). Faustwerte sind als „rule of thumb“ markiert. `buildSystem` setzt ihn als zweiten System-Block nach der Rolle und vor den Katalog-Block mit dem Breakpoint, er wird also mitgecacht, ohne eigenen Breakpoint. Mit Setup-Token steht die Identitätszeile weiter zuerst.
- Seed-Modell (`src/lib/music/seed.ts`): `mulberry32` mit `deriveSeed(seed, dimension)` aus `beatgen/rng.ts`, je Dimension ein eigener Strom (`DIMENSIONS`: genre, key, mode, tempo, swing, progression, colorChords, form, hookArchetype, drumVariant, instruments, humanize, transitions, signatureMoves). Ein Lock oder ein Neuwürfeln (`salts`) ändert nur seine Dimension. `rollBrief(seed, { genre, mood, reference, locks, surprise, salts, catalog })` würfelt gewichtet aus Genre-Karten (eigene für pop, rock, trap, house, techno, hardtechno, lofi, synthwave, rnb, dnb, ambient, die übrigen aus den Beat-Generator-Profilen) einen `SongBrief`; `surprise` (low/medium/high) verflacht die Gewichte zugunsten seltener Optionen. Instrumente werden nur aus dem geladenen Katalog vorgeschlagen. `formatBrief` ist das Tool-Ergebnis, `briefLine` die Kontextzeile, `parseSongBrief` prüft gespeicherte Briefs.
- Speicherung: `project.songBrief` (optional, `setSongBrief` im Project-Slice, `parseProject` normalisiert, alte Dateien laden ohne Brief). `generate_beat` nimmt ohne eigenen Seed den Seed des Briefs.
- Einstellungen (`src/lib/ai/creative.ts`, UI `components/ai/CreativeSettings.tsx` im KI-Einstellungsdialog, Abschnitt „Kreativität“): Modus „Zufällig“ (neuer Seed pro plan_song), „Fester Seed“ (Zahlenfeld, Würfel, Kopieren) oder „Aus“ (plan_song würfelt nichts, die KI plant nur nach Anweisung), dazu „Überraschung“. localStorage `synth-studio:ai-seed-mode`, `synth-studio:ai-seed`, `synth-studio:ai-surprise`. Der Brief geht nie in den System-Prompt, sondern als Tool-Ergebnis und als Zeile „Song-Brief …“ im `<studio_context>`.
- Reine Musikfunktionen mit Tests: `harmony.ts` (Akkordsymbole und Stufen parsen, Voicings close/open/spread, Stimmführung mit minimaler Bewegung, Rhythmus-Raster, Basslinien), `rhythm.ts` (Bjorklund, Genre-Drumreihen aus den Beat-Generator-Vorlagen, Fills, Humanize mit Kick und Snare auf dem Raster, Swing), `motif.ts` (diatonische Motivvarianten), `analyze.ts` (Song flach rechnen und gegen die Checkliste messen).
- Tools (`tools/compose.ts`, ändernde mit `summary`, jeder Aufruf ein `batch()`): `plan_song { genre?, mood?, reference?, seed: 'random'|Zahl|null, locks?, reroll?, apply }`, `expand_chords { channel, pattern?, progression, key?, rhythm, voicing, octave?, voice_leading, bars_per_chord?, start_bar?, velocity?, mode }`, `make_bassline { channel, pattern?, progression | from_chords_channel, style (root, octaves, walking, syncopated, 808-glide, offbeat), key?, avoid_kick, … }`, `drum_pattern { pattern?, genre, variant?, density?, bars?, add_missing, seed? }`, `euclid { channel, pattern?, hits, steps, rotation?, velocity? }`, `drum_fill { pattern?, length (1b, 2b, 1bar), style (snare-roll, tom-run, stutter, drop-out), bar? }`, `humanize { channel, pattern?, velocity_range, timing_ms, swing?, seed? }`, `apply_swing { percent, pattern?, channel? }`, `transform_motif { channel, pattern?, from_bar?, to_bar?, ops[] (transpose, invert, retrograde, augment, diminish, displace, sequence), key?, place, at_bar? }`, `build_up { drop_bar, bars, intensity, filter_sweep, riser, silence_beat }` und lesend `analyze_song { pattern? }`. Der Startbildschirm hat mit Schlüssel den Knopf „Überrasch mich“ (plan_song mit neuem Seed).
