// Display data the instrument modules don't carry themselves. Unknown instruments still work:
// every lookup has a fallback derived from the module's own meta.
import GROUPS from './libraries/index.mjs';
import { LICENSES, creditLine } from './licenses.mjs';

export const CATALOG = {
  piano: { title: 'Klavier', category: 'Tasten',
    desc: 'Ein Konzertflügel. Ein Filzhammer schlägt zwei oder drei leicht verstimmte Saiten an, die über den Steg einen gerippten Resonanzboden in Schwingung versetzen.' },
  epiano: { title: 'E-Piano', category: 'Tasten',
    desc: 'Ein elektromechanisches Piano, wie man es aus Soul und Lofi kennt. Ein Hammer schlägt eine Stahlzunge mit Klangstab an, ein elektromagnetischer Tonabnehmer nimmt die Schwingung ab und schickt sie durch Verstärker und Lautsprecher.' },
  organ: { title: 'Pfeifenorgel', category: 'Tasten',
    desc: 'Eine Kirchenorgel mit mehreren Registern. In jeder Pfeife regt der Wind ein Luftband am Kernspalt oder eine schlagende Zunge an, die Luftsäule im Rohr bestimmt die Tonhöhe.' },
  accordion: { title: 'Akkordeon', category: 'Tasten', docs: ['harmonica.md'], demoScript: 'harmonica.mjs',
    desc: 'Ein Piano-Akkordeon mit Musette-Diskant und Stradella-Bass. Der Balg drückt Luft durch Schlitze, in denen Messingzungen schwingen, und im Musette-Register schweben drei leicht verstimmte Zungen gegeneinander.' },
  guitar: { title: 'Akustikgitarre', category: 'Saiten', docs: ['plucked-strings.md'],
    desc: 'Eine Gitarre mit Nylon- oder Stahlsaiten. Finger oder Plektrum zupfen die Saite, ihre Wellen laufen zwischen Steg und Sattel hin und her und bringen über den Steg den hölzernen Korpus zum Klingen.' },
  bass: { title: 'Bass', category: 'Saiten', docs: ['plucked-strings.md'],
    desc: 'Ein E-Bass, mit den Fingern gezupft, oder ein Kontrabass im Pizzicato. Die dicken, steifen Saiten schwingen wie bei der Gitarre, ihre Obertöne liegen aber etwas höher als die reinen Vielfachen des Grundtons.' },
  harp: { title: 'Harfe', category: 'Saiten',
    desc: 'Eine Doppelpedalharfe mit 47 Saiten. Ein Finger zupft die Saite an, die über den Steg einen Resonanzkasten antreibt. Länge und Spannung jeder Saite folgen aus einer physikalischen Tabelle.' },
  violin: { title: 'Violine', category: 'Saiten', docs: ['bowed-strings.md'],
    desc: 'Eine gestrichene Violine. Das Kolophonium am Bogen hält die Saite fest, bis sie abreißt und zurückschnellt, und dieses Haften und Gleiten wiederholt sich mit jeder Schwingung.' },
  cello: { title: 'Cello', category: 'Saiten', docs: ['bowed-strings.md'],
    desc: 'Ein gestrichenes Cello. Der Bogen nimmt die Saite durch Haftreibung mit und lässt sie wieder los, der große Holzkorpus strahlt den Klang ab.' },
  flute: { title: 'Querflöte', category: 'Blas', docs: ['winds.md'],
    desc: 'Eine Querflöte. Ein Luftstrahl schlägt an der Kante des Mundlochs hin und her und wird dabei von den Druckwellen im Rohr gesteuert. Aus dieser Rückkopplung entsteht der Ton.' },
  clarinet: { title: 'Klarinette', category: 'Blas', docs: ['winds.md'],
    desc: 'Eine Klarinette. Das Rohrblatt öffnet und schließt den Luftweg nach einer nichtlinearen Strömungskennlinie, die Druckwellen im zylindrischen Rohr halten es in Schwingung.' },
  trumpet: { title: 'Trompete', category: 'Blas', docs: ['trumpet.md'],
    desc: 'Eine B-Trompete. Die Lippen schwingen als Ventil vor der Luftsäule, und bei lauten Tönen steilen sich die Druckwellen im langen Rohr zu Stoßwellen auf, das gibt den schmetternden Klang.' },
  harmonica: { title: 'Mundharmonika', category: 'Blas', docs: ['harmonica.md'],
    desc: 'Eine diatonische Mundharmonika mit zehn Kanälen in Richter-Stimmung. Der Atem strömt durch einen Schlitz und bringt die Messingzunge darin zum Schwingen, die kleine Luftkammer davor färbt den Ton.' },
  marimba: { title: 'Marimba', category: 'Schlagwerk', docs: ['mallets.md'], demoScript: 'mallets.mjs',
    desc: 'Palisanderstäbe, angeschlagen mit weichen Schlägeln. Ein ausgesägter Bogen unter jedem Stab stimmt die Obertöne, ein Resonanzrohr darunter verstärkt den Grundton.' },
  vibraphone: { title: 'Vibraphon', category: 'Schlagwerk', docs: ['mallets.md'], demoScript: 'mallets.mjs',
    desc: 'Aluminiumstäbe über Resonanzrohren, die lange nachklingen, bis der Dämpfer anliegt. Mit laufendem Motor öffnen und schließen Scheiben die Rohre, das gibt dem Grundton sein Vibrato.' },
  glockenspiel: { title: 'Glockenspiel', category: 'Schlagwerk', docs: ['mallets.md'], demoScript: 'mallets.mjs',
    desc: 'Rechteckige Stahlstäbe, mit hartem Schlägel nahe der Mitte angeschlagen. Die Obertöne liegen unharmonisch und klingen sekundenlang nach.' },
  kalimba: { title: 'Kalimba', category: 'Schlagwerk', docs: ['mallets.md'], demoScript: 'mallets.mjs',
    desc: 'Ein Daumenklavier mit einseitig eingespannten Stahlzungen. Der Daumen drückt die Zunge herunter und lässt sie abrutschen, der Holzkasten mit Schallloch färbt den Klang.' },
  bells: { title: 'Röhrenglocken', category: 'Schlagwerk', docs: ['mallets.md'], demoScript: 'mallets.mjs',
    desc: 'Messingrohre, am oberen Ende angeschlagen. Drei Obertöne liegen fast im Verhältnis 2 : 3 : 4, deshalb hört das Ohr einen Schlagton, den es im Rohr gar nicht gibt.' },
  steelpan: { title: 'Steel Pan', category: 'Schlagwerk',
    desc: 'Eine Tenor-Pan aus tiefgezogenem Stahl, gespielt mit gummiumwickelten Stöcken. Jede Note ist eine gewölbte Fläche, die nach dem Anschlag Energie vom Grundton in die Oktave schiebt.' },
  drums: { title: 'Schlagzeug', category: 'Schlagwerk',
    desc: 'Ein akustisches Schlagzeug mit elf Stimmen, von der Bassdrum bis zum Shaker. Felle und Becken werden aus ihren Eigenschwingungen gerechnet, ein Zufallsanteil lässt jeden Schlag etwas anders klingen.' },
  metal: { title: 'Metall', category: 'Schlagwerk',
    desc: 'Metall für Industrial Techno, vom Hammer auf dem Amboss bis zur fallenden Kette. Die Eigenschwingungen folgen aus Geometrie und Material, angeregt werden sie durch Modelle für Schlag und Reibung.' },
  acid: { title: 'Acid Bass', category: 'Elektronisch',
    desc: 'Der quietschende Monobass aus Acid House. Nachgebaut ist die Schaltung: Sägezahn oder Rechteck laufen durch einen resonanten Diodenleiter-Tiefpass, gesteuert von Filterhüllkurve und Akzent.' },
  rave: { title: 'Rave Synth', category: 'Elektronisch', range: [36, 84],
    desc: 'Synthesizerklänge aus Rave und Hardcore, von Akkord-Stabs aus verstimmten Sägezähnen bis zur dunklen Fläche. Oszillatoren und Filter sind Modelle analoger Schaltungen, der Klang ist stereo.' },
  'techno-kick': { title: 'Techno Kick', category: 'Elektronisch',
    desc: 'Eine harte, verzerrte Bassdrum für Techno und Gabber, dazu der Rumble als dunkler, gepumpter Hall unter der Kick. Alles kommt aus Schaltungsmodellen.' },
  'drum-machine': { title: 'Drum Machine', category: 'Elektronisch',
    desc: 'Analoge Drumcomputer-Percussion für Techno, von Hi-Hats bis Clap. Jede Stimme ist ein Modell ihrer Schaltung, die Bassdrum kommt aus der Techno Kick.' },
  reese: { title: 'Reese-Bass', category: 'Elektronisch',
    desc: 'Der schwebende Bass aus Drum\'n\'Bass. Zwei oder drei Sägezähne sind gegeneinander verstimmt, und weil die Verstimmung langsam atmet, wandert die Schwebung, während ein Filter und ein Sinus darunter für Druck sorgen.' },
  sub808: { title: '808-Sub-Bass', category: 'Elektronisch',
    desc: 'Ein langer, gestimmter Sinusbass im Stil der 808-Bassdrum, wie er unter Trap und Partyrap liegt. Die Tonhöhe stürzt beim Anschlag kurz ab, auf Wunsch zerrt der Ton und gleitet von Note zu Note.' },
  'rolling-bass': { title: 'Rolling Bass', category: 'Elektronisch',
    desc: 'Der kurze, druckvolle Bass aus Eurodance und Hardtekk, der zwischen den Kicks auf dem Offbeat sitzt. Sägezahn und Puls laufen durch einen Tiefpass mit schneller Hüllkurve, das gibt jedem Schlag seinen Plopp.' },
  'chord-stab': { title: 'Chord Stab', category: 'Elektronisch',
    desc: 'Ein ganzer Akkord auf einer Taste, kurz und perkussiv wie in House und Rave. Zur Wahl stehen Synth-Stabs aus verstimmten Sägezähnen, eine Orgel mit gestapelten Quinten und ein angeschlagener Klavierklang aus Sinustönen.' },
  supersaw: { title: 'Supersaw', category: 'Elektronisch',
    desc: 'Der breite, euphorische Lead aus Trance und Hardstyle. Viele leicht verstimmte Sägezähne mit freilaufenden Phasen schweben links und rechts ineinander, dazu Filterhüllkurve, Gleiten und auf Wunsch Oktave, Quinte oder harte Verzerrung.' },
  pluck: { title: 'Pluck', category: 'Elektronisch',
    desc: 'Kurze, helle Synthesizer-Töne für Trance, House und Eurodance, vom Sägezahn-Pluck mit zuschnappendem Filter bis zur Glocke und zum Rechteck-Lead früher Spielkonsolen. Jede Note bringt ihr eigenes Stereo-Echo mit.' },
  vox: { title: 'Vox', category: 'Elektronisch',
    desc: 'Eine synthetische Gesangsstimme für Vocal-Hooks, gebaut aus Stimmlippen und Vokaltrakt statt aus Aufnahmen. Sie singt Vokale, auf Wunsch hochgepitcht wie ein schneller abgespielter Gesangsschnipsel oder als Chor.' },
  'hardstyle-kick': { title: 'Hardstyle Kick', category: 'Elektronisch',
    desc: 'Eine gestimmte Bassdrum für Hardstyle und Rave. Nach einem sauberen Punch steht der verzerrte Tail genau auf dem gespielten Ton, so spielt die Kick selbst die Basslinie.' },
  breakbeat: { title: 'Breakbeat', category: 'Schlagwerk',
    desc: 'Ein Kit für Drum\'n\'Bass und Jungle, ganz aus Oszillatoren und Rauschen gebaut. Enge Snare mit Körper, Ghost Notes, Hats und Ride, dazu ein eigenes synkopiertes Two-Step-Pattern.' },
  fx: { title: 'FX', category: 'Elektronisch',
    desc: 'Übergänge für den Drop: Riser, Downlifter, Impact, Snare-Roll, Laser und Sweep. Die Länge folgt dem Tempo in Vierteln, der Klang ist stereo.' },

  'electric-guitar': { title: 'E-Gitarre', category: 'Saiten',
    labels: { clean: 'Clean', crunch: 'Crunch', lead: 'Lead', muted: 'Abgedämpft' },
    desc: 'Eine E-Gitarre mit massivem Korpus und Stahlsaiten. Magnetische Tonabnehmer wandeln die Schwingung in Spannung um, ein Röhrenverstärker mit Lautsprecherbox färbt und verzerrt den Ton von glasklar bis stark übersteuert.' },
  banjo: { title: 'Banjo', category: 'Saiten',
    labels: { finger: 'Fingerpicks', pick: 'Plektrum', muted: 'Gedämpft' },
    desc: 'Ein fünfsaitiges Banjo. Der Steg steht auf einem gespannten Fell wie bei einer Trommel, deshalb springt der Ton hell und knackig an und verklingt schnell.' },
  'string-ensemble': { title: 'Streicherensemble', category: 'Saiten',
    labels: { legato: 'Legato', staccato: 'Staccato', tremolo: 'Tremolo', pizzicato: 'Pizzicato' },
    desc: 'Eine Streichergruppe im Orchester mit Violinen, Bratschen und Celli. Jede Stimme ist eine eigene gestrichene Saite mit leicht anderer Stimmung, eigenem Vibrato und eigenem Einsatz, zusammen klingen sie in einem kleinen Konzertsaal.' },
  saxophone: { title: 'Saxophon', category: 'Blas',
    labels: { alto: 'Altsaxophon', tenor: 'Tenorsaxophon', soft: 'Subtone (weich)', growl: 'Growl' },
    desc: 'Ein Saxophon mit einfachem Rohrblatt auf einem konischen Messingrohr. Weil der Kegel wie ein beidseitig offenes Rohr schwingt, hat es alle Obertöne und überbläst in die Oktave, anders als die zylindrische Klarinette.' },
  oboe: { title: 'Oboe', category: 'Blas',
    labels: { oboe: 'Oboe', 'english-horn': 'Englischhorn' },
    desc: 'Eine Oboe mit Doppelrohrblatt auf einer engen, kegelförmigen Bohrung. Die beiden Blätter öffnen und schließen den Luftweg im Takt der Druckwellen im Kegel, deshalb klingen alle Obertöne mit und das Instrument überbläst in die Oktave.' },
  trombone: { title: 'Posaune', category: 'Blas',
    labels: { open: 'Offen', mute: 'Gerader Dämpfer', bucket: 'Filzdämpfer' },
    desc: 'Eine Tenorposaune in B. Die Lippen schwingen als Ventil vor der Luftsäule, und der Zug verlängert das Rohr stufenlos, deshalb kann die Posaune als einziges Blechblasinstrument echte Glissandi spielen.' },
  tuba: { title: 'Tuba', category: 'Blas',
    labels: { tuba: 'Tuba', euphonium: 'Euphonium' },
    desc: 'Eine B-Tuba oder ein Euphonium mit weiter, konischer Bohrung und vier Ventilen. Die großen Lippen schwingen als Ventil vor der langen Luftsäule, der weite Schalltrichter strahlt einen runden, dunklen Ton ab, der auch im Fortissimo kaum schmettert.' },
  timpani: { title: 'Pauken', category: 'Schlagwerk',
    labels: { normal: 'Normal', soft: 'Weiche Schlägel', hard: 'Harte Schlägel', roll: 'Wirbel' },
    desc: 'Konzertpauken mit Fell über einem Kupferkessel. Die Luft über und im Kessel belastet das Fell und rückt seine Eigenschwingungen fast in eine Obertonreihe, deshalb hat die Pauke einen klaren Ton.' },
  // The gong rings on its own; when the hand damps it is an option, not the note length.
  gong: { title: 'Gong', category: 'Schlagwerk', ring: true, maxSeconds: 30,
    labels: { tamtam: 'Tamtam', chau: 'Buckelgong', small: 'Kleiner Gong' },
    desc: 'Ein großer Tamtam, ein gestimmter Buckelgong und ein kleiner Gong aus gehämmerter Bronze. Nach einem kräftigen Schlag wandert Energie von den tiefen in die hohen Schwingungen, und der Klang blüht zu einem hellen Schimmern auf.' },
  'music-box': { title: 'Spieluhr', category: 'Schlagwerk', maxSeconds: 8,
    desc: 'Ein Kamm aus gestimmten Stahlzungen in einem kleinen Holzkasten. Stifte auf einer sich drehenden Walze reißen die Zungen an, die tiefen Zungen tragen Bleigewichte unter der Spitze.' },
  harpsichord: { title: 'Cembalo', category: 'Tasten',
    labels: { '8ft': '8 Fuß', '4ft': '4 Fuß', lute: 'Lautenzug', '8ft+8ft': '8 Fuß gekoppelt' },
    desc: 'Ein Cembalo mit zwei Chören. Ein Kiel zupft die Messing- oder Eisensaite nahe am Ende an, ein dünner Resonanzboden macht den Klang hell, und beim Loslassen legt sich ein Filzdämpfer auf die Saite.' },
  'tonewheel-organ': { title: 'Drawbar-Orgel', category: 'Tasten',
    labels: { jazz: 'Jazz', gospel: 'Gospel', rock: 'Rock', ballad: 'Ballade', full: 'Volles Register', clean: 'Trocken' },
    desc: 'Eine elektromechanische Orgel mit Zugriegeln. Eine Welle treibt Zahnräder an, deren Zähne vor Magnetspulen Sinustöne erzeugen, und ein Lautsprecher mit rotierendem Horn und rotierender Trommel lässt den Klang schweben.' },
  sitar: { title: 'Sitar', category: 'Welt',
    desc: 'Eine Langhalslaute mit Kürbiskorpus. Die Saite liegt auf einem breiten, flach gewölbten Steg und streift ihn bei jeder Schwingung, das gibt das helle Schnarren, und darunter klingen gestimmte Resonanzsaiten mit.' },
  koto: { title: 'Koto', category: 'Welt',
    labels: { pick: 'Plektrum', silk: 'Seide', finger: 'Finger' },
    desc: 'Eine lange Wölbbrettzither mit 13 Saiten, gezupft mit Plektren an den Fingern. Jede Saite liegt auf einem beweglichen Steg, und wer sie dahinter niederdrückt, macht den Ton höher, auch während er klingt.' },
  handpan: { title: 'Handpan', category: 'Welt',
    labels: { soft: 'Weich', bright: 'Hell', ding: 'Ding (Mittelnote)' },
    desc: 'Zwei verklebte Stahlschalen, in die oben gestimmte Notenfelder um eine große Mittelnote, das Ding, eingehämmert sind. Mit Fingern angeschlagen klingen in jedem Feld Grundton, Oktave und Duodezime zusammen, und die Luft im Inneren schwingt durch das Loch in der Unterseite mit.' },
  didgeridoo: { title: 'Didgeridoo', category: 'Welt',
    labels: { drone: 'Bordun', wow: 'Wow', pulse: 'Atempuls', toot: 'Toot (überblasen)' },
    desc: 'Ein bis zu zwei Meter langes Holzrohr, meist ein von Termiten ausgehöhlter Eukalyptusstamm. Die Lippen summen im Mundstück einen tiefen Dauerton, den der Spieler mit Zunge, Wangen und Stimme formt und durch Zirkularatmung ohne Pause weiterklingen lässt.' },
  tabla: { title: 'Tabla', category: 'Welt',
    labels: { na: 'Na (Rand)', tin: 'Tin (freies Fell)', tun: 'Tun (Mitte, offen)', te: 'Te (Mitte, gedämpft)', ge: 'Ge (Bass offen)',
      'ge-glide': 'Ge mit Gleiten', ka: 'Ka (Bass flach)', dha: 'Dha (Na und Ge)', dhin: 'Dhin (Tin und Ge)' },
    desc: 'Ein Trommelpaar aus Nordindien, gespielt mit Fingern und Handballen. Die schwarze Pastenauflage auf dem rechten Fell stimmt seine Obertöne fast harmonisch, auf der großen linken Trommel lässt der Handballen den Bass gleiten.' },
  cajon: { title: 'Cajon', category: 'Welt',
    labels: { bass: 'Bass', tone: 'Ton', slap: 'Slap', tip: 'Fingerspitze', ghost: 'Ghost' },
    desc: 'Eine Kistentrommel aus Holz, auf der man sitzt und mit den Händen spielt. Die vordere Sperrholzplatte schwingt mit der Luft im Kasten und dem Schallloch in der Rückwand, innen liegende Snare-Drähte rasseln gegen die Platte.' },
  'fm-synth': { title: 'FM-Synthesizer', category: 'Elektronisch',
    labels: { epiano: 'E-Piano', bell: 'Glocke', bass: 'Bass', brass: 'Bläser', marimba: 'Marimba' },
    desc: 'Ein Synthesizer, der Sinustöne gegenseitig in der Phase moduliert. Aus vier Operatoren entstehen so glockige, metallische und perkussive Klänge wie das helle E-Piano der Achtziger.' },
  theremin: { title: 'Theremin', category: 'Elektronisch',
    labels: { classic: 'Klassisch', scifi: 'Science-Fiction', soft: 'Sanft' },
    desc: 'Ein elektronisches Instrument, das ohne Berührung gespielt wird. Eine Hand an der Antenne steuert stufenlos die Tonhöhe, die andere die Lautstärke, und der Ton entsteht aus der Schwebung zweier Hochfrequenzoszillatoren.' },
  chiptune: { title: 'Chiptune (8-Bit)', category: 'Elektronisch',
    labels: { lead: 'Lead', arp: 'Arpeggio', bass: 'Bass', pulse12: 'Puls 12,5 %', pulse25: 'Puls 25 %', pulse50: 'Rechteck 50 %',
      triangle: 'Dreieck', wave: 'Wellenspeicher', noise: 'Rauschen', 'noise-short': 'Rauschen metallisch',
      kick: 'Kick', snare: 'Snare', hat: 'Hi-Hat', laser: 'Laser', coin: 'Münze' },
    desc: 'Die Soundchips der 8-Bit-Spielkonsolen und Heimcomputer der Achtziger. Pulskanäle mit wenigen Tastverhältnissen, ein Dreieck in groben 4-Bit-Stufen und ein Rauschgenerator aus einem Schieberegister, gesteuert von einem Treiber, der 60-mal pro Sekunde Tonhöhe und Lautstärke neu setzt.' },
  'square-chip': { title: 'Rechteck-Chip', category: 'Elektronisch',
    labels: { square: 'Rechteck', 'echo-lead': 'Lead mit Echo', arp: 'Arpeggio-Akkord', 'buzz-saw': 'Buzzer-Bass Säge',
      'buzz-tri': 'Buzzer-Bass Dreieck', 'env-pluck': 'Hüllkurven-Zupfer', 'noise-hat': 'Hi-Hat (Rauschen)',
      'noise-snare': 'Snare (Rauschen)', kick: 'Kick' },
    desc: 'Der Soundchip vieler Heimcomputer der Achtziger mit drei Rechteckkanälen, einem Rauschgenerator und einer Hüllkurve in Hardware. Läuft die Hüllkurve schnell genug, wird sie selbst zur Wellenform und brummt als typischer Buzzer-Bass.' },
  beeper: { title: 'Beeper', category: 'Elektronisch',
    labels: { square: 'Rechteck', pwm: 'Pulsbreite (dünn nach fett)', chord: 'Akkord (Multiplex)', 'pin-pulse': 'Pulsstimmen',
      'drum-kick': 'Kick', 'drum-noise': 'Rauschen', piezo: 'Piezo-Summer' },
    desc: 'Der eingebaute Lautsprecher früher PCs und Heimcomputer, der nur an und aus kannte. Töne, Akkorde und Schlagzeug entstehen allein daraus, wann die CPU das eine Bit umschaltet, dazu kommt der Piezo-Summer der LCD-Handspiele.' },
  'delta-drums': { title: 'Delta-Drums', category: 'Elektronisch',
    labels: { kick: 'Bassdrum', snare: 'Snare', 'tom-high': 'Tom hoch', 'tom-low': 'Tom tief', clap: 'Clap', cowbell: 'Kuhglocke',
      crash: 'Becken', shout: 'Ruf „Hey“', slap: 'Slap-Bass' },
    desc: 'Der 1-Bit-Sample-Kanal einer Spielkonsole der Achtziger, über den Spiele Schlagzeug, Slap-Bass und kurze Rufe abspielten. Ein 7-Bit-Zähler kann pro Bit nur um zwei Stufen steigen oder fallen, deshalb klingen die Schläge bei niedriger Rate körnig und gebremst.' },
  sampler8: { title: '8-Bit-Sampler', category: 'Elektronisch',
    labels: { bass: 'Synth-Bass', strings: 'Streicher', choir: 'Chor', piano: 'Klavier', lead: 'Lead mit Vibrato', chip: 'Chip (32 Byte)',
      'orchestra-hit': 'Orchesterschlag', 'drum-kick': 'Bassdrum', 'drum-snare': 'Snare' },
    desc: 'Der vierstimmige Sample-Chip eines Heimcomputers der späten Achtziger, auf dem die Tracker-Musik entstand. Er spielt 8-Bit-Samples mit ganzzahligen Perioden ab und hält jeden Wert bis zum nächsten. Das gibt den rauen, glasigen Klang, den ein fester Tiefpass und der zuschaltbare LED-Filter weicher machen.' },
  'speech-chip': { title: 'Sprachchip', category: 'Elektronisch',
    labels: { aah: 'Aah', ooh: 'Uuh', eee: 'Iih', robot: 'Roboter', choir: 'Chor', vocoder: 'Vocoder-artig',
      ba: 'Silbe ba', da: 'Silbe da', ka: 'Silbe ka', sa: 'Silbe sa' },
    desc: 'Die Roboterstimme der Sprachchips aus Spielzeug, Spielautomaten und Heimcomputern der frühen Achtziger. Ein Kreuzgliedfilter zehnter Ordnung formt aus Chirp-Pulsen oder Rauschen bei 8 kHz die Vokale, alle 25 ms kommt ein grob gerundeter Rahmen aus Energie, Tonhöhe und Koeffizienten.' },
  'arcade-sfx': { title: 'Arcade-Effekte', category: 'Elektronisch',
    labels: { laser: 'Laser', explosion: 'Explosion', siren: 'Sirene', ufo: 'Ufo', march: 'Marsch', coin: 'Münze', powerup: 'Power-up',
      hit: 'Treffer', alarm: 'Alarm', engine: 'Motor', fanfare: 'Fanfare', lose: 'Verloren' },
    desc: 'Soundeffekte der Spielautomaten aus den späten Siebzigern, gebaut aus einzelnen Schaltungen statt aus einem Soundchip. Kippstufen, von Kondensatorkurven gefahrene Oszillatoren, Rauschen aus Schieberegister oder Transistor und RC-Filter machen Schüsse, Explosionen, Sirenen und kurze Melodien.' },
  'toy-keyboard': { title: 'Spielzeug-Keyboard', category: 'Elektronisch',
    labels: { piano: 'Klavier', organ: 'Orgel', flute: 'Flöte', violin: 'Geige', trumpet: 'Trompete', 'synth-drum': 'Synth-Drum',
      bells: 'Glocken', fantasy: 'Fantasy' },
    desc: 'Eine billige Kindertastatur der Achtziger. Ein einziger Takt wird durch zwölf ganzzahlige Teiler auf die Töne gebracht, einfache RC-Filter machen aus den Rechtecken Klavier, Flöte oder Trompete, und ein Kondensator formt jeden Ton.' },
  'wavetable-chip': { title: 'Wellenkanal', category: 'Elektronisch',
    labels: { 'soft-bass': 'Weicher Bass', organ: 'Orgel', saw: 'Sägezahn', 'square-ish': 'Fast Rechteck', vocal: 'Vokal', bell: 'Glocke',
      'bit-harp': 'Bit-Harfe', 'pwm-sweep': 'Pulsdurchlauf' },
    desc: 'Der 4-Bit-Wellenkanal tragbarer Spielkonsolen. Eine Welle aus 32 Werten läuft in einer Schleife, die Lautstärke kennt nur vier Stufen, und der Spieltreiber tauscht die Welle Bild für Bild aus, damit sich der Klang bewegt.' },
  'homecomputer-synth': { title: 'Heimcomputer-Synth', category: 'Elektronisch',
    labels: { bass: 'Bass', lead: 'Puls-Lead', 'sync-lead': 'Sync-Lead', 'ring-bell': 'Ringmod-Glocke', arp: 'Arpeggio', pad: 'Fläche',
      combo: 'Kombi-Welle', 'drum-kick': 'Bassdrum', 'drum-snare': 'Snare' },
    desc: 'Der dreistimmige Klangchip der Heimcomputer aus den Achtzigern. Digitale Oszillatoren mit Sägezahn, Dreieck, Puls und Rauschen laufen durch ein analoges, resonantes Filter, und die Abspielroutine schreibt 50 Mal pro Sekunde Tonhöhe, Pulsbreite und Filter neu.' },
  'fm-chip': { title: 'FM-Soundkarte', category: 'Elektronisch',
    labels: { piano: 'Klavier', organ: 'Orgel', brass: 'Bläser', bass: 'Bass', strings: 'Streicher', bell: 'Glocke', guitar: 'Gitarre',
      'drum-kick': 'Bassdrum', 'drum-snare': 'Snare', 'drum-hat': 'Hi-Hat' },
    desc: 'Der FM-Chip der Soundkarten früher PCs, der die Musik vieler Spiele der frühen Neunziger spielte. Jede Stimme hat nur zwei Sinus-Operatoren mit groben Tabellen und vier Wellenformen. Das gibt den rauen, leicht blechernen Klang.' },

  'string-machine': { title: 'String Machine', category: 'Elektronisch',
    labels: { strings: 'Streicher', cello: 'Cello', brass: 'Bläser', vox: 'Chor' },
    desc: 'Eine Streichermaschine der Siebziger, gebaut wie eine elektronische Orgel. Ein Takt wird für jede Taste heruntergeteilt, Formantfilter färben die Sägezähne, und drei Eimerkettenspeicher mit gegeneinander versetzten LFOs machen daraus die breite, schwebende Streicherfläche.' },
  'wobble-bass': { title: 'Wobble-Bass', category: 'Elektronisch',
    labels: { classic: 'Klassisch', talk: 'Sprechend', growl: 'Growl', sub: 'Sub' },
    desc: 'Der Bass aus Dubstep, der im Takt auf und zu geht. Ein LFO im Tempo des Songs fährt Tiefpass oder Vokalfilter über verstimmte Sägezähne, danach färbt ein Waveshaper den Klang, und ein Sinus darunter hält den Druck.' },
  'west-coast': { title: 'West-Coast-Synth', category: 'Elektronisch',
    labels: { bongo: 'Bongo', pluck: 'Zupfer', bell: 'Glocke', drone: 'Bordun' },
    desc: 'Ein modularer Synthesizer der Westküsten-Schule, der Obertöne erzeugt, statt sie wegzufiltern. Ein Oszillator moduliert den anderen, ein Wavefolder faltet die Welle in sich zurück, und ein Low-Pass-Gate mit Vactrol lässt jeden Schlag hell aufgehen und weich verklingen.' },
  ondes: { title: 'Ondes Martenot', category: 'Elektronisch',
    labels: { principal: 'Principal', metallique: 'Métallique', palme: 'Palme' },
    desc: 'Ein elektronisches Instrument aus den Zwanzigern mit Röhrenoszillator, gespielt mit einem Ring am Draht für Glissandi und einer druckempfindlichen Taste für die Lautstärke. Es hat eigene Lautsprecher: einen normalen, einen, der einen Gong antreibt, und einen mit zwölf mitschwingenden Saiten.' },
  'dub-siren': { title: 'Dub-Sirene', category: 'Elektronisch',
    labels: { classic: 'Klassisch', alarm: 'Alarm', whoop: 'Whoop', laser: 'Laser', trill: 'Triller' },
    desc: 'Die Sirenenbox der Reggae-Soundsystems. Ein LFO zieht die Tonhöhe eines einfachen Oszillators hoch und runter, und ein Bandecho mit Rückkopplung und Bandsättigung wirft den Ruf immer dunkler zurück.' },

  bassoon: { title: 'Fagott', category: 'Blas',
    labels: { bassoon: 'Fagott', contrabassoon: 'Kontrafagott' },
    desc: 'Ein Fagott oder Kontrafagott mit Doppelrohrblatt auf einer langen, gefalteten Kegelbohrung. Die Blätter öffnen und schließen den Luftweg im Takt der Druckwellen im Kegel, und feste Formanten um 500 Hz und 1,2 kHz geben dem Fagott seinen näselnden Ton.' },
  'french-horn': { title: 'Horn', category: 'Blas',
    labels: { open: 'Offen', stopped: 'Gestopft', cuivre: 'Schmetternd (cuivré)' },
    desc: 'Ein Waldhorn mit F-Seite, B-Seite und hoher F-Seite und langer, enger Mensur. Die Lippen schwingen als Ventil vor bis zu 3,7 m Rohr, und die rechte Hand im nach hinten gerichteten Schalltrichter dunkelt den Klang ab oder macht ihn gestopft dünn und schnarrend.' },
  flugelhorn: { title: 'Flügelhorn', category: 'Blas',
    labels: { warm: 'Warm', dark: 'Dunkel', bright: 'Hell' },
    desc: 'Ein Flügelhorn in B mit derselben Rohrlänge wie die Trompete, aber einer Bohrung, die sich fast vom Mundstück an weitet. Der tiefe, trichterförmige Kessel und der weite Schalltrichter runden die Obertöne ab, deshalb klingt es weicher und dunkler als die Trompete.' },
  alphorn: { title: 'Alphorn', category: 'Welt',
    labels: { soft: 'Weich', call: 'Ruf' },
    desc: 'Ein etwa 3,4 m langes Alphorn aus Holz ohne Ventile und Grifflöcher. Es spielt nur die Naturtöne seines Rohrs, jede Taste wird auf den nächsten davon gelegt, und der elfte Naturton klingt als Alphorn-Fa zwischen zwei Tasten der Klaviatur.' },
  bagpipes: { title: 'Dudelsack', category: 'Welt',
    labels: { highland: 'Mit Bordunen', chanter: 'Nur Spielpfeife' },
    desc: 'Ein schottischer Great Highland Bagpipe mit Spielpfeife und drei Bordunpfeifen. Auf der kegelförmigen Spielpfeife schwingt ein hartes Doppelrohrblatt, darunter klingen zwei Tenorbordune auf A3 und ein Bassbordun auf A2 aus zylindrischen Rohren mit einfachen Schilfblättern.' },

  viola: { title: 'Bratsche', category: 'Saiten', docs: ['viola.md'],
    labels: { arco: 'Arco', 'sul-ponticello': 'Sul ponticello', pizzicato: 'Pizzicato' },
    desc: 'Eine gestrichene Bratsche, eine Quinte tiefer als die Violine gestimmt. Ihr Korpus ist für diese Stimmung eigentlich zu klein, deshalb liegen die Korpusresonanzen über der tiefen C-Saite und der Ton klingt verhangen und etwas nasal.' },
  contrabass: { title: 'Kontrabass', category: 'Saiten', docs: ['contrabass.md'],
    labels: { arco: 'Arco', marcato: 'Marcato', 'sul-tasto': 'Sul tasto' },
    desc: 'Ein gestrichener Kontrabass bis hinunter zum tiefen E. Der Bogen braucht hier viele Perioden, bis die Saite sauber schwingt, und der große Korpus strahlt den Grundton der tiefsten Lage kaum ab, man hört ihn über die Obertöne.' },
  erhu: { title: 'Erhu', category: 'Welt', docs: ['erhu.md'],
    labels: { arco: 'Arco', slide: 'Gleiten', 'deep-vibrato': 'Tiefes Vibrato' },
    desc: 'Eine chinesische Kniegeige mit zwei Saiten, deren Bogenhaar zwischen den Saiten eingefädelt ist. Weil es kein Griffbrett gibt, gleiten die Finger frei von Ton zu Ton, und eine gespannte Schlangenhaut auf dem kleinen Resonanzkörper gibt den nasalen Klang.' },
  hackbrett: { title: 'Hackbrett', category: 'Saiten', docs: ['hackbrett.md'], ring: true, maxSeconds: 6,
    labels: { wood: 'Holzschlägel', leather: 'Beledert', tremolo: 'Tremolo' },
    desc: 'Ein Hackbrett mit Chören aus drei oder vier gleich gestimmten Stahlsaiten, die mit leichten Klöppeln angeschlagen werden. Es gibt keine Dämpfer, die leicht verstimmten Saiten eines Chors schweben gegeneinander und klingen sekundenlang nach.' },
  'pedal-steel': { title: 'Pedal-Steel-Gitarre', category: 'Saiten', docs: ['pedal-steel.md'],
    labels: { swell: 'Schweller', slide: 'Slide', pedal: 'Pedal', picked: 'Gezupft' },
    desc: 'Eine Pedal-Steel-Gitarre aus Country und Americana. Eine Stahlstange gleitet über die Saiten statt auf Bünde zu drücken, Pedale stimmen einzelne Saiten während des Spiels höher, und mit dem Volumenpedal schwillt der Ton nach dem Anschlag an.' },

  mandolin: { title: 'Mandoline', category: 'Saiten',
    labels: { pick: 'Plektrum', tremolo: 'Tremolo', warm: 'Über dem Hals' },
    desc: 'Eine Mandoline mit vier Chören aus je zwei Stahlsaiten, gestimmt wie eine Violine. Das Plektrum trifft die beiden Saiten eines Chors kurz nacheinander, und im Tremolo schlägt es so schnell auf und ab, dass aus den kurzen Tönen ein gehaltener wird.' },
  ukulele: { title: 'Ukulele', category: 'Saiten',
    labels: { finger: 'Finger', strum: 'Schlag (Akkord)', chunk: 'Abgedämpfter Schlag' },
    desc: 'Eine Konzert-Ukulele mit vier Nylonsaiten in der Stimmung g c e a, bei der die g-Saite höher liegt als die c-Saite. Der kleine Korpus lässt die Töne kurz und weich klingen, beim Schlag spielt jede Taste einen Akkord in der ersten Lage.' },
  lute: { title: 'Laute', category: 'Saiten',
    labels: { finger: 'Finger', ponticello: 'Am Steg', muted: 'Gedämpft' },
    desc: 'Eine Renaissancelaute mit sechs Chören aus Darmsaiten über einem gewölbten Rücken aus Spänen. In den drei tiefen Chören liegt neben jeder Saite eine Oktavsaite, deshalb klingen die Bässe hell und durchsichtig.' },
  'twelve-string': { title: 'Zwölfsaitige Gitarre', category: 'Saiten',
    labels: { pick: 'Plektrum', finger: 'Finger', strum: 'Schlag (Akkord)' },
    desc: 'Eine akustische Gitarre mit sechs Chören aus Stahlsaiten. In den vier tiefen Chören läuft neben der Hauptsaite eine dünne Saite eine Oktave höher mit, die beiden hohen Chöre sind doppelt im Einklang, das gibt den breiten, glitzernden Klang.' },
  zither: { title: 'Zither', category: 'Saiten',
    labels: { melody: 'Melodie (Zitherring)', accompaniment: 'Begleitsaite', chord: 'Begleitakkord' },
    desc: 'Eine Konzertzither in Münchner Stimmung. Der Daumen zupft mit einem Metallring die Melodie auf fünf Saiten über einem Griffbrett mit Bünden, die anderen Finger spielen Bässe und Akkorde auf den freien Saiten, die beim Spielen leise mitklingen.' },

  piccolo: { title: 'Piccoloflöte', category: 'Blas',
    labels: { concert: 'Konzert (Metall)', wood: 'Holz', fife: 'Querpfeife' },
    desc: 'Eine kleine Querflöte, die eine Oktave über der großen Flöte klingt. Der Luftstrahl schlägt an der Kante des Mundlochs hin und her, im kurzen Rohr springt der Ton schneller an und klingt heller.' },
  recorder: { title: 'Blockflöte', category: 'Blas',
    labels: { soprano: 'Sopran', alto: 'Alt', tenor: 'Tenor' },
    desc: 'Eine Blockflöte mit Kernspalt. Der Kanal im Kopfstück formt den Luftstrahl immer gleich, deshalb hat der Spieler kaum Einfluss auf die Lautstärke, und jeder gestoßene Ton beginnt mit einem kurzen Anblasgeräusch.' },
  'pan-flute': { title: 'Panflöte', category: 'Welt',
    labels: { nai: 'Nai', siku: 'Siku', soft: 'Leise angeblasen' },
    desc: 'Eine Reihe unten verschlossener Rohre, eines für jeden Ton. Weil das Rohr gedackt ist, klingt es eine Oktave tiefer als ein offenes gleicher Länge und hat fast nur ungerade Obertöne, dazu kommt viel Atemgeräusch.' },
  shakuhachi: { title: 'Shakuhachi', category: 'Welt',
    labels: { kinko: 'Kinko', muraiki: 'Muraiki', jinashi: 'Jinashi' },
    desc: 'Eine japanische Längsflöte aus Bambus, an deren schräg angeschnittenem oberen Ende der Atem bricht. Neigt der Spieler den Kopf, deckt das Kinn die Kante mehr oder weniger ab und biegt den Ton nach unten (Meri) oder oben (Kari).' },
  ocarina: { title: 'Okarina', category: 'Blas',
    labels: { soprano: 'Sopran', alto: 'Alt', bass: 'Bass' },
    desc: 'Eine Gefäßflöte aus Ton mit zwölf Löchern. Die Luft im Bauch schwingt als Helmholtz-Resonator, ihre Tonhöhe hängt von der Fläche der offenen Löcher ab und nicht von einer Rohrlänge, deshalb klingt sie fast wie ein reiner Sinuston.' },

  congas: { title: 'Congas', category: 'Welt',
    labels: {
      'quinto-open': 'Quinto offen', 'quinto-slap': 'Quinto Slap', 'quinto-muted': 'Quinto gedämpft', 'quinto-bass': 'Quinto Bass',
      'conga-open': 'Conga offen', 'conga-slap': 'Conga Slap', 'conga-muted': 'Conga gedämpft', 'conga-bass': 'Conga Bass',
      'tumba-open': 'Tumba offen', 'tumba-slap': 'Tumba Slap', 'tumba-muted': 'Tumba gedämpft', 'tumba-bass': 'Tumba Bass',
      'conga-heel': 'Conga Handballen', 'conga-tip': 'Conga Fingerspitzen',
    },
    desc: 'Drei hohe Fasstrommeln aus Kuba mit Fellen aus Rinderhaut, vom kleinen Quinto bis zur tiefen Tumba. Die Luft im langen, unten offenen Korpus schwingt mit dem Fell und trägt den Bass, die Hand entscheidet über offenen Ton, Slap oder gedämpften Schlag.' },
  bongos: { title: 'Bongos', category: 'Welt',
    labels: {
      'macho-open': 'Macho offen', 'macho-slap': 'Macho Slap', 'macho-tip': 'Macho Fingerspitze', 'macho-muffled': 'Macho gedämpft',
      'hembra-open': 'Hembra offen', 'hembra-slap': 'Hembra Slap', 'hembra-tip': 'Hembra Fingerspitze', 'hembra-muffled': 'Hembra gedämpft',
    },
    desc: 'Zwei kleine, verbundene Trommeln aus Kuba, die hohe Macho und die tiefere Hembra. Die Finger spielen auf den straffen Fellen den Martillo, ein durchlaufendes Muster aus Fingerspitze und Daumen mit offenen Tönen auf der Vier.' },
  djembe: { title: 'Djembe', category: 'Welt',
    labels: { bass: 'Bass', tone: 'Ton', slap: 'Slap', 'muted-slap': 'Slap gedämpft', flam: 'Flam (zwei Hände)' },
    desc: 'Eine Bechertrommel aus Westafrika mit dünnem Ziegenfell, das mit Seilen sehr straff gespannt ist. Die Luft im Kelch schwingt mit dem engen Fuß als Helmholtz-Resonator und gibt dem Bass seinen tiefen Ton, auf dem straffen Fell knallen die Slaps hell.' },
  taiko: { title: 'Taiko', category: 'Welt',
    labels: {
      'nagado-don': 'Nagado Don (Mitte)', 'nagado-ka': 'Nagado Ka (Rand)', 'nagado-roll': 'Nagado Wirbel',
      'shime-don': 'Shime Don (Mitte)', 'shime-ka': 'Shime Ka (Rand)', 'shime-roll': 'Shime Wirbel',
    },
    desc: 'Japanische Trommeln mit zwei Fellen aus dicker Rinderhaut, geschlagen mit Holzstöcken. Die große Nagado-daiko dröhnt tief und lange, weil beide Felle über die eingeschlossene Luft Energie tauschen, die kleine, straff geschnürte Shime-daiko klingt hoch und trocken.' },
  'frame-drum': { title: 'Rahmentrommel', category: 'Welt',
    labels: {
      'bodhran-down': 'Bodhrán abwärts', 'bodhran-up': 'Bodhrán aufwärts', 'bodhran-triplet': 'Bodhrán Triole', 'bodhran-rim': 'Bodhrán Rahmen',
      'tar-dum': 'Tar Dum', 'tar-tek': 'Tar Tek', 'tar-slap': 'Tar Slap',
      'riq-dum': 'Riq Dum', 'riq-tek': 'Riq Tek', 'riq-shake': 'Riq Schellen',
    },
    desc: 'Ein Ziegenfell auf einem flachen, hinten offenen Holzreifen, als irischer Bodhrán mit dem Tipper gespielt oder als Tar und Riq mit den Fingern, die Riq mit Schellen im Rahmen. Drückt die zweite Hand von hinten gegen das Fell, steigt der Ton und klingt kürzer.' },

  xylophone: { title: 'Xylophon', category: 'Schlagwerk',
    labels: { hard: 'Kunststoffschlägel', rubber: 'Gummischlägel', yarn: 'Garnschlägel' },
    desc: 'Palisanderstäbe, mit harten Schlägeln angeschlagen. Ein Bogen unter jedem Stab stimmt den ersten Oberton auf die Duodezime, und ein kurzes, unten geschlossenes Rohr verstärkt Grundton und Duodezime zugleich.' },
  // duration is the hand damping (mallet) or the bow stroke (bow), so it stays a note length.
  crotales: { title: 'Crotales', category: 'Schlagwerk',
    labels: { mallet: 'Schlägel', bow: 'Bogen' },
    desc: 'Kleine, dicke Bronzescheiben auf einem Stiel, zwei Oktaven über der Notation. Mit dem Schlägel angeschlagen klingen sie lange nach, mit dem Bogen am Rand gestrichen singt die tiefste Schwingung fast wie ein Sinuston.' },
  triangle: { title: 'Triangel', category: 'Schlagwerk', maxSeconds: 10,
    labels: { open: 'Offen', muted: 'Gedämpft', roll: 'Wirbel', small: 'Klein', large: 'Groß' },
    desc: 'Ein zum Dreieck gebogener Stahlstab, an einer Schlaufe aufgehängt und mit einem Metallstab angeschlagen. Seine Biegeschwingungen liegen dicht und unharmonisch beieinander, deshalb klingt er hell, aber ohne bestimmte Tonhöhe.' },
  gamelan: { title: 'Gamelan', category: 'Welt',
    labels: { gender: 'Gendèr', saron: 'Saron', bonang: 'Bonang' },
    desc: 'Bronzene Metallophone und Kesselgongs aus Java und Bali, gestimmt in Pelog oder Slendro. Je zwei Instrumente sind ein paar Hertz gegeneinander verstimmt und spielen dieselbe Note, daraus entsteht die schnelle Schwebung, das Ombak.' },
  'glass-harmonica': { title: 'Glasharmonika', category: 'Sonstiges',
    desc: 'Ineinandergesteckte Glasschalen drehen sich auf einer Achse, nasse Finger reiben an ihren Rändern. Die Haut haftet und rutscht im Wechsel, so schaukelt sich die Schwingung der Schale langsam zu einem weichen, fast reinen Ton auf.' },

  castanets: { title: 'Kastagnetten', category: 'Schlagwerk',
    labels: { hembra: 'Hembra (rechts, hoch)', macho: 'Macho (links, tief)', golpe: 'Golpe (beide)',
      carretilla: 'Carretilla (Wirbel)', stick: 'Stielkastagnetten', 'stick-roll': 'Stielkastagnetten geschüttelt' },
    desc: 'Zwei ausgehöhlte Holzschalen, die an einer Schnur hängen und mit den Fingern zusammengeschlagen werden. Beim Schließen wird die Luft dazwischen herausgepresst, danach klingen die Schalen und der kleine Hohlraum kurz und hell nach.' },
  tambourine: { title: 'Tamburin', category: 'Schlagwerk',
    labels: { hit: 'Schlag', shake: 'Schütteln', 'thumb-roll': 'Daumenwirbel', headless: 'Ohne Fell' },
    desc: 'Ein Holzrahmen mit Ziegenfell und zehn Paaren Schellen, die lose auf Stiften in Schlitzen sitzen. Jeder Ruck des Rahmens wirft die Schellen gegeneinander und gegen das Holz, jeder dieser Stöße bringt die dünnen Metallscheiben zum Klingen.' },
  'temple-blocks': { title: 'Tempelblöcke', category: 'Schlagwerk',
    labels: { block1: 'Block 1 (hoch)', block2: 'Block 2', block3: 'Block 3', block4: 'Block 4', block5: 'Block 5 (tief)', woodblock: 'Holzblock' },
    desc: 'Fünf ausgehöhlte Holzblöcke mit einem Schlitz als Mund und ein Holzblock mit dünner Lippe. Die geschlagene Fläche schwingt zusammen mit der Luft im Hohlraum, die wie in einer Flasche durch den Schlitz federt, und das gibt den kurzen, hohlen Ton.' },
  // The gesture decides how long the rainstick sounds, not the note length.
  rainstick: { title: 'Regenmacher', category: 'Sonstiges', ring: true, maxSeconds: 15,
    labels: { 'tilt-short': 'Kippen (steil)', 'tilt-long': 'Kippen (flach, lang)', shake: 'Schütteln' },
    desc: 'Ein getrockneter Kaktusstamm, innen mit Dornen gespickt und mit Steinchen gefüllt. Jedes Steinchen wird einzeln simuliert, wie es durch die Röhre rutscht und an die Dornen prallt, und aus tausenden solcher Stöße entsteht das Rauschen.' },
  'wind-chimes': { title: 'Windspiel', category: 'Sonstiges', ring: true, maxSeconds: 14,
    labels: { breeze: 'Leichter Wind', wind: 'Wind', gust: 'Böe', strike: 'Einmal anstoßen', 'bar-up': 'Bar Chimes aufwärts', 'bar-down': 'Bar Chimes abwärts' },
    desc: 'Acht gestimmte Aluminiumröhren um einen hölzernen Klöppel, dessen Segel der Wind hin und her stößt, dazu ein Stab mit 28 kurzen Metallstäben, über die ein Finger streicht. Jede Röhre schwingt als frei hängender Balken, deshalb liegen ihre Obertöne beim 2,76fachen und 5,4fachen des Grundtons.' },

  clavinet: { title: 'Clavinet', category: 'Tasten',
    labels: { bright: 'Hell (Steg-Tonabnehmer)', mellow: 'Weich (oberer Tonabnehmer)', full: 'Beide Tonabnehmer', phase: 'Gegenphasig', muted: 'Abgedämpft' },
    desc: 'Ein elektrisches Tasteninstrument aus den Sechzigern, der Klang vieler Funk-Riffs. Eine Gummitangente drückt die Stahlsaite gegen einen Amboss, zwei Magnet-Tonabnehmer nehmen die Schwingung ab, und beim Loslassen fällt die Saite in eine Wollfilzdämpfung.' },
  celesta: { title: 'Celesta', category: 'Tasten',
    labels: { standard: 'Standard', pedal: 'Mit Pedal', soft: 'Weiche Hämmer', hard: 'Harte Hämmer' },
    desc: 'Ein Tasteninstrument mit Stahlplatten statt Saiten. Ein Filzhammer schlägt die Platte an, ein hölzerner Resonanzkasten darunter verstärkt ihren Grundton, und beim Loslassen legt sich ein Dämpfer auf.' },
  harmonium: { title: 'Harmonium', category: 'Tasten',
    labels: { diapason: 'Diapason 8\'', oboe: 'Hautbois 8\'', bourdon: 'Bourdon 16\' und 8\'', celeste: 'Voix céleste', full: 'Volles Werk' },
    desc: 'Ein Druckwindharmonium, dessen Wind der Spieler mit zwei Tretbälgen erzeugt. In jedem Ton schwingt eine Messingzunge frei durch ihren Schlitz und zerhackt den Luftstrom, Register mit anders geformten Zungen und Kanzellen färben den Klang.' },
  // A toy piano has no dampers: the rod rings until it dies away.
  'toy-piano': { title: 'Spielzeugklavier', category: 'Tasten', ring: true, maxSeconds: 6,
    labels: { upright: 'Holzklavier', grand: 'Kleiner Flügel', plastic: 'Plastik' },
    desc: 'Ein Kinderklavier, in dem kleine Hämmer einseitig eingespannte Metallstäbe anschlagen. Die Obertöne der Stäbe liegen weit auseinander und nicht harmonisch, der dünne Kasten gibt den Klang ab.' },
  'honky-tonk': { title: 'Honky-Tonk-Klavier', category: 'Tasten',
    labels: { saloon: 'Saloon', barrelhouse: 'Barrelhouse', tack: 'Tack Piano', upright: 'Gepflegtes Klavier' },
    desc: 'Ein altes, verstimmtes Saloonklavier. Die zwei oder drei Saiten jeder Taste liegen um mehrere Cent auseinander und schweben deutlich, harte Hämmer machen den Klang hell und laut.' },

  shamisen: { title: 'Shamisen', category: 'Welt',
    labels: { tsugaru: 'Tsugaru (mit Fellschlag)', nagauta: 'Nagauta', sukui: 'Sukui (Aufschlag)', hajiki: 'Hajiki (linke Hand)' },
    desc: 'Eine dreisaitige japanische Laute mit Fellbespannung, angeschlagen mit einem großen Plektrum, dem Bachi. Die tiefe Saite liegt am Sattel auf einer kleinen Erhebung und schnarrt, und der Bachi trifft nach der Saite auch das Fell, das gibt den trockenen Schlag.' },
  oud: { title: 'Oud', category: 'Welt',
    labels: { risha: 'Risha', warm: 'Weich (über den Rosetten)', muted: 'Gedämpft' },
    desc: 'Eine bundlose arabische Kurzhalslaute mit tiefem Schalenkorpus und doppelten Saitenchören, gezupft mit einer langen Feder, der Risha. Ohne Bünde gleitet der Finger frei zwischen den Tönen, und in einem Maqam klingen einzelne Stufen einen Viertelton tiefer.' },
  balalaika: { title: 'Balalaika', category: 'Welt',
    labels: { strike: 'Anschlag', tremolo: 'Tremolo', pizzicato: 'Pizzicato' },
    desc: 'Eine russische Prim-Balalaika mit dreieckigem Korpus, zwei Nylonsaiten im Einklang und einer Stahlsaite. Der Zeigefinger schlägt die Saiten mit dem Nagel an, im Tremolo viele Male pro Sekunde abwechselnd nach unten und nach oben.' },
  kora: { title: 'Kora', category: 'Welt',
    labels: { thumb: 'Daumen', index: 'Zeigefinger', nyenyemo: 'Zeigefinger mit Schnarrblech' },
    desc: 'Eine westafrikanische Stegharfe mit 21 Nylonsaiten über einer großen Kalebasse, die mit Kuhhaut bespannt ist. Daumen und Zeigefinger zupfen die Saiten, der hohe Steg steht auf dem Fell, und auf Wunsch rasselt ein Blech mit Drahtringen am Steg mit.' },
  'jaw-harp': { title: 'Maultrommel', category: 'Welt',
    labels: { drone: 'Bordun (o)', wow: 'Wow (u a u)', yoi: 'Yoi (i o i)', twang: 'Twang (offen)' },
    desc: 'Ein Rahmen mit einer Stahlzunge, zwischen den Zähnen gehalten und mit dem Finger angerissen. Der Grundton der Zunge bleibt fest, der Mundraum dahinter wirkt als beweglicher Resonator und hebt einzelne Obertöne hervor, die Tastatur wählt die Stimmung der Maultrommel.' },

  // --- 50 neue synthetische Instrumente ---
  wurlitzer: { title: 'Wurlitzer 200A', category: 'Tasten',
    labels: { classic: 'Klassisch', tremolo: 'Tremolo', bark: 'Bark (angezerrt)' },
    desc: 'Ein elektromechanisches Reed-Piano der Sechziger und Siebziger. Ein Filzhammer schlägt eine flache Stahlzunge an, deren asymmetrischer elektrostatischer Tonabnehmer bei kräftigem Anschlag das charakteristische knurrende Bark erzeugt.' },
  cp80: { title: 'Electric Grand (CP-80)', category: 'Tasten',
    labels: { clean: 'Clean', chorus: 'Stereo-Chorus', bright: 'Hell' },
    desc: 'Ein kompakter elektrischer Konzertflügel mit kurzen Saiten und Piezo-Stegtonabnehmern. Der direkte, durchsetzungsstarke Mitten-Biss und ein optionaler analoger Stereo-Chorus machen ihn zum Klassiker aus Pop und Rock.' },
  mellotron: { title: 'Mellotron', category: 'Tasten',
    labels: { strings: 'Streicher-Band', flute: 'Flöten-Band', choir: 'Chor-Band' },
    desc: 'Ein elektromechanisches Tasteninstrument mit Magnetband-Charakter. Leichte Gleichlaufschwankungen (Wow & Flutter), Bandrauschen, mechanischer Kopf-Anschlag und warme Bandbegrenzung erzeugen den nostalgischen Vintage-Klang.' },
  melodica: { title: 'Melodica', category: 'Tasten',
    labels: { soprano: 'Sopran', alto: 'Alt', warm: 'Warm' },
    desc: 'Ein handliches Blasklavier mit durchschlagenden Metallzungen. Der Atem strömt direkt an die gedrückten Tasten und formt jeden Ton mit organischem Atem-Bloom, feinem Anblasgeräusch und warmen Zungenformanten.' },
  concertina: { title: 'Konzertina', category: 'Tasten',
    labels: { english: 'Englisch', anglo: 'Anglo', soft: 'Weich' },
    desc: 'Ein sechseckiges Handzuginstrument mit kleinen, direkt ansprechenden Stahlzungen. Zwei leicht gegeneinander verstimmte Zungen pro Ton und die kleine Holzkammer erzeugen den hellen, intimen Folk-Klang.' },
  nyckelharpa: { title: 'Nyckelharpa', category: 'Saiten',
    labels: { arco: 'Arco', drone: 'Mit Bordun', soft: 'Weich' },
    desc: 'Eine schwedische Schlüsselfidel mit gestrichenen Melodiesaiten und zwölf mitschwingenden Resonanzsaiten. Die freien Resonanzsaiten legen einen silbrigen, schwebenden Nachhall unter jeden Bogenstrich.' },
  'hurdy-gurdy': { title: 'Drehleier', category: 'Welt',
    labels: { melody: 'Melodiesaite', drone: 'Mit Bordun', trompette: 'Mit Schnarrsteg' },
    desc: 'Ein mittelalterliches Streichinstrument, bei dem ein mit Kolophonium bestrichenes Holzrad die Saiten endlos streicht. Neben der Melodie klingen Bordunsaiten und auf Wunsch der rhythmisch schnarrende Trompette-Steg.' },
  charango: { title: 'Charango', category: 'Welt',
    labels: { finger: 'Finger', strum: 'Schlag', tremolo: 'Tremolo' },
    desc: 'Eine kleine andine Laute mit fünf doppelten Saitenchören in hoher, rückläufiger Stimmung. Der winzige Korpus und die eng gekoppelten Saitenpaare lassen jeden Anschlag perlend und glitzernd aufspringen.' },
  bouzouki: { title: 'Bouzouki', category: 'Welt',
    labels: { pick: 'Plektrum', tremolo: 'Tremolo', warm: 'Warm' },
    desc: 'Eine griechische Langhalslaute mit doppelten Stahlsaitenchören und tropfenförmigem Schalenkorpus. Das Plektrum trifft die leicht verstimmten Saitenpaare knapp nacheinander und erzeugt den typischen metallischen Schimmer.' },
  dobro: { title: 'Dobro (Resonatorgitarre)', category: 'Saiten',
    labels: { finger: 'Finger', slide: 'Slide', pick: 'Plektrum' },
    desc: 'Eine Stahlsaitengitarre, deren Steg auf einem gesponnenen Aluminium-Kegel sitzt. Der Metallkonus bündelt die Mitten zu einem singenden, leicht metallischen Klang mit langem Sustain und optionalem Slide.' },

  cornet: { title: 'Kornett', category: 'Blas',
    labels: { warm: 'Warm', bright: 'Hell', mute: 'Dämpfer' },
    desc: 'Ein Blechblasinstrument in B mit weiterer, konischer Bohrung als die Trompete. Die weichere Schalltrichter-Abstrahlung und der runde Brass-Bloom machen den Klang wärmer und gesanglicher.' },
  'baritone-horn': { title: 'Baritonhorn', category: 'Blas',
    labels: { warm: 'Warm', mellow: 'Weich', bright: 'Hell' },
    desc: 'Ein konisches Tenor-Blechblasinstrument mit goldenem, rundem Mittel- und Tieftonregister. Der weite Schalltrichter betont warme Formanten um 350 bis 650 Hz und trägt melodiöse Bläserlinien.' },
  'bass-clarinet': { title: 'Bassklarinette', category: 'Blas',
    labels: { chalumeau: 'Chalumeau', legato: 'Legato', slap: 'Slap Tongue' },
    desc: 'Eine tief gestimmte zylindrische Rohrblatt-Klarinette mit nach oben gebogenem Metallbecher. Im tiefen Chalumeau-Register dominieren warme, holzige ungerade Obertöne mit enormer Tiefe.' },
  'soprano-sax': { title: 'Sopransaxophon', category: 'Blas',
    labels: { singing: 'Singend', warm: 'Warm', bright: 'Hell' },
    desc: 'Ein gerades konisches Messing-Saxophon in hoher Lage. Die schmale Bohrung und das einfache Rohrblatt formen einen ausdrucksstarken, gesanglichen Ton mit beweglichem Vibrato.' },
  'baritone-sax': { title: 'Baritonsaxophon', category: 'Blas',
    labels: { full: 'Voll', subtone: 'Subtone (weich)', growl: 'Growl' },
    desc: 'Das tiefe Fundament der Saxophonfamilie mit langer, geschwungener Kegelbohrung. Vom luftigen Subtone bis zum kräftigen, knurrenden Growl trägt es Funk-, Jazz- und Bigband-Sätze.' },
  'tin-whistle': { title: 'Tin Whistle', category: 'Blas',
    labels: { 'high-d': 'High D', 'low-d': 'Low D', ornament: 'Mit Verzierung' },
    desc: 'Eine irische Kernspaltflöte aus Metall mit hellem, luftigem Anblas-Chiff und klarer überblasener Oktave. Das Verzierungs-Preset spielt den typischen kurzen Cut-Vorschlag beim Tonansatz.' },
  'irish-flute': { title: 'Irische Holzflöte', category: 'Blas',
    labels: { wood: 'Holz', breathy: 'Luftig', hard: 'Kräftig' },
    desc: 'Eine konische Querflöte aus Grenadill- oder Buchsbaumholz. Gegenüber der modernen Metallflöte klingt sie erdiger, holziger und rauer im tiefen Register mit deutlichem Atemanteil.' },
  fujara: { title: 'Fujara', category: 'Welt',
    labels: { overtone: 'Oberton-Ansatz', breathy: 'Luftig', call: 'Hirtenruf' },
    desc: 'Eine fast zwei Meter lange slowakische Oberton-Bassflöte. Charakteristisch ist der dramatische, luftige Oberton-Ausbruch (Rozfuk) beim Anblasen, der in einen tiefen, meditativen Grundton abfällt.' },
  duduk: { title: 'Duduk', category: 'Welt',
    labels: { velvet: 'Samtig', mournful: 'Melancholisch', vibrato: 'Mit Vibrato' },
    desc: 'Ein armenisches Doppelrohrblattinstrument aus Aprikosenholz mit breitem, weichem Rohrblatt. Es erzeugt einen dunklen, samtigen, celloähnlichen Klang mit warmen Formanten und langsamem Vibrato.' },
  ney: { title: 'Ney', category: 'Welt',
    labels: { breathy: 'Luftig', warm: 'Warm', intense: 'Intensiv' },
    desc: 'Eine nahöstliche randgeblasene Rohrflöte aus Schilf. Der schräg über die Kante geleitete Atem umhüllt die hohlen, meditativen Obertöne mit einem unverwechselbaren Rauschschleier.' },

  guzheng: { title: 'Guzheng', category: 'Welt',
    labels: { pluck: 'Gezupft', bend: 'Mit Pitch-Bend', tremolo: 'Yaozhi (Tremolo)' },
    desc: 'Eine chinesische Wölbbrettzither mit 21 Saiten über beweglichen Stegen. Kräftige Zupf-Transienten, pentatonisch mitschwingende Resonanzsaiten und ausdrucksvolle Tonhöhenbeugungen prägen den Klang.' },
  pipa: { title: 'Pipa', category: 'Welt',
    labels: { pick: 'Plektrum', lunzhi: 'Lunzhi (Roll-Tremolo)', snap: 'Schnalzer' },
    desc: 'Eine chinesische viersaitige Birnenlaute mit hohem Steg und scharfem Nagel-Anschlag. Sie reicht von perkussiven Schnalzern bis zum dichten, fließenden Fünf-Finger-Tremolo (Lunzhi).' },
  sarod: { title: 'Sarod', category: 'Welt',
    labels: { pluck: 'Gezupft', meend: 'Meend (Gleiten)', bright: 'Hell' },
    desc: 'Eine nordindische bundlose Laute mit poliertem Metallgriffbrett und Ziegenfell-Decke. Die tiefen Zupftöne gleiten nahtlos über das Metall, während sympathische Taraf-Saiten metallisch nachklingen.' },
  santoor: { title: 'Santoor', category: 'Welt',
    labels: { struck: 'Angeschlagen', tremolo: 'Riz (Tremolo)', soft: 'Weich' },
    desc: 'Ein persisch-indisches Hackbrett mit vierfach bespannten Saitenchören, gespielt mit federleichten Holzklöppeln (Mezrab). Die minimal verstimmten Chöre erzeugen einen glitzernden, harfenartigen Schimmer.' },
  mbira: { title: 'Mbira', category: 'Welt',
    labels: { buzz: 'Mit Schnarrblech', clean: 'Rein', gourd: 'In Kalebasse' },
    desc: 'Ein simbabwisches Lamellophon mit geschmiedeten Metallzungen auf Hartholz in einer Kalebasse. Lose Metallplättchen oder Muscheln schnarren beim Anschlag mit und verleihen den Tönen einen lebendigen Schleier.' },
  marimbula: { title: 'Marimbula (Bass-Kalimba)', category: 'Welt',
    labels: { thumb: 'Daumen', slap: 'Slap', warm: 'Warm' },
    desc: 'Ein großes karibisch-afrikanisches Bass-Lamellophon aus einer Holzkiste mit breiten Federstahl-Zungen. Die Luft im Kasten schwingt als Helmholtz-Resonator mit und liefert runde, holzige Basstöne.' },
  berimbau: { title: 'Berimbau', category: 'Welt',
    labels: { open: 'Offen', buzz: 'Chiado (Schnarren)', muted: 'Gedämpft' },
    desc: 'Ein brasilianischer Musikbogen mit Stahlsaite, geschlagen mit Holzstab (Baqueta) und Stein (Dobrão). Die Kalebassen-Öffnung vor dem Bauch filtert den Klang wie ein akustisches Wah-Pedal, begleitet vom Caxixi-Rasseln.' },
  bansuri: { title: 'Bansuri', category: 'Welt',
    labels: { bamboo: 'Bambus', meend: 'Meend (Gleiten)', breathy: 'Luftig' },
    desc: 'Eine indische Bambus-Querflöte mit großen Grifflöchern für fließende Tonhöhenübergänge (Meend). Ihr Klang verbindet einen warmen, samtigen Kern mit einem weichen Atem-Halo.' },
  suona: { title: 'Suona (Schalmei)', category: 'Welt',
    labels: { festive: 'Festlich', vibrato: 'Starkes Vibrato', soft: 'Weich' },
    desc: 'Eine chinesische Kegeloboe mit Doppelrohrblatt und aufgesetztem Messingtrichter. Markante Vokalformanten, ein einschleifender Tonansatz und weites Vibrato machen sie extrem durchsetzungsfähig.' },
  udu: { title: 'Udu (Tontrommel)', category: 'Welt',
    labels: { bass: 'Bass (Loch)', side: 'Seite', slap: 'Slap', pitchBend: 'Pitch-Bend', finger: 'Finger', rim: 'Rand' },
    desc: 'Eine nigerianische Gefäßtrommel aus gebranntem Ton mit seitlicher Öffnung. Schlägt die Hand auf das Loch, entsteht ein wässriger, nach unten gleitender Helmholtz-Bass, ergänzt von trockenen Keramik-Taps.' },

  almglocken: { title: 'Almglocken', category: 'Schlagwerk',
    labels: { mallet: 'Schlägel', clapper: 'Klöppel', muted: 'Gedämpft' },
    desc: 'Chromatisch gestimmte geschmiedete Bronzeglocken aus dem Alpenraum. Ihre dichten, leicht unharmonischen Metallmoden und der holzige Anschlag erzeugen einen warmen, glockigen Klang.' },
  agogo: { title: 'Agogô-Glocken', category: 'Schlagwerk',
    labels: { high: 'Hoch', low: 'Tief', muteHigh: 'Hoch gedämpft', muteLow: 'Tief gedämpft', squeeze: 'Zusammendrücken' },
    desc: 'Ein brasilianisches Paar konischer Stahlglocken aus dem Samba. Mit einem Holzstab angeschlagen schneiden ihre trockenen, klaren Metalltöne mühelos durch jedes Percussion-Arrangement.' },
  woodblock: { title: 'Holzblock & Claves', category: 'Schlagwerk',
    labels: { woodblock: 'Holzblock', clave: 'Claves', granite: 'Granitblock' },
    desc: 'Chromatisch gestimmte geschlitzte Hartholzblöcke und Palisander-Claves. Scharf fokussierte Hohlraum- und Stabresonanzen sorgen für präzise, trockene rhythmische Akzente.' },
  cabasa: { title: 'Cabasa & Güiro', category: 'Schlagwerk',
    labels: { shake: 'Schütteln', twist: 'Drehen', accent: 'Akzent', guiroLong: 'Güiro lang', guiroShort: 'Güiro kurz', afuche: 'Afuche' },
    desc: 'Stahlperlen-Ketten um einen geriffelten Zylinder (Cabasa) und gekerbter Kürbis-Schraper (Güiro). Aus dichten Mikro-Impulszügen durch resonante Körperfilter entstehen körnige Latin-Grooves.' },
  cowbell: { title: 'Kuhglocke', category: 'Schlagwerk',
    labels: { latin: 'Latin', rock: 'Rock', muted: 'Gedämpft' },
    desc: 'Eine geschmiedete Stahl-Kuhglocke für Latin, Funk und Rock. Zwei leicht gegeneinander verschobene Platten-Moden und ein harter Stock-Click bilden den unverkennbaren, trockenen Metallschlag.' },
  cuica: { title: 'Cuíca', category: 'Welt',
    labels: { whoop: 'Whoop', short: 'Kurz', laugh: 'Lachen' },
    desc: 'Eine brasilianische Reibtrommel, in deren Fellmitte ein Bambusstab befestigt ist. Durch Reiben mit einem feuchten Tuch und Fingerdruck aufs Fell entstehen die typischen vokalartigen Samba-Quietscher.' },
  surdo: { title: 'Surdo', category: 'Welt',
    labels: { open: 'Offen', muffled: 'Gedämpft', rim: 'Rand', malletSoft: 'Weicher Schlägel', highOpen: 'Hoch offen' },
    desc: 'Die große brasilianische Samba-Basstrommel. Ihr tiefer, weit tragender Membran-Boom auf dem Puls wechselt mit handgedämpften Schlägen und metallischen Rand-Clicks.' },
  timbales: { title: 'Timbales', category: 'Welt',
    labels: { highOpen: 'Hoch offen', lowOpen: 'Tief offen', rimshot: 'Rimshot', cascara: 'Cáscara (Kessel)', muffled: 'Gedämpft' },
    desc: 'Flache, hoch gestimmte lateinamerikanische Trommeln mit offenen Metallkesseln. Typisch sind knallende Rimshots, singende hohe Felle und das trockene Cáscara-Spiel direkt auf dem Messingkessel.' },
  bodhran: { title: 'Bodhrán', category: 'Welt',
    labels: { open: 'Offen', bass: 'Bass', bendUp: 'Bend aufwärts', tipperRoll: 'Tipper-Wirbel', rim: 'Rahmen' },
    desc: 'Eine irische Rahmentrommel mit Ziegenfell, gespielt mit dem doppelendigen Holzstab (Tipper). Die Hand hinter dem Fell beugt die Tonhöhe fließend zwischen warmem Bass und hohem Ton.' },
  flexatone: { title: 'Flexaton & Singende Säge', category: 'Schlagwerk',
    labels: { flexatone: 'Flexaton', saw: 'Singende Säge', wobble: 'Wobble' },
    desc: 'Ein biegsames Federstahlblech, das beim Biegen die Tonhöhe stufenlos gleiten lässt. Als Flexaton rasselt es schnell mit Holzkugeln, als Singende Säge wird es gestrichen und schwebt.' },

  'moog-bass': { title: 'Analog Ladder Bass', category: 'Elektronisch',
    labels: { fat: 'Fett', punchy: 'Punchy', acid: 'Acid' },
    desc: 'Ein klassischer monophoner Analogbass aus drei leicht verstimmten Oszillatoren mit analogem Drift durch ein nichtlineares 24-dB-Transistor-Kaskadenfilter und knackige Filterhüllkurve.' },
  'juno-pad': { title: 'Analog Chorus Pad', category: 'Elektronisch',
    labels: { warm: 'Warm', strings: 'Streicher', shimmer: 'Shimmer' },
    desc: 'Eine breite Analogfläche der Achtziger aus Pulsbreiten-Sägezahn und Sub-Oszillator durch ein warmes Resonanzfilter und einen zweistimmigen analogen Eimerketten-Stereo-Chorus.' },
  'prophet-brass': { title: 'Poly Brass Synth', category: 'Elektronisch',
    labels: { classic: 'Klassisch', fanfare: 'Fanfare', soft: 'Weich' },
    desc: 'Klassische polyphone Analog-Bläser aus leicht verstimmten Sägezähnen mit eigener Stimmen-Drift, typischem Filter-Bloom beim Anschlag und breiter Stereo-Wärme.' },
  'dx-epiano': { title: '6-Op FM E-Piano', category: 'Elektronisch',
    labels: { tine: 'Tine', bell: 'Glocke', chorus: 'Chorus' },
    desc: 'Das glockige 6-Operatoren-FM-E-Piano der Achtziger. Ein dynamischer Modulator-Index erzeugt beim harten Anschlag den glasigen Tine-Attack über einem warmen Sinus-Körper mit Stereo-Chorus.' },
  'karplus-synth': { title: 'Physical Pluck Synth', category: 'Elektronisch',
    labels: { crystal: 'Kristall', warm: 'Warm', bowed: 'Gestrichen' },
    desc: 'Ein erweiterter Karplus-Strong-Wellenleiter-Synthesizer mit dynamischem Anregungsimpuls, Allpass-Dispersion und leicht verstimmtem Stereo-Doppelstrang für kristalline Zupfklänge.' },
  'granular-pad': { title: 'Granular-Fläche', category: 'Elektronisch',
    labels: { cloud: 'Wolke', glass: 'Glas', dark: 'Dunkel' },
    desc: 'Eine schwebende Stereo-Klangwolke aus dutzenden überlappenden, gefensterten Mikro-Grains mit feinen Quint- und Oktav-Obertönen und organischer Raumbewegung.' },
  'vocoder-synth': { title: 'Formant-Vocoder', category: 'Elektronisch',
    labels: { robot: 'Roboter', choir: 'Chor', sweep: 'Vokal-Sweep' },
    desc: 'Ein obertonreicher Sägezahn-/Puls-Träger durch eine zwölfbandige resonante Vokal-Formantbank mit animiertem Vokal-Morphing und breitem Stereo-Feld.' },
  'sub-drone': { title: 'Cinematic Sub Drone', category: 'Elektronisch',
    labels: { abyss: 'Abyss', metal: 'Metallisch', pulse: 'Pulsierend' },
    desc: 'Ein tiefes filmisches Sub-Bass-Fundament, geschichtet mit langsam atmenden metallischen Obertönen, sanfter LFO-Filterbewegung und weiter Stereo-Tiefe.' },
  'electro-tom': { title: 'Synth-Toms', category: 'Elektronisch',
    labels: { high: 'Hoch', mid: 'Mitte', low: 'Tief', floor: 'Standtom', laserTom: 'Laser-Tom' },
    desc: 'Elektronische Achtziger-Toms im Stil hexagonaler Drum-Pads: ein schnell abfallender Pitch-Drop-Oszillator kombiniert mit gefiltertem Rausch-Slap und druckvoller Sättigung.' },
  'zap-perc': { title: 'Modular Synth Percussion', category: 'Elektronisch',
    labels: { zap: 'Zap', blip: 'Blip', metalHit: 'Metall-Hit', click: 'Click', noiseSnap: 'Noise-Snap', fmBell: 'FM-Glocke' },
    desc: 'Modulare elektronische Percussion aus schnellen FM-Sweeps, Phasenmodulations-Pings, resonanten Filter-Impulsen und präzisen Rausch-Transienten.' },
};

export const CATEGORY_ORDER = ['Tasten', 'Saiten', 'Blas', 'Schlagwerk', 'Welt', 'Elektronisch', 'Sonstiges'];

export const PAD_LABELS = {
  kick: 'Kick', snare: 'Snare', rim: 'Rimshot', hihatClosed: 'Hi-Hat zu', hihatOpen: 'Hi-Hat offen',
  ride: 'Ride', crash: 'Crash', tomLow: 'Tom tief', tomMid: 'Tom mittel', tomHigh: 'Tom hoch', shaker: 'Shaker',
  hatClosed: 'Hi-Hat zu', hatOpen: 'Hi-Hat offen', clap: 'Clap', perc: 'Perc',
  anvil: 'Amboss', pipe: 'Rohr', sheet: 'Blech', barrel: 'Fass', chain: 'Kette', scrape: 'Kratzen',
  hard: 'Hart', industrial: 'Industrial', gabber: 'Gabber', rumble: 'Rumble',
  stab: 'Stab', whoop: 'Whoop', screech: 'Screech', pad: 'Fläche',
  clean: 'Clean', dark: 'Dunkel', growl: 'Growl', distorted: 'Verzerrt', slide: 'Slide',
  offbeat: 'Offbeat', rolling: 'Rollend', howl: 'Heuler',
  minor7: 'Moll 7', major: 'Dur', sus: 'Sus', organ: 'Orgel', piano: 'Klavier',
  lead: 'Lead', anthem: 'Hymne', hardlead: 'Hardstyle', pluck: 'Pluck', bell: 'Glocke', mallet: 'Mallet', chip: 'Chip',
  pitched: 'Hochgepitcht', choir: 'Chor', ghost: 'Ghost', hat: 'Hi-Hat',
  euphoric: 'Euphoric', raw: 'Raw', 'reverse-bass': 'Reverse Bass',
  riser: 'Riser', downlifter: 'Downlifter', impact: 'Impact', snareRoll: 'Snare-Roll', laser: 'Laser', sweep: 'Sweep',
  // Pads used by several groups in ui/libraries/.
  crossstick: 'Cross-Stick', hihatPedal: 'Hi-Hat Pedal', hihatHalf: 'Hi-Hat halb offen', rideBell: 'Ride-Glocke',
  claves: 'Claves', cowbell: 'Cowbell', tambourine: 'Tamburin', maracas: 'Maracas',
  conga: 'Conga', congaHigh: 'Conga hoch', congaLow: 'Conga tief', bongoHigh: 'Bongo hoch', bongoLow: 'Bongo tief',
  cajonBass: 'Cajón Bass', cajonSlap: 'Cajón Slap', agogoHigh: 'Agogo hoch', agogoLow: 'Agogo tief',
};

// Recorded instruments and their free sample libraries, one file per group in ui/libraries/.
// scripts/build-samples.mjs checks each library's license before use.
export const LIBRARIES = {};
for (const [group, g] of Object.entries(GROUPS)) {
  const into = (target, add, what) => {
    for (const [k, v] of Object.entries(add)) {
      if (k in target && target[k] !== v) throw new Error(`ui/libraries/${group}.mjs: ${what} ${k} gibt es schon`);
      target[k] = v;
    }
  };
  into(LIBRARIES, g.libraries, 'Bibliothek');
  into(CATALOG, g.instruments, 'Instrument');
  into(PAD_LABELS, g.padLabels, 'Pad-Label');
}
for (const [id, lib] of Object.entries(LIBRARIES)) {
  if (!LICENSES[lib.license]) throw new Error(`Bibliothek ${id}: Lizenz ${lib.license} ist nicht erlaubt (erlaubt: ${Object.keys(LICENSES).join(', ')})`);
}
for (const [id, c] of Object.entries(CATALOG)) {
  if (c.library && !LIBRARIES[c.library]) throw new Error(`${id}: Bibliothek ${c.library} fehlt in ui/libraries`);
}

// Where an instrument comes from. Entries with `library` are recordings, all others are synthesized.
export function originOf(id) {
  const lib = CATALOG[id] && CATALOG[id].library && LIBRARIES[CATALOG[id].library];
  if (!lib) return { kind: 'ai-generated', tags: ['KI-generiert'] };
  const lic = LICENSES[lib.license];
  return {
    kind: 'open-source', libraryId: CATALOG[id].library, library: lib.name, license: lib.license, licenseName: lic.name,
    licenseUrl: lic.url, attributionRequired: lic.attribution, author: lib.author, url: lib.url,
    ...(lib.copyright ? { copyright: lib.copyright } : {}),
    attribution: creditLine(lib),
    ...(lib.note ? { note: lib.note } : {}),
    tags: ['Open Source', lic.short, lib.name],
  };
}

// Extra render options shown as selects. `value` is what the instrument receives.
const ORGAN_COMBOS = [
  ['principal8', 'Prinzipal 8\''],
  ['gedackt8', 'Gedackt 8\''],
  ['principal8+octave4', 'Prinzipal 8\' + Oktave 4\''],
  ['gedackt8+octave4', 'Gedackt 8\' + Oktave 4\''],
  ['principal8+octave4+superoctave2+mixture', 'Plenum mit Mixtur'],
  ['trumpet8', 'Trompete 8\''],
  ['subbass16+principal8+octave4+superoctave2+mixture+trumpet8+trombone16', 'Volles Werk'],
];

const STOP_LABELS = {
  principal8: 'Prinzipal 8\'', gedackt8: 'Gedackt 8\'', octave4: 'Oktave 4\'', superoctave2: 'Superoktave 2\'',
  mixture: 'Mixtur', trumpet8: 'Trompete 8\'', subbass16: 'Subbass 16\'', trombone16: 'Posaune 16\'',
};

// Choices for numeric parameters. `undefined` lets the instrument take the value from its preset.
const choices = (key, label, list) => ({ key, label, values: list.map(([value, l]) => ({ id: value === undefined ? 'preset' : String(value), label: l, value })) });
const FROM_PRESET = 'Preset-Standard';
// `presets` limits an option (or one of its values) to the presets it changes.
const forPresets = (presets, o) => ({ ...o, presets });
const SQUARE_ONE_SHOT = ['decay', 'attack', 'decay-high', 'attack-hold'];

// coursed-strings
const CHORD = [['major', 'Dur'], ['minor', 'Moll'], ['seventh', 'Septakkord']];
// floeten
const ARTICULATION = choices('articulation', 'Artikulation', [['tongue', 'Gestoßen'], ['legato', 'Gebunden']]);
// handtrommeln
const PRESS_PADS = ['bodhran-down', 'bodhran-up', 'bodhran-triplet', 'bodhran-rim', 'tar-dum', 'tar-tek', 'tar-slap'];
const TUNING = [[0, 'Standard'], [-2, '2 Halbtöne tiefer'], [-4, '4 Halbtöne tiefer'], [2, '2 Halbtöne höher'], [4, '4 Halbtöne höher']];

export const OPTIONS = {
  organ: (meta) => {
    const known = new Set(meta.stops || []);
    const values = ORGAN_COMBOS
      .filter(([id]) => id.split('+').every((s) => known.has(s)))
      .map(([id, label]) => ({ id, label, value: id.split('+') }));
    for (const s of meta.stops || []) {
      if (!values.some((v) => v.id === s)) values.push({ id: s, label: STOP_LABELS[s] || s, value: [s] });
    }
    return values.length ? [{ key: 'stops', label: 'Register', values }] : [];
  },
  guitar: () => [{ key: 'type', label: 'Saiten', values: [
    { id: 'nylon', label: 'Nylon', value: 'nylon' }, { id: 'steel', label: 'Stahl', value: 'steel' }] }],
  bass: () => [{ key: 'style', label: 'Bauart', values: [
    { id: 'electric', label: 'E-Bass', value: 'electric' }, { id: 'upright', label: 'Kontrabass', value: 'upright' }] }],
  vibraphone: () => [{ key: 'motor', label: 'Motor', values: [
    { id: '0', label: 'Aus', value: 0 }, { id: '4', label: 'Langsam (4 Hz)', value: 4 }, { id: '6', label: 'Schnell (6 Hz)', value: 6 }] }],
  trumpet: () => [{ key: 'mute', label: 'Dämpfer', values: [
    { id: 'none', label: 'Ohne', value: null }, { id: 'cup', label: 'Cup', value: 'cup' }] }],
  accordion: () => [
    { key: 'voice', label: 'Register', values: [
      { id: 'musette', label: 'Musette', value: 'musette' }, { id: 'bass', label: 'Bass', value: 'bass' },
      { id: 'chord', label: 'Akkordknopf', value: 'chord' }] },
    { key: 'chord', label: 'Akkord', values: [
      { id: 'maj', label: 'Dur', value: 'maj' }, { id: 'min', label: 'Moll', value: 'min' },
      { id: '7', label: 'Septakkord', value: '7' }, { id: 'dim', label: 'Vermindert', value: 'dim' }] },
  ],
  flute: () => [{ key: 'vibrato', label: 'Vibrato', values: [
    { id: 'on', label: 'An', value: true }, { id: 'off', label: 'Aus', value: false }] }],
  clarinet: () => [{ key: 'vibrato', label: 'Vibrato', values: [
    { id: 'off', label: 'Aus', value: 0 }, { id: 'on', label: 'An', value: 0.4 }] }],
  vox: () => [{ key: 'vowel', label: 'Vokal', values: [
    ...['a', 'e', 'i', 'o', 'u'].map((v) => ({ id: v, label: v, value: v })), { id: 'ah-oh', label: 'a nach o', value: 'ah-oh' }] }],
  acid: () => [{ key: 'waveform', label: 'Wellenform', values: [
    { id: 'saw', label: 'Sägezahn', value: 'saw' }, { id: 'square', label: 'Rechteck', value: 'square' }] }],
  'electric-guitar': () => [
    choices('pickup', 'Tonabnehmer', [[undefined, FROM_PRESET], ['bridge', 'Steg'], ['middle', 'Mitte'], ['neck', 'Hals'], ['both', 'Steg und Hals']]),
    choices('drive', 'Gain', [[undefined, FROM_PRESET], [0.2, 'Wenig'], [0.5, 'Mittel'], [0.9, 'Viel']]),
  ],
  sitar: () => [
    choices('scale', 'Resonanzsaiten', [['major', 'Dur'], ['minor', 'Moll'], ['pentatonic', 'Pentatonik']]),
    choices('meend', 'Meend (Ziehen)', [[0, 'Ohne'], [1, '1 Halbton hoch'], [2, '2 Halbtöne hoch'], [-1, '1 Halbton tief']]),
  ],
  banjo: () => [],
  koto: () => [choices('oshide', 'Drücken (Halbtöne)', [[0, 'Ohne'], [1, '1 Halbton'], [2, '2 Halbtöne']])],
  saxophone: () => [choices('articulation', 'Artikulation', [['tongue', 'Gestoßen'], ['legato', 'Gebunden']])],
  oboe: () => [choices('articulation', 'Artikulation', [['tongue', 'Gestoßen'], ['legato', 'Gebunden']])],
  trombone: () => [],
  tuba: () => [],
  'string-ensemble': () => [choices('hall', 'Saal', [[0.35, 'Saal'], [0, 'Trocken'], [0.7, 'Großer Anteil']])],
  timpani: () => [],
  gong: () => [choices('duration', 'Abdämpfen', [[8, 'Nach 8 s'], [30, 'Ausklingen lassen'], [3, 'Nach 3 s'], [1, 'Nach 1 s']])],
  harpsichord: () => [],
  handpan: () => [choices('strike', 'Anschlag', [['center', 'Mitte'], ['edge', 'Rand'], ['muted', 'Gedämpft']])],
  didgeridoo: () => [
    choices('vowel', 'Vokal', [[undefined, FROM_PRESET], [0, 'U (dunkel)'], [0.5, 'O'], [1, 'I (hell)']]),
    choices('pulse', 'Puls', [[undefined, FROM_PRESET], [0, 'Aus'], [3, '3 Hz'], [6, '6 Hz']]),
    choices('breathe', 'Zirkularatmung', [[undefined, FROM_PRESET], [0, 'Aus'], [2.8, 'Alle 2,8 s'], [6, 'Alle 6 s']]),
  ],
  // midi tunes the right drum (dayan) and glide only bends the ge-glide stroke; `pads` limits each
  // option to the strokes it changes, so the others are neither re-rendered nor cached per value.
  tabla: () => [
    { ...choices('midi', 'Stimmung', [[62, 'D (Standard)'], [57, 'A tief'], [60, 'C'], [64, 'E'], [67, 'G'], [69, 'A hoch']]),
      pads: ['na', 'tin', 'tun', 'te', 'dha', 'dhin'] },
    { ...choices('glide', 'Gleiten (Bass)', [[4, 'Steigt 4 Halbtöne (Standard)'], [7, 'Steigt 7 Halbtöne'], [0, 'Ohne'], [-4, 'Fällt 4 Halbtöne'], [-7, 'Fällt 7 Halbtöne']]),
      pads: ['ge-glide'] },
  ],
  cajon: () => [
    choices('snare', 'Snare-Drähte', [[0.6, 'Normal'], [0, 'Aus'], [0.3, 'Leicht'], [1, 'Locker']]),
    choices('damping', 'Dämpfung', [[0, 'Offen'], [0.5, 'Halb gedämpft'], [1, 'Gedämpft']]),
    choices('size', 'Größe', [['standard', 'Standard'], ['small', 'Klein'], ['large', 'Groß']]),
  ],
  'tonewheel-organ': () => [
    choices('registration', 'Zugriegel', [[undefined, FROM_PRESET], ['888000000', 'Grundregister 16\' 5⅓\' 8\''], ['008400000', 'Sanft 8\' 4\''], ['888888888', 'Alle Zugriegel']]),
    choices('rotor', 'Rotor', [[undefined, FROM_PRESET], ['off', 'Aus'], ['slow', 'Langsam'], ['fast', 'Schnell'], ['slow-fast', 'Langsam nach schnell'], ['fast-slow', 'Schnell nach langsam']]),
    choices('percussion', 'Perkussion', [[undefined, FROM_PRESET], ['off', 'Aus'], ['2nd', 'Zweite Harmonische'], ['3rd', 'Dritte Harmonische']]),
  ],
  'fm-synth': () => [
    choices('algorithm', 'Algorithmus', [[undefined, FROM_PRESET], ['stack', 'Kette'], ['two-stacks', 'Zwei Ketten'], ['branch', 'Verzweigt'],
      ['stack-plus', 'Kette plus Einzelton'], ['shared-mod', 'Gemeinsamer Modulator'], ['additive', 'Additiv']]),
    choices('brightness', 'Helligkeit', [[0.5, 'Normal'], [0.2, 'Weich'], [0.8, 'Hell']]),
  ],
  theremin: () => [
    choices('vibrato', 'Vibrato', [[undefined, FROM_PRESET], [0, 'Aus'], [0.2, 'Leicht'], [0.6, 'Stark']]),
    choices('swell', 'Anschwellen', [[undefined, FROM_PRESET], [0.03, 'Sofort'], [0.8, 'Langsam']]),
  ],
  chiptune: () => [
    choices('vibrato', 'Vibrato', [[undefined, FROM_PRESET], [0, 'Aus'], [0.4, 'Leicht'], [1, 'Stark']]),
    choices('arp', 'Akkord (Arpeggio)', [['major', 'Dur'], ['minor', 'Moll'], ['power', 'Quinte und Oktave']]),
    choices('crush', 'DAC', [['off', 'Normal'], [8, '8 Bit'], [4, '4 Bit']]),
  ],
  'square-chip': () => {
    const shapes = choices('envelopeShape', 'Hüllkurve', [[undefined, FROM_PRESET], ['decay', 'Abklingen'], ['attack', 'Anschwellen'],
      ['decay-high', 'Abklingen, dann voll'], ['attack-hold', 'Anschwellen und halten'], ['saw-down', 'Säge fallend'],
      ['saw-up', 'Säge steigend'], ['tri-down', 'Dreieck fallend'], ['tri-up', 'Dreieck steigend']]);
    // The buzzer presets need a repeating shape, the one-shot shapes only work on env-pluck.
    shapes.values = shapes.values.map((v) => (SQUARE_ONE_SHOT.includes(v.value) ? { ...v, presets: ['env-pluck'] } : v));
    return [
      forPresets(['arp'], choices('arp', 'Akkord (Arpeggio)', [['major', 'Dur'], ['minor', 'Moll'], ['sus4', 'Sus4'],
        ['power', 'Quinte mit Oktave'], ['octave', 'Oktave'], ['maj7', 'Major 7']])),
      forPresets(['buzz-saw', 'buzz-tri', 'env-pluck'], shapes),
      forPresets(['square', 'echo-lead', 'arp', 'buzz-saw', 'buzz-tri', 'env-pluck'],
        choices('vibrato', 'Vibrato', [[undefined, FROM_PRESET], [0, 'Ohne'], [0.4, 'Leicht'], [1, 'Stark']])),
    ];
  },
  beeper: () => [
    forPresets(['chord', 'pin-pulse'], choices('chord', 'Akkord', [['major', 'Dur'], ['minor', 'Moll'], ['sus4', 'Sus4'],
      ['dim', 'Vermindert'], ['power', 'Quinte'], ['octave', 'Oktave']])),
    forPresets(['pwm'], choices('duty', 'Pulsbreite', [[undefined, 'Durchlauf'], [0.05, 'Sehr dünn'], [0.15, 'Dünn'], [0.3, 'Mittel'], [0.5, 'Rechteck']])),
  ],
  'delta-drums': () => [
    choices('rate', 'Rate', [[15, 'Sauber (33 kHz)'], [12, 'Hell (22 kHz)'], [7, 'Mittel (11 kHz)'], [3, 'Körnig (6,3 kHz)'], [0, 'Grob (4,2 kHz)']]),
    choices('tune', 'Stimmung', [[0, 'Original'], [-12, 'Oktave tiefer'], [-5, 'Quarte tiefer'], [5, 'Quarte höher'], [12, 'Oktave höher']]),
  ],
  sampler8: () => [
    choices('filter', 'Filter', [['off', 'Aus'], ['led', 'LED-Filter']]),
    choices('bits', 'Auflösung', [[8, '8 Bit'], [6, '6 Bit']]),
  ],
  'speech-chip': () => [
    choices('vowel', 'Vokal', [[undefined, FROM_PRESET], ['a', 'A'], ['e', 'E'], ['i', 'I'], ['o', 'O'], ['u', 'U']]),
    choices('rough', 'Rauheit', [[undefined, FROM_PRESET], [0, 'Fein'], [0.5, 'Mittel'], [1, 'Grob']]),
    choices('bend', 'Gleiten', [[0, 'Aus'], [2, 'Ganzton hoch'], [12, 'Oktave hoch'], [-12, 'Oktave tief']]),
  ],
  'arcade-sfx': () => [
    { ...choices('tempo', 'Tempo', [[undefined, 'Standard'], [60, 'Langsam'], [200, 'Schnell'], [480, 'Sehr schnell']]),
      pads: ['siren', 'ufo', 'march', 'alarm'] },
    { ...choices('rpm', 'Drehzahl', [[undefined, '1800 U/min'], [900, 'Leerlauf'], [4500, 'Hoch'], [8000, 'Vollgas']]), pads: ['engine'] },
    choices('length', 'Länge', [[undefined, 'Standard'], [1, '1 s'], [4, '4 s']]),
  ],
  'toy-keyboard': () => [
    choices('vibrato', 'Vibrato', [[undefined, 'Wie Klangfarbe'], ['on', 'An'], ['off', 'Aus']]),
    choices('sustain', 'Sustain', [['off', 'Aus'], ['on', 'An']]),
  ],
  'wavetable-chip': () => [
    choices('volumeShift', 'Auflösung', [[0, '100 %'], [1, '50 %'], [2, '25 %']]),
    forPresets(['vocal', 'bell', 'bit-harp', 'pwm-sweep'], choices('morph', 'Animation', [[0.5, 'Normal'], [0.1, 'Langsam'], [0.9, 'Schnell']])),
  ],
  'homecomputer-synth': () => [
    choices('filter', 'Filter', [[undefined, FROM_PRESET], [0.1, 'Dunkel'], [0.4, 'Mittel'], [0.9, 'Offen']]),
    choices('resonance', 'Resonanz', [[undefined, FROM_PRESET], [0, 'Keine'], [0.5, 'Mittel'], [1, 'Stark']]),
    forPresets(['bass', 'lead', 'arp', 'pad', 'combo'], choices('pw', 'Pulsbreite', [[undefined, FROM_PRESET], [0.1, 'Schmal'], [0.5, 'Quadrat']])),
    forPresets(['arp'], choices('chord', 'Arpeggio-Akkord', [['major', 'Dur'], ['minor', 'Moll'], ['sus4', 'Sus4'], ['power', 'Quinte und Oktave']])),
  ],
  'fm-chip': () => [
    forPresets(['piano', 'organ', 'brass', 'bass', 'strings', 'bell', 'guitar', 'drum-kick'],
      choices('brightness', 'Helligkeit', [[0.5, 'Normal'], [0.2, 'Weich'], [0.85, 'Hell']])),
    choices('waveform', 'Trägerwelle', [[undefined, FROM_PRESET], ['sine', 'Sinus'], ['half', 'Halbsinus'], ['abs', 'Betragssinus'], ['quarter', 'Viertelsinus']]),
  ],
  'music-box': () => [
    choices('ring', 'Ausklingen bis Dämpfer', [[undefined, 'Frei ausklingen'], [2, 'Nach 2 s'], [1, 'Nach 1 s'], [0.4, 'Nach 0,4 s']]),
    choices('damper', 'Dämpfergeräusch', [[0.15, 'Normal'], [0, 'Aus'], [0.4, 'Deutlich']]),
  ],

  'string-machine': () => [
    choices('ensemble', 'Ensemble', [[undefined, FROM_PRESET], [0, 'Aus'], [0.5, 'Halb'], [1, 'Voll']]),
    choices('attack', 'Einschwingen', [[undefined, FROM_PRESET], [0.01, 'Sofort'], [0.4, 'Langsam'], [1.2, 'Sehr langsam']]),
    choices('release', 'Ausklingen', [[undefined, FROM_PRESET], [0.1, 'Kurz'], [1.2, 'Lang']]),
  ],
  'wobble-bass': () => [
    choices('rate', 'Wobble-Rate', [[undefined, FROM_PRESET], ['1/4', 'Viertel'], ['1/8', 'Achtel'], ['1/8T', 'Achteltriole'], ['1/16', 'Sechzehntel']]),
    choices('shape', 'LFO-Form', [[undefined, FROM_PRESET], ['sine', 'Sinus'], ['triangle', 'Dreieck'], ['saw', 'Sägezahn'], ['square', 'Rechteck']]),
  ],
  'west-coast': () => [
    choices('fold', 'Wavefolder', [[undefined, FROM_PRESET], [0, 'Aus'], [0.3, 'Leicht'], [0.6, 'Mittel'], [1, 'Stark']]),
    choices('lpg', 'Low-Pass-Gate', [[undefined, FROM_PRESET], ['combo', 'Filter und Lautstärke'], ['lowpass', 'Nur Filter'], ['vca', 'Nur Lautstärke']]),
  ],
  ondes: () => [
    choices('timbre', 'Klangfarbe', [[undefined, FROM_PRESET], ['onde', 'Onde (Sinus)'], ['creux', 'Creux (hohl)'], ['gambe', 'Gambe (streichend)'], ['nasillard', 'Nasillard (näselnd)']]),
    choices('glissando', 'Ring-Glissando', [[0, 'Ohne'], [-12, 'Von einer Oktave darunter'], [-2, 'Von einem Ganzton darunter'], [7, 'Von einer Quinte darüber']]),
    choices('vibrato', 'Vibrato', [[undefined, FROM_PRESET], [0, 'Aus'], [0.35, 'Stark']]),
  ],
  'dub-siren': () => [
    choices('lfo', 'LFO-Form', [[undefined, FROM_PRESET], ['square', 'Rechteck (zwei Töne)'], ['triangle', 'Dreieck'], ['saw', 'Sägezahn steigend'], ['saw-down', 'Sägezahn fallend']]),
    choices('rate', 'LFO-Rate', [[undefined, FROM_PRESET], [0.5, '0,5 Hz'], [2, '2 Hz'], [6, '6 Hz'], [14, '14 Hz']]),
    choices('depth', 'Tiefe', [[undefined, FROM_PRESET], [0, 'Keine'], [3, 'Kleine Terz'], [12, 'Oktave'], [24, 'Zwei Oktaven']]),
    choices('feedback', 'Echo-Rückkopplung', [[undefined, FROM_PRESET], [0, 'Kein Echo'], [0.4, 'Kurz'], [0.75, 'Lang'], [0.92, 'Fast endlos']]),
  ],

  bassoon: () => [
    choices('articulation', 'Artikulation', [['tongue', 'Gestoßen'], ['legato', 'Gebunden'], ['staccato', 'Staccato']]),
    choices('vibrato', 'Vibrato', [[undefined, 'Automatisch'], [0, 'Aus'], [1, 'Stark']]),
  ],
  'french-horn': () => [
    choices('tongue', 'Anstoß', [[true, 'Zunge'], [0.4, 'Weich'], [false, 'Nur Atem']]),
  ],
  flugelhorn: () => [
    choices('vibrato', 'Vibrato', [[undefined, 'Automatisch'], [0, 'Aus'], [1, 'Stark']]),
  ],
  alphorn: () => [
    choices('key', 'Grundstimmung', [['f#', 'Fis (3,4 m)'], ['f', 'F (3,6 m)'], ['g', 'G (3,2 m)'], ['e', 'E (3,8 m)']]),
  ],
  bagpipes: () => [
    choices('grace', 'Vorschlag', [['high-g', 'Hohes G'], ['off', 'Ohne'], ['d', 'D'], ['e', 'E']]),
    choices('scale', 'Tonleiter', [['chanter', 'Spielpfeife (neun Töne, rein)'], ['equal', 'Chromatisch (gleichstufig)']]),
  ],

  viola: () => [choices('vibrato', 'Vibrato', [['on', 'An'], ['off', 'Aus']])],
  contrabass: () => [choices('vibrato', 'Vibrato', [['on', 'An'], ['off', 'Aus']])],
  erhu: () => [choices('vibrato', 'Vibrato', [['on', 'An'], ['off', 'Aus']])],
  'pedal-steel': () => [choices('vibrato', 'Stangenvibrato', [['on', 'An'], ['off', 'Aus']])],

  mandolin: () => [
    forPresets(['tremolo'], choices('tremoloRate', 'Tremolo-Tempo', [[13, 'Normal (13 Anschläge/s)'], [8, 'Langsam (8/s)'], [17, 'Schnell (17/s)']])),
  ],
  ukulele: () => [
    forPresets(['strum', 'chunk'], choices('chord', 'Akkord', CHORD)),
    forPresets(['strum'], choices('direction', 'Richtung', [['down', 'Abschlag'], ['up', 'Aufschlag']])),
  ],
  lute: () => [],
  'twelve-string': () => [
    forPresets(['strum'], choices('chord', 'Akkord', CHORD)),
    forPresets(['strum'], choices('direction', 'Richtung', [['down', 'Abschlag'], ['up', 'Aufschlag']])),
  ],
  zither: () => [
    forPresets(['chord'], choices('chord', 'Akkord', CHORD)),
    choices('resonance', 'Mitklingende Saiten', [[0.5, 'Normal'], [0, 'Aus'], [1, 'Stark']]),
  ],

  piccolo: () => [
    choices('vibrato', 'Vibrato', [[undefined, FROM_PRESET], [false, 'Aus'], [0.5, 'Leicht'], [1.5, 'Stark']]),
    ARTICULATION,
  ],
  recorder: () => [
    choices('vibrato', 'Vibrato', [[false, 'Aus'], [true, 'An']]),
    ARTICULATION,
  ],
  'pan-flute': () => [
    choices('bend', 'Biegen', [['none', 'Ohne'], ['scoop', 'Von unten'], ['fall', 'Abfallen am Ende']]),
    choices('vibrato', 'Vibrato', [[undefined, FROM_PRESET], [false, 'Aus'], [0.5, 'Leicht'], [1.5, 'Stark']]),
    ARTICULATION,
  ],
  shakuhachi: () => [
    choices('bend', 'Meri und Kari', [['none', 'Ohne'], ['meri', 'Meri (halber Ton tiefer)'], ['kari', 'Kari (Viertelton höher)'],
      ['nayashi', 'Nayashi (von unten heben)'], ['fall', 'Abfallen am Ende']]),
    choices('vibrato', 'Yuri', [[false, 'Aus'], [true, 'An'], [2, 'Stark']]),
    ARTICULATION,
  ],
  ocarina: () => [
    choices('vibrato', 'Vibrato', [[undefined, FROM_PRESET], [false, 'Aus'], [1.5, 'Stark']]),
    ARTICULATION,
  ],

  congas: () => [choices('tuning', 'Stimmung', TUNING)],
  bongos: () => [choices('tuning', 'Stimmung', TUNING)],
  djembe: () => [choices('tuning', 'Stimmung', TUNING)],
  // The roll length only changes the two roll pads.
  taiko: () => [
    choices('tuning', 'Stimmung', TUNING),
    { ...choices('roll', 'Wirbellänge', [[2, '2 s'], [1, '1 s'], [4, '4 s']]), pads: ['nagado-roll', 'shime-roll'] },
  ],
  // The hand behind the skin works on bodhran and tar, the jingles only sound on the riq strokes.
  'frame-drum': () => [
    { ...choices('press', 'Hand hinter dem Fell', [[0, 'Offen'], [0.3, 'Leichter Druck'], [0.6, 'Mittlerer Druck'], [1, 'Starker Druck']]), pads: PRESS_PADS },
    { ...choices('bend', 'Druck während des Klangs', [[0, 'Gleich'], [0.6, 'Hand drückt nach, Ton steigt'], [-0.6, 'Hand lässt los, Ton fällt']]), pads: PRESS_PADS },
    { ...choices('jingles', 'Schellen', [[0.7, 'Normal'], [1, 'Kräftig'], [0.3, 'Leise'], [0, 'Abgedeckt']]), pads: ['riq-dum', 'riq-tek'] },
  ],

  xylophone: () => [choices('position', 'Anschlagstelle', [[0.38, 'Neben der Mitte'], [0.5, 'Mitte'], [0.15, 'Nahe am Ende']])],
  crotales: () => [],
  // Only the roll uses its length, so the other pads are not re-rendered per value.
  triangle: () => [{ ...choices('roll', 'Wirbellänge', [[1.5, '1,5 s'], [0.6, '0,6 s'], [3, '3 s']]), pads: ['roll'] }],
  gamelan: () => [
    choices('tuning', 'Stimmung', [['pelog', 'Pelog'], ['slendro', 'Slendro']]),
    choices('ombak', 'Ombak', [[5, '5 Hz'], [0, 'Aus (ein Instrument)'], [3, '3 Hz'], [8, '8 Hz']]),
  ],
  'glass-harmonica': () => [],

  castanets: () => [choices('material', 'Material', [['granadilla', 'Holz (Granadillo)'], ['fiber', 'Kunststoff mit Fasern']])],
  tambourine: () => [choices('jingles', 'Schellen', [['steel', 'Stahl'], ['brass', 'Messing']])],
  'temple-blocks': () => [
    { ...choices('tuning', 'Stimmung', [['pentatonic', 'Pentatonisch (C)'], ['untuned', 'Ungestimmt']]),
      pads: ['block1', 'block2', 'block3', 'block4', 'block5'] },
    choices('mallet', 'Schlägel', [['rubber', 'Gummi'], ['hard', 'Hart'], ['yarn', 'Garn']]),
  ],
  rainstick: () => [choices('fill', 'Füllung', [['normal', 'Normal (220 Steinchen)'], ['light', 'Wenig (120)'], ['full', 'Voll (340)']])],
  'wind-chimes': () => [
    { ...choices('tuning', 'Stimmung', [['pentatonic', 'Dur-Pentatonik'], ['minor-pentatonic', 'Moll-Pentatonik'], ['hirajoshi', 'Hirajoshi']]),
      pads: ['breeze', 'wind', 'gust', 'strike'] },
    { ...choices('size', 'Röhren', [['medium', 'Mittel (ab C5)'], ['small', 'Klein (ab C6)'], ['large', 'Groß (ab C4)']]),
      pads: ['breeze', 'wind', 'gust', 'strike'] },
  ],

  clavinet: () => [],
  celesta: () => [],
  harmonium: () => [choices('tremolo', 'Tremulant', [['off', 'Aus'], ['on', 'An']])],
  'toy-piano': () => [choices('tuning', 'Stimmung', [['exact', 'Rein gestimmt'], ['toy', 'Verstimmt wie ein Spielzeug']])],
  'honky-tonk': () => [],

  shamisen: () => [
    choices('tuning', 'Stimmung', [['honchoshi', 'Honchōshi (D G D)'], ['niagari', 'Niagari (D A D)'], ['sansagari', 'Sansagari (D G C)']]),
    choices('sawari', 'Sawari', [[0.6, 'Normal'], [0, 'Ohne'], [0.3, 'Leicht'], [1, 'Stark']]),
    choices('suri', 'Suri (Gleiten)', [[0, 'Ohne'], [-1, 'Von 1 Halbton darunter'], [-2, 'Von 2 Halbtönen darunter'], [2, 'Von 2 Halbtönen darüber']]),
  ],
  oud: () => [
    choices('maqam', 'Maqam', [['none', 'Ohne Vierteltöne'], ['rast', 'Rast (C)'], ['bayati', 'Bayati (D)'], ['saba', 'Saba (D)'], ['sikah', 'Sikah (E)']]),
    choices('slide', 'Gleiten', [[0, 'Ohne'], [-1, 'Von 1 Halbton darunter'], [-2, 'Von 2 Halbtönen darunter'], [2, 'Von 2 Halbtönen darüber']]),
    choices('vibrato', 'Vibrato', [[0, 'Ohne'], [15, 'Leicht'], [35, 'Stark']]),
  ],
  balalaika: () => [
    forPresets(['tremolo'], choices('rate', 'Tremolo-Tempo', [[11, 'Normal (11 Hz)'], [8, 'Langsam (8 Hz)'], [14, 'Schnell (14 Hz)']])),
  ],
  kora: () => [
    choices('buzz', 'Schnarrblech', [[undefined, FROM_PRESET], [0, 'Aus'], [0.3, 'Leicht'], [1, 'Stark']]),
  ],
  'jaw-harp': () => [
    choices('harmonic', 'Mundraum', [[undefined, 'Vokalfolge des Presets'], [4, 'Teilton 4'], [5, 'Teilton 5'], [6, 'Teilton 6'],
      [8, 'Teilton 8'], [9, 'Teilton 9'], [10, 'Teilton 10'], [12, 'Teilton 12']]),
  ],

};
