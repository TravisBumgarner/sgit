import { Box, Text, useApp, useInput } from 'ink'
import type React from 'react'
import { useEffect, useState } from 'react'
import { type PullRequest, pullRequestsFor } from '../../gh/stack.js'
import { type DiffStat, diffStatWithFiles, statWidths } from '../../git/diffstat.js'
import { relativeTime, type StackRow } from '../../stacks/rows.js'

type Props = {
  row: StackRow
  root: string
  onRoute: () => void
  onBack: () => void
}

type Layer = { branch: string; parent: string; paths: string[]; stat: DiffStat }

/** What's actually in this stack: each layer, its PR, and what it changes. */
export const Detail: React.FC<Props> = ({ row, root, onRoute, onBack }) => {
  const { exit } = useApp()
  const [layers, setLayers] = useState<Layer[] | null>(null)
  const [prs, setPrs] = useState<Map<string, PullRequest>>(new Map())

  useEffect(() => {
    const load = async () => {
      const built: Layer[] = []
      let parent = row.trunk
      for (const branch of row.branches) {
        const { paths, ...stat } = await diffStatWithFiles(parent, branch, root)
        built.push({ branch, parent, paths, stat })
        parent = branch
      }
      setLayers(built)
      setPrs(await pullRequestsFor(row.branches, root))
    }
    void load()
  }, [row, root])

  useInput((input, key) => {
    if (input === 'q') return exit()
    if (key.escape) return onBack()
    if (key.return) return onRoute()
  })

  const width = layers ? statWidths([...layers.map((layer) => layer.stat), row.stat]) : null
  const nameWidth = Math.max(1, ...row.branches.map((branch) => branch.length))

  return (
    <Box flexDirection="column">
      <Box gap={2} marginBottom={1}>
        <Text bold>{row.bottom}</Text>
        <Text dimColor>trunk {row.trunk}</Text>
        <Text dimColor>{relativeTime(row.lastActivity)}</Text>
        {row.archived ? <Text dimColor>archived</Text> : null}
      </Box>

      {layers === null || width === null ? (
        <Text dimColor>reading branches…</Text>
      ) : (
        <>
          <Box gap={1} marginBottom={1}>
            <Text bold>{'whole stack'.padEnd(nameWidth)}</Text>
            <Text dimColor>{String(row.stat.files).padStart(width.files)}f</Text>
            <Text dimColor>+{String(row.stat.added).padStart(width.added)}</Text>
            <Text dimColor>-{String(row.stat.removed).padStart(width.removed)}</Text>
            <Text dimColor>vs {row.trunk}</Text>
          </Box>

          {layers.map((layer) => {
            const pr = prs.get(layer.branch)
            return (
              <Box key={layer.branch} flexDirection="column" marginBottom={1}>
                <Box gap={1}>
                  <Text bold>{layer.branch.padEnd(nameWidth)}</Text>
                  <Text dimColor>{String(layer.stat.files).padStart(width.files)}f</Text>
                  <Text dimColor>+{String(layer.stat.added).padStart(width.added)}</Text>
                  <Text dimColor>-{String(layer.stat.removed).padStart(width.removed)}</Text>
                  {pr ? (
                    <Text dimColor>
                      #{pr.number}
                      {pr.isDraft ? ' draft' : ''}
                    </Text>
                  ) : (
                    <Text dimColor>no PR</Text>
                  )}
                  <Text dimColor>vs {layer.parent}</Text>
                </Box>
                {layer.paths.slice(0, 6).map((file) => (
                  <Text key={file} dimColor>
                    {'    '}
                    {file}
                  </Text>
                ))}
                {layer.paths.length > 6 ? (
                  <Text dimColor>
                    {'    '}…{layer.paths.length - 6} more
                  </Text>
                ) : null}
              </Box>
            )
          })}
        </>
      )}

      <Box flexDirection="column">
        <Text dimColor>{'─'.repeat(58)}</Text>
        <Text dimColor>
          {row.ruleCount} glob rule{row.ruleCount === 1 ? '' : 's'} · {row.pinnedCount} pinned file
          {row.pinnedCount === 1 ? '' : 's'}
        </Text>
        <Text dimColor>enter route my changes · esc back · q quit</Text>
      </Box>
    </Box>
  )
}
