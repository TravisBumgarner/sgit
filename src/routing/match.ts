import picomatch from 'picomatch'
import type { GhStack } from '../gh/stack.js'
import type { Routing } from '../store/schema.js'

export type Assignment = {
  path: string
  status: string
  /** Branch name, or null when nothing claimed the file. */
  branch: string | null
  reason: 'override' | 'glob' | 'unrouted'
  rule?: string
}

/**
 * Resolve one file to a branch. Overrides beat globs; otherwise branches are
 * tried bottom to top and the first matching glob wins, so narrow rules belong
 * on the lower branches (migrations before backend-api).
 */
export const resolve = (path: string, stack: GhStack, routing: Routing): Assignment => {
  const known = new Set(stack.branches.map((branch) => branch.name))

  const override = routing.overrides[path]
  if (override && known.has(override)) {
    return { path, status: '', branch: override, reason: 'override' }
  }

  for (const branch of stack.branches) {
    const rule = (routing.rules[branch.name] ?? []).find((glob) =>
      picomatch.isMatch(path, glob, { dot: true }),
    )
    if (rule) return { path, status: '', branch: branch.name, reason: 'glob', rule }
  }

  return { path, status: '', branch: null, reason: 'unrouted' }
}

export const assignAll = (
  files: { path: string; status: string }[],
  stack: GhStack,
  routing: Routing,
): Assignment[] =>
  files.map((file) => ({ ...resolve(file.path, stack, routing), status: file.status }))

/**
 * Turn a manual assignment into a reusable glob. Paths two or more directories
 * deep become a `dir/**` rule; anything shallower stays exact rather than guessing.
 */
export const suggestRule = (path: string): string => {
  const segments = path.split('/')
  if (segments.length <= 1) return path
  return `${segments.slice(0, segments.length > 2 ? 2 : 1).join('/')}/**`
}

export const addRule = (routing: Routing, branch: string, rule: string): Routing => {
  const existing = routing.rules[branch] ?? []
  if (existing.includes(rule)) return routing
  return { ...routing, rules: { ...routing.rules, [branch]: [...existing, rule] } }
}
