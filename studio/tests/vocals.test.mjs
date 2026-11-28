// node --experimental-transform-types --no-warnings --import ./tests/register.mjs --test tests/
import assert from 'node:assert/strict';
import { test } from 'node:test';

const { analyzeVocal, detectKey } = await import('../src/lib/audio/vocal-analysis.ts');
const vocals = await import('../src/lib/audio/vocals.ts');
const { useStudio, parseProject, serializeProject } = await import('../src/lib/store/index.ts');

const SR = 48000;

/** Sine notes [midi, cents, seconds], amplitude `amp`, with a little vibrato-free glide between them. */
function sing(notes, amp = 0.5, silence = 0.25) {
  const total = notes.reduce((s, n) => s + n[2], 0) + 2 * silence;
  const x = new Float32Array(Math.round(total * SR));
  let i = Math.round(silence * SR), phase = 0;
  for (const [midi, cents, sec] of notes) {
    const hz = 440 * 2 ** ((midi - 69 + cents / 100) / 12);
    const n = Math.round(sec * SR);
    for (let k = 0; k < n; k++, i++) {
      phase += (2 * Math.PI * hz) / SR;
      // Two harmonics, closer to a voice than a pure sine.
      x[i] = Math.max(-1, Math.min(1, amp * (0.8 * Math.sin(phase) + 0.2 * Math.sin(2 * phase))));
    }
  }
  return x;
}

const C_MAJOR = { root: 0, scale: 'major' };

test('detuned sine: deviation in cents, in key, recommendation', () => {
  const x = sing([[69, 30, 1], [72, -20, 1], [76, 10, 1]]);
  const a = analyzeVocal([x], SR, C_MAJOR);
  assert.equal(a.clippedSamples, 0);
  assert.ok(Math.abs(a.peakDb - -6.6) < 1, `peak ${a.peakDb}`);
  assert.ok(a.voicedPct > 80, `voiced ${a.voicedPct}`);
  // A frame at a note change may land between the notes.
  assert.ok(a.inKeyPct >= 97, `in key ${a.inKeyPct}`);
  assert.ok(Math.abs(a.centsToScale - 20) < 4, `cents ${a.centsToScale}`);
  assert.ok(Math.abs(a.centsToSemitone - 20) < 4);
  assert.deepEqual(a.topNotes.map((n) => n.midi).sort(), [69, 72, 76]);
  assert.deepEqual(a.rangeMidi, [69, 76]);
  assert.equal(a.recommendation.style, 'pop');
});

test('in tune: gentle autotune', () => {
  const a = analyzeVocal([sing([[60, 0, 0.8], [64, 0, 0.8], [67, 0, 0.8]])], SR, C_MAJOR);
  assert.ok(a.centsToScale < 3, `cents ${a.centsToScale}`);
  assert.equal(a.recommendation.style, 'natürlich');
});

test('far off and out of key', () => {
  const a = analyzeVocal([sing([[69, 45, 1], [71, -45, 1]])], SR, C_MAJOR);
  assert.ok(a.centsToScale > 40, `cents ${a.centsToScale}`);
  assert.equal(a.recommendation.style, 'hard-tune');
  const out = analyzeVocal([sing([[66, 0, 1], [68, 0, 1], [70, 0, 1]])], SR, C_MAJOR);
  assert.equal(out.inKeyPct, 0);
  assert.ok(out.recommendation.reasons.some((r) => r.includes('Tonart')));
});

test('clipping, silence and stereo', () => {
  const loud = analyzeVocal([sing([[64, 0, 1]], 1.4)], SR, null);
  assert.ok(loud.clippedSamples > 0);
  assert.ok(loud.recommendation.reasons[0].startsWith('Übersteuert'));
  assert.equal(loud.inKeyPct, null);
  const quiet = analyzeVocal([new Float32Array(SR)], SR, C_MAJOR);
  assert.equal(quiet.recommendation.style, null);
  assert.equal(quiet.medianHz, null);
  const l = sing([[67, 0, 1]]);
  const st = analyzeVocal([l, l], SR, C_MAJOR);
  assert.equal(st.topNotes[0].midi, 67);
});

test('key detection from an A minor line', () => {
  const hist = new Array(12).fill(0);
  for (const [pc, w] of [[9, 8], [0, 4], [4, 6], [2, 2], [7, 2], [5, 2], [11, 1]]) hist[pc] = w;
  const k = detectKey(hist);
  assert.ok((k.root === 9 && k.scale === 'minor') || (k.root === 0 && k.scale === 'major'), JSON.stringify(k));
});

test('autotune key params, styles and strength', () => {
  assert.deepEqual(
    { key: vocals.autotuneKeyParams({ root: 9, scale: 'minor' }).key, scale: vocals.autotuneKeyParams({ root: 9, scale: 'minor' }).scale },
    { key: 9, scale: 2 },
  );
  assert.equal(vocals.autotuneKeyParams(null).scale, 0);
  const phr = vocals.autotuneKeyParams({ root: 4, scale: 'phrygian' });
  assert.equal(phr.scale, 10);
  // E phrygian: E F G A B C D
  assert.deepEqual([0, 2, 4, 5, 7, 9, 11].map((pc) => phr[`n${pc}`]), [1, 1, 1, 1, 1, 1, 1]);
  assert.deepEqual([1, 3, 6, 8, 10].map((pc) => phr[`n${pc}`]), [0, 0, 0, 0, 0]);
  assert.deepEqual(vocals.strengthToTune(100), { speed: 0, humanize: 0 });
  assert.ok(vocals.strengthToTune(0).speed >= 140);
  assert.equal(vocals.tuneToStrength(vocals.strengthToTune(60).speed), 60);
  assert.equal(vocals.parseVocalStyle('Trap'), 'hard-tune');
  assert.equal(vocals.parseVocalStyle('natuerlich'), 'natürlich');
  assert.throws(() => vocals.parseVocalStyle('xyz'));
  assert.equal(vocals.parseKeyRoot('Fis'), 6);
  assert.equal(vocals.parseKeyRoot('H'), 11);
  assert.equal(vocals.parseKeyRoot('Bb'), 10);
});

test('takePasses splits loop recordings', () => {
  assert.deepEqual(vocals.takePasses(0, 300, [0, 384], 96), [{ start: 0, length: 300, offset: 0 }]);
  // starts at the loop start, runs 2.5 times through a 1-bar loop
  assert.deepEqual(vocals.takePasses(384, 960, [384, 768], 96), [
    { start: 384, length: 384, offset: 0 }, { start: 384, length: 384, offset: 384 }, { start: 384, length: 192, offset: 768 },
  ]);
  // last pass shorter than a beat is dropped
  assert.equal(vocals.takePasses(0, 384 * 2 + 20, [0, 384], 96).length, 2);
});

test('setupVocalTrack against the real store: one undo step, chain, bus, re-run replaces', () => {
  const s = () => useStudio.getState();
  s().newProject(false);
  s().setProjectKey({ root: 9, scale: 'minor' });
  const before = s().past.length;
  const r = vocals.setupVocalTrack({ style: 'hard-tune' });
  assert.equal(s().past.length, before + 1, 'one undo step');
  const p = s().project;
  const mt = p.mixer.tracks.find((t) => t.id === r.mixerTrackId);
  assert.equal(mt.name, 'Gesang');
  assert.equal(mt.armed, true);
  assert.equal(p.mixer.tracks.filter((t) => t.armed).length, 1);
  assert.deepEqual(mt.fx.map((f) => f.type), ['transient', 'eq', 'autotune', 'compressor']);
  const at = mt.fx.find((f) => f.type === 'autotune');
  assert.equal(at.params.key, 9);
  assert.equal(at.params.scale, 2);
  assert.equal(at.params.speed, 0);
  const eq = mt.fx.find((f) => f.type === 'eq');
  assert.equal(eq.params.b1On, 1);
  assert.equal(eq.params.b1Freq, 90);
  const bus = p.mixer.tracks.find((t) => t.id === r.busId);
  assert.equal(bus.name, 'Gesang FX');
  assert.deepEqual(bus.fx.map((f) => f.type), ['delay', 'reverb']);
  assert.ok(mt.sends.some((x) => x.targetId === bus.id && x.amount > 0));
  assert.equal(p.playlist.tracks.find((t) => t.id === r.playlistTrackId).name, 'Gesang');
  assert.equal(vocals.recordingPlaylistTrack(p, mt.id), r.playlistTrackId);
  assert.equal(p.mixer.tracks.length, 9, 'reuses free inserts instead of adding tracks');

  // A user effect stays, a second run replaces only the vocal chain.
  s().addFx(mt.id, 'chorus');
  const r2 = vocals.setupVocalTrack({ style: 'natürlich' });
  const mt2 = s().project.mixer.tracks.find((t) => t.id === r2.mixerTrackId);
  assert.equal(r2.mixerTrackId, r.mixerTrackId);
  assert.equal(r2.busId, r.busId);
  assert.deepEqual(mt2.fx.map((f) => f.type), ['chorus', 'transient', 'eq', 'autotune', 'compressor']);
  assert.equal(mt2.fx.find((f) => f.type === 'autotune').params.speed, 80);
  assert.equal(s().project.mixer.tracks.filter((t) => t.name === 'Gesang FX').length, 1);

  const r3 = vocals.setupVocalTrack({ style: 'aus' });
  assert.ok(!s().project.mixer.tracks.find((t) => t.id === r3.mixerTrackId).fx.some((f) => f.type === 'autotune'));

  s().undo();
  assert.ok(s().project.mixer.tracks.find((t) => t.id === r.mixerTrackId).fx.some((f) => f.type === 'autotune'));
});

test('setAutotune adds the effect after the EQ and sets strength, key and harmonies', () => {
  const s = () => useStudio.getState();
  s().newProject(false);
  const r = vocals.setupVocalTrack({ style: 'aus', key: { root: 2, scale: 'major' } });
  assert.deepEqual(s().project.key, { root: 2, scale: 'major' }, 'explicit key becomes the project key');
  const before = s().past.length;
  const { slotId, added } = vocals.setAutotune(r.mixerTrackId, { tune: vocals.strengthToTune(100), harmonies: [2, 4] });
  assert.equal(added, true);
  assert.equal(s().past.length, before + 1);
  const fx = s().project.mixer.tracks.find((t) => t.id === r.mixerTrackId).fx;
  assert.deepEqual(fx.map((f) => f.type), ['transient', 'eq', 'autotune', 'compressor']);
  const slot = fx.find((f) => f.id === slotId);
  assert.equal(slot.params.key, 2);
  assert.equal(slot.params.scale, 1);
  assert.equal(slot.params.speed, 0);
  assert.deepEqual([slot.params.h1, slot.params.h2, slot.params.h3], [2, 4, 0]);
  vocals.setAutotune(r.mixerTrackId, { key: { root: 7, scale: 'blues' } });
  const again = s().project.mixer.tracks.find((t) => t.id === r.mixerTrackId).fx.filter((f) => f.type === 'autotune');
  assert.equal(again.length, 1);
  assert.equal(again[0].params.key, 7);
  assert.equal(again[0].params.scale, 7);
  assert.equal(again[0].params.speed, 0, 'strength unchanged');
});

test('project key: set, save and load, old files', () => {
  const s = () => useStudio.getState();
  s().newProject(false);
  assert.equal(s().project.key, null);
  s().setProjectKey({ root: 14, scale: 'dorian' });
  assert.deepEqual(s().project.key, { root: 2, scale: 'dorian' });
  s().setProjectKey({ root: 3, scale: 'nope' });
  assert.deepEqual(s().project.key, { root: 2, scale: 'dorian' }, 'invalid input ignored');
  const back = parseProject(serializeProject(s().project));
  assert.deepEqual(back.key, { root: 2, scale: 'dorian' });
  const raw = JSON.parse(serializeProject(s().project));
  delete raw.key;
  assert.equal(parseProject(JSON.stringify(raw)).key, null);
  raw.key = { root: 'x', scale: 'minor' };
  assert.equal(parseProject(JSON.stringify(raw)).key, null);
  s().setProjectKey(null);
  assert.equal(s().project.key, null);
});

test('AI tools: set_project_key, setup_vocals, set_autotune, get_project', async () => {
  const { getTool } = await import('../src/lib/ai/tools/index.ts');
  useStudio.getState().newProject(false);
  const keyTool = getTool('set_project_key');
  assert.match(String(await keyTool.run({ root: 'F#', scale: 'minor' })), /F# Moll/);
  assert.deepEqual(useStudio.getState().project.key, { root: 6, scale: 'minor' });
  await assert.rejects(async () => keyTool.run({ root: 'X', scale: 'minor' }));
  const out = String(await getTool('setup_vocals').run({ style: 'hard-tune', key: null, scale: null, track_name: null }));
  assert.match(out, /Gesangsspur eingerichtet/);
  const tune = String(await getTool('set_autotune').run({ track: null, style: null, strength: 60, retune_ms: null, key: null, scale: null, harmonies: [2] }));
  assert.match(tune, /Autotune/);
  assert.match(String(await getTool('get_project').run({})), /Tonart F# Moll/);
});
