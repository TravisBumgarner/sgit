import { existsSync } from 'node:fs'
import { copyFile, mkdir, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import type { Assignment } from '../routing/match.js'
import type { Stack } from '../store/schema.js'
import { git } from './exec.js'
import { safetySnapshot } from './repo.js'

export type LayerPlan = {
  layer: string
  branch: string
  parent: string
  adds: string[]
  deletes: string[]
}

export type RebuildResult = {
  snapshot: string | null
  committed: { branch: string; sha: string; files: number }[]
  skipped: string[]
}

/**
 * What a rebuild would do, without touching anything.
 *
 * Each layer is rebuilt as a single commit on top of the layer below it, holding
 * the current content of the files assigned to it. That is what makes moving a
 * file between layers a config change rather than a history rewrite.
 */
export const planRebuild = (stack: Stack, assignments: Assignment[], root: string): LayerPlan[] => {
  let parent = stack.base

  return stack.layers.map((layer) => {
    const owned = assignments.filter((item) => item.layer === layer.name)
    const plan: LayerPlan = {
      layer: layer.name,
      branch: layer.branch,
      parent,
      adds: owned.filter((item) => existsSync(join(root, item.path))).map((item) => item.path),
      deletes: owned.filter((item) => !existsSync(join(root, item.path))).map((item) => item.path),
    }
    parent = layer.branch
    return plan
  })
}

/**
 * Rebuild every layer branch from the bottom up.
 *
 * Runs entirely inside a scratch worktree so the caller's working tree is never
 * checked out from under them — their uncommitted changes stay exactly where they
 * are, and are read as the source of truth for file content.
 */
export const rebuild = async (
  stack: Stack,
  assignments: Assignment[],
  root: string,
): Promise<RebuildResult> => {
  const snapshot = await safetySnapshot(root)
  const scratch = join(tmpdir(), `sgit-${process.pid}-${Date.now()}`)
  const plans = planRebuild(stack, assignments, root)

  await git(['worktree', 'add', '--detach', scratch, stack.base], root)

  const committed: RebuildResult['committed'] = []
  const skipped: string[] = []

  try {
    for (const plan of plans) {
      await git(['checkout', '-B', plan.branch, plan.parent], scratch)

      for (const path of plan.adds) {
        const destination = join(scratch, path)
        await mkdir(dirname(destination), { recursive: true })
        await copyFile(join(root, path), destination)
      }

      for (const path of plan.deletes) {
        await rm(join(scratch, path), { force: true })
      }

      const touched = [...plan.adds, ...plan.deletes]
      if (touched.length > 0) await git(['add', '--all', '--', ...touched], scratch)

      const dirty = await git(['status', '--porcelain'], scratch)
      if (!dirty) {
        skipped.push(plan.branch)
        continue
      }

      await git(['commit', '-m', `${stack.name}: ${plan.layer}`], scratch)
      committed.push({
        branch: plan.branch,
        sha: await git(['rev-parse', '--short', 'HEAD'], scratch),
        files: touched.length,
      })
    }
  } finally {
    await git(['worktree', 'remove', '--force', scratch], root).catch(() => undefined)
  }

  return { snapshot, committed, skipped }
}

/** Force-push every layer branch, bottom up, with lease protection. */
export const pushStack = async (stack: Stack, root: string): Promise<string[]> => {
  const pushed: string[] = []
  for (const layer of stack.layers) {
    await git(['push', '--force-with-lease', '-u', 'origin', layer.branch], root)
    pushed.push(layer.branch)
  }
  return pushed
}
