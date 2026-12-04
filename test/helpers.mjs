// Builds a fake ~/.claude folder with tricky data for the tests.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export const NOW = Date.parse('2026-07-01T12:00:00');
const day = (iso, hh = 14, mm = 0) => new Date(`${iso}T${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}:00`).getTime();

// `paths` lets a test build the same data with Windows style folders (C:\\Users\\dana\\code\\demo).
export function makeClaudeHome(paths = { demo: '/tmp/demo', other: '/tmp/other' }) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ccw-test-'));
  const cdir = path.join(root, 'claude');
  const home = path.join(root, 'wrapped-home');
  fs.mkdirSync(path.join(cdir, 'projects', '-tmp-demo', 's1', 'subagents'), { recursive: true });
  fs.mkdirSync(path.join(cdir, 'projects', '-tmp-auto'), { recursive: true });

  const H = [];
  const push = (ts, display, project = paths.demo, sessionId = 's1', pasted = {}) => H.push(JSON.stringify({ display, pastedContents: pasted, timestamp: ts, project, sessionId }));
  push(day('2026-01-10', 9), 'hello claude, can you explain how this repo works?');
  push(day('2026-01-10', 9, 5), 'add a pricing page for our startup customers please');
  push(day('2026-01-11', 23, 30), 'fix it');
  push(day('2026-01-12', 2, 15), 'still broken');
  push(day('2026-02-03', 15), '/init');
  push(day('2026-02-03', 15, 5), 'run the tests again');
  push(day('2026-02-04', 15), 'run the tests again');
  push(day('2026-02-05', 15), 'run the tests again');
  push(day('2026-03-01', 11), 'build an n8n workflow that posts to linkedin', paths.other, 's2');
  push(day('2026-03-02', 11), 'thanks! now deploy it with docker', paths.other, 's2');
  push(day('2026-05-20', 22), 'here is the error </script><script>alert(1)</script> and $& weirdness', paths.demo, 's3', { 1: { id: 1, type: 'text', content: 'Error: boom\n at x' } });
  push(day('2026-06-30', 10), 'what if we made this an agent with MCP?', paths.demo, 's3');
  H.splice(3, 0, '{not valid json');
  H.push(JSON.stringify({ display: 'too old', timestamp: day('2024-01-01'), project: paths.demo, sessionId: 's0' }));
  fs.writeFileSync(path.join(cdir, 'history.jsonl'), H.join('\n') + '\n');

  const asst = (id, req, ts, content, model = 'claude-opus-5-5', extra = {}) =>
    JSON.stringify({ type: 'assistant', timestamp: new Date(ts).toISOString(), sessionId: 's1', cwd: paths.demo, gitBranch: 'main', entrypoint: 'cli', requestId: req, message: { id, model, role: 'assistant', content, usage: { input_tokens: 10, output_tokens: 100, cache_read_input_tokens: 1000, cache_creation_input_tokens: 50 } }, ...extra });
  const t = day('2026-06-29', 10);
  const S1 = [
    JSON.stringify({ type: 'user', timestamp: new Date(t).toISOString(), message: { role: 'user', content: 'hi' }, entrypoint: 'cli' }),
    asst('msg_1', 'req_1', t, [{ type: 'thinking', thinking: '...' }]),
    asst('msg_1', 'req_1', t, [{ type: 'tool_use', id: 'toolu_1', name: 'Edit', input: {} }]),
    asst('msg_1', 'req_1', t, [{ type: 'tool_use', id: 'toolu_2', name: 'Bash', input: { command: 'echo "type":"assistant"' } }]),
    asst('msg_2', 'req_2', t + 60000, [{ type: 'tool_use', id: 'toolu_3', name: 'mcp__n8n__run_workflow', input: {} }]),
    JSON.stringify({ type: 'some-future-record', whatever: true }),
    '{"type":"assistant", broken',
    JSON.stringify({ type: 'ai-title', aiTitle: 'Pricing page and deploy', sessionId: 's1' }),
    JSON.stringify({ type: 'cost-state', sessionId: 's1', totalCostUSD: 1.5, totalLinesAdded: 120, totalLinesRemoved: 30 }),
    JSON.stringify({ type: 'cost-state', sessionId: 's1', totalCostUSD: 2.25, totalLinesAdded: 150, totalLinesRemoved: 40 }),
    JSON.stringify({ type: 'permission-mode', permissionMode: 'default', sessionId: 's1' }),
  ];
  fs.writeFileSync(path.join(cdir, 'projects', '-tmp-demo', 's1.jsonl'), S1.join('\n') + '\n');
  fs.writeFileSync(path.join(cdir, 'projects', '-tmp-demo', 's1', 'subagents', 'agent-a1.jsonl'), asst('msg_3', 'req_3', t + 120000, [{ type: 'tool_use', id: 'toolu_4', name: 'Read', input: {} }], 'claude-haiku-5-5') + '\n');
  fs.writeFileSync(path.join(cdir, 'projects', '-tmp-auto', 'a1.jsonl'), asst('msg_9', 'req_9', t, [{ type: 'tool_use', id: 'toolu_9', name: 'Bash', input: {} }], 'claude-haiku-5-5', { entrypoint: 'sdk-cli', sessionId: 'a1' }) + '\n');

  fs.writeFileSync(path.join(cdir, 'stats-cache.json'), JSON.stringify({ version: 99, dailyActivity: [{ date: '2026-03-01', messageCount: 5 }, null, 'junk'], dailyModelTokens: [{ date: '2026-03-01', tokensByModel: { 'claude-opus-4-7': 500, bad: 'x' } }] }));
  fs.writeFileSync(path.join(cdir, '.claude.json'), JSON.stringify({
    numStartups: 42,
    oauthAccount: { emailAddress: 'someone@example.com' },
    skillUsage: { 'mem-search': { usageCount: 3, lastUsedAt: day('2026-06-01') }, broken: 'x' },
    claudeAiMcpEverConnected: ['claude.ai Gmail', 'claude.ai Claude Code Remote'],
    mcpServers: { n8n: { command: 'npx', env: { N8N_API_KEY: 'SECRET123' } }, pencil: { type: 'http', url: 'https://x.example/mcp?token=SECRET456' } },
  }));
  fs.writeFileSync(path.join(cdir, 'settings.json'), JSON.stringify({ hooks: { SessionStart: [] } }));
  return { root, cdir, home };
}
