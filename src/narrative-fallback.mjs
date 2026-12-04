// Rule-based narrative for `npx` mode. In skill mode Claude writes the same shape (see schema below)
// from the person's real prompts, which is far more personal; this is the honest, data-only floor.
import { fmtInt, MONTHS } from './util.mjs';

export const NARRATIVE_SCHEMA = {
  version: 1,
  headline: 'string: one line for the intro slide',
  chapters: [{ month: 'YYYY-MM', title: 'string, max 6 words', line: 'one sentence' }],
  wordsBlurb: 'string: one or two sentences about their words of the year',
  styleBlurb: 'string: one or two sentences about how they talk to Claude',
  connectorsBlurb: 'string: one sentence about their connectors',
  personality: { why: '2-3 sentences, second person, tied to their evidence', roast: 'one light, kind roast line' },
  goals: [{ title: 'max 8 words', why: 'one evidence sentence', firstStep: 'one concrete Claude Code first step' }],
  tips: [{ title: 'string', evidence: 'string', tip: 'string' }],
  closing: 'one sentence sign-off',
  hideMoments: ['optional: any of first, latestNight, repeated, signaturePhrase, recentTitles, wordsOfYear'],
  hideWords: ['optional: single words to drop from words of the year and the signature phrase'],
};

export const HIDEABLE_MOMENTS = ['first', 'latestNight', 'repeated', 'signaturePhrase', 'recentTitles', 'wordsOfYear'];

const GOALS = {
  business: ['Turn a project into a real business', 'Ask Claude in plan mode for a one-page business plan, then build the waitlist page from it.'],
  product: ['Ship a product people come back to', 'Have Claude turn your user feedback into a ranked feature list before you build the next thing.'],
  marketing: ['Build a marketing engine that runs itself', 'Ask Claude to draft a 30-day content and SEO plan, then automate the parts you repeat.'],
  sales: ['Fill the pipeline with real conversations', 'Have Claude build a small lead list and personalized outreach drafts you review before sending.'],
  finance: ['Put your money on autopilot', 'Ask Claude to build a script that categorizes your expenses from a CSV export.'],
  ops: ['Make deploys boring', 'Ask Claude to write a one-command deploy script and a CI check, then never deploy by hand again.'],
  debug: ['Spend less time fixing, more time building', 'Add tests around the code you fix most often, and run /code-review before each push.'],
  testing: ['Reach real confidence in your code', 'Ask Claude to find your untested critical paths and write tests for the top three.'],
  security: ['Lock down what you have built', 'Run /security-review on your main project and fix what it finds.'],
  data: ['Make decisions from your own dashboards', 'Have Claude build one dashboard with the three numbers you check most.'],
  automation: ['Automate the work you keep doing by hand', 'List your three most repeated weekly tasks and ask Claude to build the first automation in plan mode.'],
  ai: ['Build your own AI agents', 'Ask Claude to scaffold a small agent with one tool and one job, then grow it from there.'],
  design: ['Develop a signature design style', 'Ask Claude to extract a small design system (colors, type, spacing) from your best project.'],
  content: ['Become a consistent creator', 'Have Claude build a skill that turns your notes into a week of posts in your voice.'],
  writing: ['Write something long and finished', 'Ask Claude to outline it in plan mode, then draft one section a day.'],
  games: ['Ship a game someone else plays', 'Ask Claude for the smallest playable version of your idea and share it within a week.'],
  mobile: ['Get an app into the store', 'Have Claude list every step to store submission and work through them one by one.'],
  learning: ['Go deep on one subject', 'Ask Claude to build you a four-week study plan with small projects for each week.'],
  research: ['Turn your research into a body of work', 'Have Claude collect your findings into a living doc with sources you can share.'],
  frontend: ['Build interfaces that feel great', 'Pick your best screen and ask Claude for a polish pass on spacing, motion and states.'],
  backend: ['Build a backend that scales without you', 'Ask Claude to review your schema and API for the next 10x of users.'],
  refactor: ['Pay down the debt and move faster', 'Ask Claude to map the messiest module and refactor it behind tests.'],
  docs: ['Make your projects self-explaining', 'Run /init in each project and ask Claude to write the README you wish existed.'],
  ideas: ['Turn big ideas into one real experiment', 'Pick the idea you mention most and ask Claude for the smallest test of it.'],
  humor: ['Make something that makes people laugh', 'Ask Claude to prototype your funniest idea as a tiny web toy.'],
  community: ['Build a community around your work', 'Have Claude set up a simple page and a weekly update you can send to members.'],
  performance: ['Make everything you ship fast', 'Ask Claude to profile your slowest page or endpoint and fix the biggest cost.'],
  release: ['Ship on a steady rhythm', 'Ask Claude to set up a release checklist and changelog you can run each week.'],
  verify: ['Build systems you can trust', 'Ask Claude to add checks that prove your critical flows work, every time.'],
  comms: ['Get your inbox and calendar under control', 'Connect your email and calendar and ask Claude for a daily briefing.'],
  architecture: ['Design a system you are proud of', 'Ask Claude to write a design doc for your main project and challenge the weak spots.'],
  animation: ['Make interfaces that move beautifully', 'Pick one interaction and ask Claude to animate it with proper easing and reduced-motion support.'],
};

function roastFor(w) {
  const s = w.signals;
  const st = w.facts.style;
  const lines = [];
  if (s.night.value > 0.75) lines.push(`${Math.round(s.night.raw * 100)}% of your prompts were sent after 10pm. Your sleep schedule would like a word.`);
  if (st.vagueFixCount > 30) lines.push(`You typed some version of "fix it" ${fmtInt(st.vagueFixCount)} times. Claude never once got a stack trace with it.`);
  if (st.pleaseCount + st.thanksCount > 100) lines.push(`You said please or thanks ${fmtInt(st.pleaseCount + st.thanksCount)} times. When the robots take over, you are on the safe list.`);
  if (s.verbose.value < 0.2) lines.push('Your prompts are so short Claude has started reading between the lines.');
  if (s.verbose.value > 0.85) lines.push('Some of your prompts were longer than the code they produced.');
  if (s.breadth.value > 0.85) lines.push(`${w.facts.totals.projects} projects. Finishing one is optional, apparently.`);
  if (w.moments.capsPrompts > 5) lines.push(`You wrote ${w.moments.capsPrompts} prompts in ALL CAPS. Claude heard you the first time.`);
  if (w.moments.dropped?.name) lines.push(`${w.moments.dropped.name} is still waiting for you to come back.`);
  return lines[0] || 'Claude has seen your prompts. Claude is not judging. Much.';
}

export function fallbackNarrative(w) {
  const f = w.facts;
  const p = w.personality.primary;
  const chapters = w.moments.chapters.map((c) => ({
    month: c.month,
    title: c.topProject ? `The ${c.topProject} era` : `A month of ${c.standoutTopic || 'building'}`,
    line: `${fmtInt(c.prompts)} prompts${c.topics.length ? `, mostly ${c.topics.slice(0, 2).join(' and ')}` : ''}.`,
  }));

  const goals = [];
  for (const r of w.trajectory.rising) {
    const g = GOALS[r.topic];
    if (!g || goals.length >= 3) continue;
    const why = w.trajectory.comparable
      ? `Your ${r.topic} prompts grew ${r.ratio >= 10 ? 'more than 10' : r.ratio.toFixed(1)}x in the last ${w.trajectory.recentDays} days.`
      : `${fmtInt(r.recentCount)} of your recent prompts were about ${r.topic}.`;
    goals.push({ title: g[0], why, firstStep: g[1] });
  }
  for (const rp of w.trajectory.risingProjects) {
    if (goals.length >= 3 || !rp.name) break;
    goals.push({ title: `Take ${rp.name} all the way`, why: `${rp.name} got ${fmtInt(rp.recentPrompts)} prompts in the last ${w.trajectory.recentDays} days${rp.isNew ? ', and it is brand new' : ''}.`, firstStep: `Run /init in ${rp.name} and ask Claude in plan mode what stands between it and launch.` });
  }
  // Not enough growth signal: lean on the person's strongest themes of the year.
  const strongest = Object.entries(w.signals)
    .filter(([k]) => k.startsWith('t_'))
    .sort((a, b) => b[1].value - a[1].value)
    .map(([k]) => k.slice(2));
  for (const topic of strongest) {
    if (goals.length >= 2) break;
    const g = GOALS[topic];
    if (!g || goals.some((x) => x.title === g[0])) continue;
    const n = f.topics['t_' + topic]?.count || 0;
    goals.push({ title: g[0], why: `${topic.charAt(0).toUpperCase() + topic.slice(1)} was one of your defining themes this year (${fmtInt(n)} prompts).`, firstStep: g[1] });
  }
  if (goals.length < 3) goals.push({ title: 'Your next chapter', why: `As ${p.name}, this is where people like you tend to go.`, firstStep: p.nextChapter });
  while (goals.length < 3) {
    const topic = strongest.find((t) => GOALS[t] && !goals.some((x) => x.title === GOALS[t][0]));
    if (!topic) break;
    goals.push({ title: GOALS[topic][0], why: 'One of your stronger themes this year.', firstStep: GOALS[topic][1] });
  }

  const because = p.because.map((b) => b.evidence);
  const why = because.length
    ? `The evidence: ${because.join('; ')}. That is ${p.name} energy.`
    : `You are ${p.name}. ${p.tagline}`;

  const topWords = w.moments.wordsOfYear.slice(0, 3).map((x) => `"${x.word}"`);
  const peak = w.moments.peakHour;
  const conn = f.connectors;
  const connectorCount = conn.everConnected.length + conn.configured.length;
  const [y, m] = [new Date(f.window.to).getFullYear(), new Date(f.window.to).getMonth()];

  return {
    version: 1,
    source: 'fallback',
    headline: f.time?.hoursRounded >= 1
      ? `${fmtInt(f.totals.prompts)} prompts. ${fmtInt(f.time.hoursRounded)} ${f.time.hoursRounded === 1 ? 'hour' : 'hours'}. One very particular year.`
      : `${fmtInt(f.totals.prompts)} prompts. ${fmtInt(f.totals.activeDays)} days. One very particular year.`,
    chapters,
    wordsBlurb: topWords.length ? `${topWords.join(', ')}: the words you kept coming back to.` : 'You let your code do the talking.',
    styleBlurb: `A typical prompt of yours is ${Math.round(f.style.medianWords)} words, and you were most alive around ${((peak + 11) % 12) + 1}${peak < 12 ? 'am' : 'pm'}.`,
    connectorsBlurb: connectorCount ? `You plugged Claude into ${connectorCount} connectors this year.` : 'No connectors yet. Claude is waiting to meet your other tools.',
    personality: { why, roast: roastFor(w) },
    goals: goals.slice(0, 3),
    tips: w.coaching.tips.map(({ title, evidence, tip }) => ({ title, evidence, tip })),
    closing: `That was your ${MONTHS[m] === 'December' ? y : f.window.label} in Claude Code. Same time next year?`,
  };
}

// Validates a narrative written by Claude; fills gaps from the fallback so rendering never breaks.
export function mergeNarrative(custom, fallback) {
  if (!custom || typeof custom !== 'object') return fallback;
  const str = (v, d) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, 600) : d);
  const arr = (v) => (Array.isArray(v) ? v : []);
  const chaptersByMonth = Object.fromEntries(arr(custom.chapters).filter((c) => c && c.month).map((c) => [c.month, c]));
  const goals = arr(custom.goals).filter((g) => g && g.title).slice(0, 3).map((g) => ({ title: str(g.title, ''), why: str(g.why, ''), firstStep: str(g.firstStep, '') }));
  const tips = arr(custom.tips).filter((t) => t && t.title && t.tip).slice(0, 5).map((t) => ({ title: str(t.title, ''), evidence: str(t.evidence, ''), tip: str(t.tip, '') }));
  return {
    version: 1,
    source: 'claude',
    headline: str(custom.headline, fallback.headline),
    chapters: fallback.chapters.map((c) => ({ month: c.month, title: str(chaptersByMonth[c.month]?.title, c.title), line: str(chaptersByMonth[c.month]?.line, c.line) })),
    wordsBlurb: str(custom.wordsBlurb, fallback.wordsBlurb),
    styleBlurb: str(custom.styleBlurb, fallback.styleBlurb),
    connectorsBlurb: str(custom.connectorsBlurb, fallback.connectorsBlurb),
    personality: { why: str(custom.personality?.why, fallback.personality.why), roast: str(custom.personality?.roast, fallback.personality.roast) },
    goals: goals.length === 3 ? goals : [...goals, ...fallback.goals].slice(0, 3),
    tips: tips.length >= 3 ? tips : fallback.tips,
    closing: str(custom.closing, fallback.closing),
    hideMoments: arr(custom.hideMoments).filter((k) => HIDEABLE_MOMENTS.includes(k)),
    hideWords: arr(custom.hideWords).filter((x) => typeof x === 'string' && x.trim()).slice(0, 30).map((x) => x.trim().toLowerCase()),
  };
}

// Checks a narrative Claude wrote against the data. Returns human-readable warnings (empty = good).
export function checkNarrative(custom, w) {
  const warn = [];
  if (!custom || typeof custom !== 'object') return ['narrative.json is missing or not valid JSON'];
  const goals = Array.isArray(custom.goals) ? custom.goals.filter((g) => g?.title && g?.why && g?.firstStep) : [];
  const tips = Array.isArray(custom.tips) ? custom.tips.filter((t) => t?.title && t?.tip) : [];
  if (goals.length !== 3) warn.push(`goals: expected exactly 3 complete goals, got ${goals.length}`);
  if (tips.length !== 5) warn.push(`tips: expected exactly 5 complete tips, got ${tips.length}`);
  const months = new Set((custom.chapters || []).map((c) => c?.month));
  const missing = w.moments.chapters.map((c) => c.month).filter((m) => !months.has(m));
  if (missing.length) warn.push(`chapters: no entry for ${missing.join(', ')}`);
  for (const k of ['headline', 'wordsBlurb', 'styleBlurb', 'connectorsBlurb', 'closing']) if (!custom[k]) warn.push(`${k}: missing`);
  if (!custom.personality?.why || !custom.personality?.roast) warn.push('personality: needs both why and roast');
  // Every screen is scaled to fit without scrolling, so overlong text just gets smaller. Short lines also hit harder.
  const words = (s) => (String(s ?? '').match(/\S+/g) || []).length;
  const over = [];
  const limit = (label, s, max) => { if (s && words(s) > max) over.push(`${label} (${words(s)} words, max ${max})`); };
  limit('headline', custom.headline, 14);
  for (const k of ['wordsBlurb', 'styleBlurb', 'connectorsBlurb']) limit(k, custom[k], 32);
  limit('closing', custom.closing, 16);
  limit('personality.why', custom.personality?.why, 48);
  limit('personality.roast', custom.personality?.roast, 30);
  (custom.chapters || []).forEach((c) => { limit(`chapter ${c?.month} title`, c?.title, 6); limit(`chapter ${c?.month} line`, c?.line, 24); });
  goals.forEach((g, i) => { limit(`goal ${i + 1} title`, g.title, 8); limit(`goal ${i + 1} why`, g.why, 28); limit(`goal ${i + 1} firstStep`, g.firstStep, 24); });
  tips.forEach((t, i) => { limit(`tip ${i + 1} title`, t.title, 8); limit(`tip ${i + 1} evidence`, t.evidence, 26); limit(`tip ${i + 1} tip`, t.tip, 32); });
  if (over.length) warn.push(`too long, shorten so the screens stay readable: ${over.join('; ')}`);
  // Numbers outside quotes must exist somewhere in the data (rounded percentages appear in the evidence text).
  const known = new Set((JSON.stringify(w).match(/\d[\d,]*(?:\.\d+)?/g) || []).map((n) => n.replace(/,/g, '')));
  const strip = (s) => String(s).replace(/"[^"]*"|“[^”]*”|'[^']*'/g, ' ');
  const texts = [custom.headline, custom.wordsBlurb, custom.styleBlurb, custom.connectorsBlurb, custom.closing, custom.personality?.why, custom.personality?.roast,
    ...goals.flatMap((g) => [g.title, g.why, g.firstStep]), ...tips.flatMap((t) => [t.title, t.evidence, t.tip]), ...(custom.chapters || []).flatMap((c) => [c?.title, c?.line])];
  const unknown = new Set();
  for (const t of texts.filter(Boolean)) {
    for (const n of strip(t).match(/\d[\d,]*(?:\.\d+)?/g) || []) {
      const v = n.replace(/,/g, '').replace(/\.$/, '');
      if (Number(v) >= 10 && !known.has(v) && !/^20\d\d$/.test(v)) unknown.add(n);
    }
  }
  if (unknown.size) warn.push(`numbers not found in the data (check them): ${[...unknown].slice(0, 10).join(', ')}`);
  return warn;
}
