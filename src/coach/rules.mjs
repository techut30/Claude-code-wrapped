// "Use Claude Code better": rules that fire on the person's own data. Each tip names a real feature
// and cites the evidence that triggered it. Ranked by severity, then by how strongly it fired.
import { fmtInt } from '../util.mjs';

const pct = (x) => `${Math.round(x * 100)}%`;

export const RULES = [
  {
    id: 'keep-going',
    severity: 2,
    when: (f) => f.style.continueCount >= 15,
    strength: (f) => Math.min(1, f.style.continueCount / 60),
    title: 'Stop typing "continue"',
    evidence: (f) => `You typed "continue" (or "go on") ${fmtInt(f.style.continueCount)} times.`,
    tip: 'Agree the whole plan up front in plan mode and tell Claude to work through every step without stopping to check in. Then it runs to the end on its own.',
  },
  {
    id: 'ship-skill',
    severity: 2,
    when: (f) => f.style.shipRitualCount >= 10,
    strength: (f) => Math.min(1, f.style.shipRitualCount / 40),
    title: 'Make "push" a one-word ritual that does it right',
    evidence: (f) => `You typed "push", "commit" or "deploy" on its own ${fmtInt(f.style.shipRitualCount)} times.`,
    tip: 'Create a /ship skill in .claude/skills/ that runs your checks, writes a good commit message and pushes, so every push does the full routine.',
  },
  {
    id: 'model-hopping',
    severity: 1,
    when: (f) => (f.slash.find((s) => s.name === '/model')?.count || 0) >= 30,
    strength: (f) => Math.min(1, (f.slash.find((s) => s.name === '/model')?.count || 0) / 200),
    title: 'Pick a default model and tune effort instead',
    evidence: (f) => `You ran /model ${fmtInt(f.slash.find((s) => s.name === '/model').count)} times this year.`,
    tip: '/model saves your choice as the default for new sessions. For hard versus easy tasks, adjust thinking with /effort rather than switching models every time.',
  },
  {
    id: 'claude-md',
    severity: 3,
    when: (f) => f.projectChecks.filter((p) => p.present && !p.hasClaudeMd && !p.hasAgentsMd).length > 0,
    strength: (f) => f.projectChecks.filter((p) => p.present && !p.hasClaudeMd).length / Math.max(1, f.projectChecks.length),
    title: 'Give your main projects a memory',
    evidence: (f) => {
      const missing = f.projectChecks.filter((p) => p.present && !p.hasClaudeMd && !p.hasAgentsMd).map((p) => p.name);
      return `${missing.slice(0, 3).join(', ')} ${missing.length === 1 ? 'has' : 'have'} no CLAUDE.md, so Claude re-learns ${missing.length === 1 ? 'it' : 'them'} every session.`;
    },
    tip: 'Run /init in each project. Claude writes a CLAUDE.md with your stack, commands and conventions, and reads it at the start of every session.',
  },
  {
    id: 'plan-mode',
    severity: 3,
    when: (f, s) => s.planning.value < 0.45 && f.style.commandShare > 0.25 && f.totals.prompts > 100,
    strength: (f, s) => 1 - s.planning.value,
    title: 'Plan before you build',
    evidence: (f) => `${pct(f.style.commandShare)} of your prompts jump straight to an instruction, and only ${pct(f.style.planShare)} talk about a plan.`,
    tip: 'For anything touching more than two files, press Shift+Tab (or type /plan) to enter plan mode first. Claude explores and proposes; nothing changes until you approve.',
  },
  {
    id: 'repeated-prompts',
    severity: 3,
    when: (f, s, m) => m.repeated.some((r) => r.count >= 5 && r.text.split(/\s+/).length >= 3),
    strength: (f, s, m) => Math.min(1, (m.repeated[0]?.count || 0) / 20),
    title: 'Turn your repeat prompts into a skill',
    evidence: (f, s, m) => {
      const r = m.repeated.find((x) => x.count >= 5 && x.text.split(/\s+/).length >= 3);
      return `You typed "${r.text}" ${r.count} times.`;
    },
    tip: 'Save it as a skill in .claude/skills/<name>/SKILL.md (or a command in .claude/commands/). Then it is one slash command, with the full instructions every time.',
  },
  {
    id: 'vague-fixes',
    severity: 3,
    when: (f) => f.style.vagueFixCount >= 15 && f.style.vagueFixShare > 0.04,
    strength: (f) => Math.min(1, f.style.vagueFixShare * 8),
    title: 'Trade "fix it" for the error and the goal',
    evidence: (f) => `${fmtInt(f.style.vagueFixCount)} of your prompts were short "fix it / still broken" messages.`,
    tip: 'Paste the exact error or screenshot, say what you expected instead, and ask Claude to find the root cause before changing code. One rich prompt beats five short retries.',
  },
  {
    id: 'cleanup-period',
    severity: 2,
    when: (f) => f.coverage.cleanupIsDefault || (f.coverage.cleanupPeriodDays ?? 30) < 90,
    strength: () => 0.9,
    title: 'Keep your history longer',
    evidence: (f) => `Claude Code deletes transcripts after ${f.coverage.cleanupPeriodDays ?? 30} days, so this Wrapped could only see the last month in detail.`,
    tip: 'Add "cleanupPeriodDays": 365 to ~/.claude/settings.json so /resume, /insights and next year\'s Wrapped can see the whole year.',
  },
  {
    id: 'long-sessions',
    severity: 2,
    when: (f) => (f.sessionStats.biggest?.prompts || 0) >= 150 || f.sessionStats.medianPrompts >= 25,
    strength: (f) => Math.min(1, (f.sessionStats.biggest?.prompts || 0) / 400),
    title: 'Start fresh more often',
    evidence: (f) => `Your biggest session ran ${fmtInt(f.sessionStats.biggest?.prompts || 0)} prompts in one conversation.`,
    tip: 'Use /clear between unrelated tasks and /compact when a long task gets sluggish. Check /context to see what is filling the window. Fresh context means sharper answers.',
  },
  {
    id: 'delegate',
    severity: 2,
    when: (f, s) => f.recent.toolCalls >= 200 && s.delegate.value < 0.35 && s.read.value > 0.5,
    strength: (f, s) => 1 - s.delegate.value,
    title: 'Let subagents do the digging',
    evidence: (f) => `Claude read or searched code ${fmtInt(f.recent.toolCats.read)} times recently, all in your main conversation.`,
    tip: 'Ask Claude to "use a subagent to investigate…" for research and code search. The digging happens in a separate context and only the answer comes back.',
  },
  {
    id: 'unused-mcp',
    severity: 2,
    when: (f) => f.connectors.unusedConfigured.length >= 1,
    strength: (f) => Math.min(1, f.connectors.unusedConfigured.length / 4),
    title: 'Prune connectors you never call',
    evidence: (f) => `${f.connectors.unusedConfigured.slice(0, 4).join(', ')} ${f.connectors.unusedConfigured.length === 1 ? 'is' : 'are'} set up but had no calls recently.`,
    tip: 'Open /mcp to disable or remove servers you are not using. Every connected server adds tool definitions to your context.',
  },
  {
    id: 'no-hooks',
    severity: 1,
    when: (f) => f.config.hookEvents.length === 0 && f.recent.toolCats.build >= 100,
    strength: () => 0.6,
    title: 'Automate the boring checks',
    evidence: (f) => `Claude edited files ${fmtInt(f.recent.toolCats.build)} times recently, with no hooks set up.`,
    tip: 'Add a PostToolUse hook (via /hooks) that runs your formatter or linter after every edit, so style fixes never need a prompt.',
  },
  {
    id: 'paste-files',
    severity: 1,
    when: (f) => f.style.pasteShare > 0.1 && f.style.atMentionShare < 0.02,
    strength: (f) => Math.min(1, f.style.pasteShare * 4),
    title: 'Point at files instead of pasting them',
    evidence: (f) => `You pasted content into ${fmtInt(f.style.pastedPrompts)} prompts but almost never used @-mentions.`,
    tip: 'Type @ and a path (like @src/app.tsx) to hand Claude a file directly. It stays accurate when the file changes and keeps prompts short.',
  },
  {
    id: 'try-skills',
    severity: 1,
    when: (f) => f.skills.total < 5 && f.totals.prompts > 300,
    strength: () => 0.7,
    title: 'Try skills and plugins',
    evidence: (f) => `In ${fmtInt(f.totals.prompts)} prompts you ran a skill only ${f.skills.total} times.`,
    tip: 'Browse /plugin for skills that match your work (reviews, docs, design, data). A skill packages a whole workflow behind one command.',
  },
  {
    id: 'permissions',
    severity: 1,
    when: (f) => (f.recent.permissionModes.default || 0) > 0 && f.config.permissionAllowCount < 5 && f.recent.toolCats.shell > 300,
    strength: () => 0.6,
    title: 'Stop approving the same commands',
    evidence: (f) => `Claude ran ${fmtInt(f.recent.toolCats.shell)} shell commands recently and you have ${f.config.permissionAllowCount} allow rules.`,
    tip: 'Run /fewer-permission-prompts to allowlist the safe commands you keep approving, or add rules yourself with /permissions. You only get asked about the risky ones.',
  },
  {
    id: 'rewind',
    severity: 1,
    when: (f) => (f.topics.t_debug?.share || 0) > 0.2 && f.style.iterationShare > 0.15,
    strength: (f) => Math.min(1, f.topics.t_debug.share * 3),
    title: 'Rewind instead of patching patches',
    evidence: (f) => `${pct(f.topics.t_debug.share)} of your prompts were about errors, often in quick back-and-forth.`,
    tip: 'When a fix goes sideways, use /rewind (or press Esc twice) to jump back to before it, then try again with a better prompt instead of stacking fixes.',
  },
  {
    id: 'resume',
    severity: 1,
    when: (f) => f.totals.sessions > 200 && f.sessionStats.medianPrompts < 4,
    strength: () => 0.5,
    title: 'Pick up where you left off',
    evidence: (f) => `You started ${fmtInt(f.totals.sessions)} sessions and a typical one ran just ${Math.round(f.sessionStats.medianPrompts)} prompts.`,
    tip: 'Run claude --continue to reopen your last conversation, or /resume to pick an older one, instead of re-explaining the context in a new session.',
  },
  {
    id: 'screenshots',
    severity: 1,
    when: (f, s) => s.t_design.value > 0.65 && f.style.pastedImages < 5,
    strength: (f, s) => s.t_design.value,
    title: 'Show, don\'t describe',
    evidence: (f) => `You talk about UI a lot but pasted only ${f.style.pastedImages} images.`,
    tip: 'Paste a screenshot (Ctrl+V) of what you see, or a design you like, right into the prompt. Claude matches layouts far better from pixels than from adjectives.',
  },
  {
    id: 'status-line',
    severity: 0,
    when: (f) => !f.config.hasStatusLine && f.totals.prompts > 500,
    strength: () => 0.3,
    title: 'Put your context on screen',
    evidence: (f) => `${fmtInt(f.totals.prompts)} prompts this year and no status line.`,
    tip: 'Run /statusline to show the model, git branch and context use under the prompt, so you notice before a session gets too full.',
  },
  {
    id: 'web-research',
    severity: 0,
    when: (f, s) => s.t_research.value > 0.65 && s.web.value < 0.4,
    strength: () => 0.4,
    title: 'Let Claude check the web',
    evidence: (f) => `${fmtInt(f.topics.t_research.count)} research-style prompts, but few web lookups.`,
    tip: 'Ask Claude to search the web and cite sources when you compare tools or check facts, so answers reflect what is true today.',
  },
];

export function coach(facts, signals, moments, { limit = 5 } = {}) {
  const fired = [];
  for (const r of RULES) {
    try {
      if (!r.when(facts, signals, moments)) continue;
      fired.push({
        id: r.id,
        title: r.title,
        evidence: r.evidence(facts, signals, moments),
        tip: r.tip,
        severity: r.severity,
        score: r.severity + (r.strength ? r.strength(facts, signals, moments) : 0.5),
      });
    } catch {
      // a rule that cannot evaluate on this data simply does not fire
    }
  }
  fired.sort((a, b) => b.score - a.score || a.id.localeCompare(b.id));
  return { tips: fired.slice(0, limit), allFired: fired.map((t) => t.id), alternates: fired.slice(limit).map(({ id, title, evidence, tip }) => ({ id, title, evidence, tip })) };
}
