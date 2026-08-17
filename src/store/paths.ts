import { homedir } from 'node:os'
import { join } from 'node:path'

/**
 * Where the CLI keeps its memory. Global install means state cannot live next to
 * the repo you happen to be standing in, so everything lands under XDG config.
 */
export const configRoot = (): string =>
  join(process.env.XDG_CONFIG_HOME ?? join(homedir(), '.config'), 'sgit')

export const stacksDir = (): string => join(configRoot(), 'stacks')

/** One JSON file per stack, so two shells working different stacks can't clobber each other. */
export const stackFile = (id: string): string => join(stacksDir(), `${id}.json`)
