/**
 * Tour navigation (server only): runs `src/scripts/navmesh-worker.ts` in a
 * worker thread and waits for the two visitor navmeshes it builds. Used by
 * the `buildMuseumNavMeshes` job.
 *
 * In the deployed standalone the worker is the bundle
 * `scripts/standalone-navmesh-worker.mjs` (the boot script starts the server
 * from the standalone root, so it sits under the working directory); in
 * development, with no bundle there, tsx loads the TypeScript source.
 */
import { existsSync } from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { Worker } from 'node:worker_threads'

import type { NavMesh } from 'navcat'
import type { NavGeometry } from './nav-geometry-codec'

/**
 * The worker's heap ceiling: a three-floor map peaked at about 1.6 GB, and
 * the server has 16 GB. Past it the worker dies with an error and the job
 * fails, while the server and the stored navmeshes stay as they were.
 */
const WORKER_HEAP_MB = 4096

export type VisitorNavMeshes = { pedestrian: NavMesh; wheelchair: NavMesh }

/**
 * The worker to start, always from a one-line bootstrap (`eval`): Next's
 * bundler reads `new Worker(file)` as a module to bundle, and this file is
 * neither in the app's graph nor meant to be. In development tsx loads the
 * source through `tsImport`, since a worker started with `--import tsx` does
 * not resolve the tsconfig `@/` paths. Messages wait on the port until the
 * module listens, so posting at once is safe.
 */
function startWorker() {
  const bundle = path.join(process.cwd(), 'scripts', 'standalone-navmesh-worker.mjs')
  let bootstrap: string
  if (existsSync(bundle)) {
    bootstrap = `import(${JSON.stringify(pathToFileURL(bundle).href)})`
  } else {
    const source = path.join(process.cwd(), 'src', 'scripts', 'navmesh-worker.ts')
    const tsxApi = pathToFileURL(createRequire(source).resolve('tsx/esm/api')).href
    const url = JSON.stringify(pathToFileURL(source).href)
    bootstrap = `import(${JSON.stringify(tsxApi)}).then(({ tsImport }) => tsImport(${url}, ${url}))`
  }
  return new Worker(bootstrap, {
    eval: true,
    resourceLimits: { maxOldGenerationSizeMb: WORKER_HEAP_MB },
  })
}

/** Builds both navmeshes; `positions` and `indices` are transferred (emptied here). */
export function runNavMeshWorker(
  { positions, indices }: NavGeometry,
  nodes: Record<string, unknown>,
): Promise<VisitorNavMeshes> {
  const worker = startWorker()
  return new Promise<VisitorNavMeshes>((resolve, reject) => {
    worker.once(
      'message',
      (answer: { pedestrian?: string; wheelchair?: string; error?: string }) => {
        if (answer.error || !answer.pedestrian || !answer.wheelchair) {
          reject(new Error(answer.error ?? 'The navmesh worker answered nothing'))
          return
        }
        resolve({
          pedestrian: JSON.parse(answer.pedestrian),
          wheelchair: JSON.parse(answer.wheelchair),
        })
      },
    )
    worker.once('error', reject)
    worker.once('exit', (code) => {
      // After a message this is the normal end; before one, the worker died
      // (out of memory, a crash) and the job fails with that.
      reject(new Error(`The navmesh worker stopped with code ${code}`))
    })
    worker.postMessage({ positions, indices, nodes }, [
      positions.buffer as ArrayBuffer,
      indices.buffer as ArrayBuffer,
    ])
  }).finally(() => void worker.terminate())
}
