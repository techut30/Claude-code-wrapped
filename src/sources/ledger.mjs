// ~/.claude-wrapped/ledger.jsonl: one compact summary per session, written by the SessionEnd hook
// (and by `backfill`). It survives Claude Code's transcript cleanup, so next year has full depth.
import fs from 'node:fs';
import path from 'node:path';
import { readLines, parseJson } from '../util.mjs';

export const ledgerPath = (home) => path.join(home, 'ledger.jsonl');

export async function loadLedger(home, window) {
  const byId = new Map();
  for await (const line of readLines(ledgerPath(home))) {
    const r = parseJson(line);
    if (!r?.sessionId || typeof r.start !== 'number') continue;
    if (window && (r.end < window.from || r.start > window.to)) continue;
    // Later lines win: a resumed session is re-summarized with bigger totals.
    byId.set(r.sessionId, r);
  }
  return [...byId.values()];
}

export async function ledgerIds(home) {
  const ids = new Set();
  for await (const line of readLines(ledgerPath(home))) {
    const m = line.match(/"sessionId":"([^"]+)"/);
    if (m) ids.add(m[1]);
  }
  return ids;
}

export function appendLedger(home, summaries) {
  if (!summaries.length) return 0;
  fs.mkdirSync(home, { recursive: true });
  const lines = summaries.map((s) => JSON.stringify(toLedgerRecord(s))).join('\n') + '\n';
  fs.appendFileSync(ledgerPath(home), lines, { mode: 0o600 });
  return summaries.length;
}

export function toLedgerRecord(s) {
  return {
    v: 1,
    sessionId: s.sessionId,
    project: s.project,
    entrypoint: s.entrypoint,
    interactive: s.interactive,
    start: s.start,
    end: s.end,
    title: s.title,
    models: s.models,
    tools: s.tools,
    linesAdded: s.linesAdded,
    linesRemoved: s.linesRemoved,
    costUSD: s.costUSD,
    subagentRuns: s.subagentRuns,
    branches: s.branches,
    permissionModes: s.permissionModes,
  };
}

// Transcripts win over ledger entries for the same session (they may be more complete).
export function mergeSessions(transcriptSessions, ledgerSessions) {
  const byId = new Map(ledgerSessions.filter((s) => s.interactive !== false).map((s) => [s.sessionId, s]));
  for (const s of transcriptSessions) byId.set(s.sessionId, s);
  return [...byId.values()];
}
