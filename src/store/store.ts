import { mkdir, readdir, readFile, unlink, writeFile } from 'node:fs/promises'
import { routingDir, routingFile } from './paths.js'
import { type Routing, routingSchema } from './schema.js'

const ensureDir = async (): Promise<void> => {
  await mkdir(routingDir(), { recursive: true })
}

export const readRouting = async (id: string): Promise<Routing | null> => {
  try {
    return routingSchema.parse(JSON.parse(await readFile(routingFile(id), 'utf8')))
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null
    throw new Error(`Routing rules "${id}" are stored but unreadable: ${(error as Error).message}`)
  }
}

export const writeRouting = async (routing: Routing): Promise<Routing> => {
  await ensureDir()
  const next: Routing = { ...routing, updatedAt: new Date().toISOString() }
  await writeFile(routingFile(next.id), `${JSON.stringify(next, null, 2)}\n`, 'utf8')
  return next
}

export const deleteRouting = async (id: string): Promise<void> => {
  try {
    await unlink(routingFile(id))
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error
  }
}

/** Every stored rule set, newest first. `repo` narrows to the repo you're in. */
export const listRouting = async (repo?: string): Promise<Routing[]> => {
  await ensureDir()
  const names = (await readdir(routingDir())).filter((name) => name.endsWith('.json'))

  const found: Routing[] = []
  for (const name of names) {
    const routing = await readRouting(name.replace(/\.json$/, ''))
    if (routing && (!repo || routing.repo === repo)) found.push(routing)
  }

  return found.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
}
