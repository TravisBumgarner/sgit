#!/usr/bin/env node
import { render } from 'ink'
import meow from 'meow'
import { ghAvailable, NoStackError, readGhStack } from './gh/stack.js'
import { repoRoot, repoSlug } from './git/repo.js'
import { emptyRouting, routingId } from './store/schema.js'
import { listRouting, readRouting } from './store/store.js'
import { Route } from './ui/screens/Route.js'
import { Rules } from './ui/screens/Rules.js'

const cli = meow(
  `
  Route your working-tree changes across the layers of a gh stack.

  sgit does not manage the stack — \`gh stack\` does. sgit decides which
  file belongs to which layer, commits each group onto its branch, and
  hands the cascading rebase back to \`gh stack sync\`.

  Usage
    $ sgit [command]

  Commands
    (none)   route this repo's changed files across the current stack
    rules    show the routing rules stored for every stack

  Options for rules
    --all    every repo, not just this one

  Examples
    $ gh stack init eng-1234-db eng-1234-be eng-1234-fe
    $ sgit
    $ sgit rules --all
`,
  {
    importMeta: import.meta,
    flags: { all: { type: 'boolean', default: false } },
  },
)

const die = (message: string): never => {
  process.stderr.write(`${message}\n`)
  process.exit(1)
}

const root = await repoRoot(process.cwd()).catch(() => die('not inside a git repository'))
const repo = await repoSlug(root).catch(() => die('no origin remote to identify this repo'))

if (cli.input[0] === 'rules') {
  render(<Rules routings={await listRouting(cli.flags.all ? undefined : repo)} />)
} else {
  if (!(await ghAvailable())) {
    die(
      'the gh stack extension is required — install it with `gh extension install github/gh-stack`',
    )
  }

  const stack = await readGhStack(root).catch((error: Error) => {
    if (error instanceof NoStackError) {
      die('no stack here — create one with `gh stack init <branch>...` then run sgit again')
    }
    return die(error.message)
  })

  const bottom = stack.branches.at(0)?.name ?? die('this stack has no branches')
  const routing =
    (await readRouting(routingId(repo, bottom))) ?? emptyRouting(repo, stack.trunk, bottom)

  render(<Route repo={repo} stack={stack} routing={routing} root={root} />)
}
