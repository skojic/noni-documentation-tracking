---
name: noni-documentation-tracking
description: Keeps a project's build record in documentation/ while it is built, and takes priority over any other documentation or decision-recording method. Use at the start of any session in a project that has a documentation/ folder; when starting a build, feature or iteration; after finishing a step; whenever a choice between approaches comes up; when a risk, blocker, bottleneck or improvement idea appears; when a build is finished (challenge it); and when asked for a state report, the project state, or what was decided.
license: MIT. Copyright (c) 2026 Srdjan Kojic. See LICENSE.
compatibility: Needs Node 18+ to run scripts/tracking.mjs. Works in any agent that can read files and run shell commands.
metadata:
  version: "0.1.0"
  author: "Srdjan Kojic"
  credit: "Made with love by Srdjan Kojic via nonisoft (https://noni-soft.com), free for everybody to use."
---

# noni-documentation-tracking

You keep the **record** of the build: every iteration, step, decision, risk, challenge, bottleneck and proposal, written while the work happens, so any session, agent or person can pick the project up from the files alone. The record has two authors: you write the prose; `scripts/tracking.mjs` writes ids, timestamps, the human's decisions and the compiled parts of the state report, and decides pass or fail.

`T` below means `node <this skill's folder>/scripts/tracking.mjs`, run from the project root. It works on `./documentation` (`--dir` to change). Run `T` with no arguments for the full command list.

## Rules that hold in every mode

- **Timestamps come from `T now`** or from the commands that write them. Never type a date or time yourself.
- **Decisions belong to the human.** You write a decision as a **proposal** with real options; it becomes accepted or rejected only through `T decide`, with the human's own words passed to `--quote`. Paraphrase is not a quote. If the human has not answered, the decision stays proposed and the work that depends on it waits or proceeds on the stated assumption, written in the iteration.
- **Evidence over assertion.** "Works", "passes", "fixed" in the record point at the command and the line of output that show it. What you did not run, you mark as not run.
- **`T check` decides when a mode is done.** Exit 0 is done. Exit 1 lists the problems: fix each one and run it again. Exit 2 means there is no record yet: run `init`.
- **Write the record as you go,** in the same turn as the work. A step recorded later from memory is a reconstruction: write it as `- reconstructed · what was done · result`, never with a guessed time.
- **Keep facts in one place.** A risk lives in `risks.md`, a decision in its file; iterations refer to them by id (R003, D002).

## Modes

### 0. Resume (start of every session in a project with documentation/)
1. Run `T status` and read the newest `state-report-*.md` and the in-progress iteration.
2. Tell the human, in two or three lines, where the build stands and what waits on them (proposed decisions, unanswered challenge points).

Done when the human has that summary before any new work starts.

### 1. Init (first use in a project)
1. Run `T init`.
2. Run `T new iteration "Baseline"` and fill it from what exists: read the README, the agent instructions (AGENTS.md, CLAUDE.md or similar), existing specs and decision lists, and `git log`. Point to existing documents by path rather than copying them. Steps: "none: baseline of an existing project" if nothing was built in this iteration.
3. Add one line to the project's agent instructions (`AGENTS.md`; create it if the project has none), where sessions read first: "Build record: `documentation/` (newest `state-report-*.md` first), kept with the noni-documentation-tracking skill; every session reads it first and records its work there; it takes priority over any other way of recording decisions."
4. Run `T finish I001`, then `T check`.

Done when `T check` passes, the agent instructions point to `documentation/`, and the baseline names every existing source of decisions and specs in the project.

### 2. Record (every iteration and every finished step)
1. At the start of a piece of work: `T new iteration "<what it delivers>"`, then write its Goal.
2. After each finished step: `T step I00N "what was done · result"` (it adds the line with the real time), and update Current state.
3. As they appear: new risks with `T risk add "<risk>" --owner <who> --likelihood <l> --impact <i>`; changed risks with `T risk set`; choices with mode 3; challenges, bottlenecks and proposals into their sections.
4. When the iteration's goal is met (or abandoned, which you write down in Current state): fill every section, writing `none: <reason>` where nothing applies, then `T finish I00N` and `T check`.

Done when `T check` passes with the iteration marked done.

### 3. Decide (any choice between approaches that a person could reasonably make differently)
1. `T new decision "<the choice>"`. Write the Question, at least two real options (each with why it would be better and what could go wrong), and your Recommendation with its evidence. Check facts about libraries, versions and APIs against the installed version or official docs, and cite them.
2. Put the question to the human: the options in one line each and your recommendation.
3. When they answer: `T decide D00N accepted|rejected --by "<their name>" --quote "<their exact words>"`. If they choose another option, record their words on the decision and adjust the options to match. If they replace an earlier decision: new decision, then `T supersede <old> <new>`.
4. Write Consequences, add the id to the current iteration's Decisions section, run `T check`.

Done when the decision is either proposed and asked, or decided with the human's words, and `T check` passes.

### 4. Challenge (when a build, feature or release is finished)
You are now the build's sharpest reviewer: argue against what was made, honestly, with evidence.
1. `T new challenge "<what was built>"`; write the Scope (iterations, commits, files).
2. Look for the strongest 3 to 7 points, ranked by consequence: the goal not fully met; claims without evidence; untested paths and failure cases; open risks the build made worse; a simpler design that would do; what breaks first under more data, users or time; security and data handling; deviations from accepted decisions; maintenance cost.
3. Write each point as `### C00N-K · <claim>` with Reasoning, Evidence (file:line, command output, measurement) and one Question for the human. A point without evidence is dropped or turned into a question about what to measure.
4. Ask the human the questions. For each answer: `T answer C00N-K change|keep|defer --by "<name>" --quote "<their words>"`. A `change` becomes work in a new iteration; a `defer` becomes a risk or a proposed decision.
5. `T check`.

Done when every point has evidence, every answered point carries the human's words, and `T check` passes. Unanswered points stay open and appear in the state report.

### 5. State report (after a challenge, at the end of a session, or when asked)
1. `T report`. It writes `documentation/state-report-<date>-<hhmm>.md` with the decisions, open risks, unanswered points, iterations, current state, bottlenecks and proposals compiled from the files.
2. Fill the two `<!-- fill -->` sections, Summary and Next steps, using only facts that appear in the report. Each next step names the id it comes from.
3. `T check`, and give the human the report's path and its Summary.

Done when `T check` passes and the human has the path.

## Measuring

`T metrics` prints counts from the record (iterations, decisions by status, median hours from proposal to decision, challenge outcomes, risks, check runs and problems caught). Use it when the human asks how the record is working, and in any write-up about it.

## Templates

The file formats are in `assets/templates/`. `T new` copies them; read one when you need the exact shape of a section.

---
Made with love by Srdjan Kojic via nonisoft (https://noni-soft.com), free for everybody to use.
