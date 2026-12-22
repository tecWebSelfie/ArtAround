/**
 * Uploads: response headers (nosniff, sandbox CSP) that make every uploaded file inert
 * when opened as a document (N36, stored XSS). Applied to all upload collections by
 * `plugins/uploadsDir.ts`; also used by `Users.ts`.
 */

import type { UploadConfig } from 'payload'

/**
 * Response hardening for EVERY upload collection (N36, stored XSS), applied by
 * `uploadsDirPlugin` (src/plugins/uploadsDir.ts) so none can be left out.
 * Uploaded files are served from the app's own origin, so a file a browser
 * can execute (e.g. an `.xml` with an XHTML root and a `<script>`) would run
 * with the visitor's session. Besides allow-listing `mimeTypes` per
 * collection, each file is served as an inert download-like resource:
 *
 * - `nosniff` stops the browser from second-guessing the declared type.
 * - The CSP `sandbox` (opaque origin, no scripts) with `default-src 'none'`
 *   only affects the file when it is opened as a document; `<img>`, `<audio>`,
 *   model and `fetch` consumers ignore it, so embedded pictures, audio and
 *   models keep working. It also replaces Payload's SVG-only
 *   `script-src 'none'` with a stricter policy.
 */
export const inertResponseHeaders = {
  modifyResponseHeaders: ({ headers }) => {
    headers.set('X-Content-Type-Options', 'nosniff')
    headers.set(
      'Content-Security-Policy',
      "sandbox; default-src 'none'; img-src 'self' data:; style-src 'unsafe-inline'",
    )
    return headers
  },
} satisfies Pick<UploadConfig, 'modifyResponseHeaders'>

/**
 * Raster pictures the app takes from visitors (also what the cover field of
 * the editing forms accepts, `CoverImageInput`). SVG is left out on purpose: nothing needs visitor SVGs
 * and they are an active-content format.
 */
export const RASTER_IMAGE_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/avif',
]

/**
 * Largest file an upload over HTTP may carry (`upload.limits` in
 * payload.config.ts); the forms refuse a bigger one before sending it.
 */
export const MAX_UPLOAD_BYTES = 50 * 1024 * 1024
