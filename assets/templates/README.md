{{marker}}
# Documentation

The build record of this project, kept with the noni-documentation-tracking skill since {{created}}.

- `state-report-<date>-<hhmm>.md`: dated snapshots. The newest is the place to start.
- `iterations/`: one file per iteration: goal, steps, state, decisions, risks, challenges, bottlenecks, proposals, evidence.
- `decisions/`: one file per decision, with the options, the recommendation and the human's own words.
- `challenges/`: the end-of-build challenge: claims, reasoning, evidence, questions and answers.
- `risks.md`: the risk register.
- `proposals.md`: proposals for improvement with ids (P00N) and a status, so none drops out of view.
- `code-map.md` (optional): one row per module: path, purpose, the decisions that shaped it, its tests, the last iteration that touched it.
- `check-log.jsonl`: every run of the check, pass or fail, for measuring the record. Local only (in `.gitignore`), because every check run changes it.

Check the record: `node <skill>/scripts/tracking.mjs check`.
