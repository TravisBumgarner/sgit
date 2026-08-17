import { Box, Text } from 'ink'
import type React from 'react'
import type { Stack } from '../../store/schema.js'

export const Header: React.FC<{ stack: Stack; dirty?: boolean }> = ({ stack, dirty }) => (
  <Box flexDirection="column" marginBottom={1}>
    <Box gap={2}>
      <Text bold>{stack.name}</Text>
      <Text dimColor>{stack.repo}</Text>
      <Text dimColor>base {stack.base}</Text>
      {dirty ? <Text bold>· unsaved</Text> : null}
    </Box>
    <Text dimColor>{'─'.repeat(52)}</Text>
  </Box>
)
