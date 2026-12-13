/**
 * Nightly QA regression (standalone boot, deploy restart request): the boot
 * captures the running build (`.next/BUILD_ID`) once, before the seed and
 * reindex. If the deploy copies the new build and writes `deploy-build-id`
 * while those steps are still running (a container restart that coincides
 * with a deploy), the server then starts on the NEW files, but the poller
 * still compares the request with the build read before the seed, so it
 * restarts that server a second time: another full seed and reindex for a
 * server that was already on the requested build. The running build must be
 * read when the server starts, so a request for it changes nothing.
 */
import { spawn, type ChildProcess } from 'node:child_process'
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'

const linux = process.platform === 'linux'
const bootSource = path.resolve(__dirname, '../../../scripts/standalone-boot.mjs')

const spawned: ChildProcess[] = []
let root = ''

function startedPids() {
  try {
    return readFileSync(path.join(root, 'servers.log'), 'utf8')
      .split('\n')
      .filter(Boolean)
      .map(Number)
  } catch {
    return []
  }
}

afterEach(() => {
  for (const child of spawned.splice(0)) child.kill('SIGKILL')
  for (const pid of startedPids()) {
    try {
      process.kill(pid, 'SIGKILL')
    } catch {}
  }
  rmSync(root, { recursive: true, force: true })
})

describe.runIf(linux)('standalone boot restart request', { timeout: 30_000 }, () => {
  it('does not restart a server that started on the requested build', async () => {
    root = mkdtempSync(path.join(tmpdir(), 'boot-request-seed-'))
    mkdirSync(path.join(root, 'scripts'))
    mkdirSync(path.join(root, '.next'))
    writeFileSync(path.join(root, '.next/BUILD_ID'), 'build-1')
    copyFileSync(bootSource, path.join(root, 'scripts/standalone-boot.mjs'))
    // A seed that takes two seconds, long enough for the deploy to land.
    writeFileSync(path.join(root, 'scripts/standalone-seed.mjs'), 'setTimeout(() => {}, 2000)')
    writeFileSync(path.join(root, 'scripts/standalone-reindex.mjs'), '')
    writeFileSync(
      path.join(root, 'server.js'),
      `require('fs').appendFileSync('servers.log', process.pid + '\\n')
process.on('SIGTERM', () => process.exit(0))
setInterval(() => {}, 1000)
`,
    )
    spawned.push(
      spawn(process.execPath, ['scripts/standalone-boot.mjs'], {
        cwd: root,
        env: { ...process.env, NODE_OPTIONS: '', BOOT_RESTART_POLL_MS: '100' },
        stdio: 'ignore',
      }),
    )

    // The deploy lands while the seed runs: new files, then the request.
    await new Promise((r) => setTimeout(r, 800))
    writeFileSync(path.join(root, '.next/BUILD_ID'), 'build-2')
    writeFileSync(path.join(root, 'deploy-build-id'), 'build-2\n')

    await new Promise((r) => setTimeout(r, 6_000))
    expect(startedPids().length, 'the server must start once, on build-2').toBe(1)
  })
})
