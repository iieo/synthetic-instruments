# Handbuch: Wie man realistische synthetische Instrumente generiert

Dieses Handbuch bündelt alle praktischen DSP- und Akustik-Erkenntnisse aus dem systematischen Vergleich von 20 echt aufgenommenen CC0-Instrumenten mit ihren synthetischen Gegenstücken, der Überarbeitung von 116 bestehenden Synthese-Modulen sowie der Neuentwicklung von 50 Instrumenten.

Es richtet sich an Entwickler und LLMs, die neue Instrumente für `synthetic-instruments` entwerfen oder bestehende verbessern.

---

## 1. Warum synthetische Instrumente oft „künstlich“ klingen

Das menschliche Ohr erkennt synthetische Klänge selten an einem einzelnen fehlenden Oberton, sondern an fünf übergeordneten Mustern:

1. **Eingefrorener Sustain**: Kein echtes Instrument hält Amplitude, Tonhöhe und Obertonverhältnis konstant. Ohne Mikro-Bewegung (`specFlux < 0.01`) klingt selbst ein komplexes Spektrum wie ein statisches Sample oder eine Testwelle.
2. **Lautstärke ohne Klangfarbenwechsel**: Bei echten Instrumenten ändert ein kräftigerer Anschlag oder stärkerer Luftdruck immer das Spektrum (kürzere Kontaktzeit, härterer Filz, steilere Stoßwelle, mehr Anblasrauschen). Ändert `velocity` nur die Amplitude, wirkt das Instrument beim Spielen sofort „tot“.
3. **Unnatürlicher Tonbeginn (*Attack*)**: Entweder schaltet der Ton zu abrupt auf volle Helligkeit an (harter Klick/Buzz) oder er hat durch Einschwing-Verzögerungen in Feedback-Schleifen eine hörbare Stille am Anfang.
4. **Fehlende physikalische Imperfektionen**: Reale Saiten haben zwei leicht verstimmte Polarisationen, Stäbe/Felle haben entartete Dubletten-Moden, Becken haben breitbandigen Rausch-Shimmer, Räume liefern Frühreflexionen. Perfekte Mathematik (`HNR > 45 dB`, `flatness = 0`) klingt steril.
5. **Einheits-Filter über den gesamten Tonumfang**: Ein fester Tiefpass bei `3–4 kHz` macht tiefe Töne grell und hohe Töne dumpf. Echte Abstrahlung und Register wechseln mit der Tonhöhe.

---

## 2. Die 10 Grundprinzipien guter Klangsynthese

### Prinzip 1: Nichtlineare Velocity-Dynamik *und* Velocity-Helligkeit
- **Amplitude**: Nutze eine nichtlineare Kurve statt `0.4 + 0.6 * v`:
  ```js
  const dyn = 0.03 + 0.97 * vel ** 1.45; // ergibt ~10–12 dB zwischen vel=0.35 und 0.85
  ```
- **Klangfarbe**: Kopple `vel` direkt an die spektrale Öffnung (mindestens `+40 bis +300 Hz` Centroid-Differenz zwischen `vel=0.35` und `vel=0.85`):
  - **Saiten/Tasten**: kürzere Kontaktzeit / härterer Filz / höherer Anregungs-Tiefpass `fc = f0 * (a + b * vel ** 2.2)`.
  - **Streicher**: geringeres `hfLoss` + höherer dynamischer Tiefpass bei höherer Velocity.
  - **Bläser**: höherer Anblasdruck öffnet Lippen-/Rohrblatt-Nichtlinearität und dynamischen Abstrahl-Tiefpass.
  - **Mallets/Drums**: kürzere Hertz-Kontaktzeit + höhere Schlägel-/Fell-Spannung.
  - **Synths**: Velocity steuert Filter-Cutoff, Hüllkurven-Tiefe, FM-Modulator-Index oder Drive.

### Prinzip 2: Zweistufiges Einschwingverhalten (Attack)
- **Gestrichene Instrumente**:
  - Vermeide `smoothstep` bei gleichzeitig vollem Bogendruck — das klemmt die Saite in Haftreibung und erzeugt 40–50 ms Stille!
  - Stattdessen: schneller Haar-Grip (10–16 ms auf ~35–45 % Zielgeschwindigkeit, Bogendruck skaliert mit *momentaner* Geschwindigkeit) + organischer Schwellton (120–300 ms) + kurzes Kolophonium-Anstrichrauschen vor dem Korpus.
- **Blasinstrumente**:
  - Kein harter Druck-Overshoot, der den Ton sofort maximal hell macht. Echte Bläser *blühen auf* (*Bloom*: `earlyCentroid < midCentroid`), über 40–220 ms je nach Instrument und Register.
- **Gezupfte & geschlagene Instrumente**:
  - **Zweistufiges Abklingen (*Prompt → Aftersound*)**: Zuerst ein kurzer, energiereicher, obertonreicher Impuls (hoher Crest-Faktor, 10–18 dB über dem Sustain), danach ein wärmerer, längerer Ausklang.
  - Immer einen kurzen mechanischen Kontakt-Transienten mitmodellieren (Nagel, Plektrum, Fingerkuppe, Hammerfilz-Klopfen, Holz-/Metall-Click).

### Prinzip 3: Lebendiger Sustain durch Mikro-Bewegung
Baue mindestens **zwei** physikalisch motivierte Bewegungsquellen ein:
- **Saiten & Chöre**: Zwei Polarisationen mit `1–4 Cent` Verstimmung und unterschiedlichem Abklingverhältnis (`decayRatio ~ 0.36–0.85`), Unisono-Chöre (Klavier, Mandoline, 12-Saiter, Santoor), sympathische Resonanzsaiten (Harfe, Sitar, Nyckelharpa, Guzheng).
- **Stäbe, Glocken & Membranen**: Entartete Dubletten-Moden (leicht verstimmte Partner-Moden `±0.15–0.8 %` für natürliche Schwebung).
- **Bläser & Orgel**: Langsames 1/f- oder Tiefpass-gefiltertes Wanderrauschen auf Druck (`±1.5–3 %`) und Tonhöhe (`±0.5–3 Cent`), dazu organisches Vibrato (verzögerter Einsatz nach ~150–300 ms, gekoppelt an Tonhöhe **und** Amplitude/Klangfarbe).
- **Elektronik**: Leichter Oszillator-Drift pro Stimme, PWM/Chorus/Detune, langsame Filter- oder Grain-Bewegung.

### Prinzip 4: Schwingungserzeugung und Abstrahlung trennen
Feedback-Schleifen (Wellenleiter, Reed-, Lippen- und Jet-Modelle) reagieren extrem empfindlich auf Filter-Phasenlaufzeiten und Dämpfung — kleine Änderungen ruinieren oft Stimmung oder Ansprache.
- **Bewährte Architektur**:
  1. Die physikalische Feedback-Schleife stabil, selbstschwingend und exakt gestimmt halten.
  2. Die klangliche Ausformung (**Schalltrichter-/Korpus-Formant, Pitch-Tracking-Tiefpass, Register-Dämpfung, Velocity-Bloom-Filter, Raum-Frühreflexionen**) **nach der Schleife** anwenden.

### Prinzip 5: Pitch-Tracking-Filter & Register-Physik
- Ein fester Tiefpass bei `3000 Hz` schneidet bei 100 Hz erst ab H30, bei 1000 Hz aber schon ab H3.
- Binde Abstrahl- und Anregungsfilter an die Grundfrequenz `f0`:
  ```js
  const fc = Math.min(14000, baseHz + track * f0 * (0.4 + 0.6 * vel ** 1.6));
  ```
- Modelliere echte Registerunterschiede:
  - **Klarinette**: Chalumeau (ungerade Obertöne), Kehlregister (warm/dumpf), Clarion (starke gerade Obertöne `H2`/`H4`).
  - **Flöte**: tiefes Register obertonreicher/luftiger, mittleres/hohes Register rein (`H1 + H2`).
  - **Harfe/Klavier**: Zupf-/Anschlagpunkt wandert mit der Lage; tiefe Saiten klingen länger und obertonreicher aus als hohe.

### Prinzip 6: Knotenpunkte & Moden-Cutoffs beachten
- **Anregungspunkt (`beta` / `position`)**:
  - `beta = 0.5` löscht alle geraden Harmonischen (`H2, H4, H6...`) bzw. ungeraden Stabmoden aus! Selbst `beta = 0.47` mit schmalem Impuls drückt `H2` um über 20 dB weg.
  - Realistische Zupf-/Anschlagpunkte liegen meist bei `0.10–0.28` (Gitarre, Bass, Harfe Bass) bzw. mit endlicher Schlägelbreite bei Stäben.
- **Moden-Anzahl bei modalen Modellen**:
  - Pauken, Glocken, Stäbe und Trommeln dürfen nicht bei H4–H5 aufhören. Mindestens bis `j/j11 ≈ 8–9` bzw. `8–14 kHz` im Attack modellieren (mit steilerer Dämpfung der hohen Moden, damit sie im Sustain natürlich abklingen).

### Prinzip 7: Rausch-, Luft- und Metall-Turbulenz nicht vergessen
- **Becken, Hi-Hats, Tamburin, Mbira**: Reine Sinusbänke klingen metallisch-künstlich (`flatness = 0`). Immer einen mehrbandigen, nichtlinear angeregten **breitbandigen Rausch-/Shimmer-Layer** (z. B. Bandpass-gefiltertes Rauschen moduliert durch die Moden-Hüllkurve) beimischen.
- **Bläser**: Gefiltertes Atem-/Jet-Rauschen (Chiff beim Attack, weicher Atem-Halo im Sustain) macht Flöten, Saxophone und Duduk erst greifbar.
- **Streicher**: Bandpass-gefiltertes Kolophonium-Rauschen vor dem Korpus-Resonator.

### Prinzip 8: Subtile Raum-Frühreflexionen (3–4 Taps)
Trockene „Direct-Line“-Synthese hat oft einen zu hohen Crest-Faktor und klingt neben echten Mikrofonaufnahmen flach und steril.
- Ein winziges, deterministisches 3–4-Tap-Early-Reflections-Netzwerk (z. B. `7.3 ms, 13.7 ms, 21.1 ms, 31.4 ms`, je tiefpassgedämpft bei ~3–5 kHz, 10–22 % Wet) kostet < 2 ms Rechenzeit, senkt künstliche Spitzen und verleiht sofort akustische Tiefe.

### Prinzip 9: Stimmung, Inharmonizität & Phasenkompensation
- **Zielgenauigkeit**: `±2 bis ±3 Cent` über den gesamten Tonumfang.
- Bei Wellenleitern muss die **Phasenlaufzeit aller Schleifenfilter** (Tiefpass, DC-Blocker, Allpass) exakt von der Delay-Länge abgezogen werden.
- Bei Saiten mit Inharmonizität (`B`): `B` realistisch klein halten (`~1e-5` bis `3e-4` in der Mitte) und `stretchCents` konservativ wählen — überhöhtes `B` zieht die wahrgenommene Tonhöhe schnell +10 bis +15 Cent zu hoch!
- Bei zwei Polarisationen symmetrisch um `f0` verstimmen (`-d/2` und `+d/2`), niemals einseitig (`0` und `+d`).

### Prinzip 10: Pegelkalibrierung, Headroom & transparenter Soft-Ceiling
- **Ziel-RMS bei `velocity = 0.85`**:
  - Akustische Instrumente: **`-18 bis -26 dB`** (nie `-38 dB`, nie `-8 dB`).
  - Elektronische Synths / Club-Drums: **`-14 bis -22 dB`**.
- **Headroom bei `velocity = 1.0`**: Immer `peak < 0.95` über alle Presets, Voices und Randnoten garantieren!
- **Transparenter Soft-Ceiling** statt hartem Clipping (lässt normales Spiel unter `0.82` komplett linear):
  ```js
  const a = Math.abs(x);
  if (a > 0.82) x = Math.sign(x) * (0.82 + 0.14 * Math.tanh((a - 0.82) / 0.14));
  ```
- **Klickfreie Kanten**: Immer kurzer Fade-In (wenn nicht perkussiv) und sauberer Kosinus-Fade-Out am Pufferende (`x[0] = 0; x[n - 1] = 0`).

---

## 3. DSP-Rezepte nach Instrumentenfamilie

| Familie | Kernmodell | Was den Realismus ausmacht | Typische Falle |
|---|---|---|---|
| **Streicher** | Gestrichener Wellenleiter + Korpus-Resonatorbank | Schneller Haar-Grip + Schwellton, dynamisches `hfLoss`, realistische Korpus-Qs (`10–18`, nicht `30+`), Bridge Hill, Kolophonium-Rauschen, Bogenarm-Modulation | Toter Attack durch `smoothstep` + Haftreibung; konstantes `hfLoss` (`velBr = 0`) |
| **Blechbläser** | Lippenventil + Bohrung + Post-Loop-Trichter | Organischer Brass-Bloom (`early < mid`), klarer Brass-Formant (500–1050 Hz), Pitch-Tracking-LP, dezentes Lippenrauschen, Atem-Wanderrauschen | Ungefilterte HP-Trichterabstrahlung → schriller Buzz (`cent` 2–3× zu hoch) |
| **Holzbläser** | Jet/Rohrblatt + Zylinder/Kegel + Register-Abstrahlung | Register-spezifische Obertonstruktur (z. B. Clarion-Gerade bei Klarinette), gekoppeltes Pitch+Amp-Vibrato, weicher Chiff-Bloom | Fester 3–4 kHz Ausgangs-LP; rein ungerade Klarinette über alle Register |
| **Klavier / Tasten** | Modale/Wellenleiter-Chöre + Hammerkontakt + Resonanzboden | Realistische Inharmonizität `B`, Trichord-Schwebung (1–2,5c), Prompt→Aftersound, Hammerfilz-Steifigkeit skaliert mit `vel` | Zu hohes `B` (+10–15c scharf); zu enge Unisono-Stimmung (statischer Sustain) |
| **Zupfinstrumente** | Dual-Polarisation-Wellenleiter + Korpusmoden | Zupfpunkt außerhalb von `0.5` (`0.12–0.28`), Velocity-Anregungs-LP, Nagel-/Plektrum-Transient, unterschiedliche Polarisations-Abklingzeiten | `beta ≈ 0.47` löscht H2; konstantes Anregungsfilter (`velBr = 0`) |
| **Mallets / Stäbe** | Modale Resonatoren (Biege + Torsion) + Resonanzrohr | Endliche Schlägelbreite (regt ungerade Moden an), schnelle Hertz-Kontaktzeit für Metall/Hartplastik, moderate Rohr-Qs (`11–18`), Dubletten-Schimmer | Zu hohes Rohr-Q (`35–40`) schluckt Attack; 6 kHz Rolloff tötet Glockenspiel-Funkeln |
| **Drums / Membranen** | Bessel-Moden + Kessel/Luftkammer + Teppich/Slap | Genügend hohe Moden (`j/j11` bis 9), Dubletten für Schwebung, Pitch-Drop bei Anschlag, Kessel-Mittenring (`300–900 Hz`), sanftes Teppich-Release | Moden ab H5 abgeschnitten; Snare-Teppich bricht nach 150 ms ab |
| **Becken / Metall** | Inharmonische Modenbank + Breitband-Shimmer | Nichtlinear angeregter Mehrband-Rausch-Layer (Bronze-Shimmer), langsamer Crash-Bloom (`60–120 ms`), ausgewogene Mitten (`250–1k Hz`) | Reine Sinusbänke (`flatness = 0`) klingen nach FM-Piepsen statt Bronze |
| **Elektronik / Synths** | Bandbegrenzte Oszillatoren + nichtlineare Filter/FM/Chorus | Velocity auf Cutoff/Index/Drive, leichte Stimmen-Drift, Stereo-Bewegung (Chorus/Detune/Pan), sauberer Headroom (`-14` bis `-20 dB`) | Überkompression (`velDyn < 4 dB`) und `-7 dB` Dauerpegel |

---

## 4. Quantitative Ziel-Korridore (Akustik-Checkliste)

Diese Kennzahlen dienen als verlässliche Leitplanken beim automatischen Messen (z. B. bei `vel = 0.85` vs. `vel = 0.35`, `duration = 1.0–1.5 s`):

| Metrik | Zielbereich (akustisch) | Zielbereich (elektronisch) | Warnsignal |
|---|---|---|---|
| **RMS (`vel=0.85`)** | `-18` bis `-26 dB` | `-14` bis `-22 dB` | `< -32 dB` (zu leise) oder `> -10 dB` (zu heiß) |
| **Peak (`vel=1.0`)** | `0.30` bis `0.92` | `0.35` bis `0.90` | `>= 0.99` (Clipping-Gefahr) |
| **Velocity-Dynamik (`velDyn`)** | `9.5` bis `13.5 dB` *(Cembalo ~5 dB)* | `8.0` bis `12.5 dB` | `< 7.0 dB` (flach/überkomprimiert) |
| **Velocity-Helligkeit (`velBr`)** | `+40` bis `+600 Hz` | `+25` bis `+400 Hz` | `≈ 0 Hz` bei melodischen Instrumenten |
| **Attack/Sustain (`atk/sus`)** | Streicher/Bläser `-25..-2 dB`, Zupf/Mallet `+4..+20 dB` | je nach Typ `-15..+25 dB` | `< -45 dB` (toter/verzögerter Einsatz) |
| **Spectral Flux (Sustain)** | `0.015` bis `0.45` | `0.02` bis `0.50` | `< 0.008` bei gehaltenen Tönen (statisch) |
| **Stimmung (`pitchErr`)** | `±3 Cent` | `±2 Cent` | `> 8 Cent` Abweichung |
| **Renderzeit (1 s Note)** | `< 150 ms` *(Ensemble `< 350 ms`)* | `< 100 ms` | `> 500 ms` (träges UI/Studio) |

---

## 5. Die häufigsten Anti-Patterns (aus realen Funden)

| Anti-Pattern | Symptom im Klang | Lösung |
|---|---|---|
| `vel` nur linear (`0.4 + 0.6 * v`) | Kaum Dynamik (`3–5 dB`), leise Noten klingen fast wie laute | `0.03 + 0.97 * v ** 1.45` + Velocity-Filter |
| Fester Ausgangs-LP (`4–12 kHz`) | Tiefe Töne grell/buzzy, hohe Töne steril | Pitch-Tracking-LP + Register-Blend nach der Schleife |
| Anregung bei `beta = 0.47–0.50` | H2 oder ungerade Stabmoden fehlen komplett | Off-Center anregen (`0.14–0.38`) oder endliche Kontaktbreite |
| `smoothstep` + voller Bogendruck | 40–100 ms Stille am Tonanfang (`atk/sus < -90 dB`) | 2-Stufen-Ansatz (schneller Grip + Bloom), Druck folgt `|vb|` |
| Becken nur aus Sinustönen | Klingt künstlich/piepsig (`flatness = 0`) | Mehrbandiges Bronze-Shimmer-Rauschen beimischen |
| Hohes `Q` am Resonatorrohr (`Q=35–40`) | Verschluckt Mallet-Attack (`atk=50ms`, dumpf) | `Q = 11–18` + direkter Stab-Anteil im Mix |
| Überhöhte Inharmonizität `B` | Gesamte Tastatur +10 bis +15 Cent zu hoch | `B` physikalisch klein halten, Stimmung messen |
| Crunch/Drive schon bei `vel=0.35` voll | Dynamik auf 3 dB zerquetscht, träger Attack | Edge-of-Breakup: leise clean, laut organisch gesättigt |

---

## 6. Technische Konventionen für dieses Repository

Beim Erstellen eines neuen Instruments `instruments/<id>.mjs`:

1. **Nur browser-sichere Imports**: Standardmäßig nur `import { SR, midiToHz, rng } from '../lib/audio.mjs';` (keine `node:*`-Imports im Synthese-Code, da das Studio die Module direkt im Browser-Web-Worker lädt).
2. **Exporte**:
   - Melodisch: `export const meta = { name: '...', range: [lo, hi], presets: ['a', 'b', 'c'] };` und `export function render({ midi = ..., velocity = 0.8, duration = 1.5, preset = 'a', seed = 1 } = {})`
   - Percussion/Pads: `export const meta = { name: '...', voices: ['v1', 'v2', ...] };` und `export function render({ voice = 'v1', velocity = 0.8, seed = 1 } = {})`
   - Rückgabe: `Float64Array` (Mono) oder `[Float64Array, Float64Array]` (Stereo).
3. **100 % Determinismus**: Zufallszahlen ausschließlich über `rng(seed)` (mit `midi`/`preset`/`voice` im Seed vermischt), niemals `Math.random()`.
4. **Katalog & Studio-Sync**:
   - Eintrag in `ui/catalog.mjs` (`title`, `category`, `labels`, `desc`) ergänzen.
   - `node studio/scripts/sync-engine.mjs` ausführen, um `studio/public/engine/manifest.json` zu aktualisieren.
5. **Abnahme vor Abschluss**:
   - Alle Presets/Voices × tief/mittel/hoch bei `velocity = 0.35, 0.85, 1.0` testen:
   - `0` NaN/Infinity, `peak < 0.95` bei `velocity = 1.0`, `peak > 0`, identisches Ergebnis bei zweimaligem Aufruf mit demselben `seed`, Renderzeit `< 150 ms/Note`.
