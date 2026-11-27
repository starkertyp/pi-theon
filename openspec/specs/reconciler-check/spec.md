# Spec: reconciler-check

## Purpose

The `reconciler-check` capability defines the advisory classifier check the orchestrator runs before making a final success claim about a completed worker or reviewer run. The check runs through the fixed `theon_classifier` helper tool registered by the extension: it is opt-in, active only when the classifier is enabled by valid `theon.classifier` configuration and Theon is on, uses exactly the configured model, and returns typed `skipped`/`error` results instead of falling back to another model or aborting the phase. The normal evidence-based reconciliation of run reports remains mandatory in every case; this check never replaces it.

## Requirements

### Requirement: Reconciliation gate before success claims

The orchestrator SHALL run a classifier check before making any final success claim about a completed worker or reviewer run, but only when the classifier is enabled by valid `theon.classifier` configuration. When the classifier is disabled, no classifier check is run and the orchestrator reconciles without it.

#### Scenario: Worker run completes

- **WHEN** the classifier is enabled, a worker run completes, and the orchestrator intends to state that the work succeeded
- **THEN** the orchestrator MUST first call the fixed `theon_classifier` tool once with exactly the three evidence fields (`acceptance_criteria`, `worker_report`, `diff_validation_summary`), before making the success claim.

#### Scenario: Reviewer run completes

- **WHEN** the classifier is enabled, a reviewer run completes, and the orchestrator intends to claim the reviewed change is accepted
- **THEN** the orchestrator MUST first run the classifier check with the configured model on the reviewer's findings against the same brief-derived criteria and actual evidence.

#### Scenario: Classifier disabled

- **WHEN** the classifier is disabled (no `theon.classifier` key, `false`, or invalid configuration) and a worker or reviewer run completes
- **THEN** the orchestrator MUST NOT run a classifier check and MUST reconcile using its normal evidence-based reconciliation.

### Requirement: Exact configured classifier model

When the classifier is enabled, the `theon_classifier` helper SHALL itself build the classifier state and questions and SHALL resolve exactly the configured provider and model via the model registry (`getModelOfType("classifier", provider, model)`), then classify with that model. The orchestrator MUST NOT construct classifier state or questions, call classifier APIs directly, or pick a different, auto-selected, or substitute model for the configured one.

#### Scenario: Configured model resolves

- **WHEN** the classifier is enabled and the helper resolves the configured model via `getModelOfType("classifier", provider, model)`
- **THEN** the classifier check runs with exactly that model and no other model is enumerated or used.

#### Scenario: No substitution

- **WHEN** the configured model is not resolvable or not available
- **THEN** no other model is used for the check; the outcome is handled per "Typed skipped and error results".

### Requirement: Typed skipped and error results

The `theon_classifier` tool SHALL return a typed result instead of throwing on environmental problems. Status `skipped` (not an error) covers: Theon off, no `theon.classifier` configuration, an invalid configuration value, a configured model unavailable in the session, and a host runtime that does not expose the classifier model API; each skip carries the reason. Status `error` (with `isError: true` and `stopReason`/`errorMessage` in the details) covers: failed model resolution, a `classify` call that throws or ends with a `stopReason` other than `stop`, and a response without a valid met/gap answer for every criterion. For both statuses the orchestrator SHALL visibly report the returned reason in the final response, MUST NOT fall back to another model, MUST NOT abort the phase, MUST NOT mutate persisted configuration, and MUST NOT permanently disable the classifier; both are treated as "no finding" and never as a hard failure of the phase. The next eligible check MAY retry with the same configured model.

#### Scenario: Skipped check

- **WHEN** the tool returns `skipped` (Theon off, not configured, invalid configuration, configured model unavailable, or classifier model API not exposed)
- **THEN** the orchestrator reports the skip visibly with the returned reason, continues with its normal reconciliation, and changes no configuration.

#### Scenario: Failed check

- **WHEN** the tool returns `error` (model resolution failure, provider failure via thrown call or non-`stop` `stopReason`/`errorMessage`, or a malformed response without a valid met/gap answer)
- **THEN** the orchestrator reports the failed check visibly with the returned reason and `stopReason`/`errorMessage` and treats it as "no finding", never as a hard failure of the phase.

#### Scenario: Tool unavailable in the session

- **WHEN** `theon_classifier` is not available in the session (for example classifier not configured or Theon off)
- **THEN** the orchestrator reports the skipped check visibly and continues with its normal reconciliation.

#### Scenario: Retry on the next eligible check

- **WHEN** a check was skipped and the next trigger occurs (before a final success claim after a subsequent worker/reviewer run)
- **THEN** the orchestrator MAY run the check again with the same configured model; the earlier skip did not permanently disable it.

### Requirement: Classifier input contract

The `theon_classifier` tool SHALL take exactly three required nonempty string fields built from the existing brief contract, with no new structures and no additional properties; empty fields MUST be rejected by the tool.

#### Scenario: Assembling the check

- **WHEN** the orchestrator runs the classifier check
- **THEN** the input MUST contain:
  - `acceptance_criteria`: the brief's acceptance criteria, expected evidence and validation commands (verbatim from the brief);
  - `worker_report`: the worker or reviewer completion summary;
  - `diff_validation_summary`: the orchestrator's own reading of the real diff and actual validation results;
- **AND** the helper MUST build the classifier state from these three fields and one typed met/gap choice question per acceptance criterion; a `gap` answer MUST become a gap naming that criterion and the missing evidence;
- **AND** the expected output shape for a successful check MUST be `status: "ok"` with `{ "complete": boolean, "gaps": string[] }` where each gap names the unmet criterion and the missing evidence.

### Requirement: Advisory treatment of findings

Classifier findings SHALL be advisory: non-binding inputs the orchestrator must explicitly resolve, never an automatic gate.

#### Scenario: Gaps reported

- **WHEN** the tool returns `status: "ok"` with `complete: false` and one or more gaps
- **THEN** for each gap the orchestrator MUST either route corrections back through worker, record a justified override, or accept the result with an explicit explanation — and only then may the success claim be made.

#### Scenario: Check passes

- **WHEN** the tool returns `status: "ok"` with `complete: true` and no gaps
- **THEN** the orchestrator may proceed to the success claim as it would after its own reconciliation.

#### Scenario: Classifier call fails

- **WHEN** the tool returns `error` for the check
- **THEN** the orchestrator MUST treat it as "no finding" and continue with its normal reconciliation, never as a hard failure of the phase.