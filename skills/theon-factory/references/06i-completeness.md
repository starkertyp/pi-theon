# Completeness — no stubs, no fabricated data, no invented facts

**Read when:** before writing implementation, and again before claiming done — for
every deliverable with real behaviour. **Skip when:** never. Small work needs only
the Core rule and the DoD checklist at the bottom.

Work can *look* finished: the right function name over a placeholder body, a screen of
invented records, a report citing a limit nobody checked. Green tests do not disprove
it — they were written against the stub.

## Core rule

**Ship the real thing, or say out loud what is not real.**

Complete means: the user can use what they asked for, through the entry point they
will actually use. Not: the files exist, the suite is green, the shape looks right.
There is no third option — an undeclared gap is a defect, however tidy it looks.

## Never ship silently

| Pattern | Why it is a lie |
|---|---|
| `// TODO`, `FIXME`, `not implemented`, `coming soon`, `pass`, empty handler, `throw new Error("not implemented")` on a user-reachable path | The feature is absent; the name says it is present |
| Fake / seed / demo data on a user path — hardcoded users, invented prices, lorem ipsum, `example.com`, `+1 555-…`, `dummy`/`fake`/`sample` records | The user reads invention as their own data |
| Invented facts presented as checked — API signatures, config keys, endpoints, version numbers, limits, quotas | Confidence without verification is the expensive kind of wrong |
| Silently deferred scope — "v1 covers X" when X+Y was asked | A stub with better marketing |
| Built-but-never-wired — the module exists and is tested, but nothing calls it, no route reaches it, no surface consumes it | The user cannot get to the feature at all |
| Mocks or fakes in production code paths | Test seams belong at test seams (06b) |
| A config/env value the code reads but nothing sets, or a key the code never reads | The switch does nothing |

## Legitimate exceptions — declared, never silent

1. **The user asked for it**: a scaffold, spike, stub, mock or placeholder was the
   requested deliverable. Keep it, and state in the delivery report that it is
   deliberate and what it stands in for.
2. **An approved deferral**: a scope conflict, missing credential, or external
   dependency stopped part of the work. Record it as an open item: what is missing,
   why, what remains.
3. **A fake at a test seam**: legitimate, and stays out of shipped paths.

Anything else: **finish it.** If it cannot be finished in this run, the discrepancy
goes in the final message in plain words — never discovered by the user through use.

## Prove it is real (Phase 6)

- **Exercise each part through the entry point the user will use** — the CLI command,
  the HTTP request, the UI action, the installed package — and name that action in the
  delivery report. "Implemented the export endpoint" is a claim; "`curl -s
  localhost:3000/export.csv` returned 412 rows" is evidence.
- **Data-shaped output**: show one real record end to end. If data is seeded, label it
  seeded and say where the real source plugs in.
- **Factual claims**: cite where verified (doc URL, tool output, schema, measured run)
  or mark it unverified. Never launder an assumption into a statement of fact.

## Your own artifacts are part of the deliverable (task-scoped drift)

The change's artifacts (design.md, tasks.md, delta specs) are artifacts too, and they
make checkable claims: a design naming `src/retry/policy.ts` asserts that file exists.
When the code moved and the artifact did not, the delivery report describes something
that is not there — the same defect as a stub, further from the user's eye.

Before claiming done, run the artifact drift check (06f §5) against **this
task's own artifacts** and put its status in the delivery report.

## Halting — and how not to

Four things may halt a run: intake confirmation, a genuine direction decision,
implementation approval, and an irreversible step without a safe path or a credential
you cannot obtain. **"The other side has not replied" is not one of them.** Never
leave tracked work — a claimed ticket, an assigned issue — in an intermediate state
with an explanation of why it is stuck: that is a stop wearing a status report.

Take the next action you control, now (there is always one), and ask about the rest
in the conversation (SKILL.md). A claimed item with no disposition is a gap like any
other; narrating a wait in a progress message raises it on the spot.

## Definition of Done — completeness

- [ ] No claimed/tracked item left without a disposition: resolved, acted on, or
      asked about with work continuing elsewhere.
- [ ] No stub, unimplemented path, placeholder or fabricated data remains on a
      user-reachable path — or it is declared to the user with the reason.
- [ ] Every part of the ask is reachable from where the user enters it; the delivery
      report names the command / request / action that exercised each part.
- [ ] Nothing asked for was quietly moved to "later" without the user being told.
- [ ] No claim in the deliverable or the report is presented as verified when it was not.
- [ ] The task's own artifacts (design.md, tasks.md, delta specs) still resolve against
      the code — the drift check ran and its status (`clean` / `drift` / named gaps) is
      in the delivery report. "Nothing examined" is not a tick.
