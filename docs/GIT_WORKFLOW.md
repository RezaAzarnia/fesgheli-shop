# Git workflow and quality gate

Every change reaches `master` through a pull request. Only the owner approves a merge.

## Rules

1. One branch per phase or fix: `phase-<n>/<topic>`, `fix/<topic>`. CI runs on these names and on every pull request.
2. Merge with **a merge commit**. Squash and rebase give commits new ids, which breaks the checkpoints and the branches stacked on top.
3. No force push, no rewritten history. A branch is deleted only when the owner says so.
4. A phase ends with an annotated tag, `checkpoint/phase-<n>`. Tags are never moved.
5. The pull request follows the [template](../.github/pull_request_template.md). Red, missing or unread checks mean no merge.
6. A finding is fixed, or written down as an accepted risk with the owner's name.

## Stacked branches

When a branch starts from another unmerged branch, its pull request uses that branch as base, so the review shows only its own changes. After the lower one is merged, change the base to `master`, then check the diff again. Merge from the bottom up.

## After each merge

1. Wait for the CI run of `master` on the merge commit and read its logs. The next merge waits for it.
2. If it is red, stop. Repair with a `fix/` branch, or undo with `git revert -m 1 <merge>` in a pull request.
3. Bring `master` into the open branches with a merge, never a rebase, and run their tests again.

## Protecting master

[master-ruleset.json](github/master-ruleset.json) can be imported in GitHub: Settings, Rules, Rulesets, New ruleset, Import a ruleset.

| Rule | Value | Reason |
|---|---|---|
| Pull request | Required, merge commits only | Rule 2 |
| Status checks | `secrets`, `static-analysis`, `api`, `storefront`, `docker`; branch up to date | The CI jobs. `report` only stores logs |
| Approvals | 0 while one person works here | GitHub does not let authors approve their own pull request. Set 1 when a second person joins |
| Conversations | All resolved | |
| Force push, deletion | Blocked | |
| Bypass | Nobody | |

GitHub offers rulesets and branch protection in private repositories only from the Pro plan. On the Free plan these rules are kept by hand.
Import it only after the corrected `ci.yml` is in `master`: a required check that never reports blocks every merge.
