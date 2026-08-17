import { execa } from 'execa'

export class GitError extends Error {
  constructor(
    readonly args: string[],
    readonly stderr: string,
  ) {
    super(`git ${args.join(' ')}\n${stderr.trim()}`)
    this.name = 'GitError'
  }
}

export const git = async (args: string[], cwd: string): Promise<string> => {
  try {
    const { stdout } = await execa('git', args, { cwd })
    return stdout
  } catch (error) {
    const failure = error as { stderr?: string; message: string }
    throw new GitError(args, failure.stderr ?? failure.message)
  }
}

/** For probes where failure is an answer, not a problem (does this branch exist?). */
export const gitOk = async (args: string[], cwd: string): Promise<boolean> => {
  try {
    await execa('git', args, { cwd })
    return true
  } catch {
    return false
  }
}

export const lines = (stdout: string): string[] =>
  stdout
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
