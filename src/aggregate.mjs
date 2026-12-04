// Collect every source, derive facts, signals, personality, moments, trajectory and coaching.
import fs from 'node:fs';
import path from 'node:path';
import { claudeDir as defaultClaudeDir, claudeJsonPath, wrappedHome, projectName } from './util.mjs';
import { loadHistory } from './sources/history.mjs';
import { scanTranscripts } from './sources/transcripts.mjs';
import { loadStatsCache } from './sources/statsCache.mjs';
import { loadClaudeConfig } from './sources/claudeConfig.mjs';
import { loadLedger, mergeSessions } from './sources/ledger.mjs';
import { inspectProjects } from './sources/projects.mjs';
import { annotatePrompts, computeFacts } from './facts.mjs';
import { computeSignals, signalValues } from './signals.mjs';
import { computeMoments } from './moments.mjs';
import { computeTrajectory } from './trajectory.mjs';
import { coach } from './coach/rules.mjs';
import { rankArchetypes, loadArchetypes } from './personality/match.mjs';
import { computeBadges } from './personality/badges.mjs';

export const SCHEMA_VERSION = 1;

export async function collect(window, opts = {}) {
  const cdir = defaultClaudeDir(opts);
  const home = wrappedHome(opts);
  const log = opts.log || (() => {});

  log('Reading prompt history…');
  const history = await loadHistory(cdir, window);
  annotatePrompts(history.prompts);

  log('Scanning recent transcripts (this is the slow part)…');
  const transcripts = await scanTranscripts(cdir, window, { onProgress: opts.onProgress });
  const ledgerSessions = await loadLedger(home, window);
  const sessions = mergeSessions(transcripts.sessions, ledgerSessions);

  const statsCache = loadStatsCache(cdir, window);
  const config = loadClaudeConfig(cdir, claudeJsonPath(opts));
  let plansCount = 0;
  try {
    plansCount = fs.readdirSync(path.join(cdir, 'plans')).filter((f) => f.endsWith('.md')).length;
  } catch {}

  // Top projects by prompt count, checked for CLAUDE.md etc.
  const counts = {};
  for (const p of history.prompts) if (p.project) counts[p.project] = (counts[p.project] || 0) + 1;
  const topPaths = Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([p]) => p);
  const projectChecks = inspectProjects(topPaths).map((c) => ({ ...c, name: projectName(c.path) }));

  return { window, history, transcripts, ledgerSessions, sessions, statsCache, config, plansCount, projectChecks };
}

export function derive(raw, { refine = null, redact = false } = {}) {
  const facts = computeFacts(raw);
  // Redact names before any evidence text is generated; paths stay until moments are computed.
  if (redact) {
    const alias = new Map(facts.projects.flatMap((p, i) => (p.paths || [p.path]).map((pp) => [pp, `Project ${String.fromCharCode(65 + (i % 26))}`])));
    facts.projects = facts.projects.map((p) => ({ ...p, name: alias.get(p.path) }));
    facts.projectChecks = facts.projectChecks.map((p) => ({ ...p, name: alias.get(p.path) || 'a project' }));
    facts.newProjects = facts.newProjects.map((p) => ({ ...p, name: null }));
    facts.recent.titles = [];
    if (facts.busiestDay) facts.busiestDay.topProject = null;
    if (facts.sessionStats.biggest) facts.sessionStats.biggest.project = null;
    if (facts.style.longestPrompt) facts.style.longestPrompt.project = null;
  }
  const signals = computeSignals(facts, refine);
  const moments = computeMoments(raw.history.prompts, facts, { redact });
  const trajectory = computeTrajectory(raw.history.prompts, facts, raw.config);
  if (redact) trajectory.risingProjects = trajectory.risingProjects.map((p) => ({ ...p, name: null }));
  const personality = personalityFrom(signals);
  const coaching = coach(facts, signals, moments);
  for (const p of facts.projects) {
    delete p.path;
    delete p.paths;
  }
  for (const p of facts.projectChecks) delete p.path;
  return {
    schema: SCHEMA_VERSION,
    generatedAt: new Date().toISOString(),
    redacted: redact,
    refined: Boolean(refine),
    facts,
    signals,
    personality,
    moments,
    trajectory,
    coaching,
  };
}

export function personalityFrom(signals) {
  const archetypes = loadArchetypes();
  const ranked = rankArchetypes(signalValues(signals), archetypes);
  const byId = Object.fromEntries(archetypes.map((a) => [a.id, a]));
  const explain = (r) => ({
    ...byId[r.id],
    percent: r.percent,
    cos: +r.cos.toFixed(4),
    because: r.contributions
      .filter((c) => c.part > 0 && signals[c.key]?.evidence)
      .slice(0, 3)
      .map((c) => ({ signal: c.key, evidence: signals[c.key].evidence })),
  });
  return {
    primary: explain(ranked[0]),
    runnersUp: ranked.slice(1, 3).map(explain),
    ranking: ranked.map((r) => ({ id: r.id, name: r.name, family: r.family, percent: r.percent, cos: +r.cos.toFixed(4) })),
    badges: computeBadges(signals),
  };
}
