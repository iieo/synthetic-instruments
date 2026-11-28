import { useMixerUi } from '../../../components/mixer/state';
import { getProject } from '../../store';
import { useSession } from '../../store/session';
import { findChannel, findMixerTrack, findPattern, mixerLabel } from '../notation';
import { arr, nullable, obj, str } from '../schema';
import { defineTool } from './types';

type SelectIn = { pattern: string | null; channel: string | null; note_ids: string[] | null; clip_ids: string[] | null; mixer_track: string | null };

// Changes only the editor selection (session), never the project: no approval and no undo step.
const select = defineTool<SelectIn>({
  name: 'select',
  description: 'Wählt in der Oberfläche aus, um dem Nutzer zu zeigen, was du meinst: pattern macht ein Pattern aktuell, channel wählt einen Channel (Piano Roll), note_ids markiert Noten dieses Channels im aktuellen bzw. angegebenen Pattern ([] hebt die Markierung auf), clip_ids markiert Playlist-Clips, mixer_track wählt eine Mixer-Spur. Felder mit null bleiben, wie sie sind. Ändert das Projekt nicht.',
  mutating: false,
  schema: obj({
    pattern: nullable(str('Pattern-ID oder Name')),
    channel: nullable(str('Channel-ID oder Name')),
    note_ids: nullable(arr(str(), 'Noten-IDs des Channels im Pattern')),
    clip_ids: nullable(arr(str(), 'Playlist-Clip-IDs')),
    mixer_track: nullable(str('master oder Insert-Nummer')),
  }),
  describe: (i) => [[
    i.pattern && `Pattern ${i.pattern}`, i.channel && `Channel ${i.channel}`, i.note_ids && `${i.note_ids.length} Noten`,
    i.clip_ids && `${i.clip_ids.length} Clips`, i.mixer_track && `Mixer-Spur ${i.mixer_track}`,
  ].filter(Boolean).join(', ') || 'Auswahl'],
  run: (i) => {
    const p = getProject();
    const s = useSession.getState();
    // Resolve and check everything first, so a bad reference selects nothing.
    const pat = i.pattern !== null ? findPattern(p, i.pattern) : null;
    const ch = i.channel !== null ? findChannel(p, i.channel) : null;
    const track = i.mixer_track !== null ? findMixerTrack(p, i.mixer_track) : null;
    let notes: string[] | null = null;
    if (i.note_ids !== null) {
      const targetPat = pat ?? findPattern(p, null);
      const chId = ch?.id ?? s.selectedChannelId;
      const target = p.channels.find((c) => c.id === chId);
      if (!target && i.note_ids.length) throw new Error('note_ids braucht einen Channel (channel angeben)');
      const have = new Set(target ? (targetPat.data[target.id]?.notes ?? []).map((n) => n.id) : []);
      const missing = i.note_ids.filter((id) => !have.has(id));
      if (missing.length) throw new Error(`Diese Noten gibt es bei ${target?.name} in "${targetPat.name}" nicht: ${missing.slice(0, 10).join(', ')}`);
      notes = [...new Set(i.note_ids)];
    }
    let clips: string[] | null = null;
    if (i.clip_ids !== null) {
      const have = new Set(p.playlist.clips.map((c) => c.id));
      const missing = i.clip_ids.filter((id) => !have.has(id));
      if (missing.length) throw new Error(`Diese Clips gibt es nicht: ${missing.slice(0, 10).join(', ')}`);
      clips = [...new Set(i.clip_ids)];
    }

    const out: string[] = [];
    if (pat) { s.setCurrentPattern(pat.id); out.push(`Pattern "${pat.name}" ist aktuell`); }
    if (ch) { s.selectChannel(ch.id); out.push(`Channel "${ch.name}" ausgewählt`); }
    if (notes) { useSession.getState().setNoteSelection(notes); out.push(notes.length ? `${notes.length} Noten markiert` : 'Notenauswahl aufgehoben'); }
    if (clips) { useSession.getState().setClipSelection(clips); out.push(clips.length ? `${clips.length} Clips markiert` : 'Clipauswahl aufgehoben'); }
    if (track) { useMixerUi.getState().select(track.id); out.push(`Mixer-Spur ${mixerLabel(p, track.id)} ausgewählt`); }
    return out.length ? `${out.join(', ')}.` : 'Nichts ausgewählt (alle Felder null).';
  },
});

export const SELECT_TOOLS = [select];
