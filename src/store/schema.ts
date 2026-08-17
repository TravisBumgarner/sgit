import { z } from 'zod'

export const layerSchema = z.object({
  /** Display name and the key used by per-file overrides. */
  name: z.string().min(1),
  /** The branch this layer's PR is opened from. */
  branch: z.string().min(1),
  /** Globs claiming files for this layer. Evaluated in layer order, first match wins. */
  match: z.array(z.string()).default([]),
  /** Filled in once the PR exists, so `ls` can show numbers without hitting the network. */
  pr: z.number().int().positive().optional(),
})

export const stackSchema = z.object({
  /** Filename-safe id: `<owner>__<repo>__<name>`. */
  id: z.string().min(1),
  /** `owner/repo`, from the origin remote. */
  repo: z.string().min(1),
  /** What you call this stack. Usually the ticket. */
  name: z.string().min(1),
  /** The branch the bottom layer is stacked on. */
  base: z.string().min(1),
  /** Bottom to top. Order is the stack order — layer 0 sits directly on `base`. */
  layers: z.array(layerSchema).min(1),
  /**
   * Explicit per-file assignments, keyed by repo-relative path. These beat every
   * glob, and they are how "move this file to another layer" is expressed.
   */
  overrides: z.record(z.string(), z.string()).default({}),
  createdAt: z.string(),
  updatedAt: z.string(),
})

export type Layer = z.infer<typeof layerSchema>
export type Stack = z.infer<typeof stackSchema>

export const stackId = (repo: string, name: string): string =>
  `${repo.replace('/', '__')}__${name}`.replace(/[^a-zA-Z0-9_.-]/g, '-')
