# Phase 3 — The OpenSpec Change (reference)

Large work is planned as a **single OpenSpec change**, not a side document. Create it
with the openspec CLI (`openspec new change "<name>"`, or the `openspec-propose` skill),
then build the artifacts the CLI reports as required (`openspec status --change "<name>" --json`).
Ask the CLI for per-artifact instructions (`openspec instructions <artifact> --change "<name>" --json`)
and follow them; paths come from the CLI, never assumed.

## The four artifacts

| Artifact | Carries | Built from |
|---|---|---|
| **proposal.md** | what and why: the problem, the proposed change, the impact | intake summary, research recommendation |
| **specs/** | delta specifications per capability: requirements + scenarios, marked ADDED / MODIFIED / REMOVED | confirmed intake requirements, spec-level decisions |
| **design.md** | how: approach, key decisions with alternatives, risks, threat model | research, adversarial analysis |
| **tasks.md** | implementation steps, grouped into milestones with exit criteria | design |

The parent orchestrator (or its writer subagents) implements against `tasks.md`; the
delta specs are synced into the main specs and the change archived at Phase 7
(`/opsx-sync` → `/opsx-archive`).

## What belongs where

- **Requirements live in specs/, not prose.** Every must/should the user confirmed is a
  requirement with a scenario. A requirement that cannot name its operator-facing outcome
  and its verifying test is not real yet — see 06b Rule 2 (observable end state) and 06i.
- **Decisions live in design.md.** For every decision with real alternatives (stack,
  architecture, protocol, library): the decision, the options considered (not strawmen),
  the rationale (cite the research), and the consequence. Five lines max per decision.
  A decision with only one option is not a decision — skip it.
- **Accepted risks live in design.md** with likelihood, impact, mitigation or the reason
  they are accepted, and the owner. This is the list the user sees at the Gate 4
  implementation approval.
- **Work packages live in tasks.md** — only when parallelism is on the table. Name the
  files each package owns and the interfaces it needs/provides; if you cannot name a file
  partition, it is not a package (see `references/06d-delegation.md` for the isolation rules).

## Optional additions — only when they earn their place

Each of these is included **only if this change actually needs it**; an artifact nobody
reads is ceremony:

- **Decision records (ADRs)** — when decisions accumulate beyond design.md's comfort
  (say, more than ~8) or outlive the change: one file per significant decision in the
  project's ADR location, with one line + link per decision in design.md.
- **Quality scenarios (ISO/IEC 25010)** — when the change carries real quality
  requirements beyond functional behaviour. Cap ~8 characteristics; each is a testable
  scenario: stimulus → response → measure (e.g. "1000 concurrent submits → respond, p95
  < 2s"). If you cannot write the measure, the requirement is not real yet. Numeric
  claims carry their measurement contract (`references/06k-performance.md`).
- **Architecture evaluation (ATAM-lite)** — one page, when the architecture is risky
  enough to deserve it: the 3–6 quality goals that matter most, the scenarios that stress
  the architecture, the sensitivity/tradeoff points (where two goals pull against each
  other), and the architectural risks with mitigations.
- **Views** — only when a diagram communicates what the prose does not: context,
  runtime, deployment. ≤15 lines each. No view for its own sake.
- **Milestones** — when the task list is long enough to need exit criteria between
  chunks: a table of milestones, each with observable exit criteria, and tasks grouped
  under them.

## Traceability

Keep, in design.md or tasks.md, a **spec-to-code trace**: for every spec, the
operator-facing outcome, the code path that delivers it, and the test that asserts it.
This is what the Phase 6 delivery report verifies claim by claim — the list is the claim,
the code is the evidence.

## Gate 4 approval

There is no standalone spec or plan approval. The change as a whole is reviewed
(`references/04-adversarial.md`) and the user gives **one** explicit approval to
implement — on the current change path and its open risks — before Phase 5 starts.
