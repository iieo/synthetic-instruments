# Akustischer Vergleich & Verbesserungen der synthetischen Instrumente

Dieses Dokument fasst den systematischen Vergleich zwischen den **echt aufgenommenen CC0-Instrumenten** (`samples/`, `instruments/sampled/`) und ihren **synthetischen Gegenstücken** (`instruments/`) zusammen, dokumentiert alle vorgenommenen DSP-Verbesserungen inkl. Vorher/Nachher-Messwerten und liefert einen **Leitfaden für die zukünftige Entwicklung synthetischer Instrumente**.

---

## 1. Methodik: Wie verglichen wurde

Alle 20 aufgenommenen Instrumente wurden über dieselbe `render()`-Schnittstelle mit identischen Testnoten (tief, mittel, hoch im gemeinsamen Tonumfang), zwei Anschlagstärken (`velocity = 0.35` und `0.85`), `duration = 1.5 s` und festem `seed` gegen ihre synthetischen Gegenstücke gemessen. Beim Schlagzeug wurden alle gemeinsamen Voices (`kick`, `snare`, `rim`, `hihatClosed`, `hihatOpen`, `tomLow`, `tomHigh`, `ride`, `crash`) verglichen.

Gemessene akustische Kennzahlen:
- **Pegel & Dynamik**: RMS (dB), Crest-Faktor (Peak/RMS), Velocity-Dynamikumfang (`velDyn`: RMS-Differenz zwischen `vel=0.85` und `0.35`), Velocity-Helligkeit (`velBr`: Centroid-Differenz zwischen laut und leise).
- **Einschwingverhalten & Hüllkurve**: Attack-Zeit (10 %→90 %), Attack-zu-Sustain-Verhältnis (`atk/sus` in dB), Abklingrate (dB/s), Ausklanglänge (`tail`).
- **Spektralstruktur**: Spektraler Centroid im Verlauf (früh → mitte → spät), 85 %-Rolloff, Obertonamplituden `H1..H10` (dB relativ zu `H1`), Odd/Even-Balance, Harmonic-to-Noise-Ratio (`HNR`), Spectral Flatness.
- **Lebendigkeit & Stimmung**: Spectral Flux (zeitliche Spektralbewegung im Sustain), Amplitudenmodulation (`mod`, Standardabweichung der enttrendeten Hüllkurve in dB), Tonhöhenabweichung und Mikro-Schwankung (`pitch` in Cent ± Std).

---

## 2. Übergreifende Diagnose: Warum synthetische Instrumente künstlicher klangen

Quer durch alle fünf Instrumentenfamilien zeigten sich sieben wiederkehrende Muster:

1. **Statischer, „eingefrorener“ Sustain**: `specFlux` und Amplitudenmodulation lagen bei fast allen synthetischen Instrumenten 2× bis 10× unter den realen Aufnahmen. Echte Instrumente atmen ständig durch Bogen-/Luftdruck-Schwankungen, Unisono-Schwebungen, Dubletten-Moden, Vibrato und Rauminteraktion.
2. **Fehlende Velocity-zu-Klangfarbe-Kopplung (`velBr`) & zu enge Dynamik (`velDyn`)**:
   - Bei Streichern (`velBr ≈ 0 Hz` vs. real `+260..400 Hz`), Akustikgitarre (`5–18 Hz` vs. real `93–684 Hz`), Glockenspiel (`1–15 Hz` vs. real `2061 Hz`) und Pauken (`3–8 Hz` vs. real `37–51 Hz`) wurde beim lauteren Spiel zwar der Pegel etwas angehoben, aber kaum das Spektrum geöffnet.
   - Lineare Velocity-Kurven führten häufig zu nur `4–7 dB` Dynamikumfang statt realistischer `10–13 dB` (bei der E-Gitarre sogar nur `3,3–3,9 dB` durch Überkompression).
3. **Unnatürlicher Attack**:
   - Streicher hatten ~50 ms Stille am Tonbeginn (`atk/sus ≈ -118 dB`), weil der Bogen an der Saite „kleben“ blieb, gefolgt von einem abrupten Sprung.
   - Blech- und Holzbläser schnappten oft sofort maximal hell an (`earlyCentroid > midCentroid`) statt organisch aufzublühen (*Bloom*).
   - Zupf- und Schlaginstrumente (Harfe, Gitarre, Marimba, Vibraphon, Glockenspiel) hatten zu schwache oder zu stumpfe Kontakt-Transienten.
4. **Unkalibrierte Abstrahl- & Korpusfilter**:
   - Trompete, Posaune, Flöte (Mitte), Klarinette (Kehlregister) und Saxophon hatten zu weit geöffnete Ausgangs-Tiefpässe und klangen dadurch grell/buzzy.
   - Violine hatte ein zu stark gedämpftes Obertonspektrum und überbetontes `A0` gegenüber `B1-/B1+`; das hohe Cello war dagegen schrill.
5. **Physikalische Knoten- & Abschneidefehler**:
   - Harfe (`beta = 0.47`) und Glockenspiel (`position = 0.47`) regten nahe dem Mittelpunkt `0.5` an und löschten dadurch zentrale Obertöne bzw. ungerade Stabmoden aus.
   - Pauken schnitten Bessel-Moden ab `j/j11 > 4.6` ab (`H7–H10 ≈ -110 dB` statt real `-16..-22 dB`).
   - Klarinette strahlte im Clarion-Register weiter rein ungerade ab (`odd/ev = +19,4 dB`), obwohl echte Klarinetten dort starke gerade Obertöne (`H2`, `H4`) entwickeln.
6. **Fehlende Rausch-, Luft- & Raumkomponenten**:
   - Becken im Schlagzeug bestanden nur aus Sinusbänken (`flat = 0`) ohne breitbandigen Bronze-Shimmer.
   - Viele Instrumente klangen komplett trocken (nahe Mikrofonierung im schalltoten Raum), was zu hohen Crest-Faktoren und sterilen `HNR > 45 dB` führte.
7. **Pegel- und Stimmungsabweichungen**:
   - Das Klavier war **+9 bis +15 Cent zu hoch gestimmt** (durch überhöhte Inharmonizität `B` + aggressives `stretchCents`) und **11–15 dB zu leise**.
   - Schlagzeug-Kick, Toms, Rim und Crash waren **8–15 dB zu leise** und teils zu kurz abgeschnitten.

---

## 3. Durchgeführte Verbesserungen pro Familie

### 3.1 Streicher (`violin`, `string-ensemble`, `cello`, `contrabass`)
**Geänderte Dateien**: `instruments/strings-bowed/expression.mjs`, `instruments/violin.mjs`, `instruments/cello.mjs`, `instruments/contrabass.mjs`, `instruments/string-ensemble.mjs`, `instruments/string-ensemble/voice.mjs`, `instruments/string-ensemble/sections.mjs`

- **Ursachen**: Initialisierung der Dynamik-Glättung auf `0` + `smoothstep`-Geschwindigkeitsrampe bei gleichzeitig schnellem Bogendruck führte zu ~45 ms Haftreibung ohne Ton (`atk/sus = -90..-121 dB`). Konstantes `hfLoss` machte die Wellenform unabhängig von der Velocity (`velBr ≈ 0 Hz`). Unausgewogene Korpus-Q-Faktoren und fehlendes Kolophonium-/Raumsignal.
- **DSP-Änderungen**:
  - Zweistufiger Bogenansatz (schneller Haar-Grip in 12–16 ms + organischer Schwellton), bei dem der Bogendruck der momentanen Bogengeschwindigkeit folgt.
  - Dynamische `hfLoss`-Modulation + Velocity-gesteuerter Tiefpass (`velLpMin..velLpMax`) und erweiterte Dynamikkurve.
  - Organische Bogenarm-Modulation (`bowMod`), früher einsetzendes Vibrato mit Amplitudenkopplung, Kolophonium-Anstrichrauschen vor dem Korpus und dezente 4-Tap-Frühreflexionen.
  - Korpus-Neubalancierung für Violine (stärkeres `B1-/B1+` & Bridge Hill bei 2,85 kHz), Cello (wärmerer Bridge Hill bei 1,02 kHz, breitere Q-Werte), Kontrabass (wärmere Tiefen, weniger Buzz) und Ensemble (ausgeglichener Mittelregister-Trim + transparenter Soft-Limiter gegen Clipping bei `vel = 1.0`).
- **Vorher → Nachher**:
  - **Violin M60**: `atk/sus -121.6 → -13.4 dB` (Real `-13.4`), `cent 550 → 950 Hz` (Real `1024`), `hnr 28.8 → 21.3 dB` (Real `20.3`), `flux 0.14 → 0.31` (Real `0.30`), `velBr -2 → +159 Hz`.
  - **Cello M40 / M64**: M40 `cent 634 → 325 Hz` (Real `325`), `hnr 5.2 → 20.6 dB` (Real `18.3`); M64 `cent 1345 → 512 Hz` (Real `606`), `roll85 2303 → 979 Hz` (Real `996`).
  - **String Ensemble M69**: `rms -32.1 → -21.3 dB` (Real `-19.3`), `velBr 5 → +364 Hz`, `velDyn 6.8 → 11.7 dB`.

### 3.2 Blechbläser (`trumpet`, `french-horn`, `trombone`)
**Geänderte Dateien**: `instruments/trumpet.mjs`, `instruments/trombone.mjs`, `instruments/trombone/voice.mjs`, `instruments/french-horn.mjs`, `instruments/french-horn/lips.mjs`, `instruments/french-horn/presets.mjs`

- **Ursachen**: Ungebremste Hochpass-Schalltrichterabstrahlung + 12 kHz Ausgangsfilter + starkes Lippenrauschen ließen schrille Obertöne ungefiltert durch. Zu kurzer Attack mit Druck-Overshoot erzeugte hartes Anschnappen statt Brass-Bloom.
- **DSP-Änderungen**:
  - Post-Loop-Trichterabstrahlung mit warmem Grundtonanteil, charakteristischem Brass-Formanten (Trompete ~1050 Hz, Horn ~540 Hz, Posaune ~500 Hz), Pitch-tracking 2.-Ordnung-Richtcharakteristik-LP und dynamischem Velocity/Bloom-Tiefpass.
  - Reduziertes Lippenrauschen, weicherer Zungenstoß, tonhöhenabhängige Einschwingzeit für organisches Aufblühen.
  - Natürliche Atem-/Ansatz-Mikrodrift, Vibrato-Amplitudenmodulation und gedämpfte Raum-Frühreflexionen (abwärtskompatibel für `alphorn` und `flugelhorn`).
- **Vorher → Nachher**:
  - **Trumpet M67 / M76**: M67 `cent 1575 → 647 Hz` (Real `545`), `atk 35 → 60 ms` (Real `65`), `crest 14.7 → 10.7 dB` (Real `9.2`); M76 `roll85 2637 → 1318 Hz` (Real `1324`).
  - **French Horn M65**: `roll85 1043 → 697 Hz` (Real `703`), `mod 0.13 → 0.64 dB` (Real `0.65`), `pitchStd 0.3 → 1.4 c` (Real `2.1`).
  - **Trombone M45 / M62**: `roll85 656 → 551 Hz` (Real `551`) bzw. `1465 → 592 Hz` (Real `592`), `H4–H10 -10..-19 → -17..-44 dB` (Real `-21..-44`).

### 3.3 Holzbläser (`flute`, `clarinet`, `saxophone`)
**Geänderte Dateien**: `instruments/flute.mjs`, `instruments/clarinet.mjs`, `instruments/saxophone.mjs`, `instruments/saxophone/bore.mjs`

- **Ursachen**: Feste Ausgangs-Tiefpässe (Flöte 3 kHz, Klarinette 4,5 kHz, Saxophon 2,5–7,5 kHz) ließen zu viele Obertöne passieren; Flöte hatte kein gekoppeltes Tonhöhen-Vibrato; Klarinette fehlten im Clarion-Register gerade Obertöne; flache Velocity-Kurven ergaben nur `4.7–7 dB` Dynamik.
- **DSP-Änderungen**:
  - **Flute**: Register- und Velocity-abhängiger 3-Pol-Abstrahl-LP (folgt `1.22*f` im Mittel-/Hochregister), gekoppeltes Bohrungs-+Jet-Vibrato (`pitchMod` + `ampVib`), sanfter Atem-Bloom, `v^1.4`-Dynamikkurve.
  - **Clarinet**: Kehlregister-Dämpfung (MIDI 58–65), asymmetrische gerade Obertonabstrahlung (`H2`/`H4`) im Clarion-Register (`mode=3`), registerabhängiger Atem-Bloom und `v^1.32`-Dynamik.
  - **Saxophone**: 3-Pol-Abstrahlformung (`tone: [820, 2000]` Hz) unter Erhalt der exakt kalibrierten `ConeBore`-Stimmung, beruhigtes Standard-Vibrato/Turbulenz für warmen Sustain, `v^1.35`-Dynamik.
- **Vorher → Nachher**:
  - **Flute M64 / M74**: M64 `rms -17.5 → -19.7 dB` (Real `-19.7`), `velDyn 4.8 → 11.5 dB` (Real `12.0`); M74 `cent 1151 → 665 Hz` (Real `670`), `roll85 1764 → 592 Hz` (Real `592`).
  - **Clarinet M65 / M76**: M65 `cent 955 → 388 Hz` (Real `411`), `roll85 1746 → 352 Hz` (Real `352`); M76 `odd/ev +19.4 → -1.4 dB` (Real `-4.9`), `H2 -20.8 → +1.8 dB`.
  - **Saxophone M53 / M72**: M53 `cent 903 → 551 Hz` (Real `563`), `roll85 1570 → 703 Hz` (Real `703`); M72 `cent 1759 → 941 Hz` (Real `945`), `velDyn 6.7 → 12.1 dB` (Real `11.9`).

### 3.4 Tasten- & Zupfinstrumente (`piano`, `organ`, `harp`, `guitar`, `electric-guitar`)
**Geänderte Dateien**: `instruments/piano.mjs`, `instruments/piano/params.mjs`, `instruments/organ.mjs`, `instruments/organ/pipes.mjs`, `instruments/harp.mjs`, `instruments/harp/body.mjs`, `instruments/guitar.mjs`, `instruments/electric-guitar.mjs`, `instruments/electric-guitar/amp.mjs`

- **Ursachen**:
  - **Piano**: `OUT_GAIN` ~12 dB zu niedrig; überhöhte Inharmonizität `B` & `stretchCents` zogen die Stimmung +9..15c zu hoch; zu enge Trichord-Verstimmung machte M60 statisch.
  - **Organ**: Minimaler Winddruck-Wobble (`0.14c`) und zu träger Bass-Attack (`265 ms`).
  - **Harp**: Zupfpunkt `beta = 0.47` traf fast den `0.5`-Knoten (löschte `H2` aus); zu geringe Polarisations- & Sympathiekopplung; zu kurzer Ausklang.
  - **Guitar**: Schmale Velocity-Helligkeit (`velBr = 5–18 Hz`), schwacher Zupf-Transient, zu dumpfe hohe Saiten.
  - **Electric Guitar**: Standard-Crunch übersteuerte schon bei `vel = 0.35`, presste Dynamik auf `3.6 dB` zusammen und erzeugte schrille `H7–H9`.
- **DSP-Änderungen**:
  - **Piano**: `OUT_GAIN` auf `9e-3`, realistische `B`-/`stretchCents`-Werte, weicherer Hammerfilz, breitere Trichord-Schwebung & Polarisationskopplung, ausgeprägteres Prompt→Aftersound-Verhältnis.
  - **Organ**: Organische Windladen-Druck-/Tonhöhenbewegung (`~1.2c`), schnellerer Bass-Ansprache-Q, Schwellwerk-Dynamik (`v^1.5`).
  - **Harp**: Registerabhängiger Zupfpunkt `0.24..0.43`, stärkere Polarisations- & Sympathieschwebung, Fingerkuppen-Transient, längerer natürlicher Ausklang.
  - **Guitar**: Velocity-gesteuerter Anregungs-LP (`v^2.4`), knackiger Nagel-/Decken-Transient, kürzeres Prompt-Decay, offenere Diskant-Resonanz, korrigierte G-Saiten-Inharmonizität.
  - **Electric Guitar**: Dynamisches Edge-of-Breakup-Voicing (`v^1.55`), direkter Plektrum-Attack, entschärftes Cabinet-Top-End (`4.2–5.4 kHz`).
- **Vorher → Nachher**:
  - **Piano**: `rms -39..-37 → -27..-26 dB` (Real `-24..-27`), `pitch +8.9/+15.2c → +3.3/+2.0c`, M60 `flux 0.023 → 0.087` (Real `0.099`).
  - **Organ**: `rms -26.5 → -19.8 dB`, `velDyn 7.7 → 11.6 dB`, `flux 0.006 → 0.015–0.039`, `pitchStd 0 → 1.2c`.
  - **Harp**: M48/M60 `H2 -24.5/-20.7 → -3.1/-4.0 dB`, `flux 0.006–0.012 → 0.039/0.075/0.077` (Real `0.040/0.075/0.078`), `tail 312 → 684–1074 ms`.
  - **Guitar**: `velBr 5–18 → 121–309 Hz`, `atk/sus 5–8 → 11.5–14.7 dB`, M69 `cent 704 → 1276 Hz`, `hnr 52.1 → 32.2 dB`.
  - **Electric Guitar**: `velDyn 3.3–3.9 → 8.4–9.0 dB`, `atk/sus -0.7 → +4.4/+7.2 dB`, M57 `cent 1206 → 674 Hz` (Real `501`).

### 3.5 Mallets, Pauken & Schlagzeug (`marimba`, `vibraphone`, `glockenspiel`, `timpani`, `drums`)
**Geänderte Dateien**: `instruments/marimba.mjs`, `instruments/vibraphone.mjs`, `instruments/glockenspiel.mjs`, `instruments/timpani.mjs`, `instruments/timpani/head.mjs`, `instruments/drums.mjs`, `instruments/drums/cymbal.mjs`

- **Ursachen**: Zu kurzes `FUND_T60` (Marimba), zu hohes Resonator-Q (schluckte Attack), Knoten-Anschlag `position=0.47` + 6 kHz Rolloff (Glockenspiel), abgeschnittene Bessel-Moden ab H6 (Pauken), zu leise Drum-Voices + fehlender Snare-Mittenring + reine Sinus-Becken ohne Rausch-Shimmer.
- **DSP-Änderungen**:
  - **Marimba & Vibraphon**: Realistische Abklingzeiten (`FUND_T60`, längere Dämpfer-Release beim Vibraphon), nichtlineare Impuls-Velocity (`v^1.55`), ausgewogenere Rohr-Q-Werte, sekundäre Holz-/Metall-Anschlagmoden & Dubletten.
  - **Glockenspiel**: Endliche Schlägelbreite zur Anregung ungerader Stabmoden, schneller Hertz-Kontakt (`0.03–0.22 ms`), 15 kHz Air-Rolloff, 6 Biege- + 3 Torsionsmoden + metallischer Anschlags-Ping (`4.8–12.4 kHz`), realistischer `~520 ms` Ausklang.
  - **Timpani**: Erweiterte Bessel-Nullstellen (`m <= 20, n <= 4`, Cutoff `9.0`), verstimmte Dubletten-Moden für lebendiges Schweben, Velocity-abhängige Filz-Steifigkeit, `1.68 s` Ausklang.
  - **Drums**: Breitbandiger Bronze-Shimmer-Layer in `cymbal.mjs`, sanfte Sättigung & neukalibrierte Pegel, Snare-Kesselring (`320–920 Hz`) + weicheres Teppich-Release, korrigierter Rim-Crack (`360–1800 Hz`), ausgewogenere Tom-Obertonabstrahlung, realistische Längen.
- **Vorher → Nachher**:
  - **Marimba**: `dec -34/-50/-72 → -11.7/-19.5/-46.6 dB/s` (Real `-7.6/-15.1/-44.4`), `velDyn 6.0 → 11.5 dB`.
  - **Vibraphone**: `tail 400 → 1850 ms` (Real `1331–1965`), M65 `roll85 352 → 1395 Hz` (Real `1395`), `velDyn 6.2 → 11.5 dB`.
  - **Glockenspiel**: `earlyCentroid 1024/1051 → 3646/3830 Hz`, `velDyn 6.2 → 12.4 dB`, `tail 5048 → 520 ms` (Real `511`).
  - **Timpani**: `H7–H10 -108 → -13..-24 dB` (Real `-16..-22`), `velBr 3–8 → 34–60 Hz` (Real `37–51`), `flux 0.121 → 0.292` (Real `0.290`).
  - **Drums**: Kick `rms -35.8 → -22.4 dB`, `crest 25.3 → 17.2 dB` (Real `17.0`); Snare `len 0.41 → 0.99 s`, `roll85 211 → 633 Hz`; Rim `rms -38.4 → -29.9 dB` (Real `-30.0`); TomHigh `rms -37.9 → -24.5 dB` (Real `-23.9`); Crash `rms -39.9 → -26.3 dB` (Real `-27.0`), `flat 0 → 0.0082` (Real `0.0091`).

---

## 4. Leitfaden für die Zukunft: Wie man synthetische Instrumente besser baut

Wenn neue synthetische Instrumente entstehen oder bestehende verfeinert werden, sollten folgende Prinzipien von Anfang an beachtet werden:

### 4.1 Die 8 goldenen Regeln realistischer Klangsynthese

1. **Velocity steuert immer Klangfarbe *und* Lautstärke (nichtlinear)**:
   - Nutze für die Amplitude eine nichtlineare Kurve (`~0.03 + 0.97 * v^1.4..1.7`), sodass zwischen `v=0.35` und `v=0.85` etwa **10–12 dB** Dynamikumfang entstehen.
   - Kopple `velocity` zwingend an die **Spektralhelligkeit** (z. B. Hammer-/Schlägel-Kontaktzeit, Bogen-`hfLoss`, Anregungs-Tiefpass, Lippen-/Rohrblatt-Nichtlinearität), sodass laute Töne klar obertonreicher sind (`velBr > 0`).
2. **Kein Ton darf im Sustain komplett statisch sein**:
   - Jedes akustische Instrument besitzt Mikro-Bewegung:
     - **Saiten & Stäbe**: zwei leicht verstimmte Polarisations- oder Dubletten-Moden (`1–5 Cent`), Unisono-Chöre, sympathische Nachbarsaiten.
     - **Blasinstrumente & Orgel**: langsames Druck-/Ansatz-Wanderrauschen (`±0.5–3 Cent`), organisches Vibrato mit Amplituden- und Klangfarbenkopplung (nicht nur reine Pitch-LFOs!).
     - **Schlagwerk & Becken**: entartete Doppelmoden (Membranen) und breitbandige, nichtlinear angeregte Rausch-Layer (Bronze-Shimmer, Snare-Teppich).
3. **Einschwingvorgang (*Attack*) physikalisch modellieren**:
   - **Gestrichene & geblasene Instrumente**: Erst ein kurzer Ansprech-Transient (Kolophonium-Grip, Chiff, weicher Zungenstoß), dann ein organisches Aufblühen (*Bloom*), bei dem der Centroid in den ersten 50–250 ms oft *steigt* statt sofort abzufallen.
   - **Gezupfte & geschlagene Instrumente**: Zweistufiges Abklingen (*Prompt Sound* mit hohem Crest-Faktor → wärmerer *Aftersound*) plus kurzer mechanischer Kontakt-Transient (Nagel, Fingerkuppe, Hammerfilz, Holz-/Metall-Click).
4. **Abstrahlung & Korpus getrennt von der Schwingungserzeugung formen**:
   - Wellenleiter- und Reed-/Lip-Feedback-Schleifen sind oft empfindlich gegenüber Stimmung und Selbstoszillation. **Goldener Trick**: Die physikalische Schleife stabil und exakt gestimmt halten, und die feine Klangformung (Schalltrichter-Formant, Pitch-tracking-Tiefpass, Register-Dämpfung, Raum-Frühreflexionen) **nach der Schleife** anwenden.
5. **Register-abhängige Physik statt Einheits-Filter**:
   - Ein fester Tiefpass bei z. B. `4 kHz` wirkt bei 100 Hz ganz anders als bei 1000 Hz. Abstrahlfilter sollten immer teilweise mit `f0` mitwandern (*Pitch Tracking*) und echte Registerwechsel abbilden (z. B. Klarinette Chalumeau / Kehlregister / Clarion, Harfen-Zupfpunkt Bass→Diskant, Flöten-Oktavregister).
6. **Knotenpunkte und Moden-Cutoffs prüfen**:
   - Niemals genau bei `beta = 0.5` (oder `0.47` mit schmalem Impuls) anregen, wenn `H2` oder ungerade Stabmoden erhalten bleiben sollen.
   - Modale Modelle (Pauken, Stäbe, Glocken) müssen genügend hohe Moden (`j/j11` bis ~8–9 bzw. mindestens bis `8–12 kHz` im Attack) enthalten — fehlende obere Moden machen den Klang dumpf und „sinusig“.
7. **Subtile Raum-Frühreflexionen einplanen**:
   - 3–4 kurze, tiefpassgedämpfte Frühreflexionen (ca. 7–35 ms, 10–25 % Wet) nehmen die sterile „Direct-Line“-Härte, senken künstlich hohe Crest-Faktoren und lassen synthetische Instrumente neben echten Aufnahmen deutlich organischer sitzen — bei vernachlässigbarer Rechenzeit.
8. **Pegel, Headroom & Stimmung sauber kalibrieren**:
   - Ziel-RMS bei `velocity = 0.85` liegt im Vergleich zu den CC0-Aufnahmen typischerweise bei **`-20 bis -27 dB`** (nie `-38 dB`!).
   - Bei `velocity = 1.0` über den gesamten Tonumfang muss `peak < 1.0` garantiert sein (ggf. transparenter Soft-Ceiling ab `0.82–0.85`).
   - Stimmung immer über den gesamten Tonumfang messen (Ziel: `±2–3 Cent`), insbesondere bei Modellen mit Inharmonizität (`B`) oder Phasenverzögerungen in Filtern.

### 4.2 Empfohlener Entwicklungs-Workflow für neue Instrumente

1. **Referenz wählen**: Wenn ein reales Sample-Instrument (oder eine Aufnahme unter `reference/` bzw. `samples/`) existiert, zuerst dieselben 3 Tonhöhen + 2 Velocities messen.
2. **Spektrum & Zeitverlauf vergleichen**: Nicht nur das statische Durchschnitts-Spektrum prüfen, sondern gezielt **früh (20–150 ms) vs. mitte (250–750 ms) vs. spät (750–1250 ms)** sowie `velDyn`, `velBr`, `atk/sus`, `HNR`, `flux` und `pitch`.
3. **Ursache vor Symptom lösen**: Erst strukturelle Fehler (tote Attacks, Knoten-Auslöschung, fehlende Moden, Stimmungsdrift) beheben, dann Abstrahlung/Formanten und erst am Schluss Gain/Raum feinjustieren.
4. **Abnahme-Check über den gesamten Tonumfang**:
   - Keine `NaN`/`Infinity`, kein Clipping (`peak < 1.0`) bei `velocity = 1.0`,
   - 100 % Determinismus bei gleichem `seed`,
   - Klickfreie Anfangs-/Endflanken,
   - Browser-Kompatibilität (keine Node-spezifischen Imports in den Synthese-Modulen),
   - Schnelle Renderzeit (<150–300 ms pro Note).

---

## 5. Gesamtausbau: Verbesserung aller 96 übrigen bestehenden Instrumente

Nach der ersten Runde (20 Instrumente im Direktvergleich gegen CC0-Aufnahmen) wurden auch alle **96 verbleibenden bestehenden synthetischen Instrumente** automatisch auditiert und über 6 parallele Subagenten nach denselben 8 Regeln verbessert:

- **Tasten & Zungeninstrumente (10)** — `accordion`, `celesta`, `clavinet`, `epiano`, `harmonica`, `harmonium`, `harpsichord`, `honky-tonk`, `tonewheel-organ`, `toy-piano`: Dynamik durchgehend auf ~10–12 dB erweitert (Cembalo authentisch ~5 dB), Velocity-Helligkeit (`velBr +25..325 Hz`), ausgeglichene Pegel (`-18` bis `-26 dB`), Balg-/Röhren-/Dubletten-Lebendigkeit und dezente Raum-Frühreflexionen.
- **Zupf- & Welt-Saiten (17)** — `balalaika`, `banjo`, `bass`, `erhu`, `hackbrett`, `kora`, `koto`, `lute`, `mandolin`, `oud`, `pedal-steel`, `shamisen`, `sitar`, `twelve-string`, `ukulele`, `viola`, `zither`: Toter Attack der `erhu` (`-119.7 → -11.5 dB`) behoben, `sitar` (`-34.5 → -25.3 dB`) und `viola` (`-27.1 → -19.5 dB`) angehoben, Pitch-tracking Velocity-Helligkeit (`velBr +43..1063 Hz`) und lebendige Polarisations-Schwebungen für alle 17 Instrumente.
- **Bläser & Welt-Bläser (13)** — `alphorn`, `bagpipes`, `bassoon`, `didgeridoo`, `flugelhorn`, `jaw-harp`, `oboe`, `ocarina`, `pan-flute`, `piccolo`, `recorder`, `shakuhachi`, `tuba`: Dynamik von 2,7–5,6 dB auf ~10–13 dB erweitert (`bagpipes` musikalisch 8 dB), übersteuerte Pegel (`ocarina`, `recorder` `-10.2 → -19.5 dB`) kalibriert, Atem-Bloom, Wanderrauschen und Raum-Frühreflexionen ergänzt.
- **Stabspiele & gestimmte Percussion (13)** — `bells`, `crotales`, `gamelan`, `glass-harmonica`, `gong`, `handpan`, `kalimba`, `music-box`, `steelpan`, `temple-blocks`, `triangle`, `wind-chimes`, `xylophone`: Kritisch leise Instrumente korrigiert (`wind-chimes -50.7 → -25.5 dB` inkl. sofortigem Einsatz, `steelpan -41.6 → -20.6 dB`, `kalimba -33.9 → -24.7 dB`), toter Attack der `glass-harmonica` behoben, Velocity-Helligkeit und Schimmer bei allen 13 Instrumenten hergestellt.
- **Welt-Drums & ungestimmte Percussion (12)** — `bongos`, `breakbeat`, `cajon`, `castanets`, `congas`, `djembe`, `frame-drum`, `metal`, `rainstick`, `tabla`, `taiko`, `tambourine`: `rainstick` toter Attack (`-91.1 → -12.4 dB`) behoben, `tabla` `-40.4 → -26.4 dB` & 40 % schneller, `castanets`/`frame-drum`/`tambourine` Pegel und Dynamik auf ~10–12,5 dB gebracht.
- **Elektronik, Analog- & Retro-Synths (31)** — `acid`, `arcade-sfx`, `beeper`, `chiptune`, `chord-stab`, `delta-drums`, `drum-machine`, `dub-siren`, `fm-chip`, `fm-synth`, `fx`, `hardstyle-kick`, `homecomputer-synth`, `ondes`, `pluck`, `rave`, `reese`, `rolling-bass`, `sampler8`, `speech-chip`, `square-chip`, `string-machine`, `sub808`, `supersaw`, `techno-kick`, `theremin`, `toy-keyboard`, `vox`, `wavetable-chip`, `west-coast`, `wobble-bass`: Dynamik der modernen Synths von 2,2–4,8 dB auf ~8–11 dB geöffnet und an Filter/FM/Drive gekoppelt, zu laute Synths (`sub808`, `techno-kick`, `theremin`, `wavetable-chip`) gezähmt und `drum-machine` (`-37.1 → -26.9 dB`) angehoben.

---

## 6. 50 neue synthetische Instrumente

Alle 50 neuen Instrumente wurden von Grund auf browser-sicher (nur `../lib/audio.mjs`), deterministisch (`rng(seed)`), klickfrei und nach den 8 Regeln aus Abschnitt 4 entworfen, in `ui/catalog.mjs` eingetragen und per `node studio/scripts/sync-engine.mjs` ins Studio-Manifest integriert:

- **Tasten & Saiten (10)**: `wurlitzer` (Wurlitzer 200A), `cp80` (Electric Grand CP-80), `mellotron` (Mellotron), `melodica` (Melodica), `concertina` (Konzertina), `nyckelharpa` (Nyckelharpa), `hurdy-gurdy` (Drehleier), `charango` (Charango), `bouzouki` (Bouzouki), `dobro` (Dobro Resonatorgitarre)
- **Holz- & Blechbläser (10)**: `cornet` (Kornett), `baritone-horn` (Baritonhorn), `bass-clarinet` (Bassklarinette), `soprano-sax` (Sopransaxophon), `baritone-sax` (Baritonsaxophon), `tin-whistle` (Tin Whistle), `irish-flute` (Irische Holzflöte), `fujara` (Fujara), `duduk` (Duduk), `ney` (Ney)
- **Weltmusik (10)**: `guzheng` (Guzheng), `pipa` (Pipa), `sarod` (Sarod), `santoor` (Santoor), `mbira` (Mbira), `marimbula` (Marimbula / Bass-Kalimba), `berimbau` (Berimbau), `bansuri` (Bansuri), `suona` (Suona / Schalmei), `udu` (Udu Tontrommel)
- **Schlagwerk & Mallets (10)**: `almglocken` (Almglocken), `agogo` (Agogô-Glocken), `woodblock` (Holzblock & Claves), `cabasa` (Cabasa & Güiro), `cowbell` (Kuhglocke), `cuica` (Cuíca), `surdo` (Surdo), `timbales` (Timbales), `bodhran` (Bodhrán), `flexatone` (Flexaton & Singende Säge)
- **Elektronisch & Synthesizer (10)**: `moog-bass` (Analog Ladder Bass), `juno-pad` (Analog Chorus Pad), `prophet-brass` (Poly Brass Synth), `dx-epiano` (6-Op FM E-Piano), `karplus-synth` (Physical Pluck Synth), `granular-pad` (Granular-Fläche), `vocoder-synth` (Formant-Vocoder), `sub-drone` (Cinematic Sub Drone), `electro-tom` (Synth-Toms), `zap-perc` (Modular Synth Percussion)

### Gesamt-Verifikation
Alle **166+ synthetischen Instrumente** (inkl. aller 50 neuen) bestehen die vollständige Qualitätsprüfung bei `velocity = 1.0`: **`err=0`, `bad=0` (keine NaN/Inf), `clip=0` (`peak < 1.0`), `silent=0`**, und sind vollständig im Studio-Manifest (`studio/public/engine/manifest.json`) registriert.

