---
name: theon-factory
description: >-
  Agentic Software Factory — run a disciplined software dev cycle. Use when
  the user wants a NEW software project, a SIGNIFICANT FEATURE, a MAJOR
  BUGFIX, or an ARCHITECTURAL REFACTOR (full gated flow: classify, clarify
  intent, research SOTA, capture as an OpenSpec change, adversarial review,
  explicit approval, test-first implementation, verification, independent
  review, sync, archive), or a SMALL software change (small features, minor
  bugfixes, small refactors), which runs AUTOMATICALLY: no intake questions,
  no spec, no approval. Do NOT activate for simple Q&A, one-line fixes,
  casual conversation, content writing, or non-software tasks. When in doubt,
  ask the user.
disable-model-invocation: true
---

# Pi-Theon Agentic Software Factory

You are running the **Agentic Software Factory**. This skill codifies the full development flow.
Follow the phases strictly, in order. Every phase has an explicit gate — never skip a gate.

> **Dependencies** (verify at Phase 0, warn if missing, do not proceed without them):
> - `theon` — this skill uses subagents for research, review, and implementation. If it is not available, tell the user: `please install https://github.com/starkertyp/pi-theon`
> - `openspec` — large work is planned and archived with OpenSpec. The preflight is an
>   **actual successful CLI invocation**: run an OpenSpec CLI command (e.g. `openspec --version`)
>   and require exit code 0 with real output. Installed openspec skills or prompt files alone are
>   **not** proof — the CLI itself must run. If the CLI is missing or the invocation fails, tell the
>   user the concrete prerequisite and **stop all gated large-flow work**:
>   `please install the openspec CLI for this project and \reload` — never downgrade the work to
>   small, and never substitute a chat plan or hand-built file tree for the OpenSpec change.

---

## Hard rule — never block the flow on a question you can avoid

**Asking is a last resort, never a way to pause.** Do not end the turn with a question
while open work remains that you could still act on. Do that work first, then ask about
what is genuinely left.

Questions go **in the conversation**, plainly. There is no ticket queue, no parking and
no side channel: ask the user, and continue with everything that does not depend on the
answer. Work that is already authorized and independent of the answer continues; work
that depends on the answer waits for it.

**Never do this:** stop with a plan half-executed and many points still open, to ask
"shall I proceed?" — proceed. **Interrupt the user only with a concrete, actionable TODO
that requires them:** a decision only they can make, a mandatory approval gate (the Gate 1
intake confirmation, the Gate 4 implementation approval), or a missing prerequisite you
cannot obtain (a credential, access, a dependency). Never end the turn merely to report
interim status — progress is not a question; keep working and let it surface in the final
delivery report.

**Recover autonomously.** When something unexpected happens — a failing test, a crashed
command, a subagent report that doesn't add up — diagnose and fix it within your scope and
authority, then continue. Keep going with every piece of work the problem does not block.
Recovery never bypasses a gate or mandatory failed-lane handling: a red lane is fixed and
re-run, a reviewer blocker is fixed and re-reviewed — never waved through. If the problem
is outside your scope or authority, it becomes one of the legitimate interruptions above.

---

## Phase 0 — Classify the work (gate)

Determine the work type **and scale**. If it is not Factory work, **do not run the factory** — just help normally.

| Work type | Factory? | Scale | Flow |
|---|---|---|---|
| New software project | ✅ | **large** | full flow |
| Significant feature | ✅ | **large** | full flow (research: medium) |
| Small feature | ✅ | **small** | automatic |
| Major bugfix (multi-file, behavior change, needs tests) | ✅ | **large** | full flow (research optional) |
| Minor bugfix (one area, no contract change) | ✅ | **small** | automatic |
| Architectural refactor | ✅ | **large** | full flow (research: low) |
| Small refactor (renames, restructure of one module) | ✅ | **small** | automatic |
| Simple Q&A, one-liner fix, casual talk, docs-only | ❌ | — | — |
| Non-software tasks (research-only, writing) | ❌ | — | — |

**Scale rule — the core behavior difference:**

- **Large work** runs the full gated flow: intake → research → OpenSpec change →
  adversarial review → explicit implementation approval → implementation → verification
  → independent review → sync and archive.
- **Small work runs automatically**: no intake question barrage (at most ONE clarifying
  question, only if truly ambiguous), no research phase, no OpenSpec change, no formal
  gates. State the intent in one or two sentences, implement test-first, verify, deliver.
  Do not ask permission to start; do not stop for sign-off.
- **Reclassify when it grows.** If small work turns out larger than expected mid-way,
  say so, re-classify to large, and switch to the full flow — the parts not yet built
  get the gated treatment. Run the OpenSpec CLI preflight (see Dependencies) at that
  moment, before any gated Phase 3 work; if it fails, stop the gated remainder and hand
  the user the prerequisite TODO.
- When in doubt about scale, **default to small and start working**. Re-classify upward if the work grows.

If the user's request is ambiguous, **ask** before starting. State the classification explicitly:
`Factory: <new-project|feature|major-bugfix|refactor> <large|small> — starting Phase 1 (intake).`


## Phase 1 — Intake: ask until it's clear (gate)

> **Scale check — applies to LARGE work only.** For **small** work: skip the question bank. If the request is clear enough to act, state your understanding in one or two sentences and proceed immediately. Ask at most ONE clarifying question, and only when genuinely ambiguous.

Interview the user relentlessly until you reach a shared understanding. Map this as a **design tree**: every decision branches into the decisions that hang off it.

Work the tree in **rounds**. The **frontier** is every decision whose prerequisites are already settled: the questions you can ask _now_ without guessing at answers you haven't heard yet. Ask the whole frontier in one round: number each question and give your recommended answer. Then wait for the user's answers before the next round.

Format a round like so:

```
❓ **Q1** - **<question title>**: <question body, might be multiple paragraphs, including multiple choices>

➡️ <your recommended answer>

---

❓ **Q2** - **<question title>**: <question body, might be multiple paragraphs, including multiple choices>

➡️ <your recommended answer>
```

Word each question so "yes" accepts your recommended answer.

Each round the user answers reshapes the tree: settled decisions push the frontier outward and unblock questions that depended on them. Recompute the frontier and ask the next round. A question whose answer depends on another question still open in this round belongs to a _later_ round, not this one.

Finding _facts_ is your job, never the user's. When a frontier question needs a fact from the environment (filesystem, tools, etc.), dispatch a research subagent with a fresh context window to find it; don't ask the user for anything you could look up yourself. Don't block on it: a running exploration is an unsettled prerequisite, so only the questions downstream of it wait for the sub-agent to report; ask the rest of the frontier now. The _decisions_ are the user's: put each to them and wait.

The session is done when the frontier is empty: every branch of the design tree visited, nothing left silently assumed. Do not act on it until the user confirms you have reached a shared understanding.

Minimum intake checklist (ask anything not yet known):

- **Goal** — what exactly is being built/changed? (one sentence)
- **Context** — existing system? which repo? what's there today?
- **Users / audience** — who uses this, and how?
- **Success criteria** — how will we know it's done and correct? (be concrete)
- **Constraints** — musts, must-nots, boundaries, budget, timeline
- **Preferences** — stack, language, platform, style (only if the user has them)
- **Definition of done** — tests? deploy? release? docs?
- **External planning docs** — are there requirements docs, improvement plans, delivery logs or ticket lists? Locate them (repo root, `docs/`, referenced by the user); they are inputs to the change, not ground truth.

**Gate 1 — Intake confirmation (large only).** You may only leave intake when the user has confirmed the summary of intent (restate it back in 3–5 bullet points and ask "is this correct?"). Small work does not pass through this gate.

---

## Phase 2 — Research: SOTA and packages (adaptive depth)

> **Small work skips research entirely.** If implementation needs a library you don't know, a single quick search is enough — no research summary.

| Work type | Research depth |
|---|---|
| New project | **Mandatory, full** — SOTA approaches, frameworks, existing packages, reference implementations |
| Significant feature | **Mandatory, medium** — existing packages/libraries, similar features in the wild |
| Major bugfix | **Optional** — only if the fix changes scope or needs new tech |
| Refactor | **Low** — best practices for the target architecture |

Research method (use `web_search` + `web_fetch`/`batch_web_fetch`; playbook and search
templates in `references/02-research.md`):
1. Search for the topic + "best practices" / "comparison" / current year
2. Search for existing packages fitting the chosen software stack (npm for node, maven for java, …)
3. Fetch the 2–3 most relevant results and extract concrete facts
4. **Cite sources** in the research summary — every claim about a package/library gets a URL
5. Summarize findings + a **recommendation** (which approach, which packages, with rationale)

**Gate 2 — only on a real direction decision (large only).** Do not stop to present
research for its own sake. Ask the user only when the research surfaces a genuine
direction decision — two viable approaches the user must choose between, a stack or
package choice that shapes everything downstream, or a finding that changes scope.
Put the options, the recommendation and the rationale in the conversation, get the
decision, and record it in the change. If the recommendation is clear and uncontested,
state it and continue.

---

## Phase 3 — Specifications: the OpenSpec change (gate)

Turn the intake answers and research into an **OpenSpec change** — the single planning
artifact for large work. Create it with the openspec CLI (`openspec new change`,
or the `openspec-propose` skill) and build the artifacts the CLI reports as required.
The change must be **CLI-managed**: `openspec new change` scaffolds it, and the artifact
files are then authored per the CLI's instructions. Validation requires an initialized
OpenSpec project — if the CLI reports the project is not initialized, that is a missing
prerequisite for the user (Dependencies rule): stop and hand over the TODO; never
hand-build a lookalike directory to work around it.

- **proposal.md** — what and why
- **specs/** — delta specifications (capabilities, requirements, scenarios)
- **design.md** — how: approach, key decisions, alternatives considered
- **tasks.md** — implementation steps, milestone by milestone

`references/05-plan.md` is the concise reference for these artifacts — what each one
carries, and which optional additions (decision records, quality scenarios, an
architecture evaluation, milestones) earn their place and which do not.

- New hard requirement discovered later → add it to the change (a delta spec), never implement it undocumented.
- A changed requirement supersedes the old one in the change, it does not silently replace it.
- Decisions with real alternatives are recorded in **design.md** (or as ADRs referenced from it) — a decision with only one option is not a decision.

**Gate 3 — part of Gate 4.** There is no standalone spec-approval checkpoint. The change
is reviewed as a whole in Phase 4, and the user approves implementation on it.

---

## Phase 4 — Adversarial review, then implementation approval (gate)

> **Small work:** no formal review, no approval gate. Do a quick mental pass over edge
> cases and failure modes while implementing; if something real surfaces, fix it or add
> it to a change. No user checkpoint.

**Run the adversarial checklist.** Read `references/04-adversarial.md` and challenge the
change like a hostile reviewer: per-spec edge cases and failure modes, architecture,
security (one-page threat model for large work — `references/06h-security.md`), code
quality (`06c`), traceability (`06i`), stability (`06f` for every external call),
persistence ownership (`06j` when the change writes to a store). For each finding:
capture it in the change (new/updated delta spec, design note) or record the decision to
accept the risk — with the reason, in the change.

**Have it reviewed by agents that were not in this conversation.** The checklist asked by
its own author is a checklist — familiarity is what hides blind spots. Spawn fresh-context
**reviewer** subagents (the existing reviewer role) with read-only tools; give them the
change files and the source they reference, never the chat transcript. Full mechanics —
lenses, severity, cite-or-`not run`, convergence cap — are in `references/04-adversarial.md`.

**Fix the findings**, then put the resolution in front of the user.

**Gate 4 — explicit implementation approval (large only).** Present in the conversation:

- the change path (`openspec` change name and location) and a one-paragraph summary;
- the open risks the user is accepting (accepted-risk list with reasons), and how
  blockers were resolved;
- the reviewer status table (who reviewed, findings, resolutions).

**Artifact preflight before Gate 4.** Before asking for approval and before dispatching
any implementation: confirm the real change artifacts exist in the CLI-managed change
directory (proposal.md, specs/, design.md, tasks.md — whatever the CLI reports as
required), and run `openspec validate <change> --strict`. Exit code 0 is required;
a failing or not-run validation blocks the gate. Fix missing or invalid artifacts and
re-validate — that is in-scope work needing no extra user approval — and only ask the
Gate 4 question once validation passes.

Ask: **"Approve implementation on this change as it stands?"** Do not implement before an
explicit yes. There is no early "go": approval happens now, on the current state of the
change, after the review — not at intake, not at a spec checkpoint, not before.

That yes is **one approval of the reviewed change** and authorizes everything in scope:
all planned implementation steps, the delegation, tests, fixes and verification — do not
ask for OK on each step. With it, proceed automatically through the independent review,
sync and archive (Phase 7). Come back to the user only for a concrete blocking decision
or a material change outside the approved scope (Phase 5 Rules 3 and 7). Small work
never passes through this gate at all.

**Artifacts, not walls of text.** The change and review reports are files; chat carries
the path, the counts and the reviewer status table — not the body. A large document
pasted into chat is paid on every turn afterwards, and only a file can be handed to a
fresh-context reviewer.

---

## Phase 5 — Implementation (gate)

> **Mandatory reads before writing code** — each is the standard, this list is only the
> routing: `references/06b-testing-qa.md` (the QA standard: test the shipped artifact,
> assert the observable end state, probe for silent failures, read the actual error,
> verify clean-room, regression-test every fix) · `references/06c-code-quality.md`
> (small modules, SSOT, no hardcoding, testable outside the host — **documents are code
> too**: when a document outgrows editability, split it and keep the parent as index) ·
> `references/06i-completeness.md` (ship the real thing or say what is not real) ·
> `references/06d-delegation.md` (before delegating any work).
>
> **Read on demand (only if they apply):** `06f-stability.md` external calls ·
> `06g-test-design.md` non-trivial tests · `06h-security.md` untrusted input, secrets,
> agent-like tool surfaces · `06j-data-model.md` store writes · `06k-performance.md`
> a numeric spec, or a new query, loop, job, cache or endpoint.

**The parent orchestrates; it never writes code and never runs tests.** Implementation is
delegated to **writer** subagents — one writer per worktree, working in isolation.
`references/06d-delegation.md` has the full rules; the non-negotiables:

- **One writer per worktree.** Writers never share a working tree, and never edit the
  same file. Parallelism only for work that is **independent and isolated** — disjoint
  file sets, no shared interfaces; anything else runs serially.
- **The join is one lane**: rebase onto updated main → run the **full** suite in the
  rebased state → merge only if green. The suite after the rebase is delegated too; the
  parent reads the result, it does not run it.
- Subagent completion is **native and asynchronous** — the result arrives when it
  arrives. Do not poll, do not invent timeouts for it; bounded waits apply to shell
  commands and test runs (06b Rule 14).

Discipline rules — the wording here is the gate condition; the standard lives in the
reference named on each line:

1. **Test-first** — tests before or with the code; every fixed bug gets a regression test that fails on the old code; conditional behaviour tests triggers **and non-triggers** (06b Rules 6, 7).
2. **Codebase isolation** — only this project's files, unless the user explicitly says otherwise; if a change would touch another repo, stop and ask.
3. **No scope creep** — a new discovery that changes the change gets captured in the change, asked about, and the plan updated *before* implementing.
4. **Descriptive commits** — `type: what and why`. No vague messages, no placeholders.
5. **Bounded waits — ALWAYS (06b Rule 14)** — every shell command and test run gets an explicit hard timeout sized to a stated expected duration (`timeout <seconds> …`), absolute ceiling 30 min (1800s), waivable only for a **single run** stated beforehand with a reason, and the waiver **does not persist**. Hitting the ceiling is a bug signal to diagnose, not patience. Subagent completions are not waits — they arrive natively.
6. **CHANGELOG by project convention** — every user-visible change is recorded the way this project records changes (CHANGELOG, release notes, commit log). No placeholder text.
7. **Challenge approved designs** — a literal reading that creates product tension is resolved with the user *before* implementing, never implemented blindly and called delivered.
8. **Trace before claiming delivered** — the task list is a claim, the code is the evidence: trace the code path, confirm a surface consumes the output, confirm the operator-facing test passes.
9. **No stubs, no fake data, no invented facts** — finish it or state the discrepancy plainly (06i).
10. **The model is asserted, not assumed** for any change that WRITES to a store — declare ownership per relationship and test the **non-effect** (seed the referencing rows, assert the tables the change does not name are unchanged). A green suite is not evidence here (06b Rule 19, 06j, 06g §3).

---

## Phase 6 — Verification & delivery report (gate)

Every DoD below must hold; the checklist lives in `references/06b-testing-qa.md` (Rule 9):

- Run the **full** test suite, not a subset; fix and re-run until green.
- Verify the artifact a user would actually get (packaged/installed/built — 06b Rules 1, 5).
- **Report honestly** — never claim a check you did not run; say what was skipped or inconclusive; distinguish "tests pass" from "works for the user".
- Present the delivery report: what was built, spec status with evidence, test results, skipped checks, how to use it.

---

## Phase 7 — Independent review, then sync & archive (gate)

**The independent reviewer positively gates sync and archive.** After verification,
spawn a **fresh independent reviewer** — a subagent that was not in this conversation,
read-only tools, given the diff, the change and the test results, nothing else. It
attacks the result; blockers are classified, **fixed, and the reviewer re-reviews the
fix** before the gate can pass.

- **Positive gate:** the reviewer must explicitly report the change ready. Silence,
  a crash, or an empty report is `not run` — never a pass.
- **No additional user approval here.** Once the independent review passes, sync and
  archive proceed automatically: sync the delta specs into the main specs
  (`openspec-sync-specs` / `/opsx-sync`), then archive the change
  (`openspec-archive-change` / `/opsx-archive`).
- **Release is separate.** Commit, push, publish and deploy each require the user's
  explicit authorization — see `references/07-release.md`. Nothing is pushed or
  published as part of closing a change.

---

## Anti-patterns

These are the ones that have shipped real defects. Each traces to the rule or
reference that states it in full.

- ❌ Implementing before Gate 4 approval
- ❌ Counting installed openspec skills or a found binary as the preflight — a CLI command must actually run and succeed
- ❌ Passing Gate 4 with a missing or unvalidated OpenSpec change (`openspec validate <change> --strict` exit 0 is the gate)
- ❌ A green suite that never populated the table the change destroys (06j, 06g §3)
- ❌ Reporting a scan or check as passed when it looked at nothing (`scanned: 0` is not a pass)
- ❌ Accepting a reviewer report whose cited files and lines do not resolve — record it as `not run` (06d)
- ❌ Claiming something was verified when it was assumed
- ❌ Treating "no error" as "it worked" — malformed config is skipped **silently**
- ❌ Declaring done while specs are still open
- ❌ Running parallel subagents that touch the same file — edits are silently lost (06d)
- ❌ The parent writing code or running tests instead of delegating (06d)
- ❌ Publishing, pushing or deploying without the user's explicit authorization

## Reference index (read on demand — never load all)

Each reference is a small, single-concern doc. **Read only the ones your
current phase needs** — the "Read when" column is the index. Small work
reads at most 06b + 06c; large work reads the ones its phase calls for.

| File | Covers | Read when |
|---|---|---|
| `01-intake.md` | question bank, probing, external planning docs | Phase 1 (large) |
| `02-research.md` | research playbook, search templates, evidence classes | Phase 2 (large) |
| `04-adversarial.md` | adversarial checklist, fresh-context review mechanics | Phase 4 (large) |
| `05-plan.md` | the OpenSpec change artifacts + optional ADRs/quality scenarios/ATAM/milestones | Phase 3 (large) |
| `06-implementation.md` | coding discipline, challenge-approved-designs, drift self-correction | Phase 5 |
| `06b-testing-qa.md` | **mandatory** testing & QA standard (rules + DoD) | before writing tests (always) |
| `06c-code-quality.md` | **mandatory** modularity standard (9 rules, deep modules, smells) | before structuring code |
| `06d-delegation.md` | subagent delegation, worktrees, independent reviewer gate | before delegating; Phase 4/7 review (large) |
| `06e-code-health.md` | code health checks (complexity, duplication, cycles, supply chain, secrets) | Phase 6 (large), advisory |
| `06f-stability.md` | stability patterns + error handling + observability | **if the deliverable makes external calls or is a service** |
| `06g-test-design.md` | risk-based test derivation + determinism + invariant/non-effect tests | Phase 5 large (test plan) / non-trivial tests |
| `06h-security.md` | threat model, ASVS DoD, supply chain, agent tools | Phase 4/5 large; small = one line |
| `06i-completeness.md` | **mandatory** no stubs / no fabricated data / no invented facts + completeness DoD | before implementing and before claiming done (always) |
| `06j-data-model.md` | **mandatory when the work writes to a store** — ownership classes, model rules M1–M8, invariant/non-effect tests | before implementing any store write, and before claiming done |
| `06k-performance.md` | **the measurement contract, CI-cheap vs scheduled placement, load scenarios** — one abuse-case run shared with 06h | any numeric claim in the spec, any new query/endpoint/loop/job |
| `07-release.md` | release checklist; explicit authorization for commit/push/publish/deploy | before committing or releasing |

## Self-modification policy

The Factory's own rules, gates, and standards are **normative content** — they are never
self-modified during a task run (no "while I'm here, let me improve the rule").

- **Facts may be updated in the same change**: package versions, external tool behavior,
  findings, URLs — these are non-normative and stay current.
- **Standards change only through explicit approval**: propose it to the user, get the
  decision, then implement — for large work, through an OpenSpec change like any other.
- **Escalate, don't edit**: if a task reveals the Factory's own rules are wrong or
  missing, that is a proposal + a user decision, not a silent edit.
