import { Box, Text, useApp, useInput } from 'ink'
import type React from 'react'
import { useState } from 'react'
import { ghStackInit } from '../../gh/stack.js'
import { emptyRouting } from '../../store/schema.js'
import { writeRouting } from '../../store/store.js'

type Props = {
  repo: string
  trunk: string
  root: string
  onCreated: () => void
}

type Step = 'name' | 'layers' | 'creating'

/**
 * New-stack wizard: name it, then type as many layers as the work actually has.
 *
 * There is no preset layer set. Two layers or nine, called whatever this piece of
 * work calls them — the shape is per stack, so nothing here is a fixed taxonomy.
 */
export const Init: React.FC<Props> = ({ repo, trunk, root, onCreated }) => {
  const { exit } = useApp()
  const [step, setStep] = useState<Step>('name')
  const [name, setName] = useState('')
  const [layers, setLayers] = useState<string[]>([])
  const [draft, setDraft] = useState('')
  const [error, setError] = useState<string | null>(null)

  const branchFor = (layer: string): string => `${name}-${layer}`

  const create = async (finalLayers: string[]) => {
    const branches = finalLayers.map(branchFor)
    const bottom = branches[0]
    if (!bottom) {
      setError('add at least one layer')
      return
    }

    setStep('creating')
    setError(null)
    try {
      await ghStackInit(branches, root)
      // The shape belongs to this stack, not to the repo and not to sgit.
      await writeRouting({
        ...emptyRouting(repo, trunk, bottom),
        name,
        layers: finalLayers,
      })
      onCreated()
    } catch (caught) {
      setError((caught as Error).message.split('\n')[0] ?? 'gh stack init failed')
      setStep('layers')
    }
  }

  useInput(
    (input, key) => {
      if (key.escape) return exit()

      if (step === 'name') {
        if (key.return) {
          if (!name.trim()) return setError('give the stack a name')
          setError(null)
          return setStep('layers')
        }
        if (key.backspace || key.delete) return setName((n) => n.slice(0, -1))
        if (input && !key.ctrl && !key.meta) return setName((n) => n + input)
        return
      }

      if (step !== 'layers') return

      if (key.return) {
        const layer = draft.trim()
        if (layer) {
          setLayers((current) => [...current, layer])
          setDraft('')
          setError(null)
          return
        }
        return void create(layers)
      }

      if (key.backspace || key.delete) {
        if (draft) return setDraft((d) => d.slice(0, -1))
        // Empty field: backspace pulls the last layer back for editing.
        return setLayers((current) => {
          const last = current.at(-1)
          if (last !== undefined) setDraft(last)
          return current.slice(0, -1)
        })
      }

      if (input && !key.ctrl && !key.meta) setDraft((d) => d + input)
    },
    { isActive: step !== 'creating' },
  )

  if (step === 'name') {
    return (
      <Box flexDirection="column">
        <Box gap={2} marginBottom={1}>
          <Text bold>new stack</Text>
          <Text dimColor>{repo}</Text>
          <Text dimColor>trunk {trunk}</Text>
        </Box>

        <Text>Name the stack — usually the ticket:</Text>
        <Box marginTop={1} gap={1}>
          <Text dimColor>›</Text>
          <Text>
            {name}
            <Text inverse> </Text>
          </Text>
          {!name ? <Text dimColor>e.g. eng-1234</Text> : null}
        </Box>

        <Box marginTop={1} flexDirection="column">
          <Text dimColor>{'─'.repeat(58)}</Text>
          {error ? <Text>{error}</Text> : null}
          <Text dimColor>enter to continue · esc to quit</Text>
        </Box>
      </Box>
    )
  }

  return (
    <Box flexDirection="column">
      <Box gap={2} marginBottom={1}>
        <Text bold>{name}</Text>
        <Text dimColor>{repo}</Text>
        <Text dimColor>trunk {trunk}</Text>
      </Box>

      <Text>Type each layer, bottom first. However many this change needs.</Text>

      <Box marginTop={1} flexDirection="column">
        {layers.map((layer, index) => (
          <Box key={`${layer}-${index}`} gap={1}>
            <Text dimColor>{index === 0 ? '└' : '├'}</Text>
            <Text>{branchFor(layer)}</Text>
          </Box>
        ))}
        <Box gap={1}>
          <Text dimColor>›</Text>
          <Text>
            {draft ? `${name}-${draft}` : ''}
            <Text inverse> </Text>
          </Text>
          {!draft ? (
            <Text dimColor>
              {layers.length === 0 ? 'name the bottom layer' : 'enter again to create'}
            </Text>
          ) : null}
        </Box>
      </Box>

      <Box marginTop={1} flexDirection="column">
        <Text dimColor>{'─'.repeat(58)}</Text>
        {step === 'creating' ? <Text>creating…</Text> : null}
        {error ? <Text>{error}</Text> : null}
        <Text dimColor>
          enter adds a layer · empty enter creates{' '}
          {layers.length > 0 ? `${layers.length} branches` : ''} · backspace edits the last · esc
          quits
        </Text>
      </Box>
    </Box>
  )
}
