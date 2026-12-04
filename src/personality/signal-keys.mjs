// The contract between signals.mjs (which computes these) and archetypes.json (which weights them).
// Every signal is normalized to 0..1 where 0.5 means "typical Claude Code user".

export const SIGNALS = {
  // Rhythm: from history.jsonl, full year
  night: 'Share of prompts sent between 10pm and 4am',
  early: 'Share of prompts sent between 5am and 9am',
  weekend: 'Share of prompts sent on Saturday or Sunday',
  burst: 'How spiky daily activity is (big days, then quiet)',
  streak: 'Longest run of consecutive active days',
  consistency: 'Share of days in the window with any activity',
  marathon: 'Typical session length (prompts per session)',
  breadth: 'Number of distinct projects worked on',
  focus: 'Share of all prompts that went to the top project',
  novelty: 'How often brand-new projects were started',

  // Style: how they talk to Claude, from history.jsonl
  verbose: 'Typical prompt length in words',
  questions: 'Share of prompts that are questions',
  commands: 'Share of prompts that start with a direct instruction',
  polite: 'Share of prompts with please or thanks',
  slash: 'Share of prompts that are slash commands',
  paste: 'Share of prompts with pasted content (logs, docs, screenshots)',
  planning: 'How much they plan before building (plan mode, specs, roadmaps)',
  iteration: 'Share of short follow-ups (now, also, still, again)',

  // Tools: what Claude did for them, from recent transcripts + lifetime skill counts
  build: 'Share of tool calls that write or edit files',
  read: 'Share of tool calls that read or search code',
  shell: 'Share of tool calls that run shell commands',
  web: 'Share of tool calls that search or fetch the web',
  delegate: 'Use of subagents, teammates and workflows',
  mcp: 'Use of MCP connectors (calls + connectors ever connected)',
  skills: 'Use of skills and plugins',

  // Topics: share of prompts about each theme, relative to a typical user
  t_business: 'Business: startup, customers, revenue, pricing, launch, pitch',
  t_product: 'Product: features, users, onboarding, roadmap, MVP, feedback',
  t_marketing: 'Marketing: SEO, ads, funnel, landing page, campaigns',
  t_sales: 'Sales: leads, outreach, CRM, deals, cold email',
  t_finance: 'Finance: money, trading, stocks, invoices, budgets',
  t_ops: 'Ops/infra: deploy, docker, servers, CI, cron, logs, env',
  t_debug: 'Debugging: errors, bugs, broken, crash, not working',
  t_testing: 'Testing: tests, coverage, QA, e2e',
  t_security: 'Security: auth, vulnerabilities, secrets, permissions',
  t_data: 'Data: SQL, CSV, analytics, dashboards, charts',
  t_automation: 'Automation: workflows, n8n, webhooks, scheduling, bots',
  t_ai: 'AI/agents: LLMs, prompts, agents, MCP, models, RAG',
  t_design: 'Design: UI, UX, layout, colors, fonts, Figma',
  t_content: 'Content: posts, videos, LinkedIn, captions, threads',
  t_writing: 'Writing: essays, copy, emails, docs prose, stories',
  t_games: 'Games: game mechanics, levels, players, physics',
  t_mobile: 'Mobile: iOS, Android, React Native, Expo, Swift',
  t_learning: 'Learning/teaching: explain, understand, learn, tutorial',
  t_research: 'Research: compare, investigate, sources, papers',
  t_frontend: 'Frontend: React, CSS, components, pages',
  t_backend: 'Backend: APIs, databases, endpoints, schemas',
  t_refactor: 'Refactoring: clean up, simplify, rename, restructure',
  t_docs: 'Documentation: README, docs, comments, guides',
  t_ideas: 'Big ideas: why, what if, future, vision, meaning',
  t_humor: 'Humor: lol, haha, funny, jokes, memes',
  t_community: 'Community: community, Discord, events, members, team',
  t_performance: 'Performance: speed, latency, optimize, memory',
  t_release: 'Releases: versioning, changelog, publish, ship',
  t_verify: 'Verification: are you sure, double check, verify, prove',
  t_comms: 'Comms: email, meetings, calendar, Slack, follow-ups',
  t_architecture: 'Architecture: system design, structure, scaling, patterns',
  t_animation: 'Animation and motion: transitions, easing, keyframes',
};

export const SIGNAL_KEYS = Object.keys(SIGNALS);
export const TOPIC_KEYS = SIGNAL_KEYS.filter((k) => k.startsWith('t_'));
