import { Box, Text, useApp, useInput } from 'ink'
import type React from 'react'
import { useState } from 'react'

type Props = {
  repo: string
  stackCount: number
  onNew: () => void
  onExisting: () => void
}

const OPTIONS = ['existing', 'new'] as const

export const Home: React.FC<Props> = ({ repo, stackCount, onNew, onExisting }) => {
  const { exit } = useApp()
  // Nothing to open yet means the only useful choice is "new".
  const [cursor, setCursor] = useState(stackCount === 0 ? 1 : 0)

  useInput((input, key) => {
    if (input === 'q' || key.escape) return exit()
    if (key.upArrow) return setCursor((c) => Math.max(0, c - 1))
    if (key.downArrow) return setCursor((c) => Math.min(OPTIONS.length - 1, c + 1))
    if (key.return) return OPTIONS[cursor] === 'new' ? onNew() : onExisting()
  })

  return (
    <Box flexDirection="column">
      <Box gap={2} marginBottom={1}>
        <Text bold>sgit</Text>
        <Text dimColor>{repo}</Text>
      </Box>

      <Box gap={1}>
        <Text>{cursor === 0 ? '›' : ' '}</Text>
        <Text bold={cursor === 0} dimColor={cursor !== 0}>
          Open an existing stack
        </Text>
        <Text dimColor>{stackCount === 0 ? 'none yet' : `${stackCount} in this repo`}</Text>
      </Box>

      <Box gap={1}>
        <Text>{cursor === 1 ? '›' : ' '}</Text>
        <Text bold={cursor === 1} dimColor={cursor !== 1}>
          Start a new stack
        </Text>
        <Text dimColor>runs gh stack init</Text>
      </Box>

      <Box marginTop={1} flexDirection="column">
        <Text dimColor>{'─'.repeat(58)}</Text>
        <Text dimColor>↑↓ choose · enter open · q quit</Text>
      </Box>
    </Box>
  )
}
