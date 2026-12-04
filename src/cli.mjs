#!/usr/bin/env node
// cc-wrapped: your year in Claude Code.
//   cc-wrapped                 collect, render with the built-in narrative, open the page
//   cc-wrapped stats           write wrapped.json + prompts-sample.json (used by the /wrapped skill)
//   cc-wrapped rescore --refine refine.json     re-run personality with Claude's topic read
//   cc-wrapped render [--narrative narrative.json]
//   cc-wrapped backfill        save summaries of all current transcripts to the ledger
//   cc-wrapped ledger-hook     (SessionEnd hook) save this session's summary to the ledger
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { resolveWindow, wrappedHome, readJsonSafe, claudeDir, fmtInt, truncate, projectName } from './util.mjs';
import { collect, derive, personalityFrom } from './aggregate.mjs';
import { computeSignals } from './signals.mjs';
import { coach } from './coach/rules.mjs';
import { fallbackNarrative, mergeNarrative, checkNarrative } from './narrative-fallback.mjs';
import { renderHtml } from './render/render.mjs';
import { scanTranscripts, newSession, summarizeFile, finalizeSession } from './sources/transcripts.mjs';
import { appendLedger, ledgerIds } from './sources/ledger.mjs';

const HELP = `cc-wrapped: your year in Claude Code

Usage: cc-wrapped [command] [options]

Commands:
  all (default)   Build your Wrapped and open it in the browser
  stats           Write wrapped.json and prompts-sample.json (for the /wrapped skill)
  rescore         Re-score your personality with --refine <file>
  render          Render the page from wrapped.json (+ optional --narrative <file>)
  backfill        Save a summary of every current transcript to ~/.claude-wrapped/ledger.jsonl
  ledger-hook     SessionEnd hook entry: reads hook JSON on stdin

Options:
  --year <YYYY>       Calendar year instead of the last 365 days
  --since <N>d        Last N days (default 365d)
  --redact            Hide project names and session titles
  --explain           Print the full personality ranking with evidence
  --out <file>        Where to write the HTML page
  --dir <dir>         Working folder for JSON files (default ~/.claude-wrapped/<year>)
  --refine <file>     Topic scores written by Claude (stats, rescore)
  --narrative <file>  Story text written by Claude (all, render)
  --no-open           Do not open the browser
  --claude-dir <dir>  Read a different Claude config folder (default ~/.claude)
  -h, --help          Show this help
`;

function parseArgs(argv) {
  const args = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '-h' || a === '--help') args.help = true;
    else if (a.startsWith('--no-')) args[a.slice(5)] = false;
    else if (a.startsWith('--')) {
      const key = a.slice(2).replace(/-([a-z])/g, (_, c) => c.toUpperCase());
      const next = argv[i + 1];
      if (next !== undefined && !next.startsWith('--')) {
        args[key] = next;
        i++;
      } else args[key] = true;
    } else args._.push(a);
  }
  return args;
}

const say = (...m) => process.stderr.write(m.join(' ') + '\n');

function workDir(args, label) {
  return args.dir ? path.resolve(args.dir) : path.join(wrappedHome(), label);
}

function writeJson(file, data) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(data, null, 2), { mode: 0o600 });
  return file;
}

function openInBrowser(file) {
  const cmd = process.platform === 'darwin' ? 'open' : process.platform === 'win32' ? 'cmd' : 'xdg-open';
  const argv = process.platform === 'win32' ? ['/c', 'start', '', file] : [file];
  try {
    const child = spawn(cmd, argv, { detached: true, stdio: 'ignore' });
    child.on('error', () => {});
    child.unref();
  } catch {}
}

// About 350 prompts for Claude to read in skill mode: every month gets at least 15 (or all it has),
// busier months get proportionally more, evenly spaced through the month.
function promptSample(prompts, { redact, total = 350, minPerMonth = 15, maxPerMonth = 50 } = {}) {
  const ns = prompts.filter((p) => !p.isSlash && p.words >= 3);
  const byMonth = {};
  for (const p of ns) (byMonth[p.month] = byMonth[p.month] || []).push(p);
  const months = Object.keys(byMonth).sort();
  const out = [];
  for (const m of months) {
    const list = byMonth[m];
    const share = Math.round((total * list.length) / Math.max(1, ns.length));
    const want = Math.min(list.length, Math.max(minPerMonth, Math.min(maxPerMonth, share)));
    const step = list.length / want;
    for (let i = 0; i < want; i++) {
      const p = list[Math.floor(i * step)];
      out.push({ date: p.date, project: redact ? undefined : projectName(p.project), text: truncate(p.text, 400) });
    }
  }
  return out;
}

// A compact view of wrapped.json for Claude to read in skill mode (no day-by-day maps).
function brief(w) {
  const f = w.facts;
  const topics = Object.entries(f.topics)
    .map(([k, v]) => ({ topic: k.replace(/^t_/, ''), prompts: v.count, share: +v.share.toFixed(3), words: v.words, score: +w.signals[k].value.toFixed(2) }))
    .sort((a, b) => b.score - a.score);
  return {
    howToRead: 'Signals and topic scores are 0..1 where 0.5 is a typical Claude Code user. Recent.* covers only the transcript range.',
    window: f.window,
    coverage: f.coverage,
    totals: f.totals,
    streak: f.streak,
    time: f.time,
    busiestDay: f.busiestDay,
    busiestMonth: f.busiestMonth,
    sessionStats: f.sessionStats,
    projects: f.projects.slice(0, 8).map((p) => ({ name: p.name, prompts: p.prompts, activeDays: p.activeDays, topTopic: p.topTopic, first: new Date(p.firstTs).toISOString().slice(0, 10), last: new Date(p.lastTs).toISOString().slice(0, 10) })),
    newProjects: f.newProjects.slice(0, 10),
    topics,
    style: f.style,
    slash: f.slash,
    skills: f.skills,
    connectors: f.connectors,
    recent: { range: f.recent.range, sessions: f.recent.sessions, toolCalls: f.recent.toolCalls, toolCats: f.recent.toolCats, topTools: f.recent.topTools, models: f.recent.models.map((m) => ({ model: m.model, output: m.output, total: m.total })), linesAdded: f.recent.linesAdded, linesRemoved: f.recent.linesRemoved, costUSD: Math.round(f.recent.costUSD), subagentRuns: f.recent.subagentRuns, titles: f.recent.titles.slice(0, 25).map((t) => t.title) },
    signals: Object.fromEntries(Object.entries(w.signals).filter(([k]) => !k.startsWith('t_')).map(([k, v]) => [k, { value: +v.value.toFixed(2), evidence: v.evidence }])),
    moments: w.moments,
    trajectory: { ...w.trajectory, series: undefined },
    personality: {
      primary: { id: w.personality.primary.id, name: w.personality.primary.name, percent: w.personality.primary.percent, tagline: w.personality.primary.tagline, because: w.personality.primary.because },
      runnersUp: w.personality.runnersUp.map((r) => ({ id: r.id, name: r.name, percent: r.percent })),
      top10: w.personality.ranking.slice(0, 10),
      badges: w.personality.badges,
    },
    coaching: w.coaching,
  };
}

function printSummary(w, files) {
  const f = w.facts;
  const p = w.personality.primary;
  say('');
  say(`  ${fmtInt(f.totals.prompts)} prompts · ${fmtInt(f.totals.sessions)} sessions · ${fmtInt(f.totals.activeDays)} active days · ${f.totals.projects} projects`);
  say(`  Longest streak: ${f.streak.longest} days · Busiest day: ${f.busiestDay?.date} (${f.busiestDay?.prompts} prompts)`);
  say(`  You are ${p.name} (${p.percent}% match), then ${w.personality.runnersUp.map((r) => `${r.name} ${r.percent}%`).join(', ')}`);
  if (f.coverage.transcripts) say(`  Detailed stats cover ${new Date(f.coverage.transcripts.from).toISOString().slice(0, 10)} to ${new Date(f.coverage.transcripts.to).toISOString().slice(0, 10)} (Claude Code keeps transcripts ${f.coverage.cleanupPeriodDays} days)`);
  for (const [k, v] of Object.entries(files)) say(`  ${k}: ${v}`);
  say('');
}

function printExplain(w) {
  say('\nPersonality ranking (top 12):');
  for (const r of w.personality.ranking.slice(0, 12)) say(`  ${String(r.percent).padStart(3)}%  ${r.name.padEnd(26)} cos ${r.cos}`);
  say(`\nWhy ${w.personality.primary.name}:`);
  for (const b of w.personality.primary.because) say(`  - ${b.evidence} [${b.signal}]`);
  say('\nMost distinctive signals (furthest from a typical user at 0.50):');
  const sig = Object.entries(w.signals).sort((a, b) => Math.abs(b[1].value - 0.5) - Math.abs(a[1].value - 0.5)).slice(0, 15);
  for (const [k, v] of sig) say(`  ${k.padEnd(16)} ${v.value.toFixed(2)}  ${v.evidence ?? ''}`);
  say('\nCoaching rules fired: ' + w.coaching.allFired.join(', '));
}

async function build(args) {
  const window = resolveWindow({ year: args.year, since: args.since });
  const t0 = Date.now();
  const raw = await collect(window, { claudeDir: args.claudeDir, log: say });
  const refine = args.refine ? readJsonSafe(path.resolve(args.refine)) : null;
  const w = derive(raw, { refine, redact: Boolean(args.redact) });
  // Stop before anything is written: an empty result must never replace a Wrapped that is already saved.
  if (!w.facts.totals.prompts) {
    throw new Error(`no Claude Code prompts found in ${claudeDir({ claudeDir: args.claudeDir })} for this period, so there is nothing to wrap yet. Nothing was written. If your Claude Code data is somewhere else, pass --claude-dir <folder> or set CLAUDE_CONFIG_DIR.`);
  }
  w.timing = { seconds: +((Date.now() - t0) / 1000).toFixed(1) };
  return { w, raw, window };
}

function render(w, narrative, args) {
  const label = w.facts.window.label;
  const out = args.out ? path.resolve(args.out) : path.join(os.homedir(), `claude-wrapped-${label}.html`);
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, renderHtml(w, narrative));
  if (args.open !== false) openInBrowser(out);
  return out;
}

async function cmdAll(args) {
  const { w } = await build(args);
  const dir = workDir(args, w.facts.window.label);
  const narrative = mergeNarrative(args.narrative ? readJsonSafe(path.resolve(args.narrative)) : null, fallbackNarrative(w));
  const wrappedFile = writeJson(path.join(dir, 'wrapped.json'), w);
  const html = render(w, narrative, args);
  printSummary(w, { page: html, data: wrappedFile });
  if (args.explain) printExplain(w);
}

async function cmdStats(args) {
  const { w, raw } = await build(args);
  const dir = workDir(args, w.facts.window.label);
  const files = {
    wrapped: writeJson(path.join(dir, 'wrapped.json'), w),
    brief: writeJson(path.join(dir, 'brief.json'), brief(w)),
    prompts: writeJson(path.join(dir, 'prompts-sample.json'), promptSample(raw.history.prompts, { redact: Boolean(args.redact) })),
  };
  printSummary(w, files);
  if (args.explain) printExplain(w);
  // Machine-readable line for the skill.
  process.stdout.write(JSON.stringify({ dir, ...files }) + '\n');
}

function loadWrapped(args) {
  const label = args.year || String(new Date().getFullYear());
  const file = args.in ? path.resolve(args.in) : path.join(workDir(args, label), 'wrapped.json');
  const w = readJsonSafe(file);
  if (!w?.facts) throw new Error(`No wrapped.json at ${file}. Run "cc-wrapped stats" first.`);
  return { w, file };
}

async function cmdRescore(args) {
  const { w, file } = loadWrapped(args);
  const refine = args.refine ? readJsonSafe(path.resolve(args.refine)) : null;
  if (!refine?.topics) throw new Error('rescore needs --refine <file> with a "topics" object.');
  w.signals = computeSignals(w.facts, refine);
  w.personality = personalityFrom(w.signals);
  w.coaching = coach(w.facts, w.signals, w.moments);
  w.refined = true;
  writeJson(file, w);
  writeJson(path.join(path.dirname(file), 'brief.json'), brief(w));
  if (args.explain !== false) printExplain(w);
  process.stdout.write(JSON.stringify({ wrapped: file, primary: w.personality.primary.id, runnersUp: w.personality.runnersUp.map((r) => r.id) }) + '\n');
}

async function cmdRender(args) {
  const { w } = loadWrapped(args);
  const custom = args.narrative ? readJsonSafe(path.resolve(args.narrative)) : null;
  if (args.narrative && !custom) throw new Error(`Could not read narrative JSON at ${args.narrative}`);
  const warnings = custom ? checkNarrative(custom, w) : [];
  for (const m of warnings) say(`warning: ${m}`);
  const narrative = mergeNarrative(custom, fallbackNarrative(w));
  const html = render(w, narrative, args);
  say(`Your Wrapped: ${html}`);
  process.stdout.write(JSON.stringify({ page: html, narrative: narrative.source, warnings }) + '\n');
}

async function cmdBackfill(args) {
  const home = wrappedHome();
  const known = await ledgerIds(home);
  say('Scanning all transcripts…');
  const { sessions } = await scanTranscripts(claudeDir({ claudeDir: args.claudeDir }), { from: 0, to: Date.now() + 86400000 });
  // Leave sessions that are still active (touched in the last 10 minutes) for the SessionEnd hook.
  const fresh = sessions.filter((s) => !known.has(s.sessionId) && s.end < Date.now() - 10 * 60000);
  const n = appendLedger(home, fresh);
  say(`Saved ${n} new session summaries (${known.size} already in the ledger) to ${path.join(home, 'ledger.jsonl')}`);
}

async function readStdin() {
  if (process.stdin.isTTY) return '';
  let data = '';
  for await (const chunk of process.stdin) data += chunk;
  return data;
}

async function cmdLedgerHook() {
  // Never fail loudly inside a hook: a broken Wrapped must not disturb Claude Code.
  try {
    const input = JSON.parse((await readStdin()) || '{}');
    const file = input.transcript_path;
    const id = input.session_id || (file ? path.basename(file, '.jsonl') : null);
    if (!file || !id || !fs.existsSync(file)) return;
    const s = newSession(id);
    await summarizeFile(file, s, null);
    const subDir = path.join(path.dirname(file), id, 'subagents');
    if (fs.existsSync(subDir)) {
      for (const f of fs.readdirSync(subDir)) if (f.endsWith('.jsonl')) await summarizeFile(path.join(subDir, f), s, null, { isSubagent: true });
    }
    if (s.start === null) return;
    appendLedger(wrappedHome(), [finalizeSession(s)]);
  } catch {}
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) return void process.stdout.write(HELP);
  const cmd = args._[0] || 'all';
  const commands = { all: cmdAll, stats: cmdStats, rescore: cmdRescore, render: cmdRender, backfill: cmdBackfill, 'ledger-hook': cmdLedgerHook };
  if (!commands[cmd]) {
    say(`Unknown command "${cmd}".\n`);
    process.stdout.write(HELP);
    process.exitCode = 1;
    return;
  }
  await commands[cmd](args);
}

main().catch((e) => {
  say(`cc-wrapped: ${e.message}`);
  process.exitCode = 1;
});
