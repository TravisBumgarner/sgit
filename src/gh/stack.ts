import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { execa } from 'execa'
import { z } from 'zod'

/**
 * The stack as `gh stack` sees it. This is the single source of truth for which
 * branches are in the stack and in what order — sgit stores routing rules only,
 * never stack membership, so the two can't disagree.
 */
export const ghBranchSchema = z.object({
  name: z.string(),
  base: z.string(),
  isCurrent: z.boolean(),
  isMerged: z.boolean(),
  isQueued: z.boolean(),
  needsRebase: z.boolean(),
})

export const ghStackSchema = z.object({
  trunk: z.string(),
  currentBranch: z.string(),
  /** Ordered bottom to top. */
  branches: z.array(ghBranchSchema),
})

export type GhBranch = z.infer<typeof ghBranchSchema>
export type GhStack = z.infer<typeof ghStackSchema>

export class NoStackError extends Error {
  constructor() {
    super('no stack here — run `gh stack init <branch>...` first')
    this.name = 'NoStackError'
  }
}

export const readGhStack = async (cwd: string): Promise<GhStack> => {
  let stdout: string
  try {
    ;({ stdout } = await execa('gh', ['stack', 'view', '--json'], { cwd }))
  } catch (error) {
    const failure = error as { stderr?: string; stdout?: string }
    // gh reports "not part of a stack" on either stream depending on version.
    const output = `${failure.stderr ?? ''}\n${failure.stdout ?? ''}`
    if (/no stack|not part of a stack/i.test(output)) throw new NoStackError()
    throw new Error(`gh stack view failed: ${(failure.stderr || (error as Error).message).trim()}`)
  }

  return ghStackSchema.parse(JSON.parse(stdout))
}

/**
 * Every stack in this repo, not just the one you're standing on.
 *
 * `gh stack view --json` only reports the current stack and there is no list
 * command, so this reads gh's own state file. Membership still comes from
 * `view` once a stack is selected — this is only used to populate the picker.
 */
const stateFileSchema = z.object({
  schemaVersion: z.number(),
  stacks: z
    .array(
      z.object({
        trunk: z.object({ branch: z.string() }),
        branches: z.array(z.object({ branch: z.string() })),
      }),
    )
    .default([]),
})

export type StackSummary = { trunk: string; branches: string[] }

export const listGhStacks = async (root: string): Promise<StackSummary[]> => {
  try {
    const raw = await readFile(join(root, '.git', 'gh-stack'), 'utf8')
    const parsed = stateFileSchema.parse(JSON.parse(raw))
    return parsed.stacks.map((entry) => ({
      trunk: entry.trunk.branch,
      branches: entry.branches.map((branch) => branch.branch),
    }))
  } catch {
    // No stacks yet, or a schema gh changed under us — the picker just shows "new".
    return []
  }
}

export const ghStackCheckout = async (target: string, cwd: string): Promise<void> => {
  try {
    await execa('gh', ['stack', 'checkout', target], { cwd })
  } catch (error) {
    const failure = error as { stderr?: string }
    throw new Error((failure.stderr || (error as Error).message).trim())
  }
}

/** Create (or adopt) the stack. gh refuses to run without explicit branch names. */
export const ghStackInit = async (branches: string[], cwd: string): Promise<string> => {
  try {
    const { stdout } = await execa('gh', ['stack', 'init', ...branches], { cwd })
    return stdout
  } catch (error) {
    const failure = error as { stderr?: string }
    throw new Error((failure.stderr || (error as Error).message).trim())
  }
}

/** Hand the cascading rebase back to the tool that owns it. */
export const ghStackSync = async (cwd: string): Promise<string> => {
  const { stdout } = await execa('gh', ['stack', 'sync'], { cwd })
  return stdout
}

export type PullRequest = {
  number: number
  title: string
  isDraft: boolean
  headRefName: string
  url: string
}

/** Open PRs keyed by head branch. Empty map when gh can't reach the remote. */
export const pullRequestsFor = async (
  branches: string[],
  cwd: string,
): Promise<Map<string, PullRequest>> => {
  const found = new Map<string, PullRequest>()
  try {
    const { stdout } = await execa(
      'gh',
      [
        'pr',
        'list',
        '--state',
        'all',
        '--limit',
        '100',
        '--json',
        'number,title,isDraft,headRefName,url',
      ],
      { cwd },
    )
    for (const pr of JSON.parse(stdout) as PullRequest[]) {
      if (branches.includes(pr.headRefName) && !found.has(pr.headRefName)) {
        found.set(pr.headRefName, pr)
      }
    }
  } catch {
    // Offline, no remote, or not authenticated — the detail view just shows no PRs.
  }
  return found
}

export const ghAvailable = async (): Promise<boolean> => {
  try {
    await execa('gh', ['stack', '--help'])
    return true
  } catch {
    return false
  }
}

/**
 * rerere is what keeps a cascading rebase from asking you to resolve the same
 * conflict on every layer, every sync. `gh stack init` does not turn it on.
 */
export const rerereEnabled = async (cwd: string): Promise<boolean> => {
  try {
    const { stdout } = await execa('git', ['config', '--get', 'rerere.enabled'], { cwd })
    return stdout.trim() === 'true'
  } catch {
    return false
  }
}

export const enableRerere = async (cwd: string): Promise<void> => {
  await execa('git', ['config', 'rerere.enabled', 'true'], { cwd })
}
