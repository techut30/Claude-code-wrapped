// ~/.claude/stats-cache.json: aggregated activity that Claude Code sometimes maintains.
// The format is undocumented, so read every field defensively.
import path from 'node:path';
import { readJsonSafe } from '../util.mjs';

export function loadStatsCache(claudeDir, window) {
  const d = readJsonSafe(path.join(claudeDir, 'stats-cache.json'));
  if (!d || typeof d !== 'object') return null;
  const inWindow = (date) => {
    const t = Date.parse(date);
    return Number.isFinite(t) && t >= window.from - 86400000 && t <= window.to;
  };
  const daily = Array.isArray(d.dailyActivity) ? d.dailyActivity.filter((x) => x && inWindow(x.date)) : [];
  const dailyTokens = Array.isArray(d.dailyModelTokens) ? d.dailyModelTokens.filter((x) => x && inWindow(x.date)) : [];
  const tokensByModel = {};
  for (const day of dailyTokens) {
    for (const [model, n] of Object.entries(day.tokensByModel || {})) {
      if (typeof n === 'number') tokensByModel[model] = (tokensByModel[model] || 0) + n;
    }
  }
  const dates = daily.map((x) => x.date).sort();
  return {
    version: d.version ?? null,
    lastComputedDate: d.lastComputedDate ?? null,
    range: dates.length ? { from: dates[0], to: dates[dates.length - 1] } : null,
    days: daily.length,
    messages: daily.reduce((n, x) => n + (x.messageCount || 0), 0),
    toolCalls: daily.reduce((n, x) => n + (x.toolCallCount || 0), 0),
    tokensByModel,
    longestSession: d.longestSession && typeof d.longestSession === 'object' ? d.longestSession : null,
  };
}
