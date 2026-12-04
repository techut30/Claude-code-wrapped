// Topic lexicons for year-long prompt analysis. Each topic: words/phrases (regex sources) + a baseline
// share (fraction of prompts a typical Claude Code user spends on it). In skill mode Claude refines
// these scores by reading a sample of prompts; this file is the deterministic floor.

const T = (base, words) => ({ base, re: new RegExp(`\\b(?:${words.join('|')})\\b`, 'gi') });

export const TOPICS = {
  t_business: T(0.04, ['startup', 'startups', 'founder', 'founders', 'customers?', 'revenue', 'pricing', 'business', 'b2b', 'b2c', 'saas', 'pitch', 'pitch deck', 'investors?', 'vcs?', 'yc', 'fundrais\\w*', 'market fit', 'mrr', 'arr', 'competitors?', 'go[- ]to[- ]market', 'clients?', 'monetiz\\w*', 'business model']),
  t_product: T(0.05, ['features?', 'users?', 'onboarding', 'roadmap', 'mvp', 'user flow', 'feedback', 'requirements?', 'use cases?', 'personas?', 'product', 'waitlist', 'retention', 'ux flow']),
  t_marketing: T(0.02, ['seo', 'marketing', 'ads?', 'campaigns?', 'funnel', 'landing page', 'brand awareness', 'organic', 'virality', 'viral', 'audience', 'positioning', 'copywriting', 'ctr', 'conversion', 'growth']),
  t_sales: T(0.01, ['leads?', 'outreach', 'crm', 'deals?', 'cold emails?', 'prospects?', 'sales', 'pipeline', 'demo calls?', 'closing', 'hubspot', 'apollo']),
  t_finance: T(0.01, ['money', 'trading', 'stocks?', 'invoices?', 'budget', 'finance', 'financial', 'salary', 'tax', 'payments?', 'stripe', 'crypto', 'portfolio', 'expenses?', 'settlement']),
  t_ops: T(0.04, ['deploy\\w*', 'docker\\w*', 'servers?', 'ci', 'ci/cd', 'cron', 'logs', 'env vars?', 'environment variables?', 'nginx', 'kubernetes', 'k8s', 'vercel', 'aws', 'gcp', 'hosting', 'dns', 'ssl', 'railway', 'vps', 'ssh', 'infra', 'uptime']),
  t_debug: T(0.12, ['error', 'errors', 'bug', 'bugs', 'broken', 'crash\\w*', 'not working', "doesn'?t work", "isn'?t working", 'fix', 'fixed', 'failing', 'fails', 'failed', 'issue', 'issues', 'debug\\w*', 'stack trace', 'exception', 'undefined', '404', '500', 'wrong']),
  t_testing: T(0.02, ['tests?', 'testing', 'unit tests?', 'e2e', 'coverage', 'qa', 'jest', 'vitest', 'pytest', 'playwright', 'cypress', 'test cases?', 'tdd']),
  t_security: T(0.015, ['auth', 'authentication', 'authori[sz]ation', 'security', 'secure', 'vulnerabilit\\w*', 'secrets?', 'api keys?', 'oauth', 'jwt', 'encrypt\\w*', 'xss', 'csrf', 'sql injection', 'rls', 'row level security', 'rate limit\\w*', 'pentest\\w*']),
  t_data: T(0.025, ['sql', 'csv', 'analytics', 'dashboards?', 'charts?', 'graphs?', 'metrics', 'excel', 'spreadsheets?', 'datasets?', 'pandas', 'bigquery', 'kpis?', 'data analysis', 'visuali[sz]\\w*', 'reporting']),
  t_automation: T(0.02, ['automat\\w*', 'workflows?', 'n8n', 'zapier', 'make\\.com', 'webhooks?', 'schedul\\w*', 'bots?', 'cron jobs?', 'scrap\\w*', 'pipelines?', 'triggers?', 'integrations?']),
  t_ai: T(0.04, ['ai', 'llms?', 'gpt', 'openai', 'anthropic', 'gemini', 'prompts?', 'agents?', 'agentic', 'mcp', 'rag', 'embeddings?', 'fine[- ]?tun\\w*', 'subagents?', 'chatbot', 'model context', 'claude api', 'inference', 'vector']),
  t_design: T(0.04, ['ui', 'ux', 'design', 'designs', 'layout', 'colou?rs?', 'fonts?', 'typography', 'figma', 'spacing', 'padding', 'margins?', 'theme', 'dark mode', 'responsive', 'aesthetic', 'look and feel', 'beautiful', 'pretty', 'mockups?', 'logo']),
  t_content: T(0.015, ['linkedin', 'tweets?', 'twitter', 'youtube', 'captions?', 'reels?', 'tiktok', 'instagram', 'newsletter', 'blog posts?', 'content', 'carousel', 'thumbnails?', 'videos?', 'creators?', 'posting', 'social media']),
  t_writing: T(0.015, ['essay', 'copywriting', 'rewrite', 'rephrase', 'proofread', 'grammar', 'paragraph', 'tone', 'wording', 'draft', 'cover letter', 'bio', 'article', 'letter', 'storytelling', 'headline', 'narrative']),
  t_games: T(0.005, ['game', 'games', 'gameplay', 'sprites?', 'unity', 'godot', 'phaser', 'enemies', 'game engine', 'leaderboard', 'multiplayer', 'puzzle', 'arcade']),
  t_mobile: T(0.01, ['ios', 'android', 'react native', 'expo', 'swift', 'swiftui', 'kotlin', 'flutter', 'mobile', 'app store', 'play store', 'xcode', 'iphone']),
  t_learning: T(0.04, ['explain', 'understand', 'learn', 'learning', 'teach', 'tutorial', 'what is', 'what are', 'how does', 'how do', 'meaning of', 'eli5', 'concept', 'difference between']),
  t_research: T(0.03, ['research', 'compare', 'comparison', 'investigate', 'sources?', 'papers?', 'studies', 'study', 'analy[sz]e', 'analysis', 'find out', 'look up', 'alternatives', 'pros and cons', 'benchmark', 'deep dive']),
  t_frontend: T(0.05, ['react', 'next\\.?js', 'nextjs', 'css', 'tailwind', 'components?', 'pages?', 'html', 'frontend', 'front[- ]end', 'buttons?', 'modal', 'navbar', 'sidebar', 'header', 'footer', 'vue', 'svelte', 'hero section']),
  t_backend: T(0.04, ['api', 'apis', 'endpoints?', 'database', 'db', 'schema', 'postgres\\w*', 'supabase', 'firebase', 'mongo\\w*', 'redis', 'backend', 'back[- ]end', 'server[- ]side', 'graphql', 'rest api', 'migrations?', 'prisma', 'express', 'fastapi', 'django', 'webhook']),
  t_refactor: T(0.015, ['refactor\\w*', 'clean ?up', 'simplif\\w*', 'rename', 'restructur\\w*', 'reorgani[sz]\\w*', 'tech debt', 'dead code', 'dedupe', 'modulari[sz]\\w*', 'extract']),
  t_docs: T(0.012, ['readme', 'docs', 'documentation', 'code comments', 'docstrings?', 'jsdoc', 'changelog', 'claude\\.md', 'wiki', 'guide', 'handbook', 'sop']),
  t_ideas: T(0.012, ['what if', 'future', 'vision', 'imagine', 'meaning', 'philosoph\\w*', 'ideas?', 'brainstorm\\w*', 'think about', 'big picture', 'long[- ]term', 'thoughts on', 'in theory', 'hypothes\\w*']),
  t_humor: T(0.005, ['lol', 'lmao', 'haha\\w*', 'funny', 'joke', 'jokes', 'meme', 'memes', 'gag', 'roast', 'bro', 'dude', 'xd']),
  t_community: T(0.006, ['community', 'discord', 'meetups?', 'hackathons?', 'open source', 'contributors?', 'audience', 'fans', 'followers', 'members area', 'forum']),
  t_performance: T(0.012, ['performance', 'faster', 'slow', 'slower', 'speed', 'latency', 'optimi[sz]\\w*', 'memory leak', 'memory usage', 'cache', 'caching', 'lighthouse', 'bundle size', 'lag', 'laggy']),
  t_release: T(0.015, ['ship', 'shipped', 'shipping', 'release', 'released', 'releases', 'launch', 'launched', 'launching', 'publish\\w*', 'go live', 'went live', 'to production', 'in production', 'pull request', 'changelog', 'app store submission', 'product hunt']),
  t_verify: T(0.015, ['are you sure', 'double[- ]check', 'verify', 'verified', 'verification', 'prove', 'check again', 'did you test', 'make sure', 'is it true', 'sanity check', 'confirm that', 'fact[- ]check']),
  t_comms: T(0.02, ['gmail', 'inbox', 'calendar', 'meetings?', 'slack', 'follow[- ]ups?', 'emails?', 'whatsapp', 'standup', 'agenda', 'schedule a call', 'outlook']),
  t_architecture: T(0.015, ['architecture', 'system design', 'structure', 'scal\\w*', 'patterns?', 'monorepo', 'microservices?', 'modules?', 'design doc', 'data model', 'infrastructure', 'tradeoffs?', 'trade-offs?']),
  t_animation: T(0.006, ['animat\\w*', 'transitions?', 'easing', 'keyframes?', 'motion', 'framer', 'gsap', 'lottie', 'smooth', 'scroll effect', 'parallax', 'hover effect']),
};

// Connector names to spot in prompt text (a year-long proxy for MCP usage). Keys are display names.
export const CONNECTOR_MENTIONS = {
  n8n: /\bn8n\b/i,
  Figma: /\bfigma\b/i,
  Notion: /\bnotion\b/i,
  Slack: /\bslack\b/i,
  Gmail: /\bgmail\b/i,
  'Google Calendar': /\b(?:google )?calendar\b/i,
  'Google Drive': /\b(?:google drive|gdrive|g drive)\b/i,
  GitHub: /\bgithub\b|\bgh\b/i,
  Linear: /\blinear\b/i,
  Jira: /\bjira\b/i,
  Supabase: /\bsupabase\b/i,
  Stripe: /\bstripe\b/i,
  Vercel: /\bvercel\b/i,
  Higgsfield: /\bhiggsfield\b/i,
  Playwright: /\bplaywright\b/i,
  Chrome: /\bchrome\b/i,
  Postgres: /\bpostgres(?:ql)?\b/i,
  Sentry: /\bsentry\b/i,
  Airtable: /\bairtable\b/i,
  HubSpot: /\bhubspot\b/i,
  Zapier: /\bzapier\b/i,
  Canva: /\bcanva\b/i,
  Pencil: /\bpencil\b/i,
  Firecrawl: /\bfirecrawl\b/i,
  Context7: /\bcontext7\b/i,
  Asana: /\basana\b/i,
};

// Returns { topicKey: [matchedWord, ...] } for one prompt (lowercased words, deduped).
export function topicHits(text) {
  const hits = {};
  for (const [key, { re }] of Object.entries(TOPICS)) {
    re.lastIndex = 0;
    const m = text.match(re);
    if (m) hits[key] = [...new Set(m.map((w) => w.toLowerCase()))];
  }
  return hits;
}

import os from 'node:os';

const USERNAME = (() => {
  try {
    return os.userInfo().username.toLowerCase();
  } catch {
    return '';
  }
})();

export const STOPWORDS = new Set(`a about above after again against all also am an and any are aren't as at be because been before being below between both but by can can't cannot could couldn't did didn't do does doesn't doing don't down during each few for from further had hadn't has hasn't have haven't having he her here hers herself him himself his how i i'd i'll i'm i've if in into is isn't it it's its itself just let's me more most mustn't my myself no nor not now of off on once only or other ought our ours ourselves out over own same shan't she should shouldn't so some such than that that's the their theirs them themselves then there there's these they they'd they'll they're they've this those through to too under until up very was wasn't we we'd we'll we're we've were weren't what what's when where which while who whom why will with won't would wouldn't you you'd you'll you're you've your yours yourself yourselves
also want need make like use using used get got go going see one two way thing things something anything everything still even really much many well yes yeah okay ok sure right new now please thanks thank lets let's can could would should will shall may might must code file files claude let know think time take put give add added via etc ive dont doesnt cant wont im youre thats its isnt didnt wasnt arent hasnt havent whats theres heres every first last next back done able sure else instead per already currently based give given tell help try trying check look looking work working works around within without across able each other another kind able those these them then than here there where which while whose ensure provide current way ways part parts lot lots bit little big small good better best great nice fine able set sets run runs running show shows http https www com org io html json localhost`.split(/\s+/).concat(USERNAME ? [USERNAME] : []));
