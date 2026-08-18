import { Text, useInput } from 'ink'
import type React from 'react'

type Props = {
  value: string
  onChange: (value: string) => void
  onSubmit: () => void
  placeholder?: string
  disabled?: boolean
}

/** Single-line input. Hand-rolled so the package stays at five dependencies. */
export const TextInput: React.FC<Props> = ({
  value,
  onChange,
  onSubmit,
  placeholder,
  disabled,
}) => {
  useInput(
    (input, key) => {
      if (key.return) return onSubmit()
      if (key.backspace || key.delete) return onChange(value.slice(0, -1))
      // Ignore arrows, escapes and other control sequences.
      if (key.ctrl || key.meta || key.upArrow || key.downArrow || key.leftArrow || key.rightArrow) {
        return
      }
      if (input) onChange(value + input)
    },
    { isActive: !disabled },
  )

  if (!value) {
    return (
      <Text>
        <Text dimColor>{placeholder ?? ''}</Text>
        <Text inverse> </Text>
      </Text>
    )
  }

  return (
    <Text>
      {value}
      <Text inverse> </Text>
    </Text>
  )
}
