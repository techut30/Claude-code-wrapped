// Turns raw sources into plain facts (counts, distributions, rankings). No scoring here.
import { topicHits, CONNECTOR_MENTIONS, TOPICS } from './lexicon.mjs';
import { dateKey, monthKey, median, topN, inc, truncate, projectName, DAY_MS } from './util.mjs';

const QUESTION_START = /^(what|why|how|can|could|is|are|does|do|should|would|where|when|which|who|will|did|any|have|has)\b/i;
const COMMAND_START = /^(add|make|build|create|fix|change|remove|update|write|implement|run|use|deploy|refactor|move|rename|set|install|delete|generate|put|replace|convert|connect|integrate|redesign|design|clean|push|commit|merge|test|start|stop|open|check|find|read|go|research|draft|list|show|give|send|scrape|analy[sz]e|review|plan|explain|summari[sz]e|translate|help|do|let'?s)\b/i;
const FOLLOW_UP = /^(now|also|still|again|same|it|that|this|no|nope|yes|yep|ok|okay|continue|go|do it|try|and|but|then|good|great|perfect|nice|cool|done|wait|hmm|hm)\b/i;
const PLAN_WORDS = /\b(plan|planning|roadmap|spec|specs|step[- ]by[- ]step|approach|strategy|phases?|milestones?)\b/i;
const VAGUE_FIX = /\b(fix|fix it|broken|not working|doesn'?t work|isn'?t working|still|again|error)\b/i;

export const words = (s) => (s.match(/[\p{L}\p{N}'’-]+/gu) || []).length;

export function annotatePrompts(prompts) {
  for (const p of prompts) {
    const d = new Date(p.ts);
    p.date = dateKey(d);
    p.month = monthKey(d);
    p.hour = d.getHours();
    p.weekday = d.getDay();
    const t = p.text.trim();
    // "/model opus" is a command; "/Users/me/file.zip" is a path someone pasted.
    p.isSlash = /^\/[a-z][\w:.-]*(?:\s|$)/i.test(t);
    p.slashName = p.isSlash ? t.split(/\s+/)[0].toLowerCase() : null;
    p.words = words(t);
    p.hits = p.isSlash ? {} : topicHits(t);
  }
  return prompts;
}

export function prettyServer(server) {
  if (server.startsWith('claude_ai_')) return server.slice('claude_ai_'.length).replace(/_/g, ' ');
  if (server.startsWith('plugin_')) {
    const rest = server.slice('plugin_'.length);
    return rest.split('_')[0];
  }
  return server;
}

const cleanConnector = (n) => n.replace(/^claude\.ai\s+/i, '');

// Time on Claude Code, estimated from prompt times alone (the only record that covers the whole year).
// Prompts less than IDLE apart count as one sitting, and each sitting gets TAIL for the reply to its
// last prompt. Sessions running side by side share one timeline, so an hour is never counted twice.
const IDLE_MIN = 15;
const TAIL_MIN = 5;
export function estimateTime(prompts, activeDays = 0) {
  const list = prompts.filter((p) => Number.isFinite(p.ts)).sort((a, b) => a.ts - b.ts);
  if (!list.length) return null;
  const idle = IDLE_MIN * 60000;
  const tail = TAIL_MIN * 60000;
  const byDate = {};
  const byMonth = {};
  let total = 0, sittings = 0, start = list[0], longest = { ms: 0, date: null };
  const credit = (p, ms) => { total += ms; inc(byDate, p.date, ms); inc(byMonth, p.month, ms); };
  list.forEach((p, i) => {
    const next = list[i + 1];
    const gap = next ? next.ts - p.ts : Infinity;
    if (gap <= idle) return credit(p, gap);
    credit(p, tail);
    sittings++;
    const ms = p.ts - start.ts + tail;
    if (ms > longest.ms) longest = { ms, date: start.date };
    start = next;
  });
  const min = (ms) => Math.round(ms / 60000);
  const hours = total / 3600000;
  const biggest = topN(byDate, 1)[0];
  return {
    minutes: min(total),
    hours: +hours.toFixed(1),
    hoursRounded: Math.round(hours),
    days: +(hours / 24).toFixed(1),
    workWeeks: +(hours / 40).toFixed(1),
    sittings,
    longestSitting: { minutes: min(longest.ms), date: longest.date },
    biggestDay: biggest ? { date: biggest.name, minutes: min(biggest.count) } : null,
    perActiveDayMinutes: activeDays ? min(total / activeDays) : 0,
    byMonth: Object.fromEntries(Object.entries(byMonth).sort().map(([m, ms]) => [m, +(ms / 3600000).toFixed(1)])),
    idleMinutes: IDLE_MIN,
    tailMinutes: TAIL_MIN,
  };
}

export function computeFacts({ window, history, transcripts, ledgerSessions, sessions, statsCache, config, plansCount, projectChecks }) {
  const prompts = history.prompts;
  const nonSlash = prompts.filter((p) => !p.isSlash);
  const days = Math.max(1, Math.round((window.to - window.from) / DAY_MS));

  // Activity distributions
  const daily = {};
  const monthly = {};
  const hours = Array(24).fill(0);
  const weekdays = Array(7).fill(0);
  for (const p of prompts) {
    inc(daily, p.date);
    inc(monthly, p.month);
    hours[p.hour]++;
    weekdays[p.weekday]++;
  }
  const activeDates = Object.keys(daily).sort();

  // Streaks
  let longest = { length: 0, from: null, to: null };
  let run = 0;
  let runStart = null;
  let prev = null;
  for (const d of activeDates) {
    const t = Date.parse(d + 'T12:00:00');
    if (prev !== null && Math.round((t - prev) / DAY_MS) === 1) run++;
    else {
      run = 1;
      runStart = d;
    }
    if (run > longest.length) longest = { length: run, from: runStart, to: d };
    prev = t;
  }
  let current = 0;
  {
    let cursor = new Date(window.to);
    while (daily[dateKey(cursor)]) {
      current++;
      cursor = new Date(cursor.getTime() - DAY_MS);
    }
  }

  // Projects
  const projMap = new Map();
  for (const p of prompts) {
    const key = p.project || 'unknown';
    const e = projMap.get(key) || { path: key, name: projectName(key), prompts: 0, firstTs: p.ts, lastTs: p.ts, days: new Set(), sessions: new Set(), topics: {} };
    e.prompts++;
    e.lastTs = p.ts;
    e.days.add(p.date);
    if (p.sessionId) e.sessions.add(p.sessionId);
    for (const k of Object.keys(p.hits)) inc(e.topics, k);
    projMap.set(key, e);
  }
  // Folders with the same name (a copy on another drive, a re-clone) count as one project.
  const byName = new Map();
  for (const e of projMap.values()) {
    const m = byName.get(e.name);
    if (!m) {
      byName.set(e.name, { ...e, paths: [e.path], days: new Set(e.days), sessions: new Set(e.sessions), topics: { ...e.topics }, top: e.prompts });
      continue;
    }
    m.prompts += e.prompts;
    m.firstTs = Math.min(m.firstTs, e.firstTs);
    m.lastTs = Math.max(m.lastTs, e.lastTs);
    for (const d of e.days) m.days.add(d);
    for (const x of e.sessions) m.sessions.add(x);
    for (const [k, v] of Object.entries(e.topics)) inc(m.topics, k, v);
    m.paths.push(e.path);
    if (e.prompts > m.top) [m.path, m.top] = [e.path, e.prompts];
  }
  const projects = [...byName.values()]
    .map((e) => ({ path: e.path, paths: e.paths, name: e.name, prompts: e.prompts, firstTs: e.firstTs, lastTs: e.lastTs, activeDays: e.days.size, sessions: e.sessions.size, topTopic: (topN(e.topics, 1)[0]?.name || '').replace(/^t_/, '') || null }))
    .sort((a, b) => b.prompts - a.prompts);
  // "New" means first seen two weeks after the person's history (or the window) begins.
  const newCutoff = Math.max(window.from, history.earliestEver ?? window.from) + 14 * DAY_MS;
  const seenNames = new Set();
  const firstEverByProject = projects
    .filter((p) => p.firstTs > newCutoff && p.prompts >= 3 && !/^(desktop|downloads|documents|home folder|unknown)$/i.test(p.name))
    .filter((p) => !seenNames.has(p.name) && seenNames.add(p.name));

  // Busiest day / month
  const busiestDate = topN(daily, 1)[0];
  let busiestDay = null;
  if (busiestDate) {
    const dayProjects = {};
    for (const p of prompts) if (p.date === busiestDate.name) inc(dayProjects, projectName(p.project));
    busiestDay = { date: busiestDate.name, prompts: busiestDate.count, topProject: topN(dayProjects, 1)[0]?.name || null };
  }
  const busiestMonth = topN(monthly, 1)[0] || null;

  // Sessions (from history: unique sessionIds)
  const bySession = {};
  for (const p of prompts) if (p.sessionId) (bySession[p.sessionId] = bySession[p.sessionId] || []).push(p);
  const sessionSizes = Object.values(bySession).map((a) => a.length);
  const biggestSession = Object.values(bySession).sort((a, b) => b.length - a.length)[0];

  // Slash commands
  const slashCounts = {};
  for (const p of prompts) if (p.isSlash) inc(slashCounts, p.slashName);

  // Style
  const wordCounts = nonSlash.map((p) => p.words);
  const longest_ = nonSlash.reduce((best, p) => (p.words > (best?.words || 0) ? p : best), null);
  const share = (pred) => (nonSlash.length ? nonSlash.filter(pred).length / nonSlash.length : 0);
  const countRe = (re) => nonSlash.reduce((n, p) => n + (p.text.match(re) || []).length, 0);
  const style = {
    medianWords: median(wordCounts),
    avgWords: wordCounts.length ? wordCounts.reduce((a, b) => a + b, 0) / wordCounts.length : 0,
    totalWords: wordCounts.reduce((a, b) => a + b, 0),
    longestPrompt: longest_ ? { words: longest_.words, date: longest_.date, project: projectName(longest_.project) } : null,
    questionShare: share((p) => p.text.includes('?') || QUESTION_START.test(p.text.trim())),
    commandShare: share((p) => COMMAND_START.test(p.text.trim())),
    iterationShare: share((p) => p.words <= 6 && FOLLOW_UP.test(p.text.trim())),
    pleaseCount: countRe(/\b(please|pls|plz)\b/gi),
    thanksCount: countRe(/\b(thanks|thank you|thx|ty)\b/gi),
    politeShare: share((p) => /\b(please|pls|plz|thanks|thank you|thx)\b/i.test(p.text)),
    pasteShare: prompts.length ? prompts.filter((p) => p.pastedCount > 0).length / prompts.length : 0,
    pastedPrompts: prompts.filter((p) => p.pastedCount > 0).length,
    pastedImages: prompts.reduce((n, p) => n + p.pastedImages, 0),
    planShare: share((p) => PLAN_WORDS.test(p.text)),
    vagueFixShare: share((p) => p.words <= 8 && VAGUE_FIX.test(p.text)),
    vagueFixCount: nonSlash.filter((p) => p.words <= 8 && VAGUE_FIX.test(p.text)).length,
    fixCount: countRe(/\bfix\w*\b/gi),
    atMentionShare: share((p) => /(^|\s)@[\w./-]+/.test(p.text)),
    capsShare: share((p) => p.words >= 3 && /[A-Z]{4,}/.test(p.text) && p.text === p.text.toUpperCase()),
    exclaimCount: countRe(/!/g),
    continueCount: nonSlash.filter((p) => /^(continue|go on|keep going|proceed|go ahead|carry on|resume|next)\W*$/i.test(p.text.trim())).length,
    shipRitualCount: nonSlash.filter((p) => /^(push|commit|deploy|ship it|push it|commit and push|push to (git|github|main|prod)|git push)\W*$/i.test(p.text.trim())).length,
  };

  // Topics (year-long, from prompt text)
  const topics = {};
  for (const key of Object.keys(TOPICS)) topics[key] = { count: 0, share: 0, words: {} };
  for (const p of nonSlash) {
    for (const [k, ws] of Object.entries(p.hits)) {
      topics[k].count++;
      for (const w of ws) inc(topics[k].words, w);
    }
  }
  for (const t of Object.values(topics)) {
    t.share = nonSlash.length ? t.count / nonSlash.length : 0;
    t.words = topN(t.words, 4).map((x) => x.name);
  }

  // Tools / models / code (recent: transcripts + ledger)
  const toolCounts = {};
  const modelTotals = {};
  let linesAdded = 0, linesRemoved = 0, costUSD = 0, subagentRuns = 0;
  const titles = [];
  const permissionModes = {};
  for (const s of sessions) {
    for (const [k, v] of Object.entries(s.tools || {})) inc(toolCounts, k, v);
    for (const [m, u] of Object.entries(s.models || {})) {
      const t = (modelTotals[m] = modelTotals[m] || { model: m, input: 0, output: 0, cacheRead: 0, cacheWrite: 0, messages: 0 });
      t.input += u.input || 0;
      t.output += u.output || 0;
      t.cacheRead += u.cacheRead || 0;
      t.cacheWrite += u.cacheWrite || 0;
      t.messages += u.messages || 0;
    }
    linesAdded += s.linesAdded || 0;
    linesRemoved += s.linesRemoved || 0;
    costUSD += s.costUSD || 0;
    subagentRuns += s.subagentRuns || 0;
    if (s.title) titles.push({ title: s.title, start: s.start, project: projectName(s.project) });
    for (const [k, v] of Object.entries(s.permissionModes || {})) inc(permissionModes, k, v);
  }
  const totalCalls = Object.values(toolCounts).reduce((a, b) => a + b, 0);
  const sumTools = (re) => Object.entries(toolCounts).filter(([k]) => re.test(k)).reduce((n, [, v]) => n + v, 0);
  const toolCats = {
    build: sumTools(/^(Edit|Write|MultiEdit|NotebookEdit)$/),
    read: sumTools(/^(Read|Grep|Glob|LS|NotebookRead)$/),
    shell: sumTools(/^(Bash|BashOutput|KillShell|Monitor)$/),
    web: sumTools(/^(WebSearch|WebFetch)$/),
    delegate: sumTools(/^(Agent|Task|SendMessage|Workflow|TeamCreate|TaskCreate)$/),
    mcp: sumTools(/^mcp__/),
    plan: sumTools(/^(EnterPlanMode|ExitPlanMode)$/),
    skill: sumTools(/^Skill$/),
    ask: sumTools(/^AskUserQuestion$/),
  };
  const mcpByServer = {};
  for (const [k, v] of Object.entries(toolCounts)) {
    if (!k.startsWith('mcp__')) continue;
    const [, server, ...tool] = k.split('__');
    const e = (mcpByServer[server] = mcpByServer[server] || { server, name: prettyServer(server), calls: 0, tools: {} });
    e.calls += v;
    e.tools[tool.join('__')] = v;
  }
  const mcpServersCalled = Object.values(mcpByServer)
    .map((e) => ({ server: e.server, name: e.name, calls: e.calls, topTool: topN(e.tools, 1)[0]?.name || null }))
    .sort((a, b) => b.calls - a.calls);
  const models = Object.values(modelTotals)
    .map((m) => ({ ...m, total: m.input + m.output + m.cacheRead + m.cacheWrite }))
    .sort((a, b) => b.output - a.output);

  // Connectors: ever connected (lifetime), configured, called (recent), mentioned (year)
  const mentioned = {};
  for (const p of nonSlash) for (const [name, re] of Object.entries(CONNECTOR_MENTIONS)) if (re.test(p.text)) inc(mentioned, name);
  const everConnected = config.claudeAiConnectors.map(cleanConnector).filter((n) => !/claude code remote/i.test(n));
  const configured = config.mcpServers.map((s) => s.name);
  const calledNames = new Set(mcpServersCalled.map((s) => s.name.toLowerCase()).concat(mcpServersCalled.map((s) => s.server.toLowerCase())));
  const mentionedLower = new Set(Object.keys(mentioned).map((n) => n.toLowerCase()));
  const unusedConfigured = configured.filter((n) => !calledNames.has(n.toLowerCase()) && !mentionedLower.has(n.toLowerCase()) && ![...mentionedLower].some((m) => n.toLowerCase().startsWith(m)));

  // Skills (lifetime counters + recent Skill tool calls)
  const skills = Object.entries(config.skillUsage)
    .map(([name, v]) => ({ name, count: v.count, lastUsedAt: v.lastUsedAt }))
    .sort((a, b) => b.count - a.count);

  const transcriptRange = transcripts.range;
  return {
    window: { from: window.from, to: window.to, label: window.label, mode: window.mode, days },
    coverage: {
      history: prompts.length ? { from: prompts[0].ts, to: prompts[prompts.length - 1].ts, earliestEver: history.earliestEver } : null,
      transcripts: transcriptRange,
      ledgerSessions: ledgerSessions.length,
      statsCache: statsCache?.range || null,
      cleanupPeriodDays: config.cleanupPeriodDays ?? 30,
      cleanupIsDefault: config.cleanupPeriodDays == null,
    },
    totals: {
      prompts: prompts.length,
      nonSlashPrompts: nonSlash.length,
      sessions: Object.keys(bySession).length,
      activeDays: activeDates.length,
      projects: projects.length,
      words: style.totalWords,
      slashCommands: prompts.length - nonSlash.length,
      startups: config.numStartups,
    },
    daily,
    monthly,
    hours,
    weekdays,
    streak: { longest: longest.length, from: longest.from, to: longest.to, current },
    time: estimateTime(prompts, activeDates.length),
    busiestDay,
    busiestMonth: busiestMonth ? { month: busiestMonth.name, prompts: busiestMonth.count } : null,
    projects: projects.slice(0, 15),
    newProjects: firstEverByProject.map((p) => ({ name: p.name, firstTs: p.firstTs, prompts: p.prompts })),
    sessionStats: {
      medianPrompts: median(sessionSizes),
      biggest: biggestSession ? { prompts: biggestSession.length, date: biggestSession[0].date, project: projectName(biggestSession[0].project) } : null,
    },
    slash: topN(slashCounts, 10),
    style,
    topics,
    recent: {
      range: transcriptRange,
      sessions: sessions.length,
      toolCalls: totalCalls,
      toolCats,
      topTools: topN(toolCounts, 10),
      models,
      linesAdded,
      linesRemoved,
      costUSD,
      subagentRuns,
      titles: titles.sort((a, b) => b.start - a.start).slice(0, 40),
      permissionModes,
    },
    automated: transcripts.automated,
    connectors: {
      everConnected,
      configured,
      called: mcpServersCalled,
      mentioned: topN(mentioned, 10),
      unusedConfigured,
    },
    skills: { lifetime: skills.slice(0, 15), total: skills.reduce((n, s) => n + s.count, 0), distinct: skills.length },
    plugins: config.enabledPlugins,
    config: {
      hookEvents: config.hookEvents,
      hasStatusLine: config.hasStatusLine,
      permissionAllowCount: config.permissionAllowCount,
      defaultModel: config.defaultModel,
    },
    statsCache: statsCache ? { range: statsCache.range, tokensByModel: statsCache.tokensByModel, messages: statsCache.messages, toolCalls: statsCache.toolCalls } : null,
    plansCount,
    projectChecks,
  };
}

export { truncate };
