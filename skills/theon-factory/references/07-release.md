# Release Checklist

> **Read when:** before any commit, push, publish or deploy. Phase 7 in
> SKILL.md (independent review, sync, archive) does not include any of these
> actions — a change closes without touching the outside world; releasing is a
> separate, explicitly authorized activity.

## The authorization rule

**Commit, push, publish and deploy are each the user's explicit decision.** The
factory prepares everything and stops at the action that changes the outside
world; nothing is committed, pushed, published or deployed without the user's
explicit "yes" for that action in this flow. There is no config that pre-authorizes
any of them — a policy file or a "when the suite is green, publish" rule is not a
substitute for the user saying go.

Separate actions, separate approvals: a "commit" yes is not a "push" yes; a
"publish" yes is not a "deploy" yes. State exactly what you are about to do
(`git commit …`, `git push …`, `npm publish`, deploy to X) and wait for the
explicit authorization for that action.

## When release applies

- npm packages (libraries, tools)
- GitHub releases
- Deployed applications
- NOT for internal-only experiments the user keeps local

## Steps (prepare first, act only on authorization)

1. **Verify first** (mandatory, before any versioning):
   - typecheck / build passes
   - test suite green — full run, not a subset (06b Rule 9)
   - every long-running verification command ran under an explicit `timeout` with
     a stated expected duration (06b Rule 14) — no unbounded waits
   - **re-run the dependency/security check:** `npm audit` (or osv-scanner) +
     secrets scan — a vulnerability discovered after the last run must not ship.
     The check is re-run **every release**, not just when dependencies change
     (06e, 06h).
2. **Version bump** — semantic versioning:
   - `patch` (0.1.0 → 0.1.1): bug fixes
   - `minor` (0.1.0 → 0.2.0): new features, backward compatible
   - `major` (1.0.0): breaking changes
3. **CHANGELOG by project convention** — record the changes the way **this
   project** records them: its existing CHANGELOG sections and format, its
   release-notes convention, or the changelog file it maintains. Describe each
   change specifically; no placeholder text. Do not impose a format the project
   does not use.
4. **Tag** — `git tag vX.Y.Z` (only with the user's commit/tag authorization).
5. **Push** — `git push --follow-tags` (only with explicit authorization).
6. **Publish / deploy** — only with explicit authorization:
   - npm: `npm publish` (ensure 2FA token + `npm login` state)
   - GitHub release: via web or `gh release create`
   - deployment: per the project's documented deploy procedure
7. **Test on publish / in production — ALWAYS, if applicable** (mandatory, not
   optional):
   - **Package:** install it **clean-room from the registry** (fresh dir, caches
     cleared, explicit version — 06b Rule 5), confirm the installed version is
     the one just published, and confirm the **observable end state** works
     (the tool/skill/extension loads and runs).
   - **Deployed app:** smoke-test in **production** (health endpoint, key user
     journey) — a deploy that breaks prod is not a successful release.
   - **Not applicable** (internal-only experiment, no runtime surface): say so
     explicitly in the report (06b Rule 10).
   - If the published artifact is broken: **fix forward** (new patch), never
     pretend the release succeeded.
   - **The copy you are testing may not be the copy you shipped.** `pi` loads
     extensions once at process start: a session that was already open keeps
     enforcing the *previous* version's behavior no matter what you publish, and
     its messages quote text that no longer exists in the source. Before
     concluding a released fix is broken, confirm which build is loaded —
     compare a string unique to the new release against the behaviour you saw,
     and check the process start time (`ps -o lstart -p <pid>`). `/reload`, or a
     new session, is what picks up the new code. This is the difference between
     "the fix did not work" and "the fix is not running".

## CI/CD offer

After a successful release (or for a new project), **offer** to set up a CI/CD
pipeline for publishing:

- GitHub Actions: test on push → version + publish on tag/release
- Requires the user's secrets (npm token, etc.) — never invent credentials
- Keep it minimal: test job + publish job, gated on tags

## Hygiene rules

- No auto-publish — every publish and deploy is explicitly authorized, every time
- Describe changes specifically in the changelog (no placeholders)
- The version in package.json, the git tag, and the published release must match
- If publishing fails partway, fix forward; never publish a second version with the same number
- **Test on publish / in production, if applicable — always** (step 7)
- **Never diagnose a released change from a session that predates the release** —
  confirm the loaded build first (step 7)
