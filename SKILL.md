---
name: noni-documentation-tracking
description: Keeps a project's build record in documentation/ while it is built, links it to the code, and takes priority over any other documentation or decision-recording method. Use at the start of any session in a project whose documentation/README.md is a noni-documentation-tracking record; when asked to start a build record; when starting a build, feature or iteration; after finishing a step; whenever a choice between approaches comes up; when a risk, blocker, bottleneck or improvement idea appears; when a build is finished (challenge it); and when asked for a state report, the project state, what was decided, or why some code is the way it is.
license: MIT. Copyright (c) 2026 Srdjan Kojic. See LICENSE.
compatibility: Needs Node 18+ to run scripts/tracking.mjs. Works in any agent that can read files and run shell commands. Works with or without git.
metadata:
  version: "0.4.0"
  author: "Srdjan Kojic"
  credit: "Made with love by Srdjan Kojic via nonisoft (https://noni-soft.com), free for everybody to use."
---

# noni-documentation-tracking

You keep the **record** of the build: every iteration, step, decision, risk, challenge, bottleneck and proposal, written while the work happens and linked to the code it changed, so any session, agent or person can pick the project up from the files alone. The record has two authors: you write the prose; `scripts/tracking.mjs` writes ids, timestamps, the human's decisions and the compiled parts of the state report, and decides pass or fail.

`T` below means `node <this skill's folder>/scripts/tracking.mjs`, run from the project root. It works on `./documentation` (`--dir` to change). Run `T` with no arguments for the full command list.

**Which folders are records.** Only a `documentation/` whose `README.md` carries the marker written by `T init` or `T upgrade` (or the v0.1 README that names this skill). Any other `documentation/` folder belongs to the project: leave it alone, and do not start a record there unless the human asks.

## Rules that hold in every mode

- **Timestamps come from `T now`** or from the commands that write them. Never type a date or time yourself.
- **Decisions belong to the human.** You write a decision as a **proposal** with real options; it becomes accepted or rejected only through `T decide`, with the human's own words passed to `--quote`. Paraphrase is not a quote. If the human has not answered, the decision stays proposed and the work that depends on it waits or proceeds on the stated assumption, written in the iteration.
- **Say when a decision is recorded after the fact.** If the human decided (or acted) before the decision was written down, record it with `T decide ... --after` and quote the words that show it. Never stage a proposal and its answer in the same minute as if it had been asked live.
- **Evidence over assertion.** "Works", "passes", "fixed" in the record point at the command and the line of output that show it. What you did not run, you mark as not run. Write project paths in backticks (`src/pay.ts:40`); `check` verifies they exist.
- **`T check` decides when a mode is done.** Exit 0 is done. Exit 1 lists the problems: fix each one and run it again. Exit 2 means there is no record here (or the folder is not one): run `init`, or `upgrade` for a v0.1 record.
- **Write the record as you go,** in the same turn as the work: one `T step` per finished step, not a batch at the end. A step recorded later from memory is a reconstruction: write it as `- reconstructed · what was done · result`, never with a guessed time. The state report shows the share of reconstructed steps.
- **Keep facts in one place.** A risk lives in `risks.md`, a proposal in `proposals.md`, a decision in its file; iterations refer to them by id (R003, P002, D002). Cite another project's record as `project:D003`.

## Linking the record to the code

The record does not describe code (the code does that); it says **why** code is the way it is and **where** a decision landed.
- **Affects.** An accepted decision lists the paths it changes under `## Affects` (`- path`; a deleted path is marked `(removed)`; or `none: <reason>`). `check` fails on a path that does not exist.
- **Markers.** At the non-obvious spot in the code, write a comment `decision: D00N` (any language's comment syntax). `check` scans the project (skipping hidden, dependency and build folders) and fails on a marker naming a decision that does not exist. Text inside string literals counts too; build such strings in pieces.
- **Code map.** `documentation/code-map.md` (optional, drafted by `T new codemap`; `check` refuses rows inside build or dependency folders such as `dist/`): one row per module or top-level folder with its purpose in one line, the decisions that shaped it, where it is tested, and the last iteration that changed it. Keep it short; update the row when an iteration changes the module. `check` fails on missing paths, empty purposes and unknown ids. Without git, the Stop hook uses its paths to spot unrecorded changes.

## Modes

### 0. Resume (start of every session in a project with a record)
1. Run `T status` and read the newest `state-report-*.md`, the in-progress iteration, and the existing documents the baseline names (handover notes, changelog, specs).
   An in-progress iteration you did not open in this session may be another session's or agent's work happening right now. Do not write steps into it or finish it. Ask the human whether it is abandoned; if it is live, open your own with `--parallel` (mode 2).
2. If `status` says `schema: 1`, tell the human the record can be upgraded (mode 6) and do it when they agree.
3. If `status` says the newest report is older than the latest record change, say so; write a new report at the end of the session.
4. Tell the human, in two or three lines, where the build stands and what waits on them (proposed decisions, unanswered challenge points, open proposals).

Done when the human has that summary before any new work starts.

### 1. Init (first use in a project)
1. Run `T init`.
2. Run `T new iteration "Baseline"` and fill it from what exists: read the README, the agent instructions (AGENTS.md, CLAUDE.md or similar), existing specs and decision lists, and `git log` if there is one. Point to existing documents by path rather than copying them. Steps: "none: baseline of an existing project" if nothing was built in this iteration.
3. Run `T new codemap` and fill Purpose for each row. The draft has one row per source module, one per folder that holds at most one module or none (assets, test subfolders), and never lists build or dependency folders; `--top` drafts one row per top-level entry instead. Drop rows that do not matter, merge modules that belong together, and add the non-code files that matter (config, operator instructions).
4. For each existing document that records state or decisions (handover notes, changelog, decision lists), propose one decision (mode 3) on its role from now on: kept with a stated role that does not overlap the record (for example "CHANGELOG: what shipped in each version"), frozen as history, or reduced to a pointer to `documentation/`.
5. Add one line to the project's agent instructions (`AGENTS.md`; create it if the project has none), where sessions read first: "Build record: `documentation/` (newest `state-report-*.md` first), kept with the noni-documentation-tracking skill; every session reads it first and records its work there; it takes priority over any other way of recording decisions."
6. Run `T finish I001`, then `T check`.

Done when `T check` passes, the agent instructions point to `documentation/`, the baseline names every existing source of decisions and specs, and each of those has a proposed or decided role.

### 2. Record (every iteration and every finished step)
1. At the start of a piece of work: `T new iteration "<what it delivers>"`, then write its Goal. `T new` refuses while another iteration is in progress: finish that one first (or abandon it, written in its Current state). If it is another session's live work, `T new iteration "<title>" --parallel`: the new iteration records `parallel_with: <their id>`, `check` accepts both, and each session writes only into its own iteration. While another session works in the same record, re-read a shared file (risks, proposals, code map, handover notes) right before editing it.
2. After each finished step: `T step I00N "what was done · result"` (it adds the line with the real time), and update Current state.
3. As they appear: new risks with `T risk add "<risk>" --owner <who> --likelihood <l> --impact <i>`; changed risks with `T risk set`; proposals that should outlive the iteration with `T proposal add "<proposal>" --from I00N` (close them with `T proposal set`); choices with mode 3; challenges and bottlenecks into their sections.
4. When the iteration changed a module, update its row in `code-map.md` (if the project has one).
5. When the iteration's goal is met (or abandoned, which you write down in Current state): fill every section, writing `none: <reason>` where nothing applies, then `T finish I00N` and `T check`.

Done when `T check` passes with the iteration marked done.

### 3. Decide (any choice between approaches that a person could reasonably make differently)
1. `T new decision "<the choice>"`. Write the Question, at least two real options (each with why it would be better and what could go wrong), and your Recommendation with its evidence. Check facts about libraries, versions and APIs against the installed version or official docs, and cite them.
2. Put the question to the human: the options in one line each and your recommendation.
3. When they answer: `T decide D00N accepted|rejected --by "<their name>" --quote "<their exact words>"` (add `--after` if the decision was made before it was written down). If they choose another option, record their words on the decision and adjust the options to match. If they replace an earlier decision: new decision, then `T supersede <old> <new>`.
4. Write Affects (the paths it changes, or `none: <reason>`) and Consequences, add `decision: D00N` markers where the code would otherwise puzzle a reader, add the id to the current iteration's Decisions section, run `T check`.

Done when the decision is either proposed and asked, or decided with the human's words and its Affects, and `T check` passes.

### 4. Challenge (when a build, feature or release is finished)
You are now the build's sharpest reviewer: argue against what was made, honestly, with evidence.
1. `T new challenge "<what was built>"`; write the Scope (iterations, commits, files).
2. Look for the strongest 3 to 7 points, ranked by consequence: the goal not fully met; claims without evidence; untested paths and failure cases; open risks the build made worse; a simpler design that would do; what breaks first under more data, users or time; security and data handling; deviations from accepted decisions; maintenance cost.
3. Write each point as `### C00N-K · <claim>` with Reasoning, Evidence (file:line, command output, measurement), Recommendation (the outcome you propose: change, keep or defer, and what it would mean) and one Question for the human. A point without evidence is dropped or turned into a question about what to measure.
4. Ask the human the questions, each with your recommendation. Ask for an answer per point; if they accept all recommendations at once, the Recommendation lines are what makes that answer traceable. For each answer: `T answer C00N-K change|keep|defer --by "<name>" --quote "<their words>"`. A `change` becomes work in a new iteration; a `defer` becomes a risk, a proposal or a proposed decision.
5. `T check`.

Done when every point has evidence and a recommendation, every answered point carries the human's words, and `T check` passes. Unanswered points stay open and appear in the state report.

### 5. State report (after a challenge, at the end of a session, or when asked)
1. `T report --from <your iteration>`. It writes `documentation/state-report-<date>-<hhmm>.md` with the decisions, open risks, open proposals, unanswered points, iterations and record health compiled from the files; Current state, Bottlenecks and Proposals come from the `--from` iteration (without `--from`: the latest finished one). Other open iterations and those that ran alongside yours are listed in their own sections, so another session's work is never reported as yours.
2. Fill the two `<!-- fill -->` sections, Summary and Next steps, using only facts that appear in the report. Describe iterations in "Other iterations in progress" and "Ran alongside" as what they are (for example another session's work), not as yours. Each next step names the id it comes from.
3. `T check`, and give the human the report's path and its Summary.

Done when `T check` passes and the human has the path.

### 6. Upgrade (a record made by an older version of this skill)
1. `T upgrade`. It adds the schema marker; items created before the upgrade keep the rules they were written under, so history is not rewritten and nothing is back-filled.
2. `T check`. If it fails, the failures are in items created after the upgrade; fix them.
3. If the project has no code map, offer `T new codemap`; if existing documents have no decided role, offer the decisions from Init step 4.
4. Record the upgrade as a step in the current iteration (or a short iteration of its own).

Done when `status` shows the current schema and `T check` passes.

## Measuring

`T metrics` prints counts from the record: iterations, decisions by status, median hours from proposal to decision, decisions recorded after the fact and decisions decided under a minute after proposal, challenge outcomes, risks, proposals, check and hook runs, problems caught, and live vs reconstructed steps (with the reconstructed share and steps sharing a timestamp). Use it when the human asks how the record is working, and in any write-up about it.

## Templates

The file formats are in `assets/templates/`. `T new` copies them; read one when you need the exact shape of a section.

---
Made with love by Srdjan Kojic via nonisoft (https://noni-soft.com), free for everybody to use.
