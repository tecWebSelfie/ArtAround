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
 * Pages show them through `commonsPictureSrc`, our own route
 * (`src/app/api/commons/[file]/route.ts`): it fetches the file's standard
 * Commons thumbnail with the project's User-Agent, and `next/image` resizes
 * and caches that as a local image, so visitors' browsers never contact
 * Wikimedia. Pointing `next/image` at upload.wikimedia.org itself failed on
 * the deployed site: its optimizer fetches as "node", a User-Agent Wikimedia
 * answers 429. Server-only (`node:crypto`).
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

/** The picture as pages show it: our Commons route, a local image for `next/image`. */
export function commonsPictureSrc(file: string) {
  return `/api/commons/${encodeURIComponent(canonicalName(file))}`
}

/** The standard thumbnail width the route fetches: 460px at 2x, a phone's width at 2.5x. */
export const COMMONS_THUMB_WIDTH = 960

/**
 * A standard Commons thumbnail (Wikimedia's edge serves these widths from
 * cache). Commons renders vector and TIFF files to PNG and JPEG thumbnails.
 */
export function commonsThumbUrl(file: string, width = COMMONS_THUMB_WIDTH) {
  const name = canonicalName(file)
  const md5 = createHash('md5').update(name).digest('hex')
  const encoded = encodeURIComponent(name)
  const suffix = /\.svg$/i.test(name) ? '.png' : /\.tiff?$/i.test(name) ? '.jpg' : ''
  return `https://upload.wikimedia.org/wikipedia/commons/thumb/${md5[0]}/${md5.slice(0, 2)}/${encoded}/${width}px-${encoded}${suffix}`
}
