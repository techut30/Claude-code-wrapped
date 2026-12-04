import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadArchetypes, rankArchetypes } from '../src/personality/match.mjs';
import { SIGNAL_KEYS } from '../src/personality/signal-keys.mjs';

const archetypes = loadArchetypes();

test('there are exactly 50 archetypes with unique ids and names', () => {
  assert.equal(archetypes.length, 50);
  assert.equal(new Set(archetypes.map((a) => a.id)).size, 50);
  assert.equal(new Set(archetypes.map((a) => a.name)).size, 50);
});

test('every archetype has complete copy and valid weights', () => {
  const required = ['id', 'name', 'family', 'tagline', 'description', 'strengths', 'blindSpots', 'superpower', 'growthTip', 'nextChapter', 'famousVibe', 'palette', 'weights'];
  for (const a of archetypes) {
    for (const f of required) assert.ok(a[f] !== undefined && a[f] !== '', `${a.id} is missing ${f}`);
    assert.equal(a.strengths.length, 3, `${a.id} strengths`);
    assert.equal(a.blindSpots.length, 2, `${a.id} blindSpots`);
    assert.equal(a.palette.length, 2, `${a.id} palette`);
    const words = a.description.split(/\s+/).length;
    assert.ok(words >= 90 && words <= 200, `${a.id} description has ${words} words`);
    const keys = Object.keys(a.weights);
    assert.ok(keys.length >= 4 && keys.length <= 9, `${a.id} has ${keys.length} weights`);
    for (const [k, v] of Object.entries(a.weights)) {
      assert.ok(SIGNAL_KEYS.includes(k), `${a.id} uses unknown signal ${k}`);
      assert.ok(v >= -1 && v <= 1 && v !== 0, `${a.id}.${k} = ${v}`);
    }
  }
});

test('reachability: each archetype ranks #1 for a person shaped exactly like it', () => {
  for (const a of archetypes) {
    const signals = {};
    for (const [k, w] of Object.entries(a.weights)) signals[k] = 0.5 + 0.5 * w;
    const top = rankArchetypes(signals, archetypes)[0];
    assert.equal(top.id, a.id, `${a.id} is beaten by ${top.id}`);
  }
});

test('robust reachability: noisy people shaped like each type still land on it', () => {
  // Each simulated person leans toward one archetype but has random noise on all 56 signals.
  let seed = 7;
  const rand = () => ((seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296);
  const TRIALS = 40;
  const weak = [];
  for (const a of archetypes) {
    let first = 0;
    let top3 = 0;
    for (let t = 0; t < TRIALS; t++) {
      const s = {};
      for (const k of SIGNAL_KEYS) s[k] = Math.min(1, Math.max(0, 0.5 + 0.4 * (a.weights[k] ?? 0) + (rand() - 0.5) * 0.3));
      const ranked = rankArchetypes(s, archetypes);
      if (ranked[0].id === a.id) first++;
      if (ranked.slice(0, 3).some((r) => r.id === a.id)) top3++;
    }
    if (first / TRIALS < 0.6 || top3 / TRIALS < 0.9) weak.push(`${a.id} #1 ${first}/${TRIALS}, top3 ${top3}/${TRIALS}`);
  }
  assert.deepEqual(weak, [], `archetypes that are hard to reach: ${weak.join('; ')}`);
});

test('no two archetypes are near-duplicates (cosine < 0.8)', () => {
  const vec = (a) => SIGNAL_KEYS.map((k) => a.weights[k] ?? 0);
  const cos = (x, y) => {
    let d = 0, nx = 0, ny = 0;
    for (let i = 0; i < x.length; i++) { d += x[i] * y[i]; nx += x[i] ** 2; ny += y[i] ** 2; }
    return d / Math.sqrt(nx * ny);
  };
  for (let i = 0; i < archetypes.length; i++) {
    for (let j = i + 1; j < archetypes.length; j++) {
      const s = cos(vec(archetypes[i]), vec(archetypes[j]));
      assert.ok(s < 0.8, `${archetypes[i].id} ~ ${archetypes[j].id} (cos ${s.toFixed(2)})`);
    }
  }
});

test('balance: across 10k random people no archetype wins >6% or never', () => {
  let seed = 42;
  const rand = () => ((seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296);
  const wins = Object.fromEntries(archetypes.map((a) => [a.id, 0]));
  const N = 10000;
  for (let n = 0; n < N; n++) {
    const s = {};
    for (const k of SIGNAL_KEYS) s[k] = rand();
    wins[rankArchetypes(s, archetypes)[0].id]++;
  }
  for (const [id, w] of Object.entries(wins)) {
    assert.ok(w > 0, `${id} never wins`);
    assert.ok(w / N <= 0.06, `${id} wins ${(100 * w / N).toFixed(1)}%`);
  }
});
