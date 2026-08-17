import { Box, Text, useApp, useInput } from 'ink'
import type React from 'react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { changedFiles, type FileChange } from '../../git/repo.js'
import { rebuild } from '../../git/stack.js'
import { type Assignment, assignAll, suggestRule } from '../../routing/match.js'
import type { Stack } from '../../store/schema.js'
import { writeStack } from '../../store/store.js'
import { Header } from '../components/Header.js'

type Row = { kind: 'layer'; name: string; branch: string } | { kind: 'file'; item: Assignment }

type Props = { stack: Stack; root: string }

export const Route: React.FC<Props> = ({ stack: initial, root }) => {
  const { exit } = useApp()
  const [stack, setStack] = useState<Stack>(initial)
  const [files, setFiles] = useState<FileChange[] | null>(null)
  const [cursor, setCursor] = useState(0)
  const [dirty, setDirty] = useState(false)
  const [status, setStatus] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    changedFiles(stack.base, root)
      .then(setFiles)
      .catch((error: Error) => setStatus(error.message))
  }, [stack.base, root])

  const assignments = useMemo(() => assignAll(files ?? [], stack), [files, stack])

  const rows = useMemo<Row[]>(() => {
    const built: Row[] = []
    for (const layer of stack.layers) {
      built.push({ kind: 'layer', name: layer.name, branch: layer.branch })
      for (const item of assignments.filter((a) => a.layer === layer.name)) {
        built.push({ kind: 'file', item })
      }
    }
    const unrouted = assignments.filter((a) => a.layer === null)
    if (unrouted.length > 0) {
      built.push({ kind: 'layer', name: 'unrouted', branch: 'no rule matched' })
      for (const item of unrouted) built.push({ kind: 'file', item })
    }
    return built
  }, [assignments, stack.layers])

  const fileRows = useMemo(
    () => rows.filter((row): row is Row & { kind: 'file' } => row.kind === 'file'),
    [rows],
  )
  const selected = fileRows[cursor]?.item

  const moveSelected = useCallback(
    (direction: -1 | 1) => {
      if (!selected) return
      const names = stack.layers.map((layer) => layer.name)
      const at = selected.layer ? names.indexOf(selected.layer) : -1
      const next = names[Math.max(0, Math.min(names.length - 1, at + direction))]
      if (!next || next === selected.layer) return
      setStack((current) => ({
        ...current,
        overrides: { ...current.overrides, [selected.path]: next },
      }))
      setDirty(true)
      setStatus(`${selected.path} → ${next}`)
    },
    [selected, stack.layers],
  )

  const saveRule = useCallback(() => {
    if (!selected?.layer) return
    const rule = suggestRule(selected.path)
    setStack((current) => ({
      ...current,
      layers: current.layers.map((layer) =>
        layer.name === selected.layer && !layer.match.includes(rule)
          ? { ...layer, match: [...layer.match, rule] }
          : layer,
      ),
    }))
    setDirty(true)
    setStatus(`rule ${rule} → ${selected.layer}`)
  }, [selected])

  const persist = useCallback(async () => {
    const saved = await writeStack(stack)
    setStack(saved)
    setDirty(false)
    setStatus('saved')
  }, [stack])

  const runRebuild = useCallback(async () => {
    setBusy(true)
    setStatus('rebuilding…')
    try {
      await writeStack(stack)
      const result = await rebuild(stack, assignments, root)
      setDirty(false)
      setStatus(
        `rebuilt ${result.committed.map((c) => `${c.branch}@${c.sha}`).join(' · ') || 'nothing'}` +
          (result.snapshot ? ` · backup ${result.snapshot.slice(0, 7)}` : ''),
      )
    } catch (error) {
      setStatus((error as Error).message.split('\n')[0] ?? 'rebuild failed')
    } finally {
      setBusy(false)
    }
  }, [stack, assignments, root])

  useInput((input, key) => {
    if (busy) return
    if (input === 'q' || key.escape) return exit()
    if (key.upArrow) return setCursor((c) => Math.max(0, c - 1))
    if (key.downArrow) return setCursor((c) => Math.min(fileRows.length - 1, c + 1))
    if (key.leftArrow) return moveSelected(-1)
    if (key.rightArrow) return moveSelected(1)
    if (input === 'r') return saveRule()
    if (input === 's') return void persist()
    if (input === 'c') return void runRebuild()
  })

  if (!files) return <Text dimColor>reading working tree…</Text>

  let fileIndex = -1

  return (
    <Box flexDirection="column">
      <Header stack={stack} dirty={dirty} />

      {rows.length === 0 ? (
        <Text dimColor>nothing changed against {stack.base}</Text>
      ) : (
        rows.map((row) => {
          if (row.kind === 'layer') {
            return (
              <Box key={`layer-${row.name}`} marginTop={1} gap={1}>
                <Text bold>{row.name}</Text>
                <Text dimColor>{row.branch}</Text>
              </Box>
            )
          }
          fileIndex += 1
          const active = fileIndex === cursor
          return (
            <Box key={row.item.path} gap={1}>
              <Text>{active ? '›' : ' '}</Text>
              <Text dimColor>{row.item.status.padEnd(1)}</Text>
              <Text bold={active} dimColor={!active}>
                {row.item.path}
              </Text>
              {row.item.reason === 'override' ? <Text dimColor>pinned</Text> : null}
            </Box>
          )
        })
      )}

      <Box marginTop={1} flexDirection="column">
        <Text dimColor>{'─'.repeat(52)}</Text>
        {status ? <Text>{status}</Text> : null}
        <Text dimColor>↑↓ file · ←→ layer · r save rule · s save · c rebuild · q quit</Text>
      </Box>
    </Box>
  )
}
