/**
 * Nightly QA regression (standalone boot, deploy restart request): the boot
 * reads `.next/BUILD_ID` at the start of each cycle (`running`) and the
 * poller restarts the server whenever `deploy-build-id` names a build other
 * than `running`. If the file names a build that never becomes the one on
 * disk (a stale file left by an earlier CI deploy that a later copy without
 * `--delete` or a rollback did not replace, or a missing/empty
 * `.next/BUILD_ID`), every cycle re-reads the same `running`, sees the same
 * mismatch and restarts again: seed + reindex + server over and over, for
 * as long as the container lives (dozens of restarts in seconds here; in
 * production each cycle is a full seed and reindex against the database).
 * The request must be consumed (or ignored once acted on): at most one
 * restart, then a stable server.
 */
import { spawn, type ChildProcess } from 'node:child_process'
import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'

const linux = process.platform === 'linux'
const bootSource = path.resolve(__dirname, '../../../scripts/standalone-boot.mjs')

const spawned: ChildProcess[] = []
const roots: string[] = []

/** How many servers the stub server.js has started in `root` so far. */
function serversStarted(root: string) {
  try {
    return readFileSync(path.join(root, 'servers.log'), 'utf8').split('\n').filter(Boolean).length
  } catch {
    return 0
  }
}

function pids(root: string) {
  try {
    return readFileSync(path.join(root, 'servers.log'), 'utf8')
      .split('\n')
      .filter(Boolean)
      .map(Number)
  } catch {
    return []
  }
}

function makeStandalone(buildId: string | null, request: string) {
  const root = mkdtempSync(path.join(tmpdir(), 'boot-stale-request-'))
  roots.push(root)
  mkdirSync(path.join(root, 'scripts'))
  mkdirSync(path.join(root, '.next'))
  if (buildId !== null) writeFileSync(path.join(root, '.next/BUILD_ID'), buildId)
  copyFileSync(bootSource, path.join(root, 'scripts/standalone-boot.mjs'))
  writeFileSync(path.join(root, 'scripts/standalone-seed.mjs'), '')
  writeFileSync(path.join(root, 'scripts/standalone-reindex.mjs'), '')
  writeFileSync(
    path.join(root, 'server.js'),
    `require('fs').appendFileSync('servers.log', process.pid + '\\n')
process.on('SIGTERM', () => process.exit(0))
setInterval(() => {}, 1000)
`,
  )
  writeFileSync(path.join(root, 'deploy-build-id'), request)
  return root
}

afterEach(() => {
  for (const child of spawned.splice(0)) child.kill('SIGKILL')
  for (const root of roots.splice(0)) {
    for (const pid of pids(root)) {
      try {
        process.kill(pid, 'SIGKILL')
      } catch {}
    }
    rmSync(root, { recursive: true, force: true })
  }
})

async function bootAndCount(root: string) {
  const boot = spawn(process.execPath, ['scripts/standalone-boot.mjs'], {
    cwd: root,
    env: { ...process.env, NODE_OPTIONS: '', BOOT_RESTART_POLL_MS: '100' },
    stdio: 'ignore',
  })
  spawned.push(boot)
  await new Promise((r) => setTimeout(r, 4_000))
  return serversStarted(root)
}

describe.runIf(linux)('standalone boot restart request', { timeout: 30_000 }, () => {
  it('does not restart forever on a request naming a build that is not on disk', async () => {
    // A stale request: build-0 was deployed earlier, the folder now holds build-1.
    const root = makeStandalone('build-1', 'build-0\n')
    // One restart is acceptable; an endless loop is not.
    expect(await bootAndCount(root)).toBeLessThanOrEqual(2)
  })

  it('does not restart forever when .next/BUILD_ID is missing', async () => {
    const root = makeStandalone(null, 'build-9\n')
    try {
      unlinkSync(path.join(root, '.next/BUILD_ID'))
    } catch {}
    expect(await bootAndCount(root)).toBeLessThanOrEqual(2)
  })
})
