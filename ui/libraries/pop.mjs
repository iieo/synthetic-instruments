// Libraries for pop, indie, rap and singer-songwriter productions: intimate piano, strummed and chord
// guitars, group vocals, vocal shots, crowd, foley, vinyl and tape textures. Schema: see ui/libraries/index.mjs.
// Freesound recordings are the public HQ previews (MP3, about 175 kbit/s), downloaded without an
// account; each sound page is checked for its license during the build.

const fs = (name, user, id, preview, sha256) => ({
  path: `${name}.mp3`, url: `https://cdn.freesound.org/previews/${preview}`, sha256, page: `https://freesound.org/people/${user}/sounds/${id}/`,
});

const JON_S = [
  fs('Dchrd-no3', 'jon_s', 606972, '606/606972_5760949-hq.mp3', '8e672b557da8c4d5dfd9448661f89af6fd71cb1facedc73ec0754724291ef2d3'),
  fs('Dchrd-no3-soft', 'jon_s', 606975, '606/606975_5760949-hq.mp3', 'd8f1d29815874ef83ccb24a7af72d8f0ad2b38be130798caf1fcf97d3f0836a0'),
  fs('Dchrd-no3-soft-up', 'jon_s', 606976, '606/606976_5760949-hq.mp3', '91584b4aa0140172e7ed64cb4c70b7e5bc31de1aa3b7e3b7a1ef749762b21994'),
  fs('Achrd-no3', 'jon_s', 606974, '606/606974_5760949-hq.mp3', '6489bba9ed0621fbcab93641078c9323b28057fd2c0459db702ecbf90261b087'),
  fs('Achrd-no3-soft', 'jon_s', 606977, '606/606977_5760949-hq.mp3', '9bb7ddade872d87ce300dabf877924a1387df143fe3be966ec0501a42a5902de'),
  fs('Achrd-no3-soft-up', 'jon_s', 606978, '606/606978_5760949-hq.mp3', '46bdca8a012c9564b7a5a3650af0a01e99900ac76983817785223cfaeb00ac14'),
  fs('Fchrd-no3', 'jon_s', 607114, '607/607114_5760949-hq.mp3', '40b4ff6c80bc5d53b6156b1c90c5f20db5c4b087975d2d8f25e1fd1f6219e93b'),
  fs('Fchrd-no3-soft', 'jon_s', 606979, '606/606979_5760949-hq.mp3', '5b24a56a2b7b7a5e121a403b0c43f0970af02542c0770245d5eff3338323ced3'),
  fs('Fchrd-no3-soft-up', 'jon_s', 606980, '606/606980_5760949-hq.mp3', '2ddd0e10caa16857966d583e1a6863b1718dde0a0e1db6eb0c4294f6866caa38'),
];
const CC0_FILES = [
  fs('vox-hey', 'Artmasterrich', 345431, '345/345431_4038846-hq.mp3', '75c8b0ef29c9bd1385e8764f3cd9bbe62e11ab02f731980ab4d2ab6b2edd7c91'),
  fs('vox-yeah', 'leonschi13', 129360, '129/129360_1928537-hq.mp3', '958e81fef5963f59eece6917d8d5b417ffc4b0d7cea9cacdd3e8fcaa44973526'),
  fs('vox-yeah-long', 'ecfike', 196571, '196/196571_2337290-hq.mp3', 'a536351df9e5b5f18f627f4c26cb9076b2feb5db61ca2ed1e01b7433026ba737'),
  fs('vox-oh', 'DrFortyseven', 436108, '436/436108_729251-hq.mp3', '048501977224f09c44436f4088d62822e13173f417b8e4dd68332d02623fbc12'),
  fs('vox-oh-female', 'Reitanna', 242692, '242/242692_950925-hq.mp3', '5f8cc9e796499c4d06315e0c7a1c93db09de649139205a2e3439a4306dfca8b4'),
  fs('vox-woo', 'Reitanna', 215341, '215/215341_950925-hq.mp3', 'b061371e1e482f772c1810d7a78cd7fd579acea102b085989829840e728d42b0'),
  fs('vox-woohoo', 'Rocotilos', 341488, '341/341488_1400623-hq.mp3', '2815f4dc070c191feece229431cbc2daa3dc622ef612b0215d8096568b34074a'),
  fs('vox-woo-male', 'e.noodle', 712756, '712/712756_15428663-hq.mp3', '43035fc359e6cd606fa148a98f15aa12aa00ce04ed2ba9643919941fc9830c06'),
  fs('vox-ha', 'WelvynZPorterSamples', 623441, '623/623441_13749321-hq.mp3', '0f665ef32adc1c8b0221345ea50d2b347832eac4815b02b092ba0263a73835a1'),
  fs('crowd-hey', 'khenshom', 527740, '527/527740_6652872-hq.mp3', '702b5a70275146eb75db7fe1ba0b81f247015ef29e5ebebb31a254f2e8d4e2c1'),
  fs('crowd-hey-2', 'Jace', 57204, '57/57204_60285-hq.mp3', 'c584123a20d0407695d583d21d1930a127c5537d8cb26f836bd6ee384f7d2fbe'),
  fs('crowd-big-hey', 'letztergeist', 653386, '653/653386_2807194-hq.mp3', '5ae4c7f1df372ccc02559a09d2f952f76c35012ba0271f211c034ff3c72fef80'),
  fs('crowd-cheer-short', 'ShangusBurger', 763830, '763/763830_11744683-hq.mp3', 'dadecb2c1889600592e8350c6174e0bb6cdcd2a38f618012eadc7042b2b3e28e'),
  fs('crowd-surprise', 'ShangusBurger', 763827, '763/763827_11744683-hq.mp3', '555d6d5b6e9e2fe8a937edcc7ee3e561f30a810543c5ea9da83b1f2332c71344'),
  fs('crowd-cheer', 'ShangusBurger', 763829, '763/763829_11744683-hq.mp3', '9c63404bc2d3a740d7d0fd90e96c86fb438609f3d710adceadaadc791cdd3135'),
  fs('crowd-applause', 'ShangusBurger', 763812, '763/763812_11744683-hq.mp3', '495bf8646d4349ebef8065716b3f2ebf1e067a722a16b18dd9f0f3f7405967c0'),
  fs('crowd-snaps', 'ShangusBurger', 763817, '763/763817_11744683-hq.mp3', 'eb4856c203ae79ecc106b130ad5a36e3b220fb0cb1b047a15bb9ddf3b0de8346'),
  fs('airhorn', 'jacksonacademyashmore', 414208, '414/414208_6938106-hq.mp3', '9407b48ceef31faff0ca2fd66c9ba82f64f2b31c9e4862a20302937569534983'),
  fs('airhorn-long', 'guitarguy1985', 68999, '68/68999_533680-hq.mp3', '923e16986a490bc397bce1f996133110fff5be993a8807f1569d101637e7a0a2'),
  fs('choir-ah-1', 'ShangusBurger', 763909, '763/763909_11744683-hq.mp3', '26270cae52d12aa11973b812d873a952352b6020386453d59cd2be09cefad5f1'),
  fs('choir-ah-2', 'ShangusBurger', 763910, '763/763910_11744683-hq.mp3', '81e6ea8f87a5c81ac0914c91e733a52249552313d4631e84efd2d0deed6c7621'),
  fs('choir-o-1', 'ShangusBurger', 763891, '763/763891_11744683-hq.mp3', '92859f18b57e6bbbdbc73cc4d481dafe4acb76d4bc0e253498b7812dedfb5221'),
  fs('choir-o-2', 'ShangusBurger', 763892, '763/763892_11744683-hq.mp3', 'a6e7962521ceabe9aa09c54320a0f35269eed82eda4015b4f3914159fd2106c0'),
  fs('fx-lift-ding', 'LilMati', 459349, '459/459349_6142149-hq.mp3', 'f51abed6b401d19c8fcbe2451f6c2fb1a86a6ede08b9b9bb7a86f2bacae80f23'),
  fs('fx-bell', 'AlaskaRobotics', 221515, '221/221515_1282865-hq.mp3', '08af7f55f0bb51c9f43eb7b3b71071529576eb74812cc000a93d9c6957a7c135'),
  fs('fx-heartbeat', 'Lunardrive', 22417, '22/22417_120830-hq.mp3', '8215e58c132e5c5d2374de3d7d956d8a2ff5a1d1f682eff4d8ebf38be1c57bf8'),
  fs('fx-keys', 'Lightnessko', 390324, '390/390324_4551270-hq.mp3', '2286866c3ec80a2cc4390f3941d5d680350fe876f3c08c608b40bc253c4d98d2'),
  fs('fx-key-drop', 'Ayavaron', 126492, '126/126492_2302490-hq.mp3', 'd6a456add3fb7a2b646331f8e6e2e6fe81f8b0a86a985fd1c18bb259e8639137'),
  fs('fx-paper', 'razrox', 197179, '197/197179_127497-hq.mp3', '187746250b0091809cc21f29e5d78621c592f7c0fb43c7943bafa8811793e088'),
  fs('fx-page', 'LilMati', 397548, '397/397548_6142149-hq.mp3', 'e0851119362e1dfd7a59b1bdb8ba0f75dbe98beb98a5448b7f61e631742e608f'),
  fs('fx-cork', 'KenRT', 392624, '392/392624_5440319-hq.mp3', 'd3dd5f0fa6f61c4904697caff6d694da915793f515082abf825b71f820443fee'),
  fs('fx-bottle-pop', '110110010', 66393, '66/66393_711997-hq.mp3', 'b5ecd800fc4a95c9521b4c5e37360286a7da435b2ab3af7e9e49402297cd75c5'),
  fs('fx-clink', 'twohoursago', 135039, '135/135039_2431174-hq.mp3', 'ecfa7f5ab10b3a76862295ea84f054a34aab022bcd9b62325240e052a6f363a8'),
  fs('fx-bottle-table', 'TheMikirog', 331646, '331/331646_2503553-hq.mp3', 'f4d390ee18285a75c3463b3baa77556b75488f51a802d1049d2cee93849cffe7'),
  fs('fx-door', 'hullum', 415579, '415/415579_3314313-hq.mp3', 'd16ecc6f77f6bc513f282ac4aebf60c38c8ff2022a6159d82b4be58bc6f95049'),
  fs('fx-register', 'Zott820', 209578, '209/209578_2558531-hq.mp3', '7459185c471d0b8ce87f8616f6f48f6e372be9c89f1ae86c6982618ab74e96d3'),
  fs('fx-snap', 'SoundCollectah', 109400, '109/109400_1868848-hq.mp3', 'afe31c028768af840d4db3ebc029fd9e2c0994fb1e9fdb217fc714964af10c8c'),
  fs('fx-impact', 'hullum', 415578, '415/415578_3314313-hq.mp3', '8e7dbca5f3ba615d90ccb323c9edc886731e65fdb381eec4006982a008c5c509'),
  fs('vinyl-dust', 'veezay', 130393, '130/130393_1220006-hq.mp3', '3e5831db37926d2a118683446966de18307ab8d219196956f5f2a09c808ddc74'),
  fs('vinyl-crackle', 'hello_flowers', 30974, '30/30974_199517-hq.mp3', 'ed5c4e46348f20208535aceca84b344451cd56ba76234c60bf9bb51ebfd3a584'),
];

// Renoise community instruments (files.renoise.com): each folder has a LICENSE.txt with one line.
const RENOISE = 'https://files.renoise.com/forum/downloads/Instruments/';
const renoise = (folder, file, sha256) => ({
  type: 'url', url: `${RENOISE}${folder}/${file}`, sha256, unpack: 'zip',
  licenseUrl: `${RENOISE}${folder}/LICENSE.txt`, licenseSha256: '1f6cd109e1be5e8a69378035e3075226814d3ed3e47abb8d634247741ba475f6',
});
const RENOISE_CC0 = {
  license: 'CC0-1.0',
  licenseEvidence: /^CC0, Public Domain\s*$/,
};

export const libraries = {
  'headroom-piano': {
    name: 'Headroom Piano', author: 'Bengt Nilsson (SFZ-Umsetzung: kinwie)',
    url: 'https://github.com/sfzinstruments/BengtNilsson.HeadroomPiano', repo: 'sfzinstruments/BengtNilsson.HeadroomPiano',
    license: 'CC-BY-4.0',
    note: 'Ein Yamaha-C3-Flügel, ursprünglich für Kontakt aufgenommen, mit zwei Mikrofonpositionen (nah und Decca-Tree) und fünf Anschlagstärken. Laut Readme mit Erlaubnis des Autors als SFZ veröffentlicht, solange der Name des Instruments erhalten bleibt.',
  },
  'jon-s-acoustic-guitar': {
    name: 'Acoustic Guitar for sfz or soundfont', author: 'jon_s (Freesound)',
    url: 'https://freesound.org/people/jon_s/packs/33427/',
    source: { type: 'files', licenseUrl: 'https://creativecommons.org/licenses/by/3.0/legalcode.txt',
      licenseSha256: 'e6bc9e9c474700b708f568bac9e5a8a9bcb2b1dad53442f5ba449fcb848b8e76', files: JON_S },
    license: 'CC-BY-3.0',
    attribution: '„Acoustic Guitar for sfz or soundfont“ von jon_s, https://freesound.org/people/jon_s/packs/33427/',
    note: 'Geschlagene Akkorde einer Stahlsaiten-Akustikgitarre ohne Terz (Grundton, Quinte, Oktave) auf D, A und F, abwärts kräftig und leise sowie aufwärts. Verwendet sind die öffentlichen HQ-Vorschauen (MP3) von Freesound, die Originaldateien gibt es dort nach Anmeldung. Jede Aufnahme steht laut ihrer Seite unter CC BY 3.0.',
  },
  'robohymn-strat-major': {
    name: 'strat major chords, variable strum', author: 'robohymn (Renoise-Community)',
    url: 'https://files.renoise.com/forum/downloads/Instruments/Robohymn-strat_major_chords,_variable_strum/',
    source: renoise('Robohymn-strat_major_chords%2C_variable_strum', 'quiet%20strat%20chords%20%28maj%29.xrni', 'efe22d3ba1b7208769082222e1cb5b50b81fd9858a52d0eff8bee42265e2cdfd'),
    ...RENOISE_CC0,
    note: 'Dur-Akkorde einer Stratocaster-artigen E-Gitarre mit Single-Coil-Tonabnehmern, direkt ins Pult aufgenommen (DI, ohne Verstärker), zwölf Grundtöne in drei Anschlagsgeschwindigkeiten und als kurzer Schlag. Lizenz laut LICENSE.txt und description.html im Ordner: „CC0, Public Domain“.',
  },
  'robohymn-strat-minor': {
    name: 'strat minor chords, variable strum', author: 'robohymn (Renoise-Community)',
    url: 'https://files.renoise.com/forum/downloads/Instruments/Robohymn-strat_minor_chords,_variable_strum/',
    source: renoise('Robohymn-strat_minor_chords%2C_variable_strum', 'quiet%20strat%20chords%20%28min%29.xrni', '9ed5dcbee95561757a163463e97ee7098fbf345c25d7e2b4907342d03d8398c2'),
    ...RENOISE_CC0,
    note: 'Moll-Akkorde derselben DI-aufgenommenen Single-Coil-Gitarre wie die Dur-Akkorde. Lizenz laut LICENSE.txt und description.html im Ordner: „CC0, Public Domain“.',
  },
  'carbonthief-power-chords': {
    name: 'Power Chords Std DI', author: 'Carbonthief (Renoise-Community)',
    url: 'https://files.renoise.com/forum/downloads/Instruments/Carbonthief-Power_Chords_Std_DI/',
    source: renoise('Carbonthief-Power_Chords_Std_DI', 'Power%20Chords%20Std%20DI.xrni', 'c67d5e586e9129c4da38ea9549a6c570a6c0594752068125675583779512b862'),
    ...RENOISE_CC0,
    note: 'Powerchords einer E-Gitarre in Standardstimmung, direkt aufgenommen (DI), gedämpft und ausklingend, jeder Akkord zweimal eingespielt für links und rechts. Lizenz laut LICENSE.txt und description.html im Ordner: „CC0, Public Domain“.',
  },
  'remsky-tape-noise': {
    name: 'Cassette Tape Noise - Maxell UR90', author: 'remsky (Renoise-Community)',
    url: 'https://files.renoise.com/forum/downloads/Instruments/Remsky-Cassette_Tape_Noise_-_Maxell_UR90/',
    source: renoise('Remsky-Cassette_Tape_Noise_-_Maxell_UR90', 'NOISE-Cassette-Maxell-UR-90-IEC-TYPE-I-NORMAL-EQ-120u-Renoise.xrni', 'a919910b0e7dd36e8f37b2b8e17ab1bc695ed1e028ba9c376ed8985aa2009d47'),
    ...RENOISE_CC0,
    note: 'Reines Bandrauschen einer leeren Maxell-UR90-Kassette, aufgenommen auf einem Yamaha-MT100II-Vierspurgerät in 96 kHz, Stereo. Lizenz laut LICENSE.txt und description.html im Ordner: „CC0, Public Domain“. Die Marken gehören ihren Inhabern, es besteht keine Verbindung zu ihnen.',
  },
  'freesound-cc0-pop': {
    name: 'Freesound CC0-Auswahl (Stimmen, Crowd, Foley, Vinyl)',
    author: 'Freesound-Nutzer Artmasterrich, leonschi13, ecfike, DrFortyseven, Reitanna, Rocotilos, e.noodle, WelvynZPorterSamples, khenshom, Jace, letztergeist, ShangusBurger (GameSoundCon 2024 Walla, Leitung Shane Vincent), jacksonacademyashmore, guitarguy1985, LilMati, AlaskaRobotics, Lunardrive, Lightnessko, Ayavaron, razrox, KenRT, 110110010, twohoursago, TheMikirog, hullum, Zott820, SoundCollectah, veezay, hello_flowers',
    url: 'https://freesound.org/',
    source: { type: 'files', licenseUrl: 'https://creativecommons.org/publicdomain/zero/1.0/legalcode.txt',
      licenseSha256: 'a2010f343487d3f7618affe54f789f5487602331c0a8d03f49e9a7c547cf0499', files: CC0_FILES },
    license: 'CC0-1.0',
    note: 'Einzelne Aufnahmen von Freesound, jede laut ihrer Seite unter CC0 (beim Bauen erneut geprüft). Verwendet sind die öffentlichen HQ-Vorschauen (MP3). Die Seite jeder Aufnahme steht in ui/libraries/pop.mjs und in docs/<id>.md. Die gesungenen Vokale und die Crowd-Rufe stammen aus den Walla-Aufnahmen der GameSoundCon 2024 (Regie und Aufnahme Shane Vincent, rund 40 Sprecherinnen und Sprecher).',
  },
};

export const instruments = {
  'headroom-piano': { title: 'Flügel intim (Headroom)', category: 'Tasten', library: 'headroom-piano',
    desc: 'Ein aufgenommener Yamaha-C3-Flügel, nah mikrofoniert und mit etwas Raum aus dem Decca-Tree gemischt. Leise und mittel angeschlagen, warm und nah, passt für Balladen und Singer-Songwriter-Stücke.' },
  'felt-piano': { title: 'Klavier weich (Filz)', category: 'Tasten', library: 'headroom-piano',
    desc: 'Ein gedämpftes, weiches Klavier wie mit Filz zwischen Hammer und Saite. Nur die leisesten Anschläge des Headroom-Flügels vom Nahmikrofon, dazu ein sanfter Tiefpass, der die Höhen und den harten Anschlag wegnimmt. Für intime Lofi- und Pop-Balladen.' },
  'strum-guitar': { title: 'Akustikgitarre geschlagen', category: 'Saiten', library: 'jon-s-acoustic-guitar',
    desc: 'Aufgenommene geschlagene Akkorde einer Stahlsaiten-Gitarre. Die Note ist der Grundton des Akkords, gespielt wird ein Akkord aus Grundton, Quinte und Oktave ohne Terz, der zu Dur und Moll passt. Leise Noten sind Aufschläge, mittlere leise und laute kräftige Abschläge.' },
  'strat-chords-major': { title: 'E-Gitarre Dur-Akkorde (DI)', category: 'Saiten', library: 'robohymn-strat-major',
    desc: 'Aufgenommene Dur-Akkorde einer E-Gitarre mit Single-Coil-Tonabnehmern, direkt ohne Verstärker. Die Note ist der Grundton. Leise gespielt ein gemächlicher Anschlag, mittel ein schneller, ganz laut ein kurzer, abgestoppter Schlag. Klingt mit Verstärker oder Crunch erst richtig.' },
  'strat-chords-minor': { title: 'E-Gitarre Moll-Akkorde (DI)', category: 'Saiten', library: 'robohymn-strat-minor',
    desc: 'Aufgenommene Moll-Akkorde derselben Single-Coil-Gitarre, direkt ohne Verstärker. Die Note ist der Grundton, die Anschlagstärke wählt zwischen gemächlichem und schnellem Anschlag und einem kurzen Schlag, der abfällt.' },
  'power-chords-di': { title: 'E-Gitarre Powerchords (DI)', category: 'Saiten', library: 'carbonthief-power-chords',
    desc: 'Aufgenommene Powerchords einer E-Gitarre, direkt ohne Verstärker und doppelt eingespielt, links und rechts. Die Note ist der Grundton. Leise gespielt mit dem Handballen gedämpft, laut offen ausklingend. Gedacht für Rock und Indie mit einem Verstärker dahinter.' },
  'crowd-choir-ah': { title: 'Gruppenchor Aah', category: 'Sonstiges', library: 'freesound-cc0-pop',
    desc: 'Rund vierzig Stimmen, Frauen und Männer, singen gemeinsam ein offenes Aah. Kein geschulter Chor, sondern eine Gruppe, dadurch breit und lebendig, wie Background-Gesang im Stadion oder im Indie-Refrain.' },
  'crowd-choir-oh': { title: 'Gruppenchor Ooh', category: 'Sonstiges', library: 'freesound-cc0-pop',
    desc: 'Dieselbe Gruppe aus rund vierzig Stimmen singt ein rundes, geschlossenes Ooh wie in „Oh-oh“. Für Hooks zum Mitsingen und Flächen hinter dem Refrain.' },
  'vocal-chops': { title: 'Vocal-Shots', category: 'Sonstiges', library: 'freesound-cc0-pop',
    desc: 'Einzelne Rufe aus echten Stimmen für Hooks und Ad-libs: Hey, Yeah, Oh, Woo und Ha, von Männer- und Frauenstimmen.' },
  'crowd-shouts': { title: 'Crowd & Rufe', category: 'Sonstiges', library: 'freesound-cc0-pop',
    desc: 'Eine Gruppe ruft Hey, jubelt kurz oder lang, staunt, klatscht und schnippt, dazu zwei Drucklufthörner. Für Party-Rap, Refrains und Übergänge.' },
  'vinyl-crackle': { title: 'Vinylknistern', category: 'Sonstiges', library: 'freesound-cc0-pop',
    desc: 'Laufgeräusch einer Schallplatte als Klangteppich, solange die Note gehalten wird. Leise gespielt feines Rauschen einer unbespielten Platte, laut Knistern und Knacken einer alten Platte.' },
  'tape-hiss': { title: 'Bandrauschen', category: 'Sonstiges', library: 'remsky-tape-noise',
    desc: 'Das Rauschen einer leeren Kompaktkassette, auf einem Vierspurgerät aufgenommen, in Stereo. Liegt als Teppich unter Lofi-Beats, solange die Note gehalten wird.' },
  'foley-kit': { title: 'Foley-Kit (Alltagsgeräusche)', category: 'Schlagwerk', library: 'freesound-cc0-pop',
    desc: 'Alltagsgeräusche als Percussion: Aufzug-Gong, Tischglocke, Herzschlag, Schlüssel, Papier, Korken, Flaschen, Tür, Kasse, Fingerschnippen und ein dumpfer Schlag.' },
  'boom-bap-kit': { title: 'Boom-Bap-Kit (staubig)', category: 'Schlagwerk', library: 'sonic-pi-samples',
    desc: 'Ein akustisches Schlagzeug, aufbereitet wie aus einem alten Sampler: weniger Höhen, 12 Bit, leicht angezerrt. Kick und Snare in zwei Stärken, Hi-Hats, eine zweite Kick und Snare, Fingerschnippen. Für Boom-Bap und Deutschrap im Stil der Neunziger.' },
};

export const padLabels = {
  hey: 'Hey', yeah: 'Yeah', yeahLong: 'Yeah lang', oh: 'Oh', ohFemale: 'Oh (Frau)', woo: 'Woo', wooHoo: 'Woo-hoo', wooMale: 'Woo (Mann)', ha: 'Ha',
  heyGroup: 'Hey (Gruppe)', heyGroup2: 'Hey (Gruppe 2)', bigHey: 'Hey (groß)', cheerShort: 'Jubel kurz', surprise: 'Staunen', cheer: 'Jubel',
  applause: 'Applaus', snaps: 'Schnippen (Gruppe)', airhorn: 'Air Horn', airhornLong: 'Air Horn lang',
  liftDing: 'Aufzug-Gong', serviceBell: 'Tischglocke', heartbeat: 'Herzschlag', keys: 'Schlüsselbund', keyDrop: 'Schlüssel fällt', paper: 'Papier knüllen',
  page: 'Seite umblättern', cork: 'Korken', bottlePop: 'Flasche Plopp', clink: 'Flasche klirrt', bottleTable: 'Flasche auf Tisch', door: 'Tür',
  register: 'Kasse', snap: 'Fingerschnippen', thud: 'Dumpfer Schlag', kickHeavy: 'Kick schwer', snare2: 'Snare 2',
};
