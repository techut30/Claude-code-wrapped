import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import readline from 'node:readline';

export function claudeDir(opts = {}) {
  return opts.claudeDir || process.env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), '.claude');
}

// ~/.claude.json sits next to ~/.claude by default, or inside CLAUDE_CONFIG_DIR when that is set.
export function claudeJsonPath(opts = {}) {
  if (opts.claudeJson) return opts.claudeJson;
  if (opts.claudeDir) return path.join(opts.claudeDir, '.claude.json');
  if (process.env.CLAUDE_CONFIG_DIR) return path.join(process.env.CLAUDE_CONFIG_DIR, '.claude.json');
  return path.join(os.homedir(), '.claude.json');
}

export function wrappedHome(opts = {}) {
  return opts.wrappedHome || process.env.CC_WRAPPED_HOME || path.join(os.homedir(), '.claude-wrapped');
}

export function readJsonSafe(file, fallback = null) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return fallback;
  }
}

// Streams a JSONL file line by line. Never throws on a missing file.
export async function* readLines(file) {
  let stream;
  try {
    stream = fs.createReadStream(file, { encoding: 'utf8' });
  } catch {
    return;
  }
  const rl = readline.createInterface({ input: stream, crlfDelay: Infinity });
  try {
    for await (const line of rl) if (line) yield line;
  } catch {
    // unreadable file: stop quietly
  } finally {
    rl.close();
    stream.destroy();
  }
}

export function parseJson(line) {
  try {
    return JSON.parse(line);
  } catch {
    return null;
  }
}

export const pad2 = (n) => String(n).padStart(2, '0');
export const dateKey = (d) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
export const monthKey = (d) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}`;
export const DAY_MS = 86400000;
export const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

// Window: { from: ms, to: ms, label }
export function resolveWindow({ year, since, now = Date.now() } = {}) {
  if (year) {
    const y = Number(year);
    return { from: new Date(y, 0, 1).getTime(), to: Math.min(new Date(y + 1, 0, 1).getTime(), now), label: String(y), mode: 'year' };
  }
  let days = 365;
  if (since) {
    const m = String(since).match(/^(\d+)\s*d?$/);
    if (m) days = Number(m[1]);
  }
  const to = now;
  const from = to - days * DAY_MS;
  return { from, to, label: String(new Date(to).getFullYear()), mode: 'rolling', days };
}

export function logistic(x, mid, spread) {
  if (!Number.isFinite(x)) return 0.5;
  return 1 / (1 + Math.exp(-(x - mid) / spread));
}

export function median(arr) {
  if (!arr.length) return 0;
  const s = [...arr].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

export function topN(counts, n = 5) {
  return Object.entries(counts)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, n)
    .map(([name, count]) => ({ name, count }));
}

export function inc(obj, key, by = 1) {
  obj[key] = (obj[key] || 0) + by;
}

export function truncate(s, n) {
  s = String(s ?? '').replace(/\s+/g, ' ').trim();
  return s.length > n ? s.slice(0, n - 1).trimEnd() + '…' : s;
}

// Paths are handled as text, so "/Users/me/app" and "C:\\Users\\me\\app" both work on any system.
const trimSlashes = (p) => String(p ?? '').replace(/[\\/]+$/, '');
const forward = (p) => trimSlashes(p).replace(/\\/g, '/');
const isDrivePath = (p) => /^[a-z]:/i.test(String(p ?? ''));

// Windows paths compare without regard to case or slash direction ("c:\\Users\\Me" is "C:/users/me").
export function samePath(a, b) {
  if (!a || !b) return false;
  return isDrivePath(a) || isDrivePath(b) ? forward(a).toLowerCase() === forward(b).toLowerCase() : forward(a) === forward(b);
}

export function projectName(p, home = os.homedir()) {
  if (!p) return 'unknown';
  if (samePath(p, home)) return 'Home folder';
  const base = trimSlashes(p).split(/[\\/]/).pop();
  return base || p;
}

// Masks credentials people paste into prompts (API keys, tokens, private keys, passwords),
// so they never reach the page, the prompt sample Claude reads, or any JSON on disk.
const SECRET_PATTERNS = [
  /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?(?:-----END [A-Z ]*PRIVATE KEY-----|$)/g,
  /\bsk-(?:ant-|proj-|live-)?[A-Za-z0-9_-]{16,}/g,
  /\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{20,}\b/g,
  /\bgithub_pat_[A-Za-z0-9_]{20,}/g,
  /\bxox[abprs]-[A-Za-z0-9-]{10,}/g,
  /\bAKIA[0-9A-Z]{16}\b/g,
  /\bAIza[0-9A-Za-z_-]{30,}/g,
  /\b(?:rk|pk|sk|whsec)_(?:live|test)?_?[A-Za-z0-9]{16,}/g,
  /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{5,}/g,
  /\b(?:postgres(?:ql)?|mysql|mongodb(?:\+srv)?|redis|amqp):\/\/[^\s:@/]+:[^\s@/]+@\S+/gi,
  /\b(?=[A-Za-z0-9_-]{32,}\b)(?=[A-Za-z0-9_-]*\d)(?=[A-Za-z0-9_-]*[A-Za-z])[A-Za-z0-9_-]{32,}\b/g,
];
const SECRET_ASSIGN = /\b(api[_-]?key|access[_-]?token|auth[_-]?token|secret|client[_-]?secret|password|passwd|pwd|token)(\s*[:=]\s*)(["']?)[^\s"']{6,}\3/gi;

const SECRET_PROSE = /\b(password|passcode|passwd|passphrase|pwd)(\s+(?:is|was|=|:)\s+|\s*[:=]\s*)(["']?)[^\s"']{4,}\3/gi;

export function scrubSecrets(s) {
  if (!s) return s;
  let out = String(s).replace(SECRET_ASSIGN, (_, k, sep) => `${k}${sep}[secret]`).replace(SECRET_PROSE, (_, k, sep) => `${k}${sep}[secret]`);
  for (const re of SECRET_PATTERNS) out = out.replace(re, '[secret]');
  return out;
}

export function fmtInt(n) {
  return Math.round(n).toLocaleString('en-US');
}
