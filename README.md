# sgit

A react-ink CLI for driving GitHub stacked PRs. Route your changed files across the
layers of a stack, rebuild the branches, and have it remember the stack next time.

## The model

A layer's branch is **rebuilt from scratch** on every sync: one commit, on top of the
layer below it, holding the current content of the files assigned to that layer.

That single decision is what makes the rest work. Moving a file from the backend PR to
the frontend PR is a config change, not history surgery — reassign it and rebuild. The
cost is that you don't keep intermediate commits inside a layer, which for a stacked PR
is usually what you wanted anyway.

Everything runs inside a scratch git worktree, so your working tree is never checked out
from under you. Your uncommitted changes stay where they are and are read as the source
of truth for file content.

## Install

```bash
npm install
npm run build
npm link          # gives you `sgit`
```

## Use

```bash
# once per stack
sgit init --name eng-1234 --base main \
  --layers database:eng-1234-db,backend:eng-1234-be,frontend:eng-1234-fe

# the main screen: route files, rebuild
sgit

# what stacks do I have, and where are their PRs
sgit ls --prs
```

### The routing screen

```
 eng-1234   Three-Insurance/three-agent-portal   base main

 database  eng-1234-db
   ? backend-api/…/0042_add_search_index.py

 backend   eng-1234-be
   ? backend-api/…/search/global_search.py

 unrouted  no rule matched
   M AGENTS.md

 ↑↓ file · ←→ layer · r save rule · s save · c rebuild · q quit
```

`←→` pins the selected file to another layer. `r` turns that pin into a glob rule stored
on the layer, so the next file in that directory routes itself.

## Memory

State lives in `~/.config/sgit/stacks/<owner>__<repo>__<name>.json` — one
file per stack, so two shells on different stacks can't clobber each other. Each record
holds the base branch, the ordered layers with their branches and glob rules, per-file
overrides, and PR numbers once they exist.

Stacks are keyed by the `owner/repo` of your origin remote, so a global install keeps
every repo's stacks separate and `sgit` finds the right one wherever you're standing.

## Layout

| Path | What's in it |
|---|---|
| `src/cli.tsx` | arg parsing, command dispatch |
| `src/store/` | the persistent stack records |
| `src/git/repo.ts` | reading repo state and changed files |
| `src/git/stack.ts` | the rebuild engine and push |
| `src/routing/match.ts` | file → layer resolution |
| `src/gh/cli.ts` | `gh` shell-outs for PR state |
| `src/ui/` | the ink screens |

## Not done yet

- `sgit init` is flags-only; no interactive stack builder.
- Nothing creates or links the PRs — that should shell out to `gh stack`.
- No resume UI for a rebuild that stops on a conflict.
- File granularity only. A file whose changes belong to two layers gets assigned whole.
