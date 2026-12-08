import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import * as T from '../scripts/tracking.mjs';

const MARK = 'decision' + ':'; // built in pieces so this file does not itself carry code markers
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
  T.create(dir, 'iteration', 'A');
  assert.throws(() => T.create(dir, 'iteration', 'B'), /I001 is still in progress/);
  T.create(dir, 'iteration', 'B', { parallel: true });
  assert.deepEqual(T.check(dir).problems, [], 'a declared parallel iteration passes');
  const third = path.join(dir, 'iterations', 'I003-hand-made.md');
  fs.writeFileSync(third, fs.readFileSync(path.join(dir, 'iterations', fs.readdirSync(path.join(dir, 'iterations'))[0]), 'utf8').replace('id: I001', 'id: I003'));
  assert.ok(T.check(dir).problems.some((p) => p.includes('2 iterations in progress without a parallel_with line (I001, I003)')));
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
  assert.ok(T.check(dir).problems.some((p) => p.includes('accepted without "Affects"')));
  fill(f, { Affects: 'none: no code yet' });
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
  fs.appendFileSync(f, '\n### C001-1 · Upload limit untested\n- Reasoning: no test sends 2 MB\n- Evidence: tests/e2e has no size case\n- Recommendation: change\n- Question: add the test now?\n\n### C001-2 · Retry may double-charge\n- Reasoning: no idempotency key\n- Evidence:\n- Recommendation: defer\n- Question: block release?\n');
  assert.ok(T.check(dir).problems.some((p) => p.includes('C001-2: no Evidence')));
  fs.writeFileSync(f, fs.readFileSync(f, 'utf8').replace('- Evidence:\n- Recommendation', '- Evidence: src/pay.ts:40 posts without a key\n- Recommendation'));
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

// ---------- v0.2.0 (C002) ----------

test('C002-1: a documentation/ folder without the marker is not a record; hook and check leave it alone', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ndt-foreign-'));
  const dir = path.join(root, 'documentation');
  fs.mkdirSync(dir); fs.writeFileSync(path.join(dir, 'index.md'), '# User guide');
  const r = T.check(dir);
  assert.equal(r.code, 2);
  assert.match(r.problems[0], /not a noni-documentation-tracking record/);
  assert.equal(fs.existsSync(path.join(dir, 'check-log.jsonl')), false, 'nothing written into a foreign folder');
  execFileSync('git', ['init', '-q'], { cwd: root });
  const hook = path.join(ROOT, 'adapters', 'claude-code', 'stop-hook.mjs');
  const out = spawnSync('node', [hook], { input: JSON.stringify({ cwd: root }), encoding: 'utf8' });
  assert.equal(out.stdout, '');
  assert.match(T.status(dir), /not a noni-documentation-tracking record/);
});

test('C002-1/7: init writes the schema marker; a v0.1 record is schema 1 until upgrade', () => {
  const { dir } = fresh();
  assert.equal(T.recordInfo(dir).schema, 2);
  const readme = path.join(dir, 'README.md');
  fs.writeFileSync(readme, fs.readFileSync(readme, 'utf8').replace(/^<!--.*-->\n/, ''));
  assert.deepEqual(T.recordInfo(dir), { schema: 1, since: null });
  assert.match(T.status(dir), /schema: 1 \(run upgrade/);
  T.upgrade(dir);
  assert.equal(T.recordInfo(dir).schema, 2);
  assert.match(T.upgrade(dir), /already at schema 2/);
});

test('C002-7: upgrade keeps old items under old rules; new items get the new rules', () => {
  const { dir } = fresh();
  const readme = path.join(dir, 'README.md');
  fs.writeFileSync(readme, fs.readFileSync(readme, 'utf8').replace(/^<!--.*-->\n/, ''));
  const old = T.create(dir, 'decision', 'Old choice');
  fill(old, { Question: 'Q?', 'Option A': 'a', 'Option B': 'b' });
  fs.writeFileSync(old, fs.readFileSync(old, 'utf8').replace(/proposed: .*/, 'proposed: 2026-01-01T10:00:00+01:00'));
  T.decide(dir, 'D001', 'accepted', 'Owner', 'A.');
  assert.deepEqual(T.check(dir).problems, [], 'v0.1 record: no Affects rule');
  T.upgrade(dir);
  assert.deepEqual(T.check(dir).problems, [], 'old decision still passes after upgrade');
  const fresh2 = T.create(dir, 'decision', 'New choice');
  fill(fresh2, { Question: 'Q?', 'Option A': 'a', 'Option B': 'b' });
  T.decide(dir, 'D002', 'accepted', 'Owner', 'B.');
  assert.ok(T.check(dir).problems.some((p) => p.includes('D002-new-choice.md: accepted without "Affects"')));
});

test('C002-2: metrics and the report show reconstructed share, shared timestamps', () => {
  const { dir } = fresh();
  const f = T.create(dir, 'iteration', 'A');
  fs.writeFileSync(f, fs.readFileSync(f, 'utf8').replace(/(## Steps\n)<!--[\s\S]*?-->/, '$1- 2026-01-01T10:00:00+01:00 · a · ok\n- 2026-01-01T10:00:00+01:00 · b · ok\n- reconstructed · c · ok\n- reconstructed · d · ok'));
  const m = T.metrics(dir);
  assert.equal(m.steps_reconstructed_share, 0.5);
  assert.equal(m.steps_sharing_timestamp, 2);
  const text = fs.readFileSync(T.report(dir), 'utf8');
  assert.match(text, /## Record health\n- Steps: 2 recorded live, 2 reconstructed \(50% reconstructed\); 2 live steps share a timestamp/);
});

test('C002-2: hook without git compares file times instead of skipping', () => {
  const hook = path.join(ROOT, 'adapters', 'claude-code', 'stop-hook.mjs');
  const { root } = fresh();
  const run = () => spawnSync('node', [hook], { input: JSON.stringify({ cwd: root }), encoding: 'utf8' }).stdout;
  assert.equal(run(), '', 'nothing changed');
  const later = Date.now() / 1000 + 5;
  fs.mkdirSync(path.join(root, 'src'));
  fs.writeFileSync(path.join(root, 'src', 'app.py'), 'x');
  fs.utimesSync(path.join(root, 'src', 'app.py'), later, later);
  fs.mkdirSync(path.join(root, 'node_modules'));
  fs.writeFileSync(path.join(root, 'node_modules', 'dep.js'), 'x');
  fs.utimesSync(path.join(root, 'node_modules', 'dep.js'), later, later);
  const out = JSON.parse(run());
  assert.match(out.reason, /src\/app\.py/);
  assert.doesNotMatch(out.reason, /dep\.js/, 'dependency folders are ignored');
  assert.match(out.reason, /no git: compared file times/);
});

test('C002-3: decide --after marks the decision; sub-minute decisions are flagged', () => {
  const { dir } = fresh();
  for (const t of ['One', 'Two']) {
    const f = T.create(dir, 'decision', t);
    fill(f, { Question: 'Q?', 'Option A': 'a', 'Option B': 'b', Affects: 'none: test' });
  }
  T.decide(dir, 'D001', 'accepted', 'Owner', 'I already shipped A.', { after: true });
  T.decide(dir, 'D002', 'accepted', 'Owner', 'B.');
  const text = fs.readFileSync(path.join(dir, 'decisions', 'D001-one.md'), 'utf8');
  assert.match(text, /recorded_after: true/);
  assert.match(text, /recorded after the decision was made/);
  const m = T.metrics(dir);
  assert.equal(m.decisions_recorded_after, 1);
  assert.equal(m.decisions_under_60s, 1);
  const r = fs.readFileSync(T.report(dir), 'utf8');
  assert.match(r, /\| D001 \| One \| accepted \(recorded after\)/);
  assert.match(r, /not marked as recorded after: D002\./);
});

test('C002-4: Affects, Evidence paths, code map and code markers are checked against the project', () => {
  const { root, dir } = fresh();
  fs.mkdirSync(path.join(root, 'src'));
  fs.writeFileSync(path.join(root, 'src', 'pay.ts'), `// ${MARK} D001 idempotency key\n`);
  const f = T.create(dir, 'decision', 'Idempotency');
  fill(f, { Question: 'Q?', 'Option A': 'a', 'Option B': 'b', Affects: '- `src/pay.ts`\n- src/old.ts (removed)' });
  T.decide(dir, 'D001', 'accepted', 'Owner', 'A.');
  assert.deepEqual(T.check(dir).problems, []);
  fill(path.join(dir, 'decisions', 'D001-idempotency.md'), {});
  fs.writeFileSync(f, fs.readFileSync(f, 'utf8').replace('- `src/pay.ts`', '- `src/pay.ts`\n- src/gone.ts'));
  assert.ok(T.check(dir).problems.some((p) => p.includes('Affects src/gone.ts, which does not exist')));
  fs.writeFileSync(f, fs.readFileSync(f, 'utf8').replace('- src/gone.ts\n', ''));
  const it = T.create(dir, 'iteration', 'A');
  fill(it, { Evidence: '`src/pay.ts:1` marker; `src/missing.ts:3` gone; `docs/x.md` not a project folder; `npm test` no slash' });
  const p = T.check(dir).problems;
  assert.ok(p.some((x) => x.includes('refers to path src/missing.ts')));
  assert.ok(!p.some((x) => x.includes('src/pay.ts') || x.includes('docs/x.md')));
  fill(it, {});
  fs.writeFileSync(it, fs.readFileSync(it, 'utf8').replace('`src/missing.ts:3` gone; ', ''));
  fs.writeFileSync(path.join(root, 'src', 'other.ts'), `// ${MARK} D009 stale\n`);
  assert.ok(T.check(dir).problems.some((x) => x.includes('src/other.ts:1') && x.includes(`${MARK} D009`)));
  fs.rmSync(path.join(root, 'src', 'other.ts'));
  T.codemap(dir);
  let cm = fs.readFileSync(path.join(dir, 'code-map.md'), 'utf8');
  assert.match(cm, /\| `src\/` \|/, 'a folder with one module stays one row');
  assert.doesNotMatch(cm, /`documentation\//, 'the record is not a row');
  assert.ok(T.check(dir).problems.some((x) => x.includes('code-map.md src/: no purpose')));
  fs.writeFileSync(path.join(dir, 'code-map.md'), cm.replace('| `src/` |  |  |', '| `src/` | Payment client | D001 |') + '| `lib/` | Gone | D404 |  |  |\n');
  const q = T.check(dir).problems;
  assert.ok(q.some((x) => x.includes('code-map.md lib/: path does not exist')));
  assert.ok(q.some((x) => x.includes('refers to D404')));
});

test('C002-4: ids written as project:D003 cite another record and are not resolved', () => {
  const { dir } = fresh();
  const f = T.create(dir, 'iteration', 'A');
  fill(f, { Decisions: 'see kvit:D003 and agrapp-python:I004' });
  assert.deepEqual(T.check(dir).problems, []);
  fill(f, {});
  fs.writeFileSync(f, fs.readFileSync(f, 'utf8').replace('see kvit:D003', 'see D003'));
  assert.ok(T.check(dir).problems.some((p) => p.includes('refers to D003')));
});

test('C002-5: answered points need a Recommendation line under the new schema', () => {
  const { dir } = fresh();
  const f = T.create(dir, 'challenge', 'R');
  fs.appendFileSync(f, '\n### C001-1 · X\n- Reasoning: r\n- Evidence: e\n- Question: q?\n');
  T.answer(dir, 'C001-1', 'keep', 'Owner', 'accept all recommended');
  assert.ok(T.check(dir).problems.some((p) => p.includes('without a Recommendation line')));
});

test('C002-5: a quote that starts with -- is kept; a missing value is a clear error', () => {
  const { root, dir } = fresh();
  const f = T.create(dir, 'decision', 'X');
  fill(f, { Question: 'Q?', 'Option A': 'a', 'Option B': 'b' });
  const cli = path.join(ROOT, 'scripts', 'tracking.mjs');
  let r = spawnSync('node', [cli, 'decide', 'D001', 'rejected', '--by', 'Owner', '--quote', '--no, keep B'], { cwd: root, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  assert.match(fs.readFileSync(f, 'utf8'), /> --no, keep B/);
  r = spawnSync('node', [cli, 'decide', 'D001', 'rejected', '--by', 'Owner', '--quote'], { cwd: root, encoding: 'utf8' });
  assert.equal(r.status, 2);
  assert.match(r.stderr, /--quote needs a value/);
  assert.deepEqual(T.parseArgs(['decide', '--quote=a b', '--after']).opt, { quote: 'a b', after: true });
});

test('C002-6: proposals get ids and stay in the report until closed; status flags a stale report', () => {
  const { dir } = fresh();
  const f = T.create(dir, 'iteration', 'A');
  const id = T.proposalAdd(dir, 'Cache deps in CI', { from: 'I001' });
  assert.equal(id, 'P001');
  assert.deepEqual(T.check(dir).problems, []);
  fill(f, { 'Proposals for improvement': 'P001' });
  assert.deepEqual(T.check(dir).problems, [], 'P ids resolve');
  let r = T.report(dir);
  assert.match(fs.readFileSync(r, 'utf8'), /## Open proposals\n[\s\S]*\| P001 \| Cache deps in CI \| I001 \|/);
  fs.writeFileSync(r, fs.readFileSync(r, 'utf8').replace(/<!-- fill[\s\S]*?-->/g, 'Filled.'));
  const past = Date.now() / 1000 - 60;
  fs.utimesSync(r, past, past);
  assert.match(T.status(dir), /older than the latest record change/);
  fs.utimesSync(r, past, past);
  for (const f2 of [f, path.join(dir, 'proposals.md'), path.join(dir, 'risks.md')]) fs.utimesSync(f2, past - 10, past - 10);
  T.upgrade(dir); // README edits (upgrade) do not make a report stale
  assert.doesNotMatch(T.status(dir), /older than/);
  T.proposalSet(dir, 'P001', 'done', 'cache added');
  assert.match(T.status(dir), /open proposals: none/);
  assert.throws(() => T.proposalSet(dir, 'P001', 'maybe'), /status must be one of/);
});

// ---------- parallel sessions (I007) ----------

test('--parallel records parallel_with; a bad parallel_with fails; status says which is which', () => {
  const { dir } = fresh();
  T.create(dir, 'iteration', 'Mine');
  const other = T.create(dir, 'iteration', 'Other session', { parallel: true });
  assert.match(fs.readFileSync(other, 'utf8'), /^parallel_with: I001$/m);
  const st = T.status(dir);
  assert.match(st, /I002 Other session \(parallel with I001\)/);
  assert.match(st, /record only into the one you opened; report with --from/);
  fs.writeFileSync(other, fs.readFileSync(other, 'utf8').replace('parallel_with: I001', 'parallel_with: I009'));
  assert.ok(T.check(dir).problems.some((p) => p.includes('parallel_with names I009, which is not an iteration')));
  assert.throws(() => T.create(dir, 'iteration', 'Third'), /pass --parallel if it is another session's work/);
});

test('report: sections come from the named or latest finished iteration, never an empty open one', () => {
  const { dir } = fresh();
  const mine = T.create(dir, 'iteration', 'Mine');
  fill(mine, { ...FULL, 'Current state': 'MY STATE', Bottlenecks: 'MY BOTTLENECK', 'Proposals for improvement': 'MY PROPOSAL' });
  const other = T.create(dir, 'iteration', 'Theirs', { parallel: true });
  fill(other, { ...FULL, 'Current state': 'THEIR STATE', Bottlenecks: 'THEIR BOTTLENECK' });
  T.finishIteration(dir, 'I002');           // the other session finishes first
  T.create(dir, 'iteration', 'Theirs again', { parallel: true });   // and opens another, still empty
  T.finishIteration(dir, 'I001');
  // timestamps have one-second resolution; give the spans real times: I001 10:00–11:00, I002 10:10–10:20, I003 10:30–
  const times = { I001: ['10:00', '11:00'], I002: ['10:10', '10:20'], I003: ['10:30', null] };
  for (const f of fs.readdirSync(path.join(dir, 'iterations'))) {
    const [a, b] = times[f.slice(0, 4)];
    const p = path.join(dir, 'iterations', f);
    let t = fs.readFileSync(p, 'utf8').replace(/^started: .*$/m, `started: 2026-01-01T${a}:00+01:00`);
    if (b) t = t.replace(/^finished: .*$/m, `finished: 2026-01-01T${b}:00+01:00`);
    fs.writeFileSync(p, t);
  }
  // I003 was opened after I002 finished, so only I001 was open alongside it
  let text = fs.readFileSync(T.report(dir, { from: 'I001' }), 'utf8');
  assert.match(text, /^source_iteration: I001$/m);
  assert.match(text, /^in_progress: I003$/m);
  assert.match(text, /## Current state \(from I001\)\nMY STATE/);
  assert.match(text, /## Bottlenecks \(from I001\)\nMY BOTTLENECK/);
  assert.doesNotMatch(text, /THEIR STATE|THEIR BOTTLENECK/);
  assert.match(text, /## Other iterations in progress\n- I003 · Theirs again \(parallel with I001\), started [^\n]+\n  - Goal: not written yet/);
  assert.match(text, /## Ran alongside I001\n- I002 · Theirs · done \(parallel with I001\)/);
  assert.match(text, /The compiled sections come from I001/);
  text = fs.readFileSync(T.report(dir), 'utf8');
  assert.match(text, /^source_iteration: I002$/m, 'without --from: the latest finished iteration, not the empty open I003');
  assert.match(text, /## Current state \(from I002\)\nTHEIR STATE/);
  assert.throws(() => T.report(dir, { from: 'D001' }), /D001 is not an iteration/);
});

test('report: a lone iteration has nothing alongside it', () => {
  const { dir } = fresh();
  const f = T.create(dir, 'iteration', 'Only');
  fill(f, FULL); T.finishIteration(dir, 'I001');
  const text = fs.readFileSync(T.report(dir), 'utf8');
  assert.match(text, /## Other iterations in progress\nNone\./);
  assert.match(text, /## Ran alongside I001\nNothing: no other iteration overlapped it in time\./);
});

test('CLI: report --from', () => {
  const { root, dir } = fresh();
  const f = T.create(dir, 'iteration', 'A'); fill(f, FULL);
  const cli = path.join(ROOT, 'scripts', 'tracking.mjs');
  const r = spawnSync('node', [cli, 'report', '--from', 'I001'], { cwd: root, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  assert.match(fs.readFileSync(r.stdout.trim(), 'utf8'), /^source_iteration: I001$/m);
});

test('report: a sequential handover in the same second is not "alongside"', () => {
  const { dir } = fresh();
  const a = T.create(dir, 'iteration', 'First'); fill(a, FULL); T.finishIteration(dir, 'I001');
  const b = T.create(dir, 'iteration', 'Second'); fill(b, FULL); T.finishIteration(dir, 'I002');
  fs.writeFileSync(a, fs.readFileSync(a, 'utf8').replace(/^started: .*$/m, 'started: 2026-01-01T10:00:00+01:00').replace(/^finished: .*$/m, 'finished: 2026-01-01T11:00:00+01:00'));
  fs.writeFileSync(b, fs.readFileSync(b, 'utf8').replace(/^started: .*$/m, 'started: 2026-01-01T11:00:00+01:00').replace(/^finished: .*$/m, 'finished: 2026-01-01T12:00:00+01:00'));
  assert.match(fs.readFileSync(T.report(dir), 'utf8'), /## Ran alongside I002\nNothing: no other iteration overlapped it in time\./);
});

// ---------- P003: module-level code map draft ----------

test('P003: codemap splits source folders into modules, keeps test and asset folders whole, skips build output', () => {
  const { root, dir } = fresh();
  const w = (rel, text = 'x\n') => { fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true }); fs.writeFileSync(path.join(root, rel), text); };
  w('bot/app/pkg/__init__.py'); w('bot/app/pkg/runner.py'); w('bot/app/main.py'); w('bot/app/pkg/images/a.png');
  w('bot/config.toml'); w('tests/unit/test_a.py'); w('tests/unit/run_all.py'); w('tests/mock.py');
  w('kit/readme.txt'); w('probe/sub/one.ps1'); w('probe/notes.txt'); w('dist/bot/app.py'); w('bot/build/gen.py'); w('README.md');
  T.codemap(dir);
  const rows = [...fs.readFileSync(path.join(dir, 'code-map.md'), 'utf8').matchAll(/^\| `([^`]+)` \|/gm)].map((m) => m[1]);
  assert.deepEqual(rows, ['bot/app/pkg/images/', 'bot/app/pkg/__init__.py', 'bot/app/pkg/runner.py', 'bot/app/main.py',
    'kit/', 'probe/', 'tests/unit/', 'tests/mock.py', 'README.md']);
  fs.rmSync(path.join(dir, 'code-map.md'));
  T.codemap(dir, { top: true });
  const top = [...fs.readFileSync(path.join(dir, 'code-map.md'), 'utf8').matchAll(/^\| `([^`]+)` \|/gm)].map((m) => m[1]);
  assert.deepEqual(top, ['bot/', 'kit/', 'probe/', 'tests/', 'README.md']);
});

test('P003: a folder with more than 40 modules is listed by source folder', () => {
  const { root, dir } = fresh();
  for (let i = 0; i < 41; i++) { fs.mkdirSync(path.join(root, 'src', `m${i % 2}`), { recursive: true }); fs.writeFileSync(path.join(root, 'src', `m${i % 2}`, `f${i}.ts`), ''); }
  fs.writeFileSync(path.join(root, 'src', 'index.ts'), '');
  T.codemap(dir);
  const rows = [...fs.readFileSync(path.join(dir, 'code-map.md'), 'utf8').matchAll(/^\| `([^`]+)` \|/gm)].map((m) => m[1]);
  assert.deepEqual(rows, ['src/', 'src/m0/', 'src/m1/']);
});

test('P003: check flags a code-map row in a build or dependency folder', () => {
  const { root, dir } = fresh();
  fs.mkdirSync(path.join(root, 'dist'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'code-map.md'), '# Code map\n\n| Path | Purpose | Decisions | Tests | Last iteration |\n|---|---|---|---|---|\n| `dist/` | Build output |  |  |  |\n');
  assert.ok(T.check(dir).problems.some((p) => p.includes('code-map.md dist/: is a build or dependency folder')));
  assert.equal(T.isIgnoredPath('a/node_modules/b.js'), true);
  assert.equal(T.isIgnoredPath('src/distance.ts'), false);
});

// ---------- P001: the hook asks for an iteration when none is open ----------

test('P001: hook blocks with "no iteration is in progress" when files changed and none is open', () => {
  const { root, dir } = fresh();
  const hook = path.join(ROOT, 'adapters', 'claude-code', 'stop-hook.mjs');
  const run = () => spawnSync('node', [hook], { input: JSON.stringify({ cwd: root }), encoding: 'utf8' });
  const past = new Date(Date.now() - 60000);
  for (const f of fs.readdirSync(dir, { recursive: true })) { const p = path.join(dir, f); if (p.endsWith('.md')) fs.utimesSync(p, past, past); }
  fs.mkdirSync(path.join(root, 'src'), { recursive: true });
  fs.writeFileSync(path.join(root, 'src', 'new.ts'), '');
  let out = JSON.parse(run().stdout);
  assert.equal(out.decision, 'block');
  assert.match(out.reason, /no iteration is in progress: open one/);
  const it = T.create(dir, 'iteration', 'Work');
  fs.utimesSync(it, past, past);
  for (const f of fs.readdirSync(dir, { recursive: true })) { const p = path.join(dir, f); if (p.endsWith('.md')) fs.utimesSync(p, past, past); }
  fs.writeFileSync(path.join(root, 'src', 'new.ts'), 'changed');
  out = JSON.parse(run().stdout);
  assert.match(out.reason, /record the step in your iteration \(in progress: I001\)/);
});
