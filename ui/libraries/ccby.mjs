// Libraries under CC BY 3.0 or CC BY 4.0 (attribution required). Schema: see ui/libraries/index.mjs.

export const libraries = {
  'jrhodes3d': {
    name: 'jRhodes3d', author: 'Jeff Learman',
    url: 'https://github.com/sfzinstruments/jlearman.jRhodes3d', repo: 'sfzinstruments/jlearman.jRhodes3d',
    license: 'CC-BY-4.0',
    // The LICENSE file is not a plain license text: CC BY 4.0 for the samples, CC0 for everything else.
    licenseEvidence: /To distribute the samples themselves, such as in an application, software instrument, or as a sample set, the jRhodes samples are licensed under CC BY 4\.0/,
    attribution: 'Die Samples basieren auf jRhodes3d von Jeff Learman, https://github.com/sfzinstruments/jlearman.jRhodes3d',
    note: 'Laut LICENSE dürfen Musiker die Klänge in ihrer eigenen Musik wie CC0 nutzen („License for musicians using this to make music: CC0“). CC BY 4.0 gilt für die Weitergabe der Samples selbst, etwa in einer Anwendung, und verlangt die Nennung von jRhodes3d mit Link, zum Beispiel im Info-Menü. Der Autor hat die Lizenz der Samples am 22.11.2026 von CC BY-NC 4.0 auf CC BY 4.0 geändert (Commit 4508215). Ältere Kommentare in den SFZ-Dateien nennen noch „CC-SA-BY“, maßgeblich ist die LICENSE-Datei.',
  },
  'sullivan-epianos': {
    name: "Greg Sullivan's E-Pianos", author: 'Greg Sullivan (SFZ-Umsetzung: kinwie)',
    url: 'https://github.com/sfzinstruments/GregSullivan.E-Pianos', repo: 'sfzinstruments/GregSullivan.E-Pianos',
    license: 'CC-BY-3.0',
    note: 'Laut Readme mit Erlaubnis des Autors veröffentlicht, verbunden mit der Bitte um Namensnennung. Webseite des Autors: http://www.sullivang.net/',
  },
  'salamander-grand': {
    name: 'Salamander Grand Piano V3', author: 'Alexander Holm (SFZ-Umsetzung: kinwie)',
    url: 'https://github.com/sfzinstruments/SalamanderGrandPiano', repo: 'sfzinstruments/SalamanderGrandPiano',
    license: 'CC-BY-3.0',
    note: 'Ursprüngliche Veröffentlichung: https://archive.org/details/SalamanderGrandPianoV3. Die Readme bittet: Wer die SFZ-Datei als Grundlage für eine eigene weitergibt, soll vermerken, dass sie aus diesem Repository stammt. Hier werden nur die Samples verwendet, nicht die SFZ-Datei.',
  },
  'mtg-solo-sax': {
    name: 'MTG Solo Saxophones', author: 'MTG (freesound.org), SFZ-Umsetzung: kinwie',
    url: 'https://github.com/sfzinstruments/MTG.SoloSax', repo: 'sfzinstruments/MTG.SoloSax',
    license: 'CC-BY-4.0',
    attribution: 'Originalaufnahmen: „Sax Soprano/Alto/Tenor/Baritone single notes“ von MTG (Music Technology Group, Universitat Pompeu Fabra), https://freesound.org/people/MTG/packs/20251/, 20239, 20247, 20253, lizenziert unter CC BY 3.0 (https://creativecommons.org/licenses/by/3.0/). SFZ-Umsetzung „MTG Solo Saxophones“ von kinwie, https://github.com/sfzinstruments/MTG.SoloSax, lizenziert unter CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/).',
    note: 'Die einzelnen Aufnahmen stehen auf Freesound unter CC BY 3.0 (geprüft am 28.11.2026 an je einem Sound pro Paket), das SFZ-Repository unter CC BY 4.0. Beide Namensnennungen gelten. Aufgenommen im Projekt good-sounds.org.',
  },
  'drumgizmo-drskit': {
    name: 'DRSKit v1.0 (DrumGizmo)', author: 'Lars Muldjord und Bent Bisballe Nyeng (DrumGizmo), Schlagzeug von Jes Eiler (DRSDrums), SFZ-Umsetzung: kinwie',
    url: 'https://github.com/sfzinstruments/DrumGizmo.DRSKit', repo: 'sfzinstruments/DrumGizmo.DRSKit',
    license: 'CC-BY-4.0',
    note: 'Ältere Fassung des DRSKit für SFZ-Player, die aktuelle gibt es auf https://drumgizmo.org. Die Readme bittet, diese Fassung nicht mit der Software DrumGizmo zu verwenden und die ursprünglichen Autoren deswegen nicht zu kontaktieren.',
  },
};

export const instruments = {
  'jrhodes-epiano': { title: 'Tine-E-Piano (jRhodes3d)', category: 'Tasten', library: 'jrhodes3d',
    desc: 'Ein aufgenommenes Stage-Piano von 1977: Hämmer schlagen dünne Stahlzinken an, Tonabnehmer nehmen den Ton ab, aufgenommen direkt vom Ausgang. Weich und glockig im Piano, mit deutlichem Knurren im Forte.' },
  'cp80-epiano': { title: 'E-Flügel (CP80)', category: 'Tasten', library: 'sullivan-epianos',
    desc: 'Ein aufgenommener elektrischer Flügel, ein Yamaha CP80 mit echten Saiten und Tonabnehmern. Heller und schlanker als ein akustischer Flügel, typisch für Pop und Rock der frühen Achtziger.' },
  'pianet-epiano': { title: 'Zungen-E-Piano (gezupft)', category: 'Tasten', library: 'sullivan-epianos',
    desc: 'Ein aufgenommenes Hohner Pianet T. Weiche Gummipads zupfen Metallzungen, der Ton ist kurz, hohl und perkussiv, wie in vielen Beat-Aufnahmen der Sechziger.' },
  'wurli-epiano': { title: 'Zungen-E-Piano (angeschlagen)', category: 'Tasten', library: 'sullivan-epianos',
    desc: 'Ein aufgenommenes Wurlitzer EP200. Hämmer schlagen Stahlzungen an, leise gespielt klingt es rund und warm, kräftig gespielt beginnt es zu knurren.' },
  'salamander-piano': { title: 'Flügel (Salamander)', category: 'Tasten', library: 'salamander-grand',
    desc: 'Ein aufgenommener Yamaha-C5-Flügel, mit zwei Mikrofonen über den Saiten abgenommen. Klar und präsent, zwei Anschlagstärken über den ganzen Tonumfang.' },
  'mtg-soprano-sax': { title: 'Sopransaxophon (MTG)', category: 'Blas', library: 'mtg-solo-sax',
    desc: 'Ein aufgenommenes gerades Sopransaxophon, gehaltene Töne in zwei Lautstärken. Hell und durchdringend, eine Oktave über dem Tenor.' },
  'mtg-tenor-sax': { title: 'Tenorsaxophon (MTG)', category: 'Blas', library: 'mtg-solo-sax',
    desc: 'Ein aufgenommenes Tenorsaxophon, gehaltene Töne in zwei Lautstärken. Der Ton steht, solange die Note läuft.' },
  'mtg-baritone-sax': { title: 'Baritonsaxophon (MTG)', category: 'Blas', library: 'mtg-solo-sax',
    desc: 'Ein aufgenommenes Baritonsaxophon, gehaltene Töne leise und laut. Tief und rau, passt für Basslinien in Bläsersätzen.' },
  'drs-drums': { title: 'Schlagzeug (DRSKit)', category: 'Schlagwerk', library: 'drumgizmo-drskit',
    desc: 'Ein aufgenommenes akustisches Schlagzeug für Rock und Pop mit Kick, Snare, Hi-Hat, drei Toms, Ride und zwei Crashes. Nahmikrofone, Overheads und Raum sind im Stereobild zusammengemischt.' },
};

export const padLabels = {
  crash2: 'Crash 2',
};
