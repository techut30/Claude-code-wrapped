// Injects the data into the self-contained template. The page builds every element with
// createElement/textContent, so prompt text can never become markup.
import fs from 'node:fs';

const TEMPLATE_URL = new URL('./template.html', import.meta.url);

// Applies the narrative's hide lists to the data itself, so hidden items are not in the file at all.
function applyHides(w, narrative) {
  const hide = new Set(narrative.hideMoments || []);
  const words = new Set((narrative.hideWords || []).map((x) => x.toLowerCase()));
  const moments = { ...w.moments };
  for (const k of hide) moments[k] = Array.isArray(moments[k]) ? [] : null;
  if (words.size) {
    const hit = (s) => String(s || '').toLowerCase().split(/[^\p{L}\p{N}'-]+/u).some((t) => words.has(t));
    moments.wordsOfYear = (moments.wordsOfYear || []).filter((x) => !words.has(x.word.toLowerCase()));
    if (moments.signaturePhrase && hit(moments.signaturePhrase.phrase)) moments.signaturePhrase = null;
    moments.repeated = (moments.repeated || []).filter((r) => !hit(r.text));
    for (const k of ['first', 'latestNight']) if (moments[k] && hit(moments[k].text)) moments[k] = null;
    moments.recentTitles = (moments.recentTitles || []).filter((t) => !hit(t));
  }
  const facts = { ...w.facts, recent: { ...w.facts.recent } };
  if (hide.has('recentTitles')) facts.recent.titles = [];
  else if (words.size) facts.recent.titles = (facts.recent.titles || []).filter((t) => !String(t.title).toLowerCase().split(/\W+/).some((x) => words.has(x)));
  return { moments, facts };
}

export function pageData(w, narrative) {
  const { moments, facts } = applyHides(w, narrative);
  return {
    schema: w.schema,
    generatedAt: w.generatedAt,
    redacted: w.redacted,
    refined: w.refined,
    facts,
    signals: Object.fromEntries(Object.entries(w.signals).map(([k, v]) => [k, { value: +v.value.toFixed(3), evidence: v.evidence }])),
    personality: { ...w.personality, ranking: w.personality.ranking.slice(0, 10) },
    moments,
    trajectory: w.trajectory,
    // The hide lists have already been applied above; the word list itself must not ship in the page.
    narrative: { ...narrative, hideWords: [] },
  };
}

export function renderHtml(w, narrative) {
  const template = fs.readFileSync(TEMPLATE_URL, 'utf8');
  // Escape characters that could end the <script> block or break JS string parsing.
  const json = JSON.stringify(pageData(w, narrative))
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(new RegExp(String.fromCharCode(0x2028), 'g'), '\\u2028')
    .replace(new RegExp(String.fromCharCode(0x2029), 'g'), '\\u2029');
  const title = `My ${w.facts.window.label} in Claude Code`;
  // Function replacers: a "$&" inside a prompt must not be treated as a replacement pattern.
  return template.replace('__TITLE__', () => title).replace('"__WRAPPED_DATA__"', () => json);
}
