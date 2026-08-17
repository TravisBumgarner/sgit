import { execa } from 'execa'
import type { Stack } from '../store/schema.js'

export type PullRequest = {
  number: number
  title: string
  state: string
  isDraft: boolean
  headRefName: string
  baseRefName: string
  url: string
}

const gh = async (args: string[], cwd: string): Promise<string> => {
  const { stdout } = await execa('gh', args, { cwd })
  return stdout
}

export const ghAvailable = async (): Promise<boolean> => {
  try {
    await execa('gh', ['--version'])
    return true
  } catch {
    return false
  }
}

/** The open PR for each layer branch, or null where none exists yet. */
export const pullRequestsFor = async (
  stack: Stack,
  cwd: string,
): Promise<Map<string, PullRequest | null>> => {
  const found = new Map<string, PullRequest | null>()

  const raw = await gh(
    [
      'pr',
      'list',
      '--state',
      'open',
      '--limit',
      '100',
      '--json',
      'number,title,state,isDraft,headRefName,baseRefName,url',
    ],
    cwd,
  )

  const all = JSON.parse(raw) as PullRequest[]
  for (const layer of stack.layers) {
    found.set(layer.branch, all.find((pr) => pr.headRefName === layer.branch) ?? null)
  }

  return found
}

/** Files a PR touches — used to reconcile stored assignments against reality. */
export const filesInPullRequest = async (number: number, cwd: string): Promise<string[]> => {
  const raw = await gh(['pr', 'view', String(number), '--json', 'files'], cwd)
  const parsed = JSON.parse(raw) as { files: { path: string }[] }
  return parsed.files.map((file) => file.path)
}
