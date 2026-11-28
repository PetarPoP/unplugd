#!/usr/bin/env node
// Start a task from TASKS.md on its own branch, without clashing with a
// teammate who already took it.
//
//   pnpm task            list tasks and who is on them
//   pnpm task T05        check, then create and push the task branch
//   pnpm task T05 --force  take it even if the branch exists (talk first!)
//
// A task is "taken" when its branch exists on origin, or when the Who
// column in TASKS.md has a name. Starting a task pushes the new branch
// right away, so everyone sees it is taken.
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')

function git(...args) {
  return execFileSync('git', args, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim()
}

function fail(msg) {
  console.error(`\n✗ ${msg}\n`)
  process.exit(1)
}

function readTasks() {
  const rows = readFileSync(join(root, 'TASKS.md'), 'utf8').split('\n')
  const tasks = []
  for (const row of rows) {
    const cells = row.split('|').map((c) => c.trim())
    const id = cells[1]
    if (!/^T\d+$/.test(id ?? '')) continue
    const branch = (cells[3] ?? '').replaceAll('`', '')
    const closed = /\((done|dropped)\)/.exec(cells[2] ?? '')?.[1]
    tasks.push({ id, title: cells[2] ?? '', branch, who: cells[6] ?? '', closed })
  }
  return tasks
}

function remoteBranches() {
  git('fetch', 'origin', '--prune', '--quiet')
  return new Set(
    git('branch', '-r', '--format=%(refname:short)')
      .split('\n')
      .map((b) => b.replace(/^origin\//, ''))
      .filter(Boolean),
  )
}

function lastAuthor(branch) {
  try {
    return git('log', '-1', '--format=%an, %cr', `origin/${branch}`)
  } catch {
    return 'unknown'
  }
}

function list(tasks, remote) {
  for (const t of tasks) {
    let status = 'free'
    if (t.closed) status = t.closed
    else if (remote.has(t.branch)) status = `taken (branch on origin, last commit: ${lastAuthor(t.branch)})`
    else if (t.who) status = `taken by ${t.who} (TASKS.md)`
    console.log(`${t.id.padEnd(4)} ${status.padEnd(16)} ${t.branch.padEnd(28)} ${t.title}`)
  }
}

function start(task, remote, force) {
  if (task.closed) fail(`${task.id} is already ${task.closed}.`)
  if (!force && remote.has(task.branch)) {
    fail(
      `${task.id} is already taken: origin/${task.branch} exists (last commit: ${lastAuthor(task.branch)}).\n` +
        `  Talk to that person first. To work on it together: git switch ${task.branch}`,
    )
  }
  if (!force && task.who) fail(`${task.id} is taken by ${task.who} in TASKS.md. Talk to them first.`)

  if (git('status', '--porcelain')) fail('You have uncommitted changes. Commit or stash them first.')

  let local = false
  try {
    git('rev-parse', '--verify', '--quiet', `refs/heads/${task.branch}`)
    local = true
  } catch {}
  if (local) fail(`You already have a local branch ${task.branch}. Switch to it: git switch ${task.branch}`)

  git('switch', 'main')
  git('pull', '--ff-only', 'origin', 'main')
  git('switch', '-c', task.branch)
  git('push', '-u', 'origin', task.branch)
  console.log(`\n✓ ${task.id} is yours. You are on ${task.branch}, and it is pushed so the team sees it.\n`)
}

const [arg, ...rest] = process.argv.slice(2)
const tasks = readTasks()
const remote = remoteBranches()

if (!arg) {
  list(tasks, remote)
} else {
  const task = tasks.find((t) => t.id.toLowerCase() === arg.toLowerCase())
  if (!task) fail(`No task ${arg} in TASKS.md. Run "pnpm task" to see the list.`)
  start(task, remote, rest.includes('--force'))
}
