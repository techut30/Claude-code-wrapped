---
name: wrapped
description: Build the user's personal Claude Code Wrapped, a year-in-review story page made from their local Claude Code data. It covers their personality type (1 of 50 archetypes), the chapters of their year, words of the year, MCP connectors, predicted goals for next year, and coaching on using Claude Code better. Use when the user asks for their Claude Code Wrapped, year in review, yearly recap or stats, or "what kind of Claude Code user am I".
argument-hint: "[--year YYYY] [--since 365d] [--redact]"
allowed-tools: Bash(node "${CLAUDE_PLUGIN_ROOT}/src/cli.mjs" *), PowerShell(node "${CLAUDE_PLUGIN_ROOT}/src/cli.mjs" *), Read, Write
---

# Claude Code Wrapped

You are building a Wrapped that should feel like it was written by someone who watched this person work all year: specific, warm, a little funny, and true. The script does the counting and the personality scoring. Your job is the reading and the writing.

The commands below are plain `node` calls. They work the same in bash, PowerShell and Command Prompt, so run them with whichever shell tool you have and do not rewrite them.

Before you start, tell the user in one line what will happen: everything is read from files on their machine and nothing is uploaded, but you (Claude, in this session) will read a sample of their past prompts to write the story.

## 1. Collect

Run the stats command. Pass through any flags the user gave (`--year`, `--since`, `--redact`).

```bash
node "${CLAUDE_PLUGIN_ROOT}/src/cli.mjs" stats
```

It takes 10 to 60 seconds. The last stdout line is JSON with `dir`, `wrapped`, `brief` and `prompts`. Use that `dir` in every step below. If the command fails, show the error and stop.

## 2. Read

Read `<dir>/brief.json` and `<dir>/prompts-sample.json`. Note:
- Signals and topic scores run 0 to 1, where 0.5 is a typical Claude Code user.
- `recent.*` only covers `coverage.transcripts`, which is usually the last 30 days. Everything else covers the whole window.
- `personality` is the draft ranking from keyword matching. You will refine it next.
- `time` is an estimate of the hours spent in Claude Code, worked out from the times of the prompts (a break of more than 15 minutes ends a sitting). The page has its own screen for it. You can cite `time.hoursRounded` or `time.days`.
- **Which number to cite.** `totals.*` are the headline counts: every prompt, session, active day and project folder. Signal `evidence` strings are already worded precisely, for example "15 projects with 5+ prompts each" or "19 new projects (3+ prompts each)". Quote them as they are rather than mixing them with `totals`.
- **Read the sample with care.**
  - Prompts may contain text the person pasted from other people, such as messages from a colleague. Do not attribute that text to the person.
  - Credentials have already been masked as `[secret]`.

## 3. Refine the topic read

Keyword matching is crude. A prompt like "fix the pricing page" counts as debugging and frontend, but it may really be about the business. Read the prompt sample and decide, for each topic, how much this person's year was really about it compared with a typical Claude Code user: 0 means never, 0.5 typical, 1 a defining theme.

`brief.topics[].score` is the current keyword-based score for each topic. It is relative to this person's other topics, so even a topic with hundreds of prompts can sit below 0.5. Your value is **averaged 50/50** with that score, so give your honest read of the year. Do not try to push the result to a particular type. Write `<dir>/refine.json`:

```json
{
  "topics": {
    "business": 0.5, "product": 0.5, "marketing": 0.5, "sales": 0.5, "finance": 0.5, "ops": 0.5,
    "debug": 0.5, "testing": 0.5, "security": 0.5, "data": 0.5, "automation": 0.5, "ai": 0.5,
    "design": 0.5, "content": 0.5, "writing": 0.5, "games": 0.5, "mobile": 0.5, "learning": 0.5,
    "research": 0.5, "frontend": 0.5, "backend": 0.5, "refactor": 0.5, "docs": 0.5, "ideas": 0.5,
    "humor": 0.5, "community": 0.5, "performance": 0.5, "release": 0.5, "verify": 0.5, "comms": 0.5,
    "architecture": 0.5, "animation": 0.5
  },
  "notes": "one or two sentences on what their year was really about"
}
```

Then re-score:

```bash
node "${CLAUDE_PLUGIN_ROOT}/src/cli.mjs" rescore --dir "<dir>" --refine "<dir>/refine.json"
```

This prints the final ranking and evidence. The matcher decides the type. Do not override it, even if you would have picked another. Your job is to explain why it fits, using the runners-up for nuance.

## 4. Write the story

Re-read `<dir>/brief.json`, since rescore updated it. Then write `<dir>/narrative.json`:

```json
{
  "headline": "one line for the opening slide",
  "chapters": [{ "month": "YYYY-MM", "title": "max 6 words", "line": "one sentence" }],
  "wordsBlurb": "1-2 short sentences about their words of the year",
  "styleBlurb": "1-2 short sentences about how they talk to Claude",
  "connectorsBlurb": "one sentence about their connectors",
  "personality": {
    "why": "1-2 sentences: why they are this type, citing their real evidence",
    "roast": "one light, kind roast"
  },
  "goals": [
    { "title": "max 8 words", "why": "one evidence sentence", "firstStep": "one concrete first step in Claude Code" }
  ],
  "tips": [{ "title": "short", "evidence": "what in their data triggered it", "tip": "what to do" }],
  "closing": "one sentence sign-off"
}
```

Rules for the writing:
- **Be punchy.** The page is set like a poster: huge type, bold color, one idea per screen. Write to match. Use short sentences, lead with the number or the quote, and cut every word that is not doing work. If a line could be on a billboard, it is right.
- **Be specific.** Use their real project names, phrases, months, session titles and numbers from `brief.json`. Quote their own words where it lands, such as their signature phrase or their 3am prompt.
- **Do not invent numbers.** Use only figures in `brief.json`. Accurate rounding is fine: "nearly tripled" for a ratio of 2.72, or "28%" for 0.28. Numbers inside the person's own quoted words are fine too. Do not fabricate events either: chapter lines must match what the prompt sample shows for that month.
- **Chapters:** `moments.chapters[].topics` are that month's most frequent themes. `standoutTopic` is the theme that was most unusual for a Claude Code user that month. Session titles exist only for the last 30 days.
- **Chapter titles:** one entry per month in `moments.chapters`, with the same `month` values. Give each month a title like an episode name, for example "The Great Auth Rewrite".
- **Goals (exactly 3):** ground each in `trajectory` (rising topics, rising projects, rising connectors, recent skills) and in what the recent prompts are reaching for. Frame them as predictions ("You're heading toward…"). Each `firstStep` is something they could do in Claude Code tomorrow.
- **Tips (exactly 5):** start from `coaching.tips`. They are evidence-backed, so keep their substance and make the wording personal. You can freely swap in any of `coaching.alternates`, which are also evidence-backed. Separately, you may add at most two tips of your own based on clear patterns in the prompts. Only recommend features that exist: plan mode (Shift+Tab or `/plan`), `/init` and CLAUDE.md, skills in `.claude/skills/`, subagents, hooks (`/hooks`), `/compact`, `/clear`, `/context`, `/resume` and `claude --continue`, `/rewind` (or Esc twice), `/model`, `/effort`, `/mcp`, `/permissions`, `/fewer-permission-prompts`, `@`-mentioning files, pasting screenshots with Ctrl+V, `/statusline`, `/code-review`, `/security-review`, `/insights`, `/usage`, and the `cleanupPeriodDays` setting.
- **Length:** every screen is scaled to fit without scrolling, so long text simply gets smaller. Keep to these word limits:
  - headline 14
  - wordsBlurb, styleBlurb and connectorsBlurb 32 each
  - personality `why` 48 and `roast` 30
  - chapter title 6 and line 24
  - goal title 8, `why` 28 and `firstStep` 24
  - tip title 8, `evidence` 26 and `tip` 32
  - closing 16
- **Tone:** second person, warm, funny where it is earned, never mean. Keep the roast about habits, not about the person. No emojis.
- **Privacy and sensitivity:**
  - If the brief shows `redacted: true` or project names are null, do not name projects.
  - Never quote anything sensitive: health, relationships, money or legal trouble, or anything that looks like a credential.
  - Do not name other people (colleagues, clients, friends). Naming the person's own projects and companies is fine.
  - The page also shows some automatically picked moments: `moments.first`, `latestNight`, `repeated`, `signaturePhrase`, `recentTitles` and `wordsOfYear`. If any of them is sensitive or would embarrass the person, add its key to `"hideMoments": ["latestNight"]` in narrative.json.
  - To drop a single word, such as someone's first name, from the words of the year and the signature phrase, add it to `"hideWords": ["name"]`. Hidden items are removed from the page file entirely, not just from the screen.

## 5. Render and hand over

```bash
node "${CLAUDE_PLUGIN_ROOT}/src/cli.mjs" render --dir "<dir>" --narrative "<dir>/narrative.json"
```

This writes the page and opens it in the browser. If it prints `warning:` lines (wrong goal or tip count, a missing chapter, numbers not found in the data, text over the length limits), fix narrative.json and run render again. Then reply with:
- the page path
- their type and match %
- their top goal (`goals[0]`)
- one line on sharing:
  - every screen has a PNG button
  - the last screen can download the whole story as a video with music
  - the share card is the one that is safe to post publicly, since it has no prompt text or project names

If the transcripts only covered about 30 days, mention once that adding `"cleanupPeriodDays": 365` to `~/.claude/settings.json` gives next year's Wrapped the full year. Also mention that this plugin's SessionEnd hook keeps a small summary of each session from now on.
