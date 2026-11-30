import { assetStore } from '../../audio/assets';
import { getEngine } from '../../audio/engine';
import { getFx } from '../../audio/fx/registry';
import { isKeyScale, KEY_NAMES, keyLabel } from '../../audio/keys';
import { prepareRecording, punchStartTick, setPreroll, useRecording } from '../../audio/recording';
import { useTransport } from '../../audio/Transport';
import { analyzeVocal } from '../../audio/vocal-analysis';
import {
  autotuneSlot, barRange, findVocalTrack, sectionBars, parseKeyRoot, parseVocalStyle, setAutotune, setupVocalTrack, strengthToTune,
  tuneToStrength, VOCAL_STYLES, type VocalStyle,
} from '../../audio/vocals';
import { ticksPerBar } from '../../model/time';
import { KEY_SCALES, MASTER_ID, type AudioClip, type KeyScale, type Project, type ProjectKey } from '../../model/types';
import { getProject, useStudio } from '../../store';
import { findMixerTrack, formatPos, mixerLabel, noteName, round } from '../notation';
import { arr, bool, int, nullable, num, obj, oneOf, str } from '../schema';
import { defineTool } from './types';

const STYLE_IDS = VOCAL_STYLES.map((s) => s.id);
const styleName = (id: VocalStyle) => VOCAL_STYLES.find((s) => s.id === id)?.name ?? id;

function parseKey(root: string | null, scale: string | null, project: Project): ProjectKey | undefined {
  if (root === null && scale === null) return undefined;
  if (scale !== null && !isKeyScale(scale)) throw new Error(`Unbekannte Skala "${scale}". Erlaubt: ${KEY_SCALES.join(', ')}`);
  const r = root !== null ? parseKeyRoot(root) : project.key?.root;
  if (r === undefined) throw new Error('Grundton fehlt: key angeben, das Projekt hat noch keine Tonart.');
  return { root: r, scale: (scale as KeyScale | null) ?? project.key?.scale ?? 'minor' };
}

const keyText = (k: ProjectKey | null | undefined) => (k ? `${keyLabel(k)} (${KEY_NAMES[k.root]} ${k.scale})` : 'chromatisch (keine Tonart)');

// ---------- set_project_key ----------

const setProjectKey = defineTool<{ root: string | null; scale: string | null }>({
  name: 'set_project_key',
  description: 'Setzt die Tonart des Projekts (Grundton und Skala). Autotune ohne eigene Tonart folgt ihr. root null und scale null löschen sie.',
  mutating: true,
  schema: obj({
    root: nullable(str('Grundton, z. B. A, F#, Bb (auch H, Fis, Es)')),
    scale: nullable(oneOf(KEY_SCALES, 'Skala')),
  }),
  describe: (i) => [i.root === null && i.scale === null ? 'Tonart löschen' : `Tonart: ${i.root ?? '?'} ${i.scale ?? ''}`.trim()],
  run: ({ root, scale }) => {
    if (root === null && scale === null) {
      useStudio.getState().setProjectKey(null);
      return 'Tonart gelöscht.';
    }
    const key = parseKey(root, scale, getProject())!;
    useStudio.getState().setProjectKey(key);
    return `Tonart: ${keyText(getProject().key)}.`;
  },
  summary: () => `Tonart ${keyLabel(getProject().key)}`,
});

// ---------- setup_vocals ----------

type SetupIn = { style: string; key: string | null; scale: string | null; track_name: string | null };

const setupVocals = defineTool<SetupIn>({
  name: 'setup_vocals',
  description: 'Richtet mit einem Schritt eine Gesangsspur ein: Mixer-Spur und Playlist-Spur (Standardname Gesang), als Aufnahmeziel scharf geschaltet, Kette aus sanftem Gate, EQ (Low-Cut 90 Hz, Präsenz), Autotune je Stil und Kompressor, Send auf einen Bus "Gesang FX" mit Delay und Hall. Stile: natürlich (sanft, langsamer Retune), pop (mittel), hard-tune (sofortiger Retune, Trap/T-Pain), aus (ohne Autotune). key/scale null: Projekttonart. Erneuter Aufruf ersetzt nur die eigene Kette. Öffnet das Mikrofon NICHT.',
  mutating: true,
  schema: obj({
    style: oneOf(STYLE_IDS, 'Autotune-Stil'),
    key: nullable(str('Grundton, z. B. A oder F#; null: Projekttonart')),
    scale: nullable(oneOf(KEY_SCALES, 'Skala; null: Projekttonart')),
    track_name: nullable(str('Name der Spur, null: Gesang')),
  }),
  describe: (i) => [
    `Gesangsspur „${i.track_name ?? 'Gesang'}“, Stil ${i.style}`,
    ...(i.key || i.scale ? [`Tonart ${i.key ?? ''} ${i.scale ?? ''}`.trim()] : []),
  ],
  run: (i) => {
    const style = parseVocalStyle(i.style);
    const key = parseKey(i.key, i.scale, getProject());
    const r = setupVocalTrack({ style, key, trackName: i.track_name ?? undefined });
    const p = getProject();
    const lines = [
      `Gesangsspur eingerichtet: ${mixerLabel(p, r.mixerTrackId)}, Playlist-Spur ${r.playlistTrackId}, Stil ${styleName(r.style)}, Tonart ${keyText(r.key)}.`,
      `Kette: ${r.slots.map((s) => `${getFx(s.type)?.name ?? s.type} (${s.id})`).join(' → ')}${r.busId ? `, Send auf ${mixerLabel(p, r.busId)}` : ''}.`,
      r.created.length ? `Neu angelegt: ${r.created.join(', ')}.` : 'Vorhandene Spuren wiederverwendet.',
      ...(!r.key && style !== 'aus' ? ['Hinweis: keine Tonart, Autotune rastet chromatisch ein. Mit set_project_key eine Tonart setzen.'] : []),
      'Nächster Schritt: prepare_recording, dann startet der Nutzer die Aufnahme selbst.',
    ];
    return lines.join('\n');
  },
  summary: (i) => `Gesangsspur „${i.track_name ?? 'Gesang'}“ eingerichtet (${styleName(parseVocalStyle(i.style))})`,
});

// ---------- set_autotune ----------

type AutotuneIn = {
  track: string | null; style: string | null; strength: number | null; retune_ms: number | null;
  key: string | null; scale: string | null; harmonies: number[] | null; enabled: boolean | null;
};

function vocalTrackRef(p: Project, ref: string | null) {
  if (ref !== null) return findMixerTrack(p, ref);
  const t = findVocalTrack(p);
  if (!t) throw new Error('Keine Gesangsspur gefunden. Erst setup_vocals aufrufen oder track angeben.');
  return t;
}

const setAutotuneTool = defineTool<AutotuneIn>({
  name: 'set_autotune',
  description: 'Stellt Autotune auf einer Mixer-Spur ein und legt ihn an, wenn er fehlt (hinter dem EQ). track null: die Gesangsspur. Entweder style (natürlich, pop, hard-tune, aus) oder strength 0 bis 100 (100 = Hard-Tune) bzw. retune_ms 0 bis 400 direkt. key/scale null: unverändert bzw. Projekttonart. harmonies: bis zu 3 Intervalle in Skalenstufen (-7 bis 7, 0 = aus), z. B. [2] Terz drüber, [-3] Quarte drunter. Alle null: nur lesen.',
  mutating: true,
  schema: obj({
    track: nullable(str('Insert-Nummer oder Name, null: Gesangsspur')),
    style: nullable(oneOf(STYLE_IDS)),
    strength: nullable(num('0 bis 100')),
    retune_ms: nullable(num('Retune-Speed in ms, 0 = sofort')),
    key: nullable(str('Grundton')),
    scale: nullable(oneOf(KEY_SCALES)),
    harmonies: nullable(arr(int(), 'Bis zu 3 Skalenstufen-Intervalle, [] schaltet Harmonien aus')),
    enabled: nullable(bool()),
  }),
  describe: (i) => [
    `Autotune auf ${i.track ?? 'Gesangsspur'}`,
    ...[
      i.style && `Stil ${i.style}`, i.strength !== null && `Stärke ${i.strength}`, i.retune_ms !== null && `Retune ${i.retune_ms} ms`,
      (i.key || i.scale) && `Tonart ${i.key ?? ''} ${i.scale ?? ''}`.trim(), i.harmonies && `Harmonien ${JSON.stringify(i.harmonies)}`,
      i.enabled !== null && (i.enabled ? 'an' : 'aus'),
    ].filter((x): x is string => !!x),
  ],
  run: (i) => {
    const p = getProject();
    const t = vocalTrackRef(p, i.track);
    if (t.id === MASTER_ID) throw new Error('Autotune gehört auf eine Gesangsspur, nicht auf den Master.');
    if (i.strength !== null && (i.strength < 0 || i.strength > 100)) throw new Error('strength liegt zwischen 0 und 100');
    if (i.retune_ms !== null && (i.retune_ms < 0 || i.retune_ms > 400)) throw new Error('retune_ms liegt zwischen 0 und 400');
    if (i.harmonies && (i.harmonies.length > 3 || i.harmonies.some((h) => !Number.isInteger(h) || h < -7 || h > 7))) {
      throw new Error('harmonies: höchstens 3 ganze Zahlen zwischen -7 und 7');
    }
    let tune: { speed: number; humanize: number } | undefined;
    let enabled = i.enabled ?? undefined;
    if (i.style) {
      const st = VOCAL_STYLES.find((s) => s.id === parseVocalStyle(i.style!))!;
      if (st.tune) tune = { ...st.tune };
      else enabled = false;
    }
    if (i.strength !== null) tune = strengthToTune(i.strength);
    if (i.retune_ms !== null) tune = { speed: Math.round(i.retune_ms), humanize: tune?.humanize ?? (i.retune_ms < 10 ? 0 : 30) };
    const key = parseKey(i.key, i.scale, p);
    const nothing = !tune && key === undefined && !i.harmonies && enabled === undefined;
    const existing = autotuneSlot(t);
    if (nothing) return existing ? autotuneReport(t.id, existing.id, false) : `Auf ${mixerLabel(p, t.id)} ist kein Autotune.`;
    if (enabled === false && !existing) return `Auf ${mixerLabel(p, t.id)} ist kein Autotune, nichts zu tun.`;
    const r = setAutotune(t.id, { tune, key, harmonies: i.harmonies ?? undefined, enabled });
    return autotuneReport(t.id, r.slotId, r.added);
  },
  summary: (i) => `Autotune auf ${i.track ?? 'Gesang'}${i.style ? ` (${styleName(parseVocalStyle(i.style))})` : ''} eingestellt`,
});

function autotuneReport(trackId: string, slotId: string, added: boolean): string {
  const p = getProject();
  const slot = p.mixer.tracks.find((t) => t.id === trackId)?.fx.find((f) => f.id === slotId);
  if (!slot) return 'Autotune nicht gefunden.';
  const v = slot.params;
  const harm = [v.h1, v.h2, v.h3].filter((h) => h);
  return [
    `Autotune (${slot.id}) auf ${mixerLabel(p, trackId)}${added ? ' neu angelegt' : ''}${slot.enabled ? '' : ', ausgeschaltet'}:`,
    `Retune ${v.speed} ms (Stärke ${tuneToStrength(v.speed ?? 0)}), Humanize ${v.humanize} %, Tonart ${KEY_NAMES[v.key ?? 0]} Skala-Index ${v.scale}, Harmonien ${harm.length ? harm.join(', ') : 'aus'}.`,
    `Latenz des Autotune 25 ms, wird beim Abspielen ausgeglichen.`,
  ].join('\n');
}

// ---------- prepare_recording ----------

type PrepareIn = {
  bar: number | null; bars: number | null; count_in: number | null; loop: boolean | null; track: string | null;
  punch: boolean | null; section: string | null; preroll: number | null;
};

const prepareRecordingTool = defineTool<PrepareIn>({
  name: 'prepare_recording',
  description: 'Bereitet eine Aufnahme vor, startet sie aber NICHT (das Mikrofon öffnet nur der Nutzer): Song-Modus, Startposition (bar, 1-basiert, null: Takt 1 bzw. aktuelle Position), Vorzähler in Takten, Loop über bars Takte für mehrere Takes. punch true nimmt nur einen Bereich auf (Punch-In/Out): Takt bar für bars Takte; section stattdessen einen Teil aus dem Songtext per Name (z. B. "Strophe 2"). Die Wiedergabe beginnt preroll Takte davor (Standard 1), nur der Bereich wird Clip, ältere Takes dort werden stumm. Vorzähler ist dann standardmäßig 0, sonst 1. track: Mixer-Spur, die aufgenommen wird (null: die scharfe bzw. Gesangsspur). Im Chat erscheint danach ein Knopf "Aufnahme starten".',
  mutating: true,
  schema: obj({
    bar: nullable(num('Starttakt, 1-basiert')),
    bars: nullable(int('Länge in Takten für Loop oder Bereich')),
    count_in: nullable(int('Vorzähler in Takten, 0 bis 4')),
    loop: nullable(bool('true: Loop-Aufnahme über bars Takte, jeder Durchgang ein Take')),
    track: nullable(str('Mixer-Spur, null: scharfe Spur')),
    punch: nullable(bool('true: nur Takt bar bis bar+bars aufnehmen')),
    section: nullable(str('Teil aus dem Songtext, z. B. "Strophe 2"; nimmt nur diesen Teil auf')),
    preroll: nullable(int('Vorlauf in Takten vor dem Bereich, 0 bis 4, null: 1')),
  }),
  describe: (i) => [
    i.section ? `Aufnahme vorbereiten: nur ${i.section}`
      : i.punch ? `Aufnahme vorbereiten: nur Takt ${i.bar ?? 1} bis ${(i.bar ?? 1) + (i.bars ?? 0)}`
        : `Aufnahme vorbereiten ab Takt ${i.bar ?? 1}${i.loop && i.bars ? `, Loop ${i.bars} Takte` : ''}`,
  ],
  run: (i) => {
    const p = getProject();
    if (useRecording.getState().capturing) throw new Error('Gerade läuft eine Aufnahme.');
    const punched = !!i.punch || i.section !== null;
    const count = i.count_in ?? (punched ? 0 : 1);
    if (count < 0 || count > 4) throw new Error('count_in liegt zwischen 0 und 4');
    if (i.bars !== null && (i.bars < 1 || i.bars > 64)) throw new Error('bars liegt zwischen 1 und 64');
    if (i.loop && !i.bars) throw new Error('Für loop bitte bars angeben');
    if (i.loop && punched) throw new Error('loop und punch/section schließen sich aus');
    if (i.preroll !== null && (i.preroll < 0 || i.preroll > 4)) throw new Error('preroll liegt zwischen 0 und 4');
    let track = i.track !== null ? findMixerTrack(p, i.track) : p.mixer.tracks.find((t) => t.armed) ?? findVocalTrack(p);
    if (!track || track.id === MASTER_ID) throw new Error('Keine Spur zum Aufnehmen. Erst setup_vocals aufrufen oder track angeben.');
    const bar = ticksPerBar(p.timeSig);
    let punch: [number, number] | null = null;
    if (i.section !== null) {
      const parts = sectionBars(p.lyrics);
      const want = i.section.trim().toLowerCase();
      const s = parts.find((x) => x.name.toLowerCase() === want) ?? parts.find((x) => x.name.toLowerCase().includes(want));
      if (!s) throw new Error(parts.length ? `Teil "${i.section}" gibt es nicht. Vorhanden: ${parts.map((x) => `${x.name} (Takt ${x.from} bis ${x.to})`).join(', ')}` : 'Der Songtext hat keine Teile mit Taktangaben. bar und bars mit punch true angeben.');
      punch = [(s.from - 1) * bar, (s.to - 1) * bar];
    } else if (i.punch) {
      if (i.bar === null || !i.bars) throw new Error('Für punch bitte bar und bars angeben');
      if (i.bar < 1) throw new Error('bar beginnt bei 1');
      punch = [Math.round((i.bar - 1) * bar), Math.round((i.bar - 1 + i.bars) * bar)];
    }
    if (!track.armed) {
      // Arming is the recording target itself; one undo step like a click on the arm button.
      useStudio.getState().batch('arm', () => {
        for (const t of getProject().mixer.tracks) if (t.armed) useStudio.getState().updateMixerTrack(t.id, { armed: false });
        useStudio.getState().updateMixerTrack(track!.id, { armed: true });
      });
      track = getProject().mixer.tracks.find((t) => t.id === track!.id)!;
    }
    if (i.preroll !== null) setPreroll(i.preroll);
    else if (punch) setPreroll(1);
    const pos = useTransport.getState().position;
    const startTick = punch ? punchStartTick(punch)
      : i.bar !== null ? Math.max(0, Math.round((i.bar - 1) * bar))
        : useTransport.getState().mode === 'song' && Number.isFinite(pos) ? Math.floor(pos / bar) * bar : 0;
    const loop: [number, number] | null = i.loop && i.bars ? [startTick, startTick + i.bars * bar] : null;
    prepareRecording({ startTick, loop, countIn: count, punch });
    const input = useRecording.getState();
    return [
      punch
        ? `Bereit: Aufnahme auf ${mixerLabel(p, track.id)} nur ${barRange(punch[0], punch[1], bar)}${i.section ? ` (${i.section})` : ''}, Wiedergabe ab ${formatPos(startTick, p.timeSig)}, Vorzähler ${count} ${count === 1 ? 'Takt' : 'Takte'}. Ältere Takes im Bereich werden stumm.`
        : `Bereit: Aufnahme auf ${mixerLabel(p, track.id)} ab ${formatPos(startTick, p.timeSig)}, Vorzähler ${count} ${count === 1 ? 'Takt' : 'Takte'}${loop ? `, Loop ${i.bars} Takte (jeder Durchgang ein Take)` : ''}.`,
      input.inputEnabled ? 'Mikrofon ist offen.' : 'Mikrofon ist noch zu, es öffnet sich mit dem Knopf.',
      'Der Nutzer startet mit dem Knopf "Aufnahme starten" im Chat (oder Aufnahme in der Transportleiste). Nicht selbst play aufrufen; nach der Aufnahme analyze_vocal. Aufnahme-Clips verschiebst, kürzt, verschiebst auf andere Spuren, schaltest stumm oder löschst du mit arrange (edit, remove).',
    ].join('\n');
  },
});

// ---------- analyze_vocal ----------

const analyzeVocalTool = defineTool<{ clip: string | null }>({
  name: 'analyze_vocal',
  description: 'Wertet eine Gesangsaufnahme aus (lesend): Pegel und Peak, Clipping, grober Tonhöhenverlauf (Anteil der Töne in der Tonart, mittlere Abweichung in Cent, erkannte Tonart, Tonumfang) und empfiehlt einen Autotune-Stil. clip null: die zuletzt aufgenommene Aufnahme, sonst die neueste Audiospur.',
  mutating: false,
  schema: obj({ clip: nullable(str('Clip-ID, null: letzte Aufnahme')) }),
  describe: (i) => [`Gesang analysieren: ${i.clip ?? 'letzte Aufnahme'}`],
  run: async ({ clip }) => {
    const p = getProject();
    const audio = p.playlist.clips.filter((c): c is AudioClip => c.kind === 'audio');
    let c: AudioClip | undefined;
    if (clip !== null) {
      c = audio.find((x) => x.id === clip);
      if (!c) throw new Error(`Audio-Clip ${clip} gibt es nicht`);
    } else {
      const last = useRecording.getState().lastTake;
      c = last ? audio.find((x) => last.clipIds.includes(x.id) && !x.mute) ?? audio.find((x) => last.clipIds.includes(x.id)) : undefined;
      c ??= [...audio].reverse().find((x) => p.audioAssets[x.assetId]?.name.startsWith('Aufnahme')) ?? audio[audio.length - 1];
      if (!c) throw new Error('Noch keine Aufnahme im Projekt. Erst aufnehmen.');
    }
    const asset = p.audioAssets[c.assetId];
    await assetStore.ensure(getEngine().ctx, p.audioAssets);
    const buf = assetStore.get(c.assetId);
    if (!buf) throw new Error(`Audio von ${asset?.name ?? c.assetId} ist nicht geladen.`);
    const channels = Array.from({ length: buf.numberOfChannels }, (_, i) => buf.getChannelData(i));
    const a = analyzeVocal(channels, buf.sampleRate, p.key ?? null);
    const mt = p.mixer.tracks.find((t) => t.id === c!.mixerTrack);
    const tune = autotuneSlot(mt);
    const lines = [
      `${asset?.name ?? c.assetId} (Clip ${c.id}, ${formatPos(c.start, p.timeSig)}, ${round(a.seconds, 1)} s, auf ${mixerLabel(p, c.mixerTrack)}):`,
      `Pegel: Peak ${round(a.peakDb, 1)} dBFS, RMS ${round(a.rmsDb, 1)} dBFS, Clipping ${a.clippedSamples ? `${a.clippedSamples} Samples` : 'keins'}.`,
      `Gesang erkannt: ${a.voicedPct} % der Zeit${a.medianHz ? `, Mitte ${noteName(Math.round(69 + 12 * Math.log2(a.medianHz / 440)))}` : ''}${a.rangeMidi ? `, Umfang ${noteName(a.rangeMidi[0])} bis ${noteName(a.rangeMidi[1])}` : ''}.`,
      a.centsToSemitone !== null ? `Intonation: im Mittel ${a.centsToSemitone} Cent neben dem nächsten Halbton.` : 'Intonation: zu wenig Tonhöhe erkannt.',
      p.key
        ? (a.inKeyPct !== null ? `Tonart ${keyLabel(p.key)}: ${a.inKeyPct} % der Töne in der Tonart, im Mittel ${a.centsToScale} Cent neben dem nächsten Skalenton.` : `Tonart ${keyLabel(p.key)}.`)
        : 'Projekt hat keine Tonart.',
      ...(a.detectedKey ? [`Erkannte Tonart aus dem Gesang: ${keyText(a.detectedKey)}.`] : []),
      ...(a.topNotes.length ? [`Häufigste Töne: ${a.topNotes.map((n) => `${noteName(n.midi)} ${n.pct} %`).join(', ')}.`] : []),
      `Autotune auf der Spur: ${tune ? `${tune.enabled ? 'an' : 'aus'}, Retune ${tune.params.speed} ms (Stärke ${tuneToStrength(tune.params.speed ?? 0)})` : 'keiner'}.`,
      `Empfehlung: ${a.recommendation.style ? `Stil ${a.recommendation.style}, Stärke ${a.recommendation.strength}` : 'kein Autotune-Urteil möglich'}.`,
      ...a.recommendation.reasons.map((r) => `- ${r}`),
    ];
    return lines.join('\n');
  },
});

export const VOCAL_TOOLS = [setupVocals, setAutotuneTool, setProjectKey, prepareRecordingTool, analyzeVocalTool];
