// Trait badges: small, fun labels read straight off one or two signals.
export const BADGES = [
  { id: 'night-owl', name: 'Night Owl', test: (s) => s.night.value > 0.7, why: (s) => s.night.evidence },
  { id: 'early-bird', name: 'Early Bird', test: (s) => s.early.value > 0.7, why: (s) => s.early.evidence },
  { id: 'weekend-warrior', name: 'Weekend Warrior', test: (s) => s.weekend.value > 0.7, why: (s) => s.weekend.evidence },
  { id: 'sprinter', name: 'Sprinter', test: (s) => s.burst.value > 0.7, why: (s) => s.burst.evidence },
  { id: 'streak-keeper', name: 'Streak Keeper', test: (s) => s.streak.value > 0.8, why: (s) => s.streak.evidence },
  { id: 'marathoner', name: 'Marathoner', test: (s) => s.marathon.value > 0.75, why: (s) => s.marathon.evidence },
  { id: 'minimalist', name: 'Minimalist', test: (s) => s.verbose.value < 0.25, why: (s) => s.verbose.evidence },
  { id: 'novelist', name: 'Novelist', test: (s) => s.verbose.value > 0.75, why: (s) => s.verbose.evidence },
  { id: 'loyalist', name: 'Loyalist', test: (s) => s.focus.value > 0.75, why: (s) => s.focus.evidence },
  { id: 'project-hopper', name: 'Project Hopper', test: (s) => s.breadth.value > 0.75 && s.focus.value < 0.5, why: (s) => s.breadth.evidence },
  { id: 'well-mannered', name: 'Well-Mannered', test: (s) => s.polite.value > 0.75, why: (s) => s.polite.evidence },
  { id: 'slash-master', name: 'Slash Master', test: (s) => s.slash.value > 0.75, why: (s) => s.slash.evidence },
  { id: 'copy-paster', name: 'Copy-Paster', test: (s) => s.paste.value > 0.8, why: (s) => s.paste.evidence },
  { id: 'curious-mind', name: 'Curious Mind', test: (s) => s.questions.value > 0.75, why: (s) => s.questions.evidence },
  { id: 'web-crawler', name: 'Web Crawler', test: (s) => s.web.value > 0.8, why: (s) => s.web.evidence },
  { id: 'connector-collector', name: 'Connector Collector', test: (s) => s.mcp.value > 0.75, why: (s) => s.mcp.evidence },
  { id: 'agent-boss', name: 'Agent Boss', test: (s) => s.delegate.value > 0.8, why: (s) => s.delegate.evidence },
];

export function computeBadges(signals, limit = 5) {
  return BADGES.filter((b) => {
    try {
      return b.test(signals);
    } catch {
      return false;
    }
  })
    .map((b) => ({ id: b.id, name: b.name, why: b.why(signals) }))
    .slice(0, limit);
}
