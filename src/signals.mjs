// Facts -> 56 normalized signals (0..1, 0.5 = typical user), each with a human evidence string.
// Midpoints are hand-set reference values for a typical Claude Code user; see README "How scoring works".
import { TOPICS } from './lexicon.mjs';
import { TOPIC_KEYS } from './personality/signal-keys.mjs';
import { logistic, median, fmtInt } from './util.mjs';

const pct = (x) => `${Math.round(x * 100)}%`;
const label = (key) => key.replace(/^t_/, '');

export function computeSignals(facts, refine = null) {
  const S = {};
  const set = (key, value, evidence, raw = null) => {
    S[key] = { value: Math.max(0, Math.min(1, value)), evidence, raw };
  };
  const t = facts.totals;
  const n = Math.max(1, t.prompts);

  // Rhythm
  const h = facts.hours;
  const nightN = [22, 23, 0, 1, 2, 3].reduce((a, i) => a + h[i], 0);
  const earlyN = [5, 6, 7, 8].reduce((a, i) => a + h[i], 0);
  const weekendN = facts.weekdays[0] + facts.weekdays[6];
  set('night', logistic(nightN / n, 0.15, 0.06), `${pct(nightN / n)} of your prompts arrived between 10pm and 4am`, nightN / n);
  set('early', logistic(earlyN / n, 0.08, 0.04), `${pct(earlyN / n)} of your prompts came before 9am`, earlyN / n);
  set('weekend', logistic(weekendN / n, 0.2, 0.06), `${pct(weekendN / n)} of your prompts were on weekends`, weekendN / n);

  const dayCounts = Object.values(facts.daily);
  const mean = dayCounts.reduce((a, b) => a + b, 0) / Math.max(1, dayCounts.length);
  const sd = Math.sqrt(dayCounts.reduce((a, b) => a + (b - mean) ** 2, 0) / Math.max(1, dayCounts.length));
  const cv = mean ? sd / mean : 0;
  set('burst', logistic(cv, 1.0, 0.3), `your biggest day had ${facts.busiestDay?.prompts ?? 0} prompts; a typical active day had ${Math.round(median(dayCounts))}`, cv);
  set('streak', logistic(facts.streak.longest, 7, 3), `your longest streak was ${facts.streak.longest} days in a row`, facts.streak.longest);
  const span = facts.coverage.history ? Math.max(1, Math.round((facts.window.to - Math.max(facts.window.from, facts.coverage.history.from)) / 86400000)) : facts.window.days;
  const consistency = t.activeDays / span;
  set('consistency', logistic(consistency, 0.35, 0.12), `you showed up on ${t.activeDays} of ${span} days`, consistency);
  set('marathon', logistic(facts.sessionStats.medianPrompts, 6, 3), `a typical session ran ${Math.round(facts.sessionStats.medianPrompts)} prompts`, facts.sessionStats.medianPrompts);
  const realProjects = facts.projects.filter((p) => p.prompts >= 5).length;
  set('breadth', logistic(realProjects, 5, 2), `you worked across ${realProjects} projects with 5+ prompts each`, realProjects);
  const top = facts.projects[0];
  const focus = top ? top.prompts / n : 0;
  set('focus', logistic(focus, 0.35, 0.12), top ? `${pct(focus)} of your prompts went to ${top.name}` : 'no projects yet', focus);
  const months = Math.max(1, facts.window.days / 30.4);
  const newPerMonth = facts.newProjects.length / months;
  set('novelty', logistic(newPerMonth, 0.8, 0.4), `you started ${facts.newProjects.length} new projects (3+ prompts each)`, newPerMonth);

  // Style
  const st = facts.style;
  set('verbose', logistic(st.medianWords, 16, 7), `a typical prompt of yours is ${Math.round(st.medianWords)} words`, st.medianWords);
  set('questions', logistic(st.questionShare, 0.25, 0.08), `${pct(st.questionShare)} of your prompts were questions`, st.questionShare);
  set('commands', logistic(st.commandShare, 0.3, 0.1), `${pct(st.commandShare)} of your prompts opened with a direct instruction`, st.commandShare);
  set('polite', logistic(st.politeShare, 0.08, 0.04), `you said please ${st.pleaseCount} times and thanks ${st.thanksCount} times`, st.politeShare);
  const slashShare = t.slashCommands / n;
  set('slash', logistic(slashShare, 0.08, 0.04), `you ran ${t.slashCommands} slash commands`, slashShare);
  set('paste', logistic(st.pasteShare, 0.06, 0.03), `you pasted logs, docs or images into ${st.pastedPrompts} prompts`, st.pasteShare);
  const planTools = facts.recent.toolCats.plan;
  const planScore = Math.max(logistic(st.planShare, 0.05, 0.02), planTools ? logistic(planTools / Math.max(1, facts.recent.sessions), 0.3, 0.15) : 0);
  set('planning', planScore, `${Math.round(st.planShare * t.nonSlashPrompts)} prompts about plans, specs or roadmaps${planTools ? ` and ${planTools} plan-mode moves recently` : ''}`, st.planShare);
  set('iteration', logistic(st.iterationShare, 0.1, 0.04), `${pct(st.iterationShare)} of your prompts were quick follow-ups like "now…" or "still…"`, st.iterationShare);

  // Tools (recent transcripts; neutral when there is no recent data)
  const r = facts.recent;
  const calls = r.toolCalls;
  const tool = (key, count, mid, spread, text) => {
    if (calls < 30) set(key, 0.5, null, null);
    else set(key, logistic(count / calls, mid, spread), text(count, count / calls), count / calls);
  };
  tool('build', r.toolCats.build, 0.15, 0.06, (c, s) => `${pct(s)} of Claude's recent tool calls wrote or edited your files (${fmtInt(c)})`);
  tool('read', r.toolCats.read, 0.22, 0.08, (c, s) => `${pct(s)} of Claude's recent tool calls read or searched code`);
  tool('shell', r.toolCats.shell, 0.35, 0.12, (c, s) => `${pct(s)} of Claude's recent tool calls ran shell commands (${fmtInt(c)})`);
  tool('web', r.toolCats.web, 0.05, 0.03, (c, s) => `Claude searched or fetched the web ${fmtInt(c)} times for you recently`);
  const delegateRaw = r.toolCats.delegate + r.subagentRuns;
  if (calls < 30) set('delegate', 0.5, null);
  else set('delegate', logistic(delegateRaw / Math.max(1, r.sessions), 1.5, 1.0), `${fmtInt(r.subagentRuns)} subagent runs across ${r.sessions} recent sessions`, delegateRaw / Math.max(1, r.sessions));
  const mcpCalls = r.toolCats.mcp;
  const connectorsN = facts.connectors.everConnected.length + facts.connectors.configured.length;
  const mcpScore = 0.5 * (calls >= 30 ? logistic(mcpCalls / calls, 0.02, 0.012) : 0.5) + 0.5 * logistic(connectorsN, 3, 1.5);
  set('mcp', mcpScore, `${connectorsN} connectors set up, ${fmtInt(mcpCalls)} MCP calls recently`, mcpCalls);
  // Lifetime counters already include recent Skill tool calls; only fall back to the tool count.
  const skillRuns = facts.skills.total || r.toolCats.skill;
  set('skills', logistic(skillRuns, 15, 8), `you ran skills ${fmtInt(skillRuns)} times (${facts.skills.distinct} different ones)`, skillRuns);

  // Topics: share vs a typical user's baseline, then centered on this person's own median topic
  // intensity (long prompts hit more lexicons). Optionally blended with Claude's read of the prompts.
  const ratio = (key) => ((facts.topics[key]?.share ?? 0) + 0.002) / (TOPICS[key]?.base ?? 0.02);
  const ratios = TOPIC_KEYS.map(ratio).sort((a, b) => a - b);
  const medRatio = Math.max(0.25, ratios[Math.floor(ratios.length / 2)] || 1);
  for (const key of TOPIC_KEYS) {
    const tp = facts.topics[key];
    const lex = tp ? logistic(Math.log2(ratio(key) / medRatio), 0, 0.9) : 0.5;
    const ref = refine?.topics?.[key.replace(/^t_/, '')] ?? refine?.topics?.[key];
    const value = typeof ref === 'number' ? 0.5 * lex + 0.5 * Math.max(0, Math.min(1, ref)) : lex;
    const words = tp?.words?.length ? ` (${tp.words.slice(0, 3).join(', ')})` : '';
    set(key, value, tp?.count ? `${fmtInt(tp.count)} prompts about ${label(key)}${words}` : `barely touched ${label(key)}`, tp?.share ?? 0);
  }
  return S;
}

export const signalValues = (S) => Object.fromEntries(Object.entries(S).map(([k, v]) => [k, v.value]));
