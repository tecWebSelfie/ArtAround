'use client'

/**
 * Shell: moves a page opened over `http://` to `https://`, first thing in the
 * document's head (root layout). Nothing where the app's public address is
 * not https (local development).
 */

/** The app's public address, as the browser bundle knows it. */
const publicUrl = () => process.env.NEXT_PUBLIC_APP_URL || process.env.NEXT_PUBLIC_PAYLOAD_URL

/**
 * The deployment's web server answers both protocols alike, and whoever types
 * the bare address may land on http. The page opened there, but browsers give
 * the microphone, the camera, the position and "copy link" to secure pages
 * only, and the works' 3D models, asked for at the https address, were blocked
 * as another site's.
 *
 * Done by the page rather than with a redirect in `proxy.ts`: behind the web
 * server the app can't be sure which protocol the visitor used, and a wrong
 * guess would redirect for ever. The browser knows. Server-rendered only, like
 * `MantineColorSchemeScript`: React refuses a script it renders in the browser.
 */
export function HttpsScript() {
  if (typeof window !== 'undefined') return null
  const url = publicUrl()
  if (!url?.startsWith('https://')) return null
  const host = JSON.stringify(new URL(url).host)
  return (
    <script
      suppressHydrationWarning
      dangerouslySetInnerHTML={{
        __html: `if(location.protocol==="http:"&&location.host===${host})location.replace("https:"+location.href.slice(5))`,
      }}
    />
  )
}
