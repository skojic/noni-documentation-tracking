<!-- noni-documentation-tracking schema: 2 since: 2026-12-08T03:08:11+01:00 -->
# Documentation

The build record of this project, kept with the noni-documentation-tracking skill since 2026-12-07T19:35:57+01:00.

- `state-report-<date>-<hhmm>.md`: dated snapshots. The newest is the place to start.
- `iterations/`: one file per iteration: goal, steps, state, decisions, risks, challenges, bottlenecks, proposals, evidence.
- `decisions/`: one file per decision, with the options, the recommendation and the human's own words.
- `challenges/`: the end-of-build challenge: claims, reasoning, evidence, questions and answers.
- `risks.md`: the risk register.
- `check-log.jsonl`: every run of the check, pass or fail (used for measuring the record).

Check the record: `node <skill>/scripts/tracking.mjs check`.
