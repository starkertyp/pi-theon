# Delegation: Subagents

Factory work does not have to happen in one context window. **Subagents** are the
delegation mechanism: a fresh, isolated worker with its own context window that
takes a task, works independently, and returns a result. The parent context never
sees its intermediate tool calls — only the answer.

> **Core principle: subagents are context isolation, not role-play.** The point is
> to keep 5,000 lines of grep/read output out of the parent context, not to create
> "personas." Use the native subagent roles — there is no fallback: the factory does
> not shell out to CLI processes as a substitute for a subagent.

---

## Who writes, who verifies — the parent boundary

**The parent orchestrator never writes source code and never runs tests.** It
classifies, asks, plans, delegates, reads results, and reports. Writing and testing
belong to subagents:

- **Writer subagents** implement changes and run the tests for what they wrote.
- **Reviewer subagents** review — read-only, no write access (see below).
- The parent verifies *claims*: it reads the returned result, checks the diff and
  the delivery report. A report is a claim; the code is the evidence.

### ⚠️ Exit code 0 does NOT mean the task succeeded

A subagent asked to read a non-existent file may explain the problem
conversationally and **exit 0**. Never treat process exit status as the success
signal. **Validate the returned output against what you asked for.** If a subagent
was supposed to change code, verify the code changed — read the file, check the
reported test run. This is the delegation-shaped instance of M5: *the report is a
claim; the code is the evidence.*

---

## When to spawn a subagent

Spawn when **the outcome matters more than the trace**:

- **Scoped codebase research.** "Which module owns retry logic, and what's its interface?" The search noise is worthless once the answer exists. *Signal: gathering the answer means reading many files.*
- **Independent small changes with NO MUTUAL DEPENDENCIES.** Three unrelated files each needing the same mechanical fix — run them in parallel (each in its own worktree, below).
- **Fresh-perspective review.** A reviewer that never saw your reasoning catches what familiarity hides. This is the Phase 4 adversarial review and the Phase 7 independent review.
- **Bounded, noisy verification.** Running a long test matrix and reporting just the failures.

**Rule of thumb:** if the task needs exploring many files, or there are 3+ genuinely independent pieces of work, delegate.

### When NOT to spawn a subagent

- **Sequential/dependent work.** If step 2 needs step 1's full output, one context is cleaner than a relay.
- **Anything touching the same file.** See the hard evidence below.
- **Small tasks.** Delegation overhead exceeds the benefit. Just do it.
- **Work needing judgment you'd have to fully specify anyway.** If writing the task description costs more than doing the work, do the work.
- **The spec-carrying core of a LARGE change.** Delegate research and isolated fixes around it, not the spec-carrying work itself.
- **Nested delegation.** A subagent must not spawn subagents. Keep the tree one level deep.

---

## One writer per worktree — enforced by physics

Parallel work is only allowed when it is **independent AND isolated**:

- **One writer per worktree.** Every writer subagent works in its own git worktree
  of the project. Two writers in one working tree see each other's half-finished
  edits and clobber each other; isolation is the worktree's job, not etiquette.
- **Partition by file, and state the partition in every task.** Two writers that
  might touch the same file are by definition dependent — run them sequentially
  through the same worktree, or merge the tasks. If you cannot name the disjoint
  file set, you do not have independence.

  > Why this is non-negotiable: four subagents were once told to each change a
  > different key in the *same* file, reading it and writing the complete file
  > back. One edit survived; three were silently lost. Every agent reported
  > success; every process exited 0; there was no error and no conflict marker.

- **Shared interfaces count as conflicts.** Disjoint files are not independence:
  writer A changes a signature, writer B calls the old one, the merge is clean and
  the build is broken. A package must declare what it provides and what it needs;
  an interface neither owns is a dependency.

### Parallel or serial — decide from the partition, not enthusiasm

Parallelism buys wall-clock and costs tokens (multi-agent runs are measured in
multiples of a single-agent run, and coding parallelises worse than research).
Decide from the task list's work-package partition:

- **Parallel requires all three of:** no file conflict, no unowned shared
  interface, and writers that genuinely don't need each other's output.
- **Otherwise: serial.** A serial verdict is a decision someone can read — record
  it (one line in the change) rather than silently omitting it.

### The join is one lane, and the suite runs after the rebase

Per worktree branch, in order, **one at a time**: rebase onto the updated main →
run the **full** suite in the rebased state → merge only if every check passed.
Forbidden: merging without the full suite in the rebased state, two joins in
flight, and an agent "resolving" a real merge conflict (it drops peer changes or
leaves markers in — conflicts are for a human who can see both intents).

---

## How to delegate

### The worker brief — every delegated task gets one

A vague brief makes workers duplicate each other and invent what they were not
told. Six lines, filled in, before anything is spawned:

```markdown
Objective:   <the one thing that must be true when you finish>
Worktree + file partition:   <the worktree to work in; the ONLY files you may touch>
Interfaces needed:   <what you may call, with signatures>
Interfaces provided: <what you expose, exactly — others code against this>
Output format:   <the shape of the returned result, verbatim>
Done when:       <the checks that must pass before you report — its own tests, not the full suite>
Boundaries:   read-only unless stated; no new dependencies; no scope creep;
        report blockers instead of guessing around them
```

### Rules for spawning

1. **Restrict tools to the job.** Research and reviewer agents are read-only.
   Never hand write access to a task that only needs to look.
2. **Specify the output format.** "Return: file path, function name, and the 3-line interface — nothing else." Unspecified output returns an essay.
3. **Bounded, stateless, single-responsibility.** A subagent that needs prior conversation is the wrong tool.
4. **Verify the result yourself** (see exit-code warning). For code changes: read the file and check the reported test run.
5. **Cap the fan-out.** A handful of parallel agents, not dozens; each costs a full context window.
6. **One level deep.** No nesting.

### Interaction with the Factory gates

Delegation changes **who does the work**, never **what must be proven**:

- Requirements, traceability, and the delivery report remain the **parent's** responsibility. A subagent cannot discharge a spec.
- The QA standard (06b) applies to delegated work identically. "A subagent did it" is not evidence.
- Subagent findings enter the record as **claims** until verified against code or tests.
- For LARGE work, the approval gate is unaffected: no subagent starts implementation before Gate 4 approval.

### A delegated verification prompt states its measurement contract

When the thing being delegated is a **verification** — "check that this meets the
performance target" — the prompt must carry the contract, or the subagent will
return a number and a verdict that mean nothing. A verifier handed `is p95 under
2s?` will answer yes or no, and neither answer is evidence.

Every delegated performance-verification prompt states:

```
Claim under test : <metric> <comparison> <value>
Percentile       : p50 / p95 / p99 (which one, and why)
Load             : <concurrency or arrival rate>, <closed-loop | open-loop>
Samples          : <n per arm>, warmups <n>
Environment      : <machine/CI/cores>, load average at run time
Lab or field     : <synthetic harness | observed production traffic>
Method           : <statistical test>, alpha <α>, effect-size threshold
Order            : interleaved, randomized
```

If any of those is missing from the **spec**, do not invent it: report the claim
as incomplete (06b Rule 20) and ask, or state the assumption you are making in
the prompt itself. A subagent that silently invents a load level has produced a
measurement of nothing.

And apply the same rule to the subagent's **answer**: a returned number without
its contract is a claim, not a result. `"p95 was 180ms"` is not a pass; `"p95 was
180ms at 200 concurrent users, open-loop, 30 samples per arm, interleaved, CI
4 cores, load average 0.4, Mann–Whitney p=0.31, ratio 1.02 → no regression"` is.

A verifier that examined nothing reports `scanned: 0` and that is **not a pass**
— a subagent returning "no issues found" having run no scenario is the most
expensive kind of green.

---

## Independent reviewer gate (large work)

Before delivery of **large** work — and again as the Phase 7 sync/archive gate — run
an **independent review**: a subagent with fresh context, no exposure to your
reasoning, asked to attack the result. It is the strongest anti-rubber-stamp check
available and it reuses the subagent machinery above.

### How

Spawn a read-only reviewer subagent with this adversarial prompt shape:

```
You are a hostile reviewer of a delivered change. Review ONLY the diff and
its tests. Classify every finding as:
- BLOCKER: the change is wrong, breaks existing behavior, or violates a
  stated spec/gate — must be fixed before delivery.
- SUGGESTION: improvement that does not block delivery.
- QUESTION: something you cannot determine from the diff.
Return: findings list, nothing else. Do not fix anything.
```

Give it: the diff (or the files changed), the spec list, and the test
results. Nothing else — no narrative, no context, no "here's what I did".

### Triage (autonomous — human only on genuine conflicts)

- **BLOCKER that is safe to fix** (a wrong value, a missing test, a broken check) → **fix it** (a writer subagent), add a regression test, re-run the suite. No user checkpoint.
- **SUGGESTION that is safe and clearly better** → apply it. If it is a taste call, note it and move on.
- **QUESTION / ambiguous finding** → investigate; if it resolves, resolve it.
- **Escalate to the user ONLY on genuine conflicts** — conflicting requirements, product-level tradeoffs, scope conflicts, or a finding that contradicts an approved decision. State the conflict plainly and propose a resolution; never silently pick a side.

### Rules

1. **Fresh context is the point** — the reviewer must not have seen your reasoning; do not pre-answer its questions.
2. **Read-only tools** — the reviewer never edits; writers fix.
3. **Its findings are claims** — verify each blocker against the code/test before acting (M5). A reviewer can be wrong too.
4. **Record it** — the review + triage outcome goes in the delivery report (06b Rule 16): what was found, what was fixed, what was escalated.
5. **Small work: none.** The reviewer gate is large-work only; small work relies on the standard gates (06b DoD).
6. **A reviewer that did not run is `not run`** — timeout, crash or empty output gets one retry, then `not run`, in the status table. It is never counted as a reviewer that found nothing, because "no findings" and "nobody looked" are different results and the delivery report must tell them apart.
7. **Citations must resolve before a report is accepted** — every `file:lines` a reviewer cites is checked for existence and range. A report that cites what it did not read is `not run`, not a pass.
8. **The Phase 7 gate is positive** — the independent reviewer must explicitly report the change ready before sync and archive proceed; blockers are fixed and re-reviewed (see `references/04-adversarial.md` and SKILL.md Phase 7).
