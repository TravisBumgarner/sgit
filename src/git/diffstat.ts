import { git } from './exec.js'

export type DiffStat = {
  files: number
  added: number
  removed: number
}

export const EMPTY_STAT: DiffStat = { files: 0, added: 0, removed: 0 }

/**
 * Line and file counts for a range. Binary files report `-` for both counts in
 * numstat; they still count as a changed file but contribute no lines.
 */
export const diffStat = async (from: string, to: string, root: string): Promise<DiffStat> => {
  let raw: string
  try {
    raw = await git(['diff', '--numstat', `${from}...${to}`], root)
  } catch {
    return EMPTY_STAT
  }

  return raw
    .split('\n')
    .filter(Boolean)
    .reduce<DiffStat>((total, line) => {
      const [added, removed] = line.split('\t')
      return {
        files: total.files + 1,
        added: total.added + (Number.parseInt(added ?? '', 10) || 0),
        removed: total.removed + (Number.parseInt(removed ?? '', 10) || 0),
      }
    }, EMPTY_STAT)
}

/** File paths plus the stat, in one pass, for the detail view. */
export const diffStatWithFiles = async (
  from: string,
  to: string,
  root: string,
): Promise<DiffStat & { paths: string[] }> => {
  let raw: string
  try {
    raw = await git(['diff', '--numstat', `${from}...${to}`], root)
  } catch {
    return { ...EMPTY_STAT, paths: [] }
  }

  const paths: string[] = []
  let added = 0
  let removed = 0

  for (const line of raw.split('\n').filter(Boolean)) {
    const [plus, minus, ...rest] = line.split('\t')
    const path = rest.join('\t')
    if (path) paths.push(path)
    added += Number.parseInt(plus ?? '', 10) || 0
    removed += Number.parseInt(minus ?? '', 10) || 0
  }

  return { files: paths.length, added, removed, paths }
}

/** Column widths wide enough for every row, so the numbers line up vertically. */
export const statWidths = (
  stats: DiffStat[],
): { files: number; added: number; removed: number } => ({
  files: Math.max(1, ...stats.map((stat) => String(stat.files).length)),
  added: Math.max(1, ...stats.map((stat) => String(stat.added).length)),
  removed: Math.max(1, ...stats.map((stat) => String(stat.removed).length)),
})
