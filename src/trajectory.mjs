// Where the person is heading: what grew in the last 90 days compared with the rest of the window.
import { TOPICS, CONNECTOR_MENTIONS } from './lexicon.mjs';
import { inc, topN, projectName, DAY_MS } from './util.mjs';

const RECENT_DAYS = 90;

export function computeTrajectory(prompts, facts, config) {
  const cut = facts.window.to - RECENT_DAYS * DAY_MS;
  const ns = prompts.filter((p) => !p.isSlash);
  const recent = ns.filter((p) => p.ts >= cut);
  const earlier = ns.filter((p) => p.ts < cut);
  const hasHistory = earlier.length >= 30 && recent.length >= 30;

  const countTopics = (list) => {
    const c = {};
    for (const p of list) for (const k of Object.keys(p.hits)) inc(c, k);
    return c;
  };
  const rc = countTopics(recent);
  const ec = countTopics(earlier);
  const topicTrend = Object.keys(TOPICS).map((k) => {
    const rs = (rc[k] || 0) / Math.max(1, recent.length);
    const es = (ec[k] || 0) / Math.max(1, earlier.length);
    return { topic: k.replace(/^t_/, ''), recentShare: rs, earlierShare: es, recentCount: rc[k] || 0, earlierCount: ec[k] || 0, ratio: (rs + 0.003) / (es + 0.003) };
  });
  const rising = hasHistory
    ? topicTrend.filter((t) => t.ratio >= 1.5 && t.recentCount >= 8).sort((a, b) => b.ratio * b.recentShare - a.ratio * a.recentShare).slice(0, 5)
    : topicTrend.filter((t) => t.recentCount >= 8).sort((a, b) => b.recentShare / (TOPICS['t_' + b.topic]?.base || 0.02) - a.recentShare / (TOPICS['t_' + a.topic]?.base || 0.02)).slice(0, 5);
  const falling = hasHistory ? topicTrend.filter((t) => t.ratio <= 0.6 && t.earlierCount >= 10).sort((a, b) => a.ratio - b.ratio).slice(0, 3) : [];

  // Projects that are new or growing in the recent window.
  const rp = {};
  const ep = {};
  for (const p of recent) inc(rp, p.project);
  for (const p of earlier) inc(ep, p.project);
  const risingProjects = Object.entries(rp)
    .filter(([path, c]) => c >= 15 && c / Math.max(1, recent.length) > 1.5 * ((ep[path] || 0) / Math.max(1, earlier.length)))
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([path, c]) => ({ name: projectName(path), recentPrompts: c, isNew: !ep[path] }));

  // Connector mentions trend
  const cm = (list) => {
    const c = {};
    for (const p of list) for (const [name, re] of Object.entries(CONNECTOR_MENTIONS)) if (re.test(p.text)) inc(c, name);
    return c;
  };
  const rcm = cm(recent);
  const ecm = cm(earlier);
  const risingConnectors = Object.entries(rcm)
    .filter(([n, c]) => c >= 3 && c / Math.max(1, recent.length) > 1.5 * ((ecm[n] || 0) / Math.max(1, earlier.length)))
    .map(([name, c]) => ({ name, recentMentions: c, earlierMentions: ecm[name] || 0 }))
    .sort((a, b) => b.recentMentions - a.recentMentions)
    .slice(0, 3);

  const recentSkills = Object.entries(config.skillUsage)
    .filter(([, v]) => v.lastUsedAt && v.lastUsedAt >= cut)
    .sort((a, b) => b[1].lastUsedAt - a[1].lastUsedAt)
    .slice(0, 6)
    .map(([name, v]) => ({ name, count: v.count }));

  // Monthly share series for the person's top 5 topics (for the chapters chart).
  const topTopics = topN(Object.fromEntries(Object.entries(facts.topics).map(([k, v]) => [k, v.count])), 5).map((x) => x.name);
  const byMonth = {};
  for (const p of ns) {
    const m = (byMonth[p.month] = byMonth[p.month] || { n: 0 });
    m.n++;
    for (const k of Object.keys(p.hits)) if (topTopics.includes(k)) inc(m, k);
  }
  const series = Object.keys(byMonth)
    .sort()
    .map((month) => ({ month, ...Object.fromEntries(topTopics.map((k) => [k.replace(/^t_/, ''), +((byMonth[month][k] || 0) / byMonth[month].n).toFixed(3)])) }));

  return {
    recentDays: RECENT_DAYS,
    comparable: hasHistory,
    recentPrompts: recent.length,
    earlierPrompts: earlier.length,
    rising,
    falling,
    risingProjects,
    risingConnectors,
    recentSkills,
    series,
  };
}
