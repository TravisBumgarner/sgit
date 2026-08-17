import { homedir } from 'node:os'
import { join } from 'node:path'

/**
 * Where the CLI keeps its routing rules. A global install can't stash state next
 * to the repo you happen to be standing in, so it lands under XDG config.
 *
 * Stack membership deliberately does not live here — `gh stack` owns that in
 * `.git/gh-stack`, and one source of truth beats two.
 */
export const configRoot = (): string =>
  join(process.env.XDG_CONFIG_HOME ?? join(homedir(), '.config'), 'sgit')

export const routingDir = (): string => join(configRoot(), 'routing')

/** One file per stack, so two shells on different stacks can't clobber each other. */
export const routingFile = (id: string): string => join(routingDir(), `${id}.json`)
