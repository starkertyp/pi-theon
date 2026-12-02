# 06e — Code Health Checks

> **Read when:** Phase 6 (large work), and before claiming done.
> **Skip when:** small work — apply judgment only (06c).

Objective counterparts to the judgment-based rules in
[06c-code-quality.md](06c-code-quality.md). Where 06c tells you *what* good code
looks like, these checks *measure* it. They exist because judgment alone does not
catch gradual convolution: a function that grows 5 lines per cycle never triggers a
review until it is unreadable.

These are **actual checks run with real tools**, not a gate service: run them, report
the actual output, and report honestly what did not run. A check that examined
nothing (`scanned: 0`) is never a pass (06b Rule 22).

## 1. What to measure

| Concern | Metric | Tool (or equivalent for the stack) | Sane default threshold |
|---|---|---|---|
| function | cyclomatic complexity | eslint `complexity` | 20 |
| function | cognitive complexity | eslint `cognitive-complexity` (sonarjs) | 15 |
| function | lines per function | eslint `max-lines-per-function` | 50 |
| function | nesting depth | eslint `max-depth` | 4 |
| function | parameters | eslint `max-params` | 3 |
| module | lines per file | eslint `max-lines` | 300 |
| module | duplication | jscpd | 5% (min 5 lines / 50 tokens) |
| module | circular imports | madge `--circular` | any cycle = fail |
| supply chain | dependency vulnerabilities | `npm audit` / osv-scanner | warn (high/critical fails) |
| secrets | secrets in repo | gitleaks | warn (any finding fails) |

Metrics for languages the project does not use are skipped — and the skip is
reported, not hidden. Tools are invoked via `npx --no-install` or the project's own
devDependencies; a check that requires installing something mid-run says so instead
of pretending it ran.

**Shallow pass-through modules** (06c Rule 1) are a judgment call, not a metric —
surface them in review, never automate a verdict on them.

**Model checks** (ownership, cascade discipline) live in
[06j-data-model.md](06j-data-model.md) — the enforcement there is the ownership
declaration plus the invariant/non-effect tests, not a scanner.

## 2. How to run

Run the applicable tools as part of Phase 6 verification (or wire them into the
project's lint/CI if it has one), and put the actual results in the delivery report:

- every metric that ran, with its result;
- every metric skipped (tool unavailable, level not applicable), with the reason;
- nothing presented as passed that was not run.

## 3. Rules

1. **Run them before delivery** (large work). A failing finding is fixed, or
   accepted with a written reason — never ignored.
2. **Fix the cause, not the threshold.** Raising a threshold requires a written
   justification; silently raising it to make a finding disappear is a violation of
   06c Rule 1.
3. **The checks are a floor, not a ceiling.** Passing thresholds does not mean the
   code is good — 06c rules still apply.
4. **Never skip a check to ship.** If a metric is genuinely inapplicable, say so
   with the reason in the delivery report — do not quietly drop it.
5. **Supply chain & secrets:** `npm audit` and a secrets scan run before delivery
   and again before every release (`references/07-release.md`) — a vulnerability
   discovered after the last run must not ship. See `references/06h-security.md`.
