// The personal bits: your first prompt, your 3am prompt, your words, your chapters, your comebacks.
import os from 'node:os';
import { STOPWORDS, TOPICS } from './lexicon.mjs';
import { topN, inc, truncate, projectName, samePath, DAY_MS, MONTHS } from './util.mjs';

// URLs and file paths are not words: drop them before counting.
export const stripRefs = (s) => s.replace(/https?:\/\/\S+/gi, ' ').replace(/(?:\b[a-z]:)?(?:[\w.@~-]*\\)+[\w.@-]*/gi, ' ').replace(/(?:~|\.{0,2})?\/?(?:[\w.@-]+\/)+[\w.@-]*/g, ' ').replace(/\b[\w.-]+\.(?:com|io|co|ai|dev|app|org|net|json|md|ts|tsx|js|py|html|css)\b/gi, ' ');
const normalize = (s) => stripRefs(s).toLowerCase().replace(/[^\p{L}\p{N}\s']/gu, ' ').replace(/\s+/g, ' ').trim();
const tokens = (s) => normalize(s).split(' ').filter(Boolean);
const isWordy = (w) => w.length >= 3 && !STOPWORDS.has(w) && !/^\d+$/.test(w) && !/^[0-9a-f]{8,}$/.test(w);

function fmtTime(ts) {
  const d = new Date(ts);
  const h = d.getHours();
  const m = String(d.getMinutes()).padStart(2, '0');
  return `${((h + 11) % 12) + 1}:${m} ${h < 12 ? 'AM' : 'PM'}`;
}

export function computeMoments(prompts, facts, { redact = false } = {}) {
  const ns = prompts.filter((p) => !p.isSlash && p.text.trim());
  const proj = (p) => (redact ? null : projectName(p));
  const textOf = (p, n = 160) => truncate(p.text, n);

  const first = ns[0] ? { text: textOf(ns[0]), date: ns[0].date, time: fmtTime(ns[0].ts), project: proj(ns[0].project) } : null;

  // Latest-night prompt: 10pm..4:59am, latest wins (1am beats 11pm).
  const lateness = (p) => (p.hour >= 22 ? p.hour - 22 : p.hour < 5 ? p.hour + 2 : -1) * 60 + new Date(p.ts).getMinutes();
  const night = ns.filter((p) => p.hour >= 22 || p.hour < 5).sort((a, b) => lateness(b) - lateness(a))[0];
  const latestNight = night ? { text: textOf(night), date: night.date, time: fmtTime(night.ts), project: proj(night.project) } : null;

  // Most repeated prompts
  const rep = {};
  const repSample = {};
  for (const p of ns) {
    const k = normalize(p.text);
    if (!k || k.length > 80) continue;
    inc(rep, k);
    repSample[k] = repSample[k] || p.text.trim();
  }
  const repeated = topN(rep, 5)
    .filter((x) => x.count >= 3)
    .map((x) => ({ text: truncate(repSample[x.name], 80), count: x.count }));

  // Words of the year: document frequency of distinctive words.
  const df = {};
  const projNames = new Set(facts.projects.map((p) => normalize(projectName(p.path || p.name))));
  for (const p of ns) {
    const seen = new Set(tokens(p.text).filter(isWordy));
    for (const w of seen) inc(df, w);
  }
  const wordsOfYear = topN(df, 30)
    .filter((x) => !(redact && projNames.has(x.name)))
    .slice(0, 12)
    .map((x) => ({ word: x.name, prompts: x.count }));

  // Signature phrase: the most repeated 2-3 word phrase used on 3+ different days.
  const grams = {};
  const gramDays = {};
  for (const p of ns) {
    const tk = tokens(p.text);
    const seen = new Set();
    for (let n = 2; n <= 3; n++) {
      for (let i = 0; i + n <= tk.length; i++) {
        const g = tk.slice(i, i + n);
        if (g.filter(isWordy).length < 1 || STOPWORDS.has(g[0]) && STOPWORDS.has(g[n - 1])) continue;
        seen.add(g.join(' '));
      }
    }
    for (const g of seen) {
      inc(grams, g);
      (gramDays[g] = gramDays[g] || new Set()).add(p.date);
    }
  }
  const phrase = Object.entries(grams)
    .filter(([g, c]) => c >= 4 && gramDays[g].size >= 3)
    .sort((a, b) => b[1] * (b[0].split(' ').length === 3 ? 1.3 : 1) - a[1] * (a[0].split(' ').length === 3 ? 1.3 : 1))[0];
  const signaturePhrase = phrase ? { phrase: phrase[0], count: phrase[1], days: gramDays[phrase[0]].size } : null;

  // Chapters: one per active month.
  const byMonth = {};
  for (const p of prompts) (byMonth[p.month] = byMonth[p.month] || []).push(p);
  const chapters = Object.keys(byMonth)
    .sort()
    .map((m) => {
      const list = byMonth[m];
      const pc = {};
      const tc = {};
      for (const p of list) {
        inc(pc, projectName(p.project));
        for (const k of Object.keys(p.hits)) inc(tc, k);
      }
      // Topic that is most over-represented vs its baseline this month.
      const topic = Object.entries(tc)
        .map(([k, c]) => [k, c / list.length / (TOPICS[k]?.base || 0.02)])
        .sort((a, b) => b[1] - a[1])[0];
      const [y, mm] = m.split('-').map(Number);
      return {
        month: m,
        label: `${MONTHS[mm - 1]} ${y}`,
        prompts: list.length,
        topProject: redact ? null : topN(pc, 1)[0]?.name || null,
        topics: Object.entries(tc).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k]) => k.replace(/^t_/, '')),
        standoutTopic: topic ? topic[0].replace(/^t_/, '') : null,
      };
    })
    .filter((c) => c.prompts >= 5);

  // Dropped and comeback projects. A folder and its subfolders count as one project family, so moving
  // from "app" into "app/dashboard" is not "dropping" app.
  // Generic container folders (home, Desktop, a drive root) do not make their children one project.
  const slash = (p) => String(p || '').replace(/\\/g, '/');
  const isContainer = (p) => {
    const parts = slash(p).split('/').filter(Boolean);
    if (samePath(p, os.homedir())) return true;
    // On Windows the drive is not a folder: "D:\\app" is a project, but "D:\\" and "C:\\Users\\name" are not.
    if (/^[a-z]:$/i.test(parts[0] || '')) { if (parts.length <= 1 || (/^users$/i.test(parts[1]) && parts.length <= 3)) return true; }
    else if (parts.length <= 2) return true;
    return /\/(desktop|downloads|documents|projects|dev|code|src|repos|workspace|github)$/i.test(slash(p));
  };
  const related = (a, b) => {
    const [x, y] = [slash(a), slash(b)];
    return x === y || (x.startsWith(y + '/') && !isContainer(b)) || (y.startsWith(x + '/') && !isContainer(a));
  };
  const projDays = {};
  for (const p of prompts) (projDays[p.project] = projDays[p.project] || new Set()).add(Date.parse(p.date + 'T12:00:00'));
  const familyDays = (path) => [...new Set(Object.entries(projDays).filter(([k]) => related(k, path)).flatMap(([, v]) => [...v]))].sort((a, b) => a - b);
  let dropped = null;
  let comeback = null;
  for (const pr of facts.projects) {
    if (!pr.path || isContainer(pr.path)) continue;
    const paths = pr.paths || [pr.path];
    const fam = [...new Set(paths.flatMap((pp) => familyDays(pp)))].sort((a, b) => a - b);
    const famLast = fam[fam.length - 1] ?? pr.lastTs;
    if (pr.prompts >= 15 && famLast < facts.window.to - 60 * DAY_MS && (!dropped || pr.prompts > dropped.prompts)) {
      dropped = { name: redact ? null : pr.name, prompts: pr.prompts, lastDate: new Date(pr.lastTs).toISOString().slice(0, 10) };
    }
    for (let i = 1; i < fam.length; i++) {
      const gap = Math.round((fam[i] - fam[i - 1]) / DAY_MS);
      const after = prompts.filter((p) => paths.some((pp) => related(p.project, pp)) && Date.parse(p.date + 'T12:00:00') >= fam[i]).length;
      if (gap >= 30 && after >= 20 && (!comeback || gap > comeback.gapDays)) {
        comeback = { name: redact ? null : pr.name, gapDays: gap, returnedOn: new Date(fam[i]).toISOString().slice(0, 10), promptsAfter: after };
      }
    }
  }

  const peakHour = facts.hours.indexOf(Math.max(...facts.hours));
  const peakWeekday = facts.weekdays.indexOf(Math.max(...facts.weekdays));
  const capsPrompts = ns.filter((p) => p.words >= 3 && /[A-Z]{4,}/.test(p.text) && p.text === p.text.toUpperCase()).length;

  return {
    first,
    latestNight,
    repeated,
    wordsOfYear,
    signaturePhrase,
    chapters,
    dropped,
    comeback,
    peakHour,
    peakWeekday,
    capsPrompts,
    recentTitles: redact ? [] : facts.recent.titles.slice(0, 12).map((t) => t.title),
  };
}
