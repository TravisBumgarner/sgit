import { existsSync } from 'node:fs'
import { copyFile, mkdir, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import type { GhStack } from '../gh/stack.js'
import type { Assignment } from '../routing/match.js'
import { git } from './exec.js'
import { currentBranch, safetySnapshot } from './repo.js'

export type BranchPlan = {
  branch: string
  adds: string[]
  deletes: string[]
}

export type DistributeResult = {
  snapshot: string | null
  committed: { branch: string; sha: string; files: number }[]
  empty: string[]
}

/**
 * What would be committed where. One commit per branch, holding only the files
 * routed to it — an ordinary incremental commit on an existing branch, not a
 * rewrite of it, so existing commits keep their SHAs and their review threads.
 */
export const planDistribute = (
  stack: GhStack,
  assignments: Assignment[],
  root: string,
): BranchPlan[] =>
  stack.branches
    .filter((branch) => !branch.isMerged)
    .map((branch) => {
      const owned = assignments.filter((item) => item.branch === branch.name)
      return {
        branch: branch.name,
        adds: owned.filter((item) => existsSync(join(root, item.path))).map((item) => item.path),
        deletes: owned
          .filter((item) => !existsSync(join(root, item.path)))
          .map((item) => item.path),
      }
    })
    .filter((plan) => plan.adds.length + plan.deletes.length > 0)

/**
 * Commit each group of files onto its own branch, bottom to top.
 *
 * Deliberately does NOT rebase. Committing to a lower branch leaves every branch
 * above it behind, and reconciling that is a cascading rebase — which `gh stack
 * sync` already does properly, with `rebase --onto` once a lower PR has merged.
 * Replaying commits is also what surfaces an upstream change to the same file as
 * a conflict instead of silently overwriting it.
 *
 * Every branch but the one you're standing on is committed from a scratch
 * worktree, so your working tree is never disturbed. The branch you *are* on
 * can't be checked out twice, so it's committed in place — path-scoped, which
 * leaves the rest of your index alone.
 */
export const distribute = async (
  stack: GhStack,
  assignments: Assignment[],
  root: string,
  message: (branch: string) => string,
): Promise<DistributeResult> => {
  const plans = planDistribute(stack, assignments, root)
  if (plans.length === 0) return { snapshot: null, committed: [], empty: [] }

  const snapshot = await safetySnapshot(root)
  const checkedOut = await currentBranch(root)
  const needsScratch = plans.some((plan) => plan.branch !== checkedOut)

  const scratch = join(tmpdir(), `sgit-${process.pid}-${Date.now()}`)
  if (needsScratch) await git(['worktree', 'add', '--detach', scratch, stack.trunk], root)

  const committed: DistributeResult['committed'] = []
  const empty: string[] = []

  try {
    for (const plan of plans) {
      const touched = [...plan.adds, ...plan.deletes]

      if (plan.branch === checkedOut) {
        await git(['add', '--all', '--', ...touched], root)
        // `commit -- <paths>` ignores the rest of the index, so anything the
        // user had staged for another branch survives untouched.
        const staged = await git(['diff', '--cached', '--name-only', '--', ...touched], root)
        if (!staged) {
          empty.push(plan.branch)
          continue
        }
        await git(['commit', '-m', message(plan.branch), '--', ...touched], root)
        committed.push({
          branch: plan.branch,
          sha: await git(['rev-parse', '--short', 'HEAD'], root),
          files: touched.length,
        })
        continue
      }

      await git(['checkout', plan.branch], scratch)

      for (const path of plan.adds) {
        const destination = join(scratch, path)
        await mkdir(dirname(destination), { recursive: true })
        await copyFile(join(root, path), destination)
      }
      for (const path of plan.deletes) {
        await rm(join(scratch, path), { force: true })
      }

      await git(['add', '--all', '--', ...touched], scratch)

      // The branch may already carry identical content from an earlier run.
      if (!(await git(['status', '--porcelain'], scratch))) {
        empty.push(plan.branch)
        continue
      }

      await git(['commit', '-m', message(plan.branch)], scratch)
      committed.push({
        branch: plan.branch,
        sha: await git(['rev-parse', '--short', 'HEAD'], scratch),
        files: touched.length,
      })
    }
  } finally {
    if (needsScratch) {
      await git(['worktree', 'remove', '--force', scratch], root).catch(() => undefined)
    }
  }

  return { snapshot, committed, empty }
}
