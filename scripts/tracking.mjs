#!/usr/bin/env node
// noni-documentation-tracking: the deterministic half of the skill.
// The agent writes prose; this script writes ids, timestamps, human decisions,
// the state report's compiled sections, and decides pass/fail.
// No dependencies. Node 18+.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SKILL_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const TEMPLATES = path.join(SKILL_DIR, 'assets', 'templates');

export const SCHEMA = 2;
export const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(Z|[+-]\d{2}:\d{2})$/;
const MARK = /<!--\s*noni-documentation-tracking schema:\s*(\d+)\s+since:\s*(\S+)\s*-->/;
const ITERATION_SECTIONS = ['Goal', 'Steps', 'Current state', 'Decisions', 'Risks', 'Challenges', 'Bottlenecks', 'Proposals for improvement', 'Evidence'];
const DECISION_STATUS = ['proposed', 'accepted', 'rejected', 'superseded'];
const RISK_STATUS = ['open', 'mitigated', 'accepted', 'closed'];
const PROPOSAL_STATUS = ['open', 'adopted', 'done', 'rejected'];
const OUTCOMES = ['change', 'keep', 'defer'];
const KINDS = { iteration: ['iterations', 'I'], decision: ['decisions', 'D'], challenge: ['challenges', 'C'] };
// Folders never scanned for code markers or changed files.
const IGNORE_DIRS = new Set(['node_modules', 'dist', 'build', 'out', 'coverage', 'vendor', 'target', 'venv', '__pycache__', 'test-results', 'playwright-report']);
// True when a project path runs through a dependency or build-output folder (dist/, build/, node_modules/ ...).
export const isIgnoredPath = (p) => p.split(/[\\/]/).filter(Boolean).some((seg) => IGNORE_DIRS.has(seg));
const SOURCE_EXT = new Set(['.py', '.js', '.mjs', '.cjs', '.ts', '.tsx', '.jsx', '.go', '.rs', '.java', '.kt', '.rb', '.php', '.cs', '.swift', '.c', '.h', '.cpp', '.hpp', '.sh', '.ps1', '.vue', '.svelte']);
const TEST_DIR = /^(tests?|__tests__|specs?)$/i;
const MAX_ROWS_PER_TOP = 40;
const MAX_SCAN_FILES = 20000;
const MAX_SCAN_BYTES = 512 * 1024;

// ---------- time ----------
export function now(date = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  const off = -date.getTimezoneOffset();
  const sign = off >= 0 ? '+' : '-';
  const a = Math.abs(off);
  return `${date.getFullYear()}-${p(date.getMonth() + 1)}-${p(date.getDate())}T${p(date.getHours())}:${p(date.getMinutes())}:${p(date.getSeconds())}${sign}${p(Math.floor(a / 60))}:${p(a % 60)}`;
}
const day = (ts) => ts.slice(0, 10);
const hhmm = (ts) => ts.slice(11, 13) + ts.slice(14, 16);

// ---------- markdown parsing ----------
export function parseDoc(text) {
  const fm = {};
  let body = text;
  const m = text.match(/^---\n([\s\S]*?)\n---\n?/);
  if (m) {
    for (const line of m[1].split('\n')) {
      const i = line.indexOf(':');
      if (i > 0) fm[line.slice(0, i).trim()] = line.slice(i + 1).trim();
    }
    body = text.slice(m[0].length);
  }
  const sections = {};
  let current = null;
  for (const line of body.split('\n')) {
    const h = line.match(/^## (.+?)\s*$/);
    if (h) { current = h[1]; sections[current] = ''; continue; }
    if (current) sections[current] += line + '\n';
  }
  return { fm, sections, body, hasFrontmatter: !!m };
}
const stripComments = (s) => (s || '').replace(/<!--[\s\S]*?-->/g, '').trim();
function setFrontmatter(text, updates) {
  return text.replace(/^---\n([\s\S]*?)\n---/, (_, inner) => {
    const lines = inner.split('\n');
    for (const [k, v] of Object.entries(updates)) {
      const i = lines.findIndex((l) => l.startsWith(k + ':'));
      if (i >= 0) lines[i] = `${k}: ${v}`; else lines.push(`${k}: ${v}`);
    }
    return `---\n${lines.join('\n')}\n---`;
  });
}
function replaceSection(text, name, content) {
  const re = new RegExp(`(^## ${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*\\n)([\\s\\S]*?)(?=^## |(?![\\s\\S]))`, 'm');
  if (!re.test(text)) return text.trimEnd() + `\n\n## ${name}\n${content}\n`;
  return text.replace(re, `$1${content}\n\n`);
}
const quote = (s) => s.split('\n').map((l) => `> ${l}`).join('\n');
export const slugify = (s) => s.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 50) || 'untitled';

// ---------- record identity (schema marker) ----------
// A folder is a record only if its README carries the marker written by init or upgrade
// (schema 2+), or the v0.1 README text naming the skill (schema 1). Anything else named
// documentation/ is someone else's folder and is left alone.
export function recordInfo(dir) {
  const f = path.join(dir, 'README.md');
  if (!fs.existsSync(f)) return null;
  const t = fs.readFileSync(f, 'utf8');
  const m = t.match(MARK);
  if (m) return { schema: Number(m[1]), since: m[2] };
  if (/noni-documentation-tracking/.test(t)) return { schema: 1, since: null };
  return null;
}
const createdAt = (d) => d.fm.started || d.fm.proposed || d.fm.opened || '';
// Rules added in schema 2 apply only to items created after the record moved to schema 2,
// so upgrading never rewrites or fails history.
const underNewRules = (info, d) => info.schema >= 2 && info.since && Date.parse(createdAt(d)) >= Date.parse(info.since);

// ---------- tables (risks, proposals, code map) ----------
const RISK_COLUMNS = ['ID', 'Risk', 'Likelihood', 'Impact', 'Owner', 'Status', 'Opened', 'Updated', 'Mitigation / note'];
const PROPOSAL_COLUMNS = ['ID', 'Proposal', 'Status', 'From', 'Opened', 'Updated', 'Note'];
const CODEMAP_COLUMNS = ['Path', 'Purpose', 'Decisions', 'Tests', 'Last iteration'];
const cell = (s) => String(s ?? '').replace(/\|/g, '\\|').replace(/\n/g, ' ');
const splitRow = (line) => line.replace(/\\\|/g, '\u0000').split('|').slice(1, -1).map((c) => c.replace(/\u0000/g, '|').trim());
function parseTable(text, rowTest, columns) {
  const rows = [];
  for (const line of text.split('\n')) {
    if (!rowTest.test(line)) continue;
    const cells = splitRow(line);
    const row = {};
    columns.forEach((c, i) => (row[c] = cells[i] ?? ''));
    rows.push(row);
  }
  return rows;
}
export const parseRisks = (text) => parseTable(text, /^\|\s*R\d{3}\s*\|/, RISK_COLUMNS);
export const parseProposals = (text) => parseTable(text, /^\|\s*P\d{3}\s*\|/, PROPOSAL_COLUMNS);
export function parseCodeMap(text) {
  const rows = [];
  let header = false;
  for (const line of text.split('\n')) {
    if (!line.startsWith('|')) { header = false; continue; }
    if (/^\|\s*Path\s*\|/.test(line)) { header = true; continue; }
    if (!header || /^\|[\s|:-]+\|$/.test(line)) continue;
    const cells = splitRow(line);
    const row = {};
    CODEMAP_COLUMNS.forEach((c, i) => (row[c] = cells[i] ?? ''));
    row.Path = row.Path.replace(/`/g, '').trim();
    rows.push(row);
  }
  return rows;
}
function writeTable(file, columns, rows) {
  const text = fs.readFileSync(file, 'utf8');
  const table = [`| ${columns.join(' | ')} |`, `|${columns.map(() => '---').join('|')}|`, ...rows.map((r) => `| ${columns.map((c) => cell(r[c])).join(' | ')} |`)].join('\n');
  const start = text.indexOf('| ID |');
  const before = start >= 0 ? text.slice(0, start) : text.trimEnd() + '\n\n';
  const afterLines = start >= 0 ? text.slice(start).split('\n') : [];
  let i = 0;
  while (i < afterLines.length && afterLines[i].startsWith('|')) i++;
  fs.writeFileSync(file, before + table + '\n' + afterLines.slice(i).join('\n'));
}
const readIf = (f) => (fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : '');

// ---------- project files ----------
// Walks the project (or the given paths) for code markers and changed files.
// Skips hidden folders, dependency and build folders, and the record itself.
export function walkProject(root, dir, onFile, starts = ['.']) {
  let count = 0;
  const recordDir = path.resolve(dir);
  const visit = (p) => {
    if (count >= MAX_SCAN_FILES) return;
    let st;
    try { st = fs.statSync(p); } catch { return; }
    if (st.isDirectory()) {
      if (path.resolve(p) === recordDir) return;
      for (const e of fs.readdirSync(p, { withFileTypes: true })) {
        if (e.name.startsWith('.')) continue;
        if (e.isDirectory() && IGNORE_DIRS.has(e.name)) continue;
        visit(path.join(p, e.name));
      }
    } else if (st.isFile()) { count++; onFile(p, st); }
  };
  for (const s of starts) visit(path.resolve(root, s));
}
export function findMarkers(root, dir) {
  const found = [];
  walkProject(root, dir, (file, st) => {
    if (st.size > MAX_SCAN_BYTES) return;
    const buf = fs.readFileSync(file);
    if (buf.subarray(0, 1000).includes(0)) return;
    const lines = buf.toString('utf8').split('\n');
    lines.forEach((l, i) => { for (const m of l.matchAll(/\bdecision:\s*(D\d{3})\b/g)) found.push({ file: path.relative(root, file), line: i + 1, id: m[1] }); });
  });
  return found;
}
// Backticked tokens that look like project paths: contain "/", relative, no globs or URLs.
// A token whose first segment does not exist in the project is not treated as a path.
export function pathRefs(text) {
  const out = [];
  for (const m of stripComments(text).matchAll(/`([^`\s]+)`/g)) {
    let t = m[1];
    if (!t.includes('/') || /[*<>{}|$]/.test(t) || t.includes('://') || t.startsWith('-') || t.startsWith('/') || t.startsWith('~')) continue;
    t = t.replace(/^\.\//, '').replace(/:\d+(-\d+)?(,\d+(-\d+)?)*$/, '').replace(/[.,;)]+$/, '');
    if (t) out.push(t);
  }
  return [...new Set(out)];
}
function affectsPaths(section) {
  const c = stripComments(section);
  if (/^none:\s*\S/i.test(c)) return { none: true, paths: [] };
  const paths = c.split('\n').map((l) => l.trim()).filter((l) => l.startsWith('- ')).map((l) => l.slice(2).trim())
    .filter((l) => !/\(removed\)\s*$/.test(l)).map((l) => l.replace(/`/g, '').replace(/:\d+(-\d+)?$/, '').split(/\s+/)[0]).filter(Boolean);
  return { none: false, paths };
}

// ---------- loading ----------
function listKind(dir, kind) {
  const [sub, prefix] = KINDS[kind];
  const d = path.join(dir, sub);
  if (!fs.existsSync(d)) return [];
  return fs.readdirSync(d).filter((f) => f.endsWith('.md') && f.startsWith(prefix)).sort().map((f) => {
    const file = path.join(d, f);
    const text = fs.readFileSync(file, 'utf8');
    return { file, name: f, text, ...parseDoc(text) };
  });
}
function nextId(dir, kind) {
  const prefix = KINDS[kind][1];
  const max = listKind(dir, kind).reduce((m, d) => Math.max(m, Number((d.name.match(/^[A-Z](\d{3})/) || [])[1] || 0)), 0);
  return prefix + String(max + 1).padStart(3, '0');
}
function findById(dir, id) {
  const kind = Object.keys(KINDS).find((k) => KINDS[k][1] === id[0]);
  return kind ? listKind(dir, kind).find((d) => d.name.startsWith(id)) : undefined;
}
export function parsePoints(section) {
  const points = [];
  let cur = null;
  for (const line of (section || '').replace(/<!--[\s\S]*?-->/g, '').split('\n')) {
    const h = line.match(/^### (C\d{3}-\d+)\s*·?\s*(.*)$/);
    if (h) { cur = { id: h[1], claim: h[2].trim(), fields: {}, raw: '' }; points.push(cur); continue; }
    if (!cur) continue;
    cur.raw += line + '\n';
    const f = line.match(/^- (Reasoning|Evidence|Recommendation|Question|Answer|Answered|Outcome):\s*(.*)$/);
    if (f) cur.fields[f[1]] = stripComments(f[2]);
  }
  for (const p of points) {
    const a = p.raw.match(/^- Answer:[^\n]*\n((?:>.*\n?)+)/m);
    if (a) p.fields.Answer = a[1].trim();
  }
  return points;
}

// ---------- commands ----------
function template(name) { return fs.readFileSync(path.join(TEMPLATES, name), 'utf8'); }
const marker = (ts) => `<!-- noni-documentation-tracking schema: ${SCHEMA} since: ${ts} -->`;

export function init(dir) {
  fs.mkdirSync(dir, { recursive: true });
  for (const sub of ['iterations', 'decisions', 'challenges']) fs.mkdirSync(path.join(dir, sub), { recursive: true });
  const created = [];
  const ts = now();
  for (const [file, tpl] of [['README.md', 'README.md'], ['risks.md', 'risks.md']]) {
    const target = path.join(dir, file);
    if (!fs.existsSync(target)) { fs.writeFileSync(target, template(tpl).replaceAll('{{marker}}', marker(ts)).replaceAll('{{created}}', ts)); created.push(target); }
  }
  const ignore = path.join(dir, '.gitignore');
  if (!fs.existsSync(ignore)) { fs.writeFileSync(ignore, '# written by every check run; local measurement data, kept out of version control\ncheck-log.jsonl\n'); created.push(ignore); }
  return created;
}

// Moves a record to the current schema. Adds the marker; never rewrites existing items.
export function upgrade(dir) {
  const info = recordInfo(dir);
  if (!info) throw new Error(`${dir} is not a noni-documentation-tracking record; run init`);
  if (info.schema >= SCHEMA) return `${dir} is already at schema ${info.schema}`;
  const f = path.join(dir, 'README.md');
  const ts = now();
  fs.writeFileSync(f, `${marker(ts)}\n${fs.readFileSync(f, 'utf8')}`);
  return `${dir}: schema ${info.schema} → ${SCHEMA} since ${ts}; items created before then keep the old rules`;
}

export function create(dir, kind, title, { parallel = false } = {}) {
  if (!KINDS[kind]) throw new Error(`unknown kind "${kind}" (iteration, decision, challenge)`);
  if (!title) throw new Error('a title is required');
  const open = kind === 'iteration' ? listKind(dir, 'iteration').filter((d) => d.fm.status === 'in-progress') : [];
  if (open.length && !parallel) throw new Error(`${open.map((d) => d.fm.id).join(', ')} is still in progress; finish it first, or pass --parallel if it is another session's work running alongside yours`);
  const id = nextId(dir, kind);
  const ts = now();
  const [sub] = KINDS[kind];
  const dated = kind === 'decision' ? '' : `-${day(ts)}`;
  const file = path.join(dir, sub, `${id}${dated}-${slugify(title)}.md`);
  let text = template(`${kind}.md`).replaceAll('{{id}}', id).replaceAll('{{title}}', title).replaceAll('{{ts}}', ts);
  // A parallel iteration names the ones it runs alongside, so check, status and report can tell them apart.
  if (open.length) text = setFrontmatter(text, { parallel_with: open.map((d) => d.fm.id).join(', ') });
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text);
  return file;
}

// Drafts documentation/code-map.md. Top-level files get a row each. A top-level folder that holds source
// files is split: one row per source module, one per folder inside a test folder, one per folder with
// at most one source file; a folder that would give more than MAX_ROWS_PER_TOP rows gets one row per source folder
// instead. With { top: true }, one row per top-level entry (the 0.2 behaviour). Build and dependency
// folders are never listed: the no-git hook would walk them.
export function codemap(dir, { top = false } = {}) {
  const file = path.join(dir, 'code-map.md');
  if (fs.existsSync(file)) throw new Error(`${file} already exists`);
  const root = path.dirname(path.resolve(dir));
  const record = path.resolve(dir);
  const entries = (d) => fs.readdirSync(d, { withFileTypes: true })
    .filter((e) => !e.name.startsWith('.') && !(e.isDirectory() && IGNORE_DIRS.has(e.name)) && path.join(d, e.name) !== record)
    .sort((a, b) => (b.isDirectory() - a.isDirectory()) || a.name.localeCompare(b.name));
  const rel = (p) => path.relative(root, p).split(path.sep).join('/');
  const isSource = (name) => SOURCE_EXT.has(path.extname(name).toLowerCase());
  const countSource = (d, depth = 0) => (depth < 6 ? entries(d).reduce((n, e) => n + (e.isDirectory() ? countSource(path.join(d, e.name), depth + 1) : isSource(e.name) ? 1 : 0), 0) : 0);
  const hasSource = (d) => countSource(d) > 0;
  const modules = (d, inTest = false) => {
    const rows = [];
    for (const e of entries(d)) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) {
        if (inTest || countSource(p) <= 1) rows.push(`${rel(p)}/`);
        else rows.push(...modules(p, TEST_DIR.test(e.name)));
      } else if (isSource(e.name)) rows.push(rel(p));
    }
    return rows;
  };
  const sourceDirs = (d) => {
    const own = entries(d).some((e) => e.isFile() && isSource(e.name)) ? [`${rel(d)}/`] : [];
    return own.concat(...entries(d).filter((e) => e.isDirectory() && hasSource(path.join(d, e.name))).map((e) => sourceDirs(path.join(d, e.name))));
  };
  const paths = [];
  for (const e of entries(root)) {
    const p = path.join(root, e.name);
    if (!e.isDirectory()) { paths.push(e.name); continue; }
    if (top || countSource(p) <= 1) { paths.push(`${e.name}/`); continue; }
    let rows = modules(p, TEST_DIR.test(e.name));
    if (rows.length > MAX_ROWS_PER_TOP) rows = sourceDirs(p);
    paths.push(...rows);
  }
  fs.writeFileSync(file, template('code-map.md').replace('{{rows}}', paths.map((x) => `| \`${x}\` |  |  |  |  |`).join('\n')));
  return file;
}

export function openIterations(dir) {
  return listKind(dir, 'iteration').filter((d) => d.fm.status === 'in-progress').map((d) => d.fm.id);
}

export function step(dir, id, what) {
  if (!what) throw new Error('describe the step: what was done · result');
  const doc = findById(dir, id);
  if (!doc) throw new Error(`${id} not found`);
  if (doc.fm.status === 'done') throw new Error(`${id} is done; record new work in a new iteration`);
  const current = stripComments(doc.sections['Steps']);
  const line = `- ${now()} · ${what}`;
  fs.writeFileSync(doc.file, replaceSection(doc.text, 'Steps', current ? `${current}\n${line}` : line));
  return line;
}

export function finishIteration(dir, id) {
  const doc = findById(dir, id);
  if (!doc) throw new Error(`${id} not found`);
  fs.writeFileSync(doc.file, setFrontmatter(doc.text, { status: 'done', finished: now() }));
  return doc.file;
}

export function decide(dir, id, status, by, words, { after = false } = {}) {
  if (!['accepted', 'rejected'].includes(status)) throw new Error('status must be accepted or rejected');
  if (!by || !words || words === true || by === true) throw new Error('--by and --quote are required: the human and their own words');
  const doc = findById(dir, id);
  if (!doc) throw new Error(`${id} not found`);
  const ts = now();
  const fm = { status, decided: ts, decided_by: by };
  if (after) fm.recorded_after = 'true';
  let text = setFrontmatter(doc.text, fm);
  const note = after ? ' · recorded after the decision was made; the quote is the words that show it' : '';
  text = replaceSection(text, 'Human decision', `${quote(words)}\n\n— ${by}, ${ts}${note}`);
  fs.writeFileSync(doc.file, text);
  return doc.file;
}

export function supersede(dir, oldId, newId) {
  const doc = findById(dir, oldId);
  if (!doc) throw new Error(`${oldId} not found`);
  if (!findById(dir, newId)) throw new Error(`${newId} not found`);
  fs.writeFileSync(doc.file, setFrontmatter(doc.text, { status: 'superseded', superseded_by: newId }));
  return doc.file;
}

export function answer(dir, pointId, outcome, by, words) {
  if (!OUTCOMES.includes(outcome)) throw new Error(`outcome must be one of ${OUTCOMES.join(', ')}`);
  if (!by || !words || words === true || by === true) throw new Error('--by and --quote are required');
  const doc = findById(dir, pointId.slice(0, 4));
  if (!doc) throw new Error(`${pointId} not found`);
  const lines = doc.text.split('\n');
  const start = lines.findIndex((l) => l.startsWith(`### ${pointId} `) || l === `### ${pointId}`);
  if (start < 0) throw new Error(`${pointId} not found in ${doc.name}`);
  let end = lines.findIndex((l, i) => i > start && /^#{2,3} /.test(l));
  if (end < 0) end = lines.length;
  const kept = lines.slice(start + 1, end).filter((l, i, arr) => {
    if (/^- (Answer|Answered|Outcome):/.test(l)) return false;
    if (/^>/.test(l)) { const prev = arr.slice(0, i).reverse().find((x) => !/^>/.test(x)); return !(prev && prev.startsWith('- Answer:')); }
    return true;
  });
  while (kept.length && kept[kept.length - 1].trim() === '') kept.pop();
  const ts = now();
  const block = [...kept, `- Answer: (${by})`, quote(words), `- Answered: ${ts}`, `- Outcome: ${outcome}`, ''];
  lines.splice(start + 1, end - start - 1, ...block);
  let text = lines.join('\n');
  const points = parsePoints(parseDoc(text).sections['Points']);
  if (points.length && points.every((p) => p.fields.Answer && p.fields.Outcome)) text = setFrontmatter(text, { status: 'answered' });
  fs.writeFileSync(doc.file, text);
  return doc.file;
}

export function riskAdd(dir, text, { likelihood = '', impact = '', owner = '', note = '' } = {}) {
  if (!text || text === true) throw new Error('describe the risk');
  const file = path.join(dir, 'risks.md');
  const rows = parseRisks(fs.readFileSync(file, 'utf8'));
  const id = 'R' + String(rows.reduce((m, r) => Math.max(m, Number(r.ID.slice(1))), 0) + 1).padStart(3, '0');
  const ts = now();
  rows.push({ ID: id, Risk: text, Likelihood: likelihood, Impact: impact, Owner: owner, Status: 'open', Opened: ts, Updated: ts, 'Mitigation / note': note });
  writeTable(file, RISK_COLUMNS, rows);
  return id;
}

export function riskSet(dir, id, status, note) {
  if (!RISK_STATUS.includes(status)) throw new Error(`status must be one of ${RISK_STATUS.join(', ')}`);
  const file = path.join(dir, 'risks.md');
  const rows = parseRisks(fs.readFileSync(file, 'utf8'));
  const row = rows.find((r) => r.ID === id);
  if (!row) throw new Error(`${id} not found`);
  row.Status = status; row.Updated = now();
  if (note) row['Mitigation / note'] = note;
  writeTable(file, RISK_COLUMNS, rows);
  return id;
}

export function proposalAdd(dir, text, { from = '', note = '' } = {}) {
  if (!text || text === true) throw new Error('describe the proposal');
  const file = path.join(dir, 'proposals.md');
  if (!fs.existsSync(file)) fs.writeFileSync(file, template('proposals.md'));
  const rows = parseProposals(fs.readFileSync(file, 'utf8'));
  const id = 'P' + String(rows.reduce((m, r) => Math.max(m, Number(r.ID.slice(1))), 0) + 1).padStart(3, '0');
  const ts = now();
  rows.push({ ID: id, Proposal: text, Status: 'open', From: from, Opened: ts, Updated: ts, Note: note });
  writeTable(file, PROPOSAL_COLUMNS, rows);
  return id;
}

export function proposalSet(dir, id, status, note) {
  if (!PROPOSAL_STATUS.includes(status)) throw new Error(`status must be one of ${PROPOSAL_STATUS.join(', ')}`);
  const file = path.join(dir, 'proposals.md');
  const rows = parseProposals(readIf(file));
  const row = rows.find((r) => r.ID === id);
  if (!row) throw new Error(`${id} not found`);
  row.Status = status; row.Updated = now();
  if (note) row.Note = note;
  writeTable(file, PROPOSAL_COLUMNS, rows);
  return id;
}

// ---------- check ----------
export function check(dir, source = 'cli') {
  const problems = [];
  const add = (where, what) => problems.push(`${where}: ${what}`);
  if (!fs.existsSync(dir)) return { code: 2, problems: [`${dir} does not exist; run init first`] };
  const info = recordInfo(dir);
  if (!info) return { code: 2, problems: [`${dir} is not a noni-documentation-tracking record (its README.md carries no marker); run init, or upgrade for a v0.1 record`] };
  const root = path.dirname(path.resolve(dir));
  const exists = (rel) => fs.existsSync(path.join(root, rel));
  const pathCheck = (where, text) => {
    for (const t of pathRefs(text)) if (exists(t.split('/')[0]) && !exists(t)) add(where, `refers to path ${t}, which does not exist`);
  };
  const ids = new Set();
  const all = {};
  for (const kind of Object.keys(KINDS)) {
    all[kind] = listKind(dir, kind);
    for (const d of all[kind]) {
      const where = `${KINDS[kind][0]}/${d.name}`;
      if (!d.hasFrontmatter) { add(where, 'no frontmatter'); continue; }
      if (!d.fm.id || !d.name.startsWith(d.fm.id)) add(where, `id "${d.fm.id || ''}" does not match the file name`);
      if (ids.has(d.fm.id)) add(where, `duplicate id ${d.fm.id}`);
      ids.add(d.fm.id);
      for (const k of ['started', 'finished', 'proposed', 'decided', 'opened']) {
        if (d.fm[k] && !ISO.test(d.fm[k])) add(where, `${k} "${d.fm[k]}" is not an ISO timestamp with offset (use: tracking.mjs now)`);
      }
    }
  }
  let risks = [];
  const riskFile = path.join(dir, 'risks.md');
  if (!fs.existsSync(riskFile)) add('risks.md', 'missing');
  else {
    risks = parseRisks(fs.readFileSync(riskFile, 'utf8'));
    const seen = new Set();
    for (const r of risks) {
      const where = `risks.md ${r.ID}`;
      if (seen.has(r.ID)) add(where, 'duplicate id');
      seen.add(r.ID); ids.add(r.ID);
      if (!r.Risk) add(where, 'no description');
      if (!RISK_STATUS.includes(r.Status)) add(where, `status "${r.Status}" is not one of ${RISK_STATUS.join(', ')}`);
      if (r.Status === 'open' && !r.Owner) add(where, 'open risk without an owner');
      for (const k of ['Opened', 'Updated']) if (!ISO.test(r[k])) add(where, `${k} "${r[k]}" is not an ISO timestamp`);
    }
  }
  const proposals = parseProposals(readIf(path.join(dir, 'proposals.md')));
  for (const p of proposals) {
    const where = `proposals.md ${p.ID}`;
    if (ids.has(p.ID)) add(where, 'duplicate id');
    ids.add(p.ID);
    if (!p.Proposal) add(where, 'no description');
    if (!PROPOSAL_STATUS.includes(p.Status)) add(where, `status "${p.Status}" is not one of ${PROPOSAL_STATUS.join(', ')}`);
    for (const k of ['Opened', 'Updated']) if (!ISO.test(p[k])) add(where, `${k} "${p[k]}" is not an ISO timestamp`);
  }
  // Ids written as "project:D003" cite another project's record and are not resolved here.
  const refCheck = (where, text) => {
    for (const m of new Set([...stripComments(text).matchAll(/(?:^|[^\w:])([DRCIP]\d{3})\b/gm)].map((x) => x[1]))) if (!ids.has(m)) add(where, `refers to ${m}, which does not exist`);
  };
  for (const p of proposals) refCheck(`proposals.md ${p.ID}`, `${p.From} ${p.Note}`);
  const inProgress = all.iteration.filter((d) => d.fm.status === 'in-progress');
  const undeclared = inProgress.filter((d) => !d.fm.parallel_with);
  if (undeclared.length > 1) add('iterations', `${undeclared.length} iterations in progress without a parallel_with line (${undeclared.map((d) => d.fm.id).join(', ')}); finish one, or open the second with --parallel`);
  for (const d of all.iteration.filter((x) => x.fm.parallel_with)) {
    for (const ref of d.fm.parallel_with.split(/[\s,]+/).filter(Boolean)) {
      if (!all.iteration.some((x) => x.fm.id === ref)) add(`iterations/${d.name}`, `parallel_with names ${ref}, which is not an iteration`);
    }
  }
  for (const d of all.iteration) {
    const where = `iterations/${d.name}`;
    if (!['in-progress', 'done'].includes(d.fm.status)) add(where, `status "${d.fm.status}" is not in-progress or done`);
    if (!d.fm.started) add(where, 'no started timestamp');
    if (d.fm.status === 'done') {
      if (!d.fm.finished) add(where, 'done without a finished timestamp (use: tracking.mjs finish)');
      for (const s of ITERATION_SECTIONS) {
        const c = stripComments(d.sections[s]);
        if (!c) add(where, `section "${s}" is empty; write it, or "none: <reason>"`);
        else if (/^none\.?$/i.test(c)) add(where, `section "${s}" says "none" without a reason`);
      }
    }
    for (const l of stripComments(d.sections['Steps']).split('\n').filter((l) => l.startsWith('- '))) {
      const ts = l.slice(2).split(' · ')[0].trim();
      if (ts === 'reconstructed') continue;
      if (!ISO.test(ts)) add(where, `step "${l.slice(0, 60)}" has no full timestamp (use: tracking.mjs step)`);
      else if (Date.parse(ts) > Date.now() + 60e3) add(where, `step "${l.slice(0, 60)}" is timestamped in the future`);
    }
    refCheck(where, d.body);
    if (underNewRules(info, d)) pathCheck(where, `${d.sections['Steps'] || ''}\n${d.sections['Evidence'] || ''}`);
  }
  for (const d of all.decision) {
    const where = `decisions/${d.name}`;
    if (!DECISION_STATUS.includes(d.fm.status)) add(where, `status "${d.fm.status}" is not one of ${DECISION_STATUS.join(', ')}`);
    if (!d.fm.proposed) add(where, 'no proposed timestamp');
    if (!stripComments(d.sections['Question'])) add(where, 'no question');
    const options = Object.keys(d.sections).filter((s) => s.startsWith('Option'));
    if (options.length < 2) add(where, `${options.length} option(s); a decision needs at least two`);
    for (const o of options) if (!stripComments(d.sections[o])) add(where, `"${o}" is empty`);
    const decided = ['accepted', 'rejected'].includes(d.fm.status);
    if (decided) {
      if (!ISO.test(d.fm.decided || '')) add(where, `${d.fm.status} without a decided timestamp (use: tracking.mjs decide)`);
      if (!d.fm.decided_by) add(where, `${d.fm.status} without decided_by`);
      if (!/^>\s*\S/m.test(d.sections['Human decision'] || '')) add(where, `${d.fm.status} without the human's words quoted under "Human decision"`);
    }
    if (d.fm.status === 'superseded' && !ids.has(d.fm.superseded_by)) add(where, `superseded_by "${d.fm.superseded_by || ''}" does not exist`);
    refCheck(where, d.body);
    if (underNewRules(info, d)) {
      if (d.fm.status === 'accepted') {
        const a = affectsPaths(d.sections['Affects']);
        if (!a.none && !a.paths.length) add(where, 'accepted without "Affects": list the paths it changes as "- path", or "none: <reason>"');
      }
      pathCheck(where, `${d.sections['Recommendation'] || ''}\n${d.sections['Consequences'] || ''}`);
    }
    if (d.sections['Affects'] !== undefined) for (const p of affectsPaths(d.sections['Affects']).paths) if (!exists(p)) add(where, `Affects ${p}, which does not exist (mark a deleted path "(removed)")`);
  }
  for (const d of all.challenge) {
    const where = `challenges/${d.name}`;
    if (!['open', 'answered'].includes(d.fm.status)) add(where, `status "${d.fm.status}" is not open or answered`);
    const points = parsePoints(d.sections['Points']);
    if (!points.length) add(where, 'no points (### C00N-1 · claim)');
    const strict = underNewRules(info, d);
    for (const p of points) {
      for (const f of ['Reasoning', 'Evidence', 'Question']) if (!p.fields[f]) add(`${where} ${p.id}`, `no ${f}`);
      if (p.fields.Answer !== undefined || p.fields.Outcome) {
        if (!/^>\s*\S/m.test(p.fields.Answer || '')) add(`${where} ${p.id}`, 'answer is not the human\'s words in a > quote');
        if (!ISO.test(p.fields.Answered || '')) add(`${where} ${p.id}`, 'no Answered timestamp');
        if (!OUTCOMES.includes(p.fields.Outcome)) add(`${where} ${p.id}`, `outcome "${p.fields.Outcome || ''}" is not one of ${OUTCOMES.join(', ')}`);
        if (strict && !p.fields.Recommendation) add(`${where} ${p.id}`, 'answered without a Recommendation line, so the answer cannot be mapped to an outcome');
      } else if (d.fm.status === 'answered') add(`${where} ${p.id}`, 'challenge marked answered but this point has no answer');
      if (strict) pathCheck(`${where} ${p.id}`, p.fields.Evidence || '');
    }
    refCheck(where, d.body);
  }
  const codeMapFile = path.join(dir, 'code-map.md');
  if (fs.existsSync(codeMapFile)) {
    const text = fs.readFileSync(codeMapFile, 'utf8');
    for (const r of parseCodeMap(text)) {
      const where = `code-map.md ${r.Path}`;
      if (!r.Path) continue;
      if (!exists(r.Path)) add(where, 'path does not exist');
      if (isIgnoredPath(r.Path)) add(where, 'is a build or dependency folder; drop the row (without git the hook would walk it)');
      if (!r.Purpose) add(where, 'no purpose');
      refCheck(where, `${r.Decisions} ${r['Last iteration']}`);
    }
  }
  for (const m of findMarkers(root, dir)) if (!ids.has(m.id)) add(`${m.file}:${m.line}`, `code marker "decision: ${m.id}" names a decision that does not exist`);
  for (const f of fs.readdirSync(dir).filter((f) => /^state-report-.*\.md$/.test(f))) {
    const text = fs.readFileSync(path.join(dir, f), 'utf8');
    if (/<!--\s*fill/.test(text)) add(f, 'has unfilled <!-- fill --> sections');
  }
  const result = { code: problems.length ? 1 : 0, problems };
  try { fs.appendFileSync(path.join(dir, 'check-log.jsonl'), JSON.stringify({ at: now(), source, pass: !problems.length, problems }) + '\n'); } catch {}
  return result;
}

// ---------- health (shared by metrics and report) ----------
function health(dir) {
  const its = listKind(dir, 'iteration');
  const decs = listKind(dir, 'decision');
  let live = 0, reconstructed = 0, shared = 0;
  for (const d of its) {
    const lines = stripComments(d.sections['Steps']).split('\n').filter((l) => l.startsWith('- '));
    const stamps = lines.filter((l) => /^- \d{4}-/.test(l)).map((l) => l.slice(2).split(' · ')[0].trim());
    live += stamps.length;
    reconstructed += lines.filter((l) => l.startsWith('- reconstructed · ')).length;
    const seen = {};
    for (const s of stamps) seen[s] = (seen[s] || 0) + 1;
    shared += Object.values(seen).filter((n) => n > 1).reduce((a, n) => a + n, 0);
  }
  const total = live + reconstructed;
  const after = decs.filter((d) => d.fm.recorded_after === 'true').map((d) => d.fm.id);
  const fast = decs.filter((d) => d.fm.recorded_after !== 'true' && d.fm.proposed && d.fm.decided && Date.parse(d.fm.decided) - Date.parse(d.fm.proposed) < 60e3).map((d) => d.fm.id);
  return { live, reconstructed, share: total ? Math.round((reconstructed / total) * 100) / 100 : null, shared, after, fast };
}

// ---------- report ----------
const parallelOf = (d) => (d.fm.parallel_with ? ` (parallel with ${d.fm.parallel_with})` : '');
// Iterations whose time span overlaps the source iteration's span: work that ran alongside it.
function overlapping(its, src) {
  if (!src) return [];
  const end = (d) => Date.parse(d.fm.finished || '') || Date.now();
  return its.filter((d) => d !== src && Date.parse(d.fm.started) < end(src) && end(d) > Date.parse(src.fm.started));
}

export function report(dir, { from = '' } = {}) {
  const ts = now();
  const its = listKind(dir, 'iteration');
  const decs = listKind(dir, 'decision');
  const chs = listKind(dir, 'challenge');
  const risks = parseRisks(readIf(path.join(dir, 'risks.md')));
  const proposals = parseProposals(readIf(path.join(dir, 'proposals.md'))).filter((p) => p.Status === 'open');
  const latest = its[its.length - 1];
  let src;
  if (from) {
    src = its.find((d) => d.fm.id === from);
    if (!src) throw new Error(`${from} is not an iteration`);
  } else src = [...its].reverse().find((d) => d.fm.status === 'done') || latest;
  const others = its.filter((d) => d.fm.status === 'in-progress' && d !== src);
  const alongside = overlapping(its, src).filter((d) => !others.includes(d));
  const sec = (d, s) => (d ? stripComments(d.sections[s]) || '_empty_' : '_no iteration yet_');
  const awaiting = decs.filter((d) => d.fm.status === 'proposed');
  const openRisks = risks.filter((r) => r.Status === 'open');
  const unanswered = chs.flatMap((d) => parsePoints(d.sections['Points']).filter((p) => !p.fields.Outcome).map((p) => ({ ...p, file: d.name })));
  const h = health(dir);
  const out = [
    '---',
    `generated: ${ts}`,
    `source_iteration: ${src ? src.fm.id : 'none'}`,
    `latest_iteration: ${latest ? latest.fm.id : 'none'}`,
    `in_progress: ${its.filter((d) => d.fm.status === 'in-progress').map((d) => d.fm.id).join(', ') || 'none'}`,
    `decisions: ${decs.length} (${awaiting.length} awaiting a human)`,
    `open_risks: ${openRisks.length}`,
    `open_proposals: ${proposals.length}`,
    `unanswered_challenges: ${unanswered.length}`,
    '---',
    `# State report · ${day(ts)} ${ts.slice(11, 16)}`,
    '',
    '## Summary',
    `<!-- fill: 3–6 sentences. Where the build stands, what changed since the last report, what needs the human. Only facts that appear in the sections below. The compiled sections come from ${src ? src.fm.id : 'no iteration'}; describe other iterations only as what they are (for example another session's work). -->`,
    '',
    `## Current state (from ${src ? src.fm.id : '—'})`,
    sec(src, 'Current state'),
    '',
    '## Other iterations in progress',
    others.length ? others.map((d) => `- ${d.fm.id} · ${d.fm.title}${parallelOf(d)}, started ${d.fm.started}\n  - Goal: ${stripComments(d.sections['Goal']) || 'not written yet'}`).join('\n') : 'None.',
    '',
    `## Ran alongside ${src ? src.fm.id : '—'}`,
    alongside.length ? alongside.map((d) => `- ${d.fm.id} · ${d.fm.title} · ${d.fm.status}${parallelOf(d)} · ${d.fm.started}${d.fm.finished ? ' → ' + d.fm.finished : ''}`).join('\n') : 'Nothing: no other iteration overlapped it in time.',
    '',
    '## Awaiting a human decision',
    awaiting.length ? awaiting.map((d) => `- ${d.fm.id} · ${d.fm.title} (proposed ${d.fm.proposed})`).join('\n') : 'Nothing.',
    '',
    '## Unanswered challenge points',
    unanswered.length ? unanswered.map((p) => `- ${p.id} · ${p.claim}\n  - Question: ${p.fields.Question || '—'}`).join('\n') : 'Nothing.',
    '',
    '## Decisions',
    decs.length ? ['| ID | Decision | Status | Decided | By |', '|---|---|---|---|---|', ...decs.map((d) => `| ${d.fm.id} | ${cell(d.fm.title)} | ${d.fm.status}${d.fm.superseded_by ? ' by ' + d.fm.superseded_by : ''}${d.fm.recorded_after === 'true' ? ' (recorded after)' : ''} | ${d.fm.decided || '—'} | ${cell(d.fm.decided_by || '—')} |`)].join('\n') : 'None recorded.',
    '',
    '## Open risks',
    openRisks.length ? ['| ID | Risk | Likelihood | Impact | Owner |', '|---|---|---|---|---|', ...openRisks.map((r) => `| ${r.ID} | ${cell(r.Risk)} | ${cell(r.Likelihood)} | ${cell(r.Impact)} | ${cell(r.Owner)} |`)].join('\n') : 'None open.',
    '',
    '## Open proposals',
    proposals.length ? ['| ID | Proposal | From | Opened |', '|---|---|---|---|', ...proposals.map((p) => `| ${p.ID} | ${cell(p.Proposal)} | ${cell(p.From || '—')} | ${p.Opened} |`)].join('\n') : 'None open.',
    '',
    `## Bottlenecks (from ${src ? src.fm.id : '—'})`,
    sec(src, 'Bottlenecks'),
    '',
    `## Proposals for improvement (from ${src ? src.fm.id : '—'})`,
    sec(src, 'Proposals for improvement'),
    '',
    '## Record health',
    `- Steps: ${h.live} recorded live, ${h.reconstructed} reconstructed${h.share === null ? '' : ` (${Math.round(h.share * 100)}% reconstructed)`}; ${h.shared} live steps share a timestamp with another step.`,
    `- Decisions recorded after they were made: ${h.after.length ? h.after.join(', ') : 'none'}.`,
    `- Decisions decided less than a minute after they were proposed, not marked as recorded after: ${h.fast.length ? h.fast.join(', ') : 'none'}.`,
    '',
    '## Iterations',
    its.length ? its.map((d) => `- ${d.fm.id} · ${d.fm.title} · ${d.fm.status}${parallelOf(d)} · ${d.fm.started}${d.fm.finished ? ' → ' + d.fm.finished : ''}`).join('\n') : 'None.',
    '',
    '## Next steps',
    '<!-- fill: the next 1–5 steps, each tied to an iteration, decision, risk, proposal or challenge id above. -->',
    '',
  ].join('\n');
  const file = path.join(dir, `state-report-${day(ts)}-${hhmm(ts)}.md`);
  fs.writeFileSync(file, out);
  return file;
}

// ---------- status & metrics ----------
function newestRecordChange(dir) {
  let t = 0;
  const walk = (d) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) walk(p);
      else if (e.name.endsWith('.md') && !/^state-report-/.test(e.name) && !(d === dir && e.name === 'README.md')) t = Math.max(t, fs.statSync(p).mtimeMs);
    }
  };
  walk(dir);
  return t;
}
export function status(dir) {
  const info = fs.existsSync(dir) ? recordInfo(dir) : null;
  if (!info) return `${dir} is not a noni-documentation-tracking record; run init`;
  const its = listKind(dir, 'iteration');
  const reports = fs.readdirSync(dir).filter((f) => /^state-report-.*\.md$/.test(f)).sort();
  const lines = [];
  lines.push(`schema: ${info.schema}${info.schema < SCHEMA ? ` (run upgrade to move to ${SCHEMA})` : ''}`);
  let latest = `latest report: ${reports.at(-1) || 'none'}`;
  if (reports.length && newestRecordChange(dir) > fs.statSync(path.join(dir, reports.at(-1))).mtimeMs) latest += ' (older than the latest record change; run report)';
  lines.push(latest);
  const ip = its.filter((d) => d.fm.status === 'in-progress');
  lines.push(`in progress: ${ip.length ? ip.map((d) => `${d.fm.id} ${d.fm.title}${parallelOf(d)}`).join('; ') : 'none'}`);
  if (ip.length > 1) lines.push('  more than one iteration is open: record only into the one you opened; report with --from <yours>');
  const awaiting = listKind(dir, 'decision').filter((d) => d.fm.status === 'proposed');
  lines.push(`awaiting a human decision: ${awaiting.length ? awaiting.map((d) => `${d.fm.id} ${d.fm.title}`).join('; ') : 'none'}`);
  const unanswered = listKind(dir, 'challenge').flatMap((d) => parsePoints(d.sections['Points']).filter((p) => !p.fields.Outcome).map((p) => p.id));
  lines.push(`unanswered challenge points: ${unanswered.length ? unanswered.join(', ') : 'none'}`);
  const open = parseRisks(readIf(path.join(dir, 'risks.md'))).filter((r) => r.Status === 'open');
  lines.push(`open risks: ${open.length ? open.map((r) => r.ID).join(', ') : 'none'}`);
  const props = parseProposals(readIf(path.join(dir, 'proposals.md'))).filter((p) => p.Status === 'open');
  lines.push(`open proposals: ${props.length ? props.map((p) => p.ID).join(', ') : 'none'}`);
  return lines.join('\n');
}

export function metrics(dir) {
  const its = listKind(dir, 'iteration');
  const decs = listKind(dir, 'decision');
  const chs = listKind(dir, 'challenge');
  const risks = parseRisks(readIf(path.join(dir, 'risks.md')));
  const proposals = parseProposals(readIf(path.join(dir, 'proposals.md')));
  const count = (arr, f) => arr.reduce((m, x) => ((m[f(x)] = (m[f(x)] || 0) + 1), m), {});
  const hours = (a, b) => (Date.parse(b) - Date.parse(a)) / 36e5;
  const decided = decs.filter((d) => d.fm.decided && d.fm.proposed).map((d) => hours(d.fm.proposed, d.fm.decided));
  const points = chs.flatMap((d) => parsePoints(d.sections['Points']));
  const log = readIf(path.join(dir, 'check-log.jsonl')).trim().split('\n').filter(Boolean).map((l) => JSON.parse(l));
  const hookRuns = log.filter((l) => l.source === 'hook');
  const median = (a) => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y); const m = Math.floor(s.length / 2); return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
  const h = health(dir);
  const info = fs.existsSync(dir) ? recordInfo(dir) : null;
  return {
    schema: info ? info.schema : null,
    iterations: count(its, (d) => d.fm.status),
    decisions: count(decs, (d) => d.fm.status),
    median_hours_proposed_to_decided: median(decided),
    decisions_recorded_after: h.after.length,
    decisions_under_60s: h.fast.length,
    challenge_points: points.length,
    challenge_outcomes: count(points.filter((p) => p.fields.Outcome), (p) => p.fields.Outcome),
    risks: count(risks, (r) => r.Status),
    proposals: count(proposals, (p) => p.Status),
    check_runs: log.length,
    check_runs_failed: log.filter((l) => !l.pass).length,
    problems_caught: log.reduce((n, l) => n + l.problems.length, 0),
    hook_runs: hookRuns.length,
    hook_blocks: hookRuns.filter((l) => !l.pass).length,
    steps_recorded_live: h.live,
    steps_reconstructed: h.reconstructed,
    steps_reconstructed_share: h.share,
    steps_sharing_timestamp: h.shared,
  };
}

// ---------- CLI ----------
// Options that always take a value: the next argument is the value even if it starts
// with "--" (a quote may), and a missing value is an error, not `true`.
const VALUE_FLAGS = new Set(['dir', 'by', 'quote', 'owner', 'likelihood', 'impact', 'note', 'from']);
export function parseArgs(argv) {
  const pos = [], opt = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith('--')) { pos.push(a); continue; }
    const k = a.slice(2);
    const eq = k.indexOf('=');
    if (eq >= 0) { opt[k.slice(0, eq)] = k.slice(eq + 1); continue; }
    if (VALUE_FLAGS.has(k)) {
      if (i + 1 >= argv.length) throw new Error(`--${k} needs a value`);
      opt[k] = argv[++i];
    } else opt[k] = true;
  }
  return { pos, opt };
}

const USAGE = `usage: node tracking.mjs <command> [--dir documentation]
  now                                   ISO timestamp with offset
  init                                  create the documentation folder (current schema)
  upgrade                               move a v0.1 record to the current schema; history is not rewritten
  status                                where the record stands (read first in a new session)
  new iteration|decision|challenge "Title" [--parallel]   new file from the template; prints its path
                                        --parallel: another iteration (another session's) is open; the new
                                        one records parallel_with: <its id>
  new codemap [--top]                   draft documentation/code-map.md: one row per source module (folders
                                        without source files and test subfolders as one row); --top: one row
                                        per top-level entry
  step I00N "what was done · result"     append a step line with the real time
  finish I00N                           mark an iteration done, with the finished timestamp
  decide D00N accepted|rejected --by "Name" --quote "their words" [--after]
                                        --after: the decision was made before it was written down
  supersede D00N D00M                   D00N is replaced by D00M
  answer C00N-K change|keep|defer --by "Name" --quote "their words"
  risk add "text" --owner X [--likelihood L] [--impact I] [--note N]
  risk set R00N open|mitigated|accepted|closed [--note N]
  proposal add "text" [--from I00N] [--note N]
  proposal set P00N open|adopted|done|rejected [--note N]
  report [--from I00N]                  write state-report-<date>-<hhmm>.md; its iteration sections come from
                                        I00N (default: the latest finished iteration)
  check                                 exit 0 pass, 1 fail (problems listed), 2 cannot evaluate
  metrics                               counts for measuring the record (JSON)
Values may also be written --quote=<text>.`;

const isMain = () => { try { return fs.realpathSync(fileURLToPath(import.meta.url)) === fs.realpathSync(process.argv[1]); } catch { return false; } };
if (process.argv[1] && isMain()) {
  try {
    const { pos, opt } = parseArgs(process.argv.slice(2));
    const dir = path.resolve(opt.dir || 'documentation');
    const [cmd, a, b, c] = pos;
    switch (cmd) {
      case 'now': console.log(now()); break;
      case 'init': { const made = init(dir); console.log(made.length ? made.map((f) => 'created ' + f).join('\n') : `${dir} already initialised`); break; }
      case 'upgrade': console.log(upgrade(dir)); break;
      case 'status': console.log(status(dir)); break;
      case 'new': console.log(a === 'codemap' ? codemap(dir, { top: !!opt.top }) : create(dir, a, b, { parallel: !!opt.parallel })); break;
      case 'step': console.log(step(dir, a, b)); break;
      case 'finish': console.log(finishIteration(dir, a)); break;
      case 'decide': console.log(decide(dir, a, b, opt.by, opt.quote, { after: !!opt.after })); break;
      case 'supersede': console.log(supersede(dir, a, b)); break;
      case 'answer': console.log(answer(dir, a, b, opt.by, opt.quote)); break;
      case 'risk':
        if (a === 'add') console.log(riskAdd(dir, b, opt));
        else if (a === 'set') console.log(riskSet(dir, b, c, opt.note));
        else throw new Error('risk add|set');
        break;
      case 'proposal':
        if (a === 'add') console.log(proposalAdd(dir, b, opt));
        else if (a === 'set') console.log(proposalSet(dir, b, c, opt.note));
        else throw new Error('proposal add|set');
        break;
      case 'report': console.log(report(dir, { from: opt.from || '' })); break;
      case 'check': {
        const r = check(dir);
        console.log(r.code === 0 ? 'PASS' : r.code === 1 ? `FAIL (${r.problems.length})` : 'CANNOT EVALUATE');
        for (const p of r.problems) console.log('- ' + p);
        process.exit(r.code);
      }
      case 'metrics': console.log(JSON.stringify(metrics(dir), null, 2)); break;
      default: console.log(USAGE); process.exit(cmd ? 2 : 0);
    }
  } catch (e) {
    console.error('error: ' + e.message);
    process.exit(2);
  }
}
