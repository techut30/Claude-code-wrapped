// ~/.claude/projects/<project>/<session>.jsonl (+ <session>/subagents/*.jsonl): full transcripts.
// Claude Code deletes these after cleanupPeriodDays (default 30), so they give depth, not breadth.
// The record format is undocumented: only a few record types are read, everything else is skipped.
import fs from 'node:fs';
import path from 'node:path';
import { readLines, parseJson, scrubSecrets } from '../util.mjs';

const MAX_PARSE = 4_000_000; // skip pathological lines rather than stall

export function newSession(sessionId) {
  return {
    sessionId,
    project: null,
    entrypoint: null,
    interactive: true,
    start: null,
    end: null,
    title: null,
    models: {},
    tools: {},
    linesAdded: 0,
    linesRemoved: 0,
    costUSD: 0,
    subagentRuns: 0,
    branches: [],
    permissionModes: {},
    _seenMsg: new Set(),
    _seenTool: new Set(),
  };
}

const isAutomated = (ep) => typeof ep === 'string' && /^sdk/i.test(ep);

// Feeds one transcript file into a session accumulator. window = { from, to } in ms, or null for all.
export async function summarizeFile(file, s, window = null, { isSubagent = false } = {}) {
  if (isSubagent) s.subagentRuns++;
  for await (const line of readLines(file)) {
    if (line.length > MAX_PARSE) continue;
    if (line.includes('"type":"assistant"')) {
      const d = parseJson(line);
      if (!d || d.type !== 'assistant' || !d.message) continue;
      const ts = Date.parse(d.timestamp);
      if (window && (!Number.isFinite(ts) || ts < window.from || ts > window.to)) continue;
      if (!isSubagent) {
        if (!s.entrypoint && d.entrypoint) {
          s.entrypoint = d.entrypoint;
          s.interactive = !isAutomated(d.entrypoint);
        }
        if (!s.project && d.cwd) s.project = d.cwd;
        if (d.gitBranch && d.gitBranch !== 'HEAD' && !s.branches.includes(d.gitBranch) && s.branches.length < 20) s.branches.push(d.gitBranch);
      }
      if (Number.isFinite(ts)) {
        if (s.start === null || ts < s.start) s.start = ts;
        if (s.end === null || ts > s.end) s.end = ts;
      }
      const m = d.message;
      const msgKey = `${m.id || ''}:${d.requestId || ''}`;
      if (m.model && m.model !== '<synthetic>' && m.usage && !s._seenMsg.has(msgKey)) {
        s._seenMsg.add(msgKey);
        const u = m.usage;
        const t = (s.models[m.model] = s.models[m.model] || { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, messages: 0 });
        t.input += u.input_tokens || 0;
        t.output += u.output_tokens || 0;
        t.cacheRead += u.cache_read_input_tokens || 0;
        t.cacheWrite += u.cache_creation_input_tokens || 0;
        t.messages++;
      }
      if (Array.isArray(m.content)) {
        for (const c of m.content) {
          if (c?.type !== 'tool_use' || !c.name) continue;
          const key = c.id || `${msgKey}:${c.name}:${s._seenTool.size}`;
          if (s._seenTool.has(key)) continue;
          s._seenTool.add(key);
          s.tools[c.name] = (s.tools[c.name] || 0) + 1;
        }
      }
    } else if (!isSubagent && line.includes('"type":"ai-title"')) {
      const d = parseJson(line);
      if (d?.aiTitle) s.title = scrubSecrets(String(d.aiTitle)).slice(0, 120);
    } else if (!isSubagent && line.includes('"type":"cost-state"')) {
      const d = parseJson(line);
      if (!d) continue;
      // cost-state is cumulative per session; keep the largest values seen.
      s.costUSD = Math.max(s.costUSD, Number(d.totalCostUSD) || 0);
      s.linesAdded = Math.max(s.linesAdded, Number(d.totalLinesAdded) || 0);
      s.linesRemoved = Math.max(s.linesRemoved, Number(d.totalLinesRemoved) || 0);
    } else if (!isSubagent && line.includes('"type":"permission-mode"')) {
      const d = parseJson(line);
      if (d?.permissionMode) s.permissionModes[d.permissionMode] = (s.permissionModes[d.permissionMode] || 0) + 1;
    }
  }
  return s;
}

export function finalizeSession(s) {
  const { _seenMsg, _seenTool, ...rest } = s;
  return rest;
}

function listDir(dir) {
  try {
    return fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return [];
  }
}

function mtime(file) {
  try {
    return fs.statSync(file).mtimeMs;
  } catch {
    return 0;
  }
}

// Returns { sessions: [...], automated: {...}, files, range }
export async function scanTranscripts(claudeDir, window, { onProgress } = {}) {
  const root = path.join(claudeDir, 'projects');
  const sessions = new Map();
  const jobs = [];
  for (const proj of listDir(root)) {
    if (!proj.isDirectory()) continue;
    const pdir = path.join(root, proj.name);
    for (const ent of listDir(pdir)) {
      if (ent.isFile() && ent.name.endsWith('.jsonl')) {
        jobs.push({ file: path.join(pdir, ent.name), sessionId: ent.name.slice(0, -6), isSubagent: false });
      } else if (ent.isDirectory()) {
        const sub = path.join(pdir, ent.name, 'subagents');
        for (const f of listDir(sub)) {
          if (f.isFile() && f.name.endsWith('.jsonl')) jobs.push({ file: path.join(sub, f.name), sessionId: ent.name, isSubagent: true });
        }
      }
    }
  }
  // Parent transcripts first so subagent files attach to a known session.
  jobs.sort((a, b) => Number(a.isSubagent) - Number(b.isSubagent));
  let done = 0;
  let scanned = 0;
  for (const job of jobs) {
    done++;
    if (mtime(job.file) < window.from) continue;
    scanned++;
    const s = sessions.get(job.sessionId) || newSession(job.sessionId);
    sessions.set(job.sessionId, s);
    await summarizeFile(job.file, s, window, { isSubagent: job.isSubagent });
    if (onProgress && done % 50 === 0) onProgress(done, jobs.length);
  }
  const all = [...sessions.values()].filter((s) => s.start !== null).map(finalizeSession);
  const interactive = all.filter((s) => s.interactive);
  const automated = all.filter((s) => !s.interactive);
  const starts = interactive.map((s) => s.start);
  const ends = interactive.map((s) => s.end);
  return {
    sessions: interactive,
    automated: {
      sessions: automated.length,
      byEntrypoint: automated.reduce((o, s) => ((o[s.entrypoint] = (o[s.entrypoint] || 0) + 1), o), {}),
    },
    files: { total: jobs.length, scanned },
    range: starts.length ? { from: Math.min(...starts), to: Math.max(...ends) } : null,
  };
}
