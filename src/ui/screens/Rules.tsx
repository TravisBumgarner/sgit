import { Box, Text, useApp } from 'ink'
import type React from 'react'
import { useEffect } from 'react'
import type { Routing } from '../../store/schema.js'

type Props = { routings: Routing[] }

/**
 * The stored routing rules, per stack. Live stack and PR state deliberately
 * isn't shown here — `gh stack view` already does that, and better.
 */
export const Rules: React.FC<Props> = ({ routings }) => {
  const { exit } = useApp()

  useEffect(() => {
    exit()
  }, [exit])

  if (routings.length === 0) {
    return <Text dimColor>no routing rules stored yet — run `sgit` inside a stack</Text>
  }

  return (
    <Box flexDirection="column">
      {routings.map((routing) => {
        const branches = Object.keys(routing.rules)
        return (
          <Box key={routing.id} flexDirection="column" marginBottom={1}>
            <Box gap={2}>
              <Text bold>{routing.bottom}</Text>
              <Text dimColor>{routing.repo}</Text>
              <Text dimColor>trunk {routing.trunk}</Text>
            </Box>

            {branches.length === 0 ? (
              <Text dimColor> no globs — everything routed by hand so far</Text>
            ) : (
              branches.map((branch) => (
                <Box key={branch} gap={1}>
                  <Text dimColor>·</Text>
                  <Text>{branch}</Text>
                  <Text dimColor>{(routing.rules[branch] ?? []).join('  ')}</Text>
                </Box>
              ))
            )}

            {Object.keys(routing.overrides).length > 0 ? (
              <Text dimColor> {Object.keys(routing.overrides).length} pinned files</Text>
            ) : null}
            <Text dimColor> updated {new Date(routing.updatedAt).toLocaleString()}</Text>
          </Box>
        )
      })}
    </Box>
  )
}
