# Phase 5 — Implementation Discipline

> **Also read `references/06c-code-quality.md`** — the modularity & maintainability
> standard. Structure code as small modules with one responsibility, keep shared
> functionality in exactly one implementation (SSOT, single escalation path),
> never hardcode what config should drive, and keep every module testable
> standalone outside the host.
>
> **Read on demand:** `references/06f-stability.md` when the deliverable makes
> external calls; `references/06g-test-design.md` when writing the test plan or
> non-trivial tests; `references/06h-security.md` when the deliverable handles
> untrusted input/secrets/agent tools; `references/06j-data-model.md` when the
> change writes to a store.

## Who does the work

The **parent orchestrates and never writes code and never runs tests.** Implementation is
delegated to writer subagents — one writer per worktree, isolated (isolation, worker
briefs, and the join are in `references/06d-delegation.md`). Every discipline rule below
applies to the delegated work identically: "a subagent did it" is not evidence.

## Test-first

1. Write the failing test for the next behavior
2. Implement the minimum to pass
3. Run the suite; refactor; re-run — step 3's intermediate runs (not the
   commit-gate run) may use a selected subset per **06b Rule 18**, and only
   when certain the subset is warranted; default is full
4. Only commit green — the pre-commit run is always the FULL suite (06b
   Rule 9), never a subset, regardless of what ran in step 3
5. Assert the **model** before committing a change that writes to a store
   (06b Rule 19 / 06j): write the ownership declaration for each relationship
   touched, and the invariant + non-effect test (06g §3) that fails until the
   model is right. Do this while the change is one edit wide, not at final
   verification.

Every shell command and test run is bounded: state the expected duration, wrap it in
`timeout <seconds> …` (06b Rule 14). Every fixed bug lands with its regression test (06b
Rule 6). Every fix is traceable before it is called delivered (below).

## Codebase isolation (STRICT)

- Work **only inside the project's codebase** (the repo the task belongs to).
- Do NOT modify: other project repos, global config, unrelated directories.
- If a legitimate need to touch another codebase arises (shared lib, dependency fix): **stop and ask the user**.
- Exception: the user explicitly instructs otherwise — then note the instruction and proceed.

## Commit messages

`type: specific description of what and why`

- `feat:` new capability
- `fix:` bug fix
- `refactor:` structural change, no behavior change
- `docs:` documentation
- `test:` tests
- `chore:` tooling, deps, release

Examples:
- ✅ `fix: reset verification cooldown on new user task`
- ✅ `feat: add rate limiting middleware with 429 responses`
- ❌ `update stuff`, `fixes`, `wip`

Commits are the user's decision, not the factory's: **every commit, push, publish and
deploy requires the user's explicit authorization** (`references/07-release.md`), except
where the user has clearly instructed otherwise in this flow.

## CHANGELOG by project convention

Record user-visible changes the way **this project** records them: its CHANGELOG format
and sections if it has one, its release notes convention, or — if the project keeps no
release log — release notes kept with the change. Describe exactly what changed and why;
no placeholder text. Do not impose a format the project does not use.

## Requirements discovered during implementation

- New hard requirement discovered → add it to the OpenSpec change (a delta spec) immediately
- Requirement changed → capture the superseding delta (old one becomes obsolete)
- New milestone or task → tasks.md, before the work starts

## Challenge approved designs during implementation (M4)

A change was approved, but that does not make it correct. When a spec's literal
reading creates **product tension** (e.g. feedback clusters rendered under the
"Plan" tab when "Plan = plans"), **stop and resolve it with the user before
implementing** — do not implement blindly and call it delivered.

- Tension detected → state it plainly, propose the fix, get a decision.
- Implement the *sensible* version, not the literal-but-wrong one.
- The user's words "implemented in a SENSIBLE way" are the acceptance bar.

## The task list is a claim; the code is the evidence (M5)

Before marking anything ✅ (a spec, a milestone, a task):

1. **Trace the actual code path** — the function is called, not just defined.
2. Confirm the output is **consumed by a surface** (06b Rule 12).
3. Confirm the **operator-facing outcome test** passes (06b Rule 11).

A task saying "delivered ✅" proves nothing. The code is the evidence. External
planning docs (requirements docs, improvement plans, delivery logs) are inputs to
requirement capture — their ✅ markers are claims, never ground truth.

## Drift self-correction — stop, revert, self-correct, continue

**Drift** = the implementation is moving away from the approved change
(scope creep, a different approach sneaking in, a shortcut that changes
behavior). It is the most common silent failure of a long implementation.

**Named drift anti-patterns** (if you catch yourself doing any of these, you
are drifting):

- **Scope creep** — adding features/edge cases the change did not call for ("while I'm here...").
- **Approach drift** — quietly switching from the approved approach to a different one because it "feels simpler".
- **Spec drift** — implementing a *sensible* variant of a spec without resolving the tension (M4 says: resolve it with the user first).
- **Gate drift** — skipping a gate "just this once" (tests, adversarial review).
- **Quality drift** — accepting a shortcut that changes behavior or leaves dead machinery, then marking it delivered (M5).
- **Model drift** — extending a destructive persistence pattern because the surrounding code already does it: inheriting a cascade, or writing another delete-and-reinsert "like the handler above". The file doing it first is not a justification; it is an unreviewed model you are now compounding. Stop and resolve it (06j), even when the ask would be satisfied by copying it.

**Self-correction loop (autonomous, no user needed):**

1. **Detect** — compare what you are about to do against the change. If it is not in the change, it is drift.
2. **Stop** — do not continue the drift; do not "finish it first".
3. **Revert** — undo the drifted change (git checkout / undo the edit). The revert is cheap; the drift is not.
4. **Self-correct** — re-read the change, implement the approved version.
5. **Continue** — resume the task list.

**Escalate to the user only when the change itself is the problem** (a genuine
conflict, a product-level tradeoff, a scope change). Then: stop, state the
conflict plainly, propose the resolution, get the decision — do not silently
pick a side. Everything else, self-correct and continue; the human decides
only on genuine conflicts.
