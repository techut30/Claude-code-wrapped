// Archetype matching: cosine similarity between the person's centered signal vector
// and each archetype's sparse weight vector. Deterministic and explainable.
import fs from 'node:fs';
import { SIGNAL_KEYS } from './signal-keys.mjs';

const ARCHETYPES_URL = new URL('./archetypes.json', import.meta.url);

export function loadArchetypes() {
  return JSON.parse(fs.readFileSync(ARCHETYPES_URL, 'utf8')).archetypes;
}

// signals: { key: number in 0..1 } (missing keys count as 0.5, i.e. neutral)
export function centered(signals) {
  const c = {};
  for (const k of SIGNAL_KEYS) c[k] = (signals[k] ?? 0.5) - 0.5;
  return c;
}

function norm(vec) {
  let s = 0;
  for (const v of Object.values(vec)) s += v * v;
  return Math.sqrt(s);
}

export function scoreArchetype(arch, c, cNorm) {
  const w = arch.weights;
  const wNorm = norm(w);
  if (!wNorm || !cNorm) return { cos: 0, contributions: [] };
  let dot = 0;
  const contributions = [];
  for (const [k, wk] of Object.entries(w)) {
    const part = wk * (c[k] ?? 0);
    dot += part;
    contributions.push({ key: k, weight: wk, value: (c[k] ?? 0) + 0.5, part });
  }
  contributions.sort((a, b) => b.part - a.part);
  return { cos: dot / (wNorm * cNorm), contributions };
}

// Friendly match percentage. cos 0 -> 50%, 0.4 -> 82%, 0.6 -> 91%, 1 -> 99%.
export function toPercent(cos) {
  const p = 50 + 49 * Math.tanh(cos * 2.2);
  return Math.max(1, Math.min(99, Math.round(p)));
}

export function rankArchetypes(signals, archetypes = loadArchetypes()) {
  const c = centered(signals);
  const cNorm = norm(c);
  const ranked = archetypes.map((a) => {
    const { cos, contributions } = scoreArchetype(a, c, cNorm);
    return { id: a.id, name: a.name, family: a.family, cos, percent: toPercent(cos), contributions };
  });
  // Deterministic tie-break by id.
  ranked.sort((a, b) => b.cos - a.cos || a.id.localeCompare(b.id));
  return ranked;
}
