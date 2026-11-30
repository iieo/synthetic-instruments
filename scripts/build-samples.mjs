// Builds samples/<id>/*.wav and instruments/sampled/maps/<id>.mjs from the free libraries in
// ui/libraries (merged into LIBRARIES in ui/catalog.mjs) with the definitions in scripts/sample-defs.
// Downloads only the files it needs (partial git clone with sparse checkout, or a download checked by
// SHA-256), checks each library's license first and stops for any library whose license is not on the
// allow list in ui/licenses.mjs. Also writes samples/SOURCES.md, samples/attributions.json, README and
// LICENSE per instrument, and THIRD_PARTY_NOTICES.md.
//
//   node scripts/build-samples.mjs [id ...]      (needs git, curl and ffmpeg; SAMPLES_CACHE sets the cache dir)
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { closeSync, existsSync, mkdirSync, openSync, readFileSync, readSync, readdirSync, renameSync, rmSync, statSync, writeFileSync, writeSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CATALOG, LIBRARIES } from '../ui/catalog.mjs';
import { CHANGES, LICENSES, creditLine } from '../ui/licenses.mjs';
import INSTRUMENTS from './sample-defs/index.mjs';
import { midiName } from './sample-defs/_util.mjs';
import { parseSfz, sfzKey } from './sample-defs/_sfz.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'samples');
const MAPS = join(ROOT, 'instruments', 'sampled', 'maps');
const CACHE = process.env.SAMPLES_CACHE || join(tmpdir(), 'si-sample-sources');
const SR = 44100;

// ---------- definitions ----------
function checkDefs() {
  const seen = new Set();
  for (const d of INSTRUMENTS) {
    if (!d.id || !/^[a-z0-9][a-z0-9-]*$/.test(d.id)) throw new Error(`scripts/sample-defs: ungültige id ${JSON.stringify(d.id)}`);
    const where = `scripts/sample-defs, ${d.id}`;
    if (seen.has(d.id)) throw new Error(`${where}: id ist doppelt vergeben`);
    seen.add(d.id);
    if (!LIBRARIES[d.lib]) throw new Error(`${where}: Bibliothek ${d.lib} fehlt in ui/libraries`);
    if (CATALOG[d.id]?.library !== d.lib) throw new Error(`${where}: Katalogeintrag in ui/libraries fehlt oder nennt eine andere Bibliothek als ${d.lib}`);
    if (!['decay', 'sustain', 'drums'].includes(d.mode)) throw new Error(`${where}: mode muss decay, sustain oder drums sein`);
    if (d.mode === 'drums') {
      if (!d.pads && !d.sfz?.pads) throw new Error(`${where}: pads oder sfz.pads fehlt`);
    } else {
      if (!d.pick && !d.sfz?.file) throw new Error(`${where}: pick oder sfz.file fehlt`);
      for (const k of ['step', 'layers', 'range', 'maxLen']) if (d[k] == null) throw new Error(`${where}: ${k} fehlt`);
    }
  }
}

// ---------- licenses ----------
// Typical passage of each allowed license, checked on the license file with whitespace collapsed.
const LICENSE_TEXT = {
  'CC0-1.0': (t) => /CC0 1\.0 Universal/.test(t) && /Statement of Purpose/.test(t),
  Unlicense: (t) => /This is free and unencumbered (?:software|content) released into the public domain/.test(t),
  MIT: (t) => /Permission is hereby granted, free of charge/.test(t),
  'CC-BY-3.0': (t) => /Attribution 3\.0 Unported/.test(t) || /creativecommons\.org\/licenses\/by\/3\.0/.test(t),
  'CC-BY-4.0': (t) => /Attribution 4\.0 International/.test(t) || /creativecommons\.org\/licenses\/by\/4\.0/.test(t),
};
// Never allowed, whatever a library entry claims.
const DENY_SPDX = /(^|-)(NC|ND|SA)(-|$)|GPL|Sampling/i;
const DENY_TEXT = /NonCommercial|NoDerivatives|NoDerivs|ShareAlike|creativecommons\.org\/licenses\/by-(?:nc|nd|sa)|\bCC[- ]BY[- ](?:NC|ND|SA)\b|Sampling Plus/i;

// Unauthenticated API calls are limited to 60 per hour: GITHUB_TOKEN or a logged-in gh CLI avoid that.
function githubLicense(repo) {
  const url = `https://api.github.com/repos/${repo}/license`;
  try {
    const auth = process.env.GITHUB_TOKEN ? ['-H', `Authorization: Bearer ${process.env.GITHUB_TOKEN}`] : [];
    const r = spawnSync('curl', ['-sfL', '--max-time', '20', ...auth, url], { encoding: 'utf8' });
    if (r.status === 0) return JSON.parse(r.stdout).license?.spdx_id ?? null;
    const g = spawnSync('gh', ['api', `repos/${repo}/license`, '--jq', '.license.spdx_id'], { encoding: 'utf8', timeout: 20000 });
    if (g.status === 0 && g.stdout.trim()) return g.stdout.trim();
  } catch { /* offline: the license file decides */ }
  return null;
}

function checkLicense(libId, lib, text, detected) {
  const want = lib.license;
  const fail = (why) => { throw new Error(`${libId}: ${why}`); };
  if (!want || DENY_SPDX.test(want) || !LICENSES[want] || !LICENSE_TEXT[want]) fail(`Lizenz ${want} ist nicht erlaubt (erlaubt: ${Object.keys(LICENSES).join(', ')})`);
  if (detected && detected !== 'NOASSERTION') {
    if (DENY_SPDX.test(detected)) fail(`GitHub erkennt ${detected}, das ist nie erlaubt`);
    if (detected !== want) fail(`GitHub erkennt ${detected}, eingetragen ist ${want}`);
  }
  const flat = text.replace(/\s+/g, ' ');
  const deny = DENY_TEXT.exec(flat);
  if (deny) fail(`die Lizenzdatei enthält „${deny[0]}“, solche Lizenzen sind nie erlaubt`);
  const ev = lib.licenseEvidence && (lib.licenseEvidence instanceof RegExp ? lib.licenseEvidence : new RegExp(lib.licenseEvidence, 'i'));
  const byText = LICENSE_TEXT[want](flat);
  const byEvidence = !!ev && (ev.test(flat) || ev.test(text));
  if (!byText && !byEvidence) fail(`der Text der Lizenzdatei passt nicht zu ${want}${ev ? ` und trifft licenseEvidence nicht` : ''}`);
  return `${want} (GitHub-Erkennung: ${detected ?? 'keine'}, Lizenzdatei: ${byText ? 'Lizenztext erkannt' : 'licenseEvidence trifft'})`;
}

// ---------- sources ----------
// A source gives { kind, dir, files, label, where, commit | sha256, licensePath, licenseText, verified,
// fetch(paths), readText(path) }. fetch() puts audio files on disk for ffmpeg; readText() reads text
// files (license, SFZ) without depending on the working tree.
const git = (cwd, args, input) => execFileSync('git', args, { cwd, input, stdio: [input ? 'pipe' : 'ignore', 'pipe', 'pipe'], maxBuffer: 1 << 28 }).toString();
const escapePattern = (p) => '/' + p.replace(/[\\*?[\]!]/g, (c) => `\\${c}`);

// Several runs may share one SAMPLES_CACHE. Everything that changes a cache entry (clone, sparse
// checkout, download, unpack) runs under a lock file next to it; a lock whose process is gone is stale.
const sleep = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
const alive = (pid) => { try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; } };
function withLock(target, fn) {
  const lock = `${target}.lock`;
  mkdirSync(dirname(lock), { recursive: true });
  const t0 = Date.now();
  let told = false;
  for (;;) {
    try {
      const fd = openSync(lock, 'wx');
      writeSync(fd, String(process.pid));
      closeSync(fd);
      break;
    } catch (e) {
      if (e.code !== 'EEXIST') throw e;
      let owner = 0;
      try { owner = Number(readFileSync(lock, 'utf8')); } catch { continue; }
      // An empty lock file is being written right now, unless it is old.
      const stale = owner ? !alive(owner) : (() => { try { return Date.now() - statSync(lock).mtimeMs > 60000; } catch { return false; } })();
      if (stale) { rmSync(lock, { force: true }); continue; }
      if (!told && Date.now() - t0 > 3000) { console.log(`  warte auf ${basename(lock)} (Prozess ${owner || '?'})`); told = true; }
      sleep(250);
    }
  }
  try { return fn(); } finally { rmSync(lock, { force: true }); }
}

const repos = new Map();
function cloneRepo(name) {
  if (repos.has(name)) return repos.get(name);
  const dir = join(CACHE, name.replace('/', '__'));
  withLock(dir, () => {
    if (!existsSync(join(dir, '.git'))) {
      rmSync(dir, { recursive: true, force: true });
      execFileSync('git', ['clone', '-q', '--filter=blob:none', '--no-checkout', '--depth', '1', `https://github.com/${name}.git`, dir], { stdio: 'inherit' });
    }
    // Some repositories mark every file as text with eol=crlf, which would corrupt the audio on checkout.
    mkdirSync(join(dir, '.git', 'info'), { recursive: true });
    writeFileSync(join(dir, '.git', 'info', 'attributes'), '* -text\n');
  });
  const files = git(dir, ['ls-tree', '-r', '--name-only', 'HEAD']).split('\n').filter(Boolean);
  const known = new Set(files);
  const commit = git(dir, ['rev-parse', 'HEAD']).trim();
  const have = new Set();
  // Sparse checkout patterns only ever grow, so files another run checked out stay on disk.
  const fetch = (paths) => {
    const add = [...new Set(paths)].filter((p) => !have.has(p));
    for (const p of add) if (!known.has(p)) throw new Error(`${p} fehlt im Repository ${name}`);
    if (!add.length) return;
    withLock(dir, () => {
      const listFile = join(dir, '.git', 'info', 'sparse-checkout');
      const patterns = new Set(existsSync(listFile) ? readFileSync(listFile, 'utf8').split('\n').filter(Boolean) : []);
      const n = patterns.size;
      for (const p of add) patterns.add(escapePattern(p));
      if (patterns.size !== n || !existsSync(listFile)) git(dir, ['sparse-checkout', 'set', '--no-cone', '--stdin'], [...patterns].join('\n') + '\n');
      const missing = add.filter((p) => !existsSync(join(dir, p)));
      if (missing.length) git(dir, ['checkout', '-q', 'HEAD', '--pathspec-from-file=-'], missing.join('\n') + '\n');
    });
    for (const p of add) have.add(p);
  };
  const texts = new Map();
  let sfzReady = false;
  const readText = (p) => {
    if (!known.has(p)) throw new Error(`${p} fehlt im Repository ${name}`);
    if (texts.has(p)) return texts.get(p);
    // SFZ files include each other (Unruly Drums has 433): fetch all their blobs in one go instead of one by one.
    if (!sfzReady && /\.sfz/i.test(p)) { sfzReady = true; fetch(files.filter((f) => /\.sfzh?$/i.test(f))); }
    const t = git(dir, ['show', `HEAD:${p}`]);
    texts.set(p, t);
    return t;
  };
  const repo = { dir, files, commit, fetch, readText };
  repos.set(name, repo);
  return repo;
}

// License text from a GitHub repository. GitHub's detection describes the repository root, so it
// only counts when the license file sits there (not for e.g. etc/samples/README.md in a MIT repo).
function repoLicense(libId, lib, name) {
  const repo = cloneRepo(name);
  const licenseFile = lib.licenseFile || 'LICENSE';
  const licenseText = repo.readText(licenseFile);
  const detected = licenseFile.includes('/') ? null : githubLicense(name);
  return { repo, licensePath: join(repo.dir, licenseFile), licenseText, verified: checkLicense(libId, lib, licenseText, detected) };
}

function openRepo(libId, lib) {
  const { repo, licensePath, licenseText, verified } = repoLicense(libId, lib, lib.repo);
  return { kind: 'github', dir: repo.dir, files: repo.files, commit: repo.commit, label: `${lib.repo}@${repo.commit.slice(0, 10)}`,
    where: `https://github.com/${lib.repo}`, licensePath, licenseText, verified, fetch: repo.fetch, readText: repo.readText };
}

function sha256Of(file) {
  const h = createHash('sha256'), buf = Buffer.alloc(1 << 20), fd = openSync(file, 'r');
  try { for (let n; (n = readSync(fd, buf, 0, buf.length, null)) > 0;) h.update(buf.subarray(0, n)); } finally { closeSync(fd); }
  return h.digest('hex');
}

function download(url, file) {
  mkdirSync(dirname(file), { recursive: true });
  const r = spawnSync('curl', ['-sfL', '--retry', '2', '--max-time', '3600', '-o', `${file}.part`, url], { encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`Download fehlgeschlagen: ${url} (curl ${r.status}${r.stderr ? `: ${r.stderr.trim()}` : ''})`);
  renameSync(`${file}.part`, file);
}

// A file downloaded by URL (a SoundFont, a zip, a GitHub release asset), pinned by SHA-256. `urls`
// instead of `url` downloads parts (e.g. Audio.zip.001, .002) and joins them; the SHA-256 is that of the
// joined file. The license comes from licenseUrl, or with `repo: 'owner/name'` from licenseFile in that
// repository. `unpack: 'zip' | 'tar'` extracts the download; `files` lists what is there.
function openUrl(libId, lib) {
  const s = lib.source;
  const urls = s.urls ?? (s.url ? [s.url] : []);
  if (!urls.length || !/^[0-9a-f]{64}$/i.test(s.sha256 || '') || !(s.licenseUrl || s.repo)) throw new Error(`${libId}: source braucht url oder urls, sha256 (64 Hex-Zeichen) und licenseUrl oder repo`);
  const sha = s.sha256.toLowerCase();
  const dir = join(CACHE, `url__${libId}`);
  const name = decodeURIComponent(basename(new URL(urls[0]).pathname)).replace(/\.\d{3}$/, '') || 'download';
  const file = join(dir, 'download', name);
  const stampOf = (f) => `${f}.sha256`;
  // Hashing a large download takes seconds: a stamp with size and mtime marks it as already checked.
  const checked = (f) => { try { const st = statSync(f); return readFileSync(stampOf(f), 'utf8') === `${sha} ${st.size} ${st.mtimeMs}`; } catch { return false; } };
  const stamp = (f) => { const st = statSync(f); writeFileSync(stampOf(f), `${sha} ${st.size} ${st.mtimeMs}`); };
  // License first, so nothing is downloaded for a library that fails the check.
  let licensePath, licenseText, verified, licenseRepo = null;
  if (s.repo) {
    const r = repoLicense(libId, lib, s.repo);
    ({ licensePath, licenseText, verified } = r);
    licenseRepo = `https://github.com/${s.repo} (Commit ${r.repo.commit})`;
  } else {
    licensePath = join(dir, 'LICENSE');
    withLock(dir, () => download(s.licenseUrl, licensePath));
    licenseText = readFileSync(licensePath, 'utf8');
    if (s.licenseSha256 && sha256Of(licensePath) !== s.licenseSha256.toLowerCase()) throw new Error(`${libId}: die Lizenzdatei unter ${s.licenseUrl} hat sich geändert (SHA-256 passt nicht)`);
    verified = checkLicense(libId, lib, licenseText, null);
  }
  let root = dirname(file);
  withLock(dir, () => {
    if (!checked(file) && !(existsSync(file) && sha256Of(file) === sha)) {
      rmSync(stampOf(file), { force: true });
      if (urls.length === 1) { console.log(`  ${libId}: lade ${urls[0]}`); download(urls[0], file); }
      else {
        // Parts in the order of `urls`, joined byte for byte (split archives such as Audio.zip.001, .002).
        const parts = urls.map((u, i) => { const f = join(dir, 'parts', String(i).padStart(3, '0')); console.log(`  ${libId}: lade ${u}`); download(u, f); return f; });
        mkdirSync(dirname(file), { recursive: true });
        const fd = openSync(`${file}.part`, 'w'), buf = Buffer.alloc(1 << 20);
        try {
          for (const f of parts) {
            const r = openSync(f, 'r');
            try { for (let n; (n = readSync(r, buf, 0, buf.length, null)) > 0;) writeSync(fd, buf, 0, n); } finally { closeSync(r); }
          }
        } finally { closeSync(fd); }
        renameSync(`${file}.part`, file);
        rmSync(join(dir, 'parts'), { recursive: true, force: true });
      }
      const got = sha256Of(file);
      if (got !== sha) {
        const size = statSync(file).size;
        rmSync(file, { force: true });
        throw new Error(`${libId}: SHA-256 von ${name} ist ${got} (${size} Bytes), erwartet ${sha}. Die Datei wurde gelöscht.`);
      }
    }
    if (!checked(file)) stamp(file);
    if (s.unpack) {
      root = join(dir, 'files');
      const done = join(root, '.sha256');
      if (!existsSync(done) || readFileSync(done, 'utf8') !== sha) {
        const tmp = join(dir, 'files.part');
        rmSync(tmp, { recursive: true, force: true });
        mkdirSync(tmp, { recursive: true });
        const r = s.unpack === 'zip' ? spawnSync('unzip', ['-q', '-o', file, '-d', tmp], { encoding: 'utf8', maxBuffer: 1 << 26 })
          : s.unpack === 'tar' ? spawnSync('tar', ['-xf', file, '-C', tmp], { encoding: 'utf8', maxBuffer: 1 << 26 }) : null;
        if (!r) throw new Error(`${libId}: unpack muss zip oder tar sein`);
        if (r.status !== 0) throw new Error(`${libId}: Entpacken von ${name} fehlgeschlagen (${s.unpack}, Status ${r.status ?? r.signal}): ${(r.stderr || r.error?.message || '').trim()}`);
        writeFileSync(join(tmp, '.sha256'), sha);
        rmSync(root, { recursive: true, force: true });
        renameSync(tmp, root);
      }
    }
  });
  const files = readdirSync(root, { recursive: true }).map(String)
    .filter((f) => f !== '.sha256' && !f.endsWith('.part') && !f.endsWith('.sha256') && !f.endsWith('.lock') && statSync(join(root, f)).isFile()).sort();
  const known = new Set(files);
  return { kind: 'url', dir: root, files, sha256: sha, label: `${name}@sha256:${sha.slice(0, 10)}`, where: urls.join(' + '), licenseRepo, licensePath, licenseText, verified,
    fetch: (paths) => { for (const p of paths) if (!known.has(p)) throw new Error(`${p} fehlt in ${name}`); },
    readText: (p) => { if (!known.has(p)) throw new Error(`${p} fehlt in ${name}`); return readFileSync(join(root, p), 'utf8'); } };
}

// Where each allowed Creative Commons license lives; a sound page must link exactly this one.
const CC_PATH = { 'CC0-1.0': 'publicdomain/zero/1.0', 'CC-BY-3.0': 'licenses/by/3.0', 'CC-BY-4.0': 'licenses/by/4.0' };

// Single files from a sound archive such as Freesound, each pinned by SHA-256: { type: 'files', licenseUrl,
// licenseSha256?, files: [{ path, url, sha256, page? }] }. `page` is the public page of the recording: its
// license link must be the library's license and no other, so every file is checked on its own, not
// only the library. Pages are read without logging in.
function openFiles(libId, lib) {
  const s = lib.source;
  if (!s.licenseUrl || !Array.isArray(s.files) || !s.files.length) throw new Error(`${libId}: source braucht licenseUrl und files`);
  const dir = join(CACHE, `files__${libId}`);
  const licensePath = join(dir, 'LICENSE');
  withLock(dir, () => download(s.licenseUrl, licensePath));
  const licenseText = readFileSync(licensePath, 'utf8');
  if (s.licenseSha256 && sha256Of(licensePath) !== s.licenseSha256.toLowerCase()) throw new Error(`${libId}: die Lizenzdatei unter ${s.licenseUrl} hat sich geändert (SHA-256 passt nicht)`);
  const verified = checkLicense(libId, lib, licenseText, null);
  const want = CC_PATH[lib.license];
  const root = join(dir, 'files');
  let pages = 0;
  for (const f of s.files) {
    if (!f.path || !f.url || !/^[0-9a-f]{64}$/i.test(f.sha256 || '')) throw new Error(`${libId}: jede Datei braucht path, url und sha256`);
    if (f.page) {
      if (!want) throw new Error(`${libId}: Seitenprüfung gibt es nur für Creative-Commons-Lizenzen`);
      const r = spawnSync('curl', ['-sfL', '--retry', '2', '--max-time', '60', '-A', 'Mozilla/5.0', f.page], { encoding: 'utf8', maxBuffer: 1 << 26 });
      if (r.status !== 0) throw new Error(`${libId}: Seite ${f.page} nicht lesbar (curl ${r.status})`);
      const found = [...new Set([...r.stdout.matchAll(/creativecommons\.org\/((?:licenses|publicdomain)\/[a-z-]+\/[0-9.]+)/g)].map((m) => m[1]))];
      if (found.length !== 1 || found[0] !== want) throw new Error(`${libId}: ${f.page} nennt ${found.join(', ') || 'keine Lizenz'}, erwartet ${want}`);
      pages++;
    }
    const file = join(root, f.path);
    withLock(dir, () => {
      if (existsSync(file) && sha256Of(file) === f.sha256.toLowerCase()) return;
      console.log(`  ${libId}: lade ${f.url}`);
      download(f.url, file);
      const got = sha256Of(file);
      if (got !== f.sha256.toLowerCase()) { rmSync(file, { force: true }); throw new Error(`${libId}: SHA-256 von ${f.path} ist ${got}, erwartet ${f.sha256}. Die Datei wurde gelöscht.`); }
    });
  }
  const files = s.files.map((f) => f.path).sort();
  const known = new Set(files);
  const hosts = [...new Set(s.files.map((f) => new URL(f.url).host))].join(', ');
  return { kind: 'files', dir: root, files, label: `${files.length} Einzeldateien von ${hosts}`, where: `${files.length} Einzeldateien von ${hosts}`,
    licensePath, licenseText, verified: `${verified}${pages ? `, Lizenz auf ${pages} von ${files.length} Quellseiten einzeln geprüft` : ''}`,
    fetch: (paths) => { for (const p of paths) if (!known.has(p)) throw new Error(`${p} fehlt in ${libId}`); },
    readText: (p) => { if (!known.has(p)) throw new Error(`${p} fehlt in ${libId}`); return readFileSync(join(root, p), 'utf8'); } };
}

const sources = new Map();
function openSource(libId) {
  if (sources.has(libId)) return sources.get(libId);
  const lib = LIBRARIES[libId];
  if (!lib) throw new Error(`Bibliothek ${libId} fehlt in ui/libraries`);
  const src = lib.source?.type === 'url' ? openUrl(libId, lib) : lib.source?.type === 'files' ? openFiles(libId, lib) : lib.repo ? openRepo(libId, lib) : null;
  if (!src) throw new Error(`${libId}: weder repo noch source mit type 'url' eingetragen`);
  sources.set(libId, src);
  return src;
}

function decode(file, channels) {
  const r = spawnSync('ffmpeg', ['-v', 'error', '-i', file, '-f', 'f32le', '-ac', String(channels), '-ar', String(SR), '-'], { maxBuffer: 1 << 30 });
  if (r.status !== 0) throw new Error(`ffmpeg ${file}: ${r.stderr}`);
  const ab = r.stdout.buffer.slice(r.stdout.byteOffset, r.stdout.byteOffset + (r.stdout.byteLength & ~3));
  const all = new Float32Array(ab);
  const n = all.length / channels;
  return Array.from({ length: channels }, (_, c) => Float32Array.from({ length: n }, (_, i) => all[i * channels + c]));
}

// ---------- analysis ----------
function mono(ch) {
  if (ch.length === 1) return ch[0];
  const m = new Float32Array(ch[0].length);
  for (const c of ch) for (let i = 0; i < m.length; i++) m[i] += c[i] / ch.length;
  return m;
}

function envelope(x, hop) {
  const n = Math.floor(x.length / hop), e = new Float32Array(n);
  for (let k = 0; k < n; k++) {
    let s = 0;
    for (let i = k * hop; i < (k + 1) * hop; i++) s += x[i] * x[i];
    e[k] = Math.sqrt(s / hop);
  }
  return e;
}

// YIN on one window; returns Hz or null.
function yin(x, start, fmin, fmax) {
  const tmax = Math.min(Math.ceil(SR / fmin), 4000), tmin = Math.max(2, Math.floor(SR / fmax));
  const W = Math.max(2 * tmax, 2048);
  if (start + W + tmax >= x.length) return null;
  const d = new Float64Array(tmax + 1);
  for (let t = 1; t <= tmax; t++) {
    let s = 0;
    for (let i = start; i < start + W; i++) { const v = x[i] - x[i + t]; s += v * v; }
    d[t] = s;
  }
  let run = 0, best = -1, bestV = Infinity;
  const cm = new Float64Array(tmax + 1);
  for (let t = 1; t <= tmax; t++) { run += d[t]; cm[t] = run > 0 ? (d[t] * t) / run : 1; }
  for (let t = tmin; t < tmax; t++) {
    if (cm[t] < 0.15 && cm[t] <= cm[t + 1]) { best = t; break; }
    if (cm[t] < bestV) { bestV = cm[t]; best = t; }
  }
  if (best < tmin || cm[best] > 0.4) return null;
  const a = cm[best - 1], b = cm[best], c = cm[best + 1];
  const den = a - 2 * b + c;
  const t = den ? best + (0.5 * (a - c)) / den : best;
  return SR / t;
}

function detectPitch(x, onset, len, expect) {
  const lo = expect ? expect / 2.3 : 30, hi = expect ? expect * 2.3 : 2000;
  const found = [];
  const from = onset + Math.round(0.08 * SR), to = onset + Math.min(len - 0.1 * SR, 1.2 * SR);
  for (let k = 0; k < 9; k++) {
    const f = yin(x, Math.round(from + ((to - from) * k) / 9), lo, hi);
    if (f) found.push(f);
  }
  if (found.length < 3) return null;
  found.sort((a, b) => a - b);
  return found[Math.floor(found.length / 2)];
}

// Timpani: the principal tone is the lowest strong partial with a partner near 1.5 times its frequency.
function timpaniPitch(x) {
  const a = Math.round(0.15 * SR), N = Math.min(32768, x.length - a);
  if (N < 4096) return null;
  const mags = [];
  for (let hz = 50; hz < 480; hz += 0.5) {
    let re = 0, im = 0;
    for (let i = 0; i < N; i++) {
      const w = (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / N)) * x[a + i], ph = (2 * Math.PI * hz * i) / SR;
      re += w * Math.cos(ph); im += w * Math.sin(ph);
    }
    mags.push([hz, Math.hypot(re, im)]);
  }
  const peaks = mags.filter((m, i) => i > 0 && i < mags.length - 1 && m[1] > mags[i - 1][1] && m[1] >= mags[i + 1][1]);
  const top = Math.max(...peaks.map((p) => p[1]));
  const strong = peaks.filter((p) => p[1] > top * 0.1).sort((p, q) => p[0] - q[0]);
  for (const [f] of strong) if (strong.some(([g]) => Math.abs(g / f - 1.5) < 0.06)) return f;
  return null;
}

function onsetOf(x) {
  let peak = 0;
  for (const v of x) peak = Math.max(peak, Math.abs(v));
  const th = peak * 0.03;
  let i = 0;
  while (i < x.length && Math.abs(x[i]) < th) i++;
  return Math.max(0, i - Math.round(0.003 * SR));
}

// Sustain loop: loop end in the steady part, loop start about `len` earlier where the waveform
// matches best; the last `xf` samples before the loop end are crossfaded into the samples before
// the loop start, so the jump back is seamless.
function makeLoop(chans, onset, maxEnd, period, opts = {}) {
  const x = mono(chans);
  const hop = 441, env = envelope(x, hop);
  const k0 = Math.ceil((onset + 0.35 * SR) / hop);
  const body = [...env.slice(k0, Math.floor(maxEnd / hop))].sort((a, b) => a - b);
  if (body.length < 40) return null;
  const med = body[Math.floor(body.length / 2)];
  let kEnd = Math.min(env.length - 1, Math.floor(maxEnd / hop) - 1);
  while (kEnd > k0 && env[kEnd] < 0.55 * med) kEnd--;
  const end = Math.min(kEnd * hop, maxEnd);
  const minStart = onset + Math.round(0.3 * SR);
  const len = Math.min(Math.round((opts.len ?? 1.2) * SR), end - minStart - Math.round(0.1 * SR));
  if (len < 0.3 * SR) return null;
  const N = 2048, xf = Math.min(Math.round((opts.xf ?? 0.12) * SR), len >> 1);
  const target = end - len, span = Math.round(Math.min(0.08 * SR, len / 4));
  const sLo = Math.max(minStart + xf, target - span), sHi = target + span;
  if (sLo > sHi) return null;
  let best = sLo, bestC = -2;
  const corr = (s) => {
    let ab = 0, aa = 0, bb = 0;
    for (let i = 0; i < N; i++) { const a = x[s - N + i], b = x[end - N + i]; ab += a * b; aa += a * a; bb += b * b; }
    return ab / Math.sqrt(aa * bb + 1e-20);
  };
  for (let s = sLo; s <= sHi; s++) {
    const c = corr(s);
    if (c > bestC) { bestC = c; best = s; }
  }
  for (const c of chans) {
    for (let i = 0; i < xf; i++) {
      const t = i / xf, a = end - xf + i, b = best - xf + i;
      c[a] = c[a] * (1 - t) + c[b] * t;
    }
  }
  return { start: best, end, corr: bestC, period };
}

const rmsOf = (x, a, b) => { let s = 0; for (let i = a; i < b; i++) s += x[i] * x[i]; return Math.sqrt(s / Math.max(1, b - a)); };
const peakOf = (chans) => { let p = 0; for (const c of chans) for (const v of c) p = Math.max(p, Math.abs(v)); return p; };

// ---------- processing ----------
function prepare(chans, { mode, maxLen }) {
  const n0 = chans[0].length;
  // 10 Hz DC blocker.
  const a = Math.exp((-2 * Math.PI * 10) / SR);
  for (const c of chans) { let px = 0, py = 0; for (let i = 0; i < n0; i++) { const y = c[i] - px + a * py; px = c[i]; c[i] = y; py = y; } }
  const x = mono(chans);
  const onset = onsetOf(x);
  let cut = chans.map((c) => c.slice(onset));
  const xm = mono(cut);
  const n = xm.length;
  const limit = Math.min(n, Math.round(maxLen * SR));
  let end = limit, truncated = n > limit;
  if (mode !== 'sustain') {
    // End where the tail falls 60 dB below the peak level.
    const hop = 441, env = envelope(xm, hop);
    let pk = 0; for (const v of env) pk = Math.max(pk, v);
    let k = env.length - 1;
    while (k > 0 && env[k] < pk * 1e-3) k--;
    end = Math.min(limit, (k + 2) * hop);
    truncated = end === limit && n > limit;
  }
  cut = cut.map((c) => c.slice(0, end));
  const fin = Math.round(0.002 * SR);
  for (const c of cut) for (let i = 0; i < Math.min(fin, c.length); i++) c[i] *= i / fin;
  return { chans: cut, truncated };
}

function fadeOut(chans, seconds) {
  for (const c of chans) {
    const f = Math.min(c.length, Math.round(seconds * SR));
    for (let i = 0; i < f; i++) c[c.length - 1 - i] *= 0.5 - 0.5 * Math.cos((Math.PI * i) / f);
  }
}

function wav16(chans) {
  const nCh = chans.length, n = chans[0].length;
  const buf = Buffer.alloc(44 + n * nCh * 2);
  buf.write('RIFF', 0); buf.writeUInt32LE(36 + n * nCh * 2, 4); buf.write('WAVE', 8);
  buf.write('fmt ', 12); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(nCh, 22);
  buf.writeUInt32LE(SR, 24); buf.writeUInt32LE(SR * nCh * 2, 28); buf.writeUInt16LE(nCh * 2, 32); buf.writeUInt16LE(16, 34);
  buf.write('data', 36); buf.writeUInt32LE(n * nCh * 2, 40);
  let o = 44;
  // TPDF dither on the way to 16 bit.
  let seed = 12345;
  const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  for (let i = 0; i < n; i++) for (let c = 0; c < nCh; c++) {
    const v = Math.round(chans[c][i] * 32767 + rnd() - rnd());
    buf.writeInt16LE(Math.max(-32768, Math.min(32767, v)), o); o += 2;
  }
  return buf;
}

// Velocity layers sit at fixed levels below the loudest (the engine scales within a layer).
const LAYER_DB = { 1: [0], 2: [-8, 0], 3: [-12, -6, 0] };
const TARGET_RMS = 0.12, MAX_PEAK = 0.89;

const ctxFor = (def, src, channels) => ({ channels, dir: src.dir, files: src.files, decode, cacheDir: join(CACHE, `load__${def.id}`), SR });
const pathsOf = (files) => files.map((f) => (Array.isArray(f) ? f[0] : f));

function loadSource(def, src, files, channels) {
  if (!def.load) src.fetch(pathsOf(files));
  let mix = null;
  for (const f of files) {
    const [p, g] = Array.isArray(f) ? f : [f, 1];
    const ch = def.load ? def.load(p, ctxFor(def, src, channels)) : decode(join(src.dir, p), channels);
    if (!mix) mix = ch.map((c) => c.map((v) => v * g));
    else for (let c = 0; c < channels; c++) {
      const n = Math.max(mix[c].length, ch[c].length);
      const m = new Float32Array(n);
      m.set(mix[c]);
      for (let i = 0; i < ch[c].length; i++) m[i] += ch[c][i] * g;
      mix[c] = m;
    }
  }
  return def.process ? def.process(mix, { SR, path: pathsOf(files).join(' + ') }) : mix;
}

function hashOf(buf) { return createHash('sha1').update(buf).digest('hex').slice(0, 10); }

// ---------- SFZ zones ----------
// Regions that sound with default controller and keyswitch state, sample paths resolved in the source
// (case-insensitively, since many SFZ files were written on Windows).
function sfzRegions(def, src) {
  const { regions } = parseSfz(def.sfz.file, (p) => src.readText(p));
  const exact = new Set(src.files), lower = new Map(src.files.map((f) => [f.toLowerCase(), f]));
  const out = [];
  for (const r of regions) {
    if (r.trigger !== 'attack' || !r.ccOk || !r.swOk || r.sample.startsWith('*')) continue;
    if (def.sfz.filter && !def.sfz.filter(r)) continue;
    const sample = exact.has(r.sample) ? r.sample : lower.get(r.sample.toLowerCase());
    if (!sample) throw new Error(`${def.id}: ${def.sfz.file} verweist auf ${r.sample}, das fehlt in der Quelle`);
    out.push({ ...r, sample });
  }
  if (!out.length) throw new Error(`${def.id}: ${def.sfz.file} enthält keine passende Region`);
  return out;
}

// Melodic zones from SFZ: first round robin only; regions with the same key and layer are mixed.
function sfzNotes(def, src) {
  const layerOf = def.sfz.layer || ((r) => String(r.hivel));
  const byKey = new Map();
  for (const r of sfzRegions(def, src)) {
    if (r.seq !== 1 || (r.lorand ?? 0) > 0 || r.keycenter == null) continue;
    const layer = layerOf(r);
    const k = `${r.keycenter}|${layer}`;
    if (!byKey.has(k)) byKey.set(k, { path: r.sample, midi: r.keycenter, layer, rr: '1', files: [] });
    const e = byKey.get(k);
    if (!e.files.some((f) => f[0] === r.sample)) e.files.push([r.sample, r.gain]);
  }
  return [...byKey.values()];
}

// `n` evenly spaced items of a soft-to-loud list, always including the loudest.
const spread = (list, n) => { const k = Math.min(n, list.length); return Array.from({ length: k }, (_, i) => list[Math.round((list.length * (i + 1)) / k) - 1]); };

function sfzPads(def, src) {
  const regions = sfzRegions(def, src);
  return Object.entries(def.sfz.pads).map(([id, p]) => {
    const key = typeof p.key === 'number' ? p.key : sfzKey(String(p.key));
    const rs = regions.filter((r) => key >= r.lokey && key <= r.hikey && (!p.filter || p.filter(r)));
    if (!rs.length) throw new Error(`${def.id}: Pad ${id} findet in ${def.sfz.file} keine Region für Taste ${p.key}`);
    const hits = [];
    spread([...new Set(rs.map((r) => r.hivel))].sort((a, b) => a - b), p.layers ?? 2).forEach((vel, layer) => {
      const byRr = new Map();
      for (const r of rs.filter((x) => x.hivel === vel)) {
        const k = `${r.seq}|${r.lorand ?? 0}`;
        if (!byRr.has(k)) byRr.set(k, { seq: r.seq, rand: r.lorand ?? 0, files: [] });
        const e = byRr.get(k);
        if (!e.files.some((f) => f[0] === r.sample)) e.files.push([r.sample, r.gain]);
      }
      [...byRr.values()].sort((a, b) => a.seq - b.seq || a.rand - b.rand).slice(0, p.rr ?? 2)
        .forEach(({ files }, rr) => hits.push({ files, layer, rr }));
    });
    return { id, maxLen: p.maxLen ?? 1.5, hits };
  });
}

// ---------- building ----------
function buildMelodic(def, src, log) {
  const channels = def.stereo ? 2 : 1;
  const picked = def.sfz ? sfzNotes(def, src) : def.pick(src.files, ctxFor(def, src, channels));
  let layers = def.layers;
  if (typeof layers === 'number') {
    const ids = [...new Set(picked.map((s) => s.layer))];
    if (!ids.every((l) => Number.isFinite(Number(l)))) throw new Error(`${def.id}: layers als Anzahl geht nur mit numerischen Layer-IDs, gefunden ${ids.join(', ')}`);
    layers = spread(ids.sort((a, b) => a - b), layers);
    log(`  ${def.id}: Velocity-Stufen ${layers.join(', ')}`);
  }
  if (layers.length > 3) throw new Error(`${def.id}: höchstens drei Velocity-Stufen`);
  const all = picked.filter((s) => layers.includes(s.layer));
  if (!all.length) throw new Error(`${def.id}: keine Samples ausgewählt`);
  // Thin the zones: keep centres at least `step` semitones apart, lowest first.
  let centers;
  if (def.detectCenter) centers = [...new Set(all.map((s) => s.drum))];
  else {
    const mids = [...new Set(all.map((s) => s.midi))].sort((a, b) => a - b);
    centers = [];
    for (const m of mids) if (!centers.length || m - centers[centers.length - 1] >= def.step) centers.push(m);
  }
  const groups = centers.map((c) => {
    const group = all.filter((s) => (def.detectCenter ? s.drum === c : s.midi === c));
    return { key: c, items: layers.map((l) => group.find((s) => s.layer === l)).filter(Boolean) };
  });
  const filesOf = (s) => s.files ?? [s.path];
  if (!def.load) src.fetch(groups.flatMap((g) => g.items.flatMap((s) => pathsOf(filesOf(s)))));

  // Pass 1: trim and measure the pitch of every sample.
  const hz = (m) => 440 * 2 ** ((m - 69) / 12);
  for (const g of groups) {
    g.nominal = def.detectCenter ? null : g.key;
    g.rendered = g.items.map((s) => {
      const raw = loadSource(def, src, filesOf(s), channels);
      const { chans, truncated } = prepare(raw, { mode: def.mode, maxLen: def.mode === 'sustain' ? 8 : def.maxLen(g.nominal ?? 48) });
      const x = mono(chans);
      return { layer: s.layer, chans, truncated, path: pathsOf(filesOf(s)).join(' + '), f: def.detectCenter ? timpaniPitch(x) : detectPitch(x, 0, x.length, hz(g.nominal)) };
    });
    const fs = g.rendered.map((r) => r.f).filter(Boolean);
    g.detected = fs.length ? fs[fs.length - 1] : null;
    if (def.detectCenter && g.detected) g.nominal = Math.round(69 + 12 * Math.log2(g.detected / 440));
  }
  // The naming convention (which octave is C4) differs between libraries: shift by the octave most zones agree on.
  // A chord without third (root, fifth, octave) measures an octave low: its common period is that of
  // the note below the root. Chord zones are named by their root, so the detected pitch is only folded
  // into the octave of the name, for the fine tuning.
  if (def.chords) for (const g of groups) if (g.detected) g.detected *= 2 ** -Math.round(Math.log2(g.detected / hz(g.nominal)));
  if (!def.detectCenter && !def.chords) {
    const votes = {};
    for (const g of groups) if (g.detected) {
      const k = Math.round(Math.log2(g.detected / hz(g.nominal)));
      if (Math.abs(1200 * Math.log2(g.detected / hz(g.nominal)) - 1200 * k) <= 60) votes[k] = (votes[k] || 0) + 1;
    }
    const best = Object.entries(votes).sort((a, b) => b[1] - a[1])[0];
    const shift = best ? Number(best[0]) * 12 : 0;
    if (shift) { log(`  ${def.id}: Benennung um ${shift} Halbtöne korrigiert (${JSON.stringify(votes)})`); for (const g of groups) g.nominal += shift; }
  }

  const zones = [];
  for (const g of groups) {
    if (g.nominal == null) { log(`  ${def.id}: Zone ${g.key} ohne erkennbare Tonhöhe, übersprungen`); continue; }
    let nominal = g.nominal;
    let cents = 0;
    if (g.detected) {
      const dev = 1200 * Math.log2(g.detected / hz(nominal));
      if (Math.abs(dev) <= 60) cents = Math.round(dev * 10) / 10;
      else if (Math.abs(dev) <= 150) {
        // A sample a semitone off its name (VSCO's top clarinet note): file it under the note it sounds.
        const semis = Math.round(dev / 100);
        log(`  ${def.id} ${midiName(nominal)}: erkannt ${g.detected.toFixed(1)} Hz (${dev.toFixed(0)} Cent), als ${midiName(nominal + semis)} eingeordnet`);
        nominal += semis;
        cents = Math.round((dev - 100 * semis) * 10) / 10;
      } else log(`  ${def.id} ${midiName(nominal)}: erkannt ${g.detected.toFixed(1)} Hz (${dev.toFixed(0)} Cent), Benennung bleibt`);
    } else log(`  ${def.id} ${midiName(nominal)}: keine Tonhöhe erkannt`);
    const rendered = g.rendered;
    rendered.forEach((r, li) => {
      const db = LAYER_DB[rendered.length][li];
      const xr = mono(r.chans);
      const pk = peakOf(r.chans) + 1e-9;
      const g1 = Math.min((TARGET_RMS / (rmsOf(xr, 0, Math.min(xr.length, Math.round(0.5 * SR))) + 1e-9)) * 10 ** ((db + (def.gainDb ?? 0)) / 20), MAX_PEAK / pk);
      for (const ch of r.chans) for (let i = 0; i < ch.length; i++) ch[i] *= g1;
      let loop = null;
      if (def.mode === 'sustain') {
        const maxEnd = Math.round(def.maxLen(nominal) * SR);
        loop = makeLoop(r.chans, 0, Math.min(maxEnd, r.chans[0].length), null, def.loop);
        if (loop) r.chans = r.chans.map((ch) => ch.slice(0, loop.end));
        else { r.chans = r.chans.map((ch) => ch.slice(0, Math.min(ch.length, maxEnd))); fadeOut(r.chans, 0.15); log(`  ${def.id} ${midiName(nominal)}: keine Schleife gefunden`); }
      } else fadeOut(r.chans, r.truncated ? 0.35 : 0.05);
      if (loop && loop.corr < 0.8) log(`  ${def.id} ${midiName(nominal)}_${li + 1}: Schleife mit Korrelation ${loop.corr.toFixed(2)}`);
      const name = `${midiName(nominal)}_${li + 1}.wav`;
      zones.push({ file: name, buf: wav16(r.chans), center: nominal, cents, layer: li, layers: rendered.length, level: 10 ** (db / 20), frames: r.chans[0].length,
        loop: loop && { start: loop.start, end: loop.end, corr: loop.corr }, source: r.path });
    });
  }
  const cs = zones.map((z) => z.center);
  const reach = def.reach ?? 5;
  def.finalRange = [Math.max(def.range[0], Math.min(...cs) - reach), Math.min(def.range[1], Math.max(...cs) + reach)];
  log(`  ${def.id}: Stützpunkte ${[...new Set(cs)].map(midiName).join(' ')}, Umfang ${def.finalRange.map(midiName).join('-')}`);
  return zones;
}

function buildDrums(def, src) {
  const zones = [];
  let pads = def.sfz?.pads ? sfzPads(def, src) : def.pads;
  if (def.preparePads) pads = def.preparePads(pads, src.files);
  def.padIds = pads.map((p) => p.id);
  if (!def.load) src.fetch(pads.flatMap((p) => p.hits.flatMap((h) => pathsOf(h.files))));
  for (const pad of pads) {
    if (!pad.hits.length) throw new Error(`${def.id}: Pad ${pad.id} hat keine Anschläge`);
    const layers = Math.max(...pad.hits.map((h) => h.layer)) + 1;
    if (layers > 3) throw new Error(`${def.id}: Pad ${pad.id} hat mehr als drei Velocity-Stufen`);
    const rendered = pad.hits.map((h) => {
      const raw = loadSource(def, src, h.files, def.stereo ? 2 : 1);
      const { chans, truncated } = prepare(raw, { mode: 'decay', maxLen: pad.maxLen });
      return { ...h, chans, truncated };
    });
    rendered.forEach((r) => {
      const db = LAYER_DB[layers][r.layer];
      const g = (MAX_PEAK / (peakOf(r.chans) + 1e-9)) * 10 ** ((db + (def.gainDb ?? 0) + (pad.gainDb ?? 0)) / 20);
      for (const ch of r.chans) for (let i = 0; i < ch.length; i++) ch[i] *= g;
      fadeOut(r.chans, r.truncated ? Math.min(0.4, pad.maxLen / 3) : 0.03);
      const name = `${pad.id}_${r.layer + 1}_${r.rr + 1}.wav`;
      zones.push({ file: name, buf: wav16(r.chans), pad: pad.id, layer: r.layer, layers, rr: r.rr, level: 10 ** (db / 20), frames: r.chans[0].length,
        source: pathsOf(r.files).join(' + ') });
    });
  }
  return zones;
}

function writeInstrument(def, src, zones) {
  const dir = join(OUT, def.id);
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  let bytes = 0;
  const list = zones.map((z) => {
    writeFileSync(join(dir, z.file), z.buf);
    bytes += z.buf.length;
    const { buf, source, ...rest } = z;
    return { ...rest, hash: hashOf(buf) };
  });
  const pitched = def.mode !== 'drums';
  const map = {
    id: def.id,
    library: def.lib,
    sampleRate: SR,
    channels: def.stereo ? 2 : 1,
    release: def.release ?? 0,
    ...(pitched ? { range: def.finalRange ?? def.range } : { pads: def.padIds }),
    zones: list.map((z) => {
      const o = { f: z.file, h: z.hash, n: z.frames, v: z.layer, vn: z.layers, lv: Math.round(z.level * 10000) / 10000 };
      if (pitched) { o.c = z.center; if (z.cents) o.ct = z.cents; }
      else { o.p = z.pad; o.rr = z.rr; }
      if (z.loop) { o.ls = z.loop.start; o.le = z.loop.end; }
      return o;
    }),
  };
  mkdirSync(MAPS, { recursive: true });
  const body = JSON.stringify(map, null, 0).replace(/\{"f":/g, '\n    {"f":');
  writeFileSync(join(MAPS, `${def.id}.mjs`), `// Generated by scripts/build-samples.mjs from ${src.label}. Do not edit.\nexport default ${body};\n`);
  return { bytes, sources: zones.map((z) => z.source) };
}

// ---------- attribution ----------
const LICENSE_ORDER = ['CC-BY-4.0', 'CC-BY-3.0', 'MIT', 'Unlicense', 'CC0-1.0'];
const PROCESSING = [
  'Bearbeitung: Auswahl weniger Stützpunkte (meist alle drei bis vier Halbtöne, ein bis zwei Velocity-Stufen), Umwandlung nach',
  '44,1 kHz/16 Bit (Mono, Schlagzeug Stereo), Gleichanteil entfernt, Stille am Anfang gekürzt, Länge begrenzt mit Ausblende,',
  'Pegel angeglichen, bei gehaltenen Instrumenten eine Sustain-Schleife mit Überblendung, beim Schlagzeug Nahmikrofon und',
  'Overheads zusammengemischt. Die Tonhöhe jedes Stützpunkts wurde gemessen, Abweichungen stehen als Feinstimmung in der Zonenkarte.',
];
const sourceLine = (src) => (src.kind === 'github' ? `Repository: ${src.where} (Commit ${src.commit})`
  : src.kind === 'files' ? `Einzeldownloads: ${src.where}, jede Datei per SHA-256 geprüft (Adressen und Prüfsummen in ui/libraries)`
  : `Download: ${src.where} (SHA-256 ${src.sha256})${src.licenseRepo ? `, Lizenz aus ${src.licenseRepo}` : ''}`);
const licenseLink = (lib) => { const l = LICENSES[lib.license]; return `[${l.name}](${l.url}) (${lib.license})`; };
const fence = (text) => { const f = text.includes('```') ? '~~~~' : '```'; return [f + 'text', text.trimEnd(), f]; };
const warranty = (lib) => (lib.license.startsWith('CC-BY') ? 'Ohne Gewähr: Der Lizenzgeber stellt das Material so bereit, wie es ist, ohne Zusicherungen oder Gewährleistung (siehe Lizenz).' : null);

// Libraries with their built instruments, ordered by license (attribution required first), then name.
function libraryEntries(builds) {
  const byLib = new Map();
  for (const b of builds) (byLib.get(b.def.lib) || byLib.set(b.def.lib, []).get(b.def.lib)).push(b);
  return [...byLib].map(([id, list]) => ({ id, lib: LIBRARIES[id], src: sources.get(id) ?? docSources.get(id), list }))
    .sort((a, b) => LICENSE_ORDER.indexOf(a.lib.license) - LICENSE_ORDER.indexOf(b.lib.license) || a.lib.name.localeCompare(b.lib.name, 'de'));
}

function writeLibraryDocs(builds) {
  const date = new Date().toISOString().slice(0, 10);
  const entries = libraryEntries(builds);
  const allowed = Object.keys(LICENSES).map((k) => LICENSES[k].short).join(', ');
  const lines = ['# Herkunft der Samples', '',
    'Alle Dateien unter `samples/` sind echte Aufnahmen aus freien Sample-Bibliotheken. Erlaubt sind nur Lizenzen, die kommerzielle',
    `Nutzung und Bearbeitung ohne weitere Bedingungen an das eigene Werk zulassen: ${allowed}. Bei CC BY und MIT ist die Namensnennung`,
    'Pflicht. Sie steht unten bei jeder Bibliothek, in `samples/<id>/README.md` und gesammelt mit den Lizenztexten in',
    '[THIRD_PARTY_NOTICES.md](../THIRD_PARTY_NOTICES.md). Maschinenlesbar: [attributions.json](attributions.json).',
    `Erzeugt mit \`node scripts/build-samples.mjs\` am ${date}. Vor dem Download prüft das Skript die Lizenz jeder Bibliothek`,
    '(GitHub-Lizenzerkennung und Text der Lizenzdatei) und bricht ab, wenn sie nicht zur eingetragenen Lizenz passt oder nicht erlaubt ist.', '',
    ...PROCESSING, ''];
  const attributions = [];
  for (const { id, lib, src, list } of entries) {
    const lic = LICENSES[lib.license];
    const credit = creditLine(lib);
    lines.push(`## ${lib.name}`, '',
      `- Titel: ${lib.name}`, `- Urheber: ${lib.author}`, ...(lib.copyright ? [`- Copyright: ${lib.copyright}`] : []),
      `- Quelle: ${lib.url}`, `- ${sourceLine(src)}`,
      `- Lizenz: ${licenseLink(lib)}, geprüft: ${src.verified}`,
      `- Namensnennung (${lic.attribution ? 'Pflicht' : 'freiwillig'}): ${credit}`,
      ...(warranty(lib) ? [`- ${warranty(lib)}`] : []),
      ...(lib.note ? [`- Hinweis: ${lib.note}`] : []),
      `- Instrumente: ${list.map((b) => `\`${b.def.id}\` (${b.files} Dateien, ${(b.bytes / 1e6).toFixed(1)} MB)`).join(', ')}`, '');
    const licenseText = src.licenseText;
    for (const b of list) {
      const dir = join(OUT, b.def.id);
      if (!existsSync(dir)) { problem(`samples/${b.def.id} ist während des Laufs verschwunden, README und LICENSE nicht geschrieben`); continue; }
      // Without a file list (README missing or empty, e.g. another run is rebuilding it) the README is left as it is.
      if (b.fromDisk && !b.sources.length) continue;
      const readme = [`# ${b.def.id}`, '', `Aus: ${lib.name}`, `Autor: ${lib.author}`, ...(lib.copyright ? [`Copyright: ${lib.copyright}`] : []),
        `Quelle: ${lib.url}`, sourceLine(src), `Lizenz: ${lic.name} (${lib.license}), ${lic.url}, Lizenztext in LICENSE`,
        `Namensnennung${lic.attribution ? '' : ' (freiwillig)'}: ${credit}`, `Stand: ${date}`, '',
        `Verändert: auf Stützpunkte reduziert, 44,1 kHz/16 Bit, getrimmt, gekürzt mit Ausblende, Pegel angeglichen${b.def.mode === 'sustain' ? ', mit überblendeter Sustain-Schleife (Schleifenpunkte in instruments/sampled/maps)' : ''}.`, '',
        ...(warranty(lib) ? [warranty(lib), ''] : []),
        ...(lib.license === 'MIT' ? ['Lizenztext:', '', ...fence(licenseText), ''] : []),
        'Quelldateien:', ...[...new Set(b.sources)].map((s) => `- ${s}`), ''];
      writeFileSync(join(dir, 'README.md'), readme.join('\n'));
      if (licenseText) writeFileSync(join(dir, 'LICENSE'), licenseText);
    }
    attributions.push({
      id, name: lib.name, author: lib.author, copyright: lib.copyright ?? null,
      license: lib.license, licenseName: lic.name, licenseShort: lic.short, licenseUrl: lic.url, attributionRequired: lic.attribution,
      attribution: credit, note: lib.note ?? null, url: lib.url, source: src.where, sourceType: src.kind, licenseRepository: src.licenseRepo ?? null,
      commit: src.commit ?? null, sha256: src.sha256 ?? null, licenseFile: `samples/${list[0].def.id}/LICENSE`,
      instruments: list.map((b) => ({ id: b.def.id, title: CATALOG[b.def.id]?.title ?? b.def.id })), modified: true,
    });
  }
  writeFileSync(join(OUT, 'SOURCES.md'), lines.join('\n'));
  writeFileSync(join(OUT, 'attributions.json'), JSON.stringify({ generated: date, changes: CHANGES, libraries: attributions }, null, 2) + '\n');
  writeNotices(entries, date);
}

// THIRD_PARTY_NOTICES.md: every library grouped by license with its attribution, then the full text
// of each license (MIT texts per library, since they carry the copyright line).
function writeNotices(entries, date) {
  const out = ['# Third-Party Notices', '',
    'Dieses Repository enthält Aufnahmen aus freien Sample-Bibliotheken (Ordner `samples/`). Der Code selbst steht unter MIT, siehe',
    '[LICENSE](LICENSE). Hier steht jede Bibliothek mit Titel, Urheber, Quelle, Lizenz und den Änderungen, gruppiert nach Lizenz.',
    `Erzeugt mit \`node scripts/build-samples.mjs\` am ${date}, Einzelheiten in [samples/SOURCES.md](samples/SOURCES.md).`, '',
    `Alle Aufnahmen wurden verändert: ${CHANGES}.`, ''];
  const texts = new Map();
  for (const spdx of LICENSE_ORDER) {
    const group = entries.filter((e) => e.lib.license === spdx);
    if (!group.length) continue;
    const lic = LICENSES[spdx];
    out.push(`## ${lic.short}: ${lic.name}`, '', `Lizenz: ${lic.url}. ${lic.attribution ? 'Namensnennung ist Pflicht.' : 'Namensnennung ist nicht verpflichtend und erfolgt hier freiwillig.'}`, '');
    for (const { lib, src, list } of group) {
      const text = src.licenseText;
      out.push(`### ${lib.name}`, '', `- Namensnennung: ${creditLine(lib)}`, `- Urheber: ${lib.author}`,
        ...(lib.copyright ? [`- Copyright: ${lib.copyright}`] : []), `- Quelle: ${lib.url}`, `- ${sourceLine(src)}`,
        ...(warranty(lib) ? [`- ${warranty(lib)}`] : []), ...(lib.note ? [`- Hinweis: ${lib.note}`] : []),
        `- Instrumente: ${list.map((b) => `\`${b.def.id}\``).join(', ')}`, '');
      if (spdx === 'MIT') out.push('Lizenztext:', '', ...fence(text), '');
      // A license file that is not a plain license text (licenseEvidence) cannot stand in for the license.
      else if (!lib.licenseEvidence && !texts.has(spdx)) texts.set(spdx, text);
    }
  }
  const rest = LICENSE_ORDER.filter((s) => s !== 'MIT' && entries.some((e) => e.lib.license === s));
  if (rest.length) {
    out.push('## Lizenztexte', '');
    for (const spdx of rest) {
      const lic = LICENSES[spdx];
      out.push(`### ${lic.name}`, '');
      if (texts.has(spdx)) out.push(...fence(texts.get(spdx)), '');
      else out.push(`Volltext: ${lic.url}`, '');
    }
  }
  writeFileSync(join(ROOT, 'THIRD_PARTY_NOTICES.md'), out.join('\n'));
}

// ---------- docs without a fresh source ----------
// When a library that was not rebuilt in this run cannot be opened (offline, download or license check
// fails), its docs are written from what is already on disk: the catalog entry, samples/<id>/README.md
// and samples/<id>/LICENSE. The failure is reported, the instruments stay in every list.
const docSources = new Map();
const problems = [];
const problem = (msg) => { problems.push(msg); console.error(`WARNUNG: ${msg}`); process.exitCode = 1; };

function sourceFromDisk(libId, ids, why) {
  const lib = LIBRARIES[libId];
  let src = null, licenseText = '';
  for (const id of ids) {
    const dir = join(OUT, id);
    const readme = existsSync(join(dir, 'README.md')) ? readFileSync(join(dir, 'README.md'), 'utf8') : '';
    if (!licenseText && existsSync(join(dir, 'LICENSE'))) licenseText = readFileSync(join(dir, 'LICENSE'), 'utf8');
    const gh = /^Repository: (\S+) \(Commit ([0-9a-f]+)\)$/m.exec(readme);
    const dl = /^Download: (.+) \(SHA-256 ([0-9a-f]{64})\)(?:, Lizenz aus (.+))?$/m.exec(readme);
    const fl = /^Einzeldownloads: (.+), jede Datei per SHA-256 geprüft/m.exec(readme);
    if (!src && gh) src = { kind: 'github', where: gh[1], commit: gh[2] };
    if (!src && fl) src = { kind: 'files', where: fl[1] };
    if (!src && dl) src = { kind: 'url', where: dl[1], sha256: dl[2], licenseRepo: dl[3] ?? null };
  }
  if (!src && lib.source?.type === 'files') src = { kind: 'files', where: `${lib.source.files.length} Einzeldateien` };
  if (!src) src = lib.source?.type === 'url'
    ? { kind: 'url', where: (lib.source.urls ?? [lib.source.url]).join(' + '), sha256: lib.source.sha256, licenseRepo: lib.source.repo ? `https://github.com/${lib.source.repo}` : null }
    : { kind: 'github', where: `https://github.com/${lib.repo}`, commit: 'unbekannt' };
  if (!licenseText) problem(`${libId}: kein Lizenztext in samples/ gefunden (${ids.join(', ')}), LICENSE bleibt leer`);
  return { ...src, licenseText, verified: `${lib.license} laut Katalog, in diesem Lauf nicht neu geprüft (${why})` };
}

// ---------- main ----------
checkDefs();
const only = process.argv.slice(2);
for (const id of only) if (!INSTRUMENTS.some((d) => d.id === id)) throw new Error(`${id} ist in scripts/sample-defs nicht definiert`);
const todo = INSTRUMENTS.filter((d) => !only.length || only.includes(d.id));
const builds = [];
const log = (s) => console.log(s);
for (const def of todo) {
  let src;
  try { src = openSource(def.lib); } catch (e) { console.error(`ABBRUCH ${def.id}: ${e.message}`); process.exitCode = 1; continue; }
  const t = Date.now();
  const zones = def.mode === 'drums' ? buildDrums(def, src) : buildMelodic(def, src, log);
  const { bytes, sources: used } = writeInstrument(def, src, zones);
  builds.push({ def, bytes, files: zones.length, sources: used });
  console.log(`${def.id}: ${zones.length} Zonen, ${(bytes / 1e6).toFixed(2)} MB (${((Date.now() - t) / 1000).toFixed(1)} s)`);
}
// The docs cover everything on disk: instruments not rebuilt in this run keep their file list from their README.
// One run at a time writes them, so a run never reads a README another run is rewriting.
const docsLock = join(CACHE, `docs-${createHash('sha1').update(ROOT).digest('hex').slice(0, 8)}`);
withLock(docsLock, () => {
  const sizeOf = (dir, f) => { try { return statSync(join(dir, f)).size; } catch { return 0; } };
  const onDisk = INSTRUMENTS.filter((d) => existsSync(join(OUT, d.id)));
  const known = onDisk.map((d) => {
    const b = builds.find((x) => x.def === d);
    if (b) return b;
    if (!sources.has(d.lib) && !docSources.has(d.lib)) {
      try { openSource(d.lib); } catch (e) {
        problem(`${d.lib}: Quelle oder Lizenzprüfung schlägt fehl (${e.message}). Die Angaben zu ${onDisk.filter((x) => x.lib === d.lib).map((x) => x.id).join(', ')} kommen aus samples/ und dem Katalog.`);
        docSources.set(d.lib, sourceFromDisk(d.lib, onDisk.filter((x) => x.lib === d.lib).map((x) => x.id), e.message.split('\n')[0]));
      }
    }
    const dir = join(OUT, d.id);
    let wavs = [];
    try { wavs = readdirSync(dir).filter((f) => f.endsWith('.wav')); } catch (e) { problem(`samples/${d.id} nicht lesbar (${e.code ?? e.message})`); }
    const readme = existsSync(join(dir, 'README.md')) ? readFileSync(join(dir, 'README.md'), 'utf8') : '';
    const list = [...(readme.split('\nQuelldateien:\n')[1] ?? '').matchAll(/^- (.+)$/gm)].map((m) => m[1]);
    if (!list.length) problem(`samples/${d.id}/README.md fehlt oder nennt keine Quelldateien (wird es gerade von einem anderen Lauf gebaut? sonst ${d.id} neu bauen), README bleibt unverändert`);
    return { def: d, files: wavs.length, bytes: wavs.reduce((s, f) => s + sizeOf(dir, f), 0), sources: list, fromDisk: true };
  });
  writeLibraryDocs(known);

  // No recorded instrument may go missing from the attribution files.
  const listed = new Set(JSON.parse(readFileSync(join(OUT, 'attributions.json'), 'utf8')).libraries.flatMap((l) => l.instruments.map((i) => i.id)));
  const notices = readFileSync(join(ROOT, 'THIRD_PARTY_NOTICES.md'), 'utf8');
  for (const [id, c] of Object.entries(CATALOG)) {
    if (!c.library) continue;
    if (!INSTRUMENTS.some((d) => d.id === id)) problem(`${id} steht mit Bibliothek im Katalog, aber nicht in scripts/sample-defs`);
    else if (!existsSync(join(OUT, id))) problem(`samples/${id} fehlt: ${id} steht im Katalog, ist aber nicht gebaut und fehlt in den Namensnennungen`);
    else if (!listed.has(id) || !notices.includes(`\`${id}\``)) problem(`${id} fehlt in attributions.json oder THIRD_PARTY_NOTICES.md`);
  }
  const total = INSTRUMENTS.reduce((s, d) => {
    const dir = join(OUT, d.id);
    try { return s + readdirSync(dir).reduce((a, f) => a + sizeOf(dir, f), 0); } catch { return s; }
  }, 0);
  console.log(`samples/: ${(total / 1e6).toFixed(1)} MB, ${listed.size} Instrumente in den Namensnennungen`);
});
if (problems.length) console.error(`\n${problems.length} Warnung(en):\n${problems.map((p) => `- ${p}`).join('\n')}`);
