// ~/.claude/history.jsonl: one line per prompt the person typed. Not removed by cleanupPeriodDays,
// so this is the year-long backbone.
import path from 'node:path';
import { readLines, parseJson, scrubSecrets } from '../util.mjs';

export async function loadHistory(claudeDir, window) {
  const file = path.join(claudeDir, 'history.jsonl');
  const prompts = [];
  let earliest = null;
  for await (const line of readLines(file)) {
    const r = parseJson(line);
    if (!r || typeof r !== 'object') continue;
    const ts = typeof r.timestamp === 'number' ? r.timestamp : Date.parse(r.timestamp);
    if (!Number.isFinite(ts)) continue;
    if (earliest === null || ts < earliest) earliest = ts;
    if (ts < window.from || ts > window.to) continue;
    // Claude Code shows pasted blocks as placeholders like "[Pasted text #1 +20 lines]"; they are not the person's words.
    const text = typeof r.display === 'string' ? scrubSecrets(r.display.replace(/\[(?:Pasted text|Image)\s*#\d+[^\]]*\]/gi, ' ')).replace(/\s+/g, ' ').trim() : '';
    const pasted = r.pastedContents && typeof r.pastedContents === 'object' ? Object.values(r.pastedContents) : [];
    prompts.push({
      ts,
      text,
      project: typeof r.project === 'string' ? r.project : '',
      sessionId: typeof r.sessionId === 'string' ? r.sessionId : null,
      pastedCount: pasted.length,
      pastedImages: Math.max(pasted.filter((p) => p && p.type === 'image').length, typeof r.display === 'string' ? (r.display.match(/\[Image\s*#\d+/gi) || []).length : 0),
      pastedChars: pasted.reduce((n, p) => n + (typeof p?.content === 'string' ? p.content.length : 0), 0),
    });
  }
  prompts.sort((a, b) => a.ts - b.ts);
  return { prompts, earliestEver: earliest };
}
