# sgit

Route your working-tree changes across the layers of a GitHub stacked PR.

`gh stack` already manages stacks well — ordering, cascading rebase, PR creation and
linking, merges. What it assumes is that you already committed to the right branch.
sgit is the missing step in front of it: you made a mess in one working tree, and this
decides which file belongs to which layer and commits each group onto its branch.

**sgit does not manage the stack.** It never invents branches, never rebases, never
force-pushes. Stack membership and order come from `gh stack view --json` on every run,
so there is exactly one source of truth.

## Requirements

- `gh` 2.90+ with the stack extension: `gh extension install github/gh-stack`
- Node 22+

## Install

```bash
npm install
npm run build
npm link
```

## Use

```bash
sgit
```

Opens on a home screen: open an existing stack, or build a new one. You never type a
`gh` command and never type a branch name twice.

Creating a stack: name it once (`eng-1234`), then type each layer bottom-first. There
is no preset layer set — two layers or nine, named for whatever this change actually
has. The shape is saved on that stack's own record, so coming back later sgit knows it.

```
eng-1234
Type each layer, bottom first. However many this change needs.

└ eng-1234-schema
├ eng-1234-ingest
├ eng-1234-scoring
› eng-1234-dash

enter adds a layer · empty enter creates · backspace edits the last
```

The stack list and the detail view both show diff stats, right-aligned so the counts
read as columns:

```
› eng-7777-schema  5L 14f +4662 -0   0m ago current

whole stack        14f +4662 -0 vs main
eng-7777-schema     6f +  30 -0 no PR vs main
eng-7777-ingest     2f + 240 -0 no PR vs eng-7777-schema
eng-7777-scoring   24f + 960 -0 no PR vs eng-7777-ingest
eng-7777-api        4f +  32 -0 no PR vs eng-7777-scoring
eng-7777-dashboard 14f +4662 -0 no PR vs eng-7777-api
```

```
 eng-1234-db   Three-Insurance/three-agent-portal   trunk main   3 layers
 rerere is off — press R to enable, or you'll re-resolve conflicts every sync

 eng-1234-db
   ? backend-api/…/migrations/0042_add_search_index.py

 eng-1234-be
   ? backend-api/…/search/global_search.py

 eng-1234-fe  current
   M frontend-agent-portal/…/ECSearch.ts

 unrouted  no rule matched
   M AGENTS.md

 ↑↓ file · ←→ branch · r rule · s save · d commit · c commit+sync · q quit
```

`←→` pins the selected file to another branch. `r` turns that pin into a glob rule, so
the next file in that directory routes itself. `d` commits each group onto its branch;
`c` does that and then runs `gh stack sync` to cascade the rebase.

`sgit rules --all` shows the rules stored for every stack. For live stack and PR state,
use `gh stack view` — sgit doesn't duplicate it.

## How the commit step works

Bottom to top, one commit per branch holding only that branch's files.

The branch you're standing on is committed in place, path-scoped, so anything you had
staged for another branch survives. Every other branch is committed from a scratch
worktree, so your working tree is never checked out from under you.

Then it stops. Committing to a lower branch leaves everything above it behind, and
reconciling that is a cascading rebase — `gh stack sync` does that properly, including
switching to `rebase --onto` once a lower PR has merged. Replaying commits is also what
surfaces an upstream change to the same file as a *conflict* rather than silently
overwriting it, which is the whole reason not to hand-roll this.

A `sgit-backup-<timestamp>` tag is written before anything is committed.

### About rerere

`git rerere` records a conflict resolution and replays it the next time the same
conflict appears. That is precisely the situation a stack creates: every sync rebases
every layer above the one that moved, and without rerere you resolve the same conflict
once per layer, forever.

`gh stack init` does **not** enable it (checked against v0.0.8, local and global config
both unset), despite what its docs suggest. sgit shows a warning when it's off and `R`
turns it on for the repo.

## Layout

| Path | What's in it |
|---|---|
| `src/cli.tsx` | arg parsing, command dispatch |
| `src/gh/stack.ts` | reading the stack from `gh stack view --json`, sync, rerere |
| `src/git/repo.ts` | repo identity, changed files, safety snapshot |
| `src/git/distribute.ts` | committing each file group onto its branch |
| `src/routing/match.ts` | file → branch resolution |
| `src/store/` | routing rules only — never stack membership |
| `src/ui/` | the ink screens |

## Not done yet

- The ink screen is typechecked but has not been driven interactively.
- No resume UI when `gh stack sync` stops on a conflict.
- File granularity only. A file whose changes belong to two layers is assigned whole.
- Nothing verifies the post-sync working tree is clean — untested without a live remote.
