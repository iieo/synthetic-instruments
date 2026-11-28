// Copies the instrument engine into public/engine/ and writes manifest.json.
// The browser loads these files unbundled: the render worker imports instruments/<id>.mjs directly.
import { cpSync, rmSync, mkdirSync, readdirSync, readFileSync, writeFileSync, statSync, existsSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createHash } from 'node:crypto';

const STUDIO = resolve(fileURLToPath(new URL('..', import.meta.url)));
const ROOT = resolve(STUDIO, '..');
const OUT = join(STUDIO, 'public', 'engine');
const SRC = {
  instruments: join(ROOT, 'instruments'),
  lib: join(ROOT, 'lib'),
  catalog: join(ROOT, 'ui', 'catalog.mjs'),
  docs: join(ROOT, 'docs'),
  samples: join(ROOT, 'samples'),
  worker: join(STUDIO, 'engine', 'render-worker.js'),
};

const { CATALOG, PAD_LABELS, OPTIONS, CATEGORY_ORDER, originOf } = await import(pathToFileURL(SRC.catalog).href);

rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });
cpSync(SRC.instruments, join(OUT, 'instruments'), { recursive: true });
cpSync(SRC.lib, join(OUT, 'lib'), { recursive: true });
// Recorded instruments fetch their WAVs from ../../samples relative to instruments/sampled/core.mjs.
if (existsSync(SRC.samples)) cpSync(SRC.samples, join(OUT, 'samples'), { recursive: true });
mkdirSync(join(OUT, 'ui'), { recursive: true });
cpSync(SRC.catalog, join(OUT, 'ui', 'catalog.mjs'));
// catalog.mjs imports these, so the copy stays loadable.
cpSync(join(ROOT, 'ui', 'licenses.mjs'), join(OUT, 'ui', 'licenses.mjs'));
cpSync(join(ROOT, 'ui', 'libraries'), join(OUT, 'ui', 'libraries'), { recursive: true });
// Attribution for the recorded instruments; samples/attributions.json came along with samples/.
if (existsSync(join(ROOT, 'THIRD_PARTY_NOTICES.md'))) cpSync(join(ROOT, 'THIRD_PARTY_NOTICES.md'), join(OUT, 'THIRD_PARTY_NOTICES.md'));
cpSync(SRC.worker, join(OUT, 'render-worker.js'));

// Same detection as ui/worker.mjs: the parameter list tells whether render() uses pitch, length, tempo.
function paramText(fn) {
  const src = Function.prototype.toString.call(fn);
  const open = src.indexOf('(');
  if (open < 0) return src.slice(0, 400);
  let depth = 0;
  for (let i = open; i < src.length; i++) {
    if (src[i] === '(') depth++;
    else if (src[i] === ')' && --depth === 0) return src.slice(open, i + 1);
  }
  return src.slice(open, open + 400);
}

const IMPORT_RE = /(?:\bfrom\s*|\bimport\s*\(?\s*)['"](\.{1,2}\/[^'"]+)['"]/g;

// Content hash over the instrument file, everything it imports and its catalog data, so cached
// renders and reference levels survive restarts until the sound or its options actually change.
function versionOf(entry, extra) {
  const seen = new Set();
  const h = createHash('sha1');
  const visit = (file) => {
    if (seen.has(file)) return;
    seen.add(file);
    let src;
    try { src = readFileSync(file, 'utf8'); } catch { h.update(`${file}:missing`); return; }
    h.update(file.slice(ROOT.length)).update(src);
    for (const m of src.matchAll(IMPORT_RE)) visit(resolve(dirname(file), m[1]));
  };
  visit(entry);
  h.update(extra);
  return h.digest('hex').slice(0, 12);
}

function firstParagraph(md) {
  const para = [];
  let inCode = false;
  for (const raw of md.split('\n')) {
    const line = raw.trim();
    if (line.startsWith('```')) { inCode = !inCode; if (para.length) break; continue; }
    if (inCode) continue;
    if (!line) { if (para.length) break; continue; }
    if (/^(#|\||[-*+] |\d+\. |>)/.test(line)) { if (para.length) break; continue; }
    para.push(line);
  }
  return para.join(' ');
}

const label = (cat, v) => (cat.labels && cat.labels[v]) || PAD_LABELS[v] || v;

// Port of describe() in ui/server.mjs.
function describe(id, mod) {
  const cat = CATALOG[id] || {};
  const meta = JSON.parse(JSON.stringify(mod.meta ?? {}));
  const params = paramText(mod.render);
  const pitched = /\bmidi\b/.test(params);
  const voices = Array.isArray(meta.voices) ? meta.voices.map(String) : null;
  const presets = Array.isArray(meta.presets) ? meta.presets.map(String) : null;
  let pads = null, padParam = null;
  if (voices && voices.length) { pads = voices; padParam = 'voice'; }
  else if (presets && presets.length && !pitched) { pads = presets; padParam = 'preset'; }
  if (!pads && !pitched) throw new Error('weder Tonhöhe noch Stimmen erkennbar');

  const options = [];
  if (pitched && presets && presets.length) {
    options.push({ key: 'preset', label: 'Preset', values: presets.map((p) => ({ id: p, label: label(cat, p), value: p })) });
  }
  if (OPTIONS[id]) {
    for (const o of OPTIONS[id](meta)) {
      const { pads: scope, ...rest } = o;
      options.push(scope && pads ? { ...rest, pads: scope.filter((p) => pads.includes(p)) } : rest);
    }
  } else {
    for (const [k, v] of Object.entries(meta)) {
      if (['range', 'ranges', 'voices', 'presets'].includes(k) || !Array.isArray(v) || !v.length) continue;
      if (!v.every((x) => typeof x === 'string')) continue;
      options.push({ key: k, label: k, values: v.map((x) => ({ id: x, label: x, value: k.endsWith('s') ? [x] : x })) });
    }
  }

  let range = null;
  if (pitched && !pads) {
    const r = Array.isArray(meta.range) && meta.range.length === 2 ? meta.range : cat.range || [36, 84];
    range = [Math.round(Number(r[0])), Math.round(Number(r[1]))];
    if (!range.every(Number.isFinite) || range[0] > range[1]) range = [36, 84];
  }
  let ranges = null;
  if (range && presets && meta.ranges && typeof meta.ranges === 'object' && !Array.isArray(meta.ranges)) {
    for (const p of presets) {
      const r = meta.ranges[p];
      if (!Array.isArray(r) || r.length !== 2) continue;
      const lo = Math.max(range[0], Math.round(Number(r[0]))), hi = Math.min(range[1], Math.round(Number(r[1])));
      if (Number.isFinite(lo) && Number.isFinite(hi) && lo <= hi) (ranges ||= {})[p] = [lo, hi];
    }
  }
  return {
    available: true,
    name: cat.title || meta.name || id,
    category: cat.category || (pads ? 'Schlagwerk' : 'Sonstiges'),
    kind: pads ? (padParam === 'voice' ? 'percussion' : 'preset') : (presets ? 'preset' : 'melodic'),
    pitched,
    usesDuration: /\bduration\b/.test(params) && !cat.ring,
    usesBpm: /\bbpm\b/.test(params),
    maxSeconds: Number(cat.maxSeconds) || null,
    range,
    ranges,
    pads: pads && pads.map((p) => ({ id: p, label: label(cat, p) })),
    padParam,
    options,
  };
}

function findDoc(id) {
  for (const c of [`${id}.md`, ...((CATALOG[id] && CATALOG[id].docs) || [])]) {
    if (existsSync(join(SRC.docs, c))) return c;
  }
  return null;
}

const ids = readdirSync(SRC.instruments).filter((f) => f.endsWith('.mjs')).map((f) => f.slice(0, -4)).sort();
const instruments = [];
for (const id of ids) {
  const file = join(SRC.instruments, `${id}.mjs`);
  const cat = CATALOG[id] || {};
  let info;
  try {
    const mod = await import(pathToFileURL(file).href);
    if (typeof mod.render !== 'function') throw new Error('kein render() exportiert');
    info = describe(id, mod);
  } catch (e) {
    info = { available: false, error: String(e && e.message ? e.message : e), name: cat.title || id, category: cat.category || 'Sonstiges' };
  }
  const doc = findDoc(id);
  let description = cat.desc || '';
  if (!description && doc) description = firstParagraph(readFileSync(join(SRC.docs, doc), 'utf8'));
  // The resolved description covers the catalog entry, OPTIONS[id] (including the constants its
  // function reads) and the pad labels this instrument uses.
  const { tags, ...origin } = originOf(id);
  const version = versionOf(file, JSON.stringify({ cat, info, origin }));
  instruments.push({ id, version, ...info, description, doc, origin, tags });
}

instruments.sort((a, b) => {
  const ca = CATEGORY_ORDER.indexOf(a.category), cb = CATEGORY_ORDER.indexOf(b.category);
  return (ca < 0 ? 99 : ca) - (cb < 0 ? 99 : cb) || a.name.localeCompare(b.name, 'de');
});

const engineVersion = createHash('sha1').update(instruments.map((i) => `${i.id}@${i.version}`).join('|')).digest('hex').slice(0, 12);
const manifest = { sampleRate: 48000, engineVersion, categories: CATEGORY_ORDER, instruments };
writeFileSync(join(OUT, 'manifest.json'), JSON.stringify(manifest));

const bad = instruments.filter((i) => !i.available);
const kb = Math.round(statSync(join(OUT, 'manifest.json')).size / 1024);
const recorded = instruments.filter((i) => i.origin.kind === 'open-source').length;
console.log(`engine: ${instruments.length} Instrumente (${recorded} aufgenommen, ${bad.length} nicht verfügbar), manifest ${kb} KB`);
for (const b of bad) console.log(`  ${b.id}: ${b.error}`);
