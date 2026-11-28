// Other instruments from github.com/sfzinstruments (e.g. jlearman SteelDrum). Schema: see ui/libraries/index.mjs.

const upload = 'sfzinstruments (eingestellt von D. Smolken)';

export const libraries = {
  ganjo: {
    name: 'Ganjo', author: 'itsclipping',
    url: 'https://github.com/sfzinstruments/ganjo', repo: 'sfzinstruments/ganjo',
    license: 'CC0-1.0', licenseFile: 'LICENSE.md',
  },
  'aliexpress-erhu': {
    name: 'Aliexpress Erhu', author: upload,
    url: 'https://github.com/sfzinstruments/aliexpress-erhu', repo: 'sfzinstruments/aliexpress-erhu',
    license: 'CC0-1.0',
  },
  'hungarian-zither': {
    name: 'Hungarian Zither', author: upload,
    url: 'https://github.com/sfzinstruments/hungarian_zither', repo: 'sfzinstruments/hungarian_zither',
    license: 'CC0-1.0',
  },
  'cithara-barbarica': {
    name: 'Cithara Barbarica', author: upload,
    url: 'https://github.com/sfzinstruments/cithara-barbarica', repo: 'sfzinstruments/cithara-barbarica',
    license: 'CC0-1.0',
  },
  'body-percussion': {
    name: 'Body Percussion', author: upload,
    url: 'https://github.com/sfzinstruments/body_percussion', repo: 'sfzinstruments/body_percussion',
    license: 'CC0-1.0',
  },
  'jlearman-steeldrum': {
    name: 'jSteelDrum', author: 'jlearman',
    url: 'https://github.com/jlearman/jSteelDrum2', repo: 'sfzinstruments/jlearman.SteelDrum',
    license: 'Unlicense',
  },
};

export const instruments = {
  ganjo: { title: 'Gitarrenbanjo (Ganjo)', category: 'Saiten', library: 'ganjo', ring: true, maxSeconds: 4,
    desc: 'Ein sechssaitiges Banjo von SX, gestimmt und gegriffen wie eine Gitarre. Das Fell als Decke gibt den hellen, kurz ausklingenden Banjoton.' },
  'rec-erhu': { title: 'Erhu (aufgenommen)', category: 'Welt', library: 'aliexpress-erhu',
    desc: 'Eine günstige Erhu, gespielt von einer Geigerin, lang gestrichen und nah mikrofoniert. Der Ton steht, solange die Note läuft.' },
  'hungarian-zither': { title: 'Ungarische Zither', category: 'Saiten', library: 'hungarian-zither', ring: true, maxSeconds: 5,
    desc: 'Eine ungarische Prim-Zither in G, rechteckig mit über einem Dutzend Saiten. Hier nur die Melodiesaiten, einzeln angerissen.' },
  cithara: { title: 'Leier (Cithara barbarica)', category: 'Welt', library: 'cithara-barbarica', ring: true, maxSeconds: 5,
    desc: 'Eine mittelalterliche Leier mit zehn Metallsaiten in E-Dur, mit den Fingerkuppen gezupft. Die Saitentöne sind aufgenommen, die Zwischentöne werden daraus umgestimmt.' },
  'body-percussion': { title: 'Körperpercussion', category: 'Schlagwerk', library: 'body-percussion',
    desc: 'Aufgenommene Klänge des Körpers: Stampfen, Ferse, Klopfen auf Bauch, Brust und Kopf, Wangen, Fingerschnipsen und Klatschen.' },
  'steel-drum': { title: 'Steel Drum (aufgenommen)', category: 'Schlagwerk', library: 'jlearman-steeldrum', ring: true, maxSeconds: 4,
    desc: 'Eine handgefertigte Steel Drum aus Trinidad in C, zwei Oktaven ab dem mittleren C. Jeder Ton klingt frei aus.' },
};

export const padLabels = {
  bodyHeel: 'Ferse', bodyStomp: 'Stampfen', bodyBelly: 'Bauch seitlich', bodyChest: 'Brust', bodyHead: 'Kopf', bodyCheek: 'Wange',
  bodySnap: 'Fingerschnipsen', bodyPinky: 'Schnipsen klein', bodyFingerClap: 'Fingerklatschen', bodyClap: 'Klatschen',
};
