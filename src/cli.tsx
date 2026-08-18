#!/usr/bin/env node
import { render } from 'ink'
import meow from 'meow'
import { ghAvailable } from './gh/stack.js'
import { currentBranch, defaultBranch, repoRoot, repoSlug } from './git/repo.js'
import { listRouting } from './store/store.js'
import { App } from './ui/App.js'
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
    (none)   pick a stack or start one, then route your changed files
    rules    show the routing rules stored for every stack

  Options for rules
    --all    every repo, not just this one

  Examples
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

  render(
    <App
      repo={repo}
      root={root}
      trunk={await defaultBranch(root)}
      currentBranch={await currentBranch(root)}
    />,
  )
}
