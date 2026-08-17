import { z } from 'zod'

/**
 * sgit stores routing rules and nothing else.
 *
 * Stack membership and branch order come from `gh stack view --json` on every
 * run. Keeping a second copy here is what would let the two drift apart, so a
 * branch appears in this record only as a key that rules point at.
 */
export const routingSchema = z.object({
  /** `<owner>__<repo>__<bottom-branch>`. The bottom branch names the stack. */
  id: z.string().min(1),
  repo: z.string().min(1),
  /** Trunk when the rules were written — display only, gh stack is authoritative. */
  trunk: z.string().min(1),
  /** Bottom branch, the stable identity of this stack. */
  bottom: z.string().min(1),
  /** branch name → globs claiming files for it. */
  rules: z.record(z.string(), z.array(z.string())).default({}),
  /** repo-relative path → branch name. Beats every glob; this is how you move a file. */
  overrides: z.record(z.string(), z.string()).default({}),
  createdAt: z.string(),
  updatedAt: z.string(),
})

export type Routing = z.infer<typeof routingSchema>

export const routingId = (repo: string, bottom: string): string =>
  `${repo.replace('/', '__')}__${bottom}`.replace(/[^a-zA-Z0-9_.-]/g, '-')

export const emptyRouting = (repo: string, trunk: string, bottom: string): Routing => {
  const now = new Date().toISOString()
  return {
    id: routingId(repo, bottom),
    repo,
    trunk,
    bottom,
    rules: {},
    overrides: {},
    createdAt: now,
    updatedAt: now,
  }
}
