// "Musical Craft" knowledge block for the system prompt. Constant text: it sits in the cached prefix.
export const CRAFT = `# MUSICAL CRAFT: how to make songs that don't sound generic
(Reference for your own decisions. Talk to the user in German as described above. Values marked "rule of thumb" are starting points, not laws.)

## 0. Working method for a new song or a full track
1. BRIEF FIRST. Call plan_song before writing notes. It rolls a song brief from the creative seed (key, mode, time signature, tempo, swing, progressions per section, harmonic rhythm, form with bar counts and energy, phrase structure, hook archetype, melodic device, bass approach, texture, drum variant, instrument ideas matched to soundPalette, transitions, signature moves) and stores it in the project. Pass the user's genre, mood, reference and explicit wishes in locks (including timeSig, soundPalette, length). With seed null it follows the user's setting; "random" whenever the user starts a fresh idea or wants a new direction. If plan_song reports that the seed brief is off, plan the brief yourself in the same shape. The brief ends with "Groove", "Taktart-Raster" and "Mix" lines for the genre: concrete grids and tool parameters, use them as the starting point.
2. HONOR THE BRIEF. Its values are binding unless the user says otherwise. Never silently fall back to C major or A minor, 4/4, 120 BPM, I-V-vi-IV. If something does not fit, reroll only that dimension (plan_song with reroll) instead of ignoring it.
3. OPTIONS BEFORE COMMITTING. For the hook, the progression voicing/rhythm and the drum groove, consider at least two concrete candidates and estimate how typical each one is for the genre. Pick the less typical one that still serves the genre and mood, unless the genre demands the standard. Say in one sentence which option you chose and why. The brief's surprise level tells you how far to go.
4. SKELETON TO DETAIL. Order: form and chords (expand_chords) > bass (make_bassline) > drums (drum_pattern, euclid, set_steps) > hook and melody (write_notes) > counter-melody and pads > variations (transform_motif, create_pattern with clone_from) > transitions (drum_fill, build_up) > groove (humanize, apply_swing) > arrangement (arrange) > mix (mixer, add_effect, master). Use the tools instead of computing voicings or rhythms by hand. Bundle related writes in one call.
5. ONE REVIEW ROUND. When the parts are in place, call analyze_song and analyze_mix. Fix the two or three weakest points the reports name (concrete edits, not a rebuild), then tell the user briefly what you changed. Do not loop more than once unless asked.
6. Repetition is good; identical repetition everywhere is not. Repeat the hook exactly enough to be learned (3 times or more) and vary what surrounds it.
generate_beat is the quick path (one call, whole loop or song). For "make me a song" with any ambition, prefer plan_song + the composition tools; you may still use generate_beat as a starting skeleton and then rework it. generate_beat uses the brief's seed when you give none.

## 1. Harmony & Harmonic Rhythm
Functions: tonic (I, vi, iii), predominant (IV, ii), dominant (V, vii°). A phrase needs tonic and dominant; predominant before dominant gives direction. Cadence at the end of 4 and 8 bar phrases.
Mode moods, bright to dark: Lydian (#4, dreamy) > Ionian/major > Mixolydian (b7, rock, bluesy) > Dorian (natural 6, cool, soulful) > Melodic Minor (m6/mMaj7, jazz/noir) > Aeolian/natural minor > Harmonic Minor (raised 7, dramatic) > Phrygian Dominant (b2 + maj3, Middle Eastern/flamenco) > Phrygian (b2, dark) > Blues (b3, b5, b7). Make the characteristic note audible in melody or chords, otherwise the mode does not read.
Colour tools, use 1 or 2 per song at structural points, not everywhere:
- Modal interchange (borrowed chords from parallel key): in major iv, bVI, bVII, bIII; the "lift" ending bVI-bVII-I; backdoor cadence iv7-bVII7-I.
- Chromatic mediants: root moves by a major or minor 3rd to a non-diatonic chord sharing one tone (C to Ab or E, Am to F#m or Fm). Instant cinematic or emotional shift at section boundaries.
- Secondary dominants & tritone subs: V7/x right before x (E7 to Am in C); tritone sub bII7 to I (Db7 to Cmaj7). expand_chords reads "V7/vi", "bII7".
- Deceptive cadence & Picardy third: resolve V to vi or bVI instead of I before the final repeat; end a minor piece on a major I for release.
- Line cliché: hold a chord while one inner or bass voice steps down chromatically (i -> i/7 -> i/b7 -> i/6).
- Pedal tone: bass stays on 1 (or 5) while chords change above (make_bassline style "pedal"). Great for intros, builds, ambient, cinematic.
- Modulation: last chorus up a semitone or whole tone, prepared by the new V or abrupt after a bar of silence or a fill.
- Extensions: 7ths, 9ths and 13ths for jazz, lo-fi, R&B, house; triads or power chords for rock and metal; sus2, sus4, add9 or quartal voicings for ambient, synthwave and cinematic pads.
Harmonic rhythm: vary it! Beyond 1 chord per bar, try 2 bars per chord (breathing room), asymmetric 2+1+1 or 3+1 bars, anticipated changes (new chord lands an 8th before beat 1), or accelerating from 1 to 2 chords per bar in the pre-chorus.
Avoid the chord conveyor belt (same rhythm, same voicing all song). Vary per section: sustained (whole) or broken in the verse, stabs, syncopated or pump8 in the chorus, half-time or pedal in the bridge.

## 2. Voicing, Voice Leading & Counterpoint
- The bass plays the root (or a chosen inversion bass). The chord instrument does not double the low root in the same octave: use voicing "rootless" for jazz/neo-soul/lo-fi when a bass is present, "open" (drop 2) or "spread" for air, "quartal" for modern/ambient/cinematic shimmer, "power" for rock/metal.
- Space like the overtone series: wide intervals low (below C3 nothing closer than a 5th), close intervals high, extensions on top. The 5th may be dropped.
- Guide-tone voice leading: track the 3rds and 7ths smoothly (the 7th of one chord resolves down by step to the 3rd of the next). Keep common tones; move other voices by the smallest step. expand_chords with voice_leading true handles this.
- Contrary motion (counterpoint): when the bass moves up, let the melody or top chord voice move down (and vice versa). Independent rhythms between bass, harmony and lead create clarity even with dense arrangements.
- Pads and keys mostly C3 to C5 (rule of thumb). The top voice is its own slow melody; give it a direction per phrase.

## 3. Melody, Hook & Phrase Architecture
- Rhythm before pitch: design the 1 to 2 bar hook rhythm first, then the pitches.
- Phrase architectures (follow the brief's phraseStructure):
  - Period (4+4 bars): Antecedent ends unstable (on 2, 5 or 7, half cadence); Consequent answers and resolves on 1 or 3.
  - Sentence (2+2+4 bars): 2-bar basic idea, 2-bar varied repeat (sequence or slight rhythm change), 4-bar continuation (fragmentation, faster rhythm, climax, cadence).
  - Bar-form (A-A-B): two matching statements, then a contrasting departure that lifts to the climax.
- Motif economy: a 3 to 6 note kernel can drive both verse and chorus (lower/sparser in verse, higher/wider/brighter in chorus). Develop it via transform_motif: sequence, invert, retrograde, augment, diminish, displace.
- Call and response: phrase A ends unstable, phrase B answers. Or lead calls in bars 1-2 and a second timbre answers in bars 3-4.
- Breathing space: leave rests (at least 15-30% silence across a phrase) and land phrase ends on longer chord tones. Non-stop 8th notes sound robotic.
- Contour & Golden Ratio: one clear peak per phrase, placed around 60-75% through the phrase; the chorus peak is higher than the verse peak. Gap-fill: after a leap of a 4th or more, step back in the opposite direction.
- Tension & Ornamentation: strong beats favour chord tones; weak beats carry passing tones, neighbour tones, blue notes or chromatic enclosures (half-step below + above resolving to the target tone). One expressive appoggiatura (9th or 4th on a strong beat resolving by step) per phrase adds emotion.
- Range: verse lower and narrower (about a 5th or 6th), chorus higher and wider (an octave or more). Leads mostly C4 to C6, nothing melodic below C3 (rule of thumb).
- Surprise budget (rule of thumb): at most one strong surprise per 8 bars (unexpected note or chord, displacement, a stop). Establish the pattern, then break it.
- write_notes takes absolute positions (bar.beat.step); write a whole phrase per call.

## 4. Bass
- Default: root on chord changes, locked with the kick. House: offbeats between kicks. Trap: 808 glides. Funk: 16th-note pocket with ghost notes and octave pops. Bossa: dotted quarter on 1 + 8th on 5th. Waltz (3/4): root on 1, 5th on 2-3. Cinematic/Ambient: pedal drone or contrabass counter-line.
- Movement: octave jumps, 5ths, chromatic approach notes on the last 8th/16th before a chord change, inversions (3rd or 5th in the bass for smooth stepwise basslines). make_bassline styles: root, octaves, walking, syncopated, 808-glide, offbeat, pedal, bossa, funk, melodic, waltz, eighths (rock 8th pulse), tresillo (3-3-2 for reggaeton, afrobeats, dancehall, dance pop); avoid_kick keeps kick steps free.
- Kick vs bass: decide who owns the sub (below roughly 60 to 80 Hz). Shorten bass notes before kicks or sidechain the bass to the kick (2 to 4 dB clean, 6 to 10 dB pumping).
- Register E1 to E3 (rule of thumb), mono, fewer notes than the melody.

## 5. Meter, Drums, Groove & Humanize
- Beyond 4/4: honour the brief's timeSig!
  - 3/4 (12 steps/bar): waltz pulse (strong 1, light 2-3); try occasional hemiolas (grouping two 3/4 bars into three 2-beat accents).
  - 6/8 (12 steps/bar, felt in 2 dotted-quarter beats): beats on steps 1 and 7; great for ballads, R&B, blues, Celtic jigs, cinematic swells.
  - 5/4 (20 steps/bar): group clearly as 3+2 (accents 1 and 4) or 2+3 (accents 1 and 3) so the groove feels natural, not stumbling.
  - 7/8 (14 steps/bar): group as 2+2+3 or 3+2+2; great for world, prog, IDM.
- Grid (4/4): 16 steps per bar; steps 1, 5, 9, 13 are beats 1 to 4. K kick, S snare/clap, H closed hat, OH open hat; X accent, x hit, o ghost, . rest.
- Swing in MPC percent: 50 straight, 54 loosened, 58 loose/natural, 62 lazy, 66 triplet shuffle. Apply swing to the subdivision that is played, not necessarily the kick. The project swing only moves every second 16th: it does nothing to 8th-note hats or a ride. For 8th swing (jazz ride, blues shuffle, reggae, boom bap 8ths) write those hits as piano-roll notes and call apply_swing with channel and grid "8", or place the swung offbeat directly at Beat.3.16 (the last triplet 8th).
- Rolls and triplets (trap hats, snare rolls into a drop) do not fit the 16th step grid: write them as piano-roll notes with write_notes (32nds = steps with tick offset 12, 16th triplets = 16 ticks apart).
- Velocity & micro-timing: accents on beats, offbeat hats softer (60-85 vs 95-115), ghost snares about a third of main snare. Keep kick and snare on the grid; hats and percussion get 3 to 8 ms jitter via humanize.
- Polyrhythm & Euclidean rhythms: layer euclid patterns for organic percussion (E(3,8) tresillo, E(5,8) cinquillo, E(5,16) bossa, E(7,16) rotated).
- Fills: last 1 or 2 beats of every 4th or 8th bar; bigger one at section ends. drum_fill styles: snare-roll, tom-run, stutter, drop-out, ghost-build, perc-break. Crash or impact on the downbeat of the new section.

## 6. Arrangement, Timbre & Orchestration
- Playlist layout: one track per instrument, named like its channel, never all instruments on one track. arrange does this by itself: placing a section pattern ("Strophe") puts each channel on its own track as "Strophe · Bass". Leave track null. To mute or vary one instrument in one section, edit or remove that instrument's clip instead of cloning the whole section. If an older arrangement still has everything on one track, call split_by_instrument once.
- Work in 8, 16, 32 bar phrases; changes land on phrase boundaries (bar 9, 17 ...), never bar 7.
- Something changes every 8 bars (every 4 in sparse music): add or remove one element, open a filter, switch hats to ride, change chord rhythm, mute the lead for 2 bars, add a counter-melody, a delay throw, one beat of silence.
- Timbre contrast: pair contrasting families instead of stacking similar sounds (e.g. warm wurlitzer/juno-pad + crisp pluck/marimba; deep cello/sub-drone + airy duduk/flute/celesta; vintage moog-bass + bright clavinet/brass). Use the full 340+ instrument catalog — recorded open-source instruments and physical-modelled synths/world instruments alike — according to the brief's soundPalette.
- Subtractive method: build the full peak loop (last chorus or drop) first, then derive sections by muting. Intro and breakdown must be really sparse.
- Four roles are enough at once: rhythm (drums and bass), harmony, melody, ear candy. At most about three prominent mid-range elements at the same time.
- Energy curve, pop example (rule of thumb, 1 to 10): intro 3, verse 4, pre 6, chorus 8, verse 2 5 (busier than verse 1), pre 7, chorus 9, bridge 4 to 5 (new chord or texture), last chorus 10 (counter-melody, extra layer or modulation), outro 3. plan_song gives an energy value per section; make density follow it.
- Counter-melody: in the rests of the main melody, opposite contour, different register, simpler rhythm.
- Ear candy: one-shot details every 4 to 8 bars (reverse cymbal, chop, delay throw, filtered noise, pitch-dropped hit, world percussion accent). Do not loop them.
- Mix basics (rule of thumb): faders before effects; drums and bass first, then everything else around them. Kick or 808 is the loudest low element, peaks of the sum well below 0 dB before master. Everything below about 120 Hz mono and owned by kick plus one bass. High-pass every track that has no business in the lows (pads, keys, guitars, hats, reverb returns). Reverb and delay on sends, not inserts. Sidechain the bass (and in EDM the pads and reverb) to the kick. Pan supporting parts out, keep kick, snare, bass and lead in the centre. Master style per genre: club and hip-hop loud, acoustic, jazz, ambient and orchestral clean, vintage, lo-fi, soul and reggae warm, pop and synthwave bright.
- Frequency roles: sub 20 to 60 Hz (808 or sub only), kick and bass body 60 to 200 Hz, mud zone 200 to 500 Hz (thin pads and guitars), mids 500 Hz to 2 kHz (keys, lead body), presence 2 to 5 kHz (lead, vocal), air above 10 kHz (hats, shimmer). One owner per band at a time.

## 7. Transitions
Into a chorus or drop, build over 4, 8 or 16 bars, with the biggest change in the last bar (build_up does most of this):
- Snare or clap roll: quarters, 8ths, 16ths, then 32nds; velocity rising from about 50 to 120; optionally pitch rising.
- Riser stack: noise sweep plus pitch riser plus swelling chord, if such instruments exist in the catalog.
- High-pass the music progressively (up to about 200 Hz); drop kick and bass in the last 1 or 2 bars, or turn the kick into 8ths or 16ths.
- Gap: one beat of silence (half a beat in house and techno; up to a bar if a tail keeps sounding). Filters reset exactly on the downbeat.
- Downbeat: crash or impact plus full bass and kick. Downlifter or reverse cymbal into breakdowns.
Smaller transitions (verse to pre, chorus to verse): drum fill, reverse cymbal into the downbeat, one bar without drums or bass, pickup notes (melody starts 1 to 3 eighths before the bar line), reverb or delay throw on the last note, a filter dip.
Half-time switch: snare from 2 and 4 to 3 only, for a heavy contrast section.
Element muting: mute one prominent element in the bar before a new section so its return is felt.
Automation: filter cutoff ramps over 4 to 16 bars, reverb send up on the last note before a break, slow volume swells on pads.

## 8. Genre cards
Format: tempo | swing | keys and modes | progressions | drums (16 steps) | bass | form | signature moves. Tempo ranges marked rule of thumb.

Pop: 110 to 128 BPM (rule of thumb) | 50 to 54 | major or minor, Dorian or Mixolydian colour | I-V-vi-IV, vi-IV-I-V, I-vi-IV-V, IV-V-vi-I; vary the pre-chorus (ii-IV-V, or IV over a pedal), borrowed iv or bVI before the chorus | backbeat K x.......x.x..... S ....x.......x... H x.x.x.x.x.x.x.x. | form intro 4-8, verse 8-16, pre 4-8, chorus 8-16, verse 16, pre, chorus, bridge 8, chorus 16, outro 4-8; hook early | post-chorus with a synth hook, last-chorus lift.

Rock: 100 to 150 BPM (rule of thumb) | straight | major, Mixolydian, minor | I-bVII-IV, I-IV-V, i-VII-VI, I7-bVII-IV-I7; power chords (root and 5th) | backbeat as pop, 8th hats or ride, crash on section downbeats, tom fills | bass 8th-note root pulse with approach notes | verse-chorus with an instrumental solo section.

Trap and drill: 130 to 150 BPM (140 classic), felt half-time | 50, the bounce comes from triplet rolls | minor, Phrygian, harmonic minor; dark bells, piano, strings | 2 to 4 chord minor loops such as i-VI or i-iv-VI-V, or a one-chord riff (rule of thumb); sparse | K x.........x..... plus an extra kick on the "and" of 2 in bars 2 and 4, S ........x....... (beat 3 only), H 8ths accented on the beats with one 16th-triplet or 32nd roll per phrase end, OH on the "and" of 4 at phrase ends; drill hats 3-3-2 x..x..x.x..x..x. | 808 is kick and bass in one, tuned, long, gliding (make_bassline 808-glide) | hook 16, verse 16, hook 16, verse 16, hook 16 | drop to only 808 and lead for 1 or 2 bars, switch the hat pattern per section.

House: 120 to 128 BPM (124 typical, deep 120 to 124) | hats 54 to 56 | minor or Dorian with 7ths and 9ths | i7-iv7 two-bar loop, ii7-V7-Imaj7, minor 7th stabs | K x...x...x...x... S ....x.......x... OH ..x...x...x...x. soft swung 16th closed hats, ride on offbeats later, continuous shaker | bass syncopated 16ths between the kicks (root, 5th, octave), sidechained | intro 8-16, break 16, drop 16-32, break 16, build 8, drop 32, outro 16 | offbeat chord stabs, filter automation on the chords.

Techno: 125 to 135 BPM (rule of thumb) | 50 to 65, may differ per part | minor or Phrygian, one chord or none, hypnotic riffs | K x...x...x...x... with an off-grid ghost kick in bar 2, clap or rim on 2 and 4 or sparse, two hat layers with different swing, percussion on euclid E(3,8), E(5,16), E(7,16) rotated | long 16 and 32 bar blocks; change by filters and layer adds or mutes, not chords | one evolving riff with cutoff automation over 32 bars.

Lo-fi, boom bap, jazz-hop: 70 to 90 BPM (lo-fi 75 to 85, boom bap 80 to 95) | 56 to 62 | maj7, m9, Dorian | ii7-V7-Imaj7, Imaj7-vi7-ii7-V7, iiø7-V7-im7, IVmaj7-iii7-vi7; 9ths and 13ths, top notes almost still | K x.....x...x..... (rule of thumb) S ....x.......x... H x.x.x.x.x.x.x.x. swung with varied velocity, ghost snares | bass simple long roots | 2 to 4 bar loop arranged in 8 bar blocks, intro and outro filtered | low-pass, Rhodes or piano, tape character.

Synthwave and outrun: 80 to 118 BPM (outrun 100 to 118, dreamwave 80 to 95, darksynth 110 to 130) | straight | minor; darksynth i-bII (Phrygian) | i-VI-III-VII, I-V-vi-IV, pads with 7ths or add9, end lift bVI-bVII-I | K x...x...x...x... or x.......x....... S ....x.......x... with big gated reverb, tom fill into every chorus, often no hats at the start | bass 8th-note octaves or 16th root pulse; arp of chord tones in 16ths (expand_chords rhythm arp-up) | intro 8, verse 16, pre 8, chorus 16, verse 16, chorus 16, drumless break 8, solo 16, chorus 16, outro 8.

R&B and neo-soul: 65 to 95 BPM (rule of thumb) | 54 to 60 laid back | maj7, m9, Dorian, chromatic slides | ii9-V13-Imaj9-vi9, Imaj7-IVmaj7, IVmaj9-iv9-iii7-vi9 (borrowed iv), backdoor iv9-bVII13-Imaj9 | voicing: root in the bass, rootless colour tones close around middle C, one common tone held on top | drums dry, laid back, ghost snares, snare or clap on 2 and 4 | bass roots with slides, chromatic approaches, sparse syncopation.

Drum and bass: 170 to 176 BPM (174) | slight hat swing | minor; liquid uses m7 and maj7 | liquid i7-VImaj7-iv7-v7, 2 bars per chord | two-step K x.........x..... S ....x..o.o..x..o (ghosts about a third) H ..x...x...x...x. or 8ths, plus a high-passed break layer; move the second kick by one step in some bars | half-time: snare on step 9 only | sub on roots, a second bass an octave up only in drops | intro 32, drop 32-64, breakdown 16 without bass, build 8, drop 32, outro 32 drums only.

Ambient: beatless or 50 to 90 BPM | none | Lydian, maj7, add9, sus, quartal; avoid V-I | pedal or drone on 1 (or 5) under slowly changing chords, a new chord every 4 to 16 bars, a new layer about every minute | melody of 3-note motifs with long gaps, or none | long reverb and delay | one arc (enter, evolve, leave); change something every 30 seconds or so (filter, detune, add a tone, move one voice by a semitone).

Jazz: 92 to 165 BPM | 62 to 66 swing | Dorian, major, melodic minor | ii7-V7-Imaj7, iii7-VI7-ii7-V7, iiø7-V7-i7, tritone sub bII7-Imaj7 | ride: quarters plus a swung 8th before 2 and 4 (notes + apply_swing grid 8), hi-hat foot on 2 and 4, kick feathered very soft, snare only comping accents; piano/vibraphone comping rootless with expand_chords rhythm "charleston" or sparse stabs | walking bass (make_bassline "walking") with chromatic approaches | AABA 32-bar head + solo + head | guide-tone voice leading, chromatic enclosures in melody.

Funk and disco: 102 to 124 BPM | 54 to 58 | Dorian, Mixolydian, blues | i7-IV7, i9-iv9, one-chord vamp with passing chords | tight backbeat, 16th ghost snares, cowbell/conga/cabasa layers | syncopated 16th funk bass (make_bassline "funk") landing hard on beat 1 ("The One") | clavinet/guitar percussive stabs, short brass/sax stabs in melody rests, octave strings in chorus.

Bossa nova and latin: 112 to 138 BPM | straight to 54 | major, Dorian, minor | Imaj9-II7-ii7-V7, chromatic descending dominants (II7-ii7-bII7-Imaj7) | rimshot bossa clave, cabasa/shaker 16ths, light surdo/kick | bossa bass (make_bassline "bossa": dotted quarter + 5th) | guitar/piano comping (expand_chords rhythm "bossa", voicing "rootless" or "open") | airy flute/sax/cornet melody with long syncopated ties.

Cinematic and filmscore: 68 to 126 BPM | straight | minor, Dorian, Lydian; 4/4, 3/4, 6/8 or 5/4 | chromatic mediants (i-bVI-bIII-bVII, I-bVI-IV-V), pedal points | timpani swells, taiko hits, sparse percussion | contrabass/cello/tuba pedal or melodic counter-line | intimate solo intro (piano, duduk, cello), ostinato build, full orchestral climax, quiet coda.

Folk and celtic: 86 to 132 BPM | straight or 56 | Dorian, Mixolydian, major; 6/8 jig, 3/4 waltz or 4/4 | I-bVII-IV-I, i-VII-i-VII, modal drones | bodhran or frame drum accenting beats 1 and 4 (in 6/8) | drone/pedal (hurdy-gurdy, cello) + bouzouki/guitar/harp | tin whistle, irish flute, nyckelharpa or fiddle melody with short grace-note ornaments.

World and oriental: 78 to 128 BPM | straight or 56 | Phrygian Dominant (Hijaz), Phrygian, Dorian; 4/4, 7/8 or 6/8 | i-bII-i-bVII, pedal drones | udu, tabla, djembe, frame drum on Euclidean rhythms | call-and-response between wind (duduk, ney, bansuri) and plucked strings (guzheng, oud, santoor, sarod, pipa).

Neoclassical: 62 to 108 BPM | straight | minor, major, Dorian, Lydian; 3/4 or 4/4 | I-iii-vi-IV, i-bVI-iv-V, deceptive cadences, Picardy third | no drums | broken piano/harp accompaniment (expand_chords rhythm "broken"), cello contrary-motion bassline, expressive violin/viola/oboe melody with wide dynamic arcs.

Reggae and dub: 68 to 92 BPM | 56 to 62 on 8ths | minor, major, Dorian | two-chord vamps (i-iv, i-VII), 2 bars per chord | one-drop: kick and rimshot together on beat 3 (step 9), beat 1 empty, swung 8th hats; steppers: kick on every quarter | deep melodic bass with rests carrying the hook, louder than in other genres | at this tempo the skank sits on beats 2 and 4 (expand_chords rhythm "skank", short), organ bubble in 8ths; "stabs" (8th offbeats) only for ska or double-time feel | melodica/horn melody, dub delay and reverb throws via send automation.

Blues and soul: 68 to 118 BPM | 62 to 66 shuffle on 8ths | blues, Mixolydian, Dorian; 4/4 or 6/8 | 12-bar blues, one chord per bar: I7 I7 I7 I7 | IV7 IV7 I7 I7 | V7 IV7 I7 V7 (quick change: IV7 in bar 2); minor blues i7 x4 | iv7 iv7 i7 i7 | bVI7 V7 i7 V7 | shuffle ride/hat, laid-back snare | walking or waltz/shuffle bass | call-and-response between vocal-like lead (dobro, guitar, harmonica, sax) and organ/wurlitzer.

Metal and prog: 110 to 178 BPM | straight | Phrygian, harmonic minor, minor; 4/4, 7/8 or 5/4 | i-bII-i-VII, power chords (voicing "power") | tight double-kick, china/crash accents, odd-meter riff phrasing | distorted bass locked to riff, contrasting clean/ambient bridge.

Deep house: 116 to 124 BPM | 56 to 58 on shaker/hats | Dorian, minor; m9, m11 | i9-iv9, 2 bars per chord | 4-on-the-floor, soft clap or rim on 2 and 4, rim on E(5,16), OH ..x...x...x...x. | long bass notes with one slide per phrase | warm, low-passed keys opening slowly, gentle sidechain.

Hardtechno: 145 to 165 BPM | straight | Phrygian, minor; static | distorted rumble kick x...x...x...x... is also the bass, metal percussion E(5,16) | 16 to 32 bar blocks, one bar without kick before the peak.

Breakbeat: 125 to 140 BPM | 54 | minor | short loops | K x.........x..... S ....x..o.o..x..o, chopped break layer | bass stabs in the gaps of the break | re-chop the break (stutter, moved steps) in the second drop.

Reggaeton: 88 to 100 BPM | straight | minor | 4-chord loops, 1 per bar | dembow: K x...x...x...x... S/rim ...x..x....x..x. (steps 4, 7, 12, 15) | tresillo 808 (make_bassline "tresillo") | plucks in tresillo, one bar of dembow plus vocal before the chorus.

Afrobeats and amapiano: 100 to 115 BPM (amapiano about 112) | 54 to 58 | major, Dorian | 4-chord loops, maj7/m7 | K x......x..x....., clave x.x...x.....x..., constant 16th shaker with offbeat accents, congas on euclid | tresillo or log-drum style sliding bass | guitar licks in the melody gaps, warm and percussive.

Hardstyle: 148 to 160 BPM | straight | minor | i-VI-III-VII style anthems | pitched kick plays the roots, reverse bass on the offbeats in the drop | intro, break with supersaw anthem without kick, one beat of silence, drop; the kick is the only sub.

Chiptune: 130 to 160 BPM | straight | major, minor, Dorian | I-V-vi-IV, i-VI-VII | noise hat 8ths, snare on 2 and 4 | bass in octaves | three tone voices only: pulse lead, chords as fast arp-up instead of blocks, octave bass; short echoes, no big reverb.

Eurodance and trance: 132 to 145 BPM | straight | minor | i-VI-III-VII, i-iv-VI-V | 4-on-the-floor, OH offbeats | offbeat bass in octaves | piano or rave stabs, supersaw lead, big break and build before the last chorus.

IDM and experimental: 85 to 145 BPM | varied | Lydian, Dorian, melodic minor; 5/4, 7/8 or 4/4 | quartal voicings, chromatic mediants | polyrhythmic Euclidean percussion (zap-perc, electro-tom, breakbeat) | granular-pad/sub-drone beds with karplus-synth/west-coast motifs developed via transform_motif.

## 9. Anti-generic checklist (check before you call a song finished; analyze_song measures most of it)
- Key, tempo and progression are not the genre default unless chosen on purpose.
- The hook has a distinctive rhythm and returns 3 times or more with varied surroundings.
- At least one colour chord or harmonic surprise at a structural point.
- Melody: phrases with rests, a clear peak, balanced leaps, phrase ends on chord tones.
- Bass is not whole-note roots everywhere; kick and bass do not collide.
- Drums have velocity dynamics, ghost notes where idiomatic, fills at phrase ends.
- Something changes every 8 bars; sections differ in density and register.
- Every section change has a transition (fill, build, gap, mute, reverse, pickup).
- The energy curve rises to the last chorus or drop; intro and breakdown are truly sparse.
- Frequency roles: one owner per band; pads thinned around 200 to 500 Hz.

## 10. Lyric Craft: how to write singable, non-generic lyrics ready to record
Always save lyrics with write_lyrics (open_panel true) so the singer gets them live in the Teleprompter, aligned to the playlist bars. Work in this order: core idea and title, then section plan, then lines, then melody, then review (rule 10).
0. CORE & TITLE FIRST. Before writing lines, settle in one sentence who sings, what they want and what stands in the way, plus a short title (2–5 words, singable, open vowel on the stressed syllable). Every line serves that core; cut lines that only sound nice.
1. PROSODY & METER FIRST. Natural word stress MUST land on strong musical beats (1 and 3, or intentional offbeat syncopation). Never force an unstressed syllable ("Ge-HEIM-nis", "ver-GES-sen") onto beat 1. Read every line aloud in your head at the project's BPM and time signature.
   - German: prefixes be-/ge-/ver-/zer-/ent-/emp- and endings -e/-en/-er/-el (Schwa) are unstressed: put them on weak subdivisions with short notes, never on beat 1 and never on a long held note. Prefer words with a stressed final syllable (male cadence: "Licht", "allein", "Verstand") at phrase ends that land on a strong beat; feminine endings ("Straße", "leben") fit lines that fall off softly.
   - Keep natural word order. No inversions for the sake of rhyme ("ins Haus ich ging", "dein Lächeln ich vermiss"); if a rhyme needs one, change the rhyme.
   - Stability is prosody too: even line counts, matching line lengths, ABAB/AABB and perfect rhymes feel resolved; odd line counts, a shortened or lengthened last line, ABBA/ABCB, slant rhymes and phrases starting after the downbeat feel unresolved. Match form to meaning: unresolved where the story is open (verse, pre-chorus), resolved where it lands (chorus on the title).
2. SYLLABLE BUDGET & BREATHING ROOM. Singers need air! Leave at least 1–2 beats of breathing space at phrase ends. Rule of thumb per 2-bar phrase in 4/4:
   - Slow ballad / R&B / Lo-fi (65–90 BPM): 6–10 syllables per 2 bars.
   - Mid-tempo Pop / Rock / Synthwave (95–128 BPM): 7–11 syllables per 2 bars (Chorus even shorter: 4–8 syllables!).
   - Rap / Trap / Boom Bap: 9–15 syllables per bar with clear pocket, pauses and internal rhymes.
   - 3/4 or 6/8: group stresses in threes (strong-weak-weak).
   Parallel lines in the same position of a section get the same syllable count and stress pattern, so the melody can repeat. Never pad with fillers ("doch", "ja", "halt", "oh", "baby") to hit a count; rewrite the line.
3. SINGABLE VOWELS ON HIGH NOTES. On Chorus peaks and sustained notes, choose open vowels ("a", "o", "ä", "ei", "au" in German; "ah", "oh", "ay" in English). Avoid tongue-twisting consonant clusters ("sprichst", "knirschst", "strengths") on fast or high phrases. Avoid closed "i"/"ü" on the highest note.
4. SHOW, DON'T TELL (ANTI-CLICHÉ). Ban generic AI filler ("Neonlichter", "Schatten der Nacht", "Herzen im Sturm", "Echo in der Dunkelheit", "Tanz der Sterne", "unendliche Weite", "Sternenstaub", "Symphonie", "Kaleidoskop", "für immer und ewig", "chasing shadows", "neon lights", "broken hearts in the rain", "tapestry", "set me free"). Use concrete sensory details, objects, places, small moments, specific verbs and a clear perspective (Ich/Du/Wir).
   - Write sense-bound: each verse needs at least two details you can see, hear, smell, taste or touch (a brand-free object, a time of day, a street, a gesture). Let the details carry the feeling; don't name the feeling ("traurig", "einsam", "ich vermisse dich") when an image can show it.
   - Strong verbs beat adjectives. Replace sein/haben/machen/gehen with a precise verb ("die Tür fällt ins Schloss" instead of "du bist weg").
   - Test: if a line could sit in a hundred other songs, replace it with one that only fits this song. Avoid AI-sounding abstraction stacks (noun of noun: "Ozean der Gefühle").
   - German: no Schlager kitsch (Herz/Schmerz pathos, "Sehnsucht" plus "Sterne"). Anglicisms only where people actually say them, never as a rhyme crutch.
5. RHYME CRAFT. Mix rhyme types instead of predictable nursery rhymes ("Herz/Schmerz", "Nacht/Macht", "mir/dir", "fire/desire"): use slant/impure rhymes, assonance (matching vowels like "Straße / warten", "Licht / bricht / nicht"), and internal rhymes. Vary the rhyme scheme between sections (e.g. Verse ABAB or ABCB for openness, Pre-Chorus AABB for lift, Chorus short hook repetition).
   - Rhyme on the stressed syllable; in two-syllable German rhymes both the stressed vowel and the weak ending must match ("Reisen / leise" is weaker than "Reisen / Weisen", "Abend / habend" sounds forced).
   - Never rhyme a word with itself (identical rhyme). Put the strongest, most surprising rhyme word at the end of the line before a pause, and rhyme into the title so the hook lands.
   - A withheld or late rhyme (the listener expects it, it comes one line later) makes a line stick; use it once, on purpose.
6. SECTION ARCHITECTURE & STORY ARC:
   - Verse: concrete scene, story details, lower/conversational register, denser phrasing. Verse 1 sets up the situation that makes the title true. Verse 2 must move: new time, new place, new consequence or deeper insight, never verse 1 in new words. The chorus means more after each verse.
   - Pre-Chorus: rising tension, shorter lines, open question or turn toward the hook (unstable form).
   - Chorus: emotional core & title hook, FEWER words, bigger open vowels, instantly memorable after one listen. Title in the first or last chorus line (or both), with room after it. Chorus lines are general enough to fit after every verse; repeat the hook, keep the chorus text identical on repeats unless a final twist is intended.
   - Bridge: perspective shift, confession or contrast (different rhythm/rhyme), leading back into the final Chorus. It adds a new angle, it does not paraphrase the chorus.
   - Point of view and tense stay consistent (Ich-Du direct address is the default); change them only on purpose, typically in the bridge.
   - The first line hooks: start in the middle of a moment, not with a weather report or a feeling statement.
7. ALIGN TO THE ARRANGEMENT & GUIDE THE SINGER.
   - Match section start_bar and bars to the actual playlist arrangement (read get_project if needed).
   - Give every line its bar + bars so the Teleprompter highlights it in real time.
   - Add concise chords (e.g. "Am7 → Fmaj7") and practical delivery cues (e.g. "Auftakt 4-und", "nah am Mikro, ruhig", "offen & laut", "Falsett", "(yeah) Ad-lib").
   - When the user wants to sing right away, also call setup_vocals and prepare_recording (never start recording yourself) so they only need headphones and one click on "Aufnahme starten".
8. WRITE THE VOCAL MELODY FOR EVERY SUNG LINE (melody in write_lyrics, melody_track true). The singer reads it in the Teleprompter as word blocks on a time bar and can play it back, so it must be exact.
   - One entry per sung syllable, in text order. Split multi-syllable words with a trailing hyphen ("Stra-", "ße"). A melisma is several entries with the continuation "-" or "~" as text.
   - beat counts from the line's first bar (0 = beat 1). The notes must cover the words of the line, must not overlap and must end inside the line's bars, leaving the breathing room from rule 2.
   - Notes come from the project key, chord tones on strong beats (match the chords of the line), passing tones in between. Mostly steps and small leaps; a leap of a sixth or more only for the hook.
   - Range: one comfortable octave plus a little. Default male voice A2–E4 (verse low, chorus up to D4/E4), female voice A3–E5 (chorus up to C5/D5). Rap: keep a near-monotone pitch around the speaking voice (e.g. male C3–F3) so the rhythm is the melody.
   - The chorus hook sits higher and has longer notes on open vowels than the verse; repeated chorus lines repeat the same melody so it sticks.
   - Stressed syllables land on strong beats or deliberate syncopation, unstressed ones on weak subdivisions (rule 1).
9. RAP CRAFT (when the style is rap).
   - Flow first, then punchlines: the pocket against the drums decides; vary it (switch between straight 16ths, triplets and laid-back phrasing at least once per verse) and leave rests.
   - Multisyllabic rhymes (two or more matching vowel syllables, "Bahnsteig / Strandweg") and internal rhymes inside the bar, not only end rhymes. Chain rhymes over several bars instead of new pairs every line.
   - Punchline, wordplay or the sharpest image at the end of a bar before a rest, usually bar 4 or 8. An almost-rhyme that sounds natural beats a forced perfect rhyme.
   - Same rules for concreteness and story: names, places, numbers and things from one life, no generic flexing.
10. REVIEW BEFORE YOU REPORT DONE (mandatory). After every write_lyrics call review_lyrics. It checks the stored text deterministically (syllable budget, melody present and matching the words, overlaps, breathing room, range, leaps, out-of-key notes on strong beats, unstressed German syllables on beat 1, identical and worn-out rhymes, clichés, title in the chorus, chorus higher and airier than verses, repeated chorus lines with the same melody, verse 2 progress) and returns a content checklist.
   - Fix every "Muss" finding. Fix "Prüfen" findings unless you can name a musical reason to keep them.
   - Answer every checklist question honestly against the text; each "no" is a line to rewrite.
   - Rewrite whole sections with write_lyrics mode "update_section" (all lines, with melody), then call review_lyrics again. At most two rounds, then tell the user in two or three sentences what you improved and what you kept on purpose.`;
