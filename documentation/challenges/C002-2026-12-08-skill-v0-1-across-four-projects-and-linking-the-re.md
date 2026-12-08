---
id: C002
title: Skill v0.1 across four projects, and linking the record to code
status: answered
opened: 2026-12-08T02:56:16+01:00
---
# C002 · Challenge: Skill v0.1 across four projects, and linking the record to code

## Scope
Skill v0.1 at commit 6f64b4c (`SKILL.md`, `scripts/tracking.mjs`, `adapters/claude-code/stop-hook.mjs`, `assets/templates/`), as used in every project that has a skill record: kvit, agrapp-python, nonisoft_v3 and this repository. The owner asked for the changes to hold for all projects, past and future, not for one. Also covers the owner's question whether the record should document code.

Measured on 2026-12-08 with `T metrics` and `T check` in each project, and by counting `"source":"hook"` lines in each `check-log.jsonl`:

| Project | git | Steps live / reconstructed | Hook runs | Hook blocks | check |
|---|---|---|---|---|---|
| kvit | yes | 1 / 5 | 1 | 0 | PASS |
| agrapp-python | no | 6 / 9 | 4 | 0 | PASS |
| noni-documentation-tracking | yes | 8 / 13 | 0 | 0 | PASS |
| nonisoft_v3 | yes | 10 / 3 | 12 | 0 | PASS |

The skill has one copy: `~/.claude/skills/noni-documentation-tracking` → `~/.agents/skills/noni-documentation-tracking` → this repository (`readlink -f`), and the Stop hook is registered globally (`~/.claude/settings.json:38`). Any change here applies to every project at once. Baseline: `node --test tests/tracking.test.mjs` → "ℹ pass 20", "ℹ fail 0" (Node v24.19.0).

## Points
<!-- One block per point, numbered C002-1, C002-2, ... Answers are written by:
tracking.mjs answer C002-1 change|keep|defer --by "Name" --quote "their words"

### C002-N · the claim, in one line (N = 1, 2, 3 ...)
- Reasoning: why this may be wrong, weak or worth changing
- Evidence: file:line, command output, measurement or source
- Question: the one question the human must answer
-->

### C002-1 · The global Stop hook blocks any project with an unrelated documentation/ folder
- Reasoning: the hook acts on any folder named `documentation/` (`adapters/claude-code/stop-hook.mjs:21`); `check()` then reports the skill's own files as missing (`scripts/tracking.mjs:256`, `:274`) and the hook blocks. Many repositories use `documentation/` for user docs. The hook is registered for every project on this machine, and SKILL.md's description claims priority in "any session in a project that has a documentation/ folder", so the agent side has the same over-reach.
- Evidence: scratch repo with only `documentation/index.md`, then `echo '{"cwd":"<repo>"}' | node adapters/claude-code/stop-hook.mjs` → `{"decision":"block","reason":"... the record fails its check:\n- README.md: missing\n- risks.md: missing ..."}`. No such folder exists under ~/projects today (searched four levels deep), so the bug has not bitten yet.
- Recommendation: a marker that only `init` writes (a `schema:` line in `documentation/README.md`); the hook, `check` and the description act only where it is present.
- Question: guard the hook, the check and the description with a marker written by `init`, so the skill acts only on records it created?
- Answer: (Srdjan Kojic)
> go with all your reccomendations
- Answered: 2026-12-08T02:59:25+01:00
- Outcome: change

### C002-2 · Nothing enforces "write the record as you go"; 55% of steps are reconstructed and the hook never blocked
- Reasoning: 30 of 55 steps across the four projects are `reconstructed`; the Stop hook ran 17 times and blocked 0 times. Both gates are satisfied by writing the whole record at the end: `check` accepts reconstructed lines (`scripts/tracking.mjs:307`), and the freshness test only compares file mtimes with the newest documentation file (`stop-hook.mjs:27-37`). Without git the freshness test is skipped silently (`stop-hook.mjs:39`), so in agrapp-python (no git, by its decision 9) only the structural check runs. Batched timestamps show the same thing: agrapp-python's iteration 4 ran 02:47:40 → 02:49:47 and three of its steps share 02:48:07. The deferred cost measurement (R003) will be wrong for the same reason: the timestamps measure when the record was written, not when the work was done.
- Evidence: the table in Scope; `grep -c '"source":"hook"'` per check-log (1, 4, 0, 12), `hook_blocks: 0` in every `T metrics`; agrapp-python's iteration 4 file, Steps.
- Recommendation: (a) the hook blocks when the in-progress iteration has more changed files than recorded steps since its last step, or when there is work but no in-progress iteration; (b) without git, compare mtimes of the paths in `code-map.md` (C002-4) instead of skipping, and say so in the hook's reason; (c) `metrics` reports the share of reconstructed steps and of steps sharing one timestamp, and the state report shows it. Staged, as put to the owner: (b) and (c) now; (a) only if the reconstructed share stays high after (c) is in place.
- Question: make the hook stricter in these three ways, accepting more blocks per session, or keep it light and only report the reconstructed share in `metrics` and the state report?
- Answer: (Srdjan Kojic)
> go with all your reccomendations
- Answered: 2026-12-08T02:59:25+01:00
- Outcome: change

### C002-3 · Decisions recorded after the fact look as if the human decided them live
- Reasoning: the rule "decisions belong to the human" assumes propose → ask → answer. In practice decisions are often made in conversation (or by acting) and written down afterwards, and the record cannot say so. Unlike steps, decisions have no honest after-the-fact form, so the agent writes a proposal and decides it in the same minute, with a quote that may not be a decision at all.
- Evidence: agrapp-python's decisions 1 to 7 all carry `decided: 2026-12-08T02:37:53+01:00` (state-report-2026-12-08-0249.md, Decisions table); `T metrics` there: `median_hours_proposed_to_decided: 0.0164` (about 59 s). agrapp-python's decision 7 quotes "I started version 18 in production all emails were fine and images were visible.", a report of an action, while the recommendation had said it was not production-ready by the project's own definitions.
- Recommendation: a `recorded-after` flag (`T decide ... --after`) that marks the decision as written down after it was made, with the words that show it; `metrics` counts decisions decided less than 60 s after proposal and the state report lists them.
- Question: add a `recorded-after` form for decisions and flag sub-minute decisions in metrics, or keep one decision path and require the agent to ask before acting?
- Answer: (Srdjan Kojic)
> go with all your reccomendations
- Answered: 2026-12-08T02:59:25+01:00
- Outcome: change

### C002-4 · The record is not linked to the code, so "why is this code like this?" cannot be answered from either side
- Reasoning: the owner asked whether the skill should document code. Describing code in prose duplicates the source and goes stale. What is missing is the link: decisions, steps and files meet only in free-text Evidence lines, and `check` validates ids only (`scripts/tracking.mjs:288-290`), never paths, so a renamed or deleted file leaves a decision pointing at nothing without a warning.
- Evidence: `scripts/tracking.mjs:288-290` (refCheck matches `\b[DRCI]\d{3}\b` only); writing this challenge, `check` failed on three ids of agrapp-python's record (each reported as "refers to <id>, which does not exist"), so other projects' ids had to be spelled out in words; `assets/templates/decision.md` has no field for the code a decision affects; no project's record has a module map (four `documentation/` trees listed).
- Recommendation, language-neutral and working without git: (a) `## Affects` on decisions, a list of paths; (b) optional `documentation/code-map.md`, one row per module (path, purpose in one line, decisions, tests, last iteration), drafted at the Init baseline; (c) `decision: D00N` comment markers in source at the non-obvious spot, found by a plain-text scan; (d) `check` fails on a path in Affects, code-map or backticked Evidence that does not exist, and on a marker naming an unknown decision; (e) a way to cite another project's ids (e.g. `kvit:D003`) that the id check skips, since today any `D00N` must exist locally. No API or reference docs.
- Question: adopt the link (a–d) and leave describing code to the code, or also keep prose module documentation in the record?
- Answer: (Srdjan Kojic)
> go with all your reccomendations
- Answered: 2026-12-08T02:59:25+01:00
- Outcome: change

### C002-5 · The human's words are weakly tied to each answer, and a quote can crash the command
- Reasoning: (1) one blanket answer is copied under every point, and the agent then picks each outcome; the record keeps no "recommended" line, so a reader cannot check what "accept all recommended" meant per point. (2) `parseArgs` treats a value starting with `--` as a flag (`scripts/tracking.mjs:462`), so a quote such as "--no, keep B" becomes `true` and `decide` crashes before writing.
- Evidence: C001-1..4 all quote "accept all recommended decisions for all the questions" with outcomes keep, keep, defer, change; the challenge template has no Recommendation line (`assets/templates/challenge.md:16-19`). Scratch record: `T decide D001 accepted --by "Owner" --quote "--no, keep B"` → `error: s.split is not a function`, exit 2.
- Recommendation: add `- Recommendation:` (with the proposed outcome) to the point template and require it in `check` for answered points under the new schema; accept `--quote=<text>` and refuse a missing value with a clear error.
- Question: require a per-point recommendation so a blanket answer maps to visible outcomes, and fix the quote parsing?
- Answer: (Srdjan Kojic)
> go with all your reccomendations
- Answered: 2026-12-08T02:59:26+01:00
- Outcome: change

### C002-6 · Things fall out of view: open iterations, proposals and stale reports
- Reasoning: `create` lets a new iteration start while another is in progress, and nothing reminds anyone of the old one; proposals and bottlenecks have no ids and the report copies them only from the latest done iteration (`scripts/tracking.mjs:394-398`), so an unacted proposal disappears from the next report; reports pile up with no sign that the newest is stale.
- Evidence: this repository: I002 in progress since 2026-12-07T19:41:00+01:00 with every non-Steps section unfilled, while I003 was started and finished (finished 2026-12-07T23:22:05+01:00); `T status` → "in progress: I002 ..."; newest report is still state-report-2026-12-07-1936.md. agrapp-python wrote three reports in 11 minutes (0238, 0243, 0249).
- Recommendation: `new iteration` refuses while one is in progress (unless `--parallel`); proposals get ids (P00N) with a status like risks, and the report lists all open ones; `status` warns when the newest report is older than the newest record change. Finish I002 now from its recorded steps, marked as reconstructed.
- Question: adopt these three, and should I002 here be finished now from its recorded steps?
- Answer: (Srdjan Kojic)
> go with all your reccomendations
- Answered: 2026-12-08T02:59:26+01:00
- Outcome: change

### C002-7 · Tightening the check would break every existing record; there is no upgrade path and no rule for older docs
- Reasoning: one copy serves all projects (Scope), so any new rule from C002-1..6 fails four passing records the moment it lands. There is no schema version to tell an old record from a new one. Init also points at existing docs but never settles their role, so projects keep two or three overlapping sources (agrapp-python: HANDOVER.md 209 lines and CHANGELOG.md 514 lines next to the record; its iteration 4 Current state repeats HANDOVER facts), against the skill's own "keep facts in one place".
- Evidence: `scripts/tracking.mjs` has no version field; `assets/templates/README.md` none either; `wc -l` in agrapp-python; SKILL.md:37 (Init step 2 only says "point to existing documents").
- Recommendation: `schema: 2` written by `init`; new rules apply to items created under schema 2; `T upgrade` adds the marker and new optional sections without inventing history (no back-filled Affects or recommendations); Init ends with one proposed decision on the role of each existing doc (kept with a stated role, frozen, or reduced to a pointer). Roll out project by project with `T check` after each.
- Question: version the schema and upgrade the four records one at a time, or apply the new rules to all records at once and fix what fails?
- Answer: (Srdjan Kojic)
> go with all your reccomendations
- Answered: 2026-12-08T02:59:26+01:00
- Outcome: change
