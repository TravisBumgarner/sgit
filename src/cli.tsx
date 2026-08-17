#!/usr/bin/env node
import { render } from 'ink'
import meow from 'meow'
import { currentBranch, repoRoot, repoSlug } from './git/repo.js'
import { type Stack, stackId, stackSchema } from './store/schema.js'
import { listStacks, readStack, writeStack } from './store/store.js'
import { Route } from './ui/screens/Route.js'
import { Stacks } from './ui/screens/Stacks.js'

const cli = meow(
  `
  Usage
    $ sgit [command]

  Commands
    (none)   route this repo's changed files across the current stack
    init     create a stack and remember it
    ls       list stored stacks and their PRs

  Options for init
    --name    stack name, usually the ticket        (required)
    --base    branch the stack sits on              (default: main)
    --layers  bottom-to-top list of name:branch     (required)

  Options for ls
    --all     every repo, not just this one
    --prs     look up live PR state via gh

  Examples
    $ sgit init --name eng-1234 --layers database:eng-1234-db,backend:eng-1234-be
    $ sgit ls --prs
    $ sgit
`,
  {
    importMeta: import.meta,
    flags: {
      name: { type: 'string' },
      base: { type: 'string', default: 'main' },
      layers: { type: 'string' },
      all: { type: 'boolean', default: false },
      prs: { type: 'boolean', default: false },
    },
  },
)

const die = (message: string): never => {
  process.stderr.write(`${message}\n`)
  process.exit(1)
}

const root = await repoRoot(process.cwd()).catch(() => die('not inside a git repository'))
const repo = await repoSlug(root).catch(() => die('no origin remote to identify this repo'))

const [command] = cli.input

if (command === 'init') {
  const { base } = cli.flags
  const name = cli.flags.name ?? die('--name is required')
  const layers =
    cli.flags.layers ??
    die('--layers is required, e.g. --layers backend:eng-1-be,frontend:eng-1-fe')

  const parsed = layers.split(',').map((entry) => {
    const [layerName, branch] = entry.split(':')
    if (!layerName || !branch) return die(`bad --layers entry "${entry}", expected name:branch`)
    return { name: layerName, branch, match: [] }
  })

  const now = new Date().toISOString()
  const stack: Stack = stackSchema.parse({
    id: stackId(repo, name),
    repo,
    name,
    base,
    layers: parsed,
    overrides: {},
    createdAt: now,
    updatedAt: now,
  })

  await writeStack(stack)
  process.stdout.write(`stored ${stack.id}\n`)
  parsed.forEach((layer, index) => {
    process.stdout.write(
      `  ${index === parsed.length - 1 ? '└' : '├'} ${layer.name} → ${layer.branch}\n`,
    )
  })
  process.exit(0)
}

if (command === 'ls') {
  const stacks = await listStacks(cli.flags.all ? undefined : repo)
  render(<Stacks stacks={stacks} root={root} withPullRequests={cli.flags.prs} />)
} else {
  const stacks = await listStacks(repo)
  const branch = await currentBranch(root)

  const active =
    stacks.find((stack) => stack.layers.some((layer) => layer.branch === branch)) ??
    (cli.flags.name ? await readStack(stackId(repo, cli.flags.name)) : null) ??
    stacks[0]

  if (!active) die(`no stack stored for ${repo} — run \`sgit init\` first`)
  render(<Route stack={active} root={root} />)
}
