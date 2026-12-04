// Reads a whitelist of keys from ~/.claude.json and ~/.claude/settings.json.
// ~/.claude.json also holds account data, so nothing outside the whitelist is ever copied.
import path from 'node:path';
import { readJsonSafe } from '../util.mjs';

export function loadClaudeConfig(claudeDir, claudeJson) {
  const j = readJsonSafe(claudeJson, {}) || {};
  const settings = readJsonSafe(path.join(claudeDir, 'settings.json'), {}) || {};

  const skillUsage = {};
  for (const [name, v] of Object.entries(j.skillUsage || {})) {
    if (v && typeof v.usageCount === 'number') skillUsage[name] = { count: v.usageCount, lastUsedAt: v.lastUsedAt ?? null };
  }
  const pluginUsage = {};
  for (const [name, v] of Object.entries(j.pluginUsage || {})) {
    if (v && typeof v.usageCount === 'number') pluginUsage[name] = { count: v.usageCount, lastUsedAt: v.lastUsedAt ?? null };
  }

  // MCP servers: names and transport type only (never env, headers or URLs with tokens).
  const mcpServers = {};
  const addServer = (name, def, scope) => {
    if (!name) return;
    mcpServers[name] = mcpServers[name] || { name, type: def?.type || (def?.command ? 'stdio' : def?.url ? 'http' : 'unknown'), scopes: [] };
    if (!mcpServers[name].scopes.includes(scope)) mcpServers[name].scopes.push(scope);
  };
  for (const [name, def] of Object.entries(j.mcpServers || {})) addServer(name, def, 'user');
  for (const proj of Object.values(j.projects || {})) {
    for (const [name, def] of Object.entries(proj?.mcpServers || {})) addServer(name, def, 'project');
  }

  const enabledPlugins = Object.entries(settings.enabledPlugins || {})
    .filter(([, on]) => on)
    .map(([name]) => name);

  return {
    numStartups: typeof j.numStartups === 'number' ? j.numStartups : null,
    firstStartTime: typeof j.firstStartTime === 'string' ? j.firstStartTime : null,
    skillUsage,
    pluginUsage,
    claudeAiConnectors: Array.isArray(j.claudeAiMcpEverConnected) ? j.claudeAiMcpEverConnected.filter((x) => typeof x === 'string') : [],
    mcpServers: Object.values(mcpServers),
    enabledPlugins,
    hookEvents: Object.keys(settings.hooks || {}),
    cleanupPeriodDays: typeof settings.cleanupPeriodDays === 'number' ? settings.cleanupPeriodDays : null,
    hasStatusLine: Boolean(settings.statusLine),
    permissionAllowCount: Array.isArray(settings.permissions?.allow) ? settings.permissions.allow.length : 0,
    defaultModel: typeof settings.model === 'string' ? settings.model : null,
  };
}
