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
    const failure = error as { stderr?: string }
    if (/no stack|not.*stack/i.test(failure.stderr ?? '')) throw new NoStackError()
    throw new Error(`gh stack view failed: ${(failure.stderr ?? (error as Error).message).trim()}`)
  }

  return ghStackSchema.parse(JSON.parse(stdout))
}

/** Hand the cascading rebase back to the tool that owns it. */
export const ghStackSync = async (cwd: string): Promise<string> => {
  const { stdout } = await execa('gh', ['stack', 'sync'], { cwd })
  return stdout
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
