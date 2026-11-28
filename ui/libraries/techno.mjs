// Drum machine and synth samples under CC0 or Unlicense (MckSamplePacks, octal-samples, uzu-drumkit,
// volca-beats, Sonic Pi etc/samples, Yale-OMI, publicsamples). Schema: see ui/libraries/index.mjs.
// Titles stay neutral: the hardware the samples were recorded from is named only in docs/<id>.md.

const publicsamples = (repo, sha256) => ({
  name: `publicsamples ${repo}`, author: 'publicsamples',
  url: `https://github.com/publicsamples/${repo}`,
  source: { type: 'url', url: `https://github.com/publicsamples/${repo}/releases/download/1.0/Audio.zip`, sha256, repo: `publicsamples/${repo}`, unpack: 'zip' },
  // GitHub reports NOASSERTION: the LICENSE is the Unlicense with "software" replaced by "content".
  license: 'Unlicense',
  note: 'Die Marke des aufgenommenen Geräts gehört ihrem Inhaber. Es besteht keine Verbindung zu ihm.',
});

export const libraries = {
  'mck-sample-packs': {
    name: 'MckSamplePacks', author: 'MckAudio',
    url: 'https://github.com/MckAudio/MckSamplePacks', repo: 'MckAudio/MckSamplePacks',
    license: 'CC0-1.0',
    note: 'Vom Autor an seinen eigenen Drumcomputern aufgenommen. Verwendet sind nur die Ordner TR8 und RD6, nicht DR5 und RX5. Die Marken der Geräte gehören ihren Inhabern, es besteht keine Verbindung zu ihnen.',
  },
  'octal-samples': {
    name: 'octal-samples (house-core)', author: 'Octal (octalmusic)',
    url: 'https://github.com/octalmusic/octal-samples', repo: 'octalmusic/octal-samples',
    license: 'CC0-1.0',
    note: 'Die Klänge sind laut LICENSES.md im Projekt per Code synthetisiert und keine Aufnahmen. Becken aus diesem Paket sind nicht verwendet.',
  },
  'uzu-drumkit': {
    name: 'uzu-drumkit', author: 'TidalCycles (Mot4i, Switch Angel, Ludens)',
    url: 'https://github.com/tidalcycles/uzu-drumkit', repo: 'tidalcycles/uzu-drumkit',
    license: 'Unlicense',
    note: 'Der Ordner brk (Amen-Break) ist nicht verwendet.',
  },
  'volca-beats': {
    name: 'Korg Volca Beats Sample Pack', author: 'lukesnc',
    url: 'https://github.com/lukesnc/volca-beats',
    source: {
      type: 'url', url: 'https://raw.githubusercontent.com/lukesnc/volca-beats/29b2f1599a07c17e8a6e3625524a0f6f0c31670c/KorgVolcaBeats.zip',
      sha256: '52d1cf4e0419dfb9285e48c15546626bbeadb250a30b45e6d2c6b44edb00cb55', repo: 'lukesnc/volca-beats', unpack: 'zip',
    },
    license: 'CC0-1.0',
    note: 'Korg und Volca sind Marken ihres Inhabers. Es besteht keine Verbindung zu ihm.',
  },
  'sonic-pi-samples': {
    name: 'Sonic Pi Samples (etc/samples)', author: 'Sonic Pi (Sam Aaron und Mitwirkende), Aufnahmen von Freesound-Nutzern',
    url: 'https://github.com/sonic-pi-net/sonic-pi/tree/dev/etc/samples', repo: 'sonic-pi-net/sonic-pi',
    license: 'CC0-1.0', licenseFile: 'etc/samples/README.md',
    licenseEvidence: /placed in the public domain via the Creative Commons 0 License/,
    note: 'Der Code von Sonic Pi steht unter MIT, die Samples unter etc/samples laut der README dort unter CC0. Verwendet sind nur Dateien, die diese README mit ihrer Freesound-Quelle aufführt, keine Loops.',
  },
  'omi-sample-pack': {
    name: 'OMI Sample Pack Vol. 1', author: 'Yale Open Music Initiative (Workshop unter Leitung von Kaloyan Kolev)',
    url: 'https://github.com/Yale-OMI/sample-pack-vol-1', repo: 'Yale-OMI/sample-pack-vol-1',
    license: 'CC0-1.0',
  },
  'publicsamples-juno6': publicsamples('Roland-Juno-6', 'b69d11cbacd8abb06b322407575470ef83ce0ab64db68dc6b0be4b51e179f95c'),
  'publicsamples-microbrute': publicsamples('Arturia-Microbrute', 'b272292b9d13df62e3e87a9ef34473b5e8c22fa2691e9f9d90481ed32b4f999f'),
  'publicsamples-kraftzwerg': publicsamples('MFB-Kraftzwerg', '60a0869f9013c79e5db1d688f6b48c2c60c597e35960f1d0d362df50d9100ad9'),
};

export const instruments = {
  'kit-909': { title: '909-Kit', category: 'Elektronisch', library: 'mck-sample-packs',
    desc: 'Aufgenommene Klänge einer Drum-Machine im Stil der 909: Kick mit kurzem Klick, Snare mit viel Rauschen, Clap, Hi-Hats, drei Toms, Crash und Ride. Dazu je eine Kick und Snare mit stärkerem Anschlag.' },
  'kit-808': { title: '808-Kit', category: 'Elektronisch', library: 'mck-sample-packs',
    desc: 'Aufgenommene Klänge einer Drum-Machine im Stil der 808: runde Kick, dazu eine lang ausklingende Bass-Kick, Snare, Clap, Claves, Cowbell, Maracas, Hi-Hats, Toms, Congas und Becken.' },
  'kit-707': { title: '707-Kit', category: 'Elektronisch', library: 'mck-sample-packs',
    desc: 'Aufgenommene Klänge einer Drum-Machine im Stil der 707: kurze, trockene Kick und Snare, Clap, Rimshot, Tamburin, Hi-Hats, Toms, Crash und Ride.' },
  'kit-606': { title: '606-Kit', category: 'Elektronisch', library: 'mck-sample-packs',
    desc: 'Aufgenommene Klänge einer kleinen Drum-Machine im Stil der 606: leichte Kick, helle Snare, zischende Hi-Hats, drei Toms und ein Becken.' },
  'kit-727': { title: '727-Percussion', category: 'Elektronisch', library: 'mck-sample-packs',
    desc: 'Aufgenommene Latin-Percussion einer Drum-Machine im Stil der 727: Congas, Bongos, Timbales, Agogo, Cabasa, Quijada, Pfeife und ein Glockenspiel-Effekt.' },
  'kit-analog': { title: 'Analog-Kit', category: 'Elektronisch', library: 'mck-sample-packs',
    desc: 'Aufgenommen an einem analogen Nachbau der 808: kurze und lange Kick, Snare, Clap, Hi-Hats, zwei Toms und ein Becken. Etwas rauer als das 808-Kit.' },
  'kit-octal': { title: 'Techno-Kit (Octal)', category: 'Elektronisch', library: 'octal-samples',
    desc: 'Ein Kit für House und Techno mit vier Kicks (Punch, Sub, Deep, Tight), zwei Snares, Clap, Hi-Hats, Toms, Shaker, Blip, Tick, Riser und Rauschen. Das Octal-Projekt hat die Klänge per Code nach den Vorbildern 808 und 909 erzeugt, es sind keine Aufnahmen.' },
  'kit-uzu': { title: 'Elektro-Kit (uzu)', category: 'Elektronisch', library: 'uzu-drumkit',
    desc: 'Ein kleines elektronisches Kit, analog nachbearbeitet: zwei Kicks und Snares, Clap, Rimshot, Hi-Hats, Toms, Ride, Crash, Cowbell, Tamburin und zwei Klänge vom Modularsynthesizer.' },
  'analog-beats': { title: 'Analog-Beats', category: 'Elektronisch', library: 'volca-beats',
    desc: 'Aufgenommen an einer kleinen analogen Drum-Machine: Kick kurz und lang, Snare, Clap, Claves, Agogo, Hi-Hats, zwei Toms und Crash. Clap, Claves, Agogo und Crash sind dort PCM-Klänge.' },
  'techno-kicks-hats': { title: 'Techno-Kicks und Hats', category: 'Elektronisch', library: 'sonic-pi-samples',
    desc: 'Sechs verschiedene Kicks von hart und kurz bis 808-artig, zwei Snares und vier Hi-Hats. Einzelaufnahmen aus der Sample-Sammlung von Sonic Pi.' },
  'glitch-perc': { title: 'Glitch-Percussion', category: 'Elektronisch', library: 'sonic-pi-samples',
    desc: 'Kurze elektronische Klänge für verspielte Rhythmen: fünf Glitch-Schläge, Blips, Ping, Twip, Pop, Bong, Piep, eine Fuzz-Tom und eine gefilterte Snare.' },
  'techno-fx': { title: 'Techno-FX', category: 'Elektronisch', library: 'omi-sample-pack',
    desc: 'Effekte für Übergänge: zwei Riser, ein Downlifter, eine Atmosphäre in D, Timewarp, ein Schwarm aus Synthesizerstimmen und zwei Laser.' },
  'poly-saw-bass': { title: 'Poly-Synth-Bass', category: 'Elektronisch', library: 'publicsamples-juno6',
    desc: 'Ein Sägezahn-Bass von einem analogen Polysynthesizer der frühen Achtziger, kurz und mit offenem Filter.' },
  'poly-pulse-bass': { title: 'Poly-Synth-Pulsbass', category: 'Elektronisch', library: 'publicsamples-juno6',
    desc: 'Ein Pulswellen-Bass von einem analogen Polysynthesizer der frühen Achtziger, in zwei Anschlagstärken aufgenommen. Leise gespielt klingt er dunkler.' },
  'poly-pluck': { title: 'Poly-Synth-Pluck', category: 'Elektronisch', library: 'publicsamples-juno6', ring: true, maxSeconds: 3,
    desc: 'Ein kurzer Pluck mit Pulsbreitenmodulation von einem analogen Polysynthesizer, gut für Arpeggios.' },
  'poly-pad': { title: 'Poly-Synth-Fläche', category: 'Elektronisch', library: 'publicsamples-juno6',
    desc: 'Eine offene, warme Fläche von einem analogen Polysynthesizer. Der Ton steht, solange die Taste gehalten wird.' },
  'mono-sharp-bass': { title: 'Mono-Synth-Bass', category: 'Elektronisch', library: 'publicsamples-microbrute',
    desc: 'Ein scharfer, knurrender Bass von einem kleinen analogen Monosynthesizer.' },
  'mono-saw-lead': { title: 'Mono-Synth-Lead', category: 'Elektronisch', library: 'publicsamples-microbrute', ring: true, maxSeconds: 2,
    desc: 'Ein kurzer Sägezahn-Lead von einem kleinen analogen Monosynthesizer, in zwei Anschlagstärken. Fester gespielt öffnet das Filter weiter.' },
  'mono-boo-bass': { title: 'Mono-Synth-Bass rund', category: 'Elektronisch', library: 'publicsamples-kraftzwerg',
    desc: 'Ein runder, voller Bass von einem semimodularen analogen Monosynthesizer.' },
  'mono-organic-lead': { title: 'Mono-Synth-Lead weich', category: 'Elektronisch', library: 'publicsamples-kraftzwerg',
    desc: 'Ein weicher, lebendiger Lead von einem semimodularen analogen Monosynthesizer. Der Ton steht, solange die Taste gehalten wird.' },
};

export const padLabels = {
  kickAttack: 'Kick mit Attack', snareAttack: 'Snare mit Attack', kickLong: 'Kick lang', kickAlt: 'Kick 2', snareAlt: 'Snare 2',
  kickSub: 'Kick Sub', kickDeep: 'Kick Deep', kickTight: 'Kick Tight', snareBody: 'Snare Body',
  kickHaus: 'Kick Haus', kickKlub: 'Kick Klub', kick808: 'Kick 808', kickZum: 'Kick Zum', kickFat: 'Kick Fat', snareDub: 'Snare Dub',
  hatRaw: 'Hi-Hat roh', hatNoise: 'Hi-Hat Rauschen', hatMetal: 'Hi-Hat metallisch',
  congaMute: 'Conga gedämpft', timbaleLow: 'Timbale tief', timbaleHigh: 'Timbale hoch',
  agogo: 'Agogo', cabasa: 'Cabasa', quijada: 'Quijada', whistle: 'Pfeife', starChime: 'Star Chime',
  blip: 'Blip', blip2: 'Blip 2', tick: 'Tick', noise: 'Rauschen', mod1: 'Modular 1', mod2: 'Modular 2',
  glitch1: 'Glitch 1', glitch2: 'Glitch 2', glitch3: 'Glitch 3', glitch4: 'Glitch 4', glitch5: 'Glitch 5',
  ping: 'Ping', twip: 'Twip', pop: 'Pop', bong: 'Bong', beep: 'Piep', fuzzTom: 'Fuzz-Tom', filterSnare: 'Filter-Snare',
  riser2: 'Riser 2', atmos: 'Atmosphäre', timewarp: 'Timewarp', swarm: 'Schwarm', laserBlast: 'Laserschuss',
};
