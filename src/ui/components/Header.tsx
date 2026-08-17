import { Box, Text } from 'ink'
import type React from 'react'
import type { GhStack } from '../../gh/stack.js'

type Props = {
  repo: string
  stack: GhStack
  dirty?: boolean
  rerere?: boolean
}

export const Header: React.FC<Props> = ({ repo, stack, dirty, rerere }) => (
  <Box flexDirection="column" marginBottom={1}>
    <Box gap={2}>
      <Text bold>{stack.branches.at(0)?.name ?? 'stack'}</Text>
      <Text dimColor>{repo}</Text>
      <Text dimColor>trunk {stack.trunk}</Text>
      <Text dimColor>{stack.branches.length} layers</Text>
      {dirty ? <Text bold>· unsaved rules</Text> : null}
    </Box>
    {rerere === false ? (
      <Text dimColor>
        rerere is off — press R to enable, or you'll re-resolve conflicts every sync
      </Text>
    ) : null}
    <Text dimColor>{'─'.repeat(58)}</Text>
  </Box>
)
