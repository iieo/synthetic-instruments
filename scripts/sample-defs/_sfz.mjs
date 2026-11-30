// Minimal SFZ reader for picking zones: headers <control> <global> <master> <group> <region>,
// #include and #define, comments, default_path, note_offset/octave_offset, note names, quoted
// values and spaces in sample paths. Synthesis opcodes are kept as raw strings and not interpreted.
import { posix } from 'node:path';

const NOTE = /^([a-g])(#|b)?(-?\d+)$/i;
const PC = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 };
const KEYS = ['lokey', 'hikey', 'key', 'pitch_keycenter'];
const NUMS = ['lovel', 'hivel', 'seq_position', 'seq_length', 'lorand', 'hirand', 'volume', 'amplitude', 'tune', 'transpose'];

/** SFZ key value: MIDI number or note name with C4 = 60. 'sample' or garbage gives null. */
export function sfzKey(v) {
  if (v == null || v === '') return null;
  if (/^-?\d+$/.test(v)) return Number(v);
  const m = NOTE.exec(v);
  if (!m) return null;
  return PC[m[1].toLowerCase()] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) + (Number(m[3]) + 1) * 12;
}

const unquote = (v) => v.trim().replace(/^"(.*)"$/, '$1');

/**
 * Parses `file` (a path relative to the library root; `read(path)` returns its text) and returns
 * { control, regions }. Each region has the merged opcodes of global, master, group and region as
 * strings, plus normalized fields: sample (path from the library root), lokey, hikey, keycenter,
 * lovel, hivel, seq, lorand, hirand, trigger, gain (linear, from volume and amplitude), ccOk
 * (locc/hicc hold for the set_cc defaults) and swOk (sw_last matches sw_default).
 */
export function parseSfz(file, read) {
  const base = posix.dirname(file);
  const defines = new Map();
  const lines = [];
  // `$MIC_$ART_hit` must resolve $MIC and $ART: match only defined names, the longest first.
  let macro = null;
  const expand = (line) => {
    if (!defines.size) return line;
    macro ??= new RegExp([...defines.keys()].sort((a, b) => b.length - a.length).map((k) => k.replace(/\$/g, '\\$')).join('|'), 'g');
    return line.replace(macro, (m) => defines.get(m));
  };
  const load = (path, depth) => {
    if (depth > 16) throw new Error(`${file}: #include zu tief verschachtelt`);
    let text = read(path).replace(/^﻿/, '').replace(/\/\*[\s\S]*?\*\//g, ' ');
    for (let line of text.split(/\r?\n/)) {
      line = line.replace(/(^|\s)\/\/.*$/, '$1');
      const def = /^\s*#define\s+(\$[A-Za-z0-9_]+)\s+(.*?)\s*$/.exec(line);
      if (def) { defines.set(def[1], expand(def[2])); macro = null; continue; }
      line = expand(line);
      const inc = /^\s*#include\s+"([^"]+)"/.exec(line);
      if (inc) { load(posix.normalize(posix.join(base, inc[1].replace(/\\/g, '/'))), depth + 1); continue; }
      lines.push(line);
    }
  };
  load(file, 0);

  const control = {};
  let global = {}, master = {}, group = {}, current = null, header = null;
  const regions = [];
  const OP = /([A-Za-z0-9_]+)=/g;
  for (const line of lines) {
    // Split at headers; between headers, an opcode's value runs up to the next `name=`.
    for (const part of line.split(/(<[A-Za-z_]+>)/)) {
      const h = /^<([A-Za-z_]+)>$/.exec(part);
      if (h) {
        header = h[1].toLowerCase();
        if (header === 'control') current = control;
        else if (header === 'global') { global = {}; master = {}; group = {}; current = global; }
        else if (header === 'master') { master = {}; group = {}; current = master; }
        else if (header === 'group') { group = {}; current = group; }
        else if (header === 'region') { current = {}; regions.push({ inherit: { ...global, ...master, ...group }, own: current }); }
        else current = null;
        continue;
      }
      if (!current) continue;
      const hits = [...part.matchAll(OP)];
      hits.forEach((m, i) => {
        const end = i + 1 < hits.length ? hits[i + 1].index : part.length;
        current[m[1]] = unquote(part.slice(m.index + m[0].length, end));
      });
    }
  }

  const shift = Number(control.note_offset || 0) + 12 * Number(control.octave_offset || 0);
  const cc = (n) => Number(control[`set_cc${n}`] ?? 0);
  const prefix = (control.default_path || '').replace(/\\/g, '/');
  return {
    control,
    regions: regions.map(({ inherit, own }) => {
      const o = { ...inherit, ...own };
      if (o.sample == null) return null;
      const r = { opcodes: o };
      for (const k of KEYS) { const v = sfzKey(o[k]); r[k] = v == null ? null : v + shift; }
      for (const k of NUMS) {
        const n = o[k] == null || o[k] === '' ? NaN : Number(o[k]);
        r[k] = Number.isFinite(n) ? n : null;
      }
      const sample = o.sample.replace(/\\/g, '/');
      r.sample = sample.startsWith('*') ? sample : posix.normalize(posix.join(base, prefix, sample));
      r.lokey = r.key ?? r.lokey ?? 0;
      r.hikey = r.key ?? r.hikey ?? 127;
      r.keycenter = r.pitch_keycenter ?? r.key ?? (r.lokey === r.hikey ? r.lokey : null);
      r.lovel = r.lovel ?? 1;
      r.hivel = r.hivel ?? 127;
      r.seq = r.seq_position ?? 1;
      r.trigger = o.trigger || 'attack';
      r.gain = 10 ** ((r.volume ?? 0) / 20) * ((r.amplitude ?? 100) / 100);
      r.ccOk = Object.entries(o).every(([k, v]) => {
        const m = /^(lo|hi)cc(\d+)$/.exec(k);
        if (!m) return true;
        return m[1] === 'lo' ? cc(m[2]) >= Number(v) : cc(m[2]) <= Number(v);
      });
      const swDefault = sfzKey(o.sw_default ?? control.sw_default);
      r.swOk = o.sw_last == null || sfzKey(o.sw_last) === swDefault;
      return r;
    }).filter(Boolean),
  };
}
