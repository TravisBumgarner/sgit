import { mkdir, readdir, readFile, unlink, writeFile } from 'node:fs/promises'
import { stackFile, stacksDir } from './paths.js'
import { type Stack, stackSchema } from './schema.js'

const ensureDir = async (): Promise<void> => {
  await mkdir(stacksDir(), { recursive: true })
}

export const readStack = async (id: string): Promise<Stack | null> => {
  try {
    const raw = await readFile(stackFile(id), 'utf8')
    return stackSchema.parse(JSON.parse(raw))
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null
    throw new Error(`Stack "${id}" is stored but unreadable: ${(error as Error).message}`)
  }
}

export const writeStack = async (stack: Stack): Promise<Stack> => {
  await ensureDir()
  const next: Stack = { ...stack, updatedAt: new Date().toISOString() }
  await writeFile(stackFile(next.id), `${JSON.stringify(next, null, 2)}\n`, 'utf8')
  return next
}

export const deleteStack = async (id: string): Promise<void> => {
  try {
    await unlink(stackFile(id))
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error
  }
}

/** Every stored stack, newest first. `repo` narrows to the repo you're standing in. */
export const listStacks = async (repo?: string): Promise<Stack[]> => {
  await ensureDir()
  const names = (await readdir(stacksDir())).filter((name) => name.endsWith('.json'))

  const stacks: Stack[] = []
  for (const name of names) {
    const stack = await readStack(name.replace(/\.json$/, ''))
    if (stack && (!repo || stack.repo === repo)) stacks.push(stack)
  }

  return stacks.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
}
