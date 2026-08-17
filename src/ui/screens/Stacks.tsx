import { Box, Text, useApp } from 'ink'
import type React from 'react'
import { useEffect, useState } from 'react'
import { ghAvailable, type PullRequest, pullRequestsFor } from '../../gh/cli.js'
import type { Stack } from '../../store/schema.js'

type Props = { stacks: Stack[]; root: string; withPullRequests: boolean }

export const Stacks: React.FC<Props> = ({ stacks, root, withPullRequests }) => {
  const { exit } = useApp()
  const [prs, setPrs] = useState<Map<string, PullRequest | null>>(new Map())
  const [note, setNote] = useState<string | null>(
    withPullRequests ? 'loading pull requests…' : null,
  )

  // A listing is not interactive — render once, then let the process end.
  useEffect(() => {
    if (!withPullRequests) exit()
  }, [withPullRequests, exit])

  useEffect(() => {
    if (!withPullRequests) return
    let cancelled = false

    const load = async () => {
      if (!(await ghAvailable())) {
        if (!cancelled) setNote('gh not installed — showing stored state only')
        return
      }
      try {
        const merged = new Map<string, PullRequest | null>()
        for (const stack of stacks) {
          for (const [branch, pr] of await pullRequestsFor(stack, root)) merged.set(branch, pr)
        }
        if (!cancelled) {
          setPrs(merged)
          setNote(null)
        }
      } catch (error) {
        if (!cancelled) setNote((error as Error).message.split('\n')[0] ?? 'gh lookup failed')
      } finally {
        if (!cancelled) exit()
      }
    }

    void load()
    return () => {
      cancelled = true
    }
  }, [stacks, root, withPullRequests, exit])

  if (stacks.length === 0) return <Text dimColor>no stacks stored yet — run `sgit init`</Text>

  return (
    <Box flexDirection="column">
      {stacks.map((stack) => (
        <Box key={stack.id} flexDirection="column" marginBottom={1}>
          <Box gap={2}>
            <Text bold>{stack.name}</Text>
            <Text dimColor>{stack.repo}</Text>
            <Text dimColor>base {stack.base}</Text>
          </Box>

          {stack.layers.map((layer, index) => {
            const pr = prs.get(layer.branch)
            const number = pr?.number ?? layer.pr
            const pinned = Object.values(stack.overrides).filter(
              (name) => name === layer.name,
            ).length
            return (
              <Box key={layer.branch} gap={1}>
                <Text dimColor>{index === stack.layers.length - 1 ? '└' : '├'}</Text>
                <Text>{layer.name.padEnd(10)}</Text>
                <Text dimColor>{layer.branch}</Text>
                {number ? <Text>#{number}</Text> : <Text dimColor>no PR</Text>}
                {pr?.isDraft ? <Text dimColor>draft</Text> : null}
                {pinned > 0 ? <Text dimColor>{pinned} pinned</Text> : null}
              </Box>
            )
          })}

          <Text dimColor>updated {new Date(stack.updatedAt).toLocaleString()}</Text>
        </Box>
      ))}

      {note ? <Text dimColor>{note}</Text> : null}
    </Box>
  )
}
