import picomatch from 'picomatch'
import type { Layer, Stack } from '../store/schema.js'

export type Assignment = {
  path: string
  status: string
  /** Layer name, or null when nothing claimed the file. */
  layer: string | null
  /** How it got there — an explicit override, or which glob matched. */
  reason: 'override' | 'glob' | 'unrouted'
  rule?: string
}

/**
 * Resolve one file to a layer. Overrides beat globs; otherwise layers are tried
 * bottom to top and the first matching glob wins, so narrow rules belong on the
 * lower layers (migrations before backend-api/**).
 */
export const resolve = (path: string, stack: Stack): Assignment => {
  const override = stack.overrides[path]
  if (override && stack.layers.some((layer) => layer.name === override)) {
    return { path, status: '', layer: override, reason: 'override' }
  }

  for (const layer of stack.layers) {
    const rule = layer.match.find((glob) => picomatch.isMatch(path, glob, { dot: true }))
    if (rule) return { path, status: '', layer: layer.name, reason: 'glob', rule }
  }

  return { path, status: '', layer: null, reason: 'unrouted' }
}

export const assignAll = (files: { path: string; status: string }[], stack: Stack): Assignment[] =>
  files.map((file) => ({ ...resolve(file.path, stack), status: file.status }))

export const groupByLayer = (
  assignments: Assignment[],
  stack: Stack,
): { layer: Layer | null; files: Assignment[] }[] => {
  const groups = stack.layers.map((layer) => ({
    layer,
    files: assignments.filter((item) => item.layer === layer.name),
  }))

  return [...groups, { layer: null, files: assignments.filter((item) => item.layer === null) }]
}

/**
 * Turn a manual assignment into a reusable glob. Directory-shaped paths become a
 * `dir/**` rule; anything else stays an exact-path rule rather than guessing.
 */
export const suggestRule = (path: string): string => {
  const segments = path.split('/')
  if (segments.length <= 1) return path
  return `${segments.slice(0, segments.length > 2 ? 2 : 1).join('/')}/**`
}
