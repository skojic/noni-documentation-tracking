import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import * as T from '../scripts/tracking.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const fresh = () => { const p = fs.mkdtempSync(path.join(os.tmpdir(), 'ndt-')); const dir = path.join(p, 'documentation'); T.init(dir); return { root: p, dir }; };
const fill = (file, sections) => {
  let text = fs.readFileSync(file, 'utf8');
  for (const [name, content] of Object.entries(sections)) {
    text = text.replace(new RegExp(`(## ${name}\\n)<!--[\\s\\S]*?-->`), `$1${content}`);
  }
  fs.writeFileSync(file, text);
};
const FULL = { Goal: 'Ship X.', Steps: '- 2026-01-01T10:00:00+01:00 · step one · done', 'Current state': 'X works.', Decisions: 'none: nothing to choose', Risks: 'none: nothing new', Challenges: 'Slow tests.', Bottlenecks: 'CI time.', 'Proposals for improvement': 'Cache deps.', Evidence: '`npm test` → 12 passed' };

test('now is ISO with offset', () => assert.match(T.now(), T.ISO));

test('no documentation folder: cannot evaluate', () => {
  assert.equal(T.check(path.join(os.tmpdir(), 'ndt-missing-' + Date.now())).code, 2);
});

test('fresh record passes; ids are sequential', () => {
  const { dir } = fresh();
  assert.equal(T.check(dir).code, 0);
  const a = T.create(dir, 'iteration', 'Baseline');
  const b = T.create(dir, 'decision', 'Which ORM');
  assert.match(path.basename(a), /^I001-\d{4}-\d{2}-\d{2}-baseline\.md$/);
  assert.match(path.basename(b), /^D001-which-orm\.md$/);
});

test('a done iteration needs every section, and "none" needs a reason', () => {
  const { dir } = fresh();
  const f = T.create(dir, 'iteration', 'One');
  assert.equal(T.check(dir).code, 0, 'in progress may be empty');
  T.finishIteration(dir, 'I001');
  const r = T.check(dir);
  assert.equal(r.code, 1);
  assert.ok(r.problems.some((p) => p.includes('"Goal" is empty')));
  fill(f, { ...FULL, Risks: 'none' });
  assert.ok(T.check(dir).problems.some((p) => p.includes('"Risks" says "none" without a reason')));
  fill(f, {});
  fs.writeFileSync(f, fs.readFileSync(f, 'utf8').replace('## Risks\nnone', '## Risks\nnone: nothing new'));
  assert.deepEqual(T.check(dir).problems, []);
});

test('two iterations in progress fail', () => {
  const { dir } = fresh();
  T.create(dir, 'iteration', 'A'); T.create(dir, 'iteration', 'B');
  assert.ok(T.check(dir).problems.some((p) => p.includes('2 iterations in progress')));
});

test('references to missing ids fail', () => {
  const { dir } = fresh();
  const f = T.create(dir, 'iteration', 'A');
  fill(f, { Decisions: 'D007' });
  assert.ok(T.check(dir).problems.some((p) => p.includes('refers to D007')));
});

test('a typed, malformed timestamp fails', () => {
  const { dir } = fresh();
  const f = T.create(dir, 'iteration', 'A');
  fs.writeFileSync(f, fs.readFileSync(f, 'utf8').replace(/started: .*/, 'started: 7 Dec 2026'));
  assert.ok(T.check(dir).problems.some((p) => p.includes('not an ISO timestamp')));
});

test('decision: needs two options; accepted needs the human words', () => {
  const { dir } = fresh();
  const f = T.create(dir, 'decision', 'Which ORM');
  let r = T.check(dir);
  assert.ok(r.problems.some((p) => p.includes('no question')));
  assert.ok(r.problems.some((p) => p.includes('"Option A" is empty')));
  fill(f, { Question: 'How do we talk to Postgres?', 'Option A': '- Why: SQL-like\n- Risk: pre-1.0', 'Option B': '- Why: mature\n- Risk: codegen' });
  assert.deepEqual(T.check(dir).problems, []);
  // an agent that marks its own proposal accepted is caught
  fs.writeFileSync(f, fs.readFileSync(f, 'utf8').replace('status: proposed', 'status: accepted'));
  r = T.check(dir);
  assert.ok(r.problems.some((p) => p.includes('without a decided timestamp')));
  assert.ok(r.problems.some((p) => p.includes("human's words")));
  fs.writeFileSync(f, fs.readFileSync(f, 'utf8').replace('status: accepted', 'status: proposed'));
  assert.throws(() => T.decide(dir, 'D001', 'accepted', 'Srdjan', ''), /--quote/);
  T.decide(dir, 'D001', 'accepted', 'Srdjan', 'Drizzle. Readable migrations matter more.');
  const text = fs.readFileSync(f, 'utf8');
  assert.match(text, /status: accepted/);
  assert.match(text, /decided_by: Srdjan/);
  assert.match(text, /> Drizzle\. Readable migrations matter more\./);
  assert.deepEqual(T.check(dir).problems, []);
});

test('supersede needs an existing replacement', () => {
  const { dir } = fresh();
  T.create(dir, 'decision', 'Old');
  assert.throws(() => T.supersede(dir, 'D001', 'D002'), /D002 not found/);
});

test('challenge: points need evidence; answers carry quotes and close the challenge', () => {
  const { dir } = fresh();
  const f = T.create(dir, 'challenge', 'Release 1');
  assert.ok(T.check(dir).problems.some((p) => p.includes('no points')), 'the commented example is not a point');
  fs.appendFileSync(f, '\n### C001-1 · Upload limit untested\n- Reasoning: no test sends 2 MB\n- Evidence: tests/e2e has no size case\n- Question: add the test now?\n\n### C001-2 · Retry may double-charge\n- Reasoning: no idempotency key\n- Evidence:\n- Question: block release?\n');
  assert.ok(T.check(dir).problems.some((p) => p.includes('C001-2: no Evidence')));
  fs.writeFileSync(f, fs.readFileSync(f, 'utf8').replace('- Evidence:\n- Question: block', '- Evidence: src/pay.ts:40 posts without a key\n- Question: block'));
  T.answer(dir, 'C001-1', 'change', 'Srdjan', 'Yes, add it before release.');
  let text = fs.readFileSync(f, 'utf8');
  assert.match(text, /status: open/, 'one point still open');
  T.answer(dir, 'C001-2', 'defer', 'Srdjan', 'Not now, log it as a risk.');
  T.answer(dir, 'C001-1', 'keep', 'Srdjan', 'Changed my mind.'); // re-answer replaces, never duplicates
  text = fs.readFileSync(f, 'utf8');
  assert.match(text, /status: answered/);
  assert.equal((text.match(/- Answer:/g) || []).length, 2);
  assert.doesNotMatch(text, /add it before release/);
  assert.deepEqual(T.check(dir).problems, []);
});

test('risks: add, set, owner required while open', () => {
  const { dir } = fresh();
  const id = T.riskAdd(dir, 'Token | expires in 60 days', { owner: 'Srdjan', likelihood: 'high', impact: 'medium' });
  assert.equal(id, 'R001');
  assert.equal(T.riskAdd(dir, 'No owner yet'), 'R002');
  assert.ok(T.check(dir).problems.some((p) => p.includes('R002: open risk without an owner')));
  T.riskSet(dir, 'R002', 'closed', 'not relevant');
  assert.deepEqual(T.check(dir).problems, []);
  const rows = T.parseRisks(fs.readFileSync(path.join(dir, 'risks.md'), 'utf8'));
  assert.equal(rows[0].Risk, 'Token | expires in 60 days', 'pipes survive the table');
});

test('report compiles the record and must be filled before check passes', () => {
  const { dir } = fresh();
  const f = T.create(dir, 'iteration', 'One');
  fill(f, FULL); T.finishIteration(dir, 'I001');
  T.create(dir, 'decision', 'Pending choice');
  fill(path.join(dir, 'decisions', 'D001-pending-choice.md'), { Question: 'Q?', 'Option A': 'a', 'Option B': 'b' });
  T.riskAdd(dir, 'Disk fills', { owner: 'Srdjan' });
  const r = T.report(dir);
  assert.match(path.basename(r), /^state-report-\d{4}-\d{2}-\d{2}-\d{4}\.md$/);
  const text = fs.readFileSync(r, 'utf8');
  assert.match(text, /D001 · Pending choice/);
  assert.match(text, /R001 \| Disk fills/);
  assert.match(text, /X works\./);
  assert.ok(T.check(dir).problems.some((p) => p.includes('unfilled')));
  fs.writeFileSync(r, text.replace(/<!-- fill[\s\S]*?-->/g, 'Filled.'));
  assert.deepEqual(T.check(dir).problems, []);
});

test('metrics count the record and the check log', () => {
  const { dir } = fresh();
  T.create(dir, 'iteration', 'A'); T.finishIteration(dir, 'I001');
  T.check(dir);
  const m = T.metrics(dir);
  assert.equal(m.iterations.done, 1);
  assert.equal(m.check_runs_failed, 1);
  assert.ok(m.problems_caught >= 9);
});

test('CLI: check exit codes', () => {
  const { root, dir } = fresh();
  const cli = path.join(ROOT, 'scripts', 'tracking.mjs');
  assert.equal(spawnSync('node', [cli, 'check'], { cwd: root }).status, 0);
  T.create(dir, 'decision', 'X');
  const r = spawnSync('node', [cli, 'check'], { cwd: root, encoding: 'utf8' });
  assert.equal(r.status, 1);
  assert.match(r.stdout, /FAIL/);
  assert.equal(spawnSync('node', [cli, 'check', '--dir', 'nope'], { cwd: root }).status, 2);
});

test('Claude Code stop hook: silent without documentation, blocks on stale record, once', () => {
  const hook = path.join(ROOT, 'adapters', 'claude-code', 'stop-hook.mjs');
  const run = (cwd, extra = {}) => spawnSync('node', [hook], { input: JSON.stringify({ cwd, stop_hook_active: false, ...extra }), encoding: 'utf8' });
  const bare = fs.mkdtempSync(path.join(os.tmpdir(), 'ndt-bare-'));
  assert.equal(run(bare).stdout, '');
  const { root, dir } = fresh();
  execFileSync('git', ['init', '-q'], { cwd: root });
  assert.equal(run(root).stdout, '', 'clean record, nothing changed');
  const later = Date.now() / 1000 + 5;
  fs.writeFileSync(path.join(root, 'app.js'), 'x');
  fs.utimesSync(path.join(root, 'app.js'), later, later);
  const out = JSON.parse(run(root).stdout);
  assert.equal(out.decision, 'block');
  assert.match(out.reason, /app\.js/);
  assert.equal(run(root, { stop_hook_active: true }).stdout, '', 'never loops');
  T.create(dir, 'decision', 'X');
  assert.match(JSON.parse(run(root).stdout).reason, /fails its check/);
});

test('CLI works when run through a symlinked skill folder', () => {
  const link = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'ndt-link-')), 'noni-documentation-tracking');
  fs.symlinkSync(ROOT, link);
  const r = spawnSync('node', [path.join(link, 'scripts', 'tracking.mjs'), 'now'], { encoding: 'utf8' });
  assert.match(r.stdout.trim(), T.ISO);
});

test('init keeps the check log out of version control', () => {
  const { dir } = fresh();
  assert.match(fs.readFileSync(path.join(dir, '.gitignore'), 'utf8'), /^check-log\.jsonl$/m);
});

test('steps carry real timestamps; typed or future times fail', () => {
  const { dir } = fresh();
  const f = T.create(dir, 'iteration', 'A');
  const line = T.step(dir, 'I001', 'wrote the parser · 12 tests pass');
  assert.match(line, /^- \d{4}-\d{2}-\d{2}T\S+ · wrote the parser/);
  assert.deepEqual(T.check(dir).problems, []);
  fs.writeFileSync(f, fs.readFileSync(f, 'utf8').replace(line, line + '\n- 2026-12-07T19:46 · typed by hand\n- 2999-01-01T00:00:00+01:00 · from the future'));
  const p = T.check(dir).problems;
  assert.ok(p.some((x) => x.includes('no full timestamp')));
  assert.ok(p.some((x) => x.includes('in the future')));
});

test('step refuses an iteration that is already done', () => {
  const { dir } = fresh();
  T.create(dir, 'iteration', 'A');
  T.finishIteration(dir, 'I001');
  assert.throws(() => T.step(dir, 'I001', 'late line'), /I001 is done/);
});

test('reconstructed steps pass the check and are counted apart', () => {
  const { dir } = fresh();
  const f = T.create(dir, 'iteration', 'A');
  T.step(dir, 'I001', 'live step · ok');
  fs.appendFileSync(f, '');
  fs.writeFileSync(f, fs.readFileSync(f, 'utf8').replace(/(## Steps\n- [^\n]+)/, '$1\n- reconstructed · earlier step · ok'));
  assert.deepEqual(T.check(dir).problems, []);
  const m = T.metrics(dir);
  assert.equal(m.steps_recorded_live, 1);
  assert.equal(m.steps_reconstructed, 1);
});
