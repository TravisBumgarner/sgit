import { Box, Text, useApp, useInput } from 'ink'
import type React from 'react'
import { useState } from 'react'
import { ghStackInit } from '../../gh/stack.js'
import { DEFAULT_LAYERS, emptyRouting } from '../../store/schema.js'
import { writeRouting } from '../../store/store.js'
import { TextInput } from '../components/TextInput.js'

type Props = {
  repo: string
  trunk: string
  root: string
  onCreated: () => void
}

type Layer = { suffix: string; selected: boolean }

type Step = 'name' | 'layers' | 'custom' | 'creating'

const branchNames = (name: string, layers: Layer[]): string[] =>
  layers.filter((layer) => layer.selected).map((layer) => `${name}-${layer.suffix}`)

/**
 * New-stack wizard: name the stack, choose its layers, confirm the branch names.
 * You never type a branch name twice and never type a gh command.
 */
export const Init: React.FC<Props> = ({ repo, trunk, root, onCreated }) => {
  const { exit } = useApp()
  const [step, setStep] = useState<Step>('name')
  const [name, setName] = useState('')
  const [layers, setLayers] = useState<Layer[]>(
    DEFAULT_LAYERS.map((suffix) => ({ suffix, selected: true })),
  )
  const [cursor, setCursor] = useState(0)
  const [custom, setCustom] = useState('')
  const [error, setError] = useState<string | null>(null)

  const create = async () => {
    const selected = layers.filter((layer) => layer.selected)
    const branches = branchNames(name, layers)
    const bottom = branches[0]
    if (!bottom) {
      setError('select at least one layer')
      return
    }

    setStep('creating')
    setError(null)
    try {
      await ghStackInit(branches, root)
      // The layer shape belongs to this stack, so it's remembered on the stack's
      // own record — coming back later you can add a layer without retyping it.
      await writeRouting({
        ...emptyRouting(repo, trunk, bottom),
        name,
        layers: selected.map((layer) => layer.suffix),
      })
      onCreated()
    } catch (caught) {
      setError((caught as Error).message.split('\n')[0] ?? 'gh stack init failed')
      setStep('layers')
    }
  }

  const move = (direction: -1 | 1) => {
    setLayers((current) => {
      const next = [...current]
      const target = cursor + direction
      const a = next[cursor]
      const b = next[target]
      if (!a || !b) return current
      next[cursor] = b
      next[target] = a
      return next
    })
    setCursor((c) => Math.max(0, Math.min(layers.length - 1, c + direction)))
  }

  useInput(
    (input, key) => {
      if (step !== 'layers') return
      if (key.escape) return exit()
      if (key.upArrow) return key.shift ? move(-1) : setCursor((c) => Math.max(0, c - 1))
      if (key.downArrow) {
        return key.shift ? move(1) : setCursor((c) => Math.min(layers.length - 1, c + 1))
      }
      if (input === ' ') {
        return setLayers((current) =>
          current.map((layer, index) =>
            index === cursor ? { ...layer, selected: !layer.selected } : layer,
          ),
        )
      }
      if (input === 'a') {
        setCustom('')
        return setStep('custom')
      }
      if (input === 'd') {
        return setLayers((current) => current.filter((_, index) => index !== cursor))
      }
      if (key.return) return void create()
    },
    { isActive: step === 'layers' },
  )

  if (step === 'name' || step === 'custom') {
    const isName = step === 'name'
    return (
      <Box flexDirection="column">
        <Box gap={2} marginBottom={1}>
          <Text bold>new stack</Text>
          <Text dimColor>{repo}</Text>
          <Text dimColor>trunk {trunk}</Text>
        </Box>

        <Text>{isName ? 'Name the stack — usually the ticket:' : 'New layer suffix:'}</Text>
        <Box marginTop={1} gap={1}>
          <Text dimColor>›</Text>
          <TextInput
            value={isName ? name : custom}
            onChange={isName ? setName : setCustom}
            onSubmit={() => {
              if (isName) {
                if (!name.trim()) return setError('give the stack a name')
                setError(null)
                return setStep('layers')
              }
              const suffix = custom.trim()
              if (suffix) setLayers((current) => [...current, { suffix, selected: true }])
              setStep('layers')
            }}
            placeholder={isName ? 'eng-1234' : 'infra'}
          />
        </Box>

        <Box marginTop={1} flexDirection="column">
          <Text dimColor>{'─'.repeat(58)}</Text>
          {error ? <Text>{error}</Text> : null}
          <Text dimColor>enter to continue</Text>
        </Box>
      </Box>
    )
  }

  const preview = branchNames(name, layers)

  return (
    <Box flexDirection="column">
      <Box gap={2} marginBottom={1}>
        <Text bold>{name}</Text>
        <Text dimColor>{repo}</Text>
        <Text dimColor>trunk {trunk}</Text>
      </Box>

      <Text>Which layers, bottom to top?</Text>
      <Box marginTop={1} flexDirection="column">
        {layers.map((layer, index) => (
          <Box key={layer.suffix} gap={1}>
            <Text>{index === cursor ? '›' : ' '}</Text>
            <Text>{layer.selected ? '◉' : '○'}</Text>
            <Text bold={index === cursor} dimColor={!layer.selected}>
              {name || '<name>'}-{layer.suffix}
            </Text>
          </Box>
        ))}
      </Box>

      <Box marginTop={1} flexDirection="column">
        <Text dimColor>{'─'.repeat(58)}</Text>
        {step === 'creating' ? <Text>creating…</Text> : null}
        {error ? <Text>{error}</Text> : null}
        <Text dimColor>will create: {preview.join(' ← ') || '(nothing selected)'}</Text>
        <Text dimColor>
          space toggle · shift+↑↓ reorder · a add · d drop · enter create · esc quit
        </Text>
      </Box>
    </Box>
  )
}
