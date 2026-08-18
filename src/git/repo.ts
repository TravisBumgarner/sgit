import { git, gitOk, lines } from './exec.js'

export type FileChange = {
  /** Repo-relative path. */
  path: string
  /** Single-letter git status: A added, M modified, D deleted, R renamed, ? untracked. */
  status: string
}

export const repoRoot = async (cwd: string): Promise<string> =>
  git(['rev-parse', '--show-toplevel'], cwd)

export const currentBranch = async (cwd: string): Promise<string> =>
  git(['rev-parse', '--abbrev-ref', 'HEAD'], cwd)

export const branchExists = (branch: string, cwd: string): Promise<boolean> =>
  gitOk(['rev-parse', '--verify', '--quiet', `refs/heads/${branch}`], cwd)

/** The repo's default branch, for when no stack exists yet to name a trunk. */
export const defaultBranch = async (cwd: string): Promise<string> => {
  try {
    return (await git(['symbolic-ref', '--short', 'refs/remotes/origin/HEAD'], cwd)).replace(
      /^origin\//,
      '',
    )
  } catch {
    return (await branchExists('main', cwd)) ? 'main' : 'master'
  }
}

/** `owner/repo` from the origin remote, for both https and ssh remotes. */
export const repoSlug = async (cwd: string): Promise<string> => {
  const url = await git(['remote', 'get-url', 'origin'], cwd)
  const match = url.match(/[:/]([^/:]+\/[^/]+?)(?:\.git)?$/)
  if (!match?.[1]) throw new Error(`Could not read owner/repo from origin remote: ${url}`)
  return match[1]
}

/**
 * Everything that differs from `base` — committed on this branch *and* sitting
 * uncommitted in the tree. Routing treats both the same way, because a file's
 * destination doesn't depend on whether you've committed it yet.
 */
export const changedFiles = async (base: string, cwd: string): Promise<FileChange[]> => {
  const merged = new Map<string, string>()

  for (const line of lines(await git(['diff', '--name-status', `${base}...HEAD`], cwd))) {
    const [status, ...rest] = line.split('\t')
    const path = rest.at(-1)
    if (status && path) merged.set(path, status[0] ?? 'M')
  }

  // `-uall` matters: the default collapses untracked files into a bare directory
  // entry, which would route and copy `backend/` instead of the files inside it.
  //
  // These lines are column-positional (`XY path`) and must not be trimmed — an
  // unstaged edit arrives as ` M path`, and trimming shifts the path by one char.
  for (const line of (await git(['status', '--porcelain=v1', '-uall'], cwd)).split('\n')) {
    if (!line) continue
    const code = line.slice(0, 2).trim()
    const path = line.slice(3).split(' -> ').at(-1)
    if (path) merged.set(path, code === '??' ? '?' : (code[0] ?? 'M'))
  }

  return [...merged.entries()]
    .map(([path, status]) => ({ path, status }))
    .sort((a, b) => a.path.localeCompare(b.path))
}

export const isDirty = async (cwd: string): Promise<boolean> =>
  (await git(['status', '--porcelain'], cwd)).length > 0

/**
 * A recoverable snapshot before anything destructive. Returns a commit SHA that
 * holds the current working tree; `git stash apply <sha>` brings it back.
 */
export const safetySnapshot = async (cwd: string): Promise<string | null> => {
  const sha = await git(['stash', 'create', 'sgit safety snapshot'], cwd)
  if (!sha) return null
  await git(['tag', `sgit-backup-${Date.now()}`, sha], cwd)
  return sha
}
