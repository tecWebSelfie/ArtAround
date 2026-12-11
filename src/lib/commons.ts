/**
 * Subjects and Wikidata: URL of a Wikimedia Commons file named by a subject's image
 * (never copied into our uploads, to save deploy disk). Server-only (`node:crypto`).
 * See docs/subjects-and-wikidata.md.
 */

import { createHash } from 'node:crypto'

/**
 * Wikimedia Commons files referenced by name (a subject's `image`, imported
 * from Wikidata's P18), never copied into our uploads: the deploy folder's
 * disk quota can't hold a picture for every imported author, movement and
 * event (docs/subjects-and-wikidata.md).
 *
 * `commonsFileUrl` is the original file on upload.wikimedia.org, the host
 * `next.config.ts` allows for `next/image`: our server fetches, resizes and
 * caches it, so visitors' browsers never contact Wikimedia. Server-only
 * (`node:crypto`).
 */

/** Commons names files with underscores for spaces, first letter capitalized. */
function canonicalName(file: string) {
  const name = file.trim().replaceAll(' ', '_')
  return name.charAt(0).toUpperCase() + name.slice(1)
}

/** `https://upload.wikimedia.org/wikipedia/commons/a/ab/Name.jpg`: the md5 of the name picks the folders. */
export function commonsFileUrl(file: string) {
  const name = canonicalName(file)
  const md5 = createHash('md5').update(name).digest('hex')
  return `https://upload.wikimedia.org/wikipedia/commons/${md5[0]}/${md5.slice(0, 2)}/${encodeURIComponent(name)}`
}

/** The file's page on Commons: its author and licence, linked as the attribution. */
export function commonsFilePage(file: string) {
  return `https://commons.wikimedia.org/wiki/File:${encodeURIComponent(canonicalName(file))}`
}
