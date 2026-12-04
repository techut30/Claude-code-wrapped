# Claude Code Wrapped

[![tests](https://github.com/techut30/Claude-code-wrapped/actions/workflows/test.yml/badge.svg)](https://github.com/techut30/Claude-code-wrapped/actions/workflows/test.yml)

A Spotify-Wrapped-style year in review built from your own local Claude Code data. It is a tap-through story with music. It covers your personality type, the chapters of your year, what you are heading toward next year, and how to get more out of Claude Code. Save any screen as an image, or the whole story as a video.

Everything is read from files on your computer. Nothing is uploaded.

## What you get

Up to 23 screens. Each one is scaled to fit your screen, so there is no scrolling and no cut-off text.

| Screen | What it shows | Built from |
|---|---|---|
| Intro | A one-line headline for your year | Everything |
| The year in numbers | Prompts, sessions, active days, projects, words typed | Prompt history |
| **Time on the clock** | Hours spent in Claude Code, converted to days and 40-hour work weeks, plus your longest day | Times of your prompts |
| Day by day | A heatmap of the year and your biggest day | Prompt history |
| Streaks and big days | Longest and current streak, busiest month, longest session | Prompt history |
| When you work | Prompts by hour and weekday, night owl or early bird | Prompt history |
| Chapters of your year | One titled chapter per month, over two screens | Prompt history, read by Claude |
| Where your time went | Top projects, a comeback and a project you dropped | Prompt history |
| Words of the year | Your most used words and signature phrase | Prompt history |
| How you talk to Claude | Questions vs orders, please and thanks, your most repeated prompt | Prompt history |
| Slash commands and skills | Your go-to commands and favorite skills | Prompt history, skill counters |
| Connectors | MCP servers connected, called, mentioned and unused | Claude Code config, transcripts, prompts |
| Models and tokens | Tokens by model, words Claude wrote, API-equivalent cost | Recent transcripts |
| What Claude did for you | Tool calls, lines added and removed, subagent runs | Recent transcripts |
| Moments only you would know | Your first prompt of the year and your latest-night prompt | Prompt history |
| **Your personality** | 1 of 50 types, match %, badges and a gentle roast | All of the above |
| Why this type | The evidence in your own numbers, and your two closest other types | All of the above |
| About your type | Description, strengths, blind spots and superpower | The archetype |
| **Where you're heading** | 3 predicted goals, each with a first step in Claude Code | What grew in your last 90 days |
| **Use Claude Code better** | 5 tips triggered by your own habits, over two screens | All of the above |
| Share it | A share card, plus video and image downloads | Your type and counts |

### The look

Every screen has its own color scheme, big condensed type and a moving backdrop: rotating rings of text, rolling waves, sunbursts, drifting shapes and giant tone-on-tone type. A color sweep carries you from one screen to the next, and the personality screens take their colors from your type. The backdrop is drawn on a canvas by one painter, so the page, the PNGs and the video all show the same picture. If your system asks for reduced motion, the backdrop holds still and screens simply fade.

### How the hours are counted

Claude Code does not record time spent, so it is estimated from the times of your prompts. All sessions are laid on one timeline, so two sessions running side by side are not counted twice. A gap of up to 15 minutes between prompts counts in full. A longer gap ends the sitting, and each sitting gets 5 extra minutes for reading the last answer. On the machine this was built on, that came within 1% of the activity measured from a month of full transcripts.

### Music

An original loop is generated live in your browser, so there are no audio files.
- Its tempo and key follow your personality family, and the melody pattern comes from your type.
- It starts soft, adds drums as the story goes on, and lands a drop on your personality reveal.
- It starts on your first tap, because browsers block sound until then.
- Mute it with the speaker button or the M key. The page remembers your choice.

### Save and share

- **PNG on every screen.** The PNG button in the bottom bar saves the current screen at 1080×1920, which is story size.
- **The reel.** On the last screen, **Download video** records every screen as a story with moving backdrops, color sweeps, a progress bar and the music. It takes about 1.5 minutes because it records in real time, so keep the tab open. Chrome, Edge and Safari save MP4; Firefox saves WebM.
- **The share card.** A PNG with only your type, counts, heatmap and badges. This is the one that is safe to post anywhere.

The screen PNGs and the video show everything on the screens, including quotes from your prompts and your project names. Look them over before you post them, or build with `--redact`.

## Get your Wrapped

You need Claude Code and Node 18.17 or newer. There are no other dependencies. It runs on Windows, macOS and Linux, and the tests run on all three for every change.

On Windows, use PowerShell, Command Prompt or Git Bash. Check Node with `node --version`; if that fails, install Node from nodejs.org and open a new terminal.

### As a Claude Code plugin (recommended)

In plugin mode, Claude reads a sample of your prompts and writes your chapters, goals and tips in your own words.

Start Claude Code by typing `claude` in your terminal. Then type these two commands **inside Claude Code**, one at a time:

```
/plugin marketplace add techut30/Claude-code-wrapped
/plugin install cc-wrapped@cc-wrapped
```

They are Claude Code commands, so PowerShell, Command Prompt or bash will not recognize them on their own. If you would rather stay in your terminal, these do the same thing:

```bash
claude plugin marketplace add techut30/Claude-code-wrapped
claude plugin install cc-wrapped@cc-wrapped
```

Then, in a new Claude Code session, run `/cc-wrapped:wrapped`, or just `/wrapped` if no other command uses that name. From a local clone, use `/plugin marketplace add /path/to/Claude-code-wrapped` instead.

The skill does five things:
1. It runs the stats on your machine.
2. Claude reads about 350 of your past prompts, spread across the year. Credentials are masked first.
3. Claude corrects the keyword-based topic scores, and the matcher picks your type.
4. Claude writes the story. The script checks it for invented numbers, wrong counts and text too long for a screen.
5. It opens the page.

Options: `/wrapped --year 2026`, `/wrapped --since 180d`, `/wrapped --redact`.

### Without Claude

```bash
git clone https://github.com/techut30/Claude-code-wrapped
cd Claude-code-wrapped
node src/cli.mjs                # last 365 days
node src/cli.mjs --year 2026    # a calendar year
node src/cli.mjs --redact       # hide project names and session titles
```

This uses a built-in, rule-based narrative. The page is written to `~/claude-wrapped-<year>.html` and opens in your browser.

## The 50 personality types

| Builders | Operators | Creators | Thinkers | Leaders |
|---|---|---|---|---|
| Founder | Operator | Entertainer | Philosopher | Conductor |
| Architect | Automator | Storyteller | Scientist | Delegator |
| Shipper | Firefighter | Designer | Researcher | Product Mind |
| Tinkerer | Detective | Animator | Teacher | Growth Hacker |
| Craftsperson | Integrator | Game Maker | Student | Marketer |
| Prototyper | Gardener | Content Machine | Analyst | Dealmaker |
| Indie Hacker | Release Captain | Brand Builder | Strategist | Chief of Staff |
| Refactorer | Optimizer | Curator | Explorer | Community Builder |
| Full-Stack Juggler | Sentinel | Showrunner | Skeptic | AI Whisperer |
| Mobile Maker | Librarian | Wordsmith | Visionary | Polymath |

Each type has:
- a tagline and a detailed description
- 3 strengths and 2 blind spots
- a superpower and a growth tip
- a "next chapter"
- a fictional or historical vibe
- its own color palette

See [`src/personality/archetypes.json`](src/personality/archetypes.json).

## How scoring works

1. **Signals.** Your data becomes 56 signals, each from 0 to 1, where 0.5 is a typical Claude Code user.
   - **Rhythm:** night or early hours, weekends, streaks, consistency, focus, how many new projects you start
   - **Style:** prompt length, questions vs orders, politeness, slash commands, pasting, planning, quick follow-ups
   - **Tools:** building, reading, shell, web, subagents, MCP, skills
   - **Topics:** 32 themes, such as business, automation, design, debugging and AI

   Topic scores come from keyword lexicons and are compared with your own average, so long prompts do not light up every topic. In plugin mode, Claude's reading of your prompts is averaged in.
2. **Matching.** Each type is a sparse weight vector over those signals. Your type is the one with the highest cosine similarity to your centered signal vector. The result is deterministic, and the page shows the evidence behind it.
3. **Quality checks.** The tests guarantee four things:
   - Every type is reachable.
   - Simulated people with random noise on all 56 signals still land on the type they lean toward.
   - No two types are near-duplicates.
   - Across 10,000 random people, no type wins more than 6% of the time.

Run `node src/cli.mjs stats --explain` to see your full ranking and evidence.

## Privacy

- **Nothing leaves your machine.** There are no network calls. The page is a single local HTML file, with no external scripts, fonts or audio.
- **Only whitelisted config is read.** From `~/.claude.json`, only skill and plugin counters and connector and MCP server names are read. Account details, env values, headers and URLs never reach the output.
- **Credentials are masked.** API keys, tokens, private keys, connection strings and passwords pasted into prompts become `[secret]` before anything is written or shown.
- **The share card is safe to post.** It never contains prompt text or project names. `--redact` also hides project names and session titles everywhere else.
- **Claude can hide things.** In plugin mode, Claude leaves sensitive topics out of the story. It can remove an automatically picked moment (`hideMoments`) or a single word, such as a colleague's name (`hideWords`). Hidden items are removed from the page file itself, not just from the screen.
- **Claude reads only inside your session.** In plugin mode, Claude reads the prompt sample in your own Claude Code session.

## Keep the whole year next time

Claude Code deletes full transcripts after `cleanupPeriodDays`, which is 30 by default. Your typed-prompt history is kept, so the year-long screens are complete. Token, tool and connector-call stats cover only the transcripts that still exist, and those screens say so.

For full detail next year:
- **Keep transcripts longer.** Add `"cleanupPeriodDays": 365` to `~/.claude/settings.json`.
- **Keep the session ledger.** The plugin's SessionEnd hook saves a small summary of each session to `~/.claude-wrapped/ledger.jsonl`, which outlives the cleanup. The summary covers models, tokens, tool counts, lines changed and the session title, but no prompt text.
- **Backfill once.** Run `node src/cli.mjs backfill` once to save summaries of the transcripts you have today.

## CLI

```
node src/cli.mjs [all]            Build your Wrapped and open it (the default)
node src/cli.mjs stats            Write wrapped.json, brief.json and prompts-sample.json (used by the skill)
node src/cli.mjs rescore --refine refine.json
node src/cli.mjs render [--narrative narrative.json]
node src/cli.mjs backfill         Save summaries of current transcripts to the ledger
node src/cli.mjs ledger-hook      SessionEnd hook entry (reads hook JSON on stdin)

Options: --year YYYY, --since 365d, --redact, --explain, --out <file>, --dir <dir>, --no-open, --claude-dir <dir>
```

After `npm link`, the same commands work as `cc-wrapped <command>`.

## Browser support

Tested in Chrome and Safari (WebKit): layout, music, PNG export and video export. Edge and Brave use Chrome's engine. Firefox should work and saves the video as WebM, but it has not been tested yet.

## Project layout

```
.claude-plugin/        plugin manifest, marketplace entry, icon
skills/wrapped/        the /wrapped skill (SKILL.md)
hooks/hooks.json       SessionEnd hook that keeps the session ledger
src/sources/           readers for prompt history, transcripts, stats cache, config, projects and the ledger
src/facts.mjs          yearly facts from all sources
src/signals.mjs        the 56 signals and their evidence
src/personality/       the 50 archetypes, the matcher and trait badges
src/moments.mjs        personal moments, words of the year, chapters
src/trajectory.mjs     what is rising, for the predicted goals
src/coach/rules.mjs    coaching rules behind the tips
src/narrative-fallback.mjs  built-in narrative and the checks on Claude's narrative
src/render/            the story page template and renderer
src/cli.mjs            command-line entry point
test/                  node:test suites
```

## Development

```bash
npm test                          # 33 tests: parsers, privacy, injection, coaching, narrative checks, Windows paths, the CLI, personality
node src/cli.mjs stats --explain
claude plugin validate .
```

The data formats Claude Code writes are undocumented and change between versions. Every parser skips records it does not recognize. If a screen looks wrong after a Claude Code update, please open an issue with your Claude Code version.

## License

MIT
