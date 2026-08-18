import { listGhStacks } from '../gh/stack.js'
import { type DiffStat, diffStat, EMPTY_STAT } from '../git/diffstat.js'
import { git } from '../git/exec.js'
import { routingId } from '../store/schema.js'
import { readRouting } from '../store/store.js'

export type StackRow = {
  /** Bottom branch — the stack's stable name. */
  bottom: string
  trunk: string
  branches: string[]
  archived: boolean
  /** Newest commit across the stack's branches, ISO. Null if none resolve. */
  lastActivity: string | null
  /** Whole-stack diff: trunk to the top branch. */
  stat: DiffStat
  ruleCount: number
  pinnedCount: number
  isCurrent: boolean
}

export type SortMode = 'recent' | 'name'

const newestCommit = async (branches: string[], root: string): Promise<string | null> => {
  const dates: string[] = []
  for (const branch of branches) {
    try {
      dates.push(await git(['log', '-1', '--format=%cI', branch], root))
    } catch {
      // Branch may have been deleted out from under gh's state file.
    }
  }
  return dates.sort().at(-1) ?? null
}

/** Merge gh's stack list with sgit's stored rules into one displayable row. */
export const buildRows = async (
  repo: string,
  root: string,
  currentBranch: string,
): Promise<StackRow[]> => {
  const stacks = await listGhStacks(root)

  const rows: StackRow[] = []
  for (const stack of stacks) {
    const bottom = stack.branches.at(0)
    if (!bottom) continue

    const routing = await readRouting(routingId(repo, bottom))
    const top = stack.branches.at(-1)
    rows.push({
      bottom,
      trunk: stack.trunk,
      branches: stack.branches,
      archived: routing?.archived ?? false,
      lastActivity: await newestCommit(stack.branches, root),
      stat: top ? await diffStat(stack.trunk, top, root) : EMPTY_STAT,
      ruleCount: Object.values(routing?.rules ?? {}).reduce(
        (total, globs) => total + globs.length,
        0,
      ),
      pinnedCount: Object.keys(routing?.overrides ?? {}).length,
      isCurrent: stack.branches.includes(currentBranch),
    })
  }

  return rows
}

export const filterAndSort = (
  rows: StackRow[],
  query: string,
  sort: SortMode,
  showArchived: boolean,
): StackRow[] => {
  const needle = query.trim().toLowerCase()

  const visible = rows.filter((row) => {
    if (row.archived && !showArchived) return false
    if (!needle) return true
    return row.branches.some((branch) => branch.toLowerCase().includes(needle))
  })

  return visible.sort((a, b) => {
    if (sort === 'name') return a.bottom.localeCompare(b.bottom)
    return (b.lastActivity ?? '').localeCompare(a.lastActivity ?? '')
  })
}

export const relativeTime = (iso: string | null): string => {
  if (!iso) return 'no commits'
  const seconds = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000)
  if (seconds < 3600) return `${Math.round(seconds / 60)}m ago`
  if (seconds < 86400) return `${Math.round(seconds / 3600)}h ago`
  return `${Math.round(seconds / 86400)}d ago`
}
