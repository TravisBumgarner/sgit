import { Box, Text, useApp, useInput } from 'ink'
import type React from 'react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { enableRerere, type GhStack, ghStackSync, rerereEnabled } from '../../gh/stack.js'
import { distribute } from '../../git/distribute.js'
import { changedFiles, type FileChange } from '../../git/repo.js'
import { type Assignment, addRule, assignAll, suggestRule } from '../../routing/match.js'
import type { Routing } from '../../store/schema.js'
import { writeRouting } from '../../store/store.js'
import { Header } from '../components/Header.js'

type Row = { kind: 'branch'; name: string; note: string } | { kind: 'file'; item: Assignment }

type Props = {
  repo: string
  stack: GhStack
  routing: Routing
  root: string
}

export const Route: React.FC<Props> = ({ repo, stack, routing: initial, root }) => {
  const { exit } = useApp()
  const [routing, setRouting] = useState<Routing>(initial)
  const [files, setFiles] = useState<FileChange[] | null>(null)
  const [cursor, setCursor] = useState(0)
  const [dirty, setDirty] = useState(false)
  const [status, setStatus] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [rerere, setRerere] = useState<boolean | undefined>(undefined)

  useEffect(() => {
    changedFiles(stack.trunk, root)
      .then(setFiles)
      .catch((error: Error) => setStatus(error.message))
    rerereEnabled(root).then(setRerere)
  }, [stack.trunk, root])

  const assignments = useMemo(() => assignAll(files ?? [], stack, routing), [files, stack, routing])

  const rows = useMemo<Row[]>(() => {
    const built: Row[] = []
    for (const branch of stack.branches) {
      const note = [
        branch.isMerged ? 'merged' : null,
        branch.needsRebase ? 'needs rebase' : null,
        branch.isCurrent ? 'current' : null,
      ]
        .filter(Boolean)
        .join(' · ')
      built.push({ kind: 'branch', name: branch.name, note })
      for (const item of assignments.filter((a) => a.branch === branch.name)) {
        built.push({ kind: 'file', item })
      }
    }
    const unrouted = assignments.filter((a) => a.branch === null)
    if (unrouted.length > 0) {
      built.push({ kind: 'branch', name: 'unrouted', note: 'no rule matched' })
      for (const item of unrouted) built.push({ kind: 'file', item })
    }
    return built
  }, [assignments, stack.branches])

  const fileRows = useMemo(
    () => rows.filter((row): row is Row & { kind: 'file' } => row.kind === 'file'),
    [rows],
  )
  const selected = fileRows[cursor]?.item

  const moveSelected = useCallback(
    (direction: -1 | 1) => {
      if (!selected) return
      const names = stack.branches.map((branch) => branch.name)
      const at = selected.branch ? names.indexOf(selected.branch) : -1
      const next = names[Math.max(0, Math.min(names.length - 1, at + direction))]
      if (!next || next === selected.branch) return
      setRouting((current) => ({
        ...current,
        overrides: { ...current.overrides, [selected.path]: next },
      }))
      setDirty(true)
      setStatus(`${selected.path} → ${next}`)
    },
    [selected, stack.branches],
  )

  const saveRule = useCallback(() => {
    if (!selected?.branch) return
    const rule = suggestRule(selected.path)
    setRouting((current) => addRule(current, selected.branch as string, rule))
    setDirty(true)
    setStatus(`rule ${rule} → ${selected.branch}`)
  }, [selected])

  const persist = useCallback(async () => {
    setRouting(await writeRouting(routing))
    setDirty(false)
    setStatus('rules saved')
  }, [routing])

  const runDistribute = useCallback(
    async (thenSync: boolean) => {
      setBusy(true)
      setStatus(thenSync ? 'distributing, then syncing…' : 'distributing…')
      try {
        await writeRouting(routing)
        const result = await distribute(stack, assignments, root, (branch) => `${branch}: sgit`)
        setDirty(false)

        const summary = result.committed.length
          ? result.committed.map((c) => `${c.branch}@${c.sha}`).join(' · ')
          : 'nothing to commit'
        const backup = result.snapshot ? ` · backup ${result.snapshot.slice(0, 7)}` : ''

        if (!thenSync) {
          setStatus(`${summary}${backup} — now run \`gh stack sync\``)
          return
        }

        await ghStackSync(root)
        setStatus(`${summary}${backup} · synced`)
      } catch (error) {
        setStatus((error as Error).message.split('\n')[0] ?? 'failed')
      } finally {
        setBusy(false)
      }
    },
    [routing, stack, assignments, root],
  )

  useInput((input, key) => {
    if (busy) return
    if (input === 'q' || key.escape) return exit()
    if (key.upArrow) return setCursor((c) => Math.max(0, c - 1))
    if (key.downArrow) return setCursor((c) => Math.min(fileRows.length - 1, c + 1))
    if (key.leftArrow) return moveSelected(-1)
    if (key.rightArrow) return moveSelected(1)
    if (input === 'r') return saveRule()
    if (input === 'R') {
      return void enableRerere(root).then(() => {
        setRerere(true)
        setStatus('rerere enabled for this repo')
      })
    }
    if (input === 's') return void persist()
    if (input === 'd') return void runDistribute(false)
    if (input === 'c') return void runDistribute(true)
  })

  if (!files) return <Text dimColor>reading working tree…</Text>

  let fileIndex = -1

  return (
    <Box flexDirection="column">
      <Header repo={repo} stack={stack} dirty={dirty} rerere={rerere} />

      {fileRows.length === 0 ? (
        <Text dimColor>nothing changed against {stack.trunk}</Text>
      ) : (
        rows.map((row) => {
          if (row.kind === 'branch') {
            return (
              <Box key={`branch-${row.name}`} marginTop={1} gap={1}>
                <Text bold>{row.name}</Text>
                {row.note ? <Text dimColor>{row.note}</Text> : null}
              </Box>
            )
          }
          fileIndex += 1
          const active = fileIndex === cursor
          return (
            <Box key={row.item.path} gap={1}>
              <Text>{active ? '›' : ' '}</Text>
              <Text dimColor>{row.item.status}</Text>
              <Text bold={active} dimColor={!active}>
                {row.item.path}
              </Text>
              {row.item.reason === 'override' ? <Text dimColor>pinned</Text> : null}
            </Box>
          )
        })
      )}

      <Box marginTop={1} flexDirection="column">
        <Text dimColor>{'─'.repeat(58)}</Text>
        {status ? <Text>{status}</Text> : null}
        <Text dimColor>
          ↑↓ file · ←→ branch · r rule · s save · d commit · c commit+sync · q quit
        </Text>
      </Box>
    </Box>
  )
}
