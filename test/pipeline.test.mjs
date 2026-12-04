import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { makeClaudeHome, NOW } from './helpers.mjs';
import { resolveWindow } from '../src/util.mjs';
import { collect, derive } from '../src/aggregate.mjs';
import { renderHtml } from '../src/render/render.mjs';
import { fallbackNarrative, mergeNarrative } from '../src/narrative-fallback.mjs';
import { appendLedger, loadLedger, ledgerIds, mergeSessions } from '../src/sources/ledger.mjs';
import { RULES, coach } from '../src/coach/rules.mjs';

const fx = makeClaudeHome();
const window = resolveWindow({ since: '365d', now: NOW });
const raw = await collect(window, { claudeDir: fx.cdir, wrappedHome: fx.home });
const w = derive(raw);

test('history: skips malformed and out-of-window lines', () => {
  assert.equal(w.facts.totals.prompts, 12);
  assert.equal(w.facts.totals.slashCommands, 1);
  assert.equal(w.facts.slash[0].name, '/init');
  assert.equal(w.facts.style.pastedPrompts, 1);
});

test('transcripts: usage counted once per message, tools deduped, subagents attributed', () => {
  const opus = w.facts.recent.models.find((m) => m.model === 'claude-opus-5-5');
  assert.equal(opus.messages, 2);
  assert.equal(opus.output, 200);
  const tools = Object.fromEntries(w.facts.recent.topTools.map((t) => [t.name, t.count]));
  assert.deepEqual(tools, { Bash: 1, Edit: 1, Read: 1, mcp__n8n__run_workflow: 1 });
  assert.equal(w.facts.recent.subagentRuns, 1);
  assert.equal(w.facts.recent.sessions, 1);
  assert.equal(w.facts.recent.costUSD, 2.25);
  assert.equal(w.facts.recent.linesAdded, 150);
});

test('transcripts: automated sdk sessions are kept out of your stats', () => {
  assert.equal(w.facts.automated.sessions, 1);
  assert.ok(!w.facts.recent.topTools.some((t) => t.count > 1));
});

test('connectors: called, configured, ever connected and mentioned', () => {
  const c = w.facts.connectors;
  assert.equal(c.called[0].name, 'n8n');
  assert.deepEqual(c.everConnected, ['Gmail']);
  assert.deepEqual(c.configured.sort(), ['n8n', 'pencil']);
  assert.ok(c.mentioned.some((m) => m.name === 'n8n'));
  assert.deepEqual(c.unusedConfigured, ['pencil']);
});

test('privacy: secrets and account data from ~/.claude.json never reach the output', () => {
  const s = JSON.stringify(w);
  for (const secret of ['SECRET123', 'SECRET456', 'someone@example.com', 'x.example']) assert.ok(!s.includes(secret), secret);
});

test('stats-cache with an unknown version and junk entries does not break', () => {
  assert.equal(w.facts.statsCache.tokensByModel['claude-opus-4-7'], 500);
});

test('every signal is a number in 0..1', () => {
  for (const [k, v] of Object.entries(w.signals)) assert.ok(v.value >= 0 && v.value <= 1, `${k}=${v.value}`);
});

test('personality: one primary, two runners-up, evidence attached', () => {
  assert.ok(w.personality.primary.name);
  assert.equal(w.personality.runnersUp.length, 2);
  assert.ok(w.personality.primary.percent >= 1 && w.personality.primary.percent <= 99);
});

test('moments: first prompt, late-night prompt and repeated prompt', () => {
  assert.match(w.moments.first.text, /^hello claude/);
  assert.equal(w.moments.latestNight.text, 'still broken');
  assert.equal(w.moments.repeated[0].text, 'run the tests again');
  assert.equal(w.moments.repeated[0].count, 3);
});

test('render: prompt text cannot break out of the script tag', () => {
  const evil = { ...fallbackNarrative(w), headline: 'evil </script><script>alert(1)</script> $& weirdness \u2028 end' };
  const html = renderHtml(w, evil);
  assert.equal((html.match(/<\/script>/g) || []).length, 1);
  assert.ok(!html.includes('<script>alert(1)'));
  assert.ok(html.includes('$\\u0026 weirdness'), 'replacement patterns are kept literally');
  assert.ok(!html.includes('__WRAPPED_DATA__'));
});

test('redact hides project names and titles', () => {
  const r = derive(raw, { redact: true });
  const s = JSON.stringify(r);
  assert.ok(!s.includes('"demo"') && !s.includes('/tmp/demo'));
  assert.ok(!s.includes('Pricing page and deploy'));
});

test('narrative: garbage from Claude falls back cleanly', () => {
  const fb = fallbackNarrative(w);
  const merged = mergeNarrative({ headline: 'Hi', goals: 'nope', tips: [{ title: 'x' }], chapters: [{ month: '2026-01', title: 'The Beginning' }] }, fb);
  assert.equal(merged.headline, 'Hi');
  assert.equal(merged.goals.length, 3);
  assert.deepEqual(merged.tips, fb.tips);
  assert.equal(merged.chapters.find((c) => c.month === '2026-01')?.title ?? 'The Beginning', 'The Beginning');
  assert.deepEqual(mergeNarrative(null, fb), fb);
});

test('ledger: append, reload, latest line wins, transcripts win over ledger', async () => {
  const s = { ...raw.sessions[0] };
  appendLedger(fx.home, [s]);
  appendLedger(fx.home, [{ ...s, costUSD: 9 }]);
  const ids = await ledgerIds(fx.home);
  assert.ok(ids.has(s.sessionId));
  const back = await loadLedger(fx.home, window);
  assert.equal(back.length, 1);
  assert.equal(back[0].costUSD, 9);
  assert.equal(mergeSessions([s], back)[0].costUSD, s.costUSD);
  assert.ok(fs.statSync(`${fx.home}/ledger.jsonl`).mode & 0o600);
});

test('coaching: every rule can fire on data shaped for it', () => {
  const f = structuredClone(w.facts);
  const s = structuredClone(w.signals);
  const m = structuredClone(w.moments);
  Object.assign(f.totals, { prompts: 1000, sessions: 300 });
  f.projectChecks = [{ present: true, hasClaudeMd: false, hasAgentsMd: false, name: 'demo' }];
  f.slash = [{ name: '/model', count: 50 }];
  Object.assign(f.style, { continueCount: 30, shipRitualCount: 12, commandShare: 0.5, planShare: 0.01, vagueFixCount: 50, vagueFixShare: 0.1, pasteShare: 0.2, atMentionShare: 0, pastedPrompts: 100, pastedImages: 0, iterationShare: 0.3 });
  s.planning.value = 0.2;
  m.repeated = [{ text: 'run the tests again', count: 9 }];
  f.coverage.cleanupIsDefault = true;
  f.sessionStats = { medianPrompts: 3, biggest: { prompts: 300, date: '2026-06-01', project: 'demo' } };
  Object.assign(f.recent, { toolCalls: 1000, permissionModes: { default: 3 } });
  Object.assign(f.recent.toolCats, { read: 400, build: 200, shell: 500 });
  s.delegate.value = 0.1;
  s.read.value = 0.8;
  f.connectors.unusedConfigured = ['pencil'];
  f.config = { hookEvents: [], hasStatusLine: false, permissionAllowCount: 0 };
  f.skills.total = 0;
  f.topics.t_debug.share = 0.3;
  f.topics.t_research.count = 50;
  s.t_design.value = 0.8;
  s.t_research.value = 0.8;
  s.web.value = 0.2;
  const { allFired } = coach(f, s, m, { limit: 99 });
  for (const r of RULES) assert.ok(allFired.includes(r.id), `${r.id} did not fire`);
});

test('secrets pasted into prompts are masked everywhere', async () => {
  const { scrubSecrets } = await import('../src/util.mjs');
  const fake = {
    anthropic: 'sk-ant-api03-' + 'A1b2C3d4E5f6G7h8I9j0'.repeat(2),
    github: 'ghp_' + 'a1B2c3D4e5F6g7H8i9J0'.repeat(2),
    aws: 'AKIA' + 'ABCDEFGHIJKLMNOP',
    stripe: 'sk_live_' + '51Hx9aBcDeFgHiJkLmNoP',
    jwt: 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.dozjgNryP4J3jVmNHl0w5N_XgL0n3I9PlFUP0THsR8U',
    db: 'postgres://admin:hunter2pass@db.example.com:5432/app',
  };
  for (const [kind, secret] of Object.entries(fake)) {
    const out = scrubSecrets(`use this ${secret} now`);
    assert.ok(!out.includes(secret), kind);
    assert.match(out, /\[secret\]/, kind);
  }
  assert.equal(scrubSecrets('password: hunter22 ok'), 'password: [secret] ok');
  assert.equal(scrubSecrets('make the button blue and push'), 'make the button blue and push');
});

test('narrative check flags wrong counts, missing chapters and invented numbers', async () => {
  const { checkNarrative, mergeNarrative } = await import('../src/narrative-fallback.mjs');
  const good = fallbackNarrative(w);
  const bad = { ...good, goals: good.goals.slice(0, 2), tips: good.tips.slice(0, 1), chapters: [], headline: 'You sent 987654 prompts and said "I have 55555 ideas"' };
  const warnings = checkNarrative(bad, w).join(' | ');
  assert.match(warnings, /goals: expected exactly 3/);
  assert.match(warnings, /tips: expected exactly 5/);
  const withChapter = { ...w, moments: { ...w.moments, chapters: [{ month: '2026-01' }] } };
  assert.match(checkNarrative(bad, withChapter).join(' | '), /chapters: no entry for 2026-01/);
  assert.match(warnings, /987654/);
  assert.ok(!warnings.includes('55555'), 'numbers inside quotes are allowed');
  const merged = mergeNarrative({ ...good, hideMoments: ['latestNight', 'bogus'] }, good);
  assert.deepEqual(merged.hideMoments, ['latestNight']);
});

test('passwords written in prose are masked; file paths are not slash commands', async () => {
  const { scrubSecrets } = await import('../src/util.mjs');
  assert.equal(scrubSecrets('my sudo password is Tr0ub4dor&3 so use it'), 'my sudo password is [secret] so use it');
  const { annotatePrompts } = await import('../src/facts.mjs');
  const [a, b] = annotatePrompts([{ ts: NOW, text: '/Users/me/Downloads/x.zip unzip this', project: '', pastedCount: 0 }, { ts: NOW, text: '/model opus', project: '', pastedCount: 0 }]);
  assert.equal(a.isSlash, false);
  assert.equal(b.isSlash, true);
});

test('hidden moments and words are removed from the embedded data, not just the screen', () => {
  const n = { ...fallbackNarrative(w), hideMoments: ['latestNight', 'recentTitles'], hideWords: ['tests', 'zanzibarname'] };
  const html = renderHtml(w, n);
  assert.ok(!html.includes('zanzibarname'), 'the hide list itself is not embedded in the page');
  assert.ok(!html.includes('still broken'), 'hidden latest-night prompt is not in the file');
  assert.ok(!html.includes('Pricing page and deploy'), 'hidden session titles are not in the file');
  assert.ok(!html.includes('run the tests again'), 'repeated prompt with a hidden word is gone');
});

test('narrative check flags text that is too long for a screen', async () => {
  const { checkNarrative } = await import('../src/narrative-fallback.mjs');
  const n = { ...fallbackNarrative(w), headline: Array(30).fill('word').join(' ') };
  assert.match(checkNarrative(n, w).join(' | '), /too long.*headline \(30 words, max 14\)/);
});

test('page has music, a PNG button on every screen and video export, with one script tag', () => {
  const html = renderHtml(w, fallbackNarrative(w));
  assert.equal((html.match(/<\/script>/g) || []).length, 1);
  for (const s of ['id="savePng"', 'id="sound"', 'Download video', 'MediaRecorder', 'AudioContext', 'foreignObject', 'id="art"', "name: 'time'", 'prefers-reduced-motion']) assert.ok(html.includes(s), s);
  assert.ok(!/overflow-y:\s*auto/.test(html), 'no scrolling containers');
});

test('time: short gaps count in full, a long gap ends the sitting, parallel sessions are not counted twice', async () => {
  const { estimateTime } = await import('../src/facts.mjs');
  const at = (min) => ({ ts: Date.UTC(2026, 2, 1, 9, 0) + min * 60000, date: '2026-03-01', month: '2026-03' });
  // Sitting one runs 0 to 20 minutes (two prompts share minute 10, as two sessions side by side would), sitting two 120 to 125.
  const t = estimateTime([at(120), at(0), at(10), at(10), at(20), at(125)], 1);
  assert.equal(t.minutes, 35, '20 + 5 minute tail, then 5 + 5 minute tail');
  assert.equal(t.sittings, 2);
  assert.equal(t.longestSitting.minutes, 25);
  assert.equal(t.hours, 0.6);
  assert.equal(t.perActiveDayMinutes, 35);
  assert.deepEqual(t.biggestDay, { date: '2026-03-01', minutes: 35 });
  assert.equal(estimateTime([], 0), null);
  assert.ok(w.facts.time.minutes > 0 && w.facts.time.days >= 0, 'the facts carry the estimate');
});

// ---------- Windows ----------
// These run on every system. On the Windows test machine they also prove the real thing end to end.
const WIN = { demo: 'C:\\Users\\dana\\code\\demo', other: 'C:\\Users\\dana\\code\\other' };

test('windows: backslash paths and drive letters give the right project names', async () => {
  const { projectName, samePath } = await import('../src/util.mjs');
  const home = 'C:\\Users\\dana';
  assert.equal(projectName('C:\\Users\\dana\\code\\my shop', home), 'my shop');
  assert.equal(projectName('C:\\Users\\dana\\code\\my shop\\', home), 'my shop');
  assert.equal(projectName('c:\\users\\Dana\\', home), 'Home folder');
  assert.equal(projectName('C:/Users/dana', home), 'Home folder');
  assert.equal(projectName('D:\\', home), 'D:');
  assert.equal(projectName('/Users/me/app/', '/Users/me'), 'app');
  assert.equal(projectName('/Users/me', '/Users/me'), 'Home folder');
  assert.ok(!samePath('/Users/Me', '/Users/me'), 'paths without a drive letter stay case-sensitive');
});

test('windows: paths typed into prompts are not counted as words', async () => {
  const { stripRefs } = await import('../src/moments.mjs');
  const out = stripRefs('open C:\\Users\\dana\\code\\shop\\cart.tsx and .\\src\\api\\orders.ts then fix checkout');
  for (const piece of ['dana', 'Users', 'cart', 'orders', 'api']) assert.ok(!out.includes(piece), piece);
  assert.match(out, /^open\s+and\s+then fix checkout$/);
  assert.match(stripRefs('look at src/app/page.tsx please'), /^look at\s+please$/, 'Unix paths still go too');
});

test('windows: the same year in Windows folders gives the same Wrapped', async () => {
  const fw = makeClaudeHome(WIN);
  const ww = derive(await collect(window, { claudeDir: fw.cdir, wrappedHome: fw.home }));
  assert.deepEqual(ww.facts.projects.map((p) => p.name).sort(), w.facts.projects.map((p) => p.name).sort());
  assert.deepEqual(ww.facts.totals, w.facts.totals);
  assert.equal(ww.personality.primary.id, w.personality.primary.id);
  assert.equal(ww.moments.first.project, 'demo');
  const html = renderHtml(ww, fallbackNarrative(ww));
  assert.ok(!html.includes('dana'), 'the page carries folder names, never the full path');
});

test('cli: builds the page from the command line, and the session hook writes to the ledger', async () => {
  const f = makeClaudeHome(WIN);
  const cli = fileURLToPath(new URL('../src/cli.mjs', import.meta.url));
  const env = { ...process.env, CC_WRAPPED_HOME: f.home };
  // Folders with a space in the name, as in "C:\Users\Dana Lee".
  const out = path.join(f.root, 'out dir', 'page.html');
  const work = path.join(f.root, 'work dir');
  const run = spawnSync(process.execPath, [cli, 'all', '--year', '2026', '--claude-dir', f.cdir, '--dir', work, '--out', out, '--no-open'], { env, encoding: 'utf8' });
  assert.equal(run.status, 0, run.stderr);
  const html = fs.readFileSync(out, 'utf8');
  assert.ok(html.includes('id="art"') && html.length > 50000, 'a full page was written');
  assert.ok(fs.existsSync(path.join(work, 'wrapped.json')));

  const transcript = path.join(f.cdir, 'projects', '-tmp-demo', 's1.jsonl');
  const input = JSON.stringify({ session_id: 's1', transcript_path: transcript, cwd: WIN.demo, hook_event_name: 'SessionEnd', reason: 'other' });
  const hook = spawnSync(process.execPath, [cli, 'ledger-hook'], { env, encoding: 'utf8', input });
  assert.equal(hook.status, 0, hook.stderr);
  const saved = await loadLedger(f.home, window);
  assert.equal(saved.length, 1);
  assert.equal(saved[0].sessionId, 's1');
  assert.equal(spawnSync(process.execPath, [cli, 'ledger-hook'], { env, input: 'not json' }).status, 0, 'bad input never fails the hook');
});

test('cli: with no Claude Code data it explains and writes nothing', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ccw-empty-'));
  const cli = fileURLToPath(new URL('../src/cli.mjs', import.meta.url));
  const work = path.join(root, 'work');
  const out = path.join(root, 'page.html');
  for (const cmd of ['all', 'stats']) {
    const run = spawnSync(process.execPath, [cli, cmd, '--claude-dir', path.join(root, 'no-such-folder'), '--dir', work, '--out', out, '--no-open'], { env: { ...process.env, CC_WRAPPED_HOME: path.join(root, 'home') }, encoding: 'utf8' });
    assert.equal(run.status, 1, cmd);
    assert.match(run.stderr, /no Claude Code prompts found/, cmd);
  }
  assert.ok(!fs.existsSync(work) && !fs.existsSync(out), 'an empty result never replaces saved data');
});

test('hook and test script use no shell syntax, so they run the same in PowerShell, cmd and bash', () => {
  const hooks = JSON.parse(fs.readFileSync(new URL('../hooks/hooks.json', import.meta.url), 'utf8'));
  for (const group of Object.values(hooks.hooks).flat()) for (const h of group.hooks) {
    assert.equal(h.command, 'node', 'the hook starts node directly');
    assert.ok(Array.isArray(h.args) && h.args[0].startsWith('${CLAUDE_PLUGIN_ROOT}/'), 'arguments are passed as a list, with no shell in between');
  }
  const scripts = JSON.parse(fs.readFileSync(new URL('../package.json', import.meta.url), 'utf8')).scripts;
  assert.ok(!scripts.test.includes('*'), 'PowerShell and cmd do not expand wildcards');
});
