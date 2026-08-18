import { Text } from 'ink'
import type React from 'react'
import { useCallback, useEffect, useState } from 'react'
import { type GhStack, ghStackCheckout, readGhStack } from '../gh/stack.js'
import { buildRows, type StackRow } from '../stacks/rows.js'
import { emptyRouting, type Routing, routingId } from '../store/schema.js'
import { readRouting } from '../store/store.js'
import { Detail } from './screens/Detail.js'
import { Home } from './screens/Home.js'
import { Init } from './screens/Init.js'
import { Pick } from './screens/Pick.js'
import { Route } from './screens/Route.js'

type Props = { repo: string; root: string; trunk: string; currentBranch: string }

type Screen =
  | { name: 'loading' }
  | { name: 'home' }
  | { name: 'pick' }
  | { name: 'detail'; row: StackRow }
  | { name: 'init' }
  | { name: 'route'; stack: GhStack; routing: Routing }
  | { name: 'error'; message: string }

export const App: React.FC<Props> = ({ repo, root, trunk, currentBranch }) => {
  const [screen, setScreen] = useState<Screen>({ name: 'loading' })
  const [rows, setRows] = useState<StackRow[]>([])

  const refreshRows = useCallback(async () => {
    setRows(await buildRows(repo, root, currentBranch))
  }, [repo, root, currentBranch])

  useEffect(() => {
    const boot = async () => {
      try {
        await refreshRows()
        setScreen({ name: 'home' })
      } catch (error) {
        setScreen({ name: 'error', message: (error as Error).message })
      }
    }
    void boot()
  }, [refreshRows])

  /** Switch to the chosen stack and load its routing rules. */
  const openRoute = useCallback(
    async (row: StackRow) => {
      setScreen({ name: 'loading' })
      try {
        if (!row.isCurrent) {
          await ghStackCheckout(row.branches.at(-1) ?? row.bottom, root)
        }
        const stack = await readGhStack(root)
        const bottom = stack.branches.at(0) ?? { name: row.bottom }
        const routing =
          (await readRouting(routingId(repo, bottom.name))) ??
          emptyRouting(repo, stack.trunk, bottom.name)
        setScreen({ name: 'route', stack, routing })
      } catch (error) {
        setScreen({ name: 'error', message: (error as Error).message })
      }
    },
    [repo, root],
  )

  const afterInit = useCallback(async () => {
    setScreen({ name: 'loading' })
    try {
      const stack = await readGhStack(root)
      const bottom = stack.branches.at(0)?.name
      if (!bottom) throw new Error('gh stack init reported no branches')
      const routing =
        (await readRouting(routingId(repo, bottom))) ?? emptyRouting(repo, stack.trunk, bottom)
      await refreshRows()
      setScreen({ name: 'route', stack, routing })
    } catch (error) {
      setScreen({ name: 'error', message: (error as Error).message })
    }
  }, [repo, root, refreshRows])

  switch (screen.name) {
    case 'loading':
      return <Text dimColor>loading…</Text>

    case 'error':
      return <Text>{screen.message}</Text>

    case 'home':
      return (
        <Home
          repo={repo}
          stackCount={rows.filter((row) => !row.archived).length}
          onNew={() => setScreen({ name: 'init' })}
          onExisting={() => setScreen({ name: 'pick' })}
        />
      )

    case 'pick':
      return (
        <Pick
          repo={repo}
          rows={rows}
          onOpen={(row) => setScreen({ name: 'detail', row })}
          onBack={() => setScreen({ name: 'home' })}
          onChanged={() => void refreshRows()}
        />
      )

    case 'detail':
      return (
        <Detail
          row={screen.row}
          root={root}
          onRoute={() => void openRoute(screen.row)}
          onBack={() => setScreen({ name: 'pick' })}
        />
      )

    case 'init':
      return <Init repo={repo} trunk={trunk} root={root} onCreated={() => void afterInit()} />

    case 'route':
      return <Route repo={repo} stack={screen.stack} routing={screen.routing} root={root} />
  }
}
