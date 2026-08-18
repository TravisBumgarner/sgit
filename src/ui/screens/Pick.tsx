import { Box, Text, useApp, useInput } from 'ink'
import type React from 'react'
import { useMemo, useState } from 'react'
import { statWidths } from '../../git/diffstat.js'
import { filterAndSort, relativeTime, type SortMode, type StackRow } from '../../stacks/rows.js'
import { emptyRouting, routingId } from '../../store/schema.js'
import { readRouting, writeRouting } from '../../store/store.js'

type Props = {
  repo: string
  rows: StackRow[]
  onOpen: (row: StackRow) => void
  onBack: () => void
  onChanged: () => void
}

/** Searchable, sortable list of the repo's stacks, with soft delete. */
export const Pick: React.FC<Props> = ({ repo, rows, onOpen, onBack, onChanged }) => {
  const { exit } = useApp()
  const [query, setQuery] = useState('')
  const [searching, setSearching] = useState(false)
  const [sort, setSort] = useState<SortMode>('recent')
  const [showArchived, setShowArchived] = useState(false)
  const [cursor, setCursor] = useState(0)
  const [note, setNote] = useState<string | null>(null)

  const visible = useMemo(
    () => filterAndSort(rows, query, sort, showArchived),
    [rows, query, sort, showArchived],
  )

  const selected = visible[Math.min(cursor, visible.length - 1)]

  // Fixed widths across every visible row so the counts form clean columns.
  const width = useMemo(() => statWidths(visible.map((row) => row.stat)), [visible])
  const nameWidth = useMemo(
    () => Math.max(1, ...visible.map((row) => row.bottom.length)),
    [visible],
  )

  const toggleArchived = async () => {
    if (!selected) return
    const id = routingId(repo, selected.bottom)
    const existing = (await readRouting(id)) ?? emptyRouting(repo, selected.trunk, selected.bottom)
    await writeRouting({ ...existing, archived: !existing.archived })
    setNote(`${selected.bottom} ${existing.archived ? 'restored' : 'archived'}`)
    onChanged()
  }

  useInput((input, key) => {
    if (searching) {
      if (key.return || key.escape) return setSearching(false)
      if (key.backspace || key.delete) return setQuery((q) => q.slice(0, -1))
      if (input && !key.ctrl && !key.meta) return setQuery((q) => q + input)
      return
    }

    if (input === 'q') return exit()
    if (key.escape) return onBack()
    if (input === '/') {
      setNote(null)
      return setSearching(true)
    }
    if (key.upArrow) return setCursor((c) => Math.max(0, c - 1))
    if (key.downArrow) return setCursor((c) => Math.min(visible.length - 1, c + 1))
    if (key.return && selected) return onOpen(selected)
    if (input === 's') return setSort((current) => (current === 'recent' ? 'name' : 'recent'))
    if (input === 'a') return void toggleArchived()
    if (input === 'h') return setShowArchived((current) => !current)
  })

  return (
    <Box flexDirection="column">
      <Box gap={2} marginBottom={1}>
        <Text bold>stacks</Text>
        <Text dimColor>{repo}</Text>
        <Text dimColor>sorted by {sort === 'recent' ? 'last commit' : 'name'}</Text>
        {showArchived ? <Text dimColor>archived shown</Text> : null}
      </Box>

      <Box marginBottom={1} gap={1}>
        <Text dimColor>search</Text>
        {searching ? (
          <Text>
            {query}
            <Text inverse> </Text>
          </Text>
        ) : (
          <Text dimColor>{query || '(press / to search)'}</Text>
        )}
      </Box>

      {visible.length === 0 ? (
        <Text dimColor>{query ? `nothing matches "${query}"` : 'no stacks to show'}</Text>
      ) : (
        visible.map((row, index) => {
          const active = index === Math.min(cursor, visible.length - 1)
          return (
            <Box key={row.bottom} gap={1}>
              <Text>{active ? '›' : ' '}</Text>
              <Text bold={active} dimColor={!active}>
                {row.bottom.padEnd(nameWidth)}
              </Text>
              <Text dimColor>{String(row.branches.length).padStart(2)}L</Text>
              <Text dimColor>{String(row.stat.files).padStart(width.files)}f</Text>
              <Text dimColor>+{String(row.stat.added).padStart(width.added)}</Text>
              <Text dimColor>-{String(row.stat.removed).padStart(width.removed)}</Text>
              <Text dimColor>{relativeTime(row.lastActivity).padStart(8)}</Text>
              {row.isCurrent ? <Text dimColor>current</Text> : null}
              {row.archived ? <Text dimColor>archived</Text> : null}
            </Box>
          )
        })
      )}

      <Box marginTop={1} flexDirection="column">
        <Text dimColor>{'─'.repeat(58)}</Text>
        {note ? <Text>{note}</Text> : null}
        <Text dimColor>
          ↑↓ · enter details · / search · s sort · a archive · h show archived · esc back
        </Text>
      </Box>
    </Box>
  )
}
