// How to play instruments whose notes do not mean "one pitch" (chord samples, textures, one-shot pads)
// and recorded guitars whose part only sounds right with a certain articulation.
// Shown in the system prompt catalog (short tag) and in list_instruments (full hint); expand_chords uses CHORD_SAMPLES.

export type StrokeKind = 'strum' | 'strat' | 'power';
export interface ChordSampleSpec { kind: StrokeKind; quality: 'any' | 'major' | 'minor'; center: number }

/** One note = one whole strummed chord at the chord root. center: MIDI root where the samples sound most natural. */
export const CHORD_SAMPLES: Record<string, ChordSampleSpec> = {
  'strum-guitar': { kind: 'strum', quality: 'any', center: 45 },
  'strat-chords-major': { kind: 'strat', quality: 'major', center: 47 },
  'strat-chords-minor': { kind: 'strat', quality: 'minor', center: 47 },
  'power-chords-di': { kind: 'power', quality: 'any', center: 45 },
};

const STRAT = (q: 'Dur' | 'Moll', other: string) => `Eine Note ist ein ganzer ${q}-Akkord, die Tonhöhe ist sein Grundton (Am = A2, nicht A-C-E). Velocity wählt den Anschlag: unter 0.28 gemächlich geschlagen, 0.28 bis 0.62 schnell geschlagen, ab 0.62 kurzer abgestoppter Schlag (gedämpfte Achtel). Notenlänge = Klingdauer, die Note endet vor dem nächsten Schlag. Keine Voicings aus mehreren Tönen schreiben. Direkt aufgenommen (DI): immer add_effect amp dahinter (Presets "Strokes Rhythmus", "Fender crunch", "Britisch chime", "Britisch crunch"). Dur und Moll sind getrennte Instrumente: für eine Folge mit beiden Akkordarten zwei Channels (${other} dazu) auf dieselbe Mixer-Spur, jeder spielt nur seine Akkorde. expand_chords erkennt das und schreibt auf diesem Channel nur die ${q}-Akkorde als Grundtöne; dieselbe progression auf beiden Channels ergänzt sich.`;

const GUITAR_LEAD = 'Clean aufgenommene E-Gitarre, gut für Einzelton-Leads und Riffs. Lead-Linien legato schreiben: jede Note klingt bis zur nächsten (Länge = Abstand zum nächsten Ton, meist Achtel und länger, Sechzehntel nur als Auftakt), Velocity entlang der Phrase zwischen etwa 0.55 und 0.95 variieren, im Solo slide true für Rutscher in Zieltöne. Eine Linie aus lauter 1-Step-Noten mit 1-Step-Pausen klingt abgehackt. Für Crunch amp "Strokes Lead" mit mäßigem Gain; Gain über 20 oder Höhen und Präsenz über +2 machen sie metallisch.';

export const PLAY_HINTS: Record<string, string> = {
  'strum-guitar': 'Eine Note ist ein ganzer Akkordschlag, die Tonhöhe ist der Grundton (ohne Terz, passt zu Dur und Moll: Am = A2, Em = E2). Velocity wählt den Schlag: unter 0.28 Aufschlag, 0.28 bis 0.62 leiser Abschlag, ab 0.62 kräftiger Abschlag. Notenlänge = Klingdauer, die Note endet beim nächsten Schlag. Keine Voicings aus mehreren Tönen. Schlagmuster mit write_notes als Achtel auf dem Grundton, z. B. ab, ab-auf, auf-ab-auf = Steps 1, 5, 7, 11, 13, 15 mit Velocity 0.8, 0.75, 0.2, 0.2, 0.75, 0.2 und Längen 4, 2, 4, 2, 2, 2 Steps. expand_chords erkennt das Instrument und schreibt pro Schlag nur den Grundton (strum direction alternate: Ab auf den Zählzeiten, Auf dazwischen; up: nur Aufschläge). set_steps mit pitch reicht für einen Akkord pro Pattern, kennt aber keine Aufschläge (o ist 0.4 = leiser Abschlag). Für Pop und Singer-Songwriter: eq "Akustikgitarre hell", compressor "Akustikgitarre".',
  'strat-chords-major': STRAT('Dur', 'strat-chords-minor'),
  'strat-chords-minor': STRAT('Moll', 'strat-chords-major'),
  'power-chords-di': 'Eine Note ist ein ganzer Powerchord (Grundton und Quinte, doppelt eingespielt links und rechts), die Tonhöhe ist der Grundton, passt zu Dur und Moll. Velocity unter 0.43 mit dem Handballen gedämpft (Palm Mute), ab 0.43 offen ausklingend. Palm-Mute-Achtel: Achtel auf dem Grundton mit Velocity 0.3, Akzente offen mit 0.8. Keine Voicings aus mehreren Tönen. Direkt aufgenommen (DI): immer add_effect amp dahinter ("Fender crunch", "Britisch crunch", für hart "Britisch High Gain"). expand_chords schreibt nur Grundtöne (gate bis 0.5 oder leise Steps o = gedämpft, sonst offen).',
  'green-guitar': GUITAR_LEAD,
  'fp-eguitar-clean': GUITAR_LEAD,
  'emily-guitar': GUITAR_LEAD,
  'vinyl-crackle': 'Klangteppich, keine Melodie: eine lange Note auf C4 über den ganzen Teil (z. B. 8 oder 16 Takte), Channel leise (Volume etwa 0.15 bis 0.3). Velocity leise = feiner Staub einer unbespielten Platte, laut = Knistern und Knacken.',
  'tape-hiss': 'Klangteppich, keine Melodie: eine lange Note auf C4 über den ganzen Teil, sehr leise (Volume etwa 0.1 bis 0.25), gern nur in Intro, Outro oder ausgedünnten Teilen.',
  'crowd-choir-ah': 'Gruppe aus rund 40 Stimmen mit Haltephase, Bb2 bis C4: lange Noten für Flächen hinter dem Refrain, zwei bis drei Akkordtöne reichen.',
  'crowd-choir-oh': 'Gruppe aus rund 40 Stimmen mit Haltephase, Bb2 bis C4: Mitsing-Hooks wie "Oh-oh" als kurze Noten im Hook-Rhythmus oder lange Noten als Fläche.',
  'vocal-chops': 'One-Shots: einzelne Rufe auf Akzenten (Chorus- oder Drop-Anfang, Lücke am Phrasenende), nicht als durchgehender Loop.',
  'crowd-shouts': 'One-Shots: Hey-Rufe, Jubel und Air Horn auf Akzenten (Drop-Anfang, Hook-Zählzeiten, Übergänge), nicht als durchgehender Loop; applause und cheer eher am Ende.',
  'foley-kit': 'One-Shots aus Alltagsgeräuschen als Percussion oder Ohrenschmaus: heartbeat als weiche Kick, paper und page als Hi-Hat-Ersatz, door und thud als Snare-Akzent, liftDing und serviceBell sparsam.',
};

export const PLAY_TAGS: Record<string, string> = {
  'strum-guitar': '1 Note = Akkordschlag auf dem Grundton, Velocity = Schlagart',
  'strat-chords-major': '1 Note = Dur-Akkord auf dem Grundton, Velocity = Anschlag, braucht amp',
  'strat-chords-minor': '1 Note = Moll-Akkord auf dem Grundton, Velocity = Anschlag, braucht amp',
  'power-chords-di': '1 Note = Powerchord auf dem Grundton, leise = Palm Mute, braucht amp',
  'green-guitar': 'Lead legato, Crunch über amp mit mäßigem Gain',
  'fp-eguitar-clean': 'Lead legato, Crunch über amp mit mäßigem Gain',
  'emily-guitar': 'Lead legato, Crunch über amp mit mäßigem Gain',
  'vinyl-crackle': 'Teppich: eine lange leise Note C4',
  'tape-hiss': 'Teppich: eine lange leise Note C4',
  'vocal-chops': 'One-Shots auf Akzenten',
  'crowd-shouts': 'One-Shots auf Akzenten',
  'foley-kit': 'One-Shots',
};

/**
 * Velocity that selects the stroke layer. groupVel is the velocity the rhythm gave the hit,
 * short = the hit was gated short, upstroke = it falls between the beats under an alternating strum.
 */
export function strokeVelocity(kind: StrokeKind, groupVel: number, short: boolean, upstroke: boolean): number {
  const loud = groupVel >= 0.6;
  switch (kind) {
    case 'strum': return upstroke ? 0.2 : loud ? 0.8 : 0.45;
    case 'strat': return short ? 0.8 : loud ? 0.45 : 0.18;
    case 'power': return short || !loud ? 0.3 : 0.8;
  }
}

/** Root in the instrument range, nearest to where the samples sound natural. */
export function chordSampleRoot(pc: number, spec: ChordSampleSpec, lo: number, hi: number): number | null {
  let best: number | null = null;
  for (let m = pc % 12; m <= hi; m += 12) {
    if (m < lo) continue;
    if (best === null || Math.abs(m - spec.center) < Math.abs(best - spec.center)) best = m;
  }
  return best;
}
