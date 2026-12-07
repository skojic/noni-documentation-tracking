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

export const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(Z|[+-]\d{2}:\d{2})$/;
const ITERATION_SECTIONS = ['Goal', 'Steps', 'Current state', 'Decisions', 'Risks', 'Challenges', 'Bottlenecks', 'Proposals for improvement', 'Evidence'];
const DECISION_STATUS = ['proposed', 'accepted', 'rejected', 'superseded'];
const RISK_STATUS = ['open', 'mitigated', 'accepted', 'closed'];
const OUTCOMES = ['change', 'keep', 'defer'];
const KINDS = { iteration: ['iterations', 'I'], decision: ['decisions', 'D'], challenge: ['challenges', 'C'] };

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

// ---------- risks table ----------
const RISK_COLUMNS = ['ID', 'Risk', 'Likelihood', 'Impact', 'Owner', 'Status', 'Opened', 'Updated', 'Mitigation / note'];
const cell = (s) => String(s ?? '').replace(/\|/g, '\\|').replace(/\n/g, ' ');
export function parseRisks(text) {
  const rows = [];
  for (const line of text.split('\n')) {
    if (!/^\|\s*R\d{3}\s*\|/.test(line)) continue;
    const cells = line.replace(/\\\|/g, '\u0000').split('|').slice(1, -1).map((c) => c.replace(/\u0000/g, '|').trim());
    const row = {};
    RISK_COLUMNS.forEach((c, i) => (row[c] = cells[i] ?? ''));
    rows.push(row);
  }
  return rows;
}
function writeRisks(file, rows) {
  const text = fs.readFileSync(file, 'utf8');
  const table = [`| ${RISK_COLUMNS.join(' | ')} |`, `|${RISK_COLUMNS.map(() => '---').join('|')}|`, ...rows.map((r) => `| ${RISK_COLUMNS.map((c) => cell(r[c])).join(' | ')} |`)].join('\n');
  const start = text.indexOf('| ID |');
  const before = start >= 0 ? text.slice(0, start) : text.trimEnd() + '\n\n';
  const afterLines = start >= 0 ? text.slice(start).split('\n') : [];
  let i = 0;
  while (i < afterLines.length && afterLines[i].startsWith('|')) i++;
  fs.writeFileSync(file, before + table + '\n' + afterLines.slice(i).join('\n'));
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
    const f = line.match(/^- (Reasoning|Evidence|Question|Answer|Answered|Outcome):\s*(.*)$/);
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

export function init(dir) {
  fs.mkdirSync(dir, { recursive: true });
  for (const sub of ['iterations', 'decisions', 'challenges']) fs.mkdirSync(path.join(dir, sub), { recursive: true });
  const created = [];
  for (const [file, tpl] of [['README.md', 'README.md'], ['risks.md', 'risks.md']]) {
    const target = path.join(dir, file);
    if (!fs.existsSync(target)) { fs.writeFileSync(target, template(tpl).replaceAll('{{created}}', now())); created.push(target); }
  }
  const ignore = path.join(dir, '.gitignore');
  if (!fs.existsSync(ignore)) { fs.writeFileSync(ignore, '# written by every check run; local measurement data, kept out of version control\ncheck-log.jsonl\n'); created.push(ignore); }
  return created;
}

export function create(dir, kind, title) {
  if (!KINDS[kind]) throw new Error(`unknown kind "${kind}" (iteration, decision, challenge)`);
  if (!title) throw new Error('a title is required');
  const id = nextId(dir, kind);
  const ts = now();
  const [sub] = KINDS[kind];
  const dated = kind === 'decision' ? '' : `-${day(ts)}`;
  const file = path.join(dir, sub, `${id}${dated}-${slugify(title)}.md`);
  const text = template(`${kind}.md`).replaceAll('{{id}}', id).replaceAll('{{title}}', title).replaceAll('{{ts}}', ts);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text);
  return file;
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

export function decide(dir, id, status, by, words) {
  if (!['accepted', 'rejected'].includes(status)) throw new Error('status must be accepted or rejected');
  if (!by || !words) throw new Error('--by and --quote are required: the human and their own words');
  const doc = findById(dir, id);
  if (!doc) throw new Error(`${id} not found`);
  const ts = now();
  let text = setFrontmatter(doc.text, { status, decided: ts, decided_by: by });
  text = replaceSection(text, 'Human decision', `${quote(words)}\n\n— ${by}, ${ts}`);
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
  if (!by || !words) throw new Error('--by and --quote are required');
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
  const file = path.join(dir, 'risks.md');
  const rows = parseRisks(fs.readFileSync(file, 'utf8'));
  const id = 'R' + String(rows.reduce((m, r) => Math.max(m, Number(r.ID.slice(1))), 0) + 1).padStart(3, '0');
  const ts = now();
  rows.push({ ID: id, Risk: text, Likelihood: likelihood, Impact: impact, Owner: owner, Status: 'open', Opened: ts, Updated: ts, 'Mitigation / note': note });
  writeRisks(file, rows);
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
  writeRisks(file, rows);
  return id;
}

// ---------- check ----------
export function check(dir, source = 'cli') {
  const problems = [];
  const add = (where, what) => problems.push(`${where}: ${what}`);
  if (!fs.existsSync(dir)) return { code: 2, problems: [`${dir} does not exist; run init first`] };
  if (!fs.existsSync(path.join(dir, 'README.md'))) add('README.md', 'missing');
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
  const refCheck = (where, text) => {
    for (const ref of new Set(stripComments(text).match(/\b[DRCI]\d{3}\b/g) || [])) if (!ids.has(ref)) add(where, `refers to ${ref}, which does not exist`);
  };
  const inProgress = all.iteration.filter((d) => d.fm.status === 'in-progress');
  if (inProgress.length > 1) add('iterations', `${inProgress.length} iterations in progress (${inProgress.map((d) => d.fm.id).join(', ')}); finish one`);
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
  }
  for (const d of all.decision) {
    const where = `decisions/${d.name}`;
    if (!DECISION_STATUS.includes(d.fm.status)) add(where, `status "${d.fm.status}" is not one of ${DECISION_STATUS.join(', ')}`);
    if (!d.fm.proposed) add(where, 'no proposed timestamp');
    if (!stripComments(d.sections['Question'])) add(where, 'no question');
    const options = Object.keys(d.sections).filter((s) => s.startsWith('Option'));
    if (options.length < 2) add(where, `${options.length} option(s); a decision needs at least two`);
    for (const o of options) if (!stripComments(d.sections[o])) add(where, `"${o}" is empty`);
    if (['accepted', 'rejected'].includes(d.fm.status)) {
      if (!ISO.test(d.fm.decided || '')) add(where, `${d.fm.status} without a decided timestamp (use: tracking.mjs decide)`);
      if (!d.fm.decided_by) add(where, `${d.fm.status} without decided_by`);
      if (!/^>\s*\S/m.test(d.sections['Human decision'] || '')) add(where, `${d.fm.status} without the human's words quoted under "Human decision"`);
    }
    if (d.fm.status === 'superseded' && !ids.has(d.fm.superseded_by)) add(where, `superseded_by "${d.fm.superseded_by || ''}" does not exist`);
    refCheck(where, d.body);
  }
  for (const d of all.challenge) {
    const where = `challenges/${d.name}`;
    if (!['open', 'answered'].includes(d.fm.status)) add(where, `status "${d.fm.status}" is not open or answered`);
    const points = parsePoints(d.sections['Points']);
    if (!points.length) add(where, 'no points (### C00N-1 · claim)');
    for (const p of points) {
      for (const f of ['Reasoning', 'Evidence', 'Question']) if (!p.fields[f]) add(`${where} ${p.id}`, `no ${f}`);
      if (p.fields.Answer !== undefined || p.fields.Outcome) {
        if (!/^>\s*\S/m.test(p.fields.Answer || '')) add(`${where} ${p.id}`, 'answer is not the human\'s words in a > quote');
        if (!ISO.test(p.fields.Answered || '')) add(`${where} ${p.id}`, 'no Answered timestamp');
        if (!OUTCOMES.includes(p.fields.Outcome)) add(`${where} ${p.id}`, `outcome "${p.fields.Outcome || ''}" is not one of ${OUTCOMES.join(', ')}`);
      } else if (d.fm.status === 'answered') add(`${where} ${p.id}`, 'challenge marked answered but this point has no answer');
    }
    refCheck(where, d.body);
  }
  for (const f of fs.readdirSync(dir).filter((f) => /^state-report-.*\.md$/.test(f))) {
    const text = fs.readFileSync(path.join(dir, f), 'utf8');
    if (/<!--\s*fill/.test(text)) add(f, 'has unfilled <!-- fill --> sections');
  }
  const result = { code: problems.length ? 1 : 0, problems };
  try { fs.appendFileSync(path.join(dir, 'check-log.jsonl'), JSON.stringify({ at: now(), source, pass: !problems.length, problems }) + '\n'); } catch {}
  return result;
}

// ---------- report ----------
export function report(dir) {
  const ts = now();
  const its = listKind(dir, 'iteration');
  const decs = listKind(dir, 'decision');
  const chs = listKind(dir, 'challenge');
  const risks = fs.existsSync(path.join(dir, 'risks.md')) ? parseRisks(fs.readFileSync(path.join(dir, 'risks.md'), 'utf8')) : [];
  const latest = its[its.length - 1];
  const latestDone = [...its].reverse().find((d) => d.fm.status === 'done');
  const sec = (d, s) => (d ? stripComments(d.sections[s]) || '_empty_' : '_no iteration yet_');
  const awaiting = decs.filter((d) => d.fm.status === 'proposed');
  const openRisks = risks.filter((r) => r.Status === 'open');
  const unanswered = chs.flatMap((d) => parsePoints(d.sections['Points']).filter((p) => !p.fields.Outcome).map((p) => ({ ...p, file: d.name })));
  const out = [
    '---',
    `generated: ${ts}`,
    `latest_iteration: ${latest ? latest.fm.id : 'none'}`,
    `decisions: ${decs.length} (${awaiting.length} awaiting a human)`,
    `open_risks: ${openRisks.length}`,
    `unanswered_challenges: ${unanswered.length}`,
    '---',
    `# State report · ${day(ts)} ${ts.slice(11, 16)}`,
    '',
    '## Summary',
    '<!-- fill: 3–6 sentences. Where the build stands, what changed since the last report, what needs the human. Only facts that appear in the sections below. -->',
    '',
    `## Current state (from ${latest ? latest.fm.id : '—'})`,
    sec(latest, 'Current state'),
    '',
    '## Awaiting a human decision',
    awaiting.length ? awaiting.map((d) => `- ${d.fm.id} · ${d.fm.title} (proposed ${d.fm.proposed})`).join('\n') : 'Nothing.',
    '',
    '## Unanswered challenge points',
    unanswered.length ? unanswered.map((p) => `- ${p.id} · ${p.claim}\n  - Question: ${p.fields.Question || '—'}`).join('\n') : 'Nothing.',
    '',
    '## Decisions',
    decs.length ? ['| ID | Decision | Status | Decided | By |', '|---|---|---|---|---|', ...decs.map((d) => `| ${d.fm.id} | ${cell(d.fm.title)} | ${d.fm.status}${d.fm.superseded_by ? ' by ' + d.fm.superseded_by : ''} | ${d.fm.decided || '—'} | ${cell(d.fm.decided_by || '—')} |`)].join('\n') : 'None recorded.',
    '',
    '## Open risks',
    openRisks.length ? ['| ID | Risk | Likelihood | Impact | Owner |', '|---|---|---|---|---|', ...openRisks.map((r) => `| ${r.ID} | ${cell(r.Risk)} | ${cell(r.Likelihood)} | ${cell(r.Impact)} | ${cell(r.Owner)} |`)].join('\n') : 'None open.',
    '',
    `## Bottlenecks (from ${latestDone ? latestDone.fm.id : '—'})`,
    sec(latestDone, 'Bottlenecks'),
    '',
    `## Proposals for improvement (from ${latestDone ? latestDone.fm.id : '—'})`,
    sec(latestDone, 'Proposals for improvement'),
    '',
    '## Iterations',
    its.length ? its.map((d) => `- ${d.fm.id} · ${d.fm.title} · ${d.fm.status} · ${d.fm.started}${d.fm.finished ? ' → ' + d.fm.finished : ''}`).join('\n') : 'None.',
    '',
    '## Next steps',
    '<!-- fill: the next 1–5 steps, each tied to an iteration, decision, risk or challenge id above. -->',
    '',
  ].join('\n');
  const file = path.join(dir, `state-report-${day(ts)}-${hhmm(ts)}.md`);
  fs.writeFileSync(file, out);
  return file;
}

// ---------- status & metrics ----------
export function status(dir) {
  const its = listKind(dir, 'iteration');
  const reports = fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => /^state-report-.*\.md$/.test(f)).sort() : [];
  const lines = [];
  lines.push(`latest report: ${reports.at(-1) || 'none'}`);
  const ip = its.filter((d) => d.fm.status === 'in-progress');
  lines.push(`in progress: ${ip.length ? ip.map((d) => `${d.fm.id} ${d.fm.title}`).join('; ') : 'none'}`);
  const awaiting = listKind(dir, 'decision').filter((d) => d.fm.status === 'proposed');
  lines.push(`awaiting a human decision: ${awaiting.length ? awaiting.map((d) => `${d.fm.id} ${d.fm.title}`).join('; ') : 'none'}`);
  const unanswered = listKind(dir, 'challenge').flatMap((d) => parsePoints(d.sections['Points']).filter((p) => !p.fields.Outcome).map((p) => p.id));
  lines.push(`unanswered challenge points: ${unanswered.length ? unanswered.join(', ') : 'none'}`);
  const risksFile = path.join(dir, 'risks.md');
  const open = fs.existsSync(risksFile) ? parseRisks(fs.readFileSync(risksFile, 'utf8')).filter((r) => r.Status === 'open') : [];
  lines.push(`open risks: ${open.length ? open.map((r) => r.ID).join(', ') : 'none'}`);
  return lines.join('\n');
}

export function metrics(dir) {
  const its = listKind(dir, 'iteration');
  const decs = listKind(dir, 'decision');
  const chs = listKind(dir, 'challenge');
  const risks = fs.existsSync(path.join(dir, 'risks.md')) ? parseRisks(fs.readFileSync(path.join(dir, 'risks.md'), 'utf8')) : [];
  const count = (arr, f) => arr.reduce((m, x) => ((m[f(x)] = (m[f(x)] || 0) + 1), m), {});
  const hours = (a, b) => (Date.parse(b) - Date.parse(a)) / 36e5;
  const decided = decs.filter((d) => d.fm.decided && d.fm.proposed).map((d) => hours(d.fm.proposed, d.fm.decided));
  const points = chs.flatMap((d) => parsePoints(d.sections['Points']));
  const log = fs.existsSync(path.join(dir, 'check-log.jsonl')) ? fs.readFileSync(path.join(dir, 'check-log.jsonl'), 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l)) : [];
  const hookRuns = log.filter((l) => l.source === 'hook');
  const median = (a) => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y); const m = Math.floor(s.length / 2); return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
  return {
    iterations: count(its, (d) => d.fm.status),
    decisions: count(decs, (d) => d.fm.status),
    median_hours_proposed_to_decided: median(decided),
    challenge_points: points.length,
    challenge_outcomes: count(points.filter((p) => p.fields.Outcome), (p) => p.fields.Outcome),
    risks: count(risks, (r) => r.Status),
    check_runs: log.length,
    check_runs_failed: log.filter((l) => !l.pass).length,
    problems_caught: log.reduce((n, l) => n + l.problems.length, 0),
    hook_blocks: hookRuns.filter((l) => !l.pass).length,
    steps_recorded_live: its.flatMap((d) => stripComments(d.sections['Steps']).split('\n')).filter((l) => /^- \d{4}-/.test(l)).length,
    steps_reconstructed: its.flatMap((d) => stripComments(d.sections['Steps']).split('\n')).filter((l) => l.startsWith('- reconstructed · ')).length,
  };
}

// ---------- CLI ----------
function parseArgs(argv) {
  const pos = [], opt = {};
  for (let i = 0; i < argv.length; i++) {
    if (argv[i].startsWith('--')) { const k = argv[i].slice(2); opt[k] = argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[++i] : true; }
    else pos.push(argv[i]);
  }
  return { pos, opt };
}

const USAGE = `usage: node tracking.mjs <command> [--dir documentation]
  now                                   ISO timestamp with offset
  init                                  create the documentation folder
  status                                where the record stands (read first in a new session)
  new iteration|decision|challenge "Title"   new file from the template; prints its path
  step I00N "what was done · result"     append a step line with the real time
  finish I00N                           mark an iteration done, with the finished timestamp
  decide D00N accepted|rejected --by "Name" --quote "their words"
  supersede D00N D00M                   D00N is replaced by D00M
  answer C00N-K change|keep|defer --by "Name" --quote "their words"
  risk add "text" --owner X [--likelihood L] [--impact I] [--note N]
  risk set R00N open|mitigated|accepted|closed [--note N]
  report                                write state-report-<date>-<hhmm>.md
  check                                 exit 0 pass, 1 fail (problems listed), 2 cannot evaluate
  metrics                               counts for measuring the record (JSON)`;

const isMain = () => { try { return fs.realpathSync(fileURLToPath(import.meta.url)) === fs.realpathSync(process.argv[1]); } catch { return false; } };
if (process.argv[1] && isMain()) {
  const { pos, opt } = parseArgs(process.argv.slice(2));
  const dir = path.resolve(opt.dir && opt.dir !== true ? opt.dir : 'documentation');
  const [cmd, a, b, c] = pos;
  try {
    switch (cmd) {
      case 'now': console.log(now()); break;
      case 'init': { const made = init(dir); console.log(made.length ? made.map((f) => 'created ' + f).join('\n') : `${dir} already initialised`); break; }
      case 'status': console.log(status(dir)); break;
      case 'new': console.log(create(dir, a, b)); break;
      case 'step': console.log(step(dir, a, b)); break;
      case 'finish': console.log(finishIteration(dir, a)); break;
      case 'decide': console.log(decide(dir, a, b, opt.by, opt.quote)); break;
      case 'supersede': console.log(supersede(dir, a, b)); break;
      case 'answer': console.log(answer(dir, a, b, opt.by, opt.quote)); break;
      case 'risk':
        if (a === 'add') console.log(riskAdd(dir, b, opt));
        else if (a === 'set') console.log(riskSet(dir, b, c, opt.note));
        else throw new Error('risk add|set');
        break;
      case 'report': console.log(report(dir)); break;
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
