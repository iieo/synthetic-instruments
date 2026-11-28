// MuseScore General SoundFont (MIT), downloaded by URL, not from GitHub. Schema: see ui/libraries/index.mjs.

const BASE = 'https://ftp.osuosl.org/pub/musescore/soundfont/MuseScore_General';

export const libraries = {
  'musescore-general': {
    name: 'MuseScore General SoundFont', author: 'S. Christian Collins, nach FluidR3 von Frank Wen und FluidR3Mono von Michael Cowgill',
    url: `${BASE}/`,
    source: {
      type: 'url', url: `${BASE}/MuseScore_General.sf2`,
      sha256: 'ee51d2c4b1525e70f19a45909c4fd7a2e26d91d115fa89dbf5a6bc413d8b9bf3',
      licenseUrl: `${BASE}/MuseScore_General_License.md`,
      licenseSha256: '5ad8d737e13c7f01f5b9674872a82a92b4ba253603e8ed14b9db12293550b4b9',
    },
    license: 'MIT',
    copyright: 'FluidR3 (original version) by Frank Wen Copyright (c) 2000-02; Mono conversion (FluidR3Mono) by Michael Cowgill Copyright (c) 2014-17; '
      + 'Adaptation for MuseScore_General.sf2 by S. Christian Collins Copyright (c) 2018-19; Temple Blocks instrument provided by Ethan Winer Copyright (c) 2002; '
      + 'Drumline Cymbals provided by Michael Schorsch Copyright (c) 2016; Copyright (c) 2000-2002, 2008 Frank Wen; Mono version: Copyright (c) 2014-16 Michael Cowgill',
    note: 'Version 0.2 (13. Mai 2020). Die Lizenzdatei verlangt, die Danksagungen und Copyright-Hinweise in jedes abgeleitete Werk zu übernehmen. '
      + 'Gerendert aus den SoundFont-Presets mit Stimmung, Schleife, Dämpfung, Tiefpass und Lautstärkehüllkurve, ohne Modulatoren und LFOs.',
  },
};

const lib = 'musescore-general';

export const instruments = {
  'gm-celesta': { title: 'Celesta (aufgenommen)', category: 'Tasten', library: lib, ring: true, maxSeconds: 4,
    desc: 'Eine aufgenommene Celesta aus dem MuseScore-SoundFont. Kleine Stahlplatten über Holzresonatoren, hell und glockig, jeder Ton klingt frei aus.' },
  'gm-music-box': { title: 'Spieluhr (aufgenommen)', category: 'Tasten', library: lib, ring: true, maxSeconds: 4,
    desc: 'Eine aufgenommene Spieluhr. Stahlzungen, von den Stiften einer Walze angerissen, mit kurzem, hellem Nachklang.' },
  'gm-rock-organ': { title: 'Rockorgel (aufgenommen)', category: 'Tasten', library: lib,
    desc: 'Eine aufgenommene elektromechanische Orgel mit Zugriegeln, wie man sie aus Rock und Soul kennt. Der Ton steht, solange die Taste gehalten wird.' },
  'gm-bandoneon': { title: 'Bandoneon (aufgenommen)', category: 'Tasten', library: lib,
    desc: 'Ein aufgenommenes Bandoneon, das Knopfakkordeon des Tango. Durchschlagende Zungen geben einen leicht näselnden Ton, der steht, solange die Taste gehalten wird.' },
  'gm-e-clavichord': { title: 'Elektrisches Clavichord (aufgenommen)', category: 'Tasten', library: lib, ring: true, maxSeconds: 3,
    desc: 'Ein aufgenommenes elektrisches Clavichord. Gummihämmerchen drücken die Saiten gegen einen Amboss, Tonabnehmer machen daraus den bissigen, perkussiven Ton aus Funk und Soul.' },

  'gm-steel-guitar': { title: 'Westerngitarre (aufgenommen)', category: 'Saiten', library: lib, ring: true, maxSeconds: 4,
    desc: 'Eine aufgenommene akustische Gitarre mit Stahlsaiten. Brillanter Anschlag, voller Korpus, jeder Ton klingt frei aus.' },
  'gm-12-string': { title: 'Zwölfsaitige Gitarre (aufgenommen)', category: 'Saiten', library: lib, ring: true, maxSeconds: 4,
    desc: 'Eine aufgenommene zwölfsaitige Akustikgitarre. Jede Saite hat eine Partnersaite im Einklang oder in der Oktave, das gibt einen breiten, schimmernden Klang.' },
  'gm-mandolin': { title: 'Mandoline (aufgenommen)', category: 'Saiten', library: lib, ring: true, maxSeconds: 3,
    desc: 'Eine aufgenommene Mandoline mit doppelten Stahlsaiten, mit dem Plektrum angeschlagen. Hell und kurz im Ton.' },
  'gm-muted-guitar': { title: 'Gitarre abgedämpft (aufgenommen)', category: 'Saiten', library: lib, ring: true, maxSeconds: 2,
    desc: 'Eine aufgenommene E-Gitarre, mit dem Handballen am Steg abgedämpft. Kurze, perkussive Töne für Funk und Rhythmusspiel.' },
  'gm-overdrive-guitar': { title: 'E-Gitarre Overdrive (aufgenommen)', category: 'Saiten', library: lib, ring: true, maxSeconds: 4,
    desc: 'Eine aufgenommene E-Gitarre über einen leicht übersteuerten Verstärker. Warm angezerrt, mit langem Sustain.' },
  'gm-fretless-bass': { title: 'Fretless-Bass (aufgenommen)', category: 'Saiten', library: lib, ring: true, maxSeconds: 4,
    desc: 'Ein aufgenommener E-Bass ohne Bundstäbchen. Der Ton singt weich und rund, mit dem typischen Schmatzen beim Anschlag.' },
  'gm-slap-bass': { title: 'Slap-Bass (aufgenommen)', category: 'Saiten', library: lib, ring: true, maxSeconds: 3,
    desc: 'Ein aufgenommener E-Bass, mit dem Daumen geschlagen. Der Ton knallt hart gegen die Bundstäbchen, gut für Funk.' },
  'gm-strings': { title: 'Streicher (aufgenommen)', category: 'Saiten', library: lib,
    desc: 'Eine aufgenommene Streichergruppe mit Violinen, Bratschen, Celli und Bässen, mit schneller Ansprache. Der Ton steht, solange die Taste gehalten wird.' },
  'gm-tremolo-strings': { title: 'Streicher Tremolo (aufgenommen)', category: 'Saiten', library: lib,
    desc: 'Eine aufgenommene Streichergruppe im Tremolo: Der Bogen wechselt sehr schnell die Richtung, das gibt ein flirrendes, gespanntes Klangband.' },
  'gm-banjo': { title: 'Banjo (aufgenommen)', category: 'Saiten', library: lib, ring: true, maxSeconds: 3,
    desc: 'Ein aufgenommenes Banjo. Der Steg steht auf einem gespannten Fell, deshalb springt der Ton hell und knackig an und verklingt schnell.' },
  'gm-dulcimer': { title: 'Hackbrett (aufgenommen)', category: 'Saiten', library: lib, ring: true, maxSeconds: 4,
    desc: 'Ein aufgenommenes Hackbrett. Kleine Hämmerchen schlagen die Saitenchöre an, die metallisch und lange nachklingen.' },

  'gm-brass-section': { title: 'Blechbläsersatz (aufgenommen)', category: 'Blas', library: lib,
    desc: 'Ein aufgenommener Bläsersatz aus Trompeten und Posaunen, wie er in Funk, Soul und Bigband spielt. Der Ton steht, solange die Taste gehalten wird.' },
  'gm-muted-trumpet': { title: 'Trompete mit Dämpfer (aufgenommen)', category: 'Blas', library: lib,
    desc: 'Eine aufgenommene Trompete mit Wah-Wah-Dämpfer im Schalltrichter. Der Ton klingt dünn und näselnd wie im Jazz der Fünfziger. Er steht, solange die Taste gehalten wird.' },
  'gm-english-horn': { title: 'Englischhorn (aufgenommen)', category: 'Blas', library: lib,
    desc: 'Ein aufgenommenes Englischhorn, die tiefere Schwester der Oboe. Dunkler und weicher im Ton, er steht, solange die Taste gehalten wird.' },
  'gm-pan-flute': { title: 'Panflöte (aufgenommen)', category: 'Blas', library: lib,
    desc: 'Eine aufgenommene Panflöte mit hörbarem Atem im Ton. Der Ton steht, solange die Taste gehalten wird.' },

  'gm-choir-aahs': { title: 'Chor Aah (aufgenommen)', category: 'Sonstiges', library: lib,
    desc: 'Ein aufgenommener gemischter Chor, der auf „Aah“ singt. Der Ton steht, solange die Taste gehalten wird.' },
  'gm-voice-oohs': { title: 'Chor Uuh (aufgenommen)', category: 'Sonstiges', library: lib,
    desc: 'Aufgenommene Stimmen, die weich auf „Uuh“ singen. Gut für ruhige Flächen unter einer Melodie.' },

  'gm-sitar': { title: 'Sitar (aufgenommen)', category: 'Welt', library: lib, ring: true, maxSeconds: 4,
    desc: 'Eine aufgenommene Sitar. Die Saite streift den breiten Steg und schnarrt hell, darunter klingen die Resonanzsaiten mit.' },
  'gm-shamisen': { title: 'Shamisen (aufgenommen)', category: 'Welt', library: lib, ring: true, maxSeconds: 3,
    desc: 'Eine aufgenommene Shamisen, die japanische Laute mit drei Saiten und Fell auf dem Korpus. Mit dem großen Plektrum angeschlagen klingt sie trocken und perkussiv.' },
  'gm-koto': { title: 'Koto (aufgenommen)', category: 'Welt', library: lib, ring: true, maxSeconds: 3,
    desc: 'Eine aufgenommene Koto, die japanische Wölbbrettzither. Mit Plektren an den Fingern gezupft, klar und leicht metallisch.' },

  'gm-steel-drums': { title: 'Steel Drum (aufgenommen)', category: 'Schlagwerk', library: lib, ring: true, maxSeconds: 3,
    desc: 'Eine aufgenommene Steel Drum aus Trinidad, ein gestimmtes Stahlfass mit eingehämmerten Notenfeldern. Der Ton setzt weich an und schwingt metallisch nach.' },
  'gm-drums': { title: 'Schlagzeug (GM)', category: 'Schlagwerk', library: lib,
    desc: 'Das Standard-Schlagzeug des MuseScore-SoundFonts: Kick, Snare, Hi-Hat, Toms, Becken und etwas Percussion, wie es ein Pop- oder Rocksong braucht.' },
  'gm-fx-perc': { title: 'Effekt-Schläge (GM)', category: 'Schlagwerk', library: lib,
    desc: 'Schläge aus den General-MIDI-Effektklängen: Taiko, Tom, elektronische Trommel, rückwärts laufendes Becken und der Orchester-Hit aus Pop und Hip-Hop.' },
};

export const padLabels = {
  taiko: 'Taiko', synthDrum: 'Synth-Trommel', reverseCymbal: 'Becken rückwärts', orchestraHit: 'Orchester-Hit',
  splash: 'Splash', china: 'China',
};
