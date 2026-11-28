import { getFx } from '@/lib/audio/fx/registry';
import type { ParamPath, Project } from '@/lib/model/types';

export interface ParamInfo {
  path: ParamPath;
  /** Plain name for the clip, e.g. "Master · Lautstärke". */
  label: string;
  min: number;
  max: number;
  /** Current value in the project. */
  value: number;
}

export interface TargetGroup {
  title: string;
  items: ParamInfo[];
}

const VOLUME = { min: 0, max: 1.25 };
const PAN = { min: -1, max: 1 };

/** Range, label and current value of an automation target. Unknown targets fall back to 0..1. */
export function paramInfo(project: Project, path: ParamPath): ParamInfo {
  const parts = path.split('/');
  const fallback: ParamInfo = { path, label: path, min: 0, max: 1, value: 0.5 };
  if (parts[0] === 'channel') {
    const ch = project.channels.find((c) => c.id === parts[1]);
    if (!ch) return fallback;
    if (parts[2] === 'volume') return { path, label: `${ch.name} · Lautstärke`, ...VOLUME, value: ch.volume };
    if (parts[2] === 'pan') return { path, label: `${ch.name} · Panorama`, ...PAN, value: ch.pan };
    return fallback;
  }
  if (parts[0] === 'mixer') {
    const tr = project.mixer.tracks.find((t) => t.id === parts[1]);
    if (!tr) return fallback;
    if (parts[2] === 'volume') return { path, label: `${tr.name} · Lautstärke`, ...VOLUME, value: tr.volume };
    if (parts[2] === 'pan') return { path, label: `${tr.name} · Panorama`, ...PAN, value: tr.pan };
    if (parts[2] === 'fx') {
      const slot = tr.fx.find((s) => s.id === parts[3]);
      const def = slot && getFx(slot.type);
      const spec = def?.params.find((p) => p.id === parts[4]);
      if (!slot || !def || !spec) return fallback;
      return { path, label: `${tr.name} · ${def.name} ${spec.name}`, min: spec.min, max: spec.max, value: slot.params[spec.id] ?? spec.default };
    }
    return fallback;
  }
  if (path === 'project/bpm') return { path, label: 'Tempo', min: 20, max: 300, value: project.bpm };
  return fallback;
}

/** Everything that can be automated, grouped for the target menu. */
export function listTargets(project: Project): TargetGroup[] {
  const groups: TargetGroup[] = [];
  for (const tr of project.mixer.tracks) {
    const items = [paramInfo(project, `mixer/${tr.id}/volume`), paramInfo(project, `mixer/${tr.id}/pan`)];
    for (const slot of tr.fx) {
      const def = getFx(slot.type);
      if (def) for (const p of def.params) items.push(paramInfo(project, `mixer/${tr.id}/fx/${slot.id}/${p.id}`));
    }
    groups.push({ title: `Mixer: ${tr.name}`, items });
  }
  for (const ch of project.channels) {
    groups.push({ title: `Channel: ${ch.name}`, items: [paramInfo(project, `channel/${ch.id}/volume`), paramInfo(project, `channel/${ch.id}/pan`)] });
  }
  return groups;
}
