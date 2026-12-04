// Read-only checks on the person's top project folders: does Claude have project memory there?
import fs from 'node:fs';
import path from 'node:path';

const exists = (p) => {
  try {
    return fs.existsSync(p);
  } catch {
    return false;
  }
};

export function inspectProjects(projectPaths) {
  return projectPaths.map((p) => {
    const present = exists(p);
    return {
      path: p,
      present,
      hasClaudeMd: present && (exists(path.join(p, 'CLAUDE.md')) || exists(path.join(p, '.claude', 'CLAUDE.md'))),
      hasAgentsMd: present && exists(path.join(p, 'AGENTS.md')),
      hasProjectSkills: present && (exists(path.join(p, '.claude', 'skills')) || exists(path.join(p, '.claude', 'commands'))),
      hasMcpJson: present && exists(path.join(p, '.mcp.json')),
      isGit: present && exists(path.join(p, '.git')),
    };
  });
}
