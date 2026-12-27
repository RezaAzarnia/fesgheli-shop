# Git workflow and quality gate

Every change reaches `master` through a pull request. Only the owner approves a merge.

## Rules

1. One branch per phase or fix: `phase-<n>/<topic>`, `fix/<topic>`. CI runs on these names and on every pull request.
2. Merge with **a merge commit**. Squash and rebase give commits new ids, which breaks the checkpoints and the branches stacked on top.
3. No force push, no rewritten history. A branch is deleted only when the owner says so.
4. A phase ends with an annotated tag, `checkpoint/phase-<n>`. Tags are never moved: later repairs get a new name, such as `checkpoint/phase-2-verified`.
5. The pull request follows the [template](../.github/pull_request_template.md). Red, missing or unread checks mean no merge.
6. A finding is fixed, or written down as an accepted risk with the owner's name.

## Stacked branches

When a branch starts from another unmerged branch, its pull request uses that branch as base, so the review shows only its own changes.

- **Every branch is sound on its own**: merge from the bottom up. After each merge, change the base of the next one to `master` and check its diff again.
- **A lower branch is repaired by a higher one**: merge from the top down, each into the branch below it. The lowest branch then holds the repaired whole, CI proves it there, and `master` receives it in one merge. `master` is never in a broken state, every commit and every review stays.

No branch whose own CI or Docker check fails is merged into `master`.

## Quality gate

Six jobs: `secrets`, `static-analysis`, `api`, `storefront`, `docker`, `windows-scripts`. In each one a canary step fails behind a pipe and the next step checks that the failure was seen. `scripts/check-ci.mjs` refuses workflow files that could hide a failure.
To see the whole gate turn red, push an empty commit with `[gate-proof]` in its message to a working branch, then a normal commit.

## Security rules (Semgrep)

Tool by image digest, 121 rules by commit and file name ([rules.txt](../infra/semgrep/rules.txt)): the same commit gives the same result next year. Each scan first proves that it finds a planted fault.
Renew them every three months, and when an advisory names our stack:

1. Clone `github.com/semgrep/semgrep-rules`, run `node infra/semgrep/update.mjs <clone>`; adjust `FILES` in `scan.sh`; for a new tool version change its digest there.
2. Open a pull request with nothing else in it. Read which rule files came and went.
3. New finding: repair it in the same pull request, or write down why it is not one with `// nosemgrep: <rule id>` and the reason.

Before a push: `D:\fesgheli-dev\tools\gitleaks\gitleaks.exe git .` and `node scripts/check-secrets.mjs`. A harmless value gets one line in `.gitleaksignore`, by fingerprint, never by rule or folder.

## After each merge

1. Wait for the CI run of `master` on the merge commit and read its logs. The next merge waits for it.
2. If it is red, stop. Repair with a `fix/` branch, or undo with `git revert -m 1 <merge>` in a pull request.
3. Bring `master` into the open branches with a merge, never a rebase, and run their tests again.

**Exception, 2026-12-27.** By order of the owner, Phases 1.1, 1 and 2 were merged on this PC, without pull requests because GitHub could not be signed in to, and pushed by the owner together. So `237f3ec` was tested here but never by CI on its own; the result `178ac20` was, in run 15. An independent reviewer read the merges afterwards. This is not a precedent. On the same day `fix/post-merge-closure` was merged here with `d540b89`, again by written order of the owner and for the same reason, after CI run 18 on `42591fc`; both have the same files.

**A misplaced tag, 2026-12-27.** `checkpoint/pre-cleanup-20261227` was meant for the state before the cleanup, but stands on `178ac20`, then the head of `master`. The right point is `checkpoint/pre-cleanup-closure-20261227` on `10570c3`. Rule 4 holds: neither is moved.

## Protecting master

[master-ruleset.json](github/master-ruleset.json) can be imported in GitHub: Settings, Rules, Rulesets, New ruleset, Import a ruleset.

| Rule | Value | Reason |
|---|---|---|
| Pull request | Required, merge commits only | Rule 2 |
| Status checks | The six jobs above; branch up to date | `report` only stores logs |
| Approvals | 0 while one person works here | GitHub does not let authors approve their own pull request. Set 1 when a second person joins |
| Conversations | All resolved | |
| Force push, deletion | Blocked | |
| Bypass | Nobody | |

GitHub offers rulesets and branch protection in private repositories only from the Pro plan. On the Free plan these rules are kept by hand.
Import it only after the corrected `ci.yml` is in `master`: a required check that never reports blocks every merge.
