#!/usr/bin/env node
// Claude Code Stop hook for noni-documentation-tracking.
// In a project with a documentation/ folder it keeps the session from ending while
// (a) `tracking.mjs check` fails, or (b) files changed after the newest documentation file.
// Projects without documentation/ are left alone. Returns early when stop_hook_active is set,
// so it asks once per stop and never loops.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { check } from '../../scripts/tracking.mjs';

const chunks = [];
for await (const c of process.stdin) chunks.push(c);
let input = {};
try { input = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}'); } catch { process.exit(0); }
if (input.stop_hook_active) process.exit(0);

const root = input.cwd || process.cwd();
const dir = path.join(root, 'documentation');
if (!fs.existsSync(dir)) process.exit(0);

const reasons = [];
const result = check(dir, 'hook');
if (result.code === 1) reasons.push(`the record fails its check:\n${result.problems.slice(0, 15).map((p) => '- ' + p).join('\n')}`);

const newestDoc = (() => {
  let t = 0;
  const walk = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else if (e.name.endsWith('.md')) t = Math.max(t, fs.statSync(p).mtimeMs); } };
  walk(dir);
  return t;
})();
try {
  const out = execFileSync('git', ['status', '--porcelain', '--untracked-files=all'], { cwd: root, encoding: 'utf8' });
  const changed = out.split('\n').filter(Boolean).map((l) => l.slice(3).replace(/^"|"$/g, '').split(' -> ').pop())
    .filter((f) => !f.startsWith('documentation/'))
    .filter((f) => { try { return fs.statSync(path.join(root, f)).mtimeMs > newestDoc; } catch { return false; } });
  if (changed.length) reasons.push(`${changed.length} file(s) changed after the last record update (${changed.slice(0, 5).join(', ')}${changed.length > 5 ? ', ...' : ''}): record the step in the current iteration`);
} catch { /* not a git repository: skip the freshness check */ }

if (!reasons.length) process.exit(0);
const skill = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
console.log(JSON.stringify({
  decision: 'block',
  reason: `noni-documentation-tracking: before stopping, bring the record up to date (${skill}/SKILL.md):\n${reasons.join('\n')}\nThen run: node ${skill}/scripts/tracking.mjs check`,
}));
